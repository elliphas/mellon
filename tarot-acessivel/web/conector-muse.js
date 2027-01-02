// Ânima: a caixa da Muse no conector. Carregado depois de conector-gerir.js, loja-muse.js e tapar.js. No servidor: conector/muse.mjs. Para a Muse ler: conector/MUSE.md.
//
// É outra caixa, com chave, senha, funções, envios e registro só dela. A do Claude não é lida nem mudada daqui.
//   Fica tudo em MU_CFG, fora da cópia de segurança (como tudo de anima.conector): uma cópia antiga não devolve autorização tirada.
// Regras:
//   Tudo nasce desligado: a caixa, cada função, cada envio e cada ficha.
//   Ficha, consulta, tiragem, cobrança e lembrete só vão se a pessoa estiver marcada em Autorizada para a Muse. Nunca mandar esta ficha vale mais, e tira a marca.
//   Todas as fichas autorizadas (todas), desligada de fábrica, dispensa a marca: vale para as de agora e as novas, em todos os perfis. Ficam de fora as desmarcadas à mão (fora), as em Nunca mandar e quem é da loja e não aceitou o texto (semAceite guarda a última resposta, para valer sem internet e depois de a loja sair do aparelho).
//   Texto que cita quem não está autorizado vai com o nome tapado (MU_FORA); material, diário e modelo que cita fica de fora inteiro. Só reconhece quem tem ficha.
//   Sinastria não vai: tem dados de outra pessoa.
//   O que a Muse pediu só entra em Buscar da Muse, depois de a lista ser mostrada e aceita.
//   Uma chave só: números e relatos da loja, que antes só a ponte dava, são duas funções daqui. O app cria na loja uma permissão que só lê isto (muLeitura) e a põe na caixa, cifrada. A chave da ponte não entra, e a ponte pode ficar desligada.
//   Loja: só pedido de quem aceitou o texto que fala da Muse, com contato, link, código, data e valor tapados. Cálculo não vai.
//   O computador que usa o conector do celular não tem caixa da Muse: ela se cuida no celular.
'use strict';

const MU_CFG = 'anima.conectorMuse';
const MU_FORA = '[fora: outra pessoa]', MU_SINASTRIA = '[fora: sinastria, porque tem dados de outra pessoa]', MU_TAPADO = /\[fora: /;
const MU_BUSCAR = 'Buscar da Muse';
const muCfg = () => Object.assign({ dona: '', ativa: false, cofre: null, minutos: 30, zerado: 0, ligadas: {}, fnQuando: 0, fnSujo: false, aut: {}, todas: 0, fora: {}, semAceite: {}, tirar: {}, opc: {}, memoria: false, fichas: {}, retratos: {}, env: {}, baralhos: {}, loja: {}, padrao: null, resultado: '' }, guardado(MU_CFG, {}));
/** Lê, muda e guarda de uma vez, para duas esperas não se atropelarem. */
function muMudar(f) { const c = muCfg(); f(c); guardar(MU_CFG, c); return c; }
const muAtiva = () => !cnCel() && muCfg().ativa;
const muCofre = () => (muAtiva() ? muCfg().cofre : null);
const muOpc = (p) => Object.assign({ mandar: false, nasc: false, notas: false, historico: false, retrato: false }, muCfg().opc[p || perfilId]);
const muLigada = (id) => muCfg().ligadas[id] === true;
const muChaveDela = async () => 'muse_' + seloHex(await seloResumo('muse:' + muCfg().dona));
async function muPedir(metodo, caminho, corpo) {
  if (!muCfg().dona || cnCel()) throw new Error('a caixa da Muse não está ligada neste aparelho');
  try { return await cnPedirCom(muCfg().dona, metodo, caminho.replace(/^\/api/, '/api/muse'), corpo); } catch (e) {
    if (e.status === 404) throw Object.assign(new Error('o conector que está no ar ainda não conhece a Muse'), { status: 404 });
    throw e;
  }
}

// ---------------------------------------------------------------- quem está autorizado
let muLido = { bruto: null, c: null };
/** A configuração só para ler, sem abrir de novo se nada mudou: é perguntada ficha por ficha. */
function muLer() { const bruto = localStorage.getItem(chaveReal(MU_CFG)); if (!muLido.c || muLido.bruto !== bruto) muLido = { bruto, c: muCfg() }; return muLido.c; }
function muAutorizada(c) { if (!c || c.semClaude) return false; const m = muLer(); return !!(m.aut[c.id] || (m.todas && !m.fora[c.id] && !muSemAceite(c))); }
const muNomes = (t) => csSemAcento(t).replace(/\s+/g, ' ').trim();
/** Todas as fichas, de todos os perfis deste aparelho. */
function muTodas() {
  return perfis.flatMap((p) => { if (p.id === perfilId) return consulentes; try { return JSON.parse(localStorage.getItem(chaveReal(CS_C, p.id))) || []; } catch (e) { return []; } });
}
/** Quem procura e tapa nomes de quem não está autorizado: {cita(objeto), tapar(objeto)}. Nome inteiro sempre; o primeiro nome, se não for também o de alguém autorizado nem o de quem atende. */
function muFiltro() {
  const todas = muTodas(), livres = new Set(todas.filter(muAutorizada).map((c) => muNomes(c.nome).split(' ')[0]).concat(muNomes(CFG.oraculista || '').split(' ')[0]));
  const certos = new Set(todas.filter(muAutorizada).map((c) => muNomes(c.nome))), nomes = new Set();
  todas.filter((c) => !muAutorizada(c)).forEach((c) => { const n = muNomes(c.nome), um = n.split(' ')[0]; if (n.length > 1 && !certos.has(n)) nomes.add(n); if (um.length > 2 && !livres.has(um)) nomes.add(um); });
  const re = nomes.size ? new RegExp('(?<![\\p{L}\\p{N}])(?:' + [...nomes].sort((a, b) => b.length - a.length).map((n) => n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/ /g, '\\s+')).join('|') + ')(?![\\p{L}\\p{N}])', 'gu') : null;
  // letra por letra, para o lugar achado sem acento ser o mesmo no texto
  const lisa = (s) => Array.from(s, (l) => { const x = l.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase(); return x.length === l.length ? x : l; }).join('');
  const texto = (v) => { if (!re) return v; const s = v.normalize('NFC'); let r = '', fim = 0; for (const m of lisa(s).matchAll(re)) { r += s.slice(fim, m.index) + MU_FORA; fim = m.index + m[0].length; } return fim ? r + s.slice(fim) : v; };
  // nome de carta e de baralho não é nome de pessoa
  const NAO = new Set(['id', 'nome', 'consulente', 'cliente', 'cartas', 'baralho', 'nome_baralho', 'tiragem', 'tiragem_id', 'consulta_id', 'ligada', 'perfil', 'quem_atende', 'oraculo', 'k']);
  const tapar = (o, chave) => (typeof o === 'string' ? (NAO.has(chave) ? o : texto(o)) : Array.isArray(o) ? (NAO.has(chave) ? o : o.map((x) => tapar(x, chave))) : o && typeof o === 'object' ? (NAO.has(chave) ? o : Object.fromEntries(Object.entries(o).map(([k, v]) => [k, tapar(v, k)]))) : o);
  const cita = (o) => (typeof o === 'string' ? texto(o) !== o : !!o && typeof o === 'object' && Object.values(o).some(cita));
  const deQuem = (nome) => !nome || !nome.trim() || certos.has(muNomes(nome)); // nome solto só passa se for de alguém autorizado
  return { cita, tapar, deQuem };
}
/** Sem a sinastria: quem é a outra pessoa não autorizou. */
function muSemSinastria(l) {
  const nome = csNomeOraculo('sinastria');
  return l.map((x) => (x.oraculo === nome ? Object.assign({}, x, { titulo: 'Sinastria', texto: MU_SINASTRIA, pergunta: '', recado: '' }, x.nota ? { nota: MU_SINASTRIA } : {}, x.anotacao ? { anotacao: MU_SINASTRIA } : {}) : x));
}
function muMontarFicha(c, filtro) {
  const f = fcMontar(c, muOpc());
  if (f.consultas) f.consultas.forEach((q) => { q.resultados = muSemSinastria(q.resultados); });
  if (f.tiragens_avulsas) f.tiragens_avulsas = muSemSinastria(f.tiragens_avulsas);
  return filtro.tapar(f);
}
const muConsultaVai = (q) => !!q && (csEhEu(q) || muAutorizada(csConsulente(q.consulenteId)));
function muPacote(q) { const p = cnPacote(q); p.itens = muSemSinastria(p.itens); return muFiltro().tapar(p); }
function muRetrato() {
  const filtro = muFiltro(), r = gaRetrato((o, id) => (id ? !muAutorizada(csConsulente(id)) : o.paginas ? filtro.cita(o) || o.paginas.some((p) => p.tipo === 'capa' && !filtro.deQuem(p.cliente)) : !filtro.deQuem(o.cliente)), muOpc().notas);
  ['guardadas', 'cobrancas', 'baralhos'].forEach((k) => { r[k] = filtro.tapar(r[k]); });
  r.tiragens_minhas = r.tiragens_minhas.filter((t) => !filtro.cita(t.papeis) && !filtro.cita(t.nome)); r.combos = r.combos.filter((m) => m.fixo || !filtro.cita(m.nome));
  return r;
}
/** Se um registro da agenda, do diário, dos significados ou dos modelos pode ir. */
const muMemPode = (v, filtro) => (v.consulente_id ? muAutorizada(csConsulente(v.consulente_id)) : filtro.deQuem(v.consulente)) && !filtro.cita(Object.assign({}, v, { consulente: '' }));

