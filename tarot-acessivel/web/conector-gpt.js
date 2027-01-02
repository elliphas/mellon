// Feito por ferramentas/montar_gpt.mjs a partir de conector-muse.js. Não editar: mude lá e rode o montador.
// Ânima: a caixa do ChatGPT no conector. É outra caixa, com chave, senha, funções, envios e registro só dela. Tudo nasce desligado, e a loja não entra.
'use strict';

const GP_CFG = 'anima.conectorGpt';
const GP_FORA = '[fora: outra pessoa]', GP_SINASTRIA = '[fora: sinastria, porque tem dados de outra pessoa]', GP_TAPADO = /\[fora: /;
const GP_BUSCAR = 'Buscar do ChatGPT';
const gpCfg = () => Object.assign({ dona: '', ativa: false, cofre: null, minutos: 30, zerado: 0, ligadas: {}, fnQuando: 0, fnSujo: false, aut: {}, todas: 0, fora: {}, semAceite: {}, tirar: {}, opc: {}, memoria: false, fichas: {}, retratos: {}, env: {}, baralhos: {}, loja: {}, padrao: null, resultado: '' }, guardado(GP_CFG, {}));
/** Lê, muda e guarda de uma vez, para duas esperas não se atropelarem. */
function gpMudar(f) { const c = gpCfg(); f(c); guardar(GP_CFG, c); return c; }
const gpAtiva = () => !cnCel() && gpCfg().ativa;
const gpCofre = () => (gpAtiva() ? gpCfg().cofre : null);
const gpOpc = (p) => Object.assign({ mandar: false, nasc: false, notas: false, historico: false, retrato: false }, gpCfg().opc[p || perfilId]);
const gpLigada = (id) => gpCfg().ligadas[id] === true;
const gpChaveDela = async () => 'gpt_' + seloHex(await seloResumo('gpt:' + gpCfg().dona));
async function gpPedir(metodo, caminho, corpo) {
  if (!gpCfg().dona || cnCel()) throw new Error('a caixa do ChatGPT não está ligada neste aparelho');
  try { return await cnPedirCom(gpCfg().dona, metodo, caminho.replace(/^\/api/, '/api/gpt'), corpo); } catch (e) {
    if (e.status === 404) throw Object.assign(new Error('o conector que está no ar ainda não conhece o ChatGPT'), { status: 404 });
    throw e;
  }
}

// ---------------------------------------------------------------- quem está autorizado
let gpLido = { bruto: null, c: null };
/** A configuração só para ler, sem abrir de novo se nada mudou: é perguntada ficha por ficha. */
function gpLer() { const bruto = localStorage.getItem(chaveReal(GP_CFG)); if (!gpLido.c || gpLido.bruto !== bruto) gpLido = { bruto, c: gpCfg() }; return gpLido.c; }
function gpAutorizada(c) { if (!c || c.semClaude) return false; const m = gpLer(); return !!(m.aut[c.id] || (m.todas && !m.fora[c.id] && !gpSemAceite(c))); }
const gpNomes = (t) => csSemAcento(t).replace(/\s+/g, ' ').trim();
/** Todas as fichas, de todos os perfis deste aparelho. */
function gpTodas() {
  return perfis.flatMap((p) => { if (p.id === perfilId) return consulentes; try { return JSON.parse(localStorage.getItem(chaveReal(CS_C, p.id))) || []; } catch (e) { return []; } });
}
/** Quem procura e tapa nomes de quem não está autorizado: {cita(objeto), tapar(objeto)}. Nome inteiro sempre; o primeiro nome, se não for também o de alguém autorizado nem o de quem atende. */
function gpFiltro() {
  const todas = gpTodas(), livres = new Set(todas.filter(gpAutorizada).map((c) => gpNomes(c.nome).split(' ')[0]).concat(gpNomes(CFG.oraculista || '').split(' ')[0]));
  const certos = new Set(todas.filter(gpAutorizada).map((c) => gpNomes(c.nome))), nomes = new Set();
  todas.filter((c) => !gpAutorizada(c)).forEach((c) => { const n = gpNomes(c.nome), um = n.split(' ')[0]; if (n.length > 1 && !certos.has(n)) nomes.add(n); if (um.length > 2 && !livres.has(um)) nomes.add(um); });
  const re = nomes.size ? new RegExp('(?<![\\p{L}\\p{N}])(?:' + [...nomes].sort((a, b) => b.length - a.length).map((n) => n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/ /g, '\\s+')).join('|') + ')(?![\\p{L}\\p{N}])', 'gu') : null;
  // letra por letra, para o lugar achado sem acento ser o mesmo no texto
  const lisa = (s) => Array.from(s, (l) => { const x = l.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase(); return x.length === l.length ? x : l; }).join('');
  const texto = (v) => { if (!re) return v; const s = v.normalize('NFC'); let r = '', fim = 0; for (const m of lisa(s).matchAll(re)) { r += s.slice(fim, m.index) + GP_FORA; fim = m.index + m[0].length; } return fim ? r + s.slice(fim) : v; };
  // nome de carta e de baralho não é nome de pessoa
  const NAO = new Set(['id', 'nome', 'consulente', 'cliente', 'cartas', 'baralho', 'nome_baralho', 'tiragem', 'tiragem_id', 'consulta_id', 'ligada', 'perfil', 'quem_atende', 'oraculo', 'k']);
  const tapar = (o, chave) => (typeof o === 'string' ? (NAO.has(chave) ? o : texto(o)) : Array.isArray(o) ? (NAO.has(chave) ? o : o.map((x) => tapar(x, chave))) : o && typeof o === 'object' ? (NAO.has(chave) ? o : Object.fromEntries(Object.entries(o).map(([k, v]) => [k, tapar(v, k)]))) : o);
  const cita = (o) => (typeof o === 'string' ? texto(o) !== o : !!o && typeof o === 'object' && Object.values(o).some(cita));
  const deQuem = (nome) => !nome || !nome.trim() || certos.has(gpNomes(nome)); // nome solto só passa se for de alguém autorizado
  return { cita, tapar, deQuem };
}
/** Sem a sinastria: quem é a outra pessoa não autorizou. */
function gpSemSinastria(l) {
  const nome = csNomeOraculo('sinastria');
  return l.map((x) => (x.oraculo === nome ? Object.assign({}, x, { titulo: 'Sinastria', texto: GP_SINASTRIA, pergunta: '', recado: '' }, x.nota ? { nota: GP_SINASTRIA } : {}, x.anotacao ? { anotacao: GP_SINASTRIA } : {}) : x));
}
function gpMontarFicha(c, filtro) {
  const f = fcMontar(c, gpOpc());
  if (f.consultas) f.consultas.forEach((q) => { q.resultados = gpSemSinastria(q.resultados); });
  if (f.tiragens_avulsas) f.tiragens_avulsas = gpSemSinastria(f.tiragens_avulsas);
  return filtro.tapar(f);
}
const gpConsultaVai = (q) => !!q && (csEhEu(q) || gpAutorizada(csConsulente(q.consulenteId)));
function gpPacote(q) { const p = cnPacote(q); p.itens = gpSemSinastria(p.itens); return gpFiltro().tapar(p); }
function gpRetrato() {
  const filtro = gpFiltro(), r = gaRetrato((o, id) => (id ? !gpAutorizada(csConsulente(id)) : o.paginas ? filtro.cita(o) || o.paginas.some((p) => p.tipo === 'capa' && !filtro.deQuem(p.cliente)) : !filtro.deQuem(o.cliente)), gpOpc().notas);
  ['guardadas', 'cobrancas', 'baralhos'].forEach((k) => { r[k] = filtro.tapar(r[k]); });
  r.tiragens_minhas = r.tiragens_minhas.filter((t) => !filtro.cita(t.papeis) && !filtro.cita(t.nome)); r.combos = r.combos.filter((m) => m.fixo || !filtro.cita(m.nome));
  return r;
}
/** Se um registro da agenda, do diário, dos significados ou dos modelos pode ir. */
const gpMemPode = (v, filtro) => (v.consulente_id ? gpAutorizada(csConsulente(v.consulente_id)) : filtro.deQuem(v.consulente)) && !filtro.cita(Object.assign({}, v, { consulente: '' }));

