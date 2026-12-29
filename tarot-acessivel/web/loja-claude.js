// Ânima: os pedidos da loja no conector do Claude. Carregado depois de loja.js (usa lj, ljAbrirSelo) e das partes do conector (cnPedir, fcCofre, fnLigada).
//
// Regras:
//   Publicar pela conversa: função 'loja_publicar', à parte. O app cria na loja uma credencial que só publica resposta em pedido sem resposta, e a revoga ao desligar. A chave do app nunca sai daqui.
//   Desligado de fábrica (função 'loja', em Claude, O que o Claude pode fazer) e só se liga aqui, com pergunta. Sem senha do cofre, nada vai.
//   Vão só os pedidos sem resposta: código curto, nome, serviço, texto da pergunta (ou a anotação, se veio por áudio), datas e prazo.
//   Depois de Pedir o texto ao Claude, no pedido, vão também as cartas que saíram e o cálculo, só com signos, casas e aspectos (loja-pedido.js).
//   Não vão: áudio, contexto, dados de nascimento, contato, créditos, pagamento, chaves nem links.
//   Fica de fora quem ainda não aceitou o texto de privacidade que fala do Claude, e quem está em "Nunca mandar esta ficha".
//   Vai tudo numa lista só, cifrada com a senha do cofre: o que saiu da lista some do servidor no envio seguinte.
//   O rascunho feito na conversa fica só neste aparelho até a pessoa publicar. Ele entra no campo de resposta, não no rascunho da loja,
//   porque publicar lá (aqui ou pelo bot) leva junto tudo o que está no rascunho.
//   Os ajustes da loja vão à parte, com a função 'loja_ajustes': só o que LJ_REGRAS.paraClaude deixa. Nada de cliente, saldo, chave Pix nem token.
//   A mudança feita na conversa só entra em Buscar, é conferida aqui com as regras das telas e então publicada na loja.
'use strict';

const LC_FOI = 'anima.lojaClaudeFoi', LC_RASC = 'anima.lojaClaudeRascunhos'; // {h, quando}; {código curto: {texto, quando}}
const LC_MAX = 100, LC_DIA = 86400000;
const lcCurto = (id) => String(id).slice(0, 6); // o mesmo código que o bot mostra
const lcAberto = (p) => ['novo', 'aceito'].includes(p.estado);
const LC_CRED = 'anima.lojaClaudeCredencial'; // a permissão que só publica resposta. Nunca é a chave do app
const lcVai = (id) => !!(!cnCel() && fcCofre() && ljEu() && fnLigada(id || 'loja') && (id !== 'loja_publicar' || fnLigada('loja')));
const LC_ENVIOS = [{ id: 'loja', rota: '/api/loja', foi: LC_FOI, montar: () => lcMontar() }, { id: 'loja_ajustes', rota: '/api/loja/ajustes', foi: 'anima.lojaClaudeAjustesFoi', montar: () => LJ_REGRAS.paraClaude(lj.dados.config) },
  { id: 'loja_publicar', rota: '/api/loja/publicar', foi: 'anima.lojaClaudePublicarFoi', montar: () => lcCredencial(), ha: () => !!(guardado(LC_CRED, null) || (lj.dados && lj.dados.claude)), tirar: () => lcRevogar() }];