// ---------------------------------------------------------------- mandar
/** Zerada pela conversa ou por aqui: nada volta a ir sozinho. A chave, as funções e as fichas autorizadas continuam. */
function muEsquecerEnvios(zerado) {
  muMudar((c) => { Object.assign(c, { cofre: null, zerado, memoria: false, fichas: {}, retratos: {}, env: {}, baralhos: {}, loja: {}, tirar: {}, padrao: null }); delete c.ligadas.pix; Object.values(c.opc).forEach((o) => { o.mandar = false; o.retrato = false; }); });
  muLojaDesligar();
}
async function muEstado() { const e = await muPedir('GET', '/api/cofre'); if ((e.zerado || 0) !== muCfg().zerado) muEsquecerEnvios(e.zerado || 0); return e; }
async function muGarantir() {
  if (!muAtiva()) return false;
  const e = await muEstado(), c = muCofre(); if (!c) return false;
  if (!e.existe) { await muPedir('PUT', '/api/cofre', Object.assign({ minutos: muCfg().minutos }, c)); muMudar((x) => { Object.assign(x, { fichas: {}, retratos: {}, env: {}, loja: {} }); }); } // 30 dias sem uso: o servidor esqueceu
  return true;
}
let muFnFila = Promise.resolve();
function muFuncoes() { const r = muFnFila.then(muFnTrocar); muFnFila = r.catch(() => {}); return r; }
async function muFnTrocar() {
  if (!muAtiva()) return '';
  const p = muCfg();
  if (p.fnSujo || !p.fnQuando) {
    const f = (await muPedir('PUT', '/api/funcoes', { ligadas: p.ligadas })).funcoes;
    muMudar((c) => { Object.keys(p.ligadas).forEach((id) => { if (p.ligadas[id] === true && f.ligadas[id] !== true) p.ligadas[id] = c.ligadas[id] = false; }); c.fnQuando = f.quando; c.fnSujo = JSON.stringify(c.ligadas) !== JSON.stringify(p.ligadas); }); return 'foi';
  }
  const la = (await muPedir('GET', '/api/funcoes')).funcoes;
  if (!la) { muMudar((c) => { c.fnSujo = true; }); return muFnTrocar(); }
  if (la.quando === p.fnQuando || muCfg().fnSujo) return '';
  muMudar((c) => { Object.keys(c.ligadas).forEach((id) => { if ((la.ligadas || {})[id] !== true) c.ligadas[id] = false; }); c.fnQuando = la.quando; }); // pela conversa só se desliga
  return 'veio';
}
async function muMandarFichas(k) {
  const o = muOpc(), vao = o.mandar ? consulentes.filter(muAutorizada) : [], ids = new Set(vao.map((c) => c.id)), valem = new Set(muTodas().filter(muAutorizada).map((c) => c.id)), filtro = muFiltro(); let foram = 0, sairam = 0;
  for (const [id, v] of Object.entries(muCfg().fichas)) {
    if (v.p === perfilId ? ids.has(id) : perfis.some((p) => p.id === v.p) && valem.has(id)) continue;
    await muPedir('DELETE', '/api/ficha/' + id); muMudar((c) => { delete c.fichas[id]; }); sairam++;
  }
  for (const c of vao) {
    const f = muMontarFicha(c, filtro), h = await fcResumo(k + JSON.stringify(f)), antes = muCfg().fichas[c.id]; if (antes && antes.h === h) continue;
    if (!muAutorizada(c)) continue; // desmarcada enquanto mandava
    muMudar((x) => { x.fichas[c.id] = { h: '', p: perfilId }; }); // antes de mandar: se a resposta se perder, ainda se tira de lá
    await muPedir('PUT', '/api/ficha/' + c.id, { autorizada: true, resumo: await cofreCifrar(k, { nome: f.nome, nascimento: f.nascimento, perfil: f.perfil, quem_atende: f.quem_atende, consultas: f.consultas && f.consultas.length, ultima_atividade: o.historico ? isoDoDia(csUltimaAtividade(c)) : undefined }), ficha: await cofreCifrar(k, f) });
    muMudar((x) => { x.fichas[c.id] = { h, p: perfilId }; }); foram++;
  }
  return { foram, sairam, total: vao.length };
}
/** O que a Muse mudou na memória e ainda não foi buscado: [{col, id, quando, apagado, v}]. */
async function muMemNova(k) {
  const l = [], t = mmTudo();
  for (const x of (await muPedir('GET', '/api/memoria')).itens) {
    const meu = x.col in MM_COLECOES && t[x.col][x.id]; if (!(x.col in MM_COLECOES) || (meu ? meu.quando >= x.quando : x.apagado)) continue;
    if (!x.apagado && x.cif) { try { x.v = await cofreDecifrar(k, x.cif); } catch (e) { continue; } }
    l.push(x);
  }
  return l;
}
async function muMandarMemoria(k) {
  const vai = muCfg().memoria, la = new Map((await muPedir('GET', '/api/memoria')).itens.map((x) => [x.col + '/' + x.id, x])); if (!vai && !la.size) return;
  const t = mmTudo(), filtro = muFiltro(), vao = [];
  for (const col of Object.keys(MM_COLECOES)) for (const [id, r] of Object.entries(t[col])) {
    if (!mmDaqui(r)) continue;
    const l = la.get(col + '/' + id);
    if (!r.apagado && !muMemPode(r.v, filtro)) { if (l) await muPedir('DELETE', '/api/memoria/' + col + '/' + id); continue; }
    if (l ? l.quando >= r.quando : r.apagado || !vai) continue;
    if (!muLigada(col)) continue;
    vao.push(Object.assign({ col, id, quando: r.quando }, r.apagado ? { apagado: true } : MM_COLECOES[col] ? { cif: await cofreCifrar(k, r.v) } : { v: r.v }));
  }
  for (let i = 0; i < vao.length; i += 100) await muPedir('PUT', '/api/memoria', { itens: vao.slice(i, i + 100) });
}
async function muMandarRetrato(k) {
  const vai = muOpc().retrato;
  for (const p of Object.keys(muCfg().retratos)) if (p === perfilId ? !vai : !perfis.some((x) => x.id === p)) { await muPedir('DELETE', '/api/retrato/' + p); muMudar((c) => { delete c.retratos[p]; }); }
  if (!vai) return;
  const r = muRetrato(), h = await fcResumo(k + JSON.stringify(r)); if (muCfg().retratos[perfilId] === h) return;
  muMudar((c) => { c.retratos[perfilId] = ''; }); await muPedir('PUT', '/api/retrato/' + perfilId, { cif: await cofreCifrar(k, r) }); muMudar((c) => { c.retratos[perfilId] = h; });
}
const muJogo = () => { const { principal, apoio, estilo } = pjLer(); return { principal, apoio, estilo }; };
/** O padrão de jogo daqui vai; o que ela mudou e ainda não foi buscado não se perde. */
async function muMandarPadrao() {
  if (!muLigada('padrao')) return;
  const j = muJogo(); if (muFiltro().cita(j.estilo || '')) j.estilo = '';
  const h = JSON.stringify(j), foi = muCfg().padrao; if (foi && foi.h === h) return;
  const la = (await muPedir('GET', '/api/padrao')).padrao; if (la && (!foi || la.quando !== foi.quando)) return;
  const r = (await muPedir('PUT', '/api/padrao', j)).padrao; muMudar((c) => { c.padrao = { h, quando: r.quando }; });
}
/** Tira da caixa tudo o que é de uma pessoa, também o que a Muse fez para ela e não foi buscado. */
async function muTirarPessoa(cid, k) {
  await muPedir('DELETE', '/api/ficha/' + cid);
  const minhas = new Set(consultas.filter((q) => q.consulenteId === cid).map((q) => q.id)); for (const id of minhas) if (muCfg().env[id]) await muPedir('DELETE', '/api/consulta/' + id);
  if (k) {
    const { novas, caixa, pedidos } = await muPedir('GET', '/api/novas'), abrir = async (x) => { try { return await cofreDecifrar(k, x.cif); } catch (e) { return {}; } };
    for (const x of novas) if (minhas.has(x.id) || (await abrir(x)).consulente_id === cid) { minhas.add(x.id); await muPedir('DELETE', '/api/consulta/' + x.id); }
    for (const x of caixa || []) { const n = await abrir(x); if (n.consulente_id === cid || minhas.has(n.consulta_id)) await muPedir('DELETE', '/api/caixa/' + x.id); }
    for (const x of pedidos || []) { const p = await abrir(x); if ([p.pessoa, p.alvo, (p.valores || {}).consulenteId, (p.valores || {}).de].includes(cid) || minhas.has(gaDaConsulta(p))) await muPedir('DELETE', '/api/pedido/' + x.id); }
    for (const x of (await muPedir('GET', '/api/memoria')).itens) if (x.cif && (await abrir(x)).consulente_id === cid) await muPedir('DELETE', '/api/memoria/' + x.col + '/' + x.id);
  }
  muMudar((c) => { delete c.fichas[cid]; delete c.tirar[cid]; minhas.forEach((id) => { delete c.env[id]; }); });
}
let muFila = Promise.resolve();
/** Manda o que mudou e tira o que não pode mais estar lá. Uma troca por vez. */
function muSincronizar() { const r = muFila.then(muTrocar); muFila = r.catch(() => {}); return r; }
async function muTrocar() {
  if (!muAtiva()) return null;
  // marcada em Nunca mandar por outro caminho, como a sincronia dos perfis, apagada, ou sem Todas as fichas autorizadas: a autorização cai de vez, e o que é da pessoa sai
  muAnotarAceite(); const valem = new Set(muTodas().filter(muAutorizada).map((c) => c.id)), caem = Object.keys(Object.assign({}, muCfg().aut, muCfg().fichas)).filter((id) => !valem.has(id));
  if (caem.length) muMudar((c) => caem.forEach((id) => { delete c.aut[id]; c.tirar[id] = true; }));
  await muFuncoes();
  if (!(await muGarantir())) { if (ljEu() && !muCofre()) await muRevogarNaLoja(); return null; } // zerada pela conversa: a loja não fica com permissão solta
  const k = muCofre().k; let r = null, falhou = null; const tentar = async (f) => { try { return await f(); } catch (e) { falhou = falhou || e; return null; } };
  for (const id of Object.keys(muCfg().tirar)) await tentar(() => muTirarPessoa(id, k));
  r = await tentar(() => muMandarFichas(k));
  for (const id of Object.keys(muCfg().env)) { const q = consultas.find((x) => x.id === id); if (q && !muConsultaVai(q)) await tentar(async () => { await muPedir('DELETE', '/api/consulta/' + id); muMudar((c) => { delete c.env[id]; }); }); }
  await tentar(() => muMandarMemoria(k)); await tentar(() => muMandarRetrato(k)); await tentar(muMandarPadrao); await tentar(() => muMandarLoja(k));
  for (const id of Object.keys(muCfg().baralhos)) if (!acharBaralho(id)) await tentar(() => muTirarBaralho(id));
  if (falhou) throw falhou;
  return r;
}
let muVez = 0;
/** Em silêncio, na tela inicial e quando a loja atualiza. */
function muQuieto(agora) {
  if (!muAtiva() || (!agora && Date.now() - muVez < 120000)) return;
  muVez = Date.now(); setTimeout(() => muSincronizar().catch(() => {}), agora ? 0 : 5000);
}

