// A loja inteira no Node, para os testes: o servidor (loja/loja.js) com armazenamento de mentira e um Telegram de mentira. Só dados inventados.
const fs = require('fs'), os = require('os'), path = require('path'), http = require('http'), assert = require('assert'), crypto = require('crypto');
const { execFileSync } = require('child_process');
const LOJA = path.join(__dirname, '..', 'loja'), CON = path.join(__dirname, '..', 'conector'), WEB = path.join(__dirname, '..', 'web');
const TOKEN = 'token-de-mentira';

class Guarda {
  constructor() { this.m = new Map(); this.alarme = null; }
  confere(v) { assert(v !== undefined, 'gravou undefined'); const n = v && v.byteLength !== undefined ? v.byteLength : JSON.stringify(v).length; assert(n < 2000000, 'valor grande demais para a Cloudflare: ' + n); }
  async get(k) { return structuredClone(this.m.get(k)); }
  async put(k, v) { const l = typeof k === 'string' ? [[k, v]] : Object.entries(k); assert(l.length <= 128, 'a Cloudflare só grava 128 por vez'); for (const [a, b] of l) { this.confere(b); this.m.set(a, structuredClone(b)); } }
  async delete(k) { const l = [].concat(k); assert(l.length <= 128, 'a Cloudflare só apaga 128 por vez'); for (const a of l) this.m.delete(a); }
  async deleteAll() { this.m.clear(); }
  async list({ prefix, startAfter, limit }) { return new Map([...this.m].filter(([k]) => k.startsWith(prefix) && (!startAfter || k > startAfter)).sort((a, b) => (a[0] < b[0] ? -1 : 1)).slice(0, limit || Infinity).map(([k, v]) => [k, structuredClone(v)])); }
  async getAlarm() { return this.alarme; }
  async setAlarm(t) { this.alarme = t; }
  async deleteAlarm() { this.alarme = null; }
}