/** Cria na loja a permissão de publicar, na primeira vez. */
async function lcCredencial() {
  let c = guardado(LC_CRED, null);
  if (!c || !c.posta || !lj.dados.claude) { c = c || { chave: seloSorte(32) }; guardar(LC_CRED, c); await ljAgir({ acao: 'credencial', resumo: seloHex(await seloResumo('loja-claude:' + c.chave)) }); c.posta = true; guardar(LC_CRED, c); lj.dados.claude = true; }
  return { chave: c.chave };
}
/** Revoga na loja: a permissão para de valer na hora, mesmo que alguém a tenha guardado. */
async function lcRevogar() { if (ljEu()) await ljAgir({ acao: 'credencial' }); localStorage.removeItem(LC_CRED); if (lj.dados) lj.dados.claude = false; }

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
  if (cnCel()) return 'este computador usa o conector do celular, e a loja só fala com o Claude pelo aparelho dono do conector';
  const c = ljClienteDe(p.cid);
  if (!c) return 'a pessoa saiu da loja';
  if (!(c.privacidade >= LJ_PRIVACIDADE_CLAUDE)) return 'a pessoa ainda não aceitou o texto novo sobre o uso dos dados. A página dela pede isso ao abrir';
  return lcNunca(p.cid) ? 'a ficha está em Nunca mandar esta ficha' : '';
}
/** O que há no pedido e só dá para ver no app, em palavras. */
const lcSoNoApp = (p, q, nota) => [p.voz && !nota && 'a pergunta, que é um áudio sem anotação', !p.voz && !q && 'a pergunta, que não abriu no aparelho', q && q.detalhes && 'o contexto que a pessoa escreveu', q && (q.nascimento || q.outra) && 'os dados de nascimento', p.sobre && 'a resposta anterior a que se refere'].filter(Boolean);
async function lcMontar() {
  const abertos = lj.dados.pedidos.filter(lcAberto).sort((a, b) => a.prazo - b.prazo), vao = abertos.filter((p) => !lcMotivo(p)).slice(0, LC_MAX), pedidos = [];
  for (const p of vao) {
    const q = await ljAbrirSelo('p' + p.id + p.cif.slice(-12), p.cif), nota = p.nota && await ljAbrirSelo('n' + p.nota.slice(-20), p.nota);
    const so = lcSoNoApp(p, q, nota);
    const jogo = lpPediu(p) ? await lpParaClaude(p, q) : undefined; // só depois de Pedir o texto ao Claude
    pedidos.push({ id: lcCurto(p.id), nome: ljNome(p.cid), servico: p.servico.nome, situacao: LJ_ESTADO[p.estado], pergunta: (p.voz ? nota && nota.texto : q && q.pergunta) || '', veio_por_audio: p.voz ? true : undefined, pedido_em: fcDataHora(p.criado), prazo: fcDataHora(p.prazo), so_no_app: so.length ? so : undefined, jogo });
  }
  return { pedidos, fora_daqui: abertos.length - pedidos.length };
}

let lcFila = Promise.resolve();
/** Manda o que mudou; com o envio desligado, tira o que estiver lá. soTirar: não busca a loja só para mandar. */
function lcSincronizar(soTirar) { const r = lcFila.then(() => lcTrocar(soTirar)); lcFila = r.catch(() => {}); return r; }
async function lcTrocar(soTirar) {
  if (cnCel()) return;
  const ha = LC_ENVIOS.filter((e) => guardado(e.foi, null) || (e.ha && !lcVai(e.id) && e.ha()) || (lcVai(e.id) && !soTirar));
  if (!ha.length) return;
  if (ha.some((e) => lcVai(e.id))) await fnSincronizar(); // pode ter sido desligada na conversa
  if (fnLigada('loja_publicar') && !fnLigada('loja')) fnLojaDesligar(['loja_ajustes']); // desligada pela conversa: não volta sozinha com os pedidos
  let falhou = null;
  for (const e of ha) if (!lcVai(e.id)) {
    if (e.tirar) await e.tirar().catch((x) => { falhou = x; }); // a loja fora do ar não impede de tirar do conector, nem o contrário
    try { await cnPedir('DELETE', e.rota); localStorage.removeItem(e.foi); } catch (x) { falhou = x; }
  }
  if (falhou) throw falhou;
  const vao = ha.filter((e) => lcVai(e.id));
  if (soTirar || !vao.length || !(await fcGarantir())) return; // sem senha, ou o conector foi zerado
  if (!lj.dados) lj.dados = await ljPedir('GET', '');
  for (const e of vao) {
    if (!lcVai(e.id)) continue;
    const k = fcCofre().k, l = await e.montar(), h = await fcResumo(k + JSON.stringify(l)), foi = guardado(e.foi, null);
    if (foi && foi.h === h && Date.now() - foi.quando < LC_DIA) continue;
    guardar(e.foi, { h: '', quando: 0 }); // antes de mandar: se a resposta se perder, desligar ainda tira de lá
    await cnPedir('PUT', e.rota, { cif: await cofreCifrar(k, l) });
    guardar(e.foi, { h, quando: Date.now() });
  }
}
/** Depois de cada busca na loja: limpa os rascunhos de pedidos já fechados e atualiza o conector, em silêncio. */
function lcQuieto() {
  if (lj.dados) {
    lpLimpar();
    const t = guardado(LC_RASC, {}), vivos = new Set(lj.dados.pedidos.filter(lcAberto).map((p) => lcCurto(p.id))), sobram = Object.keys(t).filter((id) => vivos.has(id));
    if (sobram.length !== Object.keys(t).length) guardar(LC_RASC, Object.fromEntries(sobram.map((id) => [id, t[id]])));
  }
  lcSincronizar(!lj.dados).catch(() => {}); // sem os dados da loja, só tira o que foi desligado
}