// ---------------------------------------------------------------- a loja
const MU_LOJA = ['loja', 'loja_ajustes', 'loja_publicar', 'loja_numeros', 'loja_relatos', 'loja_na_hora'], MU_ROTA = { loja: '/api/loja', loja_ajustes: '/api/loja/ajustes', loja_publicar: '/api/loja/publicar', loja_numeros: '/api/loja/numeros', loja_relatos: '/api/loja/relatos', loja_na_hora: '/api/loja/nahora' };
const MU_AREA = { loja_numeros: 'gestao', loja_relatos: 'relatos', loja: 'rascunhos', loja_ajustes: 'apresentacao', loja_na_hora: 'nahora' }; // os nomes que a loja usa, os mesmos da ponte e na mesma ordem. De rascunhos, a caixa só usa o áudio; de apresentacao, só o flyer
const muLojaVai = (id) => !!(muCofre() && ljEu() && muLigada(id) && Object.entries(CF_CAI).every(([de, cai]) => id !== cai || muLigada(de)));
async function muMontarLoja() {
  const abertos = lj.dados.pedidos.filter(lcAberto).sort((a, b) => a.prazo - b.prazo), vao = abertos.filter((p) => !pmMotivo(p)).slice(0, LC_MAX), filtro = muFiltro(), pedidos = [];
  for (const p of vao) {
    const o = await pmMontar(p), jogo = o.jogo.length ? { tiragens: o.jogo } : undefined;
    pedidos.push({ id: lcCurto(p.id), nome: ljNome(p.cid), servico: p.servico.nome, situacao: LJ_ESTADO[p.estado], pergunta: filtro.tapar(taparDados(o.pergunta, '', LJ_MAX.pergunta)), veio_por_audio: o.voz || undefined, pedido_em: fcDataHora(p.criado), prazo: fcDataHora(p.prazo), so_no_app: o.so.length ? o.so : undefined, jogo });
  }
  return { pedidos, fora_daqui: abertos.length - pedidos.length, chave: (await muLeitura()).chave }; // a chave é a que manda o áudio da resposta
}
async function muCredencial() {
  let c = muCfg().cred;
  if (!c || !c.posta || !lj.dados.museConector) {
    c = c || { chave: seloSorte(32) }; muMudar((x) => { x.cred = c; });
    await ljAgir({ acao: 'credencialMuse', resumo: seloHex(await seloResumo('loja-muse:' + c.chave)) }); c.posta = true; muMudar((x) => { x.cred = c; }); lj.dados.museConector = true;
  }
  return { chave: c.chave };
}
async function muRevogarPublicar() { if (ljEu() && muCfg().cred) await ljAgir({ acao: 'credencialMuse' }); muMudar((c) => { delete c.cred; }); if (lj.dados) lj.dados.museConector = false; }
const muSemFlyer = () => !!lj.dados && !lj.dados.flyers; // loja antiga no ar: ainda não conhece o flyer
const muAreas = () => Object.keys(MU_AREA).filter((id) => muLojaVai(id) && !(id === 'loja_ajustes' && muSemFlyer())).map((id) => MU_AREA[id]);
/** A permissão de ler números e relatos, de mandar áudio de resposta e de sugerir e publicar flyer, com as áreas ligadas agora. O par que abre os relatos é o mesmo da ponte (PN_PAR), porque a página fecha uma cópia só; a parte particular vai trancada com esta permissão. */
async function muLeitura() {
  const areas = muAreas(), l = muCfg().ler, quer = areas.join();
  if (l && l.areas === quer && (lj.dados.museCaixa || []).join() === quer) return { chave: l.chave };
  if (!areas.length) return muRevogarLeitura();
  const chave = (l && l.chave) || seloSorte(32), corpo = { acao: 'caixaMuse', areas, resumo: seloHex(await seloResumo('loja-caixa:' + chave)) }; muMudar((c) => { c.ler = { chave, areas: '' }; });
  if (areas.includes('relatos')) { const par = guardado(PN_PAR, null) || await seloPar(); guardar(PN_PAR, par); Object.assign(corpo, { pub: par.pub, priv: await cofreCifrar(cofreB64(await seloResumo('loja-caixa-selo:' + chave)), par.priv) }); }
  await ljAgir(corpo); muMudar((c) => { c.ler = { chave, areas: quer }; }); lj.dados.museCaixa = areas; return { chave };
}
async function muRevogarLeitura() { if (ljEu() && muCfg().ler) await ljAgir({ acao: 'caixaMuse' }); muMudar((c) => { delete c.ler; }); if (lj.dados) lj.dados.museCaixa = []; }
/** O que a caixa pode fazer direto na loja deixa de valer. */
async function muRevogarNaLoja() { if (muCfg().cred) await muRevogarPublicar(); if (muCfg().ler) await muRevogarLeitura(); }
async function muMandarLoja(k) {
  const caem = Object.entries(CF_CAI).filter(([de, cai]) => muLigada(cai) && !muLigada(de)); if (caem.length) { muMudar((c) => { caem.forEach(([, cai]) => { c.ligadas[cai] = false; }); c.fnSujo = true; }); await muFuncoes(); }
  for (const id of MU_LOJA) if (!muLojaVai(id)) {
    if (id === 'loja_publicar' && muCfg().cred) await muRevogarPublicar();
    if (id in muCfg().loja) { await muPedir('DELETE', MU_ROTA[id]); muMudar((c) => { delete c.loja[id]; }); }
  }
  if (muCfg().ler && !muAreas().length) await muRevogarLeitura();
  if (!lj.dados) return;
  if (muCfg().ler) await muLeitura();
  for (const id of MU_LOJA) {
    if (!muLojaVai(id)) continue;
    const o = id === 'loja' ? await muMontarLoja() : id === 'loja_ajustes' ? Object.assign(LJ_REGRAS.paraClaude(lj.dados.config), muSemFlyer() ? {} : { chave: (await muLeitura()).chave }) : MU_AREA[id] ? await muLeitura() : await muCredencial(), h = await fcResumo(k + JSON.stringify(o)), foi = muCfg().loja[id];
    if (foi && foi.h === h && Date.now() - foi.quando < LC_DIA) continue;
    muMudar((c) => { c.loja[id] = { h: '', quando: 0 }; }); await muPedir('PUT', MU_ROTA[id], { cif: await cofreCifrar(k, o) }); muMudar((c) => { c.loja[id] = { h, quando: Date.now() }; });
  }
}
function muLojaDesligar() { if (!guardado(MU_CFG, null) || !MU_LOJA.some(muLigada)) return; muMudar((c) => { MU_LOJA.forEach((id) => { c.ligadas[id] = false; }); c.fnSujo = true; }); muQuieto(true); }
/** A loja vai sair deste aparelho: as permissões da caixa na loja são revogadas antes. */
async function muLojaSair() { await muRevogarNaLoja(); muLojaDesligar(); }
/** Pedir o texto de um pedido à Muse: ela lê na caixa dela. Manda o que falta, destrava e deixa a frase pronta. */
async function muPedirTexto(p) {
  const frase = 'Leia o pedido ' + lcCurto(p.id) + ' da loja e escreva a resposta comigo. Quando eu aprovar, guarde como rascunho da loja.'; let trava = '';
  if (muLojaVai('loja')) {
    falar('Preparando para a Muse.');
    if (p.estado === 'novo') { try { await ljAgir({ acao: 'aceitar', id: p.id }); } catch (e) { /* aceitar é só um aviso */ } }
    await ljAtualizar(); await muSincronizar(); if (!muLojaVai('loja')) throw new Error('A caixa da Muse não está mais lendo os pedidos. Veja em Perfil e ajustes, Assistentes, Muse.');
    const e = await muEstado();
    if (e.bloqueado) trava = ' A caixa está bloqueada por senha errada: libere em Perfil e ajustes, Assistentes, Muse.';
    else if (!(e.aberto_ate > Date.now() + 300000)) { await muPedir('POST', '/api/cofre/destravar', { k: muCofre().k, minutos: muCfg().minutos }); trava = ' A caixa dela fica destravada por ' + FC_TEMPOS[muCfg().minutos] + '.'; }
  } else await pmSincronizar();
  lj.pediuMuse[p.id] = true; const copiou = A.copiarTexto(frase); await lcRefazer(p); const b = $('lq-ajudar'); if (b) b.focus();
  falar((copiou ? 'A frase está copiada: abra a Muse, cole e mande.' : 'Na Muse, escreva: leia o pedido ' + lcCurto(p.id) + ' da loja.') + (muLojaVai('loja') ? ' Quando o texto estiver aprovado, volte e toque em ' + MU_BUSCAR + '.' : ' O rascunho aparece neste pedido quando a loja atualizar.') + trava, true);
}

