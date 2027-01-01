// Ânima: o registro das mudanças que chegam das assistentes. Carregado antes de app.js, para acertar o que ficou pela metade antes de alguém ler os dados.
// Cada mudança tem um arquivo no aparelho, fora da cópia de segurança do Android (Registro.java). Ele serve para três coisas:
//   1. o app foi fechado no meio: o que já tinha mudado volta, e a mudança entra de novo, inteira;
//   2. o app foi fechado logo depois, antes de a página gravar no disco: a mudança é refeita daqui, porque ela já saiu do conector;
//   3. Desfazer mudanças da conversa: volta só o que aquela mudança fez. O que você mudou depois fica.
// Sem o Registro (iPhone, computador, navegador), nada disto existe, e as perguntas continuam dizendo que não dá para desfazer.
'use strict';

const NH_FUNDO = /[?&]fundo=1(&|$)/.test(location.search); // a página sem tela do Ânima na hora (na-hora.js)
const RG = window.Android && window.Android.regGravar ? window.Android : window.__registroDeTeste || null;
const RG_FEITOS = 'anima.conectorRegistro'; // as mudanças que a página tem gravadas; fora da cópia, como tudo de anima.conector
const RG_DADOS = ['tarot.consulentes', 'tarot.consultas', 'tarot.historico', 'tarot.leitura', 'tarot.consultaAtiva', 'tarot.materiais', 'tarot.minhasTiragens', 'tarot.nomesEmbutidos', 'tarot.cfg', 'tarot.fichasJuntadas', 'tarot.memoria', 'tarot.padraoJogo']; // o que se desfaz
const RG_MAIS = ['tarot.conectorPedidos', 'tarot.conectorVindas', 'tarot.conectorEnviadas', 'anima.conectorMuse', 'anima.conectorGpt', 'anima.lojaClaudeRascunhos']; // entra só no acerto de queda
const RG_MAX = 40, RG_DIAS = 30, RG_PROVA = 30 * 60000;
const rgBase = (k) => k.split('@')[0];
const rgJson = (t) => { if (t === null || t === undefined) return undefined; try { return JSON.parse(t); } catch (e) { return undefined; } };
const rgLerFeitos = () => { const l = rgJson(localStorage.getItem(RG_FEITOS)); return Array.isArray(l) ? l : []; };
const rgMarcar = (id) => localStorage.setItem(RG_FEITOS, JSON.stringify([id].concat(rgLerFeitos().filter((x) => x !== id)).slice(0, 200)));

