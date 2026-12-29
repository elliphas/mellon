// Monta o Ânima do iPhone em iphone/site, a partir de ../web: node tarot-acessivel/iphone/montar.mjs
// Nenhuma tela é copiada à mão: a página é a mesma do celular, com a ponte do navegador (ponte/), as duas telas de telas.html e os textos trocados abaixo.
// Não publica nada. Quem publica é .github/workflows/anima-iphone.yml, só quando alguém manda.
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
const AQUI = path.dirname(fileURLToPath(import.meta.url)), APP = path.join(AQUI, '..'), WEB = path.join(APP, 'web'), SITE = path.join(AQUI, 'site');
const ler = (...p) => fs.readFileSync(path.join(...p), 'utf8');
const por = (n, c) => { const f = path.join(SITE, n); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, c); };

// Só frases: os nomes do código (window.Android, voltarAndroid) não têm artigo antes. Vale para o código e para as telas.
const TROCAS = [
  [/\b([Dd]?[Oo]|[Nn]o|[Aa]o|[Pp]elo|[Cc]om o) Android\b/g, '$1 iPhone'], [/\balguns iPhone\b/g, 'alguns iPhones'], [/\bNo Android com\b/g, 'No Android com'],
  [/\bTalkBack\b/g, 'VoiceOver'], [/\bda galeria\b/g, 'de Fotos'], [/\b[nN]a galeria\b/g, 'em Fotos'],
  [/\bna pasta Download, em Ânima\b/g, 'em Arquivos'], [/\bna pasta Download\b/g, 'em Arquivos'], [/\bda pasta Download\b/g, 'de Arquivos'],
  [/Computador, atualização e ajuda/g, 'Atualização e ajuda'], [/Pix, Mercado Pago e o que/g, 'Pix e o que'], [/ Mercado Pago: o token de acesso de produção[^<]*?O token fica só neste aparelho\./g, ''], [/ Mercado Pago: libera sozinho\./g, ''], [/chave Pix e Mercado Pago/g, 'chave Pix'],
  [/<p class="ajuda explica">Para a IA ler o nome das cartas ao fotografar sem ajuda\. É grátis/g, '<p class="ajuda explica">Para a IA conferir se a carta saiu inteira na foto. É opcional. Tem um plano grátis']
];
// os endereços de quem publica o Ânima não vão no site: vale só o que quem usa escrever
const trocar = (t) => TROCAS.reduce((s, [a, b]) => s.replace(a, b), t).replace(/typeof (window\.__\w+) === 'string' \? \1 : 'https:[^']+'/g, "$1 || ''").replace(/^\s*\/\/.*\n/gm, '');
// o que não vai: o computador, a voz de um aplicativo do Android, as mesas prontas de outra pessoa e a lista de teste de quem desenvolve
const FORA = new Set(['demonstracao.js', 'servicos.js', 'instalar.js', 'pc.js', 'audio-kendra.js', 'mesa-rad-prontas.js', 'diagnostico.js']);

fs.rmSync(SITE, { recursive: true, force: true });
const andar = (d, pre = '') => fs.readdirSync(path.join(d, pre), { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? andar(d, pre + e.name + '/') : [pre + e.name]));
for (const n of andar(WEB)) { if (FORA.has(n) || n === 'index.html' || n.startsWith('servidores/')) continue; por(n, /^[^/]+\.(js|css)$/.test(n) ? trocar(ler(WEB, n)) : fs.readFileSync(path.join(WEB, n))); }