// ---------------------------------------------------------------- mandar
/** Zerada pela conversa ou por aqui: nada volta a ir sozinho. A chave, as funções e as fichas autorizadas continuam. */
function gpEsquecerEnvios(zerado) {
  gpMudar((c) => { Object.assign(c, { cofre: null, zerado, memoria: false, fichas: {}, retratos: {}, env: {}, baralhos: {}, loja: {}, tirar: {}, padrao: null }); delete c.ligadas.pix; Object.values(c.opc).forEach((o) => { o.mandar = false; o.retrato = false; }); });
  gpLojaDesligar();
}
async function gpEstado() { const e = await gpPedir('GET', '/api/cofre'); if ((e.zerado || 0) !== gpCfg().zerado) gpEsquecerEnvios(e.zerado || 0); return e; }
async function gpGarantir() {
  if (!gpAtiva()) return false;
  const e = await gpEstado(), c = gpCofre(); if (!c) return false;
  if (!e.existe) { await gpPedir('PUT', '/api/cofre', Object.assign({ minutos: gpCfg().minutos }, c)); gpMudar((x) => { Object.assign(x, { fichas: {}, retratos: {}, env: {}, loja: {} }); }); } // 30 dias sem uso: o servidor esqueceu
  return true;
}
let gpFnFila = Promise.resolve();
function gpFuncoes() { const r = gpFnFila.then(gpFnTrocar); gpFnFila = r.catch(() => {}); return r; }
async function gpFnTrocar() {
  if (!gpAtiva()) return '';
  const p = gpCfg();
  if (p.fnSujo || !p.fnQuando) {
    const f = (await gpPedir('PUT', '/api/funcoes', { ligadas: p.ligadas })).funcoes;
    gpMudar((c) => { Object.keys(p.ligadas).forEach((id) => { if (p.ligadas[id] === true && f.ligadas[id] !== true) p.ligadas[id] = c.ligadas[id] = false; }); c.fnQuando = f.quando; c.fnSujo = JSON.stringify(c.ligadas) !== JSON.stringify(p.ligadas); }); return 'foi';
  }
  const la = (await gpPedir('GET', '/api/funcoes')).funcoes;
  if (!la) { gpMudar((c) => { c.fnSujo = true; }); return gpFnTrocar(); }
  if (la.quando === p.fnQuando || gpCfg().fnSujo) return '';
  gpMudar((c) => { Object.keys(c.ligadas).forEach((id) => { if ((la.ligadas || {})[id] !== true) c.ligadas[id] = false; }); c.fnQuando = la.quando; }); // pela conversa só se desliga
  return 'veio';
}
async function gpMandarFichas(k) {
  const o = gpOpc(), vao = o.mandar ? consulentes.filter(gpAutorizada) : [], ids = new Set(vao.map((c) => c.id)), valem = new Set(gpTodas().filter(gpAutorizada).map((c) => c.id)), filtro = gpFiltro(); let foram = 0, sairam = 0;
  for (const [id, v] of Object.entries(gpCfg().fichas)) {
    if (v.p === perfilId ? ids.has(id) : perfis.some((p) => p.id === v.p) && valem.has(id)) continue;
    await gpPedir('DELETE', '/api/ficha/' + id); gpMudar((c) => { delete c.fichas[id]; }); sairam++;
  }
  for (const c of vao) {
    const f = gpMontarFicha(c, filtro), h = await fcResumo(k + JSON.stringify(f)), antes = gpCfg().fichas[c.id]; if (antes && antes.h === h) continue;
    if (!gpAutorizada(c)) continue; // desmarcada enquanto mandava
    gpMudar((x) => { x.fichas[c.id] = { h: '', p: perfilId }; }); // antes de mandar: se a resposta se perder, ainda se tira de lá
    await gpPedir('PUT', '/api/ficha/' + c.id, { autorizada: true, resumo: await cofreCifrar(k, { nome: f.nome, nascimento: f.nascimento, perfil: f.perfil, quem_atende: f.quem_atende, consultas: f.consultas && f.consultas.length, ultima_atividade: o.historico ? isoDoDia(csUltimaAtividade(c)) : undefined }), ficha: await cofreCifrar(k, f) });
    gpMudar((x) => { x.fichas[c.id] = { h, p: perfilId }; }); foram++;
  }
  return { foram, sairam, total: vao.length };
}
/** O que o ChatGPT mudou na memória e ainda não foi buscado: [{col, id, quando, apagado, v}]. */
async function gpMemNova(k) {
  const l = [], t = mmTudo();
  for (const x of (await gpPedir('GET', '/api/memoria')).itens) {
    const meu = x.col in MM_COLECOES && t[x.col][x.id]; if (!(x.col in MM_COLECOES) || (meu ? meu.quando >= x.quando : x.apagado)) continue;
    if (!x.apagado && x.cif) { try { x.v = await cofreDecifrar(k, x.cif); } catch (e) { continue; } }
    l.push(x);
  }
  return l;
}
async function gpMandarMemoria(k) {
  const vai = gpCfg().memoria, la = new Map((await gpPedir('GET', '/api/memoria')).itens.map((x) => [x.col + '/' + x.id, x])); if (!vai && !la.size) return;
  const t = mmTudo(), filtro = gpFiltro(), vao = [];
  for (const col of Object.keys(MM_COLECOES)) for (const [id, r] of Object.entries(t[col])) {
    if (!mmDaqui(r)) continue;
    const l = la.get(col + '/' + id);
    if (!r.apagado && !gpMemPode(r.v, filtro)) { if (l) await gpPedir('DELETE', '/api/memoria/' + col + '/' + id); continue; }
    if (l ? l.quando >= r.quando : r.apagado || !vai) continue;
    if (!gpLigada(col)) continue;
    vao.push(Object.assign({ col, id, quando: r.quando }, r.apagado ? { apagado: true } : MM_COLECOES[col] ? { cif: await cofreCifrar(k, r.v) } : { v: r.v }));
  }
  for (let i = 0; i < vao.length; i += 100) await gpPedir('PUT', '/api/memoria', { itens: vao.slice(i, i + 100) });
}
async function gpMandarRetrato(k) {
  const vai = gpOpc().retrato;
  for (const p of Object.keys(gpCfg().retratos)) if (p === perfilId ? !vai : !perfis.some((x) => x.id === p)) { await gpPedir('DELETE', '/api/retrato/' + p); gpMudar((c) => { delete c.retratos[p]; }); }
  if (!vai) return;
  const r = gpRetrato(), h = await fcResumo(k + JSON.stringify(r)); if (gpCfg().retratos[perfilId] === h) return;
  gpMudar((c) => { c.retratos[perfilId] = ''; }); await gpPedir('PUT', '/api/retrato/' + perfilId, { cif: await cofreCifrar(k, r) }); gpMudar((c) => { c.retratos[perfilId] = h; });
}
const gpJogo = () => { const { principal, apoio, estilo } = pjLer(); return { principal, apoio, estilo }; };
/** O padrão de jogo daqui vai; o que ele mudou e ainda não foi buscado não se perde. */
async function gpMandarPadrao() {
  if (!gpLigada('padrao')) return;
  const j = gpJogo(); if (gpFiltro().cita(j.estilo || '')) j.estilo = '';
  const h = JSON.stringify(j), foi = gpCfg().padrao; if (foi && foi.h === h) return;
  const la = (await gpPedir('GET', '/api/padrao')).padrao; if (la && (!foi || la.quando !== foi.quando)) return;
  const r = (await gpPedir('PUT', '/api/padrao', j)).padrao; gpMudar((c) => { c.padrao = { h, quando: r.quando }; });
}
/** Tira da caixa tudo o que é de uma pessoa, também o que o ChatGPT fez para ela e não foi buscado. */
async function gpTirarPessoa(cid, k) {
  await gpPedir('DELETE', '/api/ficha/' + cid);
  const minhas = new Set(consultas.filter((q) => q.consulenteId === cid).map((q) => q.id)); for (const id of minhas) if (gpCfg().env[id]) await gpPedir('DELETE', '/api/consulta/' + id);
  if (k) {
    const { novas, caixa, pedidos } = await gpPedir('GET', '/api/novas'), abrir = async (x) => { try { return await cofreDecifrar(k, x.cif); } catch (e) { return {}; } };
    for (const x of novas) if (minhas.has(x.id) || (await abrir(x)).consulente_id === cid) { minhas.add(x.id); await gpPedir('DELETE', '/api/consulta/' + x.id); }
    for (const x of caixa || []) { const n = await abrir(x); if (n.consulente_id === cid || minhas.has(n.consulta_id)) await gpPedir('DELETE', '/api/caixa/' + x.id); }
    for (const x of pedidos || []) { const p = await abrir(x); if ([p.pessoa, p.alvo, (p.valores || {}).consulenteId, (p.valores || {}).de].includes(cid) || minhas.has(gaDaConsulta(p))) await gpPedir('DELETE', '/api/pedido/' + x.id); }
    for (const x of (await gpPedir('GET', '/api/memoria')).itens) if (x.cif && (await abrir(x)).consulente_id === cid) await gpPedir('DELETE', '/api/memoria/' + x.col + '/' + x.id);
  }
  gpMudar((c) => { delete c.fichas[cid]; delete c.tirar[cid]; minhas.forEach((id) => { delete c.env[id]; }); });
}
let gpFila = Promise.resolve();
/** Manda o que mudou e tira o que não pode mais estar lá. Uma troca por vez. */
function gpSincronizar() { const r = gpFila.then(gpTrocar); gpFila = r.catch(() => {}); return r; }
async function gpTrocar() {
  if (!gpAtiva()) return null;
  // marcada em Nunca mandar por outro caminho, como a sincronia dos perfis, apagada, ou sem Todas as fichas autorizadas: a autorização cai de vez, e o que é da pessoa sai
  gpAnotarAceite(); const valem = new Set(gpTodas().filter(gpAutorizada).map((c) => c.id)), caem = Object.keys(Object.assign({}, gpCfg().aut, gpCfg().fichas)).filter((id) => !valem.has(id));
  if (caem.length) gpMudar((c) => caem.forEach((id) => { delete c.aut[id]; c.tirar[id] = true; }));
  await gpFuncoes();
  if (!(await gpGarantir())) { if (ljEu() && !gpCofre()) await gpRevogarNaLoja(); return null; } // zerada pela conversa: a loja não fica com permissão solta
  const k = gpCofre().k; let r = null, falhou = null; const tentar = async (f) => { try { return await f(); } catch (e) { falhou = falhou || e; return null; } };
  for (const id of Object.keys(gpCfg().tirar)) await tentar(() => gpTirarPessoa(id, k));
  r = await tentar(() => gpMandarFichas(k));
  for (const id of Object.keys(gpCfg().env)) { const q = consultas.find((x) => x.id === id); if (q && !gpConsultaVai(q)) await tentar(async () => { await gpPedir('DELETE', '/api/consulta/' + id); gpMudar((c) => { delete c.env[id]; }); }); }
  await tentar(() => gpMandarMemoria(k)); await tentar(() => gpMandarRetrato(k)); await tentar(gpMandarPadrao); await tentar(() => gpMandarLoja(k));
  for (const id of Object.keys(gpCfg().baralhos)) if (!acharBaralho(id)) await tentar(() => gpTirarBaralho(id));
  if (falhou) throw falhou;
  return r;
}
let gpVez = 0;
/** Em silêncio, na tela inicial e quando a loja atualiza. */
function gpQuieto(agora) {
  if (!gpAtiva() || (!agora && Date.now() - gpVez < 120000)) return;
  gpVez = Date.now(); setTimeout(() => gpSincronizar().catch(() => {}), agora ? 0 : 5000);
}

