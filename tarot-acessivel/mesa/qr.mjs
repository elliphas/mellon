// Ânima, mesa: QR Code (ISO 18004), só o que o Pix usa: texto em bytes, correção M. Mesmo jeito de chamar do pacote qrcode-generator.
// Vai nos servidores que o aplicativo cria (ferramentas/montar_servidores.mjs), para não depender de baixar nada.
const CORR = [10, 16, 26, 18, 24, 16, 18, 22, 22, 26, 30, 22, 22, 24, 24, 28, 28, 26, 26, 26, 26].concat(Array(19).fill(28)); // códigos de correção por bloco, versões 1 a 40
const BLOCOS = [1, 1, 1, 2, 2, 4, 4, 4, 5, 5, 5, 8, 9, 9, 10, 10, 11, 13, 14, 16, 17, 17, 18, 20, 21, 23, 25, 26, 28, 29, 31, 33, 35, 37, 38, 40, 43, 45, 47, 49];
const MASCARAS = [(x, y) => (x + y) % 2, (x, y) => y % 2, (x) => x % 3, (x, y) => (x + y) % 3, (x, y) => (Math.floor(x / 3) + Math.floor(y / 2)) % 2, (x, y) => ((x * y) % 2) + ((x * y) % 3), (x, y) => (((x * y) % 2) + ((x * y) % 3)) % 2, (x, y) => (((x + y) % 2) + ((x * y) % 3)) % 2];
const vezes = (a, b) => { let z = 0; for (let i = 7; i >= 0; i--) { z = (z << 1) ^ ((z >>> 7) * 0x11d); z ^= ((b >>> i) & 1) * a; } return z; };
function gerador(n) { const r = Array(n - 1).fill(0).concat(1); let raiz = 1; for (let i = 0; i < n; i++) { for (let j = 0; j < n; j++) { r[j] = vezes(r[j], raiz); if (j + 1 < n) r[j] ^= r[j + 1]; } raiz = vezes(raiz, 2); } return r; }
function resto(dados, g) { const r = Array(g.length).fill(0); for (const b of dados) { const f = b ^ r.shift(); r.push(0); g.forEach((c, i) => { r[i] ^= vezes(c, f); }); } return r; }
const brutos = (v) => { let r = (16 * v + 128) * v + 64; if (v >= 2) { const n = Math.floor(v / 7) + 2; r -= (25 * n - 10) * n - 55; if (v >= 7) r -= 36; } return Math.floor(r / 8); };
const cabem = (v) => brutos(v) - CORR[v - 1] * BLOCOS[v - 1];

