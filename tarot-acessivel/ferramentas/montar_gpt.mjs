// Monta web/conector-gpt.js a partir de web/conector-muse.js: node tarot-acessivel/ferramentas/montar_gpt.mjs [--conferir]
// A caixa do ChatGPT é a da Muse com outro nome, outra chave e sem a loja. Rode depois de mudar conector-muse.js. Se um trecho mudar de formato, para e diz qual.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const WEB = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'web'), ler = (n) => fs.readFileSync(path.join(WEB, n), 'utf8');
let s = ler('conector-muse.js');
const um = (t) => { if (s.split(t).length !== 2) throw new Error('conector-muse.js mudou: não achei, ou achei mais de uma vez: ' + t); return s.indexOf(t); };
const troca = (de, para) => { um(de); s = s.split(de).join(para); };
/** Troca do começo de um trecho até o começo do outro. */
const corta = (de, ate, para) => { const a = um(de), b = s.indexOf(ate, a); if (b < 0) throw new Error('conector-muse.js mudou: não achei o fim: ' + ate); s = s.slice(0, a) + para + s.slice(b); };

// ---- o que a caixa do ChatGPT não tem: a loja e a ponte antiga
s = s.slice(um("'use strict';"));
corta('// ---------------------------------------------------------------- a loja\n', '// ---------------------------------------------------------------- buscar o que ela pediu', '// a loja não entra nesta caixa: quem compra aceitou, na página, um texto que não fala do ChatGPT\nconst muLojaVai = () => false, muRevogarNaLoja = async () => {}, muMandarLoja = async () => {}, muLojaDesligar = () => {};\n\n');
corta('/** Com Todas ligada, quem é da loja', '/** Guarda o que se sabe do aceite', `/** Com Todas ligada, quem é da loja fica de fora: o texto que a pessoa aceitou na página não fala do ChatGPT. */
const muSemAceite = (c) => !!muLer().semAceite[c.id] || Object.values(guardado(LJ_FICHAS, {})).some((v) => v.ficha === c.id);
const MU_LOJA_FORA = 'consulentes da loja, porque o texto que aceitaram na página não fala do ChatGPT';
/** Quem veio da loja não pode ser marcado: o texto que a pessoa aceitou na página não fala do ChatGPT. */
async function muFalta(c) {
  if (c.semClaude) return 'esta ficha está em Nunca mandar esta ficha';
  return Object.values(guardado(LJ_FICHAS, {})).some((v) => v.perfil === perfilId && v.ficha === c.id) ? 'esta pessoa é consulente da loja, e o texto que ela aceitou lá não fala do ChatGPT' : '';
}
`);
corta('/** Um botão só: se a consulta pode ir a mais', "$('cc-muse-tirar').onclick", '');
corta('/** O que cada permissão da chave antiga da ponte', 'const muLista', '');
troca(" $('mu-ponte').hidden = !guardado(PN_HA, false); $('mu-ponte-d').textContent = muPonteDiz();", ''); troca(" $('mu-endereco').checked = !!c.noEndereco;", ''); troca(" pnVer().then(() => { if (telaAtual === 'muse') muDesenhar(); });", '');
corta("muBotao('mu-ponte-apagar'", '// ---------------------------------------------------------------- o que a Muse pode fazer', '');
corta('async function muPermitir(id) {', "PREPARAR['muse-funcoes']", "const muPermitir = async (id) => id === 'importar' && impPermitir('muse');\n");
troca(" Ela é uma só: vale também no Claude.'", " Ela é uma só: vale também no Claude e na Musa.'");
// ---- a chave: o ChatGPT não tem onde pôr a chave à parte, então ela vai no endereço
corta('async function muPorChave() {', 'async function muLigarCaixa', "async function muPorChave() { $('mu-chave').value = SERVIDOR_CONECTOR + '/muse/mcp/' + await muChaveDela(); $('mu-chave-caixa').hidden = false; }\n");
troca('await muLigarCaixa(false); muMudar((c) => { c.ativa = true; c.desde = Date.now(); c.noEndereco = false;', 'await muLigarCaixa(true); muMudar((c) => { c.ativa = true; c.desde = Date.now(); c.noEndereco = true;');
troca("return 'Caixa criada. A chave está na tela. Copie e cole só na tela segura da Muse, a que pede chaves.';", "return 'Caixa criada. O endereço está na tela. Copie e cole no ChatGPT, no campo Server URL.';"); troca("return 'A chave está na tela. Ela some ao sair daqui.';", "return 'O endereço está na tela. Ele some ao sair daqui.';");
corta("$('mu-copiar').onclick", "$('mu-pronto').onclick", "$('mu-copiar').onclick = () => falar($('mu-chave').value && A.copiarTexto($('mu-chave').value) ? 'Endereço copiado. É secreto: quem tiver entra na caixa. Cole só no ChatGPT.' : 'Não consegui copiar.', true);\n$('mu-abrir').onclick = () => { if (A.abrirNavegador) A.abrirNavegador('https://chatgpt.com/plugins'); else window.open('https://chatgpt.com/plugins', '_blank', 'noopener'); };\n");
corta("$('mu-endereco').onchange", '/** Se esta senha é a do Claude. */', '');
// ---- a senha: diferente das outras duas
troca("\n  if (await gpIgualADela(s)) return 'Esta é a senha do ChatGPT. A da Muse precisa ser outra. Nada mudou.';", '');
corta('/** Se esta senha é a do Claude. */', '/** E o contrário', '');
troca('/** E o contrário, para Trocar a senha do Claude. */', '/** Para as outras duas senhas não serem a mesma. */');
troca('Precisa ser diferente da senha do Claude.', 'Precisa ser diferente das senhas do Claude e da Musa.');
troca("if (await muIgualAoClaude(s)) return 'Esta é a senha do Claude. A da Muse precisa ser outra. Nada mudou.';", "if (await MUSA_igualAoClaude(s) || await MUSA_igualADela(s)) return 'Esta senha já é a do Claude ou a da Musa. A do ChatGPT precisa ser outra. Nada mudou.';");

