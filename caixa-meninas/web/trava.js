// Trava "Muse pode pedir compilação". O prazo, a senha e os erros são conferidos no servidor; aqui só se mostra o que ele diz.
// A senha é digitada numa janela do Android (Nuvem.java) e nunca passa por esta página.
'use strict';
const TRAVA_TETO = 1440;
/** Minutos por extenso, para ouvir: 1 hora e 5 minutos. */
const porExtenso = (m) => { const h = Math.floor(m / 60), r = m % 60; return [h && plural(h, 'hora', 'horas'), r && plural(r, 'minuto', 'minutos')].filter(Boolean).join(' e '); };
/** Quanto falta, em milissegundos, pelo relógio do servidor: a hora do celular pode estar errada. */
const restaTrava = (e) => (e.trava && e.trava.ligada ? Math.max(0, e.trava.ate - e.agora) : 0);
const faltaTrava = (ms) => (ms < 45000 ? 'Falta menos de 1 minuto' : 'Faltam ' + porExtenso(Math.max(1, Math.round(ms / 60000)))).replace(/^Faltam 1 /, 'Falta 1 ');
const curtoTrava = (e) => (!e.trava ? '' : restaTrava(e) ? 'ligado' + (e.trava.conserto ? ', com conserto. ' : '. ') + faltaTrava(restaTrava(e)) : 'trancado');
const FIM_TRAVA = { dono: 'Você trancou', prazo: 'O tempo acabou', erros: 'Trancou sozinho depois de 3 senhas erradas', usada: 'Valia para um pedido só, e ele já foi feito', pausa: 'Trancou com a pausa de tudo', chave: 'Trancou porque uma chave mudou' };
/** O tempo escolhido, em minutos, ou o motivo de não servir. */
function lerTempo(valor, unidade) {
  const t = String(valor).trim().replace(',', '.'), v = /^\d+(\.\d+)?$/.test(t) ? Math.round(+t * (unidade === 'h' ? 60 : 1)) : 0;
  return v < 1 ? { erro: 'Escreva o tempo em número.' } : v > TRAVA_TETO ? { erro: 'O máximo é 24 horas.' } : { minutos: v };
}

const RISCO_CONSERTO = 'Atenção: com isto, uma sessão de Claude, sem ninguém olhando, vai mudar o código do app e pode publicar para todo mundo. Vale só nesta liberação.';

