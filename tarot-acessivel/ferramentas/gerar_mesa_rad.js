// Gravações SINTÉTICAS de sensor para testar_mesa_rad.js: node tarot-acessivel/ferramentas/gerar_mesa_rad.js
// Não são de mão nenhuma: são contas (tremor de 9 Hz, deriva lenta, ruído do sensor) com o acaso de semente fixa, então saem
// sempre iguais. Cada arquivo: { nome, hz, leituras: [[t, gx, gy, gz, ax, ay, az]] }. Uma gravação real entra no mesmo formato.
const fs = require('fs'), path = require('path');
const PASTA = path.join(__dirname, 'mesa-rad-gravacoes');
const HZ = 50, G = 9.81, TAU = 2 * Math.PI;

function acaso(semente) { let s = semente >>> 0; const u = () => { s = (s + 0x6D2B79F5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; return () => Math.sqrt(-2 * Math.log(1 - u())) * Math.cos(TAU * u()); }

/** tilt(t): para onde o celular tomba, em radianos [direita, frente]; torce(t): rad/s em volta da vertical; o(t): opções. */
function gravar(nome, s, semente, op) {
  op = Object.assign({ tilt: () => [0, 0], torce: () => 0, tremor: () => 0.03, inclinado: 0, batida: -1, vira: -1 }, op);
  const n = acaso(semente), L = [], h = 1e-3, fase = [0.3, 1.1, 2.2];
  for (let i = 0; i < s * HZ; i++) {
    const t = i / HZ, a = op.tilt(t - h), b = op.tilt(t + h), m = op.tilt(t), T = op.tremor(t);
    const vd = (b[0] - a[0]) / (2 * h), vf = (b[1] - a[1]) / (2 * h);
    // tombar para a direita é girar em volta da frente (+Y); tombar para a frente é girar ao contrário em volta da direita (X)
    let w = [-vf, vd, op.torce(t)];
    let g = [-Math.sin(m[0]) * G, -Math.sin(m[1]) * G, G * Math.cos(m[0]) * Math.cos(m[1])];
    const extra = op.vira >= 0 && t > op.vira ? Math.min(1, t - op.vira) * 1.1 : 0, p = op.inclinado + extra;
    if (extra > 0 && extra < 1.1) w[0] += 1.1;
    const girar = (v) => [v[0], v[1] * Math.cos(p) + v[2] * Math.sin(p), -v[1] * Math.sin(p) + v[2] * Math.cos(p)];
    w = girar(w); g = girar(g);
    w = w.map((v, k) => v + 0.012 + 0.006 * Math.sin(TAU * 0.25 * t + k) + T * Math.SQRT2 * Math.sin(TAU * (8.7 + k * 0.4) * t + fase[k]) + 0.004 * n());
    g = g.map((v, k) => v + 0.05 * Math.sin(TAU * 9 * t + k) + 0.02 * n());
    if (op.batida >= 0 && t >= op.batida && t < op.batida + 0.08) { g[2] += 14; w[0] += 2.5; }
    L.push([i * 1000 / HZ].concat(w.map((v) => Math.round(v * 1e4) / 1e4), g.map((v) => Math.round(v * 1e3) / 1e3)));
  }
  return { nome, hz: HZ, sintetica: true, leituras: L };
}
const rampa = (t, de) => Math.max(0, Math.min(1, (t - de) / 0.5));
const vai = (t, amp, hz, de) => amp * rampa(t, de) * Math.sin(TAU * hz * (t - de));
const roda = (sinal, amp, hz) => (t) => { const k = amp * rampa(t, 1), f = TAU * hz * (t - 1); return [k * Math.cos(f), sinal * k * Math.sin(f)]; };

const TODAS = [
  ['repouso', 8, 1, {}],
  ['repouso-em-pe', 8, 2, { inclinado: 1.45 }],
  ['parada', 20, 3, {}],
  ['parada-tremor-forte', 20, 4, { tremor: () => 0.06 }],
  ['frente', 8, 5, { tilt: (t) => [0.004 * Math.sin(3 * t), vai(t, 0.06, 1, 1)] }],
  ['frente-em-pe', 8, 6, { inclinado: 1.45, tilt: (t) => [0, vai(t, 0.06, 1, 1)] }],
  ['lado', 8, 7, { tilt: (t) => [vai(t, 0.06, 1.2, 1), 0.004 * Math.sin(3 * t)] }],
  ['horario', 8, 8, { tilt: roda(-1, 0.06, 0.9) }],
  ['antihorario', 8, 9, { tilt: roda(1, 0.06, 0.9) }],
  ['diagonal', 8, 10, { tilt: (t) => [vai(t, 0.05, 1, 1), vai(t, 0.05, 1, 1)] }],
  ['torcao', 8, 11, { torce: (t) => 0.4 * rampa(t, 1) * Math.sin(TAU * (t - 1)) }],
  ['solavanco', 8, 12, { batida: 3 }],
  ['empurrao', 8, 13, { tilt: (t) => [0, 0.12 / (1 + Math.exp(-8 * (t - 3)))] }],
  ['cansada', 14, 14, { tremor: (t) => 0.03 + 0.09 * rampa(t, 4) }],
  ['mudou-posicao', 8, 15, { vira: 3 }],
  ['mexeu-na-calibracao', 8, 16, { tilt: (t) => [vai(t, 0.06, 1, 0), 0] }]
];

/** Dedo na tela, também sintético: pontos [t, x, y, contato] como os de AreaDedo.java, em cm, a cada 8 ms com o dedo andando e a cada 40 com ele parado. onde(t): [x, y]; toca(t): 1 ou 0. */
function dedo(s, semente, onde, toca) {
  const n = acaso(semente), L = []; let ant = null, ultimo = -99;
  for (let t = 0; t < s * 1000; t += 8) {
    const c = toca ? toca(t / 1000) : 1, [x, y] = onde(t / 1000), p = [Math.round((5 + x + 0.0015 * n()) * 200) / 200, Math.round((-7 + y + 0.0015 * n()) * 200) / 200]; // a tela só vê passos de 0,05 mm
    if (ant && ant[0] === p[0] && ant[1] === p[1] && ant[2] === c && t - ultimo < 40) continue;
    L.push([t, p[0], p[1], c]); ant = [p[0], p[1], c]; ultimo = t;
  }
  return L;
}
const DEDOS = {
  parada: (s) => dedo(s || 8, 21, () => [0, 0]),
  frente: (s) => dedo(s || 8, 22, (t) => [0.1 * Math.sin(3 * t), vai(t, 1.5, 1, 1)]),
  lado: (s) => dedo(s || 8, 23, (t) => [vai(t, 1.5, 1.2, 1), 0.1 * Math.sin(3 * t)]),
  horario: (s) => dedo(s || 8, 24, roda(-1, 1.5, 0.9)),
  antihorario: (s) => dedo(s || 8, 25, roda(1, 1.5, 0.9)),
  borda: (s) => dedo(s || 8, 26, (t) => { const [x, y] = roda(-1, 2.5, 0.8)(t); return [Math.min(2, x), y]; }), // círculo grande que encosta na borda
  atrito: (s) => dedo(s || 8, 29, (t) => [0, Math.round(vai(t, 1.5, 1, 1) / 0.15) * 0.15]), // prende e solta, de 1,5 em 1,5 mm
  solta: (s) => dedo(s || 8, 27, (t) => [vai(t, 1.5, 1, 1), 0], (t) => (t < 1.4 ? 1 : 0)),
  toques: (s) => dedo(s || 8, 28, (t) => [2 * Math.floor(t), 0], (t) => (t % 1 < 0.3 ? 1 : 0))
};
module.exports = { TODAS, gravar, PASTA, DEDOS };
if (require.main === module) TODAS.forEach(([nome, s, sem, op]) => fs.writeFileSync(path.join(PASTA, nome + '.json'), JSON.stringify(gravar(nome, s, sem, op)).replace(/\],\[/g, '],\n[') + '\n'));
