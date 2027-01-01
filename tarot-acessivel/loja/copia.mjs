// Ânima, loja: a cópia para o aparelho ou o computador, e a volta dela, no mesmo servidor ou em outro. Só quem atende chama (/api/dono/copia...).
//   GET  copia?de=<cursor>       os dados, em pedaços: { marca, itens: [[chave, valor]], proximo }. Se a marca mudar no meio, o app começa de novo
//   GET  copia/parte/<chave>     um pedaço de arquivo (f:...), fechado como está
//   POST copia/comecar           { pub, bot }: só em loja sem consulentes nem vendas. A loja fica fora do ar até terminar ou desistir
//   PUT  copia/itens             { itens: [[chave, valor]] }. Repetir não muda nada
//   PUT  copia/parte/<chave>     os bytes
//   POST copia/terminar          { total }: confere, conta os arquivos e abre a loja
//   POST copia/desistir          tira o que entrou
// Não vão: o token do bot, a chave do app, as permissões do Claude e da Muse, os rascunhos e os flyers sugeridos dela, códigos, freios e recados na fila.
// Quem fecha e abre o arquivo é o app (web/loja-copia.js).
import { cofreB64, cofreDeB64, seloSorte, seloPubServe } from './dados-gerados.mjs';
import { Problema } from './contas.mjs';

const ID = '[a-f0-9]{12}', TIPOS = {
  c: ID, a: '[a-f0-9]{64}', n: '[a-f0-9]{10}', l: ID + ':[a-z0-9-]{1,80}', o: ID + ':' + ID, p: ID + ':' + ID, x: ID, i: ID, u: '[A-Z0-9-]{1,40}:[a-z0-9]{1,40}',
  d: ID + ':' + ID, r: ID + ':' + ID, g: ID, v: ID, img: ID, imq: ID, imp: ID + ':\\d'
};
const PREFIXOS = Object.keys(TIPOS), SOLTAS = ['cfg', 'hoje', 'fechado', 'rn'], SERVE = new RegExp('^(?:' + SOLTAS.join('|') + '|' + PREFIXOS.map((k) => k + ':' + TIPOS[k]).join('|') + ')$');
const PARTE = new RegExp('^f:' + ID + ':' + ID + ':' + ID + ':\\d{1,3}$'), PAGINA = 2500000;
export const LIMITE_ITENS = 12000000, LIMITE_PARTE = 1000000;
export const EM_RESTAURO = 'A loja está no meio de uma restauração. Abra Loja, Cópia da loja, e escolha o arquivo de novo, ou desista.';
const daCopia = (k) => SERVE.test(k);
const bin = (v) => v instanceof ArrayBuffer || ArrayBuffer.isView(v);
const sair = (v) => (bin(v) ? { $b: cofreB64(v instanceof ArrayBuffer ? new Uint8Array(v) : v) } : v);
const entrar = (v) => (v && typeof v === 'object' && typeof v.$b === 'string' ? cofreDeB64(v.$b) : v);

/** O armazenamento, contando as mudanças do que vai na cópia: é assim que se sabe se algo mudou no meio dela. */
export function vigiar(st, loja) {
  loja.vida = seloSorte(6); loja.mexeu = 0;
  const muda = (k) => { const l = typeof k === 'string' ? [k] : Array.isArray(k) ? k : Object.keys(k || {}); if (l.some(daCopia)) loja.mexeu++; };
  return new Proxy(st, { get(o, n) {
    const f = o[n]; if (typeof f !== 'function') return f;
    if (n === 'deleteAll') return (...a) => { loja.mexeu++; return f.apply(o, a); };
    return n === 'put' || n === 'delete' ? (...a) => { muda(a[0]); return f.apply(o, a); } : f.bind(o);
  } });
}

