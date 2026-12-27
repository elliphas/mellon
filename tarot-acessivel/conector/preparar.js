// Gera dados-gerados.mjs a partir dos dados e sorteios do app (baralhos, tiragens, runas e oráculos), para o servidor não repetir nada.
'use strict';
const fs = require('fs'), path = require('path');
const ler = (n) => fs.readFileSync(path.join(__dirname, '..', 'web', n), 'utf8').replace(/^'use strict';$/m, '');
/** Um pedaço de um arquivo do app, do começo de `de` até antes de `ate`. Falha alto se o app mudar de nome. */
function trecho(n, de, ate) {
  const t = ler(n), i = t.indexOf(de), f = t.indexOf(ate, i);
  if (i < 0 || f < 0) throw new Error('preparar.js: não achei "' + (i < 0 ? de : ate) + '" em ' + n);
  return t.slice(i, f);
}
const runas = `
EMBUTIDOS.push(
  { id: 'runas', nome: 'Runas, Elder Futhark (24)', pasta: 'runas', prop: 400 / 600, cartas: () => RUNAS_ELDER.map((r) => ({ id: r[0], nome: r[1] + ', ' + r[2] })) },
  { id: 'runas-novo', nome: 'Runas, Futhark Mais Novo (16)', pasta: 'runas-novo', prop: 400 / 600, cartas: () => RUNAS_NOVO.map((r) => ({ id: r[0], nome: r[1] + ', ' + r[2] })) }
);
`;
// o que os sorteios do app esperam da tela: aqui não há tela
const semTela = `
let CAMPOS = {};
const $ = (id) => CAMPOS[id] || { value: '', checked: false };
const CFG = {};
const falar = () => {};
const MAIS = [];
`;
const dados = ['iching-dados.js', 'iching-linhas.js', 'cabala-dados.js', 'calculos-dados.js', 'oraculos-dados.js', 'chakras-dados.js', 'animais-dados.js',
  'afirmacao-dados.js', 'litomancia-dados.js', 'livro-dados.js', 'palavra-dados.js', 'astragalo-dados.js', 'varetas-dados.js', 'omikuji-dados.js'].map(ler);
const sorteios = [
  trecho('app.js', 'function aleatorio(', 'const moeda'),
  trecho('mais-comum.js', '/** n itens distintos', 'const maisDataCurta'),
  ler('mais-lista.js'),
  trecho('iching.js', 'const icTrig', 'const icFalaResultado'),
  trecho('cabala.js', 'const cbNum', 'function cbMostrar'),
  trecho('calculos.js', 'const clSemAcento', '/** Reduz'),
  trecho('calculos.js', 'function clDados(', 'const LUA_P'),
  trecho('calculos.js', 'function clAcharSonhos', 'const CL_SEMANA'),
  trecho('calculos.js', '/** Junta três', 'const CL_MODOS'),
  trecho('oraculos.js', 'const orPerg', 'function orSensorLigar')
];
const proprio = fs.readFileSync(path.join(__dirname, 'oraculos.js'), 'utf8');
fs.writeFileSync(path.join(__dirname, 'dados-gerados.mjs'), ['// Gerado por preparar.js. Não editar.', ler('dados.js'), ler('runas-dados.js'), runas, semTela,
  ...dados, ...sorteios, proprio, 'export { EMBUTIDOS, TIRAGENS, RUNAS_ELDER, RUNAS_NOVO, ORACULOS, consultarOraculo };', ''].join('\n'));