// ---------------------------------------------------------------- buscar o que ela pediu
/** Por que um pedido dela não pode entrar, ou vazio. A autorização vale na hora de entrar, não na hora em que foi pedido. */
function muPode(p) {
  const ficha = (id) => muAutorizada(csConsulente(gaFicha(id))), v = p.valores || {}, sem = 'a ficha não está autorizada para a Muse';
  if (JSON.stringify(v).match(MU_TAPADO)) return 'o texto traz um trecho tapado, e gravar apagaria o que você escreveu';
  if ((p.pessoa && !ficha(p.pessoa)) || (v.consulenteId && !ficha(v.consulenteId)) || (p.op === 'ficha.juntar' && !ficha(v.de))) return sem;
  const q = gaDaConsulta(p) && consultas.find((x) => x.id === gaDaConsulta(p)); if (q && !muConsultaVai(q)) return sem;
  if (/^(guardada|cobranca)\./.test(p.op)) { const h = [leitura].concat(historico).find((x) => x && (x.id === p.alvo || (x.cobrancas || []).some((c) => c.id === p.alvo))); if (h && (h.consulenteId ? !ficha(h.consulenteId) : !muFiltro().deQuem(h.cliente))) return sem; }
  return '';
}
const MU_CAIXA = { muse: true, k: () => muCofre().k, ligada: muLigada, pedir: muPedir, sincronizar: muFuncoes, pode: muPode, onde: 'Perfil e ajustes, Assistentes, Muse, O que a Muse pode fazer' };
/** Tudo o que espera, aberto e em palavras: {frases, novas, caixa, pedidos, revisoes, mem, padrao}. */
async function muEspera() {
  const k = muCofre().k, la = await muPedir('GET', '/api/novas'), abrir = async (x) => { try { return await cofreDecifrar(k, x.cif); } catch (e) { return null; } }, f = [], vindas = guardado(FC_VINDAS, {});
  const novas = []; for (const x of la.novas) { const n = await abrir(x), v = vindas[x.id]; if (!n || (v && v.quando === x.quando)) continue; novas.push(Object.assign({ n }, x)); f.push((v ? 'Completar a consulta de ' : 'Pôr na ficha a consulta de ') + (n.consulente || 'Para mim') + '.'); }
  const caixa = []; for (const x of la.caixa || []) { const n = await abrir(x); if (!n) continue; caixa.push(Object.assign({ n }, x)); if (!vindas[x.id]) f.push(n.tipo === 'tiragem' ? 'Pôr um resultado a mais em uma consulta.' : 'Guardar uma anotação ditada.'); }
  const pedidos = []; for (const x of (la.pedidos || []).sort((a, b) => a.quando - b.quando)) { const p = await abrir(x); if (!p) continue; pedidos.push(x); f.push(p.frase); }
  const revisoes = []; for (const [id, e] of Object.entries(muCfg().env)) { const q = consultas.find((y) => y.id === id), r = q && (await muPedir('GET', '/api/consulta/' + id)).revisao; if (!r || r.quando === e.vista) continue; const a = r.cif ? await abrir(r) : null; if (!a) continue; revisoes.push({ q, r: Object.assign(a, { quando: r.quando }) }); f.push('Pôr a revisão na consulta de ' + csNomeDe(q) + ', ' + csData(q.data) + '.'); }
  const mem = await muMemNova(k); mem.forEach((x) => f.push({ agenda: 'Agenda', diario: 'Diário pessoal', significados: 'Significado de carta', modelos: 'Modelo de leitura' }[x.col] + ': ' + (x.apagado ? 'apagar um registro.' : (x.v.texto || x.v.nome || 'um registro').slice(0, 100) + (x.v.consulente ? ', ' + x.v.consulente : '') + '.')));
  const lp = (await muPedir('GET', '/api/padrao')).padrao, foi = muCfg().padrao, padrao = lp && (!foi || foi.quando !== lp.quando) ? lp : null; if (padrao) f.push('Mudar a sua consulta de sempre. Ela é uma só: vale também no Claude.');
  return { f, novas, caixa, pedidos, revisoes, mem, padrao };
}
function muDizerCom(t, auto) { muMudar((c) => { c.resultado = fcHora(Date.now()) + ': ' + t; }); if (auto) auto.disse = t; else falar(t, true); if (telaAtual === 'muse') muDesenhar(); }
async function muBuscar(auto) {
  const falar = auto ? () => {} : window.falar, muDizer = (t) => muDizerCom(t, auto); // na hora, quem fala é na-hora.js
  if (fcOcupado) { falar('Ainda estou mandando ou buscando. Espere terminar.', true); return; }
  if (!muCofre()) { falar('Crie a senha da Muse primeiro, em Perfil e ajustes, Assistentes, Muse.', true); return; }
  fcOcupado = true; falar('Buscando da Muse.');
  try {
    await muFila; if (!(await muGarantir())) { muDizer('A caixa da Muse foi zerada. Não há nada para buscar.'); return; }
    if (telaAtual === 'consulta') csGravarCamposConsulta(); if (telaAtual === 'consulente') csGravarFicha(false);
    const e = await muEspera(); if (!e.f.length) { muDizer('A Muse não pediu nada novo.'); return; }
    if (!auto && !(await perguntar('A Muse pediu: ' + e.f.slice(0, 8).join(' ') + (e.f.length > 8 ? ' E mais ' + (e.f.length - 8) + '.' : '') + ' Fazer agora? O que apaga, junta ou mexe em cobrança ainda pergunta de novo.', { sim: 'Fazer', nao: 'Agora não' }))) { muDizer('Nada mudou. O que a Muse pediu continua esperando.'); return; }
    const conta = { nova: 0, mudou: 0, conflito: 0, outro: 0, carta: 0, resultado: 0, nota: 0, tapado: 0, sem: 0 }, nomes = new Set(), fora = [];
    for (const x of e.novas.sort((a, b) => a.quando - b.quando)) { const r = rgCom({ frase: 'Consulta de ' + (x.n.consulente || 'Para mim') + ', completada na conversa.', op: 'consulta', de: 'a Muse' }, () => fcReceber(x.id, x.quando, x.n)); if (r) conta[r]++; if (r === 'nova') nomes.add(x.n.consulente); const q = consultas.find((y) => y.id === x.id); if (r !== 'outro' && q && !muConsultaVai(q)) fora.push(x.id); }
    for (const x of e.caixa.sort((a, b) => a.quando - b.quando)) { const r = rgCom({ frase: 'Anotação ou carta da conversa.', op: 'caixa', de: 'a Muse' }, () => fcReceberCaixa(x.id, x.n)); if (r) conta[r]++; if (r !== 'outro') await muPedir('DELETE', '/api/caixa/' + x.id); }
    let campos = 0;
    for (const { q, r } of e.revisoes) {
      if (!muConsultaVai(q)) { conta.sem++; continue; }
      const limpa = (o) => Object.fromEntries(Object.entries(o || {}).filter(([, v]) => { const ruim = MU_TAPADO.test(v); if (ruim) conta.tapado++; return !ruim; }));
      try { campos += await cnAplicar(q, { quando: r.quando, campos: limpa(r.campos), itens: Object.fromEntries(Object.entries(r.itens || {}).map(([id, c]) => [id, limpa(c)])) }, muCfg().env[q.id], (id, d) => muMudar((c) => { c.env[id] = d; }), auto, 'a Muse'); } catch (x) { if (!(x instanceof GaEspera)) throw x; auto.espera.push({ id: 'r' + q.id + r.quando, frase: 'Pôr a revisão na consulta de ' + csNomeDe(q) + ', ' + csData(q.data) + '.', motivo: x.message }); }
    }
    const f = (await gaReceberPedidos(e.pedidos, MU_CAIXA, auto)).slice();
    if (e.mem.length) { const t = mmTudo(); let n = 0; e.mem.forEach((x) => { const meu = t[x.col][x.id]; if (meu && meu.quando >= x.quando) return; t[x.col][x.id] = x.apagado ? { quando: x.quando, apagado: true } : { quando: x.quando, v: x.v }; n++; }); rgCom({ frase: 'Agenda, diário, significados ou modelos: ' + csPlural(n, 'mudança', 'mudanças') + '.', op: 'memoria', de: 'a Muse' }, () => guardar(MM_CHAVE, t)); f.push('Agenda, diário, significados ou modelos: ' + csPlural(n, 'mudança', 'mudanças')); }
    if (e.padrao) { const { principal, apoio, estilo } = e.padrao; rgCom({ frase: 'A sua consulta de sempre.', op: 'padrao', de: 'a Muse' }, () => guardar(PJ_CHAVE, { principal, apoio, estilo, quando: pjLer().quando, sujo: true })); muMudar((c) => { c.padrao = { h: JSON.stringify(muJogo()), quando: e.padrao.quando }; }); pjSincronizar().catch(() => {}); f.push('O padrão de jogo mudou'); }
    for (const id of fora) await muPedir('DELETE', '/api/consulta/' + id).catch(() => {});
    if (!auto && ['consulentes', 'consulente', 'consulta'].includes(telaAtual)) PREPARAR[telaAtual]();
    if (auto && conta.outro) auto.espera.push({ id: 'outro', frase: csPlural(conta.outro, 'consulta', 'consultas') + ' de outro perfil.', motivo: 'é de outro perfil' });
    if (conta.nova) f.push(csPlural(conta.nova, 'consulta nova', 'consultas novas') + ': ' + [...nomes].filter(Boolean).join(', ') + '. Abra em Consulentes');
    if (conta.mudou) f.push(csPlural(conta.mudou, 'consulta completada', 'consultas completadas'));
    if (campos) f.push('A revisão entrou: ' + csPlural(campos, 'campo mudado', 'campos mudados'));
    if (conta.carta + conta.resultado) f.push(csPlural(conta.carta + conta.resultado, 'resultado a mais entrou', 'resultados a mais entraram'));
    if (conta.nota) f.push(csPlural(conta.nota, 'anotação ditada entrou', 'anotações ditadas entraram'));
    if (conta.conflito) f.push('Em ' + csPlural(conta.conflito, 'consulta', 'consultas') + ', o que você escreveu aqui ficou no lugar do que mudou na Muse');
    if (conta.outro) f.push(csPlural(conta.outro, 'consulta é', 'consultas são') + ' de outro perfil. Abra o outro perfil e busque lá');
    if (conta.tapado) f.push('Não gravei ' + csPlural(conta.tapado, 'texto', 'textos') + ' com trecho tapado: ficou o seu');
    if (conta.sem) f.push(csPlural(conta.sem, 'revisão ficou', 'revisões ficaram') + ' de fora: a ficha não está mais autorizada');
    if (auto) auto.feitas.push(...f);
    muDizer('Da Muse. ' + (f.length ? f.join('. ') + '.' : 'Nada mudou.')); muQuieto(true);
  } catch (e) { if (auto) auto.erro = e; muDizer('Não consegui buscar da Muse: ' + fcErro(e) + '.'); } finally { fcOcupado = false; }
}
/** Joga fora o que ela pediu e ainda não entrou. */
async function muDescartar() {
  if (!(await muGarantir())) return 'Não há nada esperando.';
  const e = await muEspera(); if (!e.f.length) return 'A Muse não pediu nada.';
  if (!(await perguntar('Descartar o que a Muse pediu? ' + e.f.slice(0, 8).join(' ') + (e.f.length > 8 ? ' E mais ' + (e.f.length - 8) + '.' : '') + ' Isto se perde.', { sim: 'Descartar' }))) return '';
  for (const x of e.pedidos) await muPedir('DELETE', '/api/pedido/' + x.id);
  for (const x of e.caixa) await muPedir('DELETE', '/api/caixa/' + x.id);
  for (const x of e.novas) await muPedir('DELETE', '/api/consulta/' + x.id);
  for (const x of e.mem) await muPedir('DELETE', '/api/memoria/' + x.col + '/' + x.id);
  for (const x of e.revisoes) muMudar((c) => { c.env[x.q.id].vista = x.r.quando; });
  if (e.padrao) muMudar((c) => { c.padrao = { h: '', quando: e.padrao.quando }; });
  muQuieto(true); return 'Descartado. Nada mudou aqui.';
}