// a loja não entra nesta caixa: quem compra aceitou, na página, um texto que não fala do ChatGPT
const gpLojaVai = () => false, gpRevogarNaLoja = async () => {}, gpMandarLoja = async () => {}, gpLojaDesligar = () => {};

// ---------------------------------------------------------------- buscar o que ele pediu
/** Por que um pedido dele não pode entrar, ou vazio. A autorização vale na hora de entrar, não na hora em que foi pedido. */
function gpPode(p) {
  const ficha = (id) => gpAutorizada(csConsulente(gaFicha(id))), v = p.valores || {}, sem = 'a ficha não está autorizada para o ChatGPT';
  if (JSON.stringify(v).match(GP_TAPADO)) return 'o texto traz um trecho tapado, e gravar apagaria o que você escreveu';
  if ((p.pessoa && !ficha(p.pessoa)) || (v.consulenteId && !ficha(v.consulenteId)) || (p.op === 'ficha.juntar' && !ficha(v.de))) return sem;
  const q = gaDaConsulta(p) && consultas.find((x) => x.id === gaDaConsulta(p)); if (q && !gpConsultaVai(q)) return sem;
  if (/^(guardada|cobranca)\./.test(p.op)) { const h = [leitura].concat(historico).find((x) => x && (x.id === p.alvo || (x.cobrancas || []).some((c) => c.id === p.alvo))); if (h && (h.consulenteId ? !ficha(h.consulenteId) : !gpFiltro().deQuem(h.cliente))) return sem; }
  return '';
}
const GP_CAIXA = { gpt: true, k: () => gpCofre().k, ligada: gpLigada, pedir: gpPedir, sincronizar: gpFuncoes, pode: gpPode, onde: 'Perfil e ajustes, Assistentes, ChatGPT, O que o ChatGPT pode fazer' };
/** Tudo o que espera, aberto e em palavras: {frases, novas, caixa, pedidos, revisoes, mem, padrao}. */
async function gpEspera() {
  const k = gpCofre().k, la = await gpPedir('GET', '/api/novas'), abrir = async (x) => { try { return await cofreDecifrar(k, x.cif); } catch (e) { return null; } }, f = [], vindas = guardado(FC_VINDAS, {});
  const novas = []; for (const x of la.novas) { const n = await abrir(x), v = vindas[x.id]; if (!n || (v && v.quando === x.quando)) continue; novas.push(Object.assign({ n }, x)); f.push((v ? 'Completar a consulta de ' : 'Pôr na ficha a consulta de ') + (n.consulente || 'Para mim') + '.'); }
  const caixa = []; for (const x of la.caixa || []) { const n = await abrir(x); if (!n) continue; caixa.push(Object.assign({ n }, x)); if (!vindas[x.id]) f.push(n.tipo === 'tiragem' ? 'Pôr um resultado a mais em uma consulta.' : 'Guardar uma anotação ditada.'); }
  const pedidos = []; for (const x of (la.pedidos || []).sort((a, b) => a.quando - b.quando)) { const p = await abrir(x); if (!p) continue; pedidos.push(x); f.push(p.frase); }
  const revisoes = []; for (const [id, e] of Object.entries(gpCfg().env)) { const q = consultas.find((y) => y.id === id), r = q && (await gpPedir('GET', '/api/consulta/' + id)).revisao; if (!r || r.quando === e.vista) continue; const a = r.cif ? await abrir(r) : null; if (!a) continue; revisoes.push({ q, r: Object.assign(a, { quando: r.quando }) }); f.push('Pôr a revisão na consulta de ' + csNomeDe(q) + ', ' + csData(q.data) + '.'); }
  const mem = await gpMemNova(k); mem.forEach((x) => f.push({ agenda: 'Agenda', diario: 'Diário pessoal', significados: 'Significado de carta', modelos: 'Modelo de leitura' }[x.col] + ': ' + (x.apagado ? 'apagar um registro.' : (x.v.texto || x.v.nome || 'um registro').slice(0, 100) + (x.v.consulente ? ', ' + x.v.consulente : '') + '.')));
  const lp = (await gpPedir('GET', '/api/padrao')).padrao, foi = gpCfg().padrao, padrao = lp && (!foi || foi.quando !== lp.quando) ? lp : null; if (padrao) f.push('Mudar a sua consulta de sempre. Ela é uma só: vale também no Claude e na Muse.');
  return { f, novas, caixa, pedidos, revisoes, mem, padrao };
}
function gpDizerCom(t, auto) { gpMudar((c) => { c.resultado = fcHora(Date.now()) + ': ' + t; }); if (auto) auto.disse = t; else falar(t, true); if (telaAtual === 'gpt') gpDesenhar(); }
async function gpBuscar(auto) {
  const falar = auto ? () => {} : window.falar, gpDizer = (t) => gpDizerCom(t, auto); // na hora, quem fala é na-hora.js
  if (fcOcupado) { falar('Ainda estou mandando ou buscando. Espere terminar.', true); return; }
  if (!gpCofre()) { falar('Crie a senha do ChatGPT primeiro, em Perfil e ajustes, Assistentes, ChatGPT.', true); return; }
  fcOcupado = true; falar('Buscando do ChatGPT.');
  try {
    await gpFila; if (!(await gpGarantir())) { gpDizer('A caixa do ChatGPT foi zerada. Não há nada para buscar.'); return; }
    if (telaAtual === 'consulta') csGravarCamposConsulta(); if (telaAtual === 'consulente') csGravarFicha(false);
    const e = await gpEspera(); if (!e.f.length) { gpDizer('O ChatGPT não pediu nada novo.'); return; }
    if (!auto && !(await perguntar('O ChatGPT pediu: ' + e.f.slice(0, 8).join(' ') + (e.f.length > 8 ? ' E mais ' + (e.f.length - 8) + '.' : '') + ' Fazer agora? O que apaga, junta ou mexe em cobrança ainda pergunta de novo.', { sim: 'Fazer', nao: 'Agora não' }))) { gpDizer('Nada mudou. O que o ChatGPT pediu continua esperando.'); return; }
    const conta = { nova: 0, mudou: 0, conflito: 0, outro: 0, carta: 0, resultado: 0, nota: 0, tapado: 0, sem: 0 }, nomes = new Set(), fora = [];
    for (const x of e.novas.sort((a, b) => a.quando - b.quando)) { const r = rgCom({ frase: 'Consulta de ' + (x.n.consulente || 'Para mim') + ', completada na conversa.', op: 'consulta', de: 'o ChatGPT' }, () => fcReceber(x.id, x.quando, x.n)); if (r) conta[r]++; if (r === 'nova') nomes.add(x.n.consulente); const q = consultas.find((y) => y.id === x.id); if (r !== 'outro' && q && !gpConsultaVai(q)) fora.push(x.id); }
    for (const x of e.caixa.sort((a, b) => a.quando - b.quando)) { const r = rgCom({ frase: 'Anotação ou carta da conversa.', op: 'caixa', de: 'o ChatGPT' }, () => fcReceberCaixa(x.id, x.n)); if (r) conta[r]++; if (r !== 'outro') await gpPedir('DELETE', '/api/caixa/' + x.id); }
    let campos = 0;
    for (const { q, r } of e.revisoes) {
      if (!gpConsultaVai(q)) { conta.sem++; continue; }
      const limpa = (o) => Object.fromEntries(Object.entries(o || {}).filter(([, v]) => { const ruim = GP_TAPADO.test(v); if (ruim) conta.tapado++; return !ruim; }));
      try { campos += await cnAplicar(q, { quando: r.quando, campos: limpa(r.campos), itens: Object.fromEntries(Object.entries(r.itens || {}).map(([id, c]) => [id, limpa(c)])) }, gpCfg().env[q.id], (id, d) => gpMudar((c) => { c.env[id] = d; }), auto, 'o ChatGPT'); } catch (x) { if (!(x instanceof GaEspera)) throw x; auto.espera.push({ id: 'r' + q.id + r.quando, frase: 'Pôr a revisão na consulta de ' + csNomeDe(q) + ', ' + csData(q.data) + '.', motivo: x.message }); }
    }
    const f = (await gaReceberPedidos(e.pedidos, GP_CAIXA, auto)).slice();
    if (e.mem.length) { const t = mmTudo(); let n = 0; e.mem.forEach((x) => { const meu = t[x.col][x.id]; if (meu && meu.quando >= x.quando) return; t[x.col][x.id] = x.apagado ? { quando: x.quando, apagado: true } : { quando: x.quando, v: x.v }; n++; }); rgCom({ frase: 'Agenda, diário, significados ou modelos: ' + csPlural(n, 'mudança', 'mudanças') + '.', op: 'memoria', de: 'o ChatGPT' }, () => guardar(MM_CHAVE, t)); f.push('Agenda, diário, significados ou modelos: ' + csPlural(n, 'mudança', 'mudanças')); }
    if (e.padrao) { const { principal, apoio, estilo } = e.padrao; rgCom({ frase: 'A sua consulta de sempre.', op: 'padrao', de: 'o ChatGPT' }, () => guardar(PJ_CHAVE, { principal, apoio, estilo, quando: pjLer().quando, sujo: true })); gpMudar((c) => { c.padrao = { h: JSON.stringify(gpJogo()), quando: e.padrao.quando }; }); pjSincronizar().catch(() => {}); f.push('O padrão de jogo mudou'); }
    for (const id of fora) await gpPedir('DELETE', '/api/consulta/' + id).catch(() => {});
    if (!auto && ['consulentes', 'consulente', 'consulta'].includes(telaAtual)) PREPARAR[telaAtual]();
    if (auto && conta.outro) auto.espera.push({ id: 'outro', frase: csPlural(conta.outro, 'consulta', 'consultas') + ' de outro perfil.', motivo: 'é de outro perfil' });
    if (conta.nova) f.push(csPlural(conta.nova, 'consulta nova', 'consultas novas') + ': ' + [...nomes].filter(Boolean).join(', ') + '. Abra em Consulentes');
    if (conta.mudou) f.push(csPlural(conta.mudou, 'consulta completada', 'consultas completadas'));
    if (campos) f.push('A revisão entrou: ' + csPlural(campos, 'campo mudado', 'campos mudados'));
    if (conta.carta + conta.resultado) f.push(csPlural(conta.carta + conta.resultado, 'resultado a mais entrou', 'resultados a mais entraram'));
    if (conta.nota) f.push(csPlural(conta.nota, 'anotação ditada entrou', 'anotações ditadas entraram'));
    if (conta.conflito) f.push('Em ' + csPlural(conta.conflito, 'consulta', 'consultas') + ', o que você escreveu aqui ficou no lugar do que mudou no ChatGPT');
    if (conta.outro) f.push(csPlural(conta.outro, 'consulta é', 'consultas são') + ' de outro perfil. Abra o outro perfil e busque lá');
    if (conta.tapado) f.push('Não gravei ' + csPlural(conta.tapado, 'texto', 'textos') + ' com trecho tapado: ficou o seu');
    if (conta.sem) f.push(csPlural(conta.sem, 'revisão ficou', 'revisões ficaram') + ' de fora: a ficha não está mais autorizada');
    if (auto) auto.feitas.push(...f);
    gpDizer('Do ChatGPT. ' + (f.length ? f.join('. ') + '.' : 'Nada mudou.')); gpQuieto(true);
  } catch (e) { if (auto) auto.erro = e; gpDizer('Não consegui buscar do ChatGPT: ' + fcErro(e) + '.'); } finally { fcOcupado = false; }
}
/** Joga fora o que ele pediu e ainda não entrou. */
async function gpDescartar() {
  if (!(await gpGarantir())) return 'Não há nada esperando.';
  const e = await gpEspera(); if (!e.f.length) return 'O ChatGPT não pediu nada.';
  if (!(await perguntar('Descartar o que o ChatGPT pediu? ' + e.f.slice(0, 8).join(' ') + (e.f.length > 8 ? ' E mais ' + (e.f.length - 8) + '.' : '') + ' Isto se perde.', { sim: 'Descartar' }))) return '';
  for (const x of e.pedidos) await gpPedir('DELETE', '/api/pedido/' + x.id);
  for (const x of e.caixa) await gpPedir('DELETE', '/api/caixa/' + x.id);
  for (const x of e.novas) await gpPedir('DELETE', '/api/consulta/' + x.id);
  for (const x of e.mem) await gpPedir('DELETE', '/api/memoria/' + x.col + '/' + x.id);
  for (const x of e.revisoes) gpMudar((c) => { c.env[x.q.id].vista = x.r.quando; });
  if (e.padrao) gpMudar((c) => { c.padrao = { h: '', quando: e.padrao.quando }; });
  gpQuieto(true); return 'Descartado. Nada mudou aqui.';
}

