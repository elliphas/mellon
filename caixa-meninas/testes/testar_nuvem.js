// O cofre e as ações na Cloudflare, com a API simulada. node caixa-meninas/testes/testar_nuvem.js
const fs = require('fs'), path = require('path'), os = require('os'), assert = require('assert'), { spawnSync } = require('child_process');
const app = path.join(__dirname, '../app/src/main'), J = path.join(app, 'java/br/caixameninas/app'), ler = (f) => fs.readFileSync(f, 'utf8');
function testar() {
  let n = 0; const ok = (c, nome) => { assert(c, nome); n++; };
  // a chave só sai do cofre por um lugar, e esse lugar só fala com a Cloudflare
  const nuvem = ler(path.join(J, 'Nuvem.java')), codigo = fs.readdirSync(J).map((f) => [f, ler(path.join(J, f))]);
  ok(codigo.every(([f, t]) => f === 'Nuvem.java' || f === 'CofreSenha.java' || !/CofreSenha|cofre-nuvem|chave-nuvem|getSharedPreferences\("nuvem"/.test(/^Senhas/.test(f) ? t.replace(/CofreSenha\.(cifrar|decifrar|ITERACOES)\b/g, '') : t)), 'só Nuvem.java usa a chave da Cloudflare');
  // a chave abre com biometria forte, sem senha própria; a antiga só sai depois de a nova entrar
  const fecha = nuvem.split('private void fecharComDigital(')[1].split('private void abrir(')[0], abre = nuvem.split('private void abrir(CofreSenha')[1].split('private interface Corpo')[0], forte = ler(path.join(J, 'Forte.java'));
  ok((nuvem.match(/\bc\.abrir\(/g) || []).length === 2 && /Forte\.pedir\([\s\S]*Forte\.paraFechar\(novo\), x -> \{\s*c\.guardar\(Forte\.fechar\(x, k\), novo\);\s*Forte\.esquecer\(velho\);[\s\S]*c\.abrir\(k\)/.test(fecha) && /Forte\.paraAbrir\(c\.apelido\(\), emb\), x -> \{ c\.abrir\(Forte\.abrir\(x, emb\)\)/.test(abre), 'só a cifra liberada pela digital guarda ou abre a chave');
  ok(/c\.antiga\(\)[\s\S]*c\.conferir\(x\[0\]\)[\s\S]*fecharComDigital/.test(abre) && !/c\.apagar\(/.test(fecha + abre) && (nuvem.match(/c\.apagar\(\)/g) || []).length === 1 && !/Senha do cofre/.test(nuvem), 'a senha antiga só serve para trocar, e nada é apagado no caminho');
  ok(/catch \(Forte\.Perdida e\) \{ perdida = true; \}/.test(nuvem) && /setInvalidatedByBiometricEnrollment\(true\)/.test(forte), 'digital nova: a tela fica sabendo');
  ok((nuvem.match(/\.chave\(\)/g) || []).length === 1 && /private Cloudflare cf\(\) throws Exception \{ return new Cloudflare\(FIO, cofre\(tela\)\.chave\(\)\); \}/.test(nuvem), 'a chave só vai para as chamadas da Cloudflare');
  ok((nuvem.match(/https?:\/\//g) || []).length === 1 && nuvem.includes('CASA = "https://api.cloudflare.com/client/v4"') && nuvem.includes('setInstanceFollowRedirects(false)'), 'um endereço só, sem seguir desvio');
  ok(!codigo.some(([, t]) => /\bLog\.|printStackTrace|setWebContentsDebuggingEnabled/.test(t)), 'nada vai para o registro do Android');
  ok(/FLAG_SECURE/.test(nuvem) && /TYPE_TEXT_VARIATION_PASSWORD/.test(nuvem) && /IMPORTANT_FOR_AUTOFILL_NO/.test(nuvem) && /setSaveEnabled\(false\)/.test(nuvem) && !/newPlainText|getPrimaryClip\(/.test(nuvem), 'campos de senha protegidos');
  // o que muda algo passa por confirmar, no Java; voltar versão, duas vezes
  const caso = (a) => nuvem.split('case "' + a + '"')[1].split(/\n            (?:case "|default:)/)[0], conta = (t) => (t.match(/confirmar\(/g) || []).length;
  ok(conta(caso('nuvemEmailConsertar')) === 1 && conta(caso('nuvemCache')) === 1 && conta(caso('nuvemVoltar')) === 2 && conta(caso('cofreApagar')) === 1, 'confirmações no Java');
  ok((nuvem.match(/x\.(consertar|limparCache|voltar)\(/g) || []).length === 3 && (nuvem.match(/\(\) -> mudar\(/g) || []).length === 5, 'mudança só depois de confirmar');
  // a página não vê chave nem senha, e recado não vira ação
  const pagina = ler(path.join(__dirname, '../web/nuvem.js'));
  ok(!/type: 'password'|innerHTML|insertAdjacent|eval\(/.test(pagina) && !/api\.cloudflare\.com/.test(pagina), 'a página não pede senha nem fala com a Cloudflare');
  const html = ler(path.join(__dirname, '../web/index.html')), tela = ler(path.join(J, 'MainActivity.java'));
  ok(/default-src 'none'/.test(html) && !/connect-src|frame-src/.test(html) && /shouldOverrideUrlLoading\(WebView v, WebResourceRequest r\) \{ return true; \}/.test(tela) && (tela.match(/loadUrl\(/g) || []).length === 1, 'só a página do app tem a ponte');
  // a senha da trava é digitada no Android e só sai para a caixa, depois da digital
  const lib = nuvem.split('private void liberar(')[1].split('/** A chave costuma')[0]; ok(/digital\.pedir\([\s\S]*Rede\.pedir\(tela, "PUT", "\/trava"/.test(lib) && (lib.match(/new String\(x\[0\]\)/g) || []).length === 2 && /caminho\.contains\("chave"\) \|\| caminho\.contains\("trava"\)\) && !metodo\.equals\("DELETE"\)/.test(tela), 'ligar a trava só com senha e digital');
  ok(/"Procuração completa: com esta senha, a Muse fala por você[^"]*qualquer coisa no repositório[^"]*sem ninguém olhando/.test(lib) && /"Consertar e compilar: com esta senha[^"]*mudar o código[^"]*sem ninguém olhando/.test(lib) && /permite \+ "Crie/.test(lib) && /nos\(tela, "A Muse pode pedir "\) \+ oque/.test(lib) && /alcance\.matches\("compilar\|consertar\|procuracao"\)/.test(caso('travaLigar')), 'o alcance é dito na janela da senha e na digital');
  // a senha mestra: só na janela do Android, sempre com digital, e a rota comum da página não chega nela
  const mes = nuvem.split('private void comMestra(')[1].split('private void liberar(')[0]; ok(/^[^;]*digital\.pedir\(titulo, \(\) -> correr/.test(mes) && /finally \{ for \(char\[\] y : x\) Arrays\.fill/.test(mes) && /caminho\.contains\("mestra"\)/.test(tela) && /comMestra\(/.test(caso('mestraAprovar')) && /oque\.equals\("aprovar"\) && a\.optBoolean\("critico"\)/.test(tela) && !/getString\("(mestra|senha|nova|atual)"\)/.test(nuvem + tela), 'senha mestra: só na janela do Android, com digital');
  const man = ler(path.join(app, 'AndroidManifest.xml')), copia = ler(path.join(app, 'res/xml/copia.xml')); ok(/allowBackup="false"/.test(man) && /dataExtractionRules="@xml\/copia"/.test(man) && (copia.match(/path="nuvem\.xml"/g) || []).length === 2, 'fora de cópia e de transferência');
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'nuvem-'));
  try {
    const jc = spawnSync('javac', ['-encoding', 'UTF-8', '-d', tmp, ...fs.readdirSync(path.join(__dirname, 'json/org/json')).map((f) => path.join(__dirname, 'json/org/json', f)), path.join(J, 'CofreSenha.java'), path.join(J, 'Cloudflare.java'), path.join(J, 'CaixaNova.java'), path.join(__dirname, 'NuvemTeste.java')], { encoding: 'utf8' });
    if (jc.error) { console.log('Sem Java: o cofre e a Cloudflare simulada não foram conferidos.'); return n; }
    ok(jc.status === 0, 'compila: ' + jc.stderr); const j = spawnSync('java', ['-Dstdout.encoding=UTF-8', '-cp', tmp, 'br.caixameninas.app.NuvemTeste'], { encoding: 'utf8' }); ok(j.status === 0, j.stdout + j.stderr); console.log(j.stdout.trim());
  } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
  return n;
}
module.exports = testar;
if (require.main === module) { try { console.log('Proteções do cofre: ' + testar() + ' conferências, tudo certo.'); } catch (e) { console.log('FALHOU: ' + e.message); process.exit(1); } }