async function montar() {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'loja-'));
  execFileSync('node', [path.join(LOJA, 'preparar.js')]);
  fs.readdirSync(LOJA).filter((f) => f.endsWith('.mjs')).forEach((f) => fs.copyFileSync(path.join(LOJA, f), path.join(tmp, f)));
  fs.copyFileSync(path.join(LOJA, 'loja.js'), path.join(tmp, 'loja.mjs'));
  const { default: worker, Loja } = await import(path.join(tmp, 'loja.mjs'));
  const corpoDe = async (q) => { const p = []; for await (const x of q) p.push(x); return Buffer.concat(p); };

  // ---- Telegram de mentira
  const tg = { chamadas: [], fora: false, arquivos: {}, bloqueou: new Set(), n: 100 };
  const srvT = http.createServer(async (q, r) => {
    const corpo = await corpoDe(q), manda = (s, o) => { r.writeHead(s, { 'Content-Type': 'application/json' }); r.end(JSON.stringify(o)); };
    if (tg.fora) return manda(502, { ok: false });
    const f = q.url.match(/^\/file\/bot([^/]+)\/(.+)$/);
    if (f) { if (f[1] !== TOKEN || !tg.arquivos[f[2]]) return manda(404, { ok: false }); r.writeHead(200); return r.end(tg.arquivos[f[2]]); }
    const m = q.url.match(/^\/bot([^/]+)\/(\w+)$/);
    if (!m || m[1] !== TOKEN) return manda(401, { ok: false });
    const c = JSON.parse(corpo.toString() || '{}');
    if (m[2] === 'getFile') return tg.arquivos[c.file_id] ? manda(200, { ok: true, result: { file_path: c.file_id } }) : manda(400, { ok: false });
    if (c.chat_id && tg.bloqueou.has(c.chat_id)) return manda(403, { ok: false });
    tg.chamadas.push(Object.assign({ metodo: m[2] }, c));
    return manda(200, { ok: true, result: m[2] === 'getMe' ? { username: 'bot_inventado' } : { message_id: ++tg.n } });
  });
  await new Promise((ok) => srvT.listen(0, '127.0.0.1', ok));

  // ---- a loja
  const guarda = new Guarda(), pend = new Set(), env = { TELEGRAM_BOT_TOKEN: TOKEN, TELEGRAM_API: 'http://127.0.0.1:' + srvT.address().port };
  const ctx = { storage: guarda, waitUntil: (p) => { pend.add(p); p.finally(() => pend.delete(p)); } };
  const loja = new Loja(ctx, env);
  let passou = 0; loja.agora = () => Date.now() + passou; // o relógio anda quando o teste manda
  env.LOJA = { idFromName: (n) => n, get: () => loja };
  const falhas = [];
  const srv = http.createServer(async (q, r) => {
    const corpo = await corpoDe(q), host = 'http://' + q.headers.host;
    const res = await worker.fetch(new Request(host + q.url, { method: q.method, headers: Object.assign({}, q.headers), body: ['GET', 'HEAD', 'OPTIONS'].includes(q.method) ? undefined : corpo }), env);
    if (res.status >= 500) falhas.push(q.method + ' ' + q.url + ' ' + res.status);
    r.writeHead(res.status, Object.fromEntries(res.headers)); r.end(Buffer.from(await res.arrayBuffer()));
  });
  await new Promise((ok) => srv.listen(0, '127.0.0.1', ok));
  const base = 'http://127.0.0.1:' + srv.address().port;
  const quieto = async () => { while (pend.size) await Promise.all([...pend]); };

  // a cifra do app, igual à do navegador
  const semModo = (n) => fs.readFileSync(path.join(WEB, n), 'utf8').replace("'use strict';", '');
  const selo = new Function(semModo('cofre-cripto.js') + semModo('selo.js') + 'return { seloPar, seloFechar, seloAbrir, seloFecharBytes, seloAbrirBytes, seloLink, seloCliente, seloTrocar, seloSorte, cofreDecifrar };')();
  const sha = (t) => crypto.createHash('sha256').update(t).digest('hex');
  const chamar = async (metodo, caminho, corpo, chave, cab) => {
    const bin = corpo instanceof Uint8Array;
    const r = await fetch(base + caminho, { method: metodo, headers: Object.assign({}, corpo ? { 'Content-Type': bin ? 'application/octet-stream' : 'application/json' } : {}, chave ? { Authorization: 'Bearer ' + chave } : {}, cab), body: corpo ? (bin ? corpo : JSON.stringify(corpo)) : undefined });
    const t = await r.text(); await quieto();
    let j; try { j = JSON.parse(t); } catch (e) { j = { texto: t }; }
    return Object.assign(j, { status: r.status });
  };

  // ---- quem fala com o bot
  let nUpd = 1000;
  const mandar = async (corpo, cab, id) => { const r = await fetch(base + '/telegram', { method: 'POST', headers: Object.assign({ 'Content-Type': 'application/json', 'X-Telegram-Bot-Api-Secret-Token': sha('anima-webhook:' + TOKEN) }, cab), body: JSON.stringify(Object.assign({ update_id: id || ++nUpd }, corpo)) }); await r.text(); await quieto(); return r.status; };
  const pessoa = (id) => ({ chat: { id, type: 'private' }, from: { id, is_bot: false } });
  const novas = async (f) => { const n = tg.chamadas.length; await f(); return tg.chamadas.slice(n); };
  const falas = (l, chat) => l.filter((c) => c.metodo === 'sendMessage' && (!chat || c.chat_id === chat)).map((c) => c.text).join('\n---\n');
  const escrever = async (id, t, mais) => novas(() => mandar({ message: Object.assign({ message_id: 1, text: t }, pessoa(id), mais) }));
  const tocar = async (id, data, texto, upd) => novas(() => mandar({ callback_query: { id: 'cb' + (++nUpd), from: { id }, data, message: Object.assign({ message_id: 7, text: texto || 'aviso' }, pessoa(id), { from: { id: 1, is_bot: true } }) } }, null, upd));
  const botoes = (l) => l.filter((c) => c.reply_markup).flatMap((c) => c.reply_markup.inline_keyboard.flat());
  return { base, atender: (r) => worker.fetch(r, env), loja, guarda, tg, env, selo, sha, chamar, mandar, escrever, tocar, novas, falas, botoes, quieto, falhas, TOKEN, passar: (ms) => { passou += ms; }, alarme: async () => { guarda.alarme = null; await loja.alarm(); await quieto(); }, fechar: () => { srv.close(); srvT.close(); srv.closeAllConnections(); srvT.closeAllConnections(); fs.rmSync(tmp, { recursive: true, force: true }); } };
}
/** O conector no Node. Guarda: a classe do armazenamento de mentira (guarda.constructor, de montar). */
async function montarConector(Guarda, atenderLoja) {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'conector-')), gerado = path.join(CON, 'dados-gerados.mjs'), havia = fs.existsSync(gerado);
  execFileSync('node', [path.join(CON, 'preparar.js')]);
  ['dados-gerados.mjs', 'gerir.mjs', 'importar.mjs', 'pix.mjs', 'muse.mjs'].forEach((f) => fs.copyFileSync(path.join(CON, f), path.join(tmp, f)));
  if (!havia) fs.unlinkSync(gerado);
  fs.copyFileSync(path.join(CON, 'conector.js'), path.join(tmp, 'conector.mjs'));
  const { default: worker, Caixa } = await import(path.join(tmp, 'conector.mjs')), caixas = {}, env = {}, estado = { fora: false };
  if (atenderLoja) env.LOJA_SVC = { fetch: atenderLoja };
  env.MESA_SVC = { fetch: async (r) => { const m = new URL(r.url).pathname.match(/^\/carta\/([\w-]+)\/([\w-]+\.jpg)$/), f = m && path.join(WEB, m[1], m[2]); return f && fs.existsSync(f) ? new Response(fs.readFileSync(f)) : new Response('', { status: 404 }); } };
  env.CAIXA = { idFromName: (n) => n, get: (n) => (caixas[n] = caixas[n] || new Caixa({ storage: new Guarda() }, env)) };
  const srv = http.createServer(async (q, r) => {
    const partes = []; for await (const x of q) partes.push(x);
    if (estado.fora) { r.writeHead(503, { 'Access-Control-Allow-Origin': '*' }); return r.end(); }
    const res = await worker.fetch(new Request('http://x' + q.url, { method: q.method, headers: q.headers, body: ['GET', 'HEAD', 'OPTIONS'].includes(q.method) ? undefined : Buffer.concat(partes) }), env);
    r.writeHead(res.status, Object.fromEntries(res.headers)); r.end(Buffer.from(await res.arrayBuffer()));
  });
  await new Promise((f) => srv.listen(0, '127.0.0.1', f));
  return { base: 'http://127.0.0.1:' + srv.address().port, caixas, estado, fechar: () => { srv.close(); srv.closeAllConnections(); fs.rmSync(tmp, { recursive: true, force: true }); } };
}
/** A chave antiga da ponte, como o app a criava antes de a tela sair: p é a página do app, já com a loja ligada. */
const chaveDaPonte = (p) => p.evaluate(async () => {
  const chave = 'ponte_' + seloSorte(32), par = guardado(PN_PAR, null) || await seloPar(); guardar(PN_PAR, par); guardar(PN_HA, true);
  await pnPedir('POST', { fazer: 'chave', resumo: seloHex(await seloResumo('loja-ponte:' + chave)), pub: par.pub, priv: await cofreCifrar(cofreB64(await seloResumo('loja-ponte-selo:' + chave)), par.priv) }); await ljAtualizar(); return chave;
});
/** As permissões que a chave antiga tinha. */
const areasDaPonte = (p, areas) => p.evaluate(async (a) => { const d = await pnPedir('POST', { fazer: 'areas', areas: a }); await ljAtualizar(); await pmSincronizar(); return d.areas; }, areas);
module.exports = { montar, montarConector, WEB, chaveDaPonte, areasDaPonte };
