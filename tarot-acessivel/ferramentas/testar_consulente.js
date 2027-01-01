// A palavra é consulente, nunca cliente, em tudo que se vê ou ouve: node tarot-acessivel/ferramentas/testar_consulente.js
// Lê o texto da página, os textos entre aspas do código e os guias. Nome de campo, rota, id e arquivo (cliente:, l.cliente, /cliente.js) não conta.
// Para um uso técnico de verdade (programa cliente), ponha o trecho em TECNICO, com o motivo.
'use strict';
const fs = require('fs'), path = require('path'), raiz = path.join(__dirname, '..');
const TECNICO = [
  "titulo, subtitulo e cliente; as outras", "titulo, texto, subtitulo, cliente)", // materiais: nomes dos campos da ferramenta
  '/^(consulente|cliente)\\s', // o bot ainda entende a palavra antiga, se alguém escrever
];
const PALAVRA = /(^|[^\p{L}\p{N}_.$#/@:-])(clientes?)(?![\p{L}\p{N}_(=-]|\.(html|js|css)\b)/giu;
const achados = [];
function conferir(arq, linha, texto) {
  for (const m of texto.matchAll(PALAVRA)) {
    const trecho = texto.slice(Math.max(0, m.index - 60), m.index + 60).replace(/\s+/g, ' ');
    if (!TECNICO.some((t) => texto.includes(t))) achados.push(arq + ':' + linha + ': ' + trecho);
  }
}
/** Os textos de um arquivo de código: entre aspas ou crase, sem comentário. Uma palavra só, minúscula, é chave de objeto ou nome de campo. */
function textos(s) {
  const l = []; let i = 0, linha = 1, ultimo = '';
  const anda = (n) => { for (; n > 0; n--) { if (s[i] === '\n') linha++; i++; } };
  while (i < s.length) {
    const c = s[i];
    if (c === '/' && s[i + 1] === '/') { while (i < s.length && s[i] !== '\n') i++; continue; }
    if (c === '/' && s[i + 1] === '*') { const f = s.indexOf('*/', i + 2); anda((f < 0 ? s.length : f + 2) - i); continue; }
    if (c === '/' && /[(,=:[!&|?{};\n]|^$/.test(ultimo)) { // expressão regular
      let j = i + 1, classe = false; for (; j < s.length && s[j] !== '\n'; j++) { if (s[j] === '\\') j++; else if (s[j] === '[') classe = true; else if (s[j] === ']') classe = false; else if (s[j] === '/' && !classe) break; }
      if (s[j] === '/') { i = j + 1; ultimo = 'r'; continue; }
    }
    if (c === "'" || c === '"' || c === '`') {
      const de = linha; let t = ''; anda(1);
      while (i < s.length && s[i] !== c) { if (s[i] === '\\') { t += s[i + 1] === 'n' ? '\n' : s[i + 1]; anda(2); } else if (c !== '`' && s[i] === '\n') break; else if (c === '`' && s[i] === '$' && s[i + 1] === '{') { let f = 0; do { if (s[i] === '{') f++; if (s[i] === '}') f--; anda(1); } while (f && i < s.length); t += ' … '; } else { t += s[i]; anda(1); } }
      anda(1); if (!/^[a-z]+$/.test(t)) l.push([de, t]); else if (/^clientes?$/.test(t) && /plural\([^()]*$/i.test(s.slice(Math.max(0, i - 80), i - t.length - 2).split(';').pop())) l.push([de, t]);
      ultimo = 'a'; continue;
    }
    if (!/\s/.test(c)) ultimo = c; anda(1);
  }
  return l;
}
function html(arq, s) {
  const limpo = s.replace(/<!--[\s\S]*?-->|<style[\s\S]*?<\/style>/g, (x) => x.replace(/[^\n]/g, ' '));
  const codigo = []; const semCodigo = limpo.replace(/<script[^>]*>([\s\S]*?)<\/script>/g, (x, c, pos) => { codigo.push([limpo.slice(0, pos).split('\n').length, c]); return x.replace(/[^\n]/g, ' '); });
  semCodigo.split('\n').forEach((l, n) => { const at = [...l.matchAll(/(?:aria-label|title|placeholder|alt|content|value)="([^"]*)"/g)].map((m) => m[1]).join(' | '); conferir(arq, n + 1, l.replace(/<[^>]*>/g, ' ')); if (at) conferir(arq, n + 1, at); });
  codigo.forEach(([de, c]) => textos(c).forEach(([n, t]) => conferir(arq, de + n - 1, t)));
}
function andar(d) {
  for (const e of fs.readdirSync(path.join(raiz, d), { withFileTypes: true })) {
    const arq = d + '/' + e.name;
    if (e.isDirectory()) { if (!/node_modules|^servidores$|^site$|^build$|^\.|^target$|^gen$/.test(e.name)) andar(arq); continue; }
    if (/dados-gerados|\.min\.js$/.test(e.name)) continue;
    const s = () => fs.readFileSync(path.join(raiz, arq), 'utf8');
    if (/\.html$/.test(e.name)) html(arq, s());
    else if (/\.(js|mjs|cjs)$/.test(e.name)) textos(s()).forEach(([n, t]) => conferir(arq, n, t));
    else if (/\.(java|ps1)$/.test(e.name)) textos(s()).forEach(([n, t]) => conferir(arq, n, t));
    else if (/\.md$/.test(e.name) || /novidades.*\.txt$/.test(e.name)) s().split('\n').forEach((l, n) => conferir(arq, n + 1, l.replace(/`[^`]*`/g, ' ')));
    else if (/strings.*\.xml$/.test(e.name)) html(arq, s());
  }
}
module.exports = { textos };
// o próprio teste precisa enxergar: estes três têm de ser acusados, e os outros não
const prova = (t) => { const n = achados.length; textos(t).forEach(([a, x]) => conferir('prova', a, x)); return achados.splice(n).length; };
if (prova("falar('A página do cliente.')") !== 1 || prova("csPlural(n, 'cliente', 'clientes')") !== 2 || prova('b.textContent = `Os clientes`') !== 1 || prova("x.cliente = 'loja-cliente'; f({ cliente: 1 }, 'cliente'); // o cliente") !== 0) { console.log('FALHOU: o teste não enxerga mais a palavra.'); process.exit(1); }
['web', 'loja', 'mesa', 'conector', 'iphone', 'pc', 'pc-tauri', 'app/src/main'].forEach((d) => { if (fs.existsSync(path.join(raiz, d))) andar(d); });
if (achados.length) { console.log('FALHOU: diga consulente, e não cliente, no que se vê ou ouve:\n' + achados.join('\n')); process.exit(1); }
console.log('Consulente: nenhum texto com a palavra antiga.');