// ---------------------------------------------------------------- comparar e voltar
const rgIgual = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const rgObjeto = (v) => !!v && typeof v === 'object' && !Array.isArray(v);
const rgLista = (v) => Array.isArray(v) && v.every((x) => x && typeof x.id === 'string') && new Set(v.map((x) => x.id)).size === v.length;
/** O que mudou de a para b, só as partes que mudaram: objeto por campo, lista de coisas com id por id, e o resto inteiro. null: nada. */
function rgDif(a, b) {
  if (rgIgual(a, b)) return null;
  if (rgObjeto(a) && rgObjeto(b)) {
    const o = {};
    new Set(Object.keys(a).concat(Object.keys(b))).forEach((k) => { const d = rgDif(a[k], b[k]); if (d) o[k] = d; });
    return Object.keys(o).length ? { o } : null;
  }
  if (rgLista(a) && rgLista(b) && (a.length || b.length)) {
    const l = {}, pa = new Map(a.map((x, i) => [x.id, i])), pb = new Map(b.map((x, i) => [x.id, i]));
    new Set([...pa.keys(), ...pb.keys()]).forEach((id) => { const d = rgDif(a[pa.get(id)], b[pb.get(id)]); if (d) l[id] = Object.assign(d, { p: pa.has(id) ? pa.get(id) : pb.get(id) }); });
    return Object.keys(l).length ? { l } : null;
  }
  return Object.assign({ v: 1 }, a === undefined ? {} : { a }, b === undefined ? {} : { b });
}
/** Leva o valor de agora para um dos lados da mudança: 'a', como era, ou 'b', como ficou. O que não está como a mudança deixou fica, e conta em c.ficou. */
function rgLevar(agora, d, lado, c) {
  if (!d) return agora;
  if (d.v) {
    const de = lado === 'a' ? d.b : d.a, para = lado === 'a' ? d.a : d.b;
    if (rgIgual(agora, para)) return agora;
    if (!rgIgual(agora, de)) { c.ficou++; return agora; }
    return para === undefined ? undefined : structuredClone(para);
  }
  if (d.o) {
    if (!rgObjeto(agora)) { c.ficou++; return agora; }
    const r = Object.assign({}, agora);
    Object.entries(d.o).forEach(([k, x]) => { const v = rgLevar(r[k], x, lado, c); if (v === undefined) delete r[k]; else r[k] = v; });
    return r;
  }
  if (agora === undefined) agora = [];
  if (!Array.isArray(agora)) { c.ficou++; return agora; }
  const r = agora.slice();
  Object.entries(d.l).sort((x, y) => x[1].p - y[1].p).forEach(([id, x]) => {
    const i = r.findIndex((y) => y && y.id === id), v = rgLevar(i < 0 ? undefined : r[i], x, lado, c);
    if (i >= 0) { if (v === undefined) r.splice(i, 1); else r[i] = v; } else if (v !== undefined) r.splice(Math.min(x.p, r.length), 0, v);
  });
  return r;
}
/** Leva cada guardado para um dos lados. so: quais chaves. */
function rgLevarTudo(difs, lado, c, so) {
  Object.entries(difs || {}).forEach(([k, d]) => {
    if (so && !so.includes(rgBase(k))) return;
    const agora = rgJson(localStorage.getItem(k)), v = rgLevar(agora, d, lado, c);
    if (rgBase(k) === 'tarot.memoria' && d.o && lado === 'a' && v) Object.entries(d.o).forEach(([col, x]) => Object.keys(x.o || {}).forEach((id) => { // a agenda e o diário trocam pelo mais novo: a volta é a mais nova
      const era = ((agora || {})[col] || {})[id], volta = (v[col] || {})[id]; if (rgIgual(era, volta)) return;
      v[col] = v[col] || {}; v[col][id] = Object.assign({}, volta || { apagado: true }, { quando: Math.max(Date.now(), ((era && era.quando) || 0) + 1) });
    }));
    if (rgIgual(agora, v)) return;
    if (v === undefined) localStorage.removeItem(k); else localStorage.setItem(k, JSON.stringify(v));
  });
}

// ---------------------------------------------------------------- os arquivos
const rgIds = () => { const l = RG ? rgJson(RG.regListar()) : []; return Array.isArray(l) ? l : []; };
const rgLer = (id) => (RG ? rgJson(RG.regLer(id)) || null : null);
const rgGravar = (r) => !!RG && RG.regGravar(r.id, JSON.stringify(r)) === true; // grava num arquivo ao lado e troca: ou fica o novo inteiro, ou o antigo
/** As mudanças guardadas, a mais nova antes. */
const rgTodos = () => rgIds().map(rgLer).filter((r) => r && r.id).sort((a, b) => b.quando - a.quando);

