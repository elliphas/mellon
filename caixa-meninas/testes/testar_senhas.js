// O cofre de senhas: as regras rodam em Java de verdade, e as proteções do Android são conferidas no código. node caixa-meninas/testes/testar_senhas.js
const fs = require('fs'), path = require('path'), os = require('os'), assert = require('assert'), { spawnSync } = require('child_process');
const app = path.join(__dirname, '../app/src/main'), J = path.join(app, 'java/br/caixameninas/app'), web = path.join(__dirname, '../web'), ler = (f) => fs.readFileSync(f, 'utf8');
function testar() {
  let n = 0; const ok = (c, nome) => { assert(c, nome); n++; };
  const s = ler(path.join(J, 'Senhas.java')), nuc = ler(path.join(J, 'SenhasNucleo.java')), cop = ler(path.join(J, 'Copiada.java')), diz = ler(path.join(J, 'Diz.java')), tela = ler(path.join(J, 'MainActivity.java')), nuvem = ler(path.join(J, 'Nuvem.java')), man = ler(path.join(app, 'AndroidManifest.xml'));
  const forte = ler(path.join(J, 'Forte.java')); ok(/setUserAuthenticationRequired\(true\)/.test(forte) && /setUserAuthenticationParameters\(0, KeyProperties\.AUTH_BIOMETRIC_STRONG\)/.test(forte) && /setInvalidatedByBiometricEnrollment\(true\)/.test(forte) && !/DEVICE_CREDENTIAL|setDeviceCredentialAllowed|createConfirmDeviceCredentialIntent/.test(s + forte), 'a chave exige biometria forte a cada uso, sem PIN');
  ok(/new BiometricPrompt\.CryptoObject\(c\)/.test(forte) && /sim\.usar\(r\.getCryptoObject\(\)\.getCipher\(\)\)/.test(forte) && (forte.match(/sim\.usar\(/g) || []).length === 1 && /n\.abrir\(Forte\.abrir\(c, emb\)\)/.test(s) && (s.match(/n\.abrir\(/g) || []).length === 1 && (s.match(/n\.criar\(/g) || []).length === 1, 'só a cifra liberada pela digital abre ou cria');
  ok(/KeyPermanentlyInvalidatedException \| UnrecoverableKeyException/.test(forte) && /catch \(Forte\.Perdida e\) \{ perdida\(\);/.test(s), 'digital nova no celular leva à cópia');
  ok(s.indexOf('FLAG_SECURE') < s.indexOf('setContentView') && /j\.getWindow\(\)\.setFlags\([^;]*FLAG_SECURE/.test(s) && /onStop\(\) \{\s*super\.onStop\(\);\s*boolean estava = n\.aberto\(\);\s*trancar\(\);/.test(s) && /PARADO/.test(s), 'fora de captura, e sair tranca');
  ok(!/import java\.net|HttpURL|Rede\.|WebView|Intent\.ACTION_SEND/.test(s + nuc + cop + diz + forte) && !/putExtra\([^)]*(senha|codigo)/i.test(s) && !/Toast|Notification/.test(s), 'o cofre não fala com a internet, com a página nem com outro app');
  ok(/isNetworkConnectionRequired\(\)/.test(diz) && (s.match(/diz\.falar\(/g) || []).length === 3 && s.split('diz.falar(').slice(0, -1).every((t) => /botao\("(Falar|Soletrar)[^"]*", "", \(\) -> $/.test(t)), 'só fala por um botão, e com voz sem internet');
  ok(/EXTRA_IS_SENSITIVE/.test(cop) && /clearPrimaryClip/.test(cop) && /setMinimumLatency\(espera\)/.test(cop) && !/newPlainText|ClipboardManager/.test(s), 'cópia sensível, que se apaga');
  // do lado da página: só o estado, sem nome nem quantidade
  const casos = tela.split('case "senhasEstado"')[1].split('case "novaChave"')[0]; ok(/Senhas\.resumo\(this\)/.test(casos) && /ok\(id, "\{\}"\)/.test(casos) && /"existe"[^;]*"copiou"[^;]*"atrasada"[^;]*;/.test(s) && !/resumo[^}]*quantas/.test(s.split('static JSONObject resumo')[1].split('\n')[0]), 'a página não recebe senha, nome nem quantidade');
  ok(!/password|innerHTML/.test(ler(path.join(web, 'senhas.js'))) && fs.readdirSync(J).every((f) => /^(Senhas|SenhasNucleo|MainActivity)\.java$/.test(f) || !/\bSenhas(Nucleo)?\.\w|new Senhas/.test(ler(path.join(J, f)).replace(/\/\*[\s\S]*?\*\/|\/\/.*/g, ''))), 'ninguém mais usa o cofre de senhas');
  ok(/android:name="\.Senhas"[^>]*exported="false"/.test(man) && /android:name="\.Copiada"\s+android:exported="false"/.test(man) && (ler(path.join(app, 'res/xml/copia.xml')).match(/path="senhas\.xml"/g) || []).length === 2 && s.includes('getSharedPreferences("senhas"'), 'tela fechada para outros apps, fora de cópia e de transferência');
  // Sortear senha, na janela da liberação da Muse
  ok((nuvem.match(/String\[\] rotulos, boolean sorteia/g) || []).length === 1 && /"A mesma senha, de novo"\}, true,/.test(nuvem.split('private void liberar(')[1]) && (nuvem.match(/"\}, true,/g) || []).length === 1 && ['Sortear senha', 'Ouvir a senha', 'Copiar a senha', 'Mostrar a senha'].every((t) => nuvem.includes('"' + t + '", () ->')), 'Sortear senha só na liberação');
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'senhas-'));
  try {
    const jc = spawnSync('javac', ['-encoding', 'UTF-8', '-d', tmp, ...fs.readdirSync(path.join(__dirname, 'json/org/json')).map((f) => path.join(__dirname, 'json/org/json', f)), ...['CofreSenha', 'SenhasNucleo', 'Palavras'].map((f) => path.join(J, f + '.java')), path.join(__dirname, 'SenhasTeste.java')], { encoding: 'utf8' });
    if (jc.error) { console.log('Sem Java: o cofre de senhas não foi conferido.'); return n; }
    ok(jc.status === 0, 'compila: ' + jc.stderr); const j = spawnSync('java', ['-Dstdout.encoding=UTF-8', '-cp', tmp, 'br.caixameninas.app.SenhasTeste'], { encoding: 'utf8' }); ok(j.status === 0, j.stdout + j.stderr); console.log(j.stdout.trim());
  } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
  return n;
}
module.exports = testar;
if (require.main === module) { try { console.log('Proteções do cofre de senhas: ' + testar() + ' conferências, tudo certo.'); } catch (e) { console.log('FALHOU: ' + e.message); process.exit(1); } }