// ---------------------------------------------------------------- a ficha
/** Com Todas ligada, quem é da loja e não aceitou o texto que fala da Muse fica de fora até aceitar. Sem saber, fica de fora. */
function muSemAceite(c) {
  const cids = Object.entries(guardado(LJ_FICHAS, {})).filter(([, v]) => v.ficha === c.id).map(([cid]) => cid), antes = muLer().semAceite[c.id];
  if (!cids.length) return !!antes; if (!lj.dados) return antes !== false;
  return cids.map(ljClienteDe).some((x) => x && !(x.privacidade >= LJ_PRIVACIDADE_MUSE));
}
const MU_LOJA_FORA = 'consulentes da loja que ainda não aceitaram na página o texto que fala da Muse';
/** Quem veio da loja só pode ser marcado se aceitou, na página, o texto que fala da Muse. Devolve o motivo, ou vazio. */
async function muFalta(c) {
  if (c.semClaude) return 'esta ficha está em Nunca mandar esta ficha';
  const cids = Object.entries(guardado(LJ_FICHAS, {})).filter(([, v]) => v.perfil === perfilId && v.ficha === c.id).map(([cid]) => cid); if (!cids.length) return '';
  if (!lj.dados) { try { lj.dados = await ljPedir('GET', ''); } catch (e) { return 'não consegui conferir na loja se a pessoa aceitou o texto que fala da Muse'; } }
  const nao = cids.map(ljClienteDe).some((x) => x && !(x.privacidade >= LJ_PRIVACIDADE_MUSE));
  return nao ? 'na página da loja, a pessoa ainda não aceitou o texto que fala da Muse. A página pede isso ao abrir' : '';
}
/** Guarda o que se sabe do aceite de cada ficha da loja. */
function muAnotarAceite() {
  const m = {}, t = new Map(muTodas().map((c) => [c.id, c])); Object.values(guardado(LJ_FICHAS, {})).forEach((v) => { const c = t.get(v.ficha); if (c) m[c.id] = muSemAceite(c); });
  if (Object.keys(m).some((id) => muLer().semAceite[id] !== m[id])) muMudar((c) => { Object.assign(c.semAceite, m); });
}
/** Tira a autorização, e tudo o que é dessa pessoa sai da caixa. Fica de fora também de Todas, até ser marcada de novo; quem está em Nunca mandar já fica por isso. Devolve o que dizer, se falhar. */
async function muDesautorizar(cid) {
  const nunca = (csConsulente(cid) || {}).semClaude; if (!muCfg().aut[cid] && !muCfg().todas) return '';
  muMudar((c) => { delete c.aut[cid]; if (!nunca) c.fora[cid] = true; if (c.ativa) c.tirar[cid] = true; }); if (!muAtiva() || !muCofre()) return '';
  try { await muSincronizar(); return ''; } catch (e) { return ' Não consegui tirar da caixa da Muse agora: ' + fcErro(e) + '. Vou tentar de novo quando a tela inicial abrir.'; }
}
function muJuntou(fica, some) {
  const m = muCfg(), vai = (x) => !!(m.aut[x.id] || (m.todas && !m.fora[x.id] && !muSemAceite(x))), fora = m.fora[fica.id] || m.fora[some.id], preso = m.semAceite[some.id]; if (!vai(fica) && !vai(some) && !fora && !preso) return;
  const as2 = vai(fica) && vai(some) && !fica.semClaude;
  muMudar((c) => { delete c.aut[some.id]; delete c.fora[some.id]; delete c.semAceite[some.id]; c.tirar[some.id] = true; if (preso) c.semAceite[fica.id] = true; if (!as2) { if (fora) c.fora[fica.id] = true; delete c.aut[fica.id]; c.tirar[fica.id] = true; } }); muQuieto(true);
}
/** Apagada aqui: sai da caixa também. */
function muSaiu(cid, ids) {
  if (!guardado(MU_CFG, null)) return;
  if (cid && (muCfg().aut[cid] || muCfg().fichas[cid])) { muMudar((c) => { delete c.aut[cid]; delete c.fora[cid]; c.tirar[cid] = true; }); muQuieto(true); }
  if (muAtiva()) ids.filter((i) => i !== CS_EU).forEach((i) => muPedir('DELETE', '/api/consulta/' + i).then(() => muMudar((c) => { delete c.env[i]; })).catch(() => {}));
}
const prepararConsulenteAntesMuse = PREPARAR.consulente;
PREPARAR.consulente = () => { prepararConsulenteAntesMuse(); const c = csConsulente(csVendoC); $('cn-muse-caixa').hidden = !muAtiva(); $('cn-muse').checked = muAutorizada(c); };
$('cn-muse').onchange = async () => {
  const c = csConsulente(csVendoC), quer = $('cn-muse').checked; if (!c) return;
  if (!quer) { const erro = await muDesautorizar(c.id); falar('Autorização tirada. A Muse não lê mais esta ficha' + (muCfg().todas ? ', mesmo com Todas as fichas autorizadas ligada' : '') + '. O que ela já leu continua com a Meta.' + erro, true); return; }
  $('cn-muse').checked = false; const nao = await muFalta(c); if (nao) { falar('Não marquei: ' + nao + '.', true); return; }
  if (!muCfg().todas && !(await perguntar('Marcar ' + c.nome + ' como ficha autorizada para a Muse? Marque só se a pessoa autorizou você a mostrar os dados dela para a inteligência artificial da Meta. Podem ir o nome e o que você ligar em Perfil e ajustes, Assistentes, Muse: nascimento, anotações, perguntas, consultas e lembretes. O que a Muse ler fica também com a Meta, e desmarcar depois não apaga lá.', { sim: 'A pessoa autorizou', nao: 'Não marcar' }))) { $('cn-muse').focus(); return; }
  muMudar((x) => { x.aut[c.id] = Date.now(); delete x.fora[c.id]; delete x.tirar[c.id]; }); if (csVendoC === c.id) $('cn-muse').checked = true;
  if (!muOpc().mandar || !muCofre()) { falar('Autorizada. Nada foi ainda: falta ligar Mandar as fichas autorizadas, em Perfil e ajustes, Assistentes, Muse.', true); return; }
  try { await muSincronizar(); falar('Autorizada. A ficha já está na caixa da Muse.', true); } catch (e) { falar('Autorizada, mas não consegui mandar agora: ' + fcErro(e) + '. Vou tentar de novo quando a tela inicial abrir.', true); }
};

// ---------------------------------------------------------------- a consulta e o baralho
function muNaConsulta(q) {
  const ha = !!(q && muCfg().env[q.id]); $('cc-muse-tirar').hidden = !muCofre() || !ha; $('cc-muse-buscar').hidden = !muCofre() || csEhEu(q) || !ha;
}
const prepararConsultaAntesMuse = PREPARAR.consulta;
PREPARAR.consulta = () => { prepararConsultaAntesMuse(); muNaConsulta(consultas.find((x) => x.id === csVendoQ)); };
$('cc-muse-buscar').onclick = () => muBuscar();
async function muMandarConsulta() {
  const q = consultas.find((x) => x.id === csVendoQ); if (!q || !muConsultaVai(q)) return;
  if (fcOcupado) { falar('Ainda estou mandando ou buscando. Espere terminar.', true); return; }
  csGravarCamposConsulta(); fcOcupado = true;
  try {
    if (!muLigada('revisar')) throw new Error('ligue antes Revisar consultas, em Perfil e ajustes, Assistentes, Muse, O que a Muse pode fazer');
    if (!(await muGarantir())) throw new Error('falta a senha da Muse, em Perfil e ajustes, Assistentes, Muse');
    const env = muCfg().env[q.id], r = env && (await muPedir('GET', '/api/consulta/' + q.id)).revisao;
    if (r && r.quando !== env.vista && !(await perguntar('Há uma revisão da Muse que você ainda não buscou. Mandar de novo apaga essa revisão.', { sim: 'Mandar de novo' }))) return;
    muMudar((c) => { c.env[q.id] = { campos: cnCampos(q), vista: 0 }; });
    await muPedir('PUT', '/api/consulta/' + q.id, { autorizada: true, cif: await cofreCifrar(muCofre().k, muPacote(q)) });
    muNaConsulta(q); falar('Consulta na caixa da Muse. Peça a ela: abra a consulta de ' + csNomeDe(q) + '. Antes, destrave em Perfil e ajustes, Assistentes, Muse.', true);
  } catch (e) { falar('Não consegui enviar para a Muse: ' + fcErro(e) + '.', true); } finally { fcOcupado = false; }
}
/** Um botão só: se a consulta pode ir a mais de um assistente, pergunta; senão, vai ao Claude. */
$('cc-ajuda').onclick = async () => {
  const q = consultas.find((x) => x.id === csVendoQ); if (!q) return;
  const m = muCofre() && muConsultaVai(q), g = gpCofre() && gpConsultaVai(q), l = [(clLigado() || (!m && !g)) && ['claude', 'Claude'], m && ['muse', 'Muse'], g && ['gpt', 'ChatGPT']].filter(Boolean);
  const quem = l.length === 1 ? l[0][0] : await perguntar('Pedir ajuda a quem? A consulta vai com a pergunta, os resultados, os recados e as anotações.' + (m ? ' O que a Muse ler fica também com a Meta.' : '') + (g ? ' O que o ChatGPT ler fica também com a OpenAI.' : ''), { entre: l });
  if (quem === 'muse') await muMandarConsulta(); else if (quem === 'gpt') await gpMandarConsulta(); else if (quem) await cnMandar();
};
$('cc-muse-tirar').onclick = async () => {
  const q = consultas.find((x) => x.id === csVendoQ); if (!q || !(await perguntar('Tirar esta consulta da caixa da Muse? Aqui no aparelho ela continua, e o que a Muse já leu fica com a Meta.', { sim: 'Tirar' }))) return;
  try { await muPedir('DELETE', '/api/consulta/' + q.id); muMudar((c) => { delete c.env[q.id]; }); muNaConsulta(q); falar('Tirei da caixa da Muse.'); $('cc-titulo').focus(); } catch (e) { falar('Não consegui tirar: ' + fcErro(e) + '.', true); }
};
const muAnotarBaralho = (id, quando) => muMudar((c) => { if (quando) c.baralhos[id] = quando; else delete c.baralhos[id]; });
/** O baralho vai sem cifra, como no Claude: por isso descrição que cita alguém vai tapada. */
const muMandarBaralho = (b) => { const f = muFiltro(); return cnMandarBaralho(b, (m, c, corpo) => muPedir(m, c, corpo && corpo.cartas ? Object.assign({}, corpo, { cartas: corpo.cartas.map((x) => Object.assign({}, x, { descricao: f.tapar(x.descricao) })) }) : corpo), muAnotarBaralho); };
async function muTirarBaralho(id) { await muPedir('DELETE', '/api/baralho/' + id); muAnotarBaralho(id, 0); }
async function muReenviar(id) { const b = acharBaralho(id); if (!b || !muAtiva() || !muCfg().baralhos[id] || cnMandandoBaralho) return; cnMandandoBaralho = true; try { await muMandarBaralho(b); } catch (e) { /* o botão Atualizar na Muse continua lá */ } finally { cnMandandoBaralho = false; } }
function muNoBaralho() { const la = !!muCfg().baralhos[baralhoAberto]; $('bd-muse-caixa').hidden = !muAtiva(); $('bd-muse').textContent = la ? 'Atualizar na Muse' : 'Deixar disponível na Muse'; $('bd-muse-tirar').hidden = !la; }
const prepararBaralhoAntesMuse = PREPARAR.baralho;
PREPARAR.baralho = () => { prepararBaralhoAntesMuse(); muNoBaralho(); };
$('bd-muse').onclick = async () => {
  const b = acharBaralho(baralhoAberto); if (!b || b.embutido) return;
  if (cnMandandoBaralho) { falar('Ainda estou mandando um baralho. Espere terminar.', true); return; }
  if (!cartasDoMonte(b).length) { falar('Este baralho ainda não tem cartas.', true); return; }
  cnMandandoBaralho = true; falar('Mandando o baralho para a caixa da Muse. Deixe o app aberto até eu avisar.', true);
  try { const r = await muMandarBaralho(b); falar('Pronto. ' + b.nome + ' está na caixa da Muse, com ' + csPlural(r.cartas, 'carta', 'cartas') + '.' + (r.ruins ? ' ' + csPlural(r.ruins, 'foto não abriu e ficou', 'fotos não abriram e ficaram') + ' de fora.' : ''), true); } catch (e) { falar('Não consegui mandar tudo: ' + fcErro(e) + '. Toque de novo para continuar de onde parou.', true); } finally { cnMandandoBaralho = false; if (telaAtual === 'baralho') muNoBaralho(); }
};
$('bd-muse-tirar').onclick = async () => { const id = baralhoAberto; if (cnMandandoBaralho || !(await perguntar('Tirar este baralho da Muse? Aqui no aparelho ele continua.', { sim: 'Tirar' }))) return; try { await muTirarBaralho(id); muNoBaralho(); $('bd-muse').focus(); falar('Tirei da caixa da Muse.', true); } catch (e) { falar('Não consegui tirar: ' + fcErro(e) + '.', true); } };