// ---- os nomes do código
s = s.replace(/\bmu([A-Z]\w*)/g, 'gp$1').replace(/\bMU_/g, 'GP_').replace(/\b(m)([uf])-/g, (_, m, x) => (x === 'u' ? 'gp-' : 'gf-')).replace(/\b(cn|cc|bd|b)-muse\b/g, '$1-gpt').replace(/'muse-funcoes'/g, "'gpt-funcoes'").replace(/tela-muse/g, 'tela-gpt').replace(/PREPARAR\.muse\b/g, 'PREPARAR.gpt')
  .replace(/'muse'/g, "'gpt'").replace(/\bmuse: true/g, 'gpt: true').replace(/muse_/g, 'gpt_').replace(/'muse:'/g, "'gpt:'").replace(/\/muse\//g, '/gpt/').replace(/\/api\/muse/g, '/api/gpt').replace(/AntesMuse/g, 'AntesGpt').replace(/conectorMuse/g, 'conectorGpt').replace(/\bcfDaMuse\b/g, 'cfDoGpt').replace(/\bCF_DA_MUSE\b/g, 'CF_DO_GPT');
// ---- as palavras: a mesma conta que o servidor usa (funcoes-dados.js), e os pronomes
const cfComoGpt = new Function(/const cfComoGpt = [\s\S]*?;\n(?=const cfDoGpt)/.exec(ler('funcoes-dados.js'))[0] + 'return cfComoGpt;')();
s = cfComoGpt(s);
const PRONOMES = [['O que ela já leu', 'O que ele já leu'], ['Peça a ela', 'Peça a ele'], ['O que ela ler', 'O que ele ler'], ['os baralhos, os pedidos da loja e o que ela pediu', 'os baralhos e o que ele pediu'], ['pedido dela', 'pedido dele'], ['o que ela pediu', 'o que ele pediu'], ['o que ela mudou', 'o que ele mudou']];
for (const [de, para] of PRONOMES) { if (!s.includes(de)) throw new Error('não achei: ' + de); s = s.split(de).join(para); }
s = s.replace(/\bMUSA_igual/g, 'muIgual').replace(/\bMusa\b/g, 'Muse');
const sobra = s.split('\n').flatMap((l, i) => (/Muse|\bmuse\b|\bmu[A-Z]\w*|\bMU_/.test(l.replace(/muIgual\w+|Claude ou a da Muse|do Claude e da Muse|no Claude e na Muse/g, '')) ? [i + 1 + ': ' + l.slice(0, 160)] : [])); if (sobra.length) throw new Error('sobrou Muse:\n' + sobra.join('\n'));
s = '// Feito por ferramentas/montar_gpt.mjs a partir de conector-muse.js. Não editar: mude lá e rode o montador.\n// Ânima: a caixa do ChatGPT no conector. É outra caixa, com chave, senha, funções, envios e registro só dela. Tudo nasce desligado, e a loja não entra.\n' + s;
const f = path.join(WEB, 'conector-gpt.js'); let havia = ''; try { havia = fs.readFileSync(f, 'utf8'); } catch (e) { /* primeira vez */ }
if (process.argv.includes('--conferir')) { console.log(havia === s ? 'conector-gpt.js em dia.' : 'conector-gpt.js fora de dia. Rode montar_gpt.mjs.'); process.exit(havia === s ? 0 : 1); }
fs.writeFileSync(f, s); console.log('conector-gpt.js: ' + s.split('\n').length + ' linhas');