async function pagina(loja, de) {
  const [, n, depois] = /^(\d{1,2})\|(.*)$/.exec(de || '0|') || [], itens = []; if (n === undefined) throw new Problema('Pedido mal escrito.');
  let i = Number(n), ult = depois, tam = 0;
  const por = (k, v) => { const s = sair(v); itens.push([k, s]); tam += JSON.stringify(s).length; };
  if (i === 0 && !ult) for (const k of SOLTAS) { const v = await loja.st.get(k); if (v !== undefined) por(k, v); }
  while (i < PREFIXOS.length && tam < PAGINA) {
    const l = [...await loja.st.list(Object.assign({ prefix: PREFIXOS[i] + ':', limit: 16 }, ult ? { startAfter: ult } : {}))]; let parou = false;
    for (const [k, v] of l) { if (tam >= PAGINA) { parou = true; break; } ult = k; if (daCopia(k)) por(k, v); }
    if (!parou && l.length < 16) { i++; ult = ''; }
  }
  return { marca: loja.vida + '-' + loja.mexeu, itens, proximo: i < PREFIXOS.length ? i + '|' + ult : '' };
}
async function tirarTudo(loja) {
  for (const pre of PREFIXOS.concat('f', 'fl', 'fb')) for (;;) { const l = [...(await loja.st.list({ prefix: pre + ':', limit: 16 })).keys()]; if (!l.length) break; await loja.st.delete(l); }
  await loja.st.delete(SOLTAS.concat('cota'));
}
async function comecar(loja, corpo) {
  const antes = await loja.st.get('restauro');
  if (!(await seloPubServe(corpo.pub))) throw new Problema('Esta cópia veio sem a chave da loja.');
  if (!antes) for (const pre of ['c:', 'o:', 'p:', 'l:', 'v:']) if ((await loja.st.list({ prefix: pre, limit: 1 })).size) throw new Problema('Este servidor já tem consulentes ou vendas. A cópia só entra numa loja vazia. Para trocar tudo, encerre esta loja antes, em Ajustes da loja.', 409);
  const cfg = antes ? antes.cfg : await loja.st.get('cfg');
  await loja.st.put('restauro', Object.assign({ quando: loja.agora(), pub: corpo.pub, bot: String(corpo.bot || '').slice(0, 64) }, cfg ? { cfg } : {}));
  await tirarTudo(loja); return { ok: true };
}
async function guardar(loja, itens) {
  if (!Array.isArray(itens) || itens.some((x) => !Array.isArray(x) || x.length !== 2 || typeof x[0] !== 'string' || !daCopia(x[0]) || x[1] === null || x[1] === undefined)) throw new Problema('A cópia tem algo que esta loja não conhece. Atualize o servidor da loja e tente de novo.');
  await loja.por(Object.fromEntries(itens.map(([k, v]) => [k, entrar(v)]))); return { ok: true };
}
async function contar(loja, pre) {
  let n = 0, ult = ''; for (;;) { const l = [...(await loja.st.list(Object.assign({ prefix: pre + ':', limit: 16 }, ult ? { startAfter: ult } : {}))).keys()]; n += l.length; if (l.length < 16) return n; ult = l[l.length - 1]; }
}
/** Todos os pedaços estão aqui e somam o tamanho certo? */
async function completo(loja, p, i) { let n = 0; for (let k = 0; k < i.partes; k++) { const v = await loja.st.get('f:' + p.cid + ':' + p.id + ':' + i.id + ':' + k); if (!v) return false; n += v.byteLength; } return n === i.tam; }
/** Só abre a loja se tudo o que saiu entrou. Arquivo que faltar fica marcado como vencido, e o pedido continua. */
async function terminar(loja, corpo, rest) {
  const total = corpo.total || {}, falta = [];
  for (const pre of PREFIXOS) { const n = await contar(loja, pre); if (n !== (total[pre] || 0)) falta.push(pre + ' ' + n + ' de ' + (total[pre] || 0)); }
  if (falta.length) throw new Problema('A cópia não entrou inteira (' + falta.join(', ') + '). Escolha o arquivo de novo.', 409);
  let cota = 0, semArquivo = 0;
  for (const p of await loja.lista('p:')) {
    let mudou = false;
    for (const i of p.itens.concat(p.audio || [])) {
      if (i.tipo !== 'arquivo' || i.foi) continue;
      if (await completo(loja, p, i)) cota += i.tam; else { i.foi = true; mudou = true; semArquivo++; }
    }
    if (mudou) await loja.st.put('p:' + p.cid + ':' + p.id, p);
  }
  const d = await loja.dono(), clientes = await loja.lista('c:'), outroBot = d.bot !== rest.bot;
  if (outroBot) for (const c of clientes) if (c.tg) { delete c.tg; await loja.st.put('c:' + c.id, c); } // outro bot não pode escrever para quem não o abriu
  await loja.por({ cota, dono: Object.assign(d, { pub: rest.pub }) }); await loja.st.delete('restauro');
  return { ok: true, clientes: clientes.length, semArquivo, outroBot };
}

/** Já dentro da fila. dados: o corpo lido (objeto ou bytes). Devolve um objeto, ou bytes. */
export async function atenderCopia(loja, { metodo: m, fazer, chave, de, dados }) {
  const rest = await loja.st.get('restauro');
  if (m === 'GET' && !fazer) { if (rest) throw new Problema(EM_RESTAURO, 409); return pagina(loja, de); }
  if (m === 'GET' && fazer === 'parte' && PARTE.test(chave)) { const v = await loja.st.get(chave); if (!v) throw new Problema('Este arquivo não está mais aqui.', 404); return new Uint8Array(v); }
  if (m === 'POST' && fazer === 'comecar') return comecar(loja, dados);
  if (!rest) throw new Problema('Nenhuma restauração começou aqui.', 409);
  if (m === 'PUT' && fazer === 'itens') return guardar(loja, dados.itens);
  if (m === 'PUT' && fazer === 'parte' && PARTE.test(chave)) { if (!dados.length) throw new Problema('Um pedaço veio vazio.'); await loja.st.put(chave, dados); return { ok: true }; }
  if (m === 'POST' && fazer === 'terminar') return terminar(loja, dados, rest);
  if (m === 'POST' && fazer === 'desistir') { await tirarTudo(loja); if (rest.cfg) await loja.st.put('cfg', rest.cfg); await loja.st.delete('restauro'); return { ok: true }; }
  throw new Problema('Não há nada aqui.', 404);
}