// ---------------------------------------------------------------- a ficha
/** Com Todas ligada, quem é da loja fica de fora: o texto que a pessoa aceitou na página não fala do ChatGPT. */
const gpSemAceite = (c) => !!gpLer().semAceite[c.id] || Object.values(guardado(LJ_FICHAS, {})).some((v) => v.ficha === c.id);
const GP_LOJA_FORA = 'consulentes da loja, porque o texto que aceitaram na página não fala do ChatGPT';
/** Quem veio da loja não pode ser marcado: o texto que a pessoa aceitou na página não fala do ChatGPT. */
async function gpFalta(c) {
  if (c.semClaude) return 'esta ficha está em Nunca mandar esta ficha';
  return Object.values(guardado(LJ_FICHAS, {})).some((v) => v.perfil === perfilId && v.ficha === c.id) ? 'esta pessoa é consulente da loja, e o texto que ela aceitou lá não fala do ChatGPT' : '';
}
/** Guarda o que se sabe do aceite de cada ficha da loja. */
function gpAnotarAceite() {
  const m = {}, t = new Map(gpTodas().map((c) => [c.id, c])); Object.values(guardado(LJ_FICHAS, {})).forEach((v) => { const c = t.get(v.ficha); if (c) m[c.id] = gpSemAceite(c); });
  if (Object.keys(m).some((id) => gpLer().semAceite[id] !== m[id])) gpMudar((c) => { Object.assign(c.semAceite, m); });
}
/** Tira a autorização, e tudo o que é dessa pessoa sai da caixa. Fica de fora também de Todas, até ser marcada de novo; quem está em Nunca mandar já fica por isso. Devolve o que dizer, se falhar. */
async function gpDesautorizar(cid) {
  const nunca = (csConsulente(cid) || {}).semClaude; if (!gpCfg().aut[cid] && !gpCfg().todas) return '';
  gpMudar((c) => { delete c.aut[cid]; if (!nunca) c.fora[cid] = true; if (c.ativa) c.tirar[cid] = true; }); if (!gpAtiva() || !gpCofre()) return '';
  try { await gpSincronizar(); return ''; } catch (e) { return ' Não consegui tirar da caixa do ChatGPT agora: ' + fcErro(e) + '. Vou tentar de novo quando a tela inicial abrir.'; }
}
function gpJuntou(fica, some) {
  const m = gpCfg(), vai = (x) => !!(m.aut[x.id] || (m.todas && !m.fora[x.id] && !gpSemAceite(x))), fora = m.fora[fica.id] || m.fora[some.id], preso = m.semAceite[some.id]; if (!vai(fica) && !vai(some) && !fora && !preso) return;
  const as2 = vai(fica) && vai(some) && !fica.semClaude;
  gpMudar((c) => { delete c.aut[some.id]; delete c.fora[some.id]; delete c.semAceite[some.id]; c.tirar[some.id] = true; if (preso) c.semAceite[fica.id] = true; if (!as2) { if (fora) c.fora[fica.id] = true; delete c.aut[fica.id]; c.tirar[fica.id] = true; } }); gpQuieto(true);
}
/** Apagada aqui: sai da caixa também. */
function gpSaiu(cid, ids) {
  if (!guardado(GP_CFG, null)) return;
  if (cid && (gpCfg().aut[cid] || gpCfg().fichas[cid])) { gpMudar((c) => { delete c.aut[cid]; delete c.fora[cid]; c.tirar[cid] = true; }); gpQuieto(true); }
  if (gpAtiva()) ids.filter((i) => i !== CS_EU).forEach((i) => gpPedir('DELETE', '/api/consulta/' + i).then(() => gpMudar((c) => { delete c.env[i]; })).catch(() => {}));
}
const prepararConsulenteAntesGpt = PREPARAR.consulente;
PREPARAR.consulente = () => { prepararConsulenteAntesGpt(); const c = csConsulente(csVendoC); $('cn-gpt-caixa').hidden = !gpAtiva(); $('cn-gpt').checked = gpAutorizada(c); };
$('cn-gpt').onchange = async () => {
  const c = csConsulente(csVendoC), quer = $('cn-gpt').checked; if (!c) return;
  if (!quer) { const erro = await gpDesautorizar(c.id); falar('Autorização tirada. O ChatGPT não lê mais esta ficha' + (gpCfg().todas ? ', mesmo com Todas as fichas autorizadas ligada' : '') + '. O que ele já leu continua com a OpenAI.' + erro, true); return; }
  $('cn-gpt').checked = false; const nao = await gpFalta(c); if (nao) { falar('Não marquei: ' + nao + '.', true); return; }
  if (!gpCfg().todas && !(await perguntar('Marcar ' + c.nome + ' como ficha autorizada para o ChatGPT? Marque só se a pessoa autorizou você a mostrar os dados dela para a inteligência artificial da OpenAI. Podem ir o nome e o que você ligar em Perfil e ajustes, Assistentes, ChatGPT: nascimento, anotações, perguntas, consultas e lembretes. O que o ChatGPT ler fica também com a OpenAI, e desmarcar depois não apaga lá.', { sim: 'A pessoa autorizou', nao: 'Não marcar' }))) { $('cn-gpt').focus(); return; }
  gpMudar((x) => { x.aut[c.id] = Date.now(); delete x.fora[c.id]; delete x.tirar[c.id]; }); if (csVendoC === c.id) $('cn-gpt').checked = true;
  if (!gpOpc().mandar || !gpCofre()) { falar('Autorizada. Nada foi ainda: falta ligar Mandar as fichas autorizadas, em Perfil e ajustes, Assistentes, ChatGPT.', true); return; }
  try { await gpSincronizar(); falar('Autorizada. A ficha já está na caixa do ChatGPT.', true); } catch (e) { falar('Autorizada, mas não consegui mandar agora: ' + fcErro(e) + '. Vou tentar de novo quando a tela inicial abrir.', true); }
};

