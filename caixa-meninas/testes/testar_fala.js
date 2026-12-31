// Avisos falados: as frases rodam em Java de verdade, e as regras do Android são conferidas no código. node caixa-meninas/testes/testar_fala.js
const fs = require('fs'), path = require('path'), os = require('os'), assert = require('assert'), { spawnSync } = require('child_process');
const J = path.join(__dirname, '../app/src/main/java/br/caixameninas/app'), ler = (f) => fs.readFileSync(path.join(J, f), 'utf8');
function testar() {
  let n = 0; const ok = (c, nome) => { assert(c, nome); n++; };
  const f = ler('Falado.java'), v = ler('Vigia.java'), falas = v.split('List<String[]> falas(Context c')[1], imp = f.split('static String impede(')[1].split('private static boolean comFone')[0];
  ok(/getBoolean\("falaLiga", false\)/.test(imp) && /getBoolean\("falaLer", false\)/.test(f) && !/getBoolean\("fala\w+", true\)/.test(f), 'desligado de fábrica, e o conteúdo também');
  ok(/getCurrentInterruptionFilter/.test(imp) && /RINGER_MODE_NORMAL/.test(imp) && /getMode\(\) != AudioManager\.MODE_NORMAL/.test(imp) && /noSilencio/.test(imp) && /comFone\(m\)/.test(imp) && /getStreamVolume/.test(imp), 'não fala em silencioso, Não Perturbe, chamada, silêncio, sem fone nem sem volume');
  const av = f.split('static void avisar(')[1].split('static synchronized String falar(')[0]; ok(/IMPORTANCE_LOW/.test(av) && av.indexOf('setChannelId(MUDO)') < av.indexOf('falar(c, falas)') && av.indexOf('nm.cancel(id)') > av.indexOf('falar(c, falas)') && av.indexOf('setChannelId(canal.getId())') > av.indexOf('nm.cancel(id)'), 'falando, a notificação é sem som; se falhar, vem a comum');
  ok(/nomes\.containsKey\(de\)[\s\S]*else outros = true/.test(falas) && !/trava|mestra|Senhas|Cofre\./.test(falas), 'aviso da caixa não é falado, e nada da trava nem de Cofre entra');
  ok(['Senhas.java', 'SenhasNucleo.java', 'Copiada.java', 'CofreSenha.java', 'Nuvem.java', 'Forte.java', 'Cofre.java'].every((x) => !/Falado|Dito\./.test(ler(x))), 'nada secreto chama a fala dos avisos');
  ok(['Servidores.java', 'Compilacoes.java', 'Vigia.java'].every((x) => (ler(x).match(/Falado\.avisar\(/g) || []).length === 1 && !/nm\.notify\(/.test(ler(x))), 'os quatro avisos passam por aqui');
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'fala-'));
  try {
    const jc = spawnSync('javac', ['-encoding', 'UTF-8', '-d', tmp, path.join(J, 'Dito.java'), path.join(__dirname, 'DitoTeste.java')], { encoding: 'utf8' });
    if (jc.error) { console.log('Sem Java: as frases dos avisos não foram conferidas.'); return n; }
    ok(jc.status === 0, 'compila: ' + jc.stderr); const j = spawnSync('java', ['-Dstdout.encoding=UTF-8', '-cp', tmp, 'br.caixameninas.app.DitoTeste'], { encoding: 'utf8' }); ok(j.status === 0, j.stdout + j.stderr); console.log(j.stdout.trim());
  } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
  return n;
}
module.exports = testar;
if (require.main === module) { try { console.log('Avisos falados: ' + testar() + ' conferências, tudo certo.'); } catch (e) { console.log('FALHOU: ' + e.message); process.exit(1); } }
