// Liberação da Muse (a trava). O alcance, o prazo, a senha e os erros são conferidos no servidor; aqui só se mostra o que ele diz.
// A senha é digitada numa janela do Android (Nuvem.java) e nunca passa por esta página.
'use strict';
const TRAVA_TETO = 1440;
/** Minutos por extenso, para ouvir: 1 hora e 5 minutos. */
const porExtenso = (m) => { const h = Math.floor(m / 60), r = m % 60; return [h && plural(h, 'hora', 'horas'), r && plural(r, 'minuto', 'minutos')].filter(Boolean).join(' e '); };
/** Quanto falta, em milissegundos, pelo relógio do servidor: a hora do celular pode estar errada. */
const restaTrava = (e) => (e.trava && e.trava.ligada ? Math.max(0, e.trava.ate - e.agora) : 0);
const faltaTrava = (ms) => (ms < 45000 ? 'Falta menos de 1 minuto' : 'Faltam ' + porExtenso(Math.max(1, Math.round(ms / 60000)))).replace(/^Faltam 1 /, 'Falta 1 ');
const curtoTrava = (e) => (!e.trava ? '' : restaTrava(e) ? 'ligado' + ({ procuracao: ', com procuração. ', consertar: ', com conserto. ' }[e.trava.alcance] || '. ') + faltaTrava(restaTrava(e)) : 'trancado');
const FIM_TRAVA = { dono: 'Você trancou', prazo: 'O tempo acabou', erros: 'Trancou sozinho depois de 3 senhas erradas', usada: 'Valia para um pedido só, e ele já foi feito', pausa: 'Trancou com a pausa de tudo', chave: 'Trancou porque uma chave mudou', cadastro: 'Trancou porque o cadastro mudou' };
/** O tempo escolhido, em minutos, ou o motivo de não servir. */
function lerTempo(valor, unidade) {
  const t = String(valor).trim().replace(',', '.'), v = /^\d+(\.\d+)?$/.test(t) ? Math.round(+t * (unidade === 'h' ? 60 : 1)) : 0;
  return v < 1 ? { erro: 'Escreva o tempo em número.' } : v > TRAVA_TETO ? { erro: 'O máximo é 24 horas.' } : { minutos: v };
}

/** Os alcances, com o que cada um permite, dito ao escolher. Quem aplica é o servidor. */
const ALCANCES = [
  ['compilar', 'Só compilar', 'Só compilar: a Muse pode pedir a Claude para publicar um app com o que já está pronto. Não muda o código.'],
  ['consertar', 'Consertar e compilar', 'Consertar e compilar: você conta um defeito à Muse, e uma sessão de Claude, sem ninguém olhando, muda o código daquele app e, se você quiser, publica para todo mundo. Também pode só compilar.'],
  ['procuracao', 'Procuração completa', 'Procuração completa: a Muse fala por você. Pode pedir a Claude qualquer coisa no repositório, como mudar, publicar ou apagar código, sem ninguém olhando. Apagar dados e mexer em senhas, segredos, permissões, rotinas ou nesta trava ainda esperam a sua decisão, com a senha mestra.']
];
const alcanceDe = (v) => (ALCANCES.find((x) => x[0] === v) || ALCANCES[0]).map((t, n) => (n ? nos(t) : t));
const JA_FEITO = 'Se Claude já começou, a ordem é parar na próxima conferência, antes de publicar ou apagar. O que já foi feito não volta.';
/** Um toque, pela rota comum, sem senha: tranca e derruba os pedidos por procuração já feitos. */
async function trancarMuse() {
  const antes = est.trava || {}; let r;
  try { r = await rede('DELETE', '/trava'); } catch (x) { return falar('Atenção: não tranquei nem cancelei nada. ' + x.message); }
  est = r; await ir('trava', { volta: true, calado: true });
  falar((antes.ligada ? 'Trancado. A senha não vale mais.' : 'Continua trancado.') + (antes.pendente ? ' Pedidos por procuração cancelados. ' + nos(JA_FEITO) : ''));
}

