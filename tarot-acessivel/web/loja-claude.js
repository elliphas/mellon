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
//   Os ajustes da loja vão à parte, com a função 'loja_ajustes': só o que LJ_REGRAS.paraClaude deixa. Nada de cliente, saldo, chave Pix nem token.
//   A mudança feita na conversa só entra em Buscar, é conferida aqui com as regras das telas e então publicada na loja.
'use strict';

const LC_FOI = 'anima.lojaClaudeFoi', LC_RASC = 'anima.lojaClaudeRascunhos'; // {h, quando}; {código curto: {texto, quando}}
const LC_MAX = 100, LC_DIA = 86400000;
const lcCurto = (id) => String(id).slice(0, 6); // o mesmo código que o bot mostra
const lcAberto = (p) => ['novo', 'aceito'].includes(p.estado);
const lcVai = (id) => !!(fcCofre() && ljEu() && fnLigada(id || 'loja'));
const LC_ENVIOS = [{ id: 'loja', rota: '/api/loja', foi: LC_FOI, montar: () => lcMontar() }, { id: 'loja_ajustes', rota: '/api/loja/ajustes', foi: 'anima.lojaClaudeAjustesFoi', montar: () => LJ_REGRAS.paraClaude(lj.dados.config) }];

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
/** Manda o que mudou; com o envio desligado, tira o que estiver lá. soTirar: não busca a loja só para mandar. */
function lcSincronizar(soTirar) { const r = lcFila.then(() => lcTrocar(soTirar)); lcFila = r.catch(() => {}); return r; }
async function lcTrocar(soTirar) {
  const ha = LC_ENVIOS.filter((e) => guardado(e.foi, null) || (lcVai(e.id) && !soTirar));
  if (!ha.length) return;
  if (ha.some((e) => lcVai(e.id))) await fnSincronizar(); // pode ter sido desligada na conversa
  for (const e of ha) if (!lcVai(e.id)) { await cnPedir('DELETE', e.rota); localStorage.removeItem(e.foi); }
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
    const t = guardado(LC_RASC, {}), vivos = new Set(lj.dados.pedidos.filter(lcAberto).map((p) => lcCurto(p.id))), sobram = Object.keys(t).filter((id) => vivos.has(id));
    if (sobram.length !== Object.keys(t).length) guardar(LC_RASC, Object.fromEntries(sobram.map((id) => [id, t[id]])));
  }
  lcSincronizar(!lj.dados).catch(() => {}); // sem os dados da loja, só tira o que foi desligado
}

// ---------------------------------------------------------------- ligar e desligar, na lista de funções
/** Pergunta antes de ligar. Devolve falso se não dá ou se a pessoa não quis. */
async function lcPermitir(id) {
  if (!fcCofre()) { falar('Crie a senha primeiro, em Perfil e ajustes, Fichas e consultas no Claude.', true); return false; }
  if (!ljEu()) { falar('Ligue a loja primeiro, em Perfil e ajustes, Loja.', true); return false; }
  if (id === 'loja_ajustes') return !!(await perguntar('Deixar o Claude editar a loja? Vão ao conector, cifrados com a sua senha, os serviços, os preços, os pacotes, os cupons, as perguntas frequentes, os textos, os prazos e as cores. O Claude propõe a mudança, e ela só entra na loja quando você buscar aqui. Não vão clientes, pedidos, saldos, chave Pix nem o token do bot.', { sim: 'Ligar' }));
  return !!(await perguntar('Mandar ao conector os pedidos da loja sem resposta? A pergunta do cliente passa a ficar no conector, cifrada com a sua senha, e o Claude a lê quando estiver destravado. Vão também o nome, o serviço e o prazo. São dados de outras pessoas, e o que o Claude ler fica no histórico da conversa.', { sim: 'Ligar' }));
}
/** Depois de mudar a função: manda ou tira na hora, e diz se não deu. */
async function lcMudou(id, sim) {
  const nome = cfFuncao(id).nome, pedidos = id === 'loja';
  if (sim) guardar(LC_ENVIOS.find((e) => e.id === id).foi, { h: '', quando: 0 }); // desligada pela conversa, já saiu de lá: manda de novo mesmo sem mudança
  try {
    await lcSincronizar();
    const fora = pedidos && sim && lj.dados ? lj.dados.pedidos.filter((p) => lcAberto(p) && lcMotivo(p)).length : 0;
    falar(nome + (sim ? ', ligada. ' + (pedidos ? 'Os pedidos sem resposta já estão no conector.' : 'Os ajustes da loja já estão no conector.') + (fora ? ' ' + csPlural(fora, 'ficou', 'ficaram') + ' de fora: abra o pedido para saber por quê.' : '') : ', desligada. ' + (pedidos ? 'Os pedidos saíram do conector.' : 'Os ajustes saíram do conector.')), true);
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
