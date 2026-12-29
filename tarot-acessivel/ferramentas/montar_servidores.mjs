// Monta os três servidores que o aplicativo põe na conta da pessoa (botão Criar meu servidor): node tarot-acessivel/ferramentas/montar_servidores.mjs [--conferir]
// Saem de loja/, conector/ e mesa/, os mesmos que quem desenvolve usa, cada um num arquivo só, em web/servidores/. Não publica nada.
// Rode depois de mudar um servidor ou os dados que eles usam. --conferir só diz se está em dia. Precisa do esbuild que vem com o wrangler (npm install em loja/).
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
const APP = path.join(path.dirname(fileURLToPath(import.meta.url)), '..'), SAIDA = path.join(APP, 'web', 'servidores'), conferir = process.argv.includes('--conferir');
const { build } = createRequire(path.join(APP, 'loja', 'package.json'))('esbuild');
for (const s of ['loja', 'conector']) execFileSync(process.execPath, [path.join(APP, s, 'preparar.js')], { stdio: 'pipe' });

// o que é de quem desenvolve sai: a mesa passa a ser a da pessoa (o aplicativo troca MESA_MARCA na hora de criar) e a reserva da chamada fica desligada
const MESA_MARCA = 'https://mesa.anima.invalid';
const TROCAS = { 'conector.js': [[/const MESA_PUBLICA = '[^']+'/, `const MESA_PUBLICA = '${MESA_MARCA}'`]], 'cliente.html': [[/const TURN = '[^']+'/, "const TURN = ''"]] };
const caminhos = {
  name: 'anima', setup(b) {
    b.onResolve({ filter: /^qrcode-generator$/ }, () => ({ path: path.join(APP, 'mesa', 'qr.mjs') }));
    b.onResolve({ filter: /sinos\.txt$/ }, () => ({ path: path.join(APP, 'web', 'sinos.js'), namespace: 'texto' }));
    b.onResolve({ filter: /\.mp3$/ }, (a) => ({ path: path.join(APP, 'web', 'sons', path.basename(a.path)) }));
    b.onLoad({ filter: /.*/, namespace: 'texto' }, (a) => ({ contents: fs.readFileSync(a.path, 'utf8'), loader: 'text' }));
    b.onLoad({ filter: /(conector[\\/]conector\.js|mesa[\\/]cliente\.html)$/ }, (a) => {
      let t = fs.readFileSync(a.path, 'utf8'); for (const [de, para] of TROCAS[path.basename(a.path)]) { if (t.split(de).length !== 2) throw new Error(path.basename(a.path) + ' mudou: não achei ' + de); t = t.replace(de, para); }
      return { contents: t, loader: a.path.endsWith('.html') ? 'text' : 'js' };
    });
  }
};
const data = (s) => /compatibility_date\s*=\s*"([^"]+)"/.exec(fs.readFileSync(path.join(APP, s, 'wrangler.toml'), 'utf8'))[1];
const indice = { mesaMarca: MESA_MARCA, servidores: {} }, prontos = {};
for (const s of ['mesa', 'loja', 'conector']) {
  const r = await build({ entryPoints: [path.join(APP, s, s + '.js')], bundle: true, write: false, format: 'esm', target: 'es2022', minify: true, charset: 'utf8', legalComments: 'none', conditions: ['workerd', 'worker'], external: ['cloudflare:*'], loader: { '.html': 'text', '.mp3': 'binary' }, plugins: [caminhos], logLevel: 'silent' });
  const t = r.outputFiles[0].text, dono = t.replace(/https:\/\/raw\.githubusercontent\.com\/elliphas\/mellon\//g, '').match(/.{0,40}(valfenda|animaescuta|vozinteira|elliphas).{0,40}/i); // as figuras das cartas vêm do repositório público
  if (dono) throw new Error(s + ': sobrou algo de quem desenvolve: ' + dono[0]);
  prontos[s + '.txt'] = t; indice.servidores[s] = { data: data(s), tamanho: Buffer.byteLength(t), versao: createHash('sha256').update(t).digest('hex').slice(0, 12) };
}
prontos['indice.json'] = JSON.stringify(indice, null, 1) + '\n';
const velhos = Object.entries(prontos).filter(([n, t]) => { try { return fs.readFileSync(path.join(SAIDA, n), 'utf8') !== t; } catch (e) { return true; } }).map(([n]) => n);
if (conferir) { console.log(velhos.length ? 'Fora de dia: ' + velhos.join(', ') + '. Rode montar_servidores.mjs.' : 'Servidores em dia.'); process.exit(velhos.length ? 1 : 0); }
fs.mkdirSync(SAIDA, { recursive: true }); Object.entries(prontos).forEach(([n, t]) => fs.writeFileSync(path.join(SAIDA, n), t));
console.log(Object.entries(indice.servidores).map(([s, x]) => s + ': ' + Math.round(x.tamanho / 1024) + ' KB').join(', ') + (velhos.length ? '' : ', sem mudança'));
