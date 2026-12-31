// Publicar a caixa pelo app: a Cloudflare simulada (CaixaTeste.java) e o corpo do envio lido de volta e posto para rodar. node caixa-meninas/testes/testar_caixa.js
const fs = require('fs'), path = require('path'), os = require('os'), assert = require('assert'), { spawnSync } = require('child_process');
const J = path.join(__dirname, '../app/src/main/java/br/caixameninas/app'), S = path.join(__dirname, '../modelo/servidor'), ler = (f) => fs.readFileSync(f, 'utf8');
async function testar() {
  let n = 0; const ok = (c, nome) => { assert(c, nome); n++; }, nuvem = ler(path.join(J, 'Nuvem.java')), caso = (a) => nuvem.split('case "' + a + '"')[1].split(/\n            (?:case "|\/\/|default:)/)[0];
  ok(/confirmar\(nova \?[\s\S]*digital\.pedir\([\s\S]*mudar\(x -> new CaixaNova\(x, cod\)\.publicar\(/.test(caso('cofreCaixaPublicar')) && /confirmar\([\s\S]*digital\.pedir\([\s\S]*mudar\(x -> new CaixaNova\(x, cod\)\.dono\(/.test(caso('cofreCaixaDono')), 'publicar e trocar o dono: só com confirmação e digital');
  ok(/assets\.srcDirs = \['\.\.\/web', '\.\.\/modelo'\]/.test(ler(path.join(__dirname, '../app/build.gradle'))) && /getAssets\(\)\.list\("servidor"\)/.test(nuvem) && /ATUAL = null/.test(ler(path.join(S, 'migracao.mjs'))), 'o app leva o servidor do modelo, sem os valores de ninguém');
  ok(ler(path.join(S, 'wrangler.toml')).includes('compatibility_date = "' + ler(path.join(J, 'CaixaNova.java')).match(/DATA = "([0-9-]+)"/)[1] + '"'), 'mesma data de compatibilidade nos dois caminhos');
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'caixa-'));
  try {
    const jc = spawnSync('javac', ['-encoding', 'UTF-8', '-d', tmp, ...fs.readdirSync(path.join(__dirname, 'json/org/json')).map((f) => path.join(__dirname, 'json/org/json', f)), path.join(J, 'Cloudflare.java'), path.join(J, 'CaixaNova.java'), path.join(__dirname, 'CaixaTeste.java')], { encoding: 'utf8' });
    if (jc.error) { console.log('Sem Java: publicar pelo app não foi conferido.'); return n; } ok(jc.status === 0, jc.stderr);
    const j = spawnSync('java', ['-Dstdout.encoding=UTF-8', '-cp', tmp, 'br.caixameninas.app.CaixaTeste', S, tmp], { encoding: 'utf8' }); ok(j.status === 0, j.stdout + j.stderr); console.log(j.stdout.trim());
    for (const [arq, primeira] of [['primeira.txt', true], ['segunda.txt', false]]) {
      const t = ler(path.join(tmp, arq)), k = t.indexOf('\n'), f = await new Response(t.slice(k + 1), { headers: { 'Content-Type': t.slice(0, k) } }).formData(), m = JSON.parse(await f.get('metadata').text()), fora = path.join(tmp, arq + '.d'); fs.mkdirSync(fora);
      for (const [nome, x] of f) if (nome !== 'metadata') { ok(x.type === 'application/javascript+module' && await x.text() === ler(path.join(S, nome)), 'módulo inteiro: ' + nome); fs.writeFileSync(path.join(fora, nome), await x.text()); }
      ok(m.main_module === 'caixa.js' && JSON.stringify(m.bindings[0]) === JSON.stringify({ type: 'durable_object_namespace', name: 'CAIXA', class_name: 'Caixa' }) && m.bindings.some((b) => b.name === 'RESUMO_DONO') === primeira, 'ligações');
      ok(primeira ? JSON.stringify(m.migrations) === '{"new_tag":"v1","new_sqlite_classes":["Caixa"]}' && !m.keep_bindings : !m.migrations && m.keep_bindings.includes('secret_text'), 'migração só na primeira; segredos ficam na segunda');
      const usados = new Set([...f.values()].length ? fs.readdirSync(fora).flatMap((a) => [...ler(path.join(fora, a)).matchAll(/from '\.\/([^']+)'/g)].map((x) => x[1])) : []); ok([...usados].every((x) => f.has(x)), 'nenhum import sem o arquivo');
    }
  } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
  return n;
}
module.exports = testar;
if (require.main === module) testar().then((n) => console.log('Envio da caixa: ' + n + ' conferências, tudo certo.'), (e) => { console.log('FALHOU: ' + e.message); process.exit(1); });