// ---------------------------------------------------------------- a página
let html = trocar(ler(WEB, 'index.html'));
const scripts = [...html.matchAll(/<script src="([^"]+)"><\/script>/g)].map((m) => m[1]).filter((s) => !FORA.has(s)), um = (de, para) => { if (html.split(de).length !== 2) throw new Error('index.html mudou: não achei, ou achei mais de uma vez: ' + de.slice(0, 60)); html = html.replace(de, () => para); };
if (/<script(?! src="[^"]+"><\/script>)/.test(html)) throw new Error('index.html tem script escrito na página: a regra de segurança do site não deixa');
html = html.replace(/<section class="tela" id="tela-instalar"[\s\S]*?<\/section>\n?/, '').replace(/<div id="demo-faixa"[\s\S]*?<\/div>\n/, '').replace(/ *<(p|button)[^>]*id="(sv-ir-instalar|sv-instalar-d|lj-ir-instalar|b-demo)"[^>]*>[^\n]*\n/g, ''); // o navegador não fala com a API da Cloudflare: cria-se pelo Android ou pelo computador
html = html.replace(/<script src="[^"]+"><\/script>\n?/g, '').replace(/<!--[\s\S]*?-->\n?/g, '');
um('<html lang="pt-BR">', '<html lang="pt-BR" class="ip-abrindo">');
um('content="width=device-width, initial-scale=1"', 'content="width=device-width, initial-scale=1, viewport-fit=cover"');
um('</head>', `<link rel="stylesheet" href="ip/iphone.css">
<link rel="manifest" href="manifest.webmanifest">
<link rel="icon" href="ip/icone-192.png"><link rel="apple-touch-icon" href="ip/icone-180.png">
<meta name="description" content="Tarot e outros oráculos, com ou sem leitor de tela. Os dados ficam só no aparelho.">
<meta name="theme-color" content="#2e1548">
<meta name="mobile-web-app-capable" content="yes"><meta name="apple-mobile-web-app-capable" content="yes">
<meta name="apple-mobile-web-app-title" content="Ânima"><meta name="apple-mobile-web-app-status-bar-style" content="black-translucent">
<meta name="format-detection" content="telephone=no"><meta name="referrer" content="no-referrer">
</head>`);
um('<body>', '<body>\n<div id="ip-abrindo" role="status">Abrindo o Ânima</div>');
um('<section class="tela" id="tela-como" hidden>', ler(AQUI, 'telas.html') + '<section class="tela" id="tela-como" hidden>');
um('</body>', ['dados', 'guarda', 'zip', 'senha', 'imagens', 'janela', 'movimento', 'iniciar'].map((n) => `<script src="ip/${n}.js"></script>`).join('\n') + '\n</body>');
por('index.html', html);

// ---------------------------------------------------------------- a ponte
for (const n of ['guarda', 'zip', 'senha', 'janela', 'movimento', 'android']) por(`ip/${n}.js`, ler(AQUI, 'ponte', n + '.js'));
por('ip/imagens.js', `// Feito por montar.mjs a partir de pc/ponte/imagens.js\nwindow.IMAGENS = (() => {\nconst module = {}, Buffer = { isBuffer: (x) => x instanceof Uint8Array, from: (b) => new Uint8Array(b) }, require = () => ({});\n${ler(APP, 'pc', 'ponte', 'imagens.js')}\nreturn module.exports;\n})();\n`);
for (const n of ['iphone.js', 'iphone.css', 'iniciar.js']) por('ip/' + n, ler(AQUI, n));
por('manifest.webmanifest', ler(AQUI, 'manifest.webmanifest'));
for (const t of [180, 192, 512]) por(`ip/icone-${t}.png`, fs.readFileSync(path.join(AQUI, 'icones', `icone-${t}.png`)));
// o leitor de PDF (Apache 2.0) entra quando instalado (npm ci em iphone/); sem ele, os botões de PDF somem
const PDF = path.join(AQUI, 'node_modules', 'pdfjs-dist', 'legacy', 'build'), temPdf = fs.existsSync(PDF);
if (temPdf) for (const n of ['pdf.min.mjs', 'pdf.worker.min.mjs']) por('pdfjs/' + n, fs.readFileSync(path.join(PDF, n)));

const gradle = ler(APP, 'app', 'build.gradle'), versao = /versionName\s+['"]([^'"]+)/.exec(gradle)[1], numero = Number(/versionCode\s+(\d+)/.exec(gradle)[1]);
const montagem = Math.floor((Number(process.env.SOURCE_DATE_EPOCH) * 1000 || Date.now()) / 60000);
por('ip/dados.js', 'window.ANIMA_SITE = ' + JSON.stringify({ versao, numero, montagem, pdf: temPdf, scripts: [...scripts, 'ip/iphone.js'] }) + ';\n');

// ---------------------------------------------------------------- segurança, sem internet e publicação
const CSP = "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob: https:; media-src 'self' data: blob: https:; font-src 'self' data: blob:; connect-src 'self' https: wss: data: blob:; worker-src 'self' blob:; object-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'";
const lista = {}; for (const n of andar(SITE).sort()) lista[n] = [createHash('sha256').update(fs.readFileSync(path.join(SITE, n))).digest('hex').slice(0, 20), /^([^/]+|ip\/.*|vendor\/.*|fontes\/.*|sons\/[^/]*)$/.test(n) ? 1 : 0];
por('sw.js', ler(AQUI, 'sw.js').replace('/*LISTA*/{}', () => JSON.stringify(lista)).replace("/*CSP*/''", () => JSON.stringify(CSP)));
por('versao.json', JSON.stringify({ versao, numero, montagem }));
por('_headers', `/*\n  Content-Security-Policy: ${CSP}\n  X-Content-Type-Options: nosniff\n  Referrer-Policy: no-referrer\n  Permissions-Policy: camera=(self), microphone=(self), accelerometer=(self), gyroscope=(self), geolocation=()\n  Cache-Control: no-cache\n`);
// a única exceção, na fase de teste: a linha dos servidores padrão em iniciar.js
const TESTE = /window\.SERVICOS_PADRAO = \{[^}\n]*\};/, DONO = /valfenda|animaescuta|vozinteira|elliphas/i, achou = andar(SITE).filter((n) => /\.(js|mjs|html|css|json|webmanifest)$/.test(n) && DONO.test(fs.readFileSync(path.join(SITE, n), 'utf8').replace(n === 'ip/iniciar.js' ? TESTE : '', '')));
if (achou.length) throw new Error('o site levaria endereço ou nome de quem publica: ' + achou.join(', '));
const ess = Object.entries(lista).filter(([, v]) => v[1]).reduce((s, [n]) => s + fs.statSync(path.join(SITE, n)).size, 0), tudo = Object.keys(lista).reduce((s, n) => s + fs.statSync(path.join(SITE, n)).size, 0);
console.log(`iphone/site pronto: versão ${versao}, ${Object.keys(lista).length} arquivos, ${(tudo / 1e6).toFixed(1)} MB (${(ess / 1e6).toFixed(1)} MB para abrir sem internet${temPdf ? '' : '; sem o leitor de PDF'})`);