// ---------------------------------------------------------------- a consulta e o baralho
function gpNaConsulta(q) {
  const ha = !!(q && gpCfg().env[q.id]); $('cc-gpt-tirar').hidden = !gpCofre() || !ha; $('cc-gpt-buscar').hidden = !gpCofre() || csEhEu(q) || !ha;
}
const prepararConsultaAntesGpt = PREPARAR.consulta;
PREPARAR.consulta = () => { prepararConsultaAntesGpt(); gpNaConsulta(consultas.find((x) => x.id === csVendoQ)); };
$('cc-gpt-buscar').onclick = () => gpBuscar();
async function gpMandarConsulta() {
  const q = consultas.find((x) => x.id === csVendoQ); if (!q || !gpConsultaVai(q)) return;
  if (fcOcupado) { falar('Ainda estou mandando ou buscando. Espere terminar.', true); return; }
  csGravarCamposConsulta(); fcOcupado = true;
  try {
    if (!gpLigada('revisar')) throw new Error('ligue antes Revisar consultas, em Perfil e ajustes, Assistentes, ChatGPT, O que o ChatGPT pode fazer');
    if (!(await gpGarantir())) throw new Error('falta a senha do ChatGPT, em Perfil e ajustes, Assistentes, ChatGPT');
    const env = gpCfg().env[q.id], r = env && (await gpPedir('GET', '/api/consulta/' + q.id)).revisao;
    if (r && r.quando !== env.vista && !(await perguntar('Há uma revisão do ChatGPT que você ainda não buscou. Mandar de novo apaga essa revisão.', { sim: 'Mandar de novo' }))) return;
    gpMudar((c) => { c.env[q.id] = { campos: cnCampos(q), vista: 0 }; });
    await gpPedir('PUT', '/api/consulta/' + q.id, { autorizada: true, cif: await cofreCifrar(gpCofre().k, gpPacote(q)) });
    gpNaConsulta(q); falar('Consulta na caixa do ChatGPT. Peça a ele: abra a consulta de ' + csNomeDe(q) + '. Antes, destrave em Perfil e ajustes, Assistentes, ChatGPT.', true);
  } catch (e) { falar('Não consegui enviar para o ChatGPT: ' + fcErro(e) + '.', true); } finally { fcOcupado = false; }
}
$('cc-gpt-tirar').onclick = async () => {
  const q = consultas.find((x) => x.id === csVendoQ); if (!q || !(await perguntar('Tirar esta consulta da caixa do ChatGPT? Aqui no aparelho ela continua, e o que o ChatGPT já leu fica com a OpenAI.', { sim: 'Tirar' }))) return;
  try { await gpPedir('DELETE', '/api/consulta/' + q.id); gpMudar((c) => { delete c.env[q.id]; }); gpNaConsulta(q); falar('Tirei da caixa do ChatGPT.'); $('cc-titulo').focus(); } catch (e) { falar('Não consegui tirar: ' + fcErro(e) + '.', true); }
};
const gpAnotarBaralho = (id, quando) => gpMudar((c) => { if (quando) c.baralhos[id] = quando; else delete c.baralhos[id]; });
/** O baralho vai sem cifra, como no Claude: por isso descrição que cita alguém vai tapada. */
const gpMandarBaralho = (b) => { const f = gpFiltro(); return cnMandarBaralho(b, (m, c, corpo) => gpPedir(m, c, corpo && corpo.cartas ? Object.assign({}, corpo, { cartas: corpo.cartas.map((x) => Object.assign({}, x, { descricao: f.tapar(x.descricao) })) }) : corpo), gpAnotarBaralho); };
async function gpTirarBaralho(id) { await gpPedir('DELETE', '/api/baralho/' + id); gpAnotarBaralho(id, 0); }
async function gpReenviar(id) { const b = acharBaralho(id); if (!b || !gpAtiva() || !gpCfg().baralhos[id] || cnMandandoBaralho) return; cnMandandoBaralho = true; try { await gpMandarBaralho(b); } catch (e) { /* o botão Atualizar no ChatGPT continua lá */ } finally { cnMandandoBaralho = false; } }
function gpNoBaralho() { const la = !!gpCfg().baralhos[baralhoAberto]; $('bd-gpt-caixa').hidden = !gpAtiva(); $('bd-gpt').textContent = la ? 'Atualizar no ChatGPT' : 'Deixar disponível no ChatGPT'; $('bd-gpt-tirar').hidden = !la; }
const prepararBaralhoAntesGpt = PREPARAR.baralho;
PREPARAR.baralho = () => { prepararBaralhoAntesGpt(); gpNoBaralho(); };
$('bd-gpt').onclick = async () => {
  const b = acharBaralho(baralhoAberto); if (!b || b.embutido) return;
  if (cnMandandoBaralho) { falar('Ainda estou mandando um baralho. Espere terminar.', true); return; }
  if (!cartasDoMonte(b).length) { falar('Este baralho ainda não tem cartas.', true); return; }
  cnMandandoBaralho = true; falar('Mandando o baralho para a caixa do ChatGPT. Deixe o app aberto até eu avisar.', true);
  try { const r = await gpMandarBaralho(b); falar('Pronto. ' + b.nome + ' está na caixa do ChatGPT, com ' + csPlural(r.cartas, 'carta', 'cartas') + '.' + (r.ruins ? ' ' + csPlural(r.ruins, 'foto não abriu e ficou', 'fotos não abriram e ficaram') + ' de fora.' : ''), true); } catch (e) { falar('Não consegui mandar tudo: ' + fcErro(e) + '. Toque de novo para continuar de onde parou.', true); } finally { cnMandandoBaralho = false; if (telaAtual === 'baralho') gpNoBaralho(); }
};
$('bd-gpt-tirar').onclick = async () => { const id = baralhoAberto; if (cnMandandoBaralho || !(await perguntar('Tirar este baralho do ChatGPT? Aqui no aparelho ele continua.', { sim: 'Tirar' }))) return; try { await gpTirarBaralho(id); gpNoBaralho(); $('bd-gpt').focus(); falar('Tirei da caixa do ChatGPT.', true); } catch (e) { falar('Não consegui tirar: ' + fcErro(e) + '.', true); } };

