// O modo deus: a lista do que ele guarda, em Java de verdade, e o caminho para abrir. node caixa-meninas/testes/testar_deus.js
const fs = require('fs'), path = require('path'), os = require('os'), assert = require('assert'), { spawnSync } = require('child_process');
const J = path.join(__dirname, '../app/src/main/java/br/caixameninas/app'), ler = (f) => fs.readFileSync(f, 'utf8');
function testar() {
  let n = 0; const ok = (c, nome) => { assert(c, nome); n++; };
  const tela = ler(path.join(J, 'MainActivity.java')), nuvem = ler(path.join(J, 'Nuvem.java')), regra = ler(path.join(J, 'ModoDeus.java'));
  const inicio = tela.split('private void fazer(String id, String acao, JSONObject a)')[1]; ok(inicio.indexOf('ModoDeus.precisa(') < inicio.indexOf('nuvem.fazer(') && inicio.indexOf('ModoDeus.precisa(') < inicio.indexOf('switch (acao)') && /!Nuvem\.deus\(this\)\) throw/.test(inicio), 'a recusa vem antes de tudo');
  const abre = nuvem.split('private JSONObject abrirDeus(')[1].split('\n    }')[0], caso = nuvem.split('case "deusAbrir"')[1].split('case "')[0];
  ok(abre.lastIndexOf('Rede.pedir(') < abre.indexOf('putString("deus"') && (ler(path.join(J, 'Nuvem.java')) + tela + regra).match(/putString\("deus"/g).length === 1 && /digital\.pedir\("Abrir o modo deus", \(\) -> correr/.test(caso) && /Senha mestra/.test(caso), 'só abre depois da senha conferida pela caixa e da digital');
  ok(/caminho\.contains\("mestra"\)/.test(tela) && !/senha\.equals\(|equals\("[^"]{4,}"\)\) return true/.test(abre + regra), 'sem senha fixa nem atalho'); ok(/remove\("deus"\)/.test(nuvem.split('case "deusFechar"')[1].split('case "')[0]) && !/digital|digitar/.test(nuvem.split('case "deusFechar"')[1].split('case "')[0]), 'fechar é direto');
  // toda ação que existe no Java está de um lado ou do outro, de propósito
  const acoes = [...new Set([...inicio.split('private static String servidor(')[0].matchAll(/^            case "([A-Za-z]+)":/gm)].map((x) => x[1]).concat([...nuvem.split('void fazer(')[1].split('private static String nomeDe(')[0].matchAll(/case "([A-Za-z]+)":/g)].map((x) => x[1])))];
  const deus = ['publicar', 'confirmarCompilar', 'apps', 'appNovo', 'filaComecar', 'shizukuPedir', 'shizukuAbrir', 'appInstalar', 'apkNoSistema', 'antigas', 'antigaBaixar', 'desinstalar', 'antigaInstalar', 'semana', 'bugs', ...acoes.filter((a) => a.startsWith('nuvem'))];
  const livres = acoes.filter((a) => !deus.includes(a)); ok(acoes.length > 60 && ['estadoApp', 'rede', 'decidir', 'senhasAbrir', 'senhasEstado', 'mestraAprovar', 'mestraCriar', 'travaLigar', 'cofreTrancar', 'deusFechar', 'atualizar'].every((a) => livres.includes(a)), 'as ações: ' + acoes.length);
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'deus-'));
  try {
    fs.writeFileSync(path.join(tmp, 'T.java'), `package br.caixameninas.app; class T { public static void main(String[] a) { for (String x : a) { String[] p = x.split("/", -1); System.out.print(ModoDeus.precisa(p[0], p[1], p[2]) ? "1" : "0"); } System.out.print(ModoDeus.marca("https://a", "r").equals(ModoDeus.marca("https://b", "r")) || ModoDeus.marca("https://a", "r").equals(ModoDeus.marca("https://a", "s")) ? "x" : "ok"); } }`);
    const jc = spawnSync('javac', ['-encoding', 'UTF-8', '-d', tmp, path.join(J, 'ModoDeus.java'), path.join(tmp, 'T.java')], { encoding: 'utf8' }); if (jc.error) { console.log('Sem Java: a lista do modo deus não foi conferida.'); return n; } ok(jc.status === 0, jc.stderr);
    const roda = (l) => spawnSync('java', ['-cp', tmp, 'br.caixameninas.app.T', ...l], { encoding: 'utf8' }).stdout;
    ok(roda(deus.map((a) => a + '/orfeu/')) === '1'.repeat(deus.length) + 'ok', 'ações de programador, todas fechadas'); ok(roda(livres.map((a) => a + '/orfeu/compilar')) === '0'.repeat(livres.length) + 'ok', 'as outras, todas livres');
    ok(roda(['travaLigar//consertar', 'travaLigar//procuracao', 'travaLigar//', 'travaLigar//compilar', 'appInstalar/caixa-meninas/', 'apkNoSistema/caixa-meninas/', 'appNovo/caixa-meninas/']) === '1110000ok', 'alcance maior pede o modo, e o próprio app sempre se atualiza');
  } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
  return n;
}
module.exports = testar;
if (require.main === module) { try { console.log('Modo deus: ' + testar() + ' conferências, tudo certo.'); } catch (e) { console.log('FALHOU: ' + e.message); process.exit(1); } }
