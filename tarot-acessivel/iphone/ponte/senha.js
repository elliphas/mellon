// PBKDF2-SHA256 sem esperar (a página confere a senha do diário numa chamada direta, e o crypto.subtle só responde depois).
(() => {
  'use strict';
  const K = [], H0 = []; // raízes dos primeiros primos, como na norma
  for (let p = 2; K.length < 64; p++) { let primo = true; for (let i = 2; i * i <= p; i++) if (p % i === 0) primo = false; if (!primo) continue; const f = (x) => ((x - Math.floor(x)) * 4294967296) | 0; if (H0.length < 8) H0.push(f(Math.sqrt(p))); K.push(f(Math.cbrt(p))); }
  const KI = Int32Array.from(K), W = new Int32Array(64);
  /** Um bloco de 16 palavras em W, sobre o estado h. */
  function bloco(h) {
    for (let i = 16; i < 64; i++) { const a = W[i - 15], b = W[i - 2]; W[i] = (W[i - 16] + ((a >>> 7 | a << 25) ^ (a >>> 18 | a << 14) ^ a >>> 3) + W[i - 7] + ((b >>> 17 | b << 15) ^ (b >>> 19 | b << 13) ^ b >>> 10)) | 0; }
    let a = h[0], b = h[1], c = h[2], d = h[3], e = h[4], f = h[5], g = h[6], q = h[7];
    for (let i = 0; i < 64; i++) {
      const t = (q + ((e >>> 6 | e << 26) ^ (e >>> 11 | e << 21) ^ (e >>> 25 | e << 7)) + (e & f ^ ~e & g) + KI[i] + W[i]) | 0, u = (((a >>> 2 | a << 30) ^ (a >>> 13 | a << 19) ^ (a >>> 22 | a << 10)) + (a & b ^ a & c ^ b & c)) | 0;
      q = g; g = f; f = e; e = (d + t) | 0; d = c; c = b; b = a; a = (t + u) | 0;
    }
    h[0] = h[0] + a | 0; h[1] = h[1] + b | 0; h[2] = h[2] + c | 0; h[3] = h[3] + d | 0; h[4] = h[4] + e | 0; h[5] = h[5] + f | 0; h[6] = h[6] + g | 0; h[7] = h[7] + q | 0;
  }
  const palavras = (u, tam) => { const r = new Int32Array(tam); u.forEach((v, i) => { r[i >> 2] |= v << (24 - 8 * (i & 3)); }); return r; };
  /** senha: texto de até 64 bytes; sal: 16 bytes. → 32 bytes */
  function derivar(senha, sal, voltas) {
    const s = palavras(new TextEncoder().encode(senha), 16), ini = (x) => { const h = Int32Array.from(H0); for (let i = 0; i < 16; i++) W[i] = s[i] ^ x; bloco(h); return h; }, dentro = ini(0x36363636), fora = ini(0x5c5c5c5c), h = new Int32Array(8), r = new Int32Array(8);
    const hmac = () => { bloco(h); for (let i = 0; i < 8; i++) W[i] = h[i]; W.fill(0, 8, 16); W[8] = 0x80000000 | 0; W[15] = 768; h.set(fora); bloco(h); };
    W.fill(0, 0, 16); W.set(palavras(sal, 4)); W[4] = 1; W[5] = 0x80000000 | 0; W[15] = (64 + 20) * 8; h.set(dentro); hmac(); r.set(h);
    for (let v = 1; v < voltas; v++) { for (let i = 0; i < 8; i++) W[i] = h[i]; W.fill(0, 8, 16); W[8] = 0x80000000 | 0; W[15] = 768; h.set(dentro); hmac(); for (let i = 0; i < 8; i++) r[i] ^= h[i]; }
    const o = new Uint8Array(32); for (let i = 0; i < 32; i++) o[i] = r[i >> 2] >>> (24 - 8 * (i & 3)); return o;
  }

  // ------------------------------------------------------------ o cofre do diário (Cofre.java): só o resultado da conta fica guardado, nunca a senha
  const ARQ = 'aparelho/cofre.json', VOLTAS = 120000, BASE = 30000, MAXIMA = 3600000;
  const perfilOk = (p) => /^[a-z0-9-]{1,40}$/.test(p || ''), ler = () => { try { return JSON.parse(GUARDA.texto(ARQ) || '{}'); } catch (e) { return {}; } }, por = (o) => { GUARDA.gravarTexto(ARQ, JSON.stringify(o)).catch(() => {}); };
  const espera = (c) => { const r = (c.ate || 0) - Date.now(); return r <= 0 ? 0 : Math.ceil(Math.min(r, MAXIMA) / 1000); };
  window.COFRE = {
    derivar,
    cofreEstado: (p) => { const c = perfilOk(p) && ler()[p]; return JSON.stringify({ tem: !!c, modo: 'senha', erros: c ? c.erros : 0, espera: c ? espera(c) : 0, biometria: false }); },
    cofreDefinir: (p, senha) => { if (!perfilOk(p) || !/^[0-9]{4,8}$/.test(senha || '')) return false; const o = ler(), sal = crypto.getRandomValues(new Uint8Array(16)); o[p] = { hash: GUARDA.b64(derivar(senha, sal, VOLTAS)), sal: GUARDA.b64(sal), erros: 0, ate: 0 }; por(o); return true; },
    cofreModo: (p) => perfilOk(p) && !!ler()[p],
    cofreVerificar: (p, senha) => {
      const o = ler(), c = perfilOk(p) && o[p]; if (!c) return JSON.stringify({ ok: true, erros: 0, restam: 5, espera: 0 });
      const e = espera(c); if (e) return JSON.stringify({ ok: false, erros: c.erros, restam: 0, espera: e });
      if (/^.{1,16}$/.test(senha || '') && GUARDA.b64(derivar(senha, GUARDA.deB64(c.sal), VOLTAS)) === c.hash) { c.erros = 0; c.ate = 0; por(o); return JSON.stringify({ ok: true, erros: 0, restam: 5, espera: 0 }); }
      c.erros++; let nova = 0; if (c.erros % 5 === 0) { nova = Math.min(BASE * 2 ** Math.min(c.erros / 5 - 1, 7), MAXIMA); c.ate = Date.now() + nova; } por(o);
      return JSON.stringify({ ok: false, erros: c.erros, restam: nova ? 0 : 5 - (c.erros % 5), espera: nova / 1000 });
    },
    cofreLimpar: (p) => { const o = ler(); if (perfilOk(p) && o[p]) { delete o[p]; por(o); } }
  };
})();
