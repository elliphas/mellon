// Gera dados-gerados.mjs: o que a loja usa do app (Pix, cifra, selo, dados de fábrica) e as páginas, para nada ficar escrito duas vezes.
'use strict';
const fs = require('fs'), path = require('path');
const semModo = (t) => t.replace(/^'use strict';$/m, '');
const web = (n) => semModo(fs.readFileSync(path.join(__dirname, '..', 'web', n), 'utf8'));
const pag = (n) => fs.readFileSync(path.join(__dirname, 'paginas', n), 'utf8');
const cripto = [web('cofre-cripto.js'), web('selo.js')], dados = web('loja-dados.js'), semRegras = dados.slice(0, dados.indexOf('// ==== REGRAS ===='));
if (dados.length === semRegras.length || semRegras.length < 5000) throw new Error('preparar.js: não achei as regras em loja-dados.js');
// a página do cliente recebe a cifra e a lista de tipos; nada de Pix, que chega pronto do servidor
const roteiro = (n, ...mais) => "'use strict';\n(() => {\n" + [...cripto, semRegras, ...mais, semModo(pag('comum.js')), semModo(pag(n))].join('\n') + '\n})();\n';
// a prévia é a mesma página, com o rascunho dos ajustes no lugar da loja (comum.js, PREVIA)
const paginas = { '/': pag('loja.html'), '/c': pag('cliente.html'), '/previa': pag('cliente.html'), '/previa-loja': pag('loja.html'), '/estilo.css': pag('estilo.css'), '/loja.js': roteiro('loja.js'), '/cliente.js': roteiro('cliente.js', web('pdf-base.js'), semModo(pag('livro.js'))) };
fs.writeFileSync(path.join(__dirname, 'dados-gerados.mjs'), ['// Gerado por preparar.js. Não editar.', web('pix.js'), ...cripto, dados,
  'const PAGINAS = ' + JSON.stringify(paginas) + ';',
  'export { PAGINAS, pixMontar, pixChaveNormal, cofreB64, cofreDeB64, cofreDecifrar, seloFechar, seloAbrir, seloFecharBytes, seloPubServe, seloResumo, seloHex, seloSorte, LJ_TIPOS, LJ_PADRAO, LJ_MAX, LJ_TEMAS, LJ_PRIVACIDADE, LJ_RELATO, LJ_SERVICOS, LJ_CATALOGO, LJ_REGRAS, ljAvulso, ljComCupom };', ''].join('\n'));
