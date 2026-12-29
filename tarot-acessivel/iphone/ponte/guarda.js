// Os arquivos do Ânima no navegador: baralhos, perfis e mesas ficam no IndexedDB deste aparelho, com os mesmos caminhos do celular
// (baralhos/ID/CARTA.jpg, perfis/ID/som.m4a, mesas-rad/ID/mesa.json). Nada daqui sai para a internet.
//
// Duas tabelas: "indice" (caminho → {k, m, s, w, h, t}) e "dados" (k → bytes). Os textos ficam no próprio índice (t).
// Cada gravação usa um k novo e troca o índice na mesma transação: ou entra tudo, ou fica como estava.
// O índice inteiro vive na memória, porque a página pergunta sem esperar (listarBaralhos). O sw.js lê as duas tabelas para servir as fotos.
(() => {
  'use strict';
  const NOME = 'anima-arquivos', idx = new Map(), quente = new Map(); // quente: imagens das mesas em base64, que a página lê sem esperar
  let db = null, n = 0;
  const espera = (r) => new Promise((ok, nao) => { r.onsuccess = () => ok(r.result); r.onerror = () => nao(r.error); });
  const fim = (t) => new Promise((ok, nao) => { t.oncomplete = () => ok(); t.onabort = t.onerror = () => nao(t.error || new Error('não consegui guardar')); });
  const novaChave = () => Date.now().toString(36) + '-' + (n++).toString(36) + '-' + Math.random().toString(36).slice(2, 7);
  const semEspaco = (e) => (e && /Quota/i.test(e.name + e.message) ? new Error('falta espaço neste aparelho') : e || new Error('não consegui guardar'));
  const ehQuente = (p) => /^(mesas-rad|mesa-rad-pessoas)\/.*\.(jpg|jpeg|png|webp)$/.test(p);
  function b64(dados) { const u = new Uint8Array(dados), l = []; for (let i = 0; i < u.length; i += 32768) l.push(String.fromCharCode.apply(null, u.subarray(i, i + 32768))); return btoa(l.join('')); }
  function deB64(t) { const s = atob(String(t).slice(String(t).startsWith('data:') ? String(t).indexOf(',') + 1 : 0)), u = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i); return u; }

  /** O iPhone às vezes fecha o banco com o aplicativo no fundo: abre de novo sozinho. */
  async function conectar() {
    const p = indexedDB.open(NOME, 1);
    p.onupgradeneeded = () => { p.result.createObjectStore('indice'); p.result.createObjectStore('dados'); };
    db = await espera(p);
    db.onversionchange = () => db.close();
    db.onclose = () => { conectar().catch(() => {}); };
  }
  async function abrir() {
    await conectar();
    const t = db.transaction('indice'), loja = t.objectStore('indice'), [ks, vs] = await Promise.all([espera(loja.getAllKeys()), espera(loja.getAll())]);
    ks.forEach((k, i) => idx.set(k, vs[i]));
    for (const p of idx.keys()) if (ehQuente(p)) { const d = await ler(p); if (d) quente.set(p, b64(d)); }
    setTimeout(() => limpar().catch(() => {}), 20000);
  }
  /** Sobras de uma gravação cortada no meio, com mais de um dia. */
  async function limpar() {
    const usadas = new Set(Array.from(idx.values(), (v) => v.k)), t = db.transaction('dados', 'readwrite'), loja = t.objectStore('dados');
    (await espera(loja.getAllKeys())).forEach((k) => { if (!usadas.has(k) && Date.now() - parseInt(k, 36) > 864e5) loja.delete(k); });
  }
  const texto = (p) => { const v = idx.get(p); return v && typeof v.t === 'string' ? v.t : null; };
  /** Texto: vale na hora, na memória; o disco vem logo depois. Se o disco recusar, a página avisa. */
  function gravarTexto(p, s) {
    const v = { m: Date.now(), s: s.length, t: s }, antes = idx.get(p); idx.set(p, v);
    const t = db.transaction(['indice', 'dados'], 'readwrite'); t.objectStore('indice').put(v, p);
    if (antes && antes.k) t.objectStore('dados').delete(antes.k);
    return fim(t).catch((e) => { if (window.falar) window.falar('Não consegui guardar: ' + semEspaco(e).message + '.', true); throw e; });
  }
  async function gravar(p, dados, extra) {
    const u = dados instanceof Uint8Array ? dados : new Uint8Array(dados), puro = u.byteLength === u.buffer.byteLength ? u.buffer : u.slice().buffer;
    const v = Object.assign({ k: novaChave(), m: Date.now(), s: u.length }, extra), antes = idx.get(p);
    if (ehQuente(p)) quente.set(p, b64(u));
    idx.set(p, v); // a página já conta com ele; se o disco recusar, volta como estava
    const t = db.transaction(['indice', 'dados'], 'readwrite');
    t.objectStore('dados').put(puro, v.k); t.objectStore('indice').put(v, p); if (antes && antes.k) t.objectStore('dados').delete(antes.k);
    try { await fim(t); } catch (e) { if (idx.get(p) === v) { if (antes) idx.set(p, antes); else idx.delete(p); quente.delete(p); } throw semEspaco(e); }
    return v;
  }
  async function ler(p) {
    const v = idx.get(p); if (!v) return null;
    if (typeof v.t === 'string') return new TextEncoder().encode(v.t).buffer;
    return (await espera(db.transaction('dados').objectStore('dados').get(v.k))) || null;
  }
  function apagarLista(ps) {
    if (!ps.length) return Promise.resolve(false);
    const t = db.transaction(['indice', 'dados'], 'readwrite');
    ps.forEach((p) => { const v = idx.get(p); idx.delete(p); quente.delete(p); t.objectStore('indice').delete(p); if (v && v.k) t.objectStore('dados').delete(v.k); });
    return fim(t).then(() => true);
  }
  const listar = (pre) => Array.from(idx.keys()).filter((p) => p.startsWith(pre)).sort();
  /** Os nomes das pastas dentro de pre ("baralhos/"). */
  const pastas = (pre) => Array.from(new Set(listar(pre).map((p) => p.slice(pre.length).split('/')[0])));

  /** Entrada em duas etapas, para importar e restaurar: por() guarda sem mostrar; valer(pre, tirar) mostra tudo de uma vez; desistir() apaga. */
  function entrada() {
    const novos = new Map();
    return {
      novos,
      async por(p, dados, extra) {
        if (typeof dados === 'string') { novos.set(p, { m: Date.now(), s: dados.length, t: dados }); return; }
        const v = Object.assign({ k: novaChave(), m: Date.now(), s: dados.byteLength }, extra), t = db.transaction('dados', 'readwrite');
        t.objectStore('dados').put(dados instanceof ArrayBuffer ? dados : dados.slice().buffer, v.k);
        try { await fim(t); } catch (e) { throw semEspaco(e); }
        novos.set(p, v);
      },
      async valer(tirar) {
        const saem = [].concat(...(tirar || []).map(listar)), t = db.transaction(['indice', 'dados'], 'readwrite'), i = t.objectStore('indice'), d = t.objectStore('dados');
        saem.forEach((p) => { const v = idx.get(p); i.delete(p); if (v.k) d.delete(v.k); });
        novos.forEach((v, p) => i.put(v, p));
        try { await fim(t); } catch (e) { throw semEspaco(e); }
        saem.forEach((p) => { idx.delete(p); quente.delete(p); });
        for (const [p, v] of novos) { idx.set(p, v); if (ehQuente(p)) quente.set(p, b64(await ler(p))); }
      },
      async desistir() { const t = db.transaction('dados', 'readwrite'); novos.forEach((v) => { if (v.k) t.objectStore('dados').delete(v.k); }); novos.clear(); await fim(t).catch(() => {}); }
    };
  }
  window.GUARDA = { abrir, texto, gravarTexto, gravar, ler, apagarLista, apagarPasta: (pre) => apagarLista(listar(pre)), listar, pastas, tem: (p) => idx.has(p), info: (p) => idx.get(p) || null, quente: (p) => quente.get(p) || '', entrada, b64, deB64 };
})();