// ---------------------------------------------------------------- a tela
let muUltimo = null;
function muEsquecer() { $('mu-chave').value = ''; $('mu-chave-caixa').hidden = true; }
const muDataHora = (t) => new Date(t).toLocaleDateString('pt-BR') + ', ' + fcHora(t);
/** O que cada permissão da chave antiga da ponte virou aqui na caixa. */
const MU_DA_PONTE = { gestao: ['ler os números', 'loja_numeros'], relatos: ['ler os relatos', 'loja_relatos'], apresentacao: ['propor mudanças na loja', 'loja_ajustes'], pedidos: ['ler os pedidos', 'loja'], rascunhos: ['deixar rascunhos', 'loja'], publicar: ['publicar respostas', 'loja_publicar'] };
function muPonteDiz() {
  const d = pnVisto, areas = (d && d.ligada && d.areas) || [], falta = [...new Set(areas.map((a) => MU_DA_PONTE[a][1]))].filter((id) => !muLigada(id)).map((id) => cfDaMuse(id).nome);
  return 'Ainda há uma chave antiga da ponte da loja, que começa com ponte_. ' + (!d ? '' : areas.length ? 'Por ela, a Muse ainda pode ' + muLista(areas.map((a) => MU_DA_PONTE[a][0])) + '. ' : 'Ela está desligada e não abre nada. ')
    + 'A caixa faz tudo isso com uma chave só.' + (falta.length ? ' Se a Muse ainda usa a chave antiga, antes de apagar ' + (muAtiva() ? 'ligue na caixa: ' : 'crie a caixa e ligue nela: ') + muLista(falta) + '.' : '');
}
const muLista = (l) => (l.length > 1 ? l.slice(0, -1).join(', ') + ' e ' : '') + l[l.length - 1];
/** As desligadas, com as da loja à parte: Ligar todas não liga estas. */
const muFaltam = () => { const l = CF_DA_MUSE.filter((f) => !muLigada(f.id)), nome = (f) => cfDaMuse(f.id).nome; return { loja: l.filter((f) => cfDaLoja(f.id)).map(nome), outras: l.filter((f) => !cfDaLoja(f.id)).map(nome) }; };
function muDesenhar() {
  const c = muCfg(), ativa = muAtiva(), o = muOpc(), e = muUltimo, aberto = !!(ativa && c.cofre && e && e.aberto_ate > Date.now()), n = CF_DA_MUSE.filter((f) => muLigada(f.id)).length, cel = !!cnCel(), aut = consulentes.filter(muAutorizada).length, fora = c.todas ? consulentes.filter((x) => !muAutorizada(x)).map((x) => x.nome) : [];
  $('mu-estado').textContent = cel ? 'Este computador usa o conector do celular. A caixa da Muse se cuida no aparelho em que ela foi criada.' : !ativa ? 'Desligada. A Muse não tem acesso a nada por aqui.' : 'Ligada desde ' + new Date(c.desde).toLocaleDateString('pt-BR') + '. ' + csPlural(n, 'função ligada', 'funções ligadas') + ', de ' + CF_DA_MUSE.length + '. ' + (muFaltam().loja.length ? 'Da loja, faltam: ' + muLista(muFaltam().loja) + '. ' : '') + csPlural(aut, 'ficha autorizada', 'fichas autorizadas') + ' neste perfil.' + (e || !c.cofre ? '' : ' Não consegui falar com o servidor agora.');
  $('mu-criar').hidden = ativa || cel; $('mu-corpo').hidden = !ativa; $('mu-ponte').hidden = !guardado(PN_HA, false); $('mu-ponte-d').textContent = muPonteDiz();
  $('mu-senha-estado').textContent = !c.cofre ? 'Ainda não há senha. Sem ela, nada de ninguém vai para a Muse.' : !e ? 'Senha criada.' : e.bloqueado ? 'Bloqueado por 3 senhas erradas. Toque em Liberar e destravar.' : aberto ? 'Destravado até ' + fcHora(e.aberto_ate) + '.' : 'Trancado.';
  $('mu-senha').textContent = c.cofre ? 'Trocar a senha da Muse' : 'Criar a senha da Muse';
  $('mu-tempo').value = String(c.minutos); $('mu-destravar').hidden = !c.cofre; $('mu-destravar').textContent = (e && e.bloqueado ? 'Liberar e destravar por ' : 'Destravar por ') + FC_TEMPOS[c.minutos]; $('mu-trancar').hidden = !aberto;
  $('mu-todas').checked = !!c.todas; $('mu-todas-fora').hidden = !fora.length; $('mu-todas-fora').textContent = fora.length ? 'De fora neste perfil: ' + fora.slice(0, 8).join(', ') + (fora.length > 8 ? ' e mais ' + (fora.length - 8) : '') + '.' : '';
  $('mu-mandar').checked = o.mandar; $('mu-partes').hidden = !o.mandar; ['nasc', 'notas', 'historico'].forEach((k) => { $('mu-' + k).checked = o[k]; }); $('mu-memoria').checked = c.memoria; $('mu-retrato').checked = o.retrato; $('mu-endereco').checked = !!c.noEndereco;
  const l = Object.keys(c.fichas).length; $('mu-foram').textContent = l ? csPlural(l, 'ficha está', 'fichas estão') + ' na caixa da Muse.' : 'Nenhuma ficha na caixa da Muse.';
  $('mu-resultado').textContent = c.resultado ? 'Última busca, ' + c.resultado : '';
  const reg = $('mu-registro'); reg.innerHTML = ''; const itens = (e && e.registro) || [];
  if (!itens.length) reg.appendChild(criarEl('p', 'Nenhum uso ainda.')); else { const ul = criarEl('ul'); itens.slice(0, 60).forEach((x) => ul.appendChild(criarEl('li', muDataHora(x.quando) + ': ' + x.acao.replace(/_/g, ' ') + ', ' + x.resultado + (x.n > 1 ? ', ' + x.n + ' vezes' : '') + '.'))); reg.appendChild(ul); }
}
async function muMostrar() { if (muAtiva()) { try { const a = await muPedir('GET', '/api/estado'); await muFuncoes(); muUltimo = Object.assign(await muEstado(), { registro: a.registro }); } catch (e) { muUltimo = null; } } if (telaAtual === 'muse') muDesenhar(); }
PREPARAR.muse = () => { muDesenhar(); muMostrar(); pnVer().then(() => { if (telaAtual === 'muse') muDesenhar(); }); };
$('b-muse').onclick = () => ir('muse');
/** Um pedido por vez. fazer devolve a frase, ou vazio se já falou ou se a pessoa desistiu. */
const muBotao = (id, fazer, foco) => { $(id).onclick = async () => { if (fcOcupado) { falar('Ainda estou mandando ou buscando. Espere terminar.', true); return; } fcOcupado = true; let t = ''; try { t = await fazer(); } catch (e) { t = 'Não consegui: ' + fcErro(e) + '.'; } finally { fcOcupado = false; } await muMostrar(); if (telaAtual === 'muse') { const b = $(foco || id); if (t && (foco || b.hidden)) (b.closest('[hidden]') || b.hidden ? $('mu-titulo') : b).focus(); } if (t) falar(t, true); }; };
async function muPorChave() { $('mu-chave').value = await muChaveDela(); $('mu-chave-caixa').hidden = false; }
async function muLigarCaixa(noEndereco) { await muPedir('PUT', '/api/ligar', { noEndereco }); }
muBotao('mu-criar', async () => {
  if (!(await perguntar('Criar a caixa da Muse? A Muse é da Meta, outra empresa. O que ela ler por aqui fica também com a Meta, e desligar depois não apaga lá. Nada vai agora: cada função, cada envio e cada ficha se liga à parte.', { sim: 'Criar' }))) return '';
  if (!muCfg().dona) muMudar((c) => { c.dona = seloSorte(32); });
  await muLigarCaixa(false); muMudar((c) => { c.ativa = true; c.desde = Date.now(); c.noEndereco = false; c.fnSujo = true; });
  await muPorChave(); muFuncoes().catch(() => {}); return 'Caixa criada. A chave está na tela. Copie e cole só na tela segura da Muse, a que pede chaves.';
}, 'mu-copiar');
muBotao('mu-ver', async () => { await muPorChave(); return 'A chave está na tela. Ela some ao sair daqui.'; }, 'mu-copiar');
$('mu-copiar').onclick = () => falar($('mu-chave').value && A.copiarTexto($('mu-chave').value) ? 'Chave da caixa copiada. Cole só na tela segura da Muse.' : 'Não consegui copiar.', true);
$('mu-copiar-mcp').onclick = () => falar(A.copiarTexto(SERVIDOR_CONECTOR + '/muse/mcp') ? 'Endereço copiado. Ele sozinho não abre nada: falta a chave.' : 'Não consegui copiar.', true);
$('mu-copiar-tudo').onclick = async () => falar(A.copiarTexto(SERVIDOR_CONECTOR + '/muse/mcp/' + await muChaveDela()) ? 'Endereço com a chave copiado. É secreto: quem tiver entra na caixa.' : 'Não consegui copiar.', true);
$('mu-pronto').onclick = () => { muEsquecer(); $('mu-ver').focus(); falar('Tirei da tela.'); };
$('mu-endereco').onchange = async () => {
  const quer = $('mu-endereco').checked; if (quer && !(await perguntar('Aceitar a chave dentro do endereço? Use só se a Muse não tiver onde pôr a chave à parte. O endereço aparece em históricos e registros, e quem o vir entra na caixa.', { sim: 'Aceitar' }))) { $('mu-endereco').checked = false; $('mu-endereco').focus(); return; }
  try { await muLigarCaixa(quer); muMudar((c) => { c.noEndereco = quer; }); muDesenhar(); falar(quer ? 'Aceita também no endereço.' : 'Só aceita a chave no cabeçalho.', true); } catch (e) { $('mu-endereco').checked = !quer; falar('Não consegui: ' + fcErro(e) + '. Nada mudou.', true); }
};
/** Se esta senha é a do Claude. */
const muIgualAoClaude = async (s) => { const c = guardado(FC_COFRE, null); return !!(c && c.sal && await cofreDerivar(s, c.sal) === c.k); };
/** E o contrário, para Trocar a senha do Claude. */
const muIgualADela = async (s) => { const c = muCfg().cofre; return !!(c && await cofreDerivar(s, c.sal) === c.k); };
muBotao('mu-senha', async () => {
  const antes = muCofre(), s = await perguntar((antes ? 'Senha nova. A antiga deixa de valer. ' : '') + 'Precisa ser diferente da senha do Claude. Use pelo menos ' + COFRE_MINIMO + ' letras ou números. Maiúsculas, acentos e pontuação não contam. Não use senha de outro lugar: se você a escrever na conversa, ela fica com a Meta. Destravar por aqui evita escrever.', { campo: true, rotulo: 'Senha da Muse', sim: antes ? 'Trocar' : 'Criar' });
  if (s === null) return ''; if (!cofreSenhaServe(s)) return 'Senha curta. Use pelo menos ' + COFRE_MINIMO + ' letras ou números. Nada mudou.';
  if (await muIgualAoClaude(s)) return 'Esta é a senha do Claude. A da Muse precisa ser outra. Nada mudou.';
  if (await gpIgualADela(s)) return 'Esta é a senha do ChatGPT. A da Muse precisa ser outra. Nada mudou.';
  await muEstado(); const velho = muCofre(), sal = cofreSal(), k = await cofreDerivar(s, sal), novo = { sal, prova: await cofreProva(k), k };
  await muPedir('PUT', '/api/cofre', Object.assign({ minutos: muCfg().minutos }, novo, velho ? { antiga: velho.k } : {})); muMudar((c) => { c.cofre = novo; });
  return (velho ? 'Senha da Muse trocada.' : 'Senha da Muse criada.') + ' Anote: o app não mostra de novo.';
});
muBotao('mu-destravar', async () => { if (!(await muGarantir())) return 'A caixa foi zerada. Crie a senha de novo.'; const r = await muPedir('POST', '/api/cofre/destravar', { k: muCofre().k, minutos: muCfg().minutos }); return 'Destravado para a Muse até ' + fcHora(r.aberto_ate) + '. Depois tranca sozinho.'; });
muBotao('mu-trancar', async () => { await muPedir('POST', '/api/cofre/trancar'); return 'Trancado para a Muse.'; }, 'mu-destravar');
$('mu-tempo').onchange = async () => { const m = Number($('mu-tempo').value); muMudar((c) => { c.minutos = m; }); muDesenhar(); if (muCofre()) try { await muPedir('POST', '/api/cofre/tempo', { k: muCofre().k, minutos: m }); } catch (e) { falar('Guardei aqui. Vale no próximo Destravar.', true); return; } falar('Destravado passa a durar ' + FC_TEMPOS[m] + '.', true); };
/** Um envio: pergunta, liga e manda; se não der para mandar, diz. */
const muEnvio = (id, texto, por, saiu) => { $(id).onchange = async () => {
  const quer = $(id).checked, volta = (t) => { $(id).checked = !quer; if (t) falar(t, true); else $(id).focus(); };
  if (fcOcupado) return volta('Ainda estou mandando ou buscando. Espere terminar.'); if (quer && !muCofre()) return volta('Crie a senha da Muse primeiro.');
  if (quer && texto && !(await perguntar(texto(), { sim: 'Mandar' }))) return volta('');
  fcOcupado = true;
  try { muMudar((c) => por(c, quer)); muDesenhar(); if (saiu && !quer) await saiu(); const r = await muSincronizar(); falar(quer ? 'Ligado. Já foi para a caixa da Muse' + (id === 'mu-mandar' && r ? ': ' + csPlural(r.total, 'ficha autorizada', 'fichas autorizadas') : '') + '.' : 'Desligado. Saiu da caixa da Muse, e aqui continua.', true); } catch (e) { falar((quer ? 'Ligado, mas não consegui mandar agora: ' : 'Desligado, mas não consegui tirar agora: ') + fcErro(e) + '. Vou tentar de novo quando a tela inicial abrir.', true); } finally { fcOcupado = false; muDesenhar(); }
}; };
const muPorOpc = (k) => (c, v) => { c.opc[perfilId] = Object.assign({}, c.opc[perfilId], { [k]: v }); };
$('mu-todas').onchange = async () => {
  const quer = $('mu-todas').checked, volta = (t) => { $('mu-todas').checked = !quer; if (t) falar(t, true); else $('mu-todas').focus(); };
  if (fcOcupado) return volta('Ainda estou mandando ou buscando. Espere terminar.');
  if (!(await perguntar(quer ? 'Autorizar todas as fichas para a Muse? Vale para as de agora e as que você criar depois, em todos os perfis deste aparelho, sem marcar uma a uma. Os nomes e os dados dos consulentes, com o que você ligar nesta tela, vão para a Meta, a empresa dona da Muse. O que a Muse ler fica também com a Meta, e desligar depois não apaga lá. Ligue só se as pessoas autorizaram. Ficam de fora as fichas que você desmarcar, as que estão em Nunca mandar esta ficha e ' + MU_LOJA_FORA + '.'
    : 'Desligar Todas as fichas autorizadas? Voltam a valer só as que você marcou uma a uma. As outras saem da caixa da Muse, com o que a Muse fez para elas e você ainda não buscou.', { sim: quer ? 'Autorizar todas' : 'Desligar' }))) return volta('');
  fcOcupado = true;
  try {
    muMudar((c) => { c.todas = quer ? Date.now() : 0; if (quer) c.tirar = Object.fromEntries(Object.entries(c.tirar).filter(([id]) => c.fora[id])); }); muDesenhar(); const r = await muSincronizar(), n = consulentes.filter(muAutorizada).length;
    falar(!quer ? 'Desligado. ' + csPlural(n, 'ficha continua autorizada', 'fichas continuam autorizadas') + ' neste perfil.' : 'Todas autorizadas: ' + csPlural(n, 'ficha', 'fichas') + ' neste perfil.' + (r && muOpc().mandar ? ' Já foram para a caixa da Muse.' : ' Nada foi ainda: falta ' + (muCofre() ? '' : 'criar a senha da Muse e ') + 'ligar Mandar as fichas autorizadas, logo abaixo.'), true);
  } catch (e) { falar((quer ? 'Autorizadas, mas não consegui mandar agora: ' : 'Desligado, mas não consegui tirar agora: ') + fcErro(e) + '. Vou tentar de novo quando a tela inicial abrir.', true); } finally { fcOcupado = false; muDesenhar(); }
};
muEnvio('mu-mandar', () => 'Mandar as fichas autorizadas deste perfil? Hoje ' + (consulentes.filter(muAutorizada).length ? 'são ' + consulentes.filter(muAutorizada).slice(0, 6).map((c) => c.nome).join(', ') + (consulentes.filter(muAutorizada).length > 6 ? ' e mais ' + (consulentes.filter(muAutorizada).length - 6) : '') : 'não há nenhuma autorizada') + '. São dados de outras pessoas, e o que a Muse ler fica também com a Meta. Vai o nome; o resto você liga abaixo.', muPorOpc('mandar'));
['nasc', 'notas', 'historico'].forEach((k) => muEnvio('mu-' + k, null, muPorOpc(k)));
muEnvio('mu-memoria', () => 'Mandar a agenda, o diário pessoal, os significados e os modelos? O que cita quem não está em ficha autorizada fica de fora, mas eu só reconheço nomes que têm ficha. O que a Muse ler fica também com a Meta.', (c, v) => { c.memoria = v; }, () => muPedir('DELETE', '/api/memoria'));
muEnvio('mu-retrato', () => 'Mandar os ajustes, os baralhos, as suas tiragens, os combos, os materiais, as tiragens guardadas e as cobranças deste perfil? Tiragem e cobrança, só as suas e as de ficha autorizada. O que a Muse ler fica também com a Meta.', muPorOpc('retrato'));
$('mu-buscar').onclick = () => muBuscar();
muBotao('mu-descartar', muDescartar);
$('mu-atualizar').onclick = async () => { await muMostrar(); falar(muUltimo ? 'Atualizado.' : 'Não consegui falar com o servidor agora.', true); };
muBotao('mu-zerar', async () => { if (!(await perguntar('Zerar a caixa da Muse? Saem do servidor a senha dela, as fichas, as consultas, os baralhos, os pedidos da loja e o que ela pediu e você não buscou. A chave continua valendo, sem nada para ler. Neste aparelho e na caixa do Claude, nada muda.', { sim: 'Zerar' }))) return ''; await muRevogarNaLoja().catch(() => {}); const r = await muPedir('DELETE', '/api/cofre'); muEsquecerEnvios(r.zerado); return 'Caixa da Muse zerada. A do Claude não mudou.'; });
muBotao('mu-revogar', async () => {
  if (!(await perguntar('Revogar a chave da caixa? Ela perde o acesso na hora, e a caixa dela é apagada inteira, com o que você não buscou. Neste aparelho e na caixa do Claude, nada muda. As fichas continuam autorizadas como estão, para o caso de você criar outra chave.', { sim: 'Revogar' }))) return '';
  await muRevogarNaLoja().catch((e) => { throw new Error('a loja não respondeu para revogar as permissões da caixa, ' + fcErro(e)); });
  await muPedir('DELETE', '/api/revogar'); const { aut, todas, fora, semAceite } = muCfg(); localStorage.removeItem(MU_CFG); muMudar((c) => { Object.assign(c, { aut, todas, fora, semAceite }); }); muEsquecer(); muUltimo = null; return 'Chave da caixa revogada. A caixa da Muse foi apagada.';
}, 'mu-criar');
muBotao('mu-ponte-apagar', async () => {
  await ljAtualizar().catch(() => {}); const d = pmPonte() || {}, n = (k) => (d[k] || []).filter((x) => x.de !== 'claude').length;
  const saem = [n('rascunhos') && csPlural(n('rascunhos'), 'rascunho', 'rascunhos'), n('audios') && csPlural(n('audios'), 'áudio', 'áudios'), n('mudancas') && csPlural(n('mudancas'), 'proposta de mudança', 'propostas de mudança')].filter(Boolean);
  if (!(await perguntar('Apagar a chave antiga da ponte? Ela para de valer para sempre, e não dá para criar outra.' + (saem.length ? ' Some também o que a Muse deixou na loja e você ainda não usou: ' + muLista(saem) + '.' : '') + (muAtiva() ? ' A caixa da Muse continua como está.' : ' Para a Muse voltar a ler a loja, crie a caixa dela, nesta tela.'), { sim: 'Apagar' }))) return '';
  await pnApagar(); await ljAtualizar().catch(() => {}); return 'Chave antiga da ponte apagada.' + (muAtiva() ? ' A caixa da Muse continua como estava.' : '');
}, 'mu-ponte-apagar');