let relogioTrava = 0;
TELAS.trava = async () => {
  clearInterval(relogioTrava);
  if (precisaServidor()) return TELAS.inicio();
  const e = await atualizar(), t = e.trava, titulo = el('h2', {}, quemPede() ? nos('Liberação da Muse') : 'Liberação de pedidos');
  if (t && !(quemPede() && quemFaz())) return [titulo, el('p', { cls: 'cartao resumo' }, 'Aqui você libera uma assistente para pedir trabalho a outra, por um tempo e com senha. Falta escolher quem pede e quem faz.'), botao('Abrir o cadastro', () => ir('cadastro'), 'principal larga')];
  if (!t) return [titulo, el('p', { cls: 'cartao resumo' }, 'O servidor da caixa ainda é o antigo e não tem esta trava. Publique a caixa de novo.'), botao('Abrir Servidores', () => ir('servidores'), 'principal larga')];
  const fim = Date.now() + restaTrava(e), ligada = restaTrava(e) > 0;
  const frase = () => (ligada ? 'Ligado. ' + faltaTrava(fim - Date.now()) + '.' + (t.unica ? ' Vale para um pedido só.' : '') + ' ' + alcanceDe(t.alcance)[2] + (t.erros ? ' ' + plural(t.erros, 'senha errada', 'senhas erradas') + ' até agora.' : '') : nos('Trancado. A Muse não pode pedir nada.') + (FIM_TRAVA[t.fim] ? ' ' + FIM_TRAVA[t.fim] + ', ' + ha(t.quando) + '.' : ''));
  const estado = el('p', { cls: 'cartao resumo', id: 'tr-estado' }, frase()), usou = t.ultimo && el('section', { cls: 'cartao' }, el('h3', {}, nos('Último pedido pela Muse')), el('p', {}, t.ultimo.titulo + ', ' + ha(t.ultimo.quando) + '.'), botao('Ver a conversa', () => ir('assunto', { id: t.ultimo.assunto_id, titulo: t.ultimo.titulo }), '', 'Ver a conversa: ' + t.ultimo.titulo));
  if (!dados.foco && !dados.calado) falar(frase(), true);
  if (ligada) {
    // o texto anda sozinho, sem falar; só o fim é anunciado
    relogioTrava = setInterval(async () => {
      if (!estado.isConnected) return clearInterval(relogioTrava);
      if (est.trava && !est.trava.ligada) return ir('trava', { volta: true }); // trancou no servidor: a tela nova diz por quê
      if (Date.now() < fim) return escreveNaTela(estado, frase());
      clearInterval(relogioTrava); await ir('trava', { volta: true, calado: true }); falar('O tempo acabou. Trancado.' + (est.trava.pendente ? ' O pedido por procuração já feito continua valendo. Nesta tela dá para cancelar.' : ''));
    }, 10000);
    return [titulo, estado, botao('Trancar agora', trancarMuse, 'principal pausa'), el('p', { cls: 'suave' }, 'Um toque, sem senha. Tranca e cancela os pedidos por procuração já feitos. ' + nos(JA_FEITO)),
      botao('Ouvir quanto falta', async () => { const r = await tentar(atualizar); if (!r) return; if (!restaTrava(r)) return ir('trava', { volta: true }); t.erros = r.trava.erros; escreveNaTela(estado, frase()); falar(frase(), true); }, 'larga'), usou,
      el('div', { cls: 'cartao' }, el('p', {}, t.alcance === 'procuracao' ? nos('Agora diga à Muse, na conversa com ela, o que você quer e a senha. Ela passa o pedido a Claude.') : nos('Agora diga à Muse, na conversa com ela, qual app compilar e a senha. Ela passa o pedido a Claude.')), t.alcance === 'consertar' && el('p', {}, 'Para um conserto, conte o defeito, diga a senha e se é para publicar.'), el('p', {}, 'Para mudar o alcance, o tempo ou a senha, tranque e ligue de novo.'))];
  }
  const g = guardado('trava', { tempo: '60', valor: '', unidade: 'min', unica: false });
  const v = el('input', { type: 'text', inputmode: 'decimal', id: 'tr-valor', maxlength: '6', autocomplete: 'off', value: g.valor }), u = escolha('tr-unidade', 'Contado em', [['min', 'Minutos'], ['h', 'Horas']], g.unidade);
  const livre = el('div', { id: 'tr-livre', hidden: g.tempo !== 'outro' }, el('label', { for: 'tr-valor' }, 'Quanto tempo, até 24 horas'), v, u), unica = el('input', { type: 'checkbox', id: 'tr-unica', checked: g.unica });
  // o alcance não é lembrado: cada liberação começa em Só compilar
  const permite = el('p', { cls: 'cartao', id: 'tr-permite' }, alcanceDe('compilar')[2]), novo = t.alcance !== undefined;
  const alcances = novo ? [opcoes('tr-alcance', nos('O que a Muse pode pedir'), ALCANCES.filter(([a]) => app.deus || a === 'compilar').map(([a, b]) => [a, b]), 'compilar', (x) => { escreveNaTela(permite, alcanceDe(x)[2]); falar(alcanceDe(x)[2]); }), permite, !app.deus && el('p', { cls: 'suave' }, 'Consertar e Procuração completa aparecem com o modo deus aberto, em Mais.')]
    : [permite, el('p', { cls: 'suave' }, nos('Para a Muse também poder pedir conserto ou ter a procuração completa, publique a caixa de novo: o servidor no ar ainda é o antigo.'))];
  const ligar = async (ev) => {
    const b = ev.currentTarget, tempo = $('input[name=tr-tempo]:checked').value, m = tempo === 'outro' ? lerTempo(v.value, u[1].value) : { minutos: +tempo };
    if (m.erro) { falar(m.erro); return v.focus(); }
    guardar('trava', { tempo, valor: v.value.trim(), unidade: u[1].value, unica: unica.checked });
    const alcance = novo ? $('input[name=tr-alcance]:checked').value : 'compilar';
    b.disabled = true; const r = await tentar(() => pedir('travaLigar', { minutos: m.minutos, unica: unica.checked, alcance })); b.disabled = false; if (!r) return b.focus();
    est = r; await ir('trava', { volta: true, calado: true }); falar('Ligado por ' + porExtenso(m.minutos) + (unica.checked ? ', para um pedido só' : '') + ({ procuracao: ', com procuração completa', consertar: ', para consertar e compilar' }[r.trava.alcance] || ', só para compilar') + nos('. Diga a senha só à Muse.'));
  };
  return [titulo, estado, t.pendente && el('section', { cls: 'cartao' }, el('h3', {}, 'Pedido por procuração já feito'), el('p', {}, nos('Ele continua valendo, mesmo com a Muse trancada. ') + nos(JA_FEITO)), botao('Cancelar os pedidos por procuração', trancarMuse, 'perigo larga')), alcances, opcoes('tr-tempo', 'Liberar por quanto tempo', [['15', '15 minutos'], ['60', '1 hora'], ['240', '4 horas'], ['outro', 'Outro tempo']], g.tempo, (x) => { livre.hidden = x !== 'outro'; }), livre,
    el('label', { cls: 'opcao' }, unica, el('span', {}, 'Vale para um pedido só')),
    botao('Ligar, com senha e digital', ligar, 'principal larga'), usou,
    el('div', { cls: 'cartao' }, el('p', {}, 'Você cria uma senha só para esta liberação, ou sorteia uma na mesma janela: três palavras fáceis, que dá para ouvir e copiar. Enquanto o tempo durar, ' + nos('a Muse pode pedir a Claude o que o alcance permite, se você disser a senha a ela.')), el('p', {}, 'Tranca sozinho no fim do tempo, com 3 senhas erradas ou se você pausar tudo. Cada uso e cada senha errada viram um recado para você. Para o celular avisar, ligue o aviso de recado em Avisos no celular.'))];
};