let relogioTrava = 0;
TELAS.trava = async () => {
  clearInterval(relogioTrava);
  if (precisaServidor()) return TELAS.inicio();
  const e = await atualizar(), t = e.trava, titulo = el('h2', {}, 'Muse pode pedir compilação');
  if (!t) return [titulo, el('p', { cls: 'cartao resumo' }, 'O servidor da caixa ainda é o antigo e não tem esta trava. Publique a caixa de novo.'), botao('Abrir Servidores', () => ir('servidores'), 'principal larga')];
  const fim = Date.now() + restaTrava(e), ligada = restaTrava(e) > 0;
  const frase = () => (ligada ? 'Ligado. ' + faltaTrava(fim - Date.now()) + '.' + (t.unica ? ' Vale para um pedido só.' : '') + (t.conserto ? ' Também pode pedir conserto, e Claude muda o código sem ninguém olhando.' : '') + (t.erros ? ' ' + plural(t.erros, 'senha errada', 'senhas erradas') + ' até agora.' : '') : 'Trancado. A Muse não pode pedir compilação.' + (FIM_TRAVA[t.fim] ? ' ' + FIM_TRAVA[t.fim] + ', ' + ha(t.quando) + '.' : ''));
  const estado = el('p', { cls: 'cartao resumo', id: 'tr-estado' }, frase()), usou = t.ultimo && el('section', { cls: 'cartao' }, el('h3', {}, 'Último pedido pela Muse'), el('p', {}, t.ultimo.titulo + ', ' + ha(t.ultimo.quando) + '.'), botao('Ver a conversa', () => ir('assunto', { id: t.ultimo.assunto_id, titulo: t.ultimo.titulo }), '', 'Ver a conversa: ' + t.ultimo.titulo));
  if (!dados.foco && !dados.calado) falar(frase(), true);
  if (ligada) {
    // o texto anda sozinho, sem falar; só o fim é anunciado
    relogioTrava = setInterval(async () => {
      if (!estado.isConnected) return clearInterval(relogioTrava);
      if (est.trava && !est.trava.ligada) return ir('trava', { volta: true }); // trancou no servidor: a tela nova diz por quê
      if (Date.now() < fim) return escreveNaTela(estado, frase());
      clearInterval(relogioTrava); await ir('trava', { volta: true, calado: true }); falar('O tempo acabou. Trancado.');
    }, 10000);
    return [titulo, estado, botao('Trancar agora', async () => { const r = await tentar(() => rede('DELETE', '/trava')); if (r) { est = r; await ir('trava', { volta: true, calado: true }); falar('Trancado. A senha não vale mais.'); } }, 'principal pausa'),
      botao('Ouvir quanto falta', async () => { const r = await tentar(atualizar); if (!r) return; if (!restaTrava(r)) return ir('trava', { volta: true }); t.erros = r.trava.erros; escreveNaTela(estado, frase()); falar(frase(), true); }, 'larga'), usou,
      el('div', { cls: 'cartao' }, el('p', {}, 'Agora diga à Muse, na conversa com ela, qual app compilar e a senha. Ela passa o pedido a Claude.'), t.conserto && el('p', {}, 'Para um conserto, conte o defeito, diga a senha e se é para publicar.'), el('p', {}, 'Para mudar o tempo ou a senha, tranque e ligue de novo.'))];
  }
  const g = guardado('trava', { tempo: '60', valor: '', unidade: 'min', unica: false });
  const v = el('input', { type: 'text', inputmode: 'decimal', id: 'tr-valor', maxlength: '6', autocomplete: 'off', value: g.valor }), u = escolha('tr-unidade', 'Contado em', [['min', 'Minutos'], ['h', 'Horas']], g.unidade);
  const livre = el('div', { id: 'tr-livre', hidden: g.tempo !== 'outro' }, el('label', { for: 'tr-valor' }, 'Quanto tempo, até 24 horas'), v, u), unica = el('input', { type: 'checkbox', id: 'tr-unica', checked: g.unica });
  // o conserto não é lembrado: em cada liberação começa desmarcado
  const conserto = el('input', { type: 'checkbox', id: 'tr-conserto', 'aria-describedby': 'tr-risco' }), risco = el('p', { cls: 'suave', id: 'tr-risco' }, RISCO_CONSERTO);
  conserto.addEventListener('change', () => falar(conserto.checked ? RISCO_CONSERTO : 'Só compilar.'));
  const ligar = async (ev) => {
    const b = ev.currentTarget, tempo = $('input[name=tr-tempo]:checked').value, m = tempo === 'outro' ? lerTempo(v.value, u[1].value) : { minutos: +tempo };
    if (m.erro) { falar(m.erro); return v.focus(); }
    guardar('trava', { tempo, valor: v.value.trim(), unidade: u[1].value, unica: unica.checked });
    b.disabled = true; const r = await tentar(() => pedir('travaLigar', { minutos: m.minutos, unica: unica.checked, conserto: conserto.checked })); b.disabled = false; if (!r) return b.focus();
    est = r; await ir('trava', { volta: true, calado: true }); falar('Ligado por ' + porExtenso(m.minutos) + (unica.checked ? ', para um pedido só' : '') + (r.trava && r.trava.conserto ? ', com conserto' : '') + '. Diga a senha só à Muse.');
  };
  return [titulo, estado, opcoes('tr-tempo', 'Liberar por quanto tempo', [['15', '15 minutos'], ['60', '1 hora'], ['240', '4 horas'], ['outro', 'Outro tempo']], g.tempo, (x) => { livre.hidden = x !== 'outro'; }), livre,
    el('label', { cls: 'opcao' }, unica, el('span', {}, 'Vale para um pedido só')),
    t.conserto === undefined ? el('p', { cls: 'suave' }, 'Para a Muse também poder pedir conserto, publique a caixa de novo: o servidor no ar ainda é o antigo.') : [el('label', { cls: 'opcao' }, conserto, el('span', {}, 'Também pode pedir conserto')), risco], botao('Ligar, com senha e digital', ligar, 'principal larga'), usou,
    el('div', { cls: 'cartao' }, el('p', {}, 'Você cria uma senha só para esta liberação. Enquanto o tempo durar, a Muse pode pedir a Claude para compilar um app, se você disser a senha a ela. Compilar publica uma versão nova.'), el('p', {}, 'Tranca sozinho no fim do tempo, com 3 senhas erradas ou se você pausar tudo. Cada uso e cada senha errada viram um recado para você. Para o celular avisar, ligue o aviso de recado em Avisos no celular.'))];
};