// ---------------------------------------------------------------- uma mudança
let rgTx = null;
/** Começa uma mudança: daqui até rgFechar, o valor de antes de cada guardado vai para o arquivo antes de a página gravar o novo. */
function rgAbrir({ id, frase, de, op }) {
  if (!RG || rgTx) return false;
  id = String(id || 'm' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6)).replace(/[^A-Za-z0-9_-]/g, '').slice(0, 60);
  const r = { id, frase, de, op, quando: Date.now(), est: 'andamento', antes: {} };
  if (!rgGravar(r)) return false; // sem espaço para a cópia
  rgTx = r; return true;
}
function rgAntes(k) {
  if (!rgTx || k in rgTx.antes || !(RG_DADOS.includes(rgBase(k)) || RG_MAIS.includes(rgBase(k)))) return;
  rgTx.antes[k] = localStorage.getItem(k);
  rgGravar(rgTx);
}
if (RG) {
  const por = Storage.prototype.setItem, tirar = Storage.prototype.removeItem;
  Storage.prototype.setItem = function (k, v) { if (rgTx && this === localStorage) rgAntes(String(k)); return por.call(this, k, v); };
  Storage.prototype.removeItem = function (k) { if (rgTx && this === localStorage) rgAntes(String(k)); return tirar.call(this, k); };
}
/** O que mudou, comparando o arquivo com o que está guardado agora. */
function rgResumir(r) {
  const difs = {};
  Object.entries(r.antes || {}).forEach(([k, v]) => { const d = rgDif(rgJson(v), rgJson(localStorage.getItem(k))); if (d) difs[k] = d; });
  delete r.antes; r.difs = difs; r.est = 'feito'; r.provado = false; return r;
}
/** Só vale desfazer o que apagou, juntou ou trocou algo que já havia. O que só acrescentou se apaga no próprio app. */
function rgSobrescreveu(d) { return !d ? false : d.v ? 'a' in d && !(d.a === '' || d.a === null || (Array.isArray(d.a) && !d.a.length)) : Object.values(d.o || d.l).some(rgSobrescreveu); }
/** Termina a mudança. nada: não mudou nada, o arquivo sai. */
function rgFechar(nada) {
  const r = rgTx; if (!r) return;
  rgMarcar(r.id); rgTx = null; rgResumir(r);
  const dados = Object.entries(r.difs).filter(([k]) => RG_DADOS.includes(rgBase(k)));
  r.mostra = !nada && (dados.some(([, d]) => rgSobrescreveu(d)) || !!(r.baralho && rgSobrescreveu(r.baralho.dif)) || !!(r.loja && rgSobrescreveu(r.loja)));
  if (!r.mostra) { delete r.baralho; delete r.loja; }
  if (!r.mostra && !Object.keys(r.difs).length) RG.regApagar(r.id); else rgGravar(r);
}
/** O pedido não entrou e continua esperando: nada mudou, o arquivo sai. */
function rgDesistir() { const r = rgTx; rgTx = null; if (r) RG.regApagar(r.id); }
/** Uma mudança que não espera nada no meio. Dentro de outra, entra nela. */
function rgCom(o, f) {
  if (!rgAbrir(o)) return f();
  try { return f(); } finally { rgFechar(); }
}

// ---------------------------------------------------------------- ao abrir a página: acertar o que ficou pela metade
/** Devolve um baralho ao que era antes da mudança. */
function rgBaralhoVolta(r) {
  if (!r.baralho) return;
  if (r.baralho.pasta) RG.regBaralhoVolta(r.id, r.baralho.id);
  if (r.baralho.antes && window.Android) window.Android.salvarBaralho(r.baralho.id, JSON.stringify(r.baralho.antes));
}
function rgAcertar() {
  const feitos = new Set(rgLerFeitos());
  rgTodos().reverse().forEach((r) => {
    if (r.est === 'andamento') {
      if (feitos.has(r.id)) { rgTx = r; rgFechar(); return; } // só faltou fechar
      Object.entries(r.antes || {}).forEach(([k, v]) => { if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, v); });
      rgBaralhoVolta(r); RG.regApagar(r.id); return; // continua no conector e entra de novo
    }
    if (r.provado) return;
    if (!feitos.has(r.id)) { rgLevarTudo(r.difs, 'b', { ficou: 0 }); rgMarcar(r.id); return; } // já saiu do conector, mas a página não gravou a tempo
    if (Date.now() - r.quando > RG_PROVA) { r.provado = true; if (r.mostra) rgGravar(r); else RG.regApagar(r.id); }
  });
}
/** Antes de restaurar uma cópia de segurança: o que está aqui não se refaz por cima dela. */
function rgProvarTudo() { rgTodos().forEach((r) => { if (!r.mostra) RG.regApagar(r.id); else if (!r.provado) { r.provado = true; rgGravar(r); } }); }
if (RG) try { rgAcertar(); } catch (e) { console.error(e); }