// ---------------------------------------------------------------- ligar e desligar, na lista de funções
/** Pergunta antes de ligar. Devolve falso se não dá ou se a pessoa não quis. */
async function lcPermitir(id) {
  if (cnCel()) { falar('A loja não se liga ao Claude por este computador: ' + CN_CEL_SO_LA + '.', true); return false; }
  if (!fcCofre()) { falar('Crie a senha primeiro, em Claude, Fichas e consultas.', true); return false; }
  if (!ljEu()) { falar('Ligue a loja primeiro, em Loja, na tela inicial.', true); return false; }
  if (id === 'loja_publicar' && !fnLigada('loja')) { falar('Ligue antes Pedidos da loja, na caixa dela.', true); return false; }
  if (id === 'loja_publicar') return !!(await perguntar('Deixar o Claude publicar respostas na loja? Com isto, a resposta que você aprovar na conversa vai direto para a página da pessoa, e os créditos do pedido são gastos. Não dá para desfazer o que a pessoa já leu. O risco: quem estiver na sua conversa com o Claude, com as fichas destravadas, consegue publicar em seu nome. A permissão fica no conector, cifrada com a sua senha, e só publica em pedido sem resposta: não aprova pagamento, não mexe em saldo, devolução nem na loja. Desligar aqui revoga na hora.', { sim: 'Deixar publicar' }));
  if (id === 'loja_ajustes') return !!(await perguntar('Deixar o Claude editar a loja? Vão ao conector, cifrados com a sua senha, os serviços, os preços, os pacotes, os cupons, as perguntas frequentes, os textos, os prazos e as cores. O Claude propõe a mudança, e ela só entra na loja quando você buscar aqui. Não vão clientes, pedidos, saldos, chave Pix nem o token do bot.', { sim: 'Ligar' }));
  return !!(await perguntar('Mandar ao conector os pedidos da loja sem resposta? A pergunta do cliente passa a ficar no conector, cifrada com a sua senha, e o Claude a lê quando estiver destravado. Vão também o nome, o serviço e o prazo. As cartas e o cálculo, só com signos, casas e aspectos, vão quando você tocar em Pedir o texto ao Claude, no pedido. Data, hora e cidade de nascimento não vão. São dados de outras pessoas, e o que o Claude ler fica no histórico da conversa.', { sim: 'Ligar' }));
}
/** Depois de mudar a função: manda ou tira na hora, e diz se não deu. */
const LC_FALA = { loja: ['Os pedidos sem resposta já estão no conector.', 'Os pedidos saíram do conector.'], loja_ajustes: ['Os ajustes da loja já estão no conector.', 'Os ajustes saíram do conector.'], loja_publicar: ['O Claude já pode publicar, com o seu sim na conversa.', 'A permissão foi revogada.'] };
async function lcMudou(id, sim) {
  const nome = cfFuncao(id).nome, pedidos = id === 'loja';
  if (sim) guardar(LC_ENVIOS.find((e) => e.id === id).foi, { h: '', quando: 0 }); // desligada pela conversa, já saiu de lá: manda de novo mesmo sem mudança
  try {
    await lcSincronizar();
    const fora = pedidos && sim && lj.dados ? lj.dados.pedidos.filter((p) => lcAberto(p) && lcMotivo(p)).length : 0;
    falar(nome + (sim ? ', ligada. ' + LC_FALA[id][0] + (fora ? ' ' + csPlural(fora, 'ficou', 'ficaram') + ' de fora: abra o pedido para saber por quê.' : '') : ', desligada. ' + LC_FALA[id][1]), true);
  } catch (e) { falar((sim ? 'Ligada, mas não consegui mandar agora: ' : id === 'loja_publicar' ? 'Desligada, mas não consegui terminar de revogar a permissão agora: ' : 'Desligada, mas não consegui tirar do conector agora: ') + fcErro(e) + '. Vou tentar de novo quando a tela inicial abrir.', true); }
}

