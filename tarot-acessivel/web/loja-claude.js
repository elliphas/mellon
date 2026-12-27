// Ânima: os pedidos da loja no conector do Claude. Carregado depois de loja.js (usa lj, ljAbrirSelo) e das partes do conector (cnPedir, fcCofre, fnLigada).
//
// Regras:
//   Desligado de fábrica (função 'loja', em Ajustes, Conector do Claude) e só se liga aqui, com pergunta. Sem senha do cofre, nada vai.
//   Vão só os pedidos sem resposta: código curto, nome, serviço, texto da pergunta (ou a anotação, se veio por áudio), datas e prazo.
//   Não vão: áudio, contexto, dados de nascimento, contato, créditos, pagamento, chaves nem links.
//   Fica de fora quem ainda não aceitou o texto de privacidade que fala do Claude, e quem está em "Nunca mandar esta ficha".
//   Vai tudo numa lista só, cifrada com a senha do cofre: o que saiu da lista some do servidor no envio seguinte.
//   O rascunho feito na conversa fica só neste aparelho até a pessoa publicar. Ele não entra no rascunho da loja,
//   porque publicar lá (aqui ou pelo bot) leva junto tudo o que está no rascunho.
'use strict';

const LC_FOI = 'anima.lojaClaudeFoi', LC_RASC = 'anima.lojaClaudeRascunhos'; // {h, quando}; {código curto: {texto, quando}}
const LC_MAX = 100, LC_DIA = 86400000;
const lcCurto = (id) => String(id).slice(0, 6); // o mesmo código que o bot mostra
const lcAberto = (p) => ['novo', 'aceito'].includes(p.estado);
const lcVai = () => !!(fcCofre() && ljEu() && fnLigada('loja'));

/** Se a pessoa está em "Nunca mandar esta ficha": pela ficha ligada, de qualquer perfil, ou pelo mesmo nome neste. */
function lcNunca(cid) {
  const v = guardado(LJ_FICHAS, {})[cid], n = csSemAcento(ljNome(cid));
  if (consulentes.some((c) => c.semClaude && csSemAcento(c.nome) === n)) return true;
  if (!v) return false;
  let l = consulentes;
  if (v.perfil !== perfilId) try { l = JSON.parse(localStorage.getItem(chaveReal(CS_C, v.perfil))) || []; } catch (e) { return true; }
  return l.some((c) => c.id === v.ficha && c.semClaude);
}
/** Por que este pedido não vai, ou vazio se vai. */
function lcMotivo(p) {
  const c = ljClienteDe(p.cid);
  if (!c) return 'a pessoa saiu da loja';
  if (!(c.privacidade >= LJ_PRIVACIDADE_CLAUDE)) return 'a pessoa ainda não aceitou o texto novo sobre o uso dos dados. A página dela pede isso ao abrir';
  return lcNunca(p.cid) ? 'a ficha está em Nunca mandar esta ficha' : '';
}
async function lcMontar() {
  const abertos = lj.dados.pedidos.filter(lcAberto).sort((a, b) => a.prazo - b.prazo), vao = abertos.filter((p) => !lcMotivo(p)).slice(0, LC_MAX), pedidos = [];
  for (const p of vao) {
    const q = await ljAbrirSelo('p' + p.id + p.cif.slice(-12), p.cif), nota = p.nota && await ljAbrirSelo('n' + p.nota.slice(-20), p.nota);
    const so = [p.voz && !nota && 'a pergunta, que é um áudio sem anotação', !p.voz && !q && 'a pergunta, que não abriu no aparelho', q && q.detalhes && 'o contexto que a pessoa escreveu', q && (q.nascimento || q.outra) && 'os dados de nascimento', p.sobre && 'a resposta anterior a que se refere'].filter(Boolean);
    pedidos.push({ id: lcCurto(p.id), nome: ljNome(p.cid), servico: p.servico.nome, situacao: LJ_ESTADO[p.estado], pergunta: (p.voz ? nota && nota.texto : q && q.pergunta) || '', veio_por_audio: p.voz ? true : undefined, pedido_em: fcDataHora(p.criado), prazo: fcDataHora(p.prazo), so_no_app: so.length ? so : undefined });
  }
  return { pedidos, fora_daqui: abertos.length - pedidos.length };
}

let lcFila = Promise.resolve();
/** Manda a lista se mudou; com o envio desligado, tira a que estiver lá. */
function lcSincronizar() { const r = lcFila.then(lcTrocar); lcFila = r.catch(() => {}); return r; }
async function lcTrocar() {
  if (!lcVai() && !guardado(LC_FOI, null)) return;
  if (lcVai()) await fnSincronizar(); // pode ter sido desligada na conversa
  if (!lcVai()) { await cnPedir('DELETE', '/api/loja'); localStorage.removeItem(LC_FOI); return; }
  if (!(await fcGarantir()) || !lcVai()) return; // sem senha, ou o conector foi zerado
  if (!lj.dados) lj.dados = await ljPedir('GET', '');
  const k = fcCofre().k, l = await lcMontar(), h = await fcResumo(k + JSON.stringify(l)), foi = guardado(LC_FOI, null);
  if (foi && foi.h === h && Date.now() - foi.quando < LC_DIA) return;
  guardar(LC_FOI, { h: '', quando: 0 }); // antes de mandar: se a resposta se perder, desligar ainda tira de lá
  await cnPedir('PUT', '/api/loja', { cif: await cofreCifrar(k, l) });
  guardar(LC_FOI, { h, quando: Date.now() });
}
/** Depois de cada busca na loja: limpa os rascunhos de pedidos já fechados e atualiza o conector, em silêncio. */
function lcQuieto() {
  if (lj.dados) {
    const t = guardado(LC_RASC, {}), vivos = new Set(lj.dados.pedidos.filter(lcAberto).map((p) => lcCurto(p.id))), sobram = Object.keys(t).filter((id) => vivos.has(id));
    if (sobram.length !== Object.keys(t).length) guardar(LC_RASC, Object.fromEntries(sobram.map((id) => [id, t[id]])));
  }
  if (!lcVai() || lj.dados) lcSincronizar().catch(() => {}); // sem a lista da loja, espera a próxima busca
}