function desenhar(texto) {
  const bytes = [...new TextEncoder().encode(texto)]; let v = 1; while (v <= 40 && 4 + (v < 10 ? 8 : 16) + bytes.length * 8 > cabem(v) * 8) v++;
  if (v > 40) throw new Error('texto longo demais para um QR Code');
  // ---- os dados, com a correção, em blocos intercalados
  const bits = [], por = (n, t) => { for (let i = t - 1; i >= 0; i--) bits.push((n >>> i) & 1); }, cap = cabem(v) * 8;
  por(4, 4); por(bytes.length, v < 10 ? 8 : 16); bytes.forEach((b) => por(b, 8)); por(0, Math.min(4, cap - bits.length)); por(0, (8 - bits.length % 8) % 8); for (let p = 0xec; bits.length < cap; p ^= 0xec ^ 0x11) por(p, 8);
  const cod = []; for (let i = 0; i < bits.length; i += 8) cod.push(parseInt(bits.slice(i, i + 8).join(''), 2));
  const nb = BLOCOS[v - 1], ec = CORR[v - 1], total = brutos(v), curtos = nb - total % nb, tam = Math.floor(total / nb) - ec, g = gerador(ec), bl = []; let k = 0;
  for (let i = 0; i < nb; i++) { const d = cod.slice(k, k + tam + (i < curtos ? 0 : 1)); k += d.length; bl.push([d, resto(d, g)]); }
  const fim = []; for (let i = 0; i <= tam; i++) bl.forEach(([d]) => { if (i < d.length) fim.push(d[i]); }); for (let i = 0; i < ec; i++) bl.forEach(([, e]) => fim.push(e[i]));
  // ---- a parte fixa
  const n = 17 + 4 * v, m = Array.from({ length: n }, () => Array(n).fill(0)), fixo = m.map((l) => l.slice()), fix = (x, y, c) => { m[y][x] = c ? 1 : 0; fixo[y][x] = 1; }, bit = (x, i) => (x >>> i) & 1;
  for (let i = 0; i < n; i++) { fix(6, i, i % 2 === 0); fix(i, 6, i % 2 === 0); }
  [[3, 3], [n - 4, 3], [3, n - 4]].forEach(([cx, cy]) => { for (let dy = -4; dy <= 4; dy++) for (let dx = -4; dx <= 4; dx++) { const d = Math.max(Math.abs(dx), Math.abs(dy)), x = cx + dx, y = cy + dy; if (x >= 0 && x < n && y >= 0 && y < n) fix(x, y, d !== 2 && d !== 4); } });
  if (v > 1) { const q = Math.floor(v / 7) + 2, passo = v === 32 ? 26 : Math.ceil((v * 4 + 4) / (q * 2 - 2)) * 2, a = [6]; for (let p = n - 7; a.length < q; p -= passo) a.splice(1, 0, p); a.forEach((cx, i) => a.forEach((cy, j) => { if ((i === 0 && j === 0) || (i === 0 && j === q - 1) || (i === q - 1 && j === 0)) return; for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) fix(cx + dx, cy + dy, Math.max(Math.abs(dx), Math.abs(dy)) !== 1); })); }
  const formato = (mask) => { let r = mask; for (let i = 0; i < 10; i++) r = (r << 1) ^ ((r >>> 9) * 0x537); const b = ((mask << 10) | r) ^ 0x5412; for (let i = 0; i <= 5; i++) fix(8, i, bit(b, i)); fix(8, 7, bit(b, 6)); fix(8, 8, bit(b, 7)); fix(7, 8, bit(b, 8)); for (let i = 9; i < 15; i++) fix(14 - i, 8, bit(b, i)); for (let i = 0; i < 8; i++) fix(n - 1 - i, 8, bit(b, i)); for (let i = 8; i < 15; i++) fix(8, n - 15 + i, bit(b, i)); fix(8, n - 8, 1); };
  formato(0);
  if (v >= 7) { let r = v; for (let i = 0; i < 12; i++) r = (r << 1) ^ ((r >>> 11) * 0x1f25); const b = (v << 12) | r; for (let i = 0; i < 18; i++) { const x = n - 11 + i % 3, y = Math.floor(i / 3); fix(x, y, bit(b, i)); fix(y, x, bit(b, i)); } }
  // ---- os dados em ziguezague
  let i = 0; for (let dir = n - 1; dir >= 1; dir -= 2) { if (dir === 6) dir = 5; for (let vert = 0; vert < n; vert++) for (let j = 0; j < 2; j++) { const x = dir - j, y = ((dir + 1) & 2) === 0 ? n - 1 - vert : vert; if (!fixo[y][x] && i < fim.length * 8) { m[y][x] = bit(fim[i >>> 3], 7 - (i & 7)); i++; } } }
  // ---- a máscara que deixa o desenho mais fácil de ler
  const mascarar = (k2) => { for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (!fixo[y][x] && MASCARAS[k2](x, y) === 0) m[y][x] ^= 1; };
  const nota = () => {
    let p = 0, pretos = 0; const linha = (f) => { let s = ''; for (let a = 0; a < n; a++) s += f(a); for (const t of s.match(/0{5,}|1{5,}/g) || []) p += t.length - 2; const c = '0000' + s + '0000'; for (let a = 0; a + 11 <= c.length; a++) { const t = c.slice(a, a + 11); if (t === '10111010000' || t === '00001011101') p += 40; } };
    for (let a = 0; a < n; a++) { linha((b) => m[a][b]); linha((b) => m[b][a]); for (let b = 0; b < n; b++) { pretos += m[a][b]; if (a + 1 < n && b + 1 < n && m[a][b] === m[a][b + 1] && m[a][b] === m[a + 1][b] && m[a][b] === m[a + 1][b + 1]) p += 3; } }
    return p + Math.floor(Math.abs(pretos / (n * n) * 100 - 50) / 5) * 10;
  };
  let melhor = 0, menor = Infinity; for (let k2 = 0; k2 < 8; k2++) { mascarar(k2); formato(k2); const p = nota(); if (p < menor) { menor = p; melhor = k2; } mascarar(k2); }
  mascarar(melhor); formato(melhor); return m;
}

export { desenhar };
export default function qrcode() {
  let texto = '', m = null;
  return {
    addData(t) { texto += t; }, make() { m = desenhar(texto); }, getModuleCount: () => m.length, isDark: (l, c) => !!m[l][c],
    createSvgTag({ cellSize = 2, margin = 0 } = {}) { const t = m.length * cellSize + margin * 2; let d = ''; m.forEach((l, y) => l.forEach((c, x) => { if (c) d += `M${x * cellSize + margin},${y * cellSize + margin}h${cellSize}v${cellSize}h-${cellSize}z`; })); return `<svg version="1.1" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${t} ${t}" preserveAspectRatio="xMinYMin meet"><rect width="100%" height="100%" fill="white"/><path d="${d}" fill="black"/></svg>`; }
  };
}
