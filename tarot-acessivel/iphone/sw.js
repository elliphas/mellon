// O Ânima sem internet: guarda os arquivos do aplicativo neste aparelho e serve as fotos e os sons de quem usa (guarda.js, no IndexedDB).
// montar.mjs troca LISTA por { caminho: [resumo sha256, essencial] }. O que não mudou de uma versão para outra não baixa de novo.
'use strict';
const LISTA = /*LISTA*/{};
const CAIXA = 'anima-app', RAIZ = new URL(self.registration.scope), chave = (h) => new URL('__h/' + h, RAIZ).href;
const TIPOS = { html: 'text/html; charset=utf-8', js: 'text/javascript; charset=utf-8', mjs: 'text/javascript; charset=utf-8', css: 'text/css; charset=utf-8', json: 'application/json', webmanifest: 'application/manifest+json', png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', webp: 'image/webp', gif: 'image/gif', svg: 'image/svg+xml', mp3: 'audio/mpeg', m4a: 'audio/mp4', aac: 'audio/aac', wav: 'audio/wav', ogg: 'audio/ogg', opus: 'audio/ogg', flac: 'audio/flac', webm: 'audio/webm', '3gp': 'audio/3gpp', amr: 'audio/amr', woff2: 'font/woff2', ttf: 'font/ttf' };
const tipo = (p) => TIPOS[p.split('.').pop().toLowerCase()] || 'application/octet-stream';
const resumo = async (b) => Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', b)), (x) => x.toString(16).padStart(2, '0')).join('').slice(0, 20);
const avisar = async (m) => { (await self.clients.matchAll({ includeUncontrolled: true })).forEach((c) => c.postMessage(m)); };

async function baixar(cx, p) {
  const h = LISTA[p][0]; if (await cx.match(chave(h))) return;
  const r = await fetch(new URL(p, RAIZ), { cache: 'no-store' }); if (!r.ok) throw new Error(p + ': ' + r.status);
  const b = await r.arrayBuffer(); if ((await resumo(b)) !== h) throw new Error(p + ': não confere'); // publicação pela metade: tenta outra hora
  await cx.put(chave(h), new Response(b, { headers: { 'Content-Type': tipo(p), 'Content-Length': b.byteLength } }));
}
/** Vários de uma vez. → quantos falharam */
async function baixarLista(ps, passo) { const cx = await caches.open(CAIXA), fila = ps.slice(); let feitos = 0, falhas = 0; await Promise.all([0, 1, 2, 3, 4, 5].map(async () => { while (fila.length) { const p = fila.shift(); try { await baixar(cx, p); } catch (e) { falhas++; } if (passo) passo(++feitos, ps.length); } })); return falhas; }

self.addEventListener('install', (e) => e.waitUntil((async () => {
  let ult = 0; const f = await baixarLista(Object.keys(LISTA).filter((p) => LISTA[p][1]), (a, t) => { const p = Math.floor(100 * a / t); if (p - ult >= 5) { ult = p; avisar({ progresso: p }); } });
  if (f) throw new Error(f + ' arquivos não vieram');
})()));
self.addEventListener('activate', (e) => e.waitUntil((async () => {
  const cx = await caches.open(CAIXA), valem = new Set(Object.values(LISTA).map((v) => chave(v[0]))); for (const r of await cx.keys()) if (!valem.has(r.url)) await cx.delete(r);
  await self.clients.claim();
})()));
let baixando = null;
self.addEventListener('message', (e) => {
  if (e.data === 'assumir') self.skipWaiting();
  // o resto (as cartas dos baralhos) vem com calma, depois de abrir
  if (e.data === 'tudo') { if (!baixando) baixando = baixarLista(Object.keys(LISTA), (a, t) => { if (a % 20 === 0) avisar({ cartas: Math.floor(100 * a / t) }); }).then((falhas) => { baixando = null; return avisar({ cartas: 100, falhas }); }); e.waitUntil(baixando); }
});

/** O iPhone só toca som se o pedaço pedido vier como pedaço (206). */
function responder(req, b, t, guardar) {
  const cab = { 'Content-Type': t, 'Accept-Ranges': 'bytes', 'Cache-Control': guardar || 'no-cache', 'X-Content-Type-Options': 'nosniff' }, n = b.byteLength, m = /^bytes=(\d*)-(\d*)$/.exec(req.headers.get('range') || '');
  if (!m || (!m[1] && !m[2])) return new Response(b, { headers: Object.assign(cab, { 'Content-Length': n }) });
  const de = m[1] ? +m[1] : Math.max(0, n - +m[2]), ate = m[1] && m[2] ? Math.min(+m[2], n - 1) : n - 1;
  if (de > ate) return new Response(null, { status: 416, headers: { 'Content-Range': 'bytes */' + n } });
  return new Response(b.slice(de, ate + 1), { status: 206, headers: Object.assign(cab, { 'Content-Range': 'bytes ' + de + '-' + ate + '/' + n, 'Content-Length': ate - de + 1 }) });
}
let banco = null;
const espera = (r) => new Promise((ok, nao) => { r.onsuccess = () => ok(r.result); r.onerror = () => nao(r.error); });
async function abrirBanco() {
  if (banco) return banco; const p = indexedDB.open('anima-arquivos', 1); p.onupgradeneeded = () => { p.result.createObjectStore('indice'); p.result.createObjectStore('dados'); };
  const d = await espera(p); d.onclose = () => { banco = null; }; d.onversionchange = () => { d.close(); banco = null; }; banco = d; return d;
}
async function meu(req, caminho, vez) {
  try {
    const t = (await abrirBanco()).transaction(['indice', 'dados']), v = await espera(t.objectStore('indice').get(caminho)); if (!v || !v.k) return new Response(null, { status: 404 });
    return responder(req, await espera(t.objectStore('dados').get(v.k)), tipo(caminho), 'private, max-age=31536000');
  } catch (e) { banco = null; return vez ? new Response(null, { status: 500 }) : meu(req, caminho, 1); }
}
async function doApp(req, p) {
  const [h] = LISTA[p], cx = await caches.open(CAIXA); let r = await cx.match(chave(h));
  if (!r) { try { await baixar(cx, p); r = await cx.match(chave(h)); } catch (e) { return fetch(req); } }
  const n = new Response(r.body, r); if (!req.headers.has('range') && p !== 'index.html') return n;
  return p === 'index.html' ? new Response(await n.arrayBuffer(), { headers: { 'Content-Type': TIPOS.html, 'Cache-Control': 'no-cache', 'Content-Security-Policy': CSP } }) : responder(req, await n.arrayBuffer(), tipo(p));
}
const CSP = /*CSP*/'';
self.addEventListener('fetch', (e) => {
  const u = new URL(e.request.url); if (e.request.method !== 'GET' || u.origin !== RAIZ.origin || !u.pathname.startsWith(RAIZ.pathname)) return;
  const p = decodeURIComponent(u.pathname.slice(RAIZ.pathname.length)) || 'index.html', m = /^(meus|perfil)\/(.+)$/.exec(p);
  if (m) e.respondWith(meu(e.request, (m[1] === 'meus' ? 'baralhos/' : 'perfis/') + m[2])); else if (Object.prototype.hasOwnProperty.call(LISTA, p)) e.respondWith(doApp(e.request, p));
});