// ---------------------------------------------------------------- ligar e desligar, na lista de funções
/** Pergunta antes de ligar. Devolve falso se não dá ou se a pessoa não quis. */
async function lcPermitir() {
  if (!fcCofre()) { falar('Crie a senha primeiro, em Perfil e ajustes, Fichas e consultas no Claude.', true); return false; }
  if (!ljEu()) { falar('Ligue a loja primeiro, em Perfil e ajustes, Loja.', true); return false; }
  return !!(await perguntar('Mandar ao conector os pedidos da loja sem resposta? A pergunta do cliente passa a ficar no conector, cifrada com a sua senha, e o Claude a lê quando estiver destravado. Vão também o nome, o serviço e o prazo. São dados de outras pessoas, e o que o Claude ler fica no histórico da conversa.', { sim: 'Ligar' }));
}
/** Depois de mudar a função: manda ou tira na hora, e diz se não deu. */
async function lcMudou(sim) {
  try {
    await lcSincronizar();
    const fora = sim && lj.dados ? lj.dados.pedidos.filter((p) => lcAberto(p) && lcMotivo(p)).length : 0;
    falar(sim ? 'Pedidos da loja, ligada. Os pedidos sem resposta já estão no conector.' + (fora ? ' ' + csPlural(fora, 'ficou', 'ficaram') + ' de fora: abra o pedido para saber por quê.' : '') : 'Pedidos da loja, desligada. Os pedidos saíram do conector.', true);
  } catch (e) { falar((sim ? 'Ligada, mas não consegui mandar agora: ' : 'Desligada, mas não consegui tirar do conector agora: ') + fcErro(e) + '. Vou tentar de novo quando a tela inicial abrir.', true); }
}

// ---------------------------------------------------------------- o rascunho que veio da conversa
const lcRascunho = (p) => (lcAberto(p) ? guardado(LC_RASC, {})[lcCurto(p.id)] || null : null);
function lcTirarRascunho(id) { const t = guardado(LC_RASC, {}); if (!(lcCurto(id) in t)) return; delete t[lcCurto(id)]; guardar(LC_RASC, t); }
/** Guarda só aqui. Nada vai para a loja nem para o cliente. */
GA_OPS['loja.rascunho'] = async (p) => {
  const x = lj.dados && lj.dados.pedidos.find((y) => lcCurto(y.id) === p.alvo);
  if (x && !lcAberto(x)) gaFalta('esse pedido já está ' + LJ_ESTADO[x.estado]);
  guardar(LC_RASC, Object.assign(guardado(LC_RASC, {}), { [p.alvo]: { texto: String(p.valores.texto || ''), quando: Date.now() } }));
  return 'feito';
};
/** A parte do Claude na tela de um pedido. */
function lcNoPedido(p) {
  if (!lcAberto(p)) return [];
  const r = lcRascunho(p), motivo = fnLigada('loja') ? lcMotivo(p) : '';
  if (!r && !fnLigada('loja')) return [];
  return [ljEl('h3', {}, 'Claude'), motivo && ljP('Este pedido não vai para o Claude: ' + motivo + '.'),
    r && ljP('Rascunho feito no Claude. Só você vê. Nada vai para ' + ljNome(p.cid) + ' antes de você publicar.'), r && ljP(r.texto, 'texto-loja'),
    r && ljBotao('Revisar o rascunho do Claude', async () => {
      const c = $('lq-texto');
      if (c.value.trim() && c.value !== r.texto && !(await perguntar('O campo de resposta já tem um texto. Trocar pelo rascunho do Claude?', { sim: 'Trocar' }))) return;
      c.value = r.texto; lj.doClaude = p.id; c.focus(); falar('O rascunho está no campo de resposta. Leia, mude o que quiser e publique.');
    }, 'principal'),
    r && ljBotao('Apagar o rascunho do Claude', async () => { if (!(await perguntar('Apagar o rascunho do Claude?', { sim: 'Apagar' }))) return; lcTirarRascunho(p.id); await LJ_TELAS['loja-pedido'](); falar('Apagado.'); }),
    !motivo && fcCofre() && fnLigada('loja') && ljBotao('Buscar rascunho do Claude', async () => { await fcBuscar(); await LJ_TELAS['loja-pedido'](); })];
}
/** A resposta deste pedido já foi para a loja: o rascunho do Claude que estava no campo cumpriu o papel. */
function lcUsado(id) { if (lj.doClaude === id) { lcTirarRascunho(id); lj.doClaude = ''; } }

lcQuieto();