// ---------------------------------------------------------------- o que a Muse pode fazer
$('mu-funcoes').onclick = () => ir('muse-funcoes');
function muFnDesenhar() {
  const caixa = $('mf-lista'), l = CF_DA_MUSE; caixa.innerHTML = ''; let grupo = '';
  l.forEach((f) => {
    if (f.grupo !== grupo) { grupo = f.grupo; caixa.appendChild(criarEl('h3', grupo)); }
    const d = cfDaMuse(f.id), r = criarEl('label', '', 'marca'), c = document.createElement('input'), p = criarEl('p', d.ajuda, 'ajuda');
    c.type = 'checkbox'; c.id = 'mf-' + f.id; c.checked = muLigada(f.id); p.id = c.id + '-d'; c.setAttribute('aria-describedby', p.id);
    c.onchange = async () => {
      const sim = c.checked; if (sim && f.soAqui && !(await muPermitir(f.id))) { c.checked = false; c.focus(); return; }
      const muda = { [f.id]: sim }; const cai = CF_CAI[f.id]; if (cai && !sim && muLigada(cai)) { muda[cai] = false; if ($('mf-' + cai)) $('mf-' + cai).checked = false; }
      await muFnMudar(muda, d.nome + (sim ? ', ligada.' : ', desligada.'));
    };
    r.append(c, ' ' + d.nome); caixa.append(r, p);
  });
  const { loja, outras } = muFaltam(), n = l.length - loja.length - outras.length, MOSTRA = 8;
  $('mf-estado').textContent = (n ? csPlural(n, 'ligada', 'ligadas') + ' de ' + l.length : 'Nenhuma ligada, de ' + l.length) + '.' + (!loja.length && !outras.length ? ' Não falta nenhuma.' : '')
    + (loja.length ? (loja.length > 1 ? ' Da loja, faltam ' : ' Da loja, falta ') + loja.length + ': ' + muLista(loja) + '.' : '') + (outras.length ? (outras.length > 1 ? ' Das outras, faltam ' : ' Das outras, falta ') + outras.length + ': ' + (outras.length > MOSTRA ? outras.slice(0, MOSTRA).join(', ') + ' e mais ' + (outras.length - MOSTRA) : muLista(outras)) + '.' : '') + (muCfg().fnSujo ? ' A última mudança ainda não chegou ao conector.' : '');
}
async function muFnMudar(muda, fala) {
  muMudar((c) => { Object.assign(c.ligadas, muda); Object.keys(muda).forEach((id) => { if (muda[id]) delete c.loja[id]; }); c.fnSujo = true; }); const foco = document.activeElement && document.activeElement.id;
  try { await muSincronizar(); falar(fala, true); } catch (e) { falar(fala + ' Vale aqui, mas não consegui avisar o conector: ' + fcErro(e) + '. Vou tentar de novo quando a tela inicial abrir.', true); }
  if (telaAtual === 'muse-funcoes') { muFnDesenhar(); if (foco && $(foco)) $(foco).focus(); }
}
async function muPermitir(id) {
  if (id === 'pix') { setTimeout(() => ir('muse-pix'), 0); return false; } // liga-se lá, com a digital ou a senha (pix-muse.js)
  if (id === 'importar') return impPermitir('muse');
  const nao = (t) => { falar(t, true); return false; };
  if (!muCofre()) return nao('Crie a senha da Muse primeiro, em Perfil e ajustes, Assistentes, Muse.'); if (!ljEu()) return nao('Ligue a loja primeiro, em Loja, na tela inicial.');
  if (!lj.dados) { try { lj.dados = await ljPedir('GET', ''); } catch (e) { return nao('Não consegui falar com a loja: ' + fcErro(e) + '. Nada mudou.'); } }
  if (id === 'loja') return !!(await perguntar('Deixar a Muse ler os pedidos da loja? Vão o nome, a pergunta, o serviço, o prazo e as cartas que já saíram, só de quem aceitou na página o texto que fala da Muse. São dados de outras pessoas, e o que ela ler fica também com a Meta. Contato, link, código, data e valor são tapados antes, mas o app não reconhece tudo.', { sim: 'Ligar' }));
  if (id === 'loja_ajustes') return !!(await perguntar('Deixar a Muse editar a loja? Vão os serviços, os preços, os pacotes, os cupons, as perguntas frequentes, os textos, os prazos e as cores. Ela propõe, e só entra quando você buscar aqui. Pode também sugerir o flyer de um serviço que você criou. Ele vai para a página quando você usar aqui, ou direto, quando você disser sim à Muse na conversa. Não vão consulentes, pedidos, saldos, chave Pix nem o token do bot.', { sim: 'Ligar' }));
  if (MU_AREA[id] && !lj.dados.museCaixa) return nao('A loja que está no ar ainda não conhece esta função. É preciso publicar a loja nova. Nada mudou.');
  if (id === 'loja_na_hora') {
    if (!lj.dados.naHora) return nao('A loja que está no ar ainda não conhece esta função. É preciso publicar a loja nova. Nada mudou.');
    if (!muLigada('loja_ajustes')) return nao('Ligue antes Editar a loja, na caixa dela.');
    return !!(await perguntar('Deixar a Muse mudar a loja na hora? O que você aprovar na conversa vale na loja já, sem passar por aqui, e consulentes veem: pausar e abrir, serviços, preços, pacotes, cupons, perguntas, textos, prazos e cores. Ela mostra antes e pede um código, mas o conector não tem como conferir se você disse sim. Quem tiver a chave dela, com a caixa destravada, muda a loja em seu nome. Pagamento, saldo, devolução e chave Pix ela não muda. O que mudou aparece na tela Loja' + (lj.dados.telegram ? ', e o bot avisa você.' : '.') + ' Desligar revoga na hora.', { sim: 'Ligar' }));
  }
  if (id === 'loja_numeros') return !!(await perguntar('Deixar a Muse ler os números da loja? Vão só contas somadas: pedidos por situação e serviço, prazos, vendas e créditos do mês e pagamentos para conferir. Nada de nome nem de consulente. Em mês de uma venda só, o total é o valor dela. O que ela ler fica também com a Meta.', { sim: 'Ligar' }));
  if (id === 'loja_relatos') return !!(await perguntar('Deixar a Muse ler os relatos novos de problemas? Vai o que a pessoa escreveu, com contato, link, código e data tapados, mas o app não reconhece tudo. A página avisa a pessoa antes de enviar. Os relatos que já chegaram sem esse aviso não vão. Ela só pode marcar como triado. O que ela ler fica também com a Meta.', { sim: 'Ligar' }));
  if (!muLigada('loja')) return nao('Ligue antes Pedidos da loja, na caixa dela.'); if (!lj.dados.telegram) return nao('Ligue antes o seu Telegram ao bot, na Loja: é por ele que você fica sabendo de cada publicação.');
  return !!(await perguntar('Deixar a Muse publicar respostas na loja? É a de maior risco. A resposta vai direto para a página da pessoa, gasta os créditos do pedido e não tem volta. Ela mostra tudo antes e pede um código, mas o conector não tem como conferir se você disse sim. Quem tiver a chave dela, com a caixa destravada, publica em seu nome. O bot avisa cada uma, e são até 20 por dia. Desligar revoga na hora.', { sim: 'Deixar publicar' }));
}
PREPARAR['muse-funcoes'] = async () => { muFnDesenhar(); try { if (await muFuncoes() === 'veio' && telaAtual === 'muse-funcoes') { muFnDesenhar(); falar('A Muse desligou funções na conversa. A lista já está certa.'); } } catch (e) { /* sem internet: fica o daqui */ } };
const muFnTodas = async (sim) => { const m = {}; CF_DA_MUSE.forEach((f) => { if (!sim || !f.soAqui) m[f.id] = sim; }); const falta = CF_DA_MUSE.filter((f) => f.soAqui && !muLigada(f.id)).map((f) => cfDaMuse(f.id).nome); await muFnMudar(m, !sim ? 'Desliguei todas.' : falta.length ? 'Liguei todas, menos as que se marcam uma a uma: ' + muLista(falta) + '.' : 'Liguei todas.'); };
$('mf-ligar').onclick = () => muFnTodas(true);
$('mf-desligar').onclick = () => muFnTodas(false);

const prepararInicioAntesMuse = PREPARAR.inicio;
PREPARAR.inicio = () => { prepararInicioAntesMuse(); muQuieto(); };
muQuieto();