// Senha mestra: aprova as decisões críticas. É digitada numa janela do Android e nunca passa por esta página.
const minutosDe = (ms) => porExtenso(Math.max(1, Math.ceil(ms / 60000)));
TELAS.mestra = async () => {
  if (precisaServidor()) return TELAS.inicio();
  const m = (await atualizar()).mestra, titulo = el('h2', {}, 'Senha mestra');
  if (!m) return [titulo, el('p', { cls: 'cartao resumo' }, 'O servidor da caixa ainda é o antigo e não tem senha mestra. Publique a caixa de novo.'), botao('Abrir Servidores', () => ir('servidores'), 'principal larga')];
  const guarda = async () => {
    const r = await tentar(() => pedir(m.criada ? 'mestraTrocar' : 'mestraCriar')); if (!r) return;
    est = r; await ir('mestra', { volta: true, calado: true }); falar(m.criada ? 'Senha mestra trocada.' : 'Senha mestra criada. Ela já vale para as decisões críticas.');
  };
  return [titulo, el('p', {}, 'Serve para aprovar decisões críticas e para abrir o modo deus, sempre junto com a digital.'), el('p', { cls: 'cartao resumo', id: 'ms-estado' }, m.criada ? 'Criada, ' + ha(m.desde) + '.' + (m.espera ? ' Bloqueada por erros seguidos. Espere ' + minutosDe(m.espera) + '.' : m.erros ? ' ' + plural(m.erros, 'erro seguido', 'erros seguidos') + '.' : '') : 'Ainda não criada. Sem ela, decisão crítica não pode ser aprovada.'),
    botao(m.criada ? 'Trocar a senha mestra' : 'Criar a senha mestra', guarda, 'principal larga'),
    el('div', { cls: 'cartao' }, el('h3', {}, 'O que é decisão crítica'), el('p', {}, nos('Decisão crítica só é aprovada com a senha mestra e a digital. É crítico o que não tem volta, o que apaga dados ou o repositório e o que mexe em senhas, segredos, permissões, rotinas ou na trava da Muse. Recusar e perguntar não pedem a senha.')), el('p', {}, nos('Só digite no app. Ela não é a senha da liberação: nunca diga à Muse nem a Claude. O servidor guarda só um resumo, que não volta a ser a senha.')), el('p', {}, 'Dois erros seguidos passam. Do terceiro em diante, bloqueia por 1 minuto, 5, 15, 1 hora e, depois, 24 horas a cada erro. Cada erro vira um recado para você.')),
    m.criada && el('div', { cls: 'cartao' }, el('h3', {}, 'Se esquecer'), el('p', {}, 'Não dá para recuperar. Para recomeçar: em Servidor, toque em Criar outra chave minha e copie o código; no GitHub, ponha o código no segredo CAIXA_RESUMO_DONO e publique a caixa. A senha antiga para de valer, e você cria outra aqui. Entre criar a chave e publicar, o app fica sem acesso à caixa.'), botao('Abrir Servidor', () => ir('servidor')))];
};
