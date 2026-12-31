// Gera dados-gerados.mjs a partir dos dados e sorteios do app (baralhos, tiragens, runas, oráculos, mapa, céu, cálculos, a cifra do cofre e a lista de funções), para o servidor não repetir nada.
'use strict';
const fs = require('fs'), path = require('path');
const ler = (n) => fs.readFileSync(path.join(__dirname, '..', 'web', n), 'utf8').replace(/^'use strict';$/m, '');
/** Um pedaço de um arquivo do app, do começo de `de` até antes de `ate`. Falha alto se o app mudar de nome. */
function trecho(n, de, ate) {
  const t = ler(n), i = t.indexOf(de), f = t.indexOf(ate, i);
  if (i < 0 || f < 0) throw new Error('preparar.js: não achei "' + (i < 0 ? de : ate) + '" em ' + n);
  return t.slice(i, f);
}
function trocar(t, re, por) {
  if (!re.test(t)) throw new Error('preparar.js: não achei ' + re);
  return t.replace(re, () => por);
}
// o servidor roda no horário de Greenwich: "hoje" é o dia no Brasil
const hoje = "function clHoje() { const [y, m, d] = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date()).split('-').map(Number); return { y, m, d }; }";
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
  trocar(trecho('calculos.js', 'const CL_MESES', 'const CL_MODOS'), /^function clHoje\(\).*$/m, hoje),
  trecho('oraculos.js', 'const orPerg', 'function orSensorLigar')
];
// mapa astral e sinastria: as contas e os textos, sem a parte da tela
const mapas = [
  ';' + ler('vendor/astronomy.browser.min.js'), ...['mapa-asteroides.js', 'mapa-cidades.js', 'mapa-motor.js', 'mapa-dados.js', 'sinastria-motor.js', 'sinastria-dados.js', 'sinastria-temas.js', 'mapa-ceu.js'].map(ler),
  trecho('mapa.js', 'const MPT_LUGARES', '/** Garante que o seletor'),
  trecho('mapa.js', 'const mptSemAcento', 'function mptAcharCidade'),
  trecho('mapa.js', 'const mptGraus', 'let mptUltimo'),
  trecho('mapa.js', '/** Lê os valores', 'function mptAlternarLugar'),
  trecho('sinastria.js', 'const sntPlural', 'function sntItens'),
  trecho('sinastria.js', '/** O texto que vai para a consulta', '// ---------------------------------------------------------------- PDF')
];
// o texto de Como usar, por tópico: [título, texto]
const semMarca = (h) => h.replace(/<\/(p|li|ul|ol|h4)>/g, '\n').replace(/<[^>]+>/g, '').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/[ \t]+/g, ' ').replace(/\s*\n\s*/g, '\n').trim();
const ajuda = trecho('index.html', '<section class="tela" id="tela-como"', '</section>').split('<h3').slice(1).map((t) => { const f = t.indexOf('</h3>'); return [semMarca(t.slice(t.indexOf('>') + 1, f)), semMarca(t.slice(f + 5).replace(/<button[\s\S]*$/, ''))]; });
if (ajuda.length < 5 || ajuda.some((t) => !t[0])) throw new Error('preparar.js: Como usar mudou de formato');
const proprio = ['oraculos.js', 'calculos.js', 'estatistica.js'].map((n) => fs.readFileSync(path.join(__dirname, n), 'utf8')).join('\n');
fs.writeFileSync(path.join(__dirname, 'dados-gerados.mjs'), ['// Gerado por preparar.js. Não editar.', ler('dados.js'), ler('runas-dados.js'), ler('runas.js'), semTela,
  ...dados, ...sorteios, ...mapas, proprio, ler('cofre-cripto.js'), ler('selo.js'), ler('funcoes-dados.js'), ler('ajustes-dados.js'), ler('pacote-dados.js'), trocar(ler('mesa-rad-dados.js'), /\}\)\(this\);\s*$/, '})(globalThis);\nconst MesaRadDados = globalThis.MesaRadDados;'), trecho('consulentes.js', 'const CS_ORACULOS', 'const csNomeOraculo'), ler('loja-dados.js'), 'const AJUDA = ' + JSON.stringify(ajuda) + ';',
  'export { PAC_MAX, pacTipo, pacBase, pacLimpar, pacZip, pacPlano, pacDizer, MesaRadDados, AJUDA, CF_AJUSTES, cfAjuste, cfAjusteTipo, cfAjusteFala, cfAjusteValor, CF_ESTILO, cfEstilo, CF_COMBO, cfCombo, CS_ORACULOS, LJ_REGRAS, LJ_PADRAO, LJ_TIPOS, LJ_TEMAS, LJ_FUNDOS, LJ_DESTAQUES, LJ_ICONES, ljIcone, ljPaletaDe, seloFechar, seloFecharBytes, LJ_MAX, MODELOS, EMBUTIDOS, TIRAGENS, RUNAS_ELDER, RUNAS_NOVO, ORACULOS, consultarOraculo, CALCULOS, calcular, cofreNormal, cofreDerivar, cofreCifrar, cofreDecifrar, cofreDeB64, cofreConfere, CF_FUNCOES, cfFuncao, cfLigada, cfLimpar, CF_DA_MUSE, cfFuncaoMuse, cfDaMuse, cfFalaMuse, CF_DO_GPT, cfComoGpt, cfFalaGpt, estCartas, estIrmas, estIrmasDe, estAssuntos, calcNascimento, ceuIso, ceuHora, ceuPartes, ceuRetorno, ceuAniversario };', ''].join('\n'));