// ---------------------------------------------------------------- a tela
let gpUltimo = null;
function gpEsquecer() { $('gp-chave').value = ''; $('gp-chave-caixa').hidden = true; }
const gpDataHora = (t) => new Date(t).toLocaleDateString('pt-BR') + ', ' + fcHora(t);
const gpLista = (l) => (l.length > 1 ? l.slice(0, -1).join(', ') + ' e ' : '') + l[l.length - 1];
/** As desligadas, com as da loja à parte: Ligar todas não liga estas. */
const gpFaltam = () => { const l = CF_DO_GPT.filter((f) => !gpLigada(f.id)), nome = (f) => cfDoGpt(f.id).nome; return { loja: l.filter((f) => cfDaLoja(f.id)).map(nome), outras: l.filter((f) => !cfDaLoja(f.id)).map(nome) }; };
function gpDesenhar() {
  const c = gpCfg(), ativa = gpAtiva(), o = gpOpc(), e = gpUltimo, aberto = !!(ativa && c.cofre && e && e.aberto_ate > Date.now()), n = CF_DO_GPT.filter((f) => gpLigada(f.id)).length, cel = !!cnCel(), aut = consulentes.filter(gpAutorizada).length, fora = c.todas ? consulentes.filter((x) => !gpAutorizada(x)).map((x) => x.nome) : [];
  $('gp-estado').textContent = cel ? 'Este computador usa o conector do celular. A caixa do ChatGPT se cuida no aparelho em que ela foi criada.' : !ativa ? 'Desligada. O ChatGPT não tem acesso a nada por aqui.' : 'Ligada desde ' + new Date(c.desde).toLocaleDateString('pt-BR') + '. ' + csPlural(n, 'função ligada', 'funções ligadas') + ', de ' + CF_DO_GPT.length + '. ' + (gpFaltam().loja.length ? 'Da loja, faltam: ' + gpLista(gpFaltam().loja) + '. ' : '') + csPlural(aut, 'ficha autorizada', 'fichas autorizadas') + ' neste perfil.' + (e || !c.cofre ? '' : ' Não consegui falar com o servidor agora.');
  $('gp-criar').hidden = ativa || cel; $('gp-corpo').hidden = !ativa;
  $('gp-senha-estado').textContent = !c.cofre ? 'Ainda não há senha. Sem ela, nada de ninguém vai para o ChatGPT.' : !e ? 'Senha criada.' : e.bloqueado ? 'Bloqueado por 3 senhas erradas. Toque em Liberar e destravar.' : aberto ? 'Destravado até ' + fcHora(e.aberto_ate) + '.' : 'Trancado.';
  $('gp-senha').textContent = c.cofre ? 'Trocar a senha do ChatGPT' : 'Criar a senha do ChatGPT';
  $('gp-tempo').value = String(c.minutos); $('gp-destravar').hidden = !c.cofre; $('gp-destravar').textContent = (e && e.bloqueado ? 'Liberar e destravar por ' : 'Destravar por ') + FC_TEMPOS[c.minutos]; $('gp-trancar').hidden = !aberto;
  $('gp-todas').checked = !!c.todas; $('gp-todas-fora').hidden = !fora.length; $('gp-todas-fora').textContent = fora.length ? 'De fora neste perfil: ' + fora.slice(0, 8).join(', ') + (fora.length > 8 ? ' e mais ' + (fora.length - 8) : '') + '.' : '';
  $('gp-mandar').checked = o.mandar; $('gp-partes').hidden = !o.mandar; ['nasc', 'notas', 'historico'].forEach((k) => { $('gp-' + k).checked = o[k]; }); $('gp-memoria').checked = c.memoria; $('gp-retrato').checked = o.retrato;
  const l = Object.keys(c.fichas).length; $('gp-foram').textContent = l ? csPlural(l, 'ficha está', 'fichas estão') + ' na caixa do ChatGPT.' : 'Nenhuma ficha na caixa do ChatGPT.';
  $('gp-resultado').textContent = c.resultado ? 'Última busca, ' + c.resultado : '';
  const reg = $('gp-registro'); reg.innerHTML = ''; const itens = (e && e.registro) || [];
  if (!itens.length) reg.appendChild(criarEl('p', 'Nenhum uso ainda.')); else { const ul = criarEl('ul'); itens.slice(0, 60).forEach((x) => ul.appendChild(criarEl('li', gpDataHora(x.quando) + ': ' + x.acao.replace(/_/g, ' ') + ', ' + x.resultado + (x.n > 1 ? ', ' + x.n + ' vezes' : '') + '.'))); reg.appendChild(ul); }
}
async function gpMostrar() { if (gpAtiva()) { try { const a = await gpPedir('GET', '/api/estado'); await gpFuncoes(); gpUltimo = Object.assign(await gpEstado(), { registro: a.registro }); } catch (e) { gpUltimo = null; } } if (telaAtual === 'gpt') gpDesenhar(); }
PREPARAR.gpt = () => { gpDesenhar(); gpMostrar(); };
$('b-gpt').onclick = () => ir('gpt');
/** Um pedido por vez. fazer devolve a frase, ou vazio se já falou ou se a pessoa desistiu. */
const gpBotao = (id, fazer, foco) => { $(id).onclick = async () => { if (fcOcupado) { falar('Ainda estou mandando ou buscando. Espere terminar.', true); return; } fcOcupado = true; let t = ''; try { t = await fazer(); } catch (e) { t = 'Não consegui: ' + fcErro(e) + '.'; } finally { fcOcupado = false; } await gpMostrar(); if (telaAtual === 'gpt') { const b = $(foco || id); if (t && (foco || b.hidden)) (b.closest('[hidden]') || b.hidden ? $('gp-titulo') : b).focus(); } if (t) falar(t, true); }; };
async function gpPorChave() { $('gp-chave').value = SERVIDOR_CONECTOR + '/gpt/mcp/' + await gpChaveDela(); $('gp-chave-caixa').hidden = false; }
async function gpLigarCaixa(noEndereco) { await gpPedir('PUT', '/api/ligar', { noEndereco }); }
gpBotao('gp-criar', async () => {
  if (!(await perguntar('Criar a caixa do ChatGPT? O ChatGPT é da OpenAI, outra empresa. O que ele ler por aqui fica também com a OpenAI, e desligar depois não apaga lá. Nada vai agora: cada função, cada envio e cada ficha se liga à parte.', { sim: 'Criar' }))) return '';
  if (!gpCfg().dona) gpMudar((c) => { c.dona = seloSorte(32); });
  await gpLigarCaixa(true); gpMudar((c) => { c.ativa = true; c.desde = Date.now(); c.noEndereco = true; c.fnSujo = true; });
  await gpPorChave(); gpFuncoes().catch(() => {}); return 'Caixa criada. O endereço está na tela. Copie e cole no ChatGPT, no campo Server URL.';
}, 'gp-copiar');
gpBotao('gp-ver', async () => { await gpPorChave(); return 'O endereço está na tela. Ele some ao sair daqui.'; }, 'gp-copiar');
$('gp-copiar').onclick = () => falar($('gp-chave').value && A.copiarTexto($('gp-chave').value) ? 'Endereço copiado. É secreto: quem tiver entra na caixa. Cole só no ChatGPT.' : 'Não consegui copiar.', true);
$('gp-abrir').onclick = () => { if (A.abrirNavegador) A.abrirNavegador('https://chatgpt.com/plugins'); else window.open('https://chatgpt.com/plugins', '_blank', 'noopener'); };
$('gp-pronto').onclick = () => { gpEsquecer(); $('gp-ver').focus(); falar('Tirei da tela.'); };
/** Para as outras duas senhas não serem a mesma. */
const gpIgualADela = async (s) => { const c = gpCfg().cofre; return !!(c && await cofreDerivar(s, c.sal) === c.k); };
gpBotao('gp-senha', async () => {
  const antes = gpCofre(), s = await perguntar((antes ? 'Senha nova. A antiga deixa de valer. ' : '') + 'Precisa ser diferente das senhas do Claude e da Muse. Use pelo menos ' + COFRE_MINIMO + ' letras ou números. Maiúsculas, acentos e pontuação não contam. Não use senha de outro lugar: se você a escrever na conversa, ela fica com a OpenAI. Destravar por aqui evita escrever.', { campo: true, rotulo: 'Senha do ChatGPT', sim: antes ? 'Trocar' : 'Criar' });
  if (s === null) return ''; if (!cofreSenhaServe(s)) return 'Senha curta. Use pelo menos ' + COFRE_MINIMO + ' letras ou números. Nada mudou.';
  if (await muIgualAoClaude(s) || await muIgualADela(s)) return 'Esta senha já é a do Claude ou a da Muse. A do ChatGPT precisa ser outra. Nada mudou.';
  await gpEstado(); const velho = gpCofre(), sal = cofreSal(), k = await cofreDerivar(s, sal), novo = { sal, prova: await cofreProva(k), k };
  await gpPedir('PUT', '/api/cofre', Object.assign({ minutos: gpCfg().minutos }, novo, velho ? { antiga: velho.k } : {})); gpMudar((c) => { c.cofre = novo; });
  return (velho ? 'Senha do ChatGPT trocada.' : 'Senha do ChatGPT criada.') + ' Anote: o app não mostra de novo.';
});
gpBotao('gp-destravar', async () => { if (!(await gpGarantir())) return 'A caixa foi zerada. Crie a senha de novo.'; const r = await gpPedir('POST', '/api/cofre/destravar', { k: gpCofre().k, minutos: gpCfg().minutos }); return 'Destravado para o ChatGPT até ' + fcHora(r.aberto_ate) + '. Depois tranca sozinho.'; });
gpBotao('gp-trancar', async () => { await gpPedir('POST', '/api/cofre/trancar'); return 'Trancado para o ChatGPT.'; }, 'gp-destravar');
$('gp-tempo').onchange = async () => { const m = Number($('gp-tempo').value); gpMudar((c) => { c.minutos = m; }); gpDesenhar(); if (gpCofre()) try { await gpPedir('POST', '/api/cofre/tempo', { k: gpCofre().k, minutos: m }); } catch (e) { falar('Guardei aqui. Vale no próximo Destravar.', true); return; } falar('Destravado passa a durar ' + FC_TEMPOS[m] + '.', true); };
/** Um envio: pergunta, liga e manda; se não der para mandar, diz. */
const gpEnvio = (id, texto, por, saiu) => { $(id).onchange = async () => {
  const quer = $(id).checked, volta = (t) => { $(id).checked = !quer; if (t) falar(t, true); else $(id).focus(); };
  if (fcOcupado) return volta('Ainda estou mandando ou buscando. Espere terminar.'); if (quer && !gpCofre()) return volta('Crie a senha do ChatGPT primeiro.');
  if (quer && texto && !(await perguntar(texto(), { sim: 'Mandar' }))) return volta('');
  fcOcupado = true;
  try { gpMudar((c) => por(c, quer)); gpDesenhar(); if (saiu && !quer) await saiu(); const r = await gpSincronizar(); falar(quer ? 'Ligado. Já foi para a caixa do ChatGPT' + (id === 'gp-mandar' && r ? ': ' + csPlural(r.total, 'ficha autorizada', 'fichas autorizadas') : '') + '.' : 'Desligado. Saiu da caixa do ChatGPT, e aqui continua.', true); } catch (e) { falar((quer ? 'Ligado, mas não consegui mandar agora: ' : 'Desligado, mas não consegui tirar agora: ') + fcErro(e) + '. Vou tentar de novo quando a tela inicial abrir.', true); } finally { fcOcupado = false; gpDesenhar(); }
}; };
const gpPorOpc = (k) => (c, v) => { c.opc[perfilId] = Object.assign({}, c.opc[perfilId], { [k]: v }); };
$('gp-todas').onchange = async () => {
  const quer = $('gp-todas').checked, volta = (t) => { $('gp-todas').checked = !quer; if (t) falar(t, true); else $('gp-todas').focus(); };
  if (fcOcupado) return volta('Ainda estou mandando ou buscando. Espere terminar.');
  if (!(await perguntar(quer ? 'Autorizar todas as fichas para o ChatGPT? Vale para as de agora e as que você criar depois, em todos os perfis deste aparelho, sem marcar uma a uma. Os nomes e os dados dos consulentes, com o que você ligar nesta tela, vão para a OpenAI, a empresa dona do ChatGPT. O que o ChatGPT ler fica também com a OpenAI, e desligar depois não apaga lá. Ligue só se as pessoas autorizaram. Ficam de fora as fichas que você desmarcar, as que estão em Nunca mandar esta ficha e ' + GP_LOJA_FORA + '.'
    : 'Desligar Todas as fichas autorizadas? Voltam a valer só as que você marcou uma a uma. As outras saem da caixa do ChatGPT, com o que o ChatGPT fez para elas e você ainda não buscou.', { sim: quer ? 'Autorizar todas' : 'Desligar' }))) return volta('');
  fcOcupado = true;
  try {
    gpMudar((c) => { c.todas = quer ? Date.now() : 0; if (quer) c.tirar = Object.fromEntries(Object.entries(c.tirar).filter(([id]) => c.fora[id])); }); gpDesenhar(); const r = await gpSincronizar(), n = consulentes.filter(gpAutorizada).length;
    falar(!quer ? 'Desligado. ' + csPlural(n, 'ficha continua autorizada', 'fichas continuam autorizadas') + ' neste perfil.' : 'Todas autorizadas: ' + csPlural(n, 'ficha', 'fichas') + ' neste perfil.' + (r && gpOpc().mandar ? ' Já foram para a caixa do ChatGPT.' : ' Nada foi ainda: falta ' + (gpCofre() ? '' : 'criar a senha do ChatGPT e ') + 'ligar Mandar as fichas autorizadas, logo abaixo.'), true);
  } catch (e) { falar((quer ? 'Autorizadas, mas não consegui mandar agora: ' : 'Desligado, mas não consegui tirar agora: ') + fcErro(e) + '. Vou tentar de novo quando a tela inicial abrir.', true); } finally { fcOcupado = false; gpDesenhar(); }
};
gpEnvio('gp-mandar', () => 'Mandar as fichas autorizadas deste perfil? Hoje ' + (consulentes.filter(gpAutorizada).length ? 'são ' + consulentes.filter(gpAutorizada).slice(0, 6).map((c) => c.nome).join(', ') + (consulentes.filter(gpAutorizada).length > 6 ? ' e mais ' + (consulentes.filter(gpAutorizada).length - 6) : '') : 'não há nenhuma autorizada') + '. São dados de outras pessoas, e o que o ChatGPT ler fica também com a OpenAI. Vai o nome; o resto você liga abaixo.', gpPorOpc('mandar'));
['nasc', 'notas', 'historico'].forEach((k) => gpEnvio('gp-' + k, null, gpPorOpc(k)));
gpEnvio('gp-memoria', () => 'Mandar a agenda, o diário pessoal, os significados e os modelos? O que cita quem não está em ficha autorizada fica de fora, mas eu só reconheço nomes que têm ficha. O que o ChatGPT ler fica também com a OpenAI.', (c, v) => { c.memoria = v; }, () => gpPedir('DELETE', '/api/memoria'));
gpEnvio('gp-retrato', () => 'Mandar os ajustes, os baralhos, as suas tiragens, os combos, os materiais, as tiragens guardadas e as cobranças deste perfil? Tiragem e cobrança, só as suas e as de ficha autorizada. O que o ChatGPT ler fica também com a OpenAI.', gpPorOpc('retrato'));
$('gp-buscar').onclick = () => gpBuscar();
gpBotao('gp-descartar', gpDescartar);
$('gp-atualizar').onclick = async () => { await gpMostrar(); falar(gpUltimo ? 'Atualizado.' : 'Não consegui falar com o servidor agora.', true); };
gpBotao('gp-zerar', async () => { if (!(await perguntar('Zerar a caixa do ChatGPT? Saem do servidor a senha dele, as fichas, as consultas, os baralhos e o que ele pediu e você não buscou. A chave continua valendo, sem nada para ler. Neste aparelho e na caixa do Claude, nada muda.', { sim: 'Zerar' }))) return ''; await gpRevogarNaLoja().catch(() => {}); const r = await gpPedir('DELETE', '/api/cofre'); gpEsquecerEnvios(r.zerado); return 'Caixa do ChatGPT zerada. A do Claude não mudou.'; });
gpBotao('gp-revogar', async () => {
  if (!(await perguntar('Revogar a chave da caixa? Ela perde o acesso na hora, e a caixa dele é apagada inteira, com o que você não buscou. Neste aparelho e na caixa do Claude, nada muda. As fichas continuam autorizadas como estão, para o caso de você criar outra chave.', { sim: 'Revogar' }))) return '';
  await gpRevogarNaLoja().catch((e) => { throw new Error('a loja não respondeu para revogar as permissões da caixa, ' + fcErro(e)); });
  await gpPedir('DELETE', '/api/revogar'); const { aut, todas, fora, semAceite } = gpCfg(); localStorage.removeItem(GP_CFG); gpMudar((c) => { Object.assign(c, { aut, todas, fora, semAceite }); }); gpEsquecer(); gpUltimo = null; return 'Chave da caixa revogada. A caixa do ChatGPT foi apagada.';
}, 'gp-criar');
// ---------------------------------------------------------------- o que o ChatGPT pode fazer
$('gp-funcoes').onclick = () => ir('gpt-funcoes');
function gpFnDesenhar() {
  const caixa = $('gf-lista'), l = CF_DO_GPT; caixa.innerHTML = ''; let grupo = '';
  l.forEach((f) => {
    if (f.grupo !== grupo) { grupo = f.grupo; caixa.appendChild(criarEl('h3', grupo)); }
    const d = cfDoGpt(f.id), r = criarEl('label', '', 'marca'), c = document.createElement('input'), p = criarEl('p', d.ajuda, 'ajuda');
    c.type = 'checkbox'; c.id = 'gf-' + f.id; c.checked = gpLigada(f.id); p.id = c.id + '-d'; c.setAttribute('aria-describedby', p.id);
    c.onchange = async () => {
      const sim = c.checked; if (sim && f.soAqui && !(await gpPermitir(f.id))) { c.checked = false; c.focus(); return; }
      const muda = { [f.id]: sim }; const cai = CF_CAI[f.id]; if (cai && !sim && gpLigada(cai)) { muda[cai] = false; if ($('gf-' + cai)) $('gf-' + cai).checked = false; }
      await gpFnMudar(muda, d.nome + (sim ? ', ligada.' : ', desligada.'));
    };
    r.append(c, ' ' + d.nome); caixa.append(r, p);
  });
  const { loja, outras } = gpFaltam(), n = l.length - loja.length - outras.length, MOSTRA = 8;
  $('gf-estado').textContent = (n ? csPlural(n, 'ligada', 'ligadas') + ' de ' + l.length : 'Nenhuma ligada, de ' + l.length) + '.' + (!loja.length && !outras.length ? ' Não falta nenhuma.' : '')
    + (loja.length ? (loja.length > 1 ? ' Da loja, faltam ' : ' Da loja, falta ') + loja.length + ': ' + gpLista(loja) + '.' : '') + (outras.length ? (outras.length > 1 ? ' Das outras, faltam ' : ' Das outras, falta ') + outras.length + ': ' + (outras.length > MOSTRA ? outras.slice(0, MOSTRA).join(', ') + ' e mais ' + (outras.length - MOSTRA) : gpLista(outras)) + '.' : '') + (gpCfg().fnSujo ? ' A última mudança ainda não chegou ao conector.' : '');
}
async function gpFnMudar(muda, fala) {
  gpMudar((c) => { Object.assign(c.ligadas, muda); Object.keys(muda).forEach((id) => { if (muda[id]) delete c.loja[id]; }); c.fnSujo = true; }); const foco = document.activeElement && document.activeElement.id;
  try { await gpSincronizar(); falar(fala, true); } catch (e) { falar(fala + ' Vale aqui, mas não consegui avisar o conector: ' + fcErro(e) + '. Vou tentar de novo quando a tela inicial abrir.', true); }
  if (telaAtual === 'gpt-funcoes') { gpFnDesenhar(); if (foco && $(foco)) $(foco).focus(); }
}
const gpPermitir = async (id) => id === 'importar' && impPermitir('gpt');
PREPARAR['gpt-funcoes'] = async () => { gpFnDesenhar(); try { if (await gpFuncoes() === 'veio' && telaAtual === 'gpt-funcoes') { gpFnDesenhar(); falar('O ChatGPT desligou funções na conversa. A lista já está certa.'); } } catch (e) { /* sem internet: fica o daqui */ } };
const gpFnTodas = async (sim) => { const m = {}; CF_DO_GPT.forEach((f) => { if (!sim || !f.soAqui) m[f.id] = sim; }); const falta = CF_DO_GPT.filter((f) => f.soAqui && !gpLigada(f.id)).map((f) => cfDoGpt(f.id).nome); await gpFnMudar(m, !sim ? 'Desliguei todas.' : falta.length ? 'Liguei todas, menos as que se marcam uma a uma: ' + gpLista(falta) + '.' : 'Liguei todas.'); };
$('gf-ligar').onclick = () => gpFnTodas(true);
$('gf-desligar').onclick = () => gpFnTodas(false);

const prepararInicioAntesGpt = PREPARAR.inicio;
PREPARAR.inicio = () => { prepararInicioAntesGpt(); gpQuieto(); };
gpQuieto();
