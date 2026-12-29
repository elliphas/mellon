// Abrir e fazer .zip no navegador, sem biblioteca. Faz sem comprimir (as fotos já vêm comprimidas); abre os dois jeitos.
// O arquivo vem de fora: há limite de itens e de tamanho já aberto, para um zip pequeno que incha não encher o aparelho.
(() => {
  'use strict';
  const TAB = new Uint32Array(256).map((_, i) => { for (let k = 0; k < 8; k++) i = i & 1 ? (i >>> 1) ^ 0xEDB88320 : i >>> 1; return i >>> 0; });
  function crc(u) { let c = 0xFFFFFFFF; for (let i = 0; i < u.length; i++) c = TAB[(c ^ u[i]) & 255] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; }
  const ESTRAGADO = 'o arquivo zip está estragado ou incompleto';

  class Fazer {
    constructor() { this.partes = []; this.centro = []; this.pos = 0; const d = new Date(); this.hora = (d.getHours() << 11) | (d.getMinutes() << 5) | (d.getSeconds() >> 1); this.dia = ((d.getFullYear() - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate(); }
    por(nome, dados) {
      const u = typeof dados === 'string' ? new TextEncoder().encode(dados) : new Uint8Array(dados), nm = new TextEncoder().encode(nome), c = crc(u);
      const cab = (central) => {
        const b = new DataView(new ArrayBuffer(central ? 46 : 30)); let i = 0; const p2 = (v) => { b.setUint16(i, v, true); i += 2; }, p4 = (v) => { b.setUint32(i, v, true); i += 4; };
        p4(central ? 0x02014b50 : 0x04034b50); if (central) p2(20); p2(20); p2(0x800); p2(0); p2(this.hora); p2(this.dia); p4(c); p4(u.length); p4(u.length); p2(nm.length); p2(0);
        if (central) { p2(0); p2(0); p2(0); p4(0); p4(this.pos); }
        return b.buffer;
      };
      this.centro.push(cab(true), nm);
      this.partes.push(new Blob([cab(false), nm, u])); this.pos += 30 + nm.length + u.length;
    }
    fim() {
      const centro = new Blob(this.centro), b = new DataView(new ArrayBuffer(22)), q = this.centro.length / 2;
      b.setUint32(0, 0x06054b50, true); b.setUint16(8, q, true); b.setUint16(10, q, true); b.setUint32(12, centro.size, true); b.setUint32(16, this.pos, true);
      return new Blob([...this.partes, centro, b.buffer], { type: 'application/zip' });
    }
  }

  /** → [{ nome, tam, ler() }]. `resta` conta o que já foi aberto deste arquivo inteiro. */
  async function abrir(arquivo, op) {
    const maxItens = (op && op.itens) || 5000; let resta = (op && op.max) || 2000 * 1048576;
    const parte = async (a, b) => new DataView(await arquivo.slice(a, b).arrayBuffer());
    const ini = Math.max(0, arquivo.size - 65557), rabo = await parte(ini, arquivo.size); let e = rabo.byteLength - 22;
    while (e >= 0 && rabo.getUint32(e, true) !== 0x06054b50) e--;
    if (e < 0) throw new Error(ESTRAGADO);
    const quantos = rabo.getUint16(e + 10, true), tamC = rabo.getUint32(e + 12, true), posC = rabo.getUint32(e + 16, true);
    if (quantos > maxItens) throw new Error('o arquivo tem itens demais');
    if (posC + tamC > arquivo.size) throw new Error(ESTRAGADO);
    const c = await parte(posC, posC + tamC), lista = [];
    try {
      for (let i = 0, k = 0; k < quantos; k++) {
        if (c.getUint32(i, true) !== 0x02014b50) throw new Error(ESTRAGADO);
        const jeito = c.getUint16(i + 10, true), soma = c.getUint32(i + 16, true), comp = c.getUint32(i + 20, true), tam = c.getUint32(i + 24, true), nn = c.getUint16(i + 28, true), nx = c.getUint16(i + 30, true), nc = c.getUint16(i + 32, true), pos = c.getUint32(i + 42, true);
        const nome = new TextDecoder().decode(new Uint8Array(c.buffer, c.byteOffset + i + 46, nn)).replace(/\\/g, '/');
        i += 46 + nn + nx + nc;
        if (nome.endsWith('/')) continue;
        lista.push({ nome, tam, ler: async () => {
          if (tam > resta) throw new Error('arquivo grande demais');
          const h = await parte(pos, pos + 30); if (h.byteLength < 30 || h.getUint32(0, true) !== 0x04034b50) throw new Error(ESTRAGADO);
          const de = pos + 30 + h.getUint16(26, true) + h.getUint16(28, true), bruto = arquivo.slice(de, de + comp);
          let u;
          if (jeito === 0) u = new Uint8Array(await bruto.arrayBuffer());
          else if (jeito === 8) {
            if (!window.DecompressionStream) throw new Error('este aparelho precisa de um sistema mais novo para abrir este zip');
            const r = bruto.stream().pipeThrough(new DecompressionStream('deflate-raw')).getReader(); u = new Uint8Array(tam); let q = 0;
            try { for (;;) { const { done, value } = await r.read(); if (done) break; if (q + value.length > tam) throw new Error(ESTRAGADO); u.set(value, q); q += value.length; } } catch (x) { r.cancel().catch(() => {}); throw new Error(ESTRAGADO); }
            if (q !== tam) throw new Error(ESTRAGADO);
          } else throw new Error(ESTRAGADO);
          if (u.length !== tam || crc(u) !== soma) throw new Error(ESTRAGADO);
          resta -= tam;
          return u;
        } });
      }
    } catch (x) { throw x instanceof RangeError ? new Error(ESTRAGADO) : x; }
    return lista;
  }
  window.ZIP = { Fazer, abrir };
})();