// ---------------------------------------------------------------- o rascunho que veio da conversa
// Guarda também o que a Muse deixou, com de: 'muse', depois que a pessoa toca em Revisar (loja-muse.js).
const lcDe = (r) => (r && r.de === 'muse' ? 'da Muse' : 'do Claude');
const lcRascunho = (p) => (lcAberto(p) ? guardado(LC_RASC, {})[lcCurto(p.id)] || null : null);
function lcTirarRascunho(id) { const t = guardado(LC_RASC, {}); if (!(lcCurto(id) in t)) return; delete t[lcCurto(id)]; guardar(LC_RASC, t); }
/** Guarda só aqui. Nada vai para a loja nem para o cliente. */
GA_OPS['loja.rascunho'] = async (p) => {
  const x = lj.dados && lj.dados.pedidos.find((y) => lcCurto(y.id) === p.alvo);
  if (x && !lcAberto(x)) gaFalta('esse pedido já está ' + LJ_ESTADO[x.estado]);
  const tiragens = (Array.isArray(p.valores.tiragens) ? p.valores.tiragens : []).filter((t) => t && t.id && Array.isArray(t.cartas) && t.cartas.length), q = p.valores.consulta_id && consultas.find((y) => y.id === p.valores.consulta_id);
  guardar(LC_RASC, Object.assign(guardado(LC_RASC, {}), { [p.alvo]: { texto: String(p.valores.texto || ''), tiragens, quando: Date.now(), de: p.deMuse ? 'muse' : undefined, audio: p.deMuse && p.valores.audio ? String(p.valores.audio) : undefined } }));
  if (x && q && !q.loja && !ljConsultaDe(x)) { q.loja = x.id; q.lojaPedidos = [x.id]; csSalvarQ(); } // Abrir a consulta, no pedido, leva à que o Claude criou
  return 'feito';
};
/** Uma tiragem do rascunho. Se ela está guardada aqui, vale a daqui. */
const lcTiragem = (t) => ljDaTiragem(historico.find((h) => h.id === t.id) || fcTiragem(Object.assign({ titulo: '', pergunta: '', recado: '', nota: '' }, t), { id: '', data: Date.now() }, { id: '', nome: '' }), t.leitura);
/** Sem resposta da loja, a mudança espera; recusa da loja é definitiva. */
async function lcNaLoja(f) { try { return await f(); } catch (e) { if (!e.status || e.status >= 500 || e.status === 429) throw new GaDepois(e.message); return gaFalta(e.message.replace(/\.$/, '')); } }
/** Mudança nos ajustes da loja: confere com as regras das telas sobre o que está na loja agora, e publica. */
GA_OPS['loja.mudar'] = async (p) => {
  const R = LJ_REGRAS, regra = (f) => { try { return f(); } catch (e) { if (e instanceof R.Problema) gaFalta(e.message.replace(/\.$/, '')); throw e; } }, caminhos = Object.keys(p.valores);
  if (!ljEu()) gaFalta('a loja não está ligada neste aparelho');
  regra(() => caminhos.forEach(R.podeMudar));
  const c = (await lcNaLoja(() => ljPedir('GET', ''))).config, nova = structuredClone(c), item = (x) => x.split('/').slice(0, 2).join('/');
  const sumiu = caminhos.find((x) => x.split('/').length === 3 && !R.ler(c, item(x)) && !p.valores[item(x)]);
  if (sumiu) gaFalta('não está mais na loja: ' + R.falarCaminho(c, item(sumiu)));
  if (caminhos.some((x) => /^(servicos|pacotes|cupons|faq)\/[^/]+$/.test(x) && p.valores[x] === null && R.ler(c, x)) && !(await gaPerguntar(p, 'Mudar a loja', 'O que já foi comprado ou pedido continua.'))) return 'recusado';
  const r = await gaCampos(p, 'a loja', (x) => { const v = R.ler(c, x); return v === undefined ? null : v; }, (x, v) => regra(() => R.por(nova, x, v)), (x) => R.falarCaminho(c, x), (x, v) => R.falarValor(c, x, v));
  if (r !== 'feito') return r;
  const { muda } = regra(() => R.fechar(c, nova, isoDoDia(Date.now())));
  if (!Object.keys(muda).length) return 'nada';
  await lcNaLoja(() => ljPedir('PUT', '/config', muda));
  await ljAtualizar().catch(() => {}); // já está publicado: a tela se acerta na próxima busca
  return 'feito';
};
$('lj-claude').onclick = () => fcBuscar();
/** A parte do Claude na tela de um pedido: pedir, buscar e o rascunho que veio. */
function lcNoPedido(p) {
  if (!lcAberto(p)) return [];
  const r = lcRascunho(p), motivo = lcMotivo(p), pediu = lpPediu(p) && lcVai('loja'), nome = ljNome(p.cid), noCampo = r && $('lq-texto').value === r.texto, x = lpQual(p.servico);
  const pedir = !motivo && ljBotao('Pedir o texto ao Claude', () => lpPedir(p), r || pediu ? '' : 'principal'), abrir = pediu && !r && ljBotao('Abrir o Claude', lpAbrirClaude, 'principal');
  if (pedir) pedir.setAttribute('aria-describedby', 'lq-claude-d'); if (abrir) abrir.id = 'lq-abrir-claude';
  return [motivo && ljP('Este pedido não vai para o Claude: ' + motivo + '.'), pedir,
    pedir && ljEl('p', { id: 'lq-claude-d', classe: 'ajuda' }, (pediu ? 'Já foi: o que mudar aqui vai sozinho. ' : '') + 'Vão a pergunta, o nome, o serviço, o prazo' + (x ? (ljClienteDe(p.cid).privacidade >= LJ_PRIVACIDADE_CALCULO ? ' e o cálculo, só com ' + (x === 'calculos' ? 'os números' : 'signos, casas e aspectos') : '. O cálculo ainda não vai: ' + nome + ' precisa aceitar o texto novo sobre o uso dos dados, que a página mostra ao abrir') : ' e as cartas que saíram') + '. Data, hora e cidade de nascimento, contato e contexto não vão. O conector fica destravado por ' + fcTempoFala() + '.'), abrir,
    !motivo && fcCofre() && fnLigada('loja') && ljBotao(FC_BUSCAR, async () => {
      const antes = r ? r.quando : 0; await fcBuscar(); if (telaAtual !== 'loja-pedido' || lj.pedido !== p.id) return;
      await LJ_TELAS['loja-pedido'](); const n = lcRascunho(p); if (n && n.quando !== antes && $('lq-texto').value === n.texto) $('lq-texto').focus();
    }, pediu && !r ? 'principal' : ''),
    r && ljP(noCampo ? 'O rascunho ' + lcDe(r) + ' está no campo de resposta' + (r.tiragens && r.tiragens.length ? ', com ' + csPlural(r.tiragens.length, 'tiragem', 'tiragens') : '') + '. Só você vê. Nada vai para ' + nome + ' antes de você publicar.' : 'Há um rascunho ' + lcDe(r) + ' diferente do que está no campo. Só você vê.'), r && !noCampo && ljP(r.texto, 'texto-loja'),
    r && !noCampo && ljBotao('Revisar o rascunho ' + lcDe(r), async () => {
      const c = $('lq-texto');
      if (c.value.trim() && !(await perguntar('O campo de resposta já tem um texto. Trocar pelo rascunho ' + lcDe(r) + '?', { sim: 'Trocar' }))) return;
      c.value = r.texto; lpPorRascunho(p); await LJ_TELAS['loja-pedido'](); const n = lj.tir.length; (n ? $('lq-tiragens-d') : c).focus(); falar(n ? 'O rascunho está no campo de resposta, com ' + csPlural(n, 'tiragem', 'tiragens') + '. Leia, mude o que quiser e publique.' : 'O rascunho está no campo de resposta. Leia, mude o que quiser e publique.');
    }, 'principal'),
    r && ljBotao('Apagar o rascunho ' + lcDe(r), async () => { if (!(await perguntar('Apagar o rascunho ' + lcDe(r) + '?', { sim: 'Apagar' }))) return; if ($('lq-texto').value === r.texto) $('lq-texto').value = ''; lcTirarRascunho(p.id); if (lj.doClaude === p.id) lj.doClaude = ''; lj.tirDe = ''; await LJ_TELAS['loja-pedido'](); falar('Apagado.'); })];
}
/** A resposta deste pedido já foi para a loja: o rascunho do Claude que estava no campo cumpriu o papel. */
function lcUsado(id) { if (lj.doClaude === id) { lcTirarRascunho(id); lj.doClaude = ''; } }

lcQuieto();
