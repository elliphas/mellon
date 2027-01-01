// Gera dados-gerados.mjs: o que a loja usa do app (Pix, cifra, selo, dados de fábrica) e as páginas, para nada ficar escrito duas vezes.
'use strict';
const fs = require('fs'), path = require('path');
const semModo = (t) => t.replace(/^'use strict';$/m, '');
const web = (n) => semModo(fs.readFileSync(path.join(__dirname, '..', 'web', n), 'utf8'));
/** Um pedaço de um arquivo do app ou do conector, do começo de `de` até antes de `ate`. Falha alto se mudar de nome. */
function trecho(pasta, n, de, ate) {
  const t = fs.readFileSync(path.join(__dirname, '..', pasta, n), 'utf8'), i = t.indexOf(de), f = t.indexOf(ate, i);
  if (i < 0 || f < 0) throw new Error('preparar.js: não achei "' + (i < 0 ? de : ate) + '" em ' + n);
  return t.slice(i, f);
}
// o sorteio da ponte com a Muse é o do conector, com os baralhos do app
const sorteio = "const SORTEIO = (() => {\nconst MESA_PUBLICA = '';\n" + trecho('conector', 'conector.js', '/** Número de 0 a n-1', '/** Cartas que já saíram') + trecho('conector', 'conector.js', 'const tituloDeApoio', '\n') + '\nreturn { sortear, embutidoDe, tituloDeApoio };\n})();';
const pag = (n) => fs.readFileSync(path.join(__dirname, 'paginas', n), 'utf8');
const cripto = [web('cofre-cripto.js'), web('selo.js')], dados = web('loja-dados.js'), semRegras = dados.slice(0, dados.indexOf('// ==== REGRAS ===='));
if (dados.length === semRegras.length || semRegras.length < 5000) throw new Error('preparar.js: não achei as regras em loja-dados.js');
// a página de consulente recebe a cifra e a lista de tipos; nada de Pix, que chega pronto do servidor
const roteiro = (n, ...mais) => "'use strict';\n(() => {\n" + [...cripto, semRegras, ...mais, semModo(pag('comum.js')), semModo(pag(n))].join('\n') + '\n})();\n';
// a prévia é a mesma página, com o rascunho dos ajustes no lugar da loja (comum.js, PREVIA)
const paginas = { '/': pag('loja.html'), '/c': pag('cliente.html'), '/previa': pag('cliente.html'), '/previa-loja': pag('loja.html'), '/estilo.css': pag('estilo.css'), '/loja.js': roteiro('loja.js'), '/cliente.js': roteiro('cliente.js', web('audio-loja.js'), web('pdf-base.js'), semModo(pag('livro.js'))) };
fs.writeFileSync(path.join(__dirname, 'dados-gerados.mjs'), ['// Gerado por preparar.js. Não editar.', web('pix.js'), web('tapar.js'), ...cripto, dados, web('audio-loja.js'), web('dados.js'), web('runas-dados.js'), web('runas.js'), trecho('web', 'consulentes.js', 'const CS_ORACULOS', 'const csNomeOraculo'), sorteio,
  'const PAGINAS = ' + JSON.stringify(paginas) + ';',
  'export { PAGINAS, taparDados, pixMontar, pixChaveNormal, cofreB64, cofreDeB64, cofreDecifrar, seloFechar, seloAbrir, seloFecharBytes, seloPubServe, seloResumo, seloHex, seloSorte, LJ_TIPOS, LJ_PADRAO, LJ_MAX, LJ_TEMAS, LJ_PRIVACIDADE, LJ_RELATO, LJ_SERVICOS, LJ_CATALOGO, LJ_REGRAS, LJ_FUNDOS, LJ_DESTAQUES, LJ_ICONES, LJ_PRIVACIDADE_CLAUDE, LJ_PRIVACIDADE_MUSE, CS_ORACULOS, EMBUTIDOS, TIRAGENS, SORTEIO, ljAvulso, ljComCupom, AD_FORMATOS, adLer, adFala };', ''].join('\n'));
