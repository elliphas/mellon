// Ânima: o computador usando o conector do celular. Carregado depois de todas as partes do conector.
// O que cada aparelho pode fazer na caixa do servidor está em conector.js (cnCel, cnCelPode). Aqui ficam a ligação e a tela, que só existe no computador.
//
// Dois jeitos de ligar:
//   Pelo celular ligado (remoto.js): o endereço e a chave das fichas vêm cifrados, depois do sim no celular. O código de 9 números do vínculo
//   é curto demais para proteger um segredo, e pelo Wi-Fi as mensagens vão sem cifra; por isso cada pedido troca chaves novas (ECDH), e a pessoa
//   confere nos dois lados um número de 6 algarismos tirado delas. O computador se compromete com a chave dele antes de ver a do celular:
//   quem estivesse no meio não teria como procurar uma que desse o mesmo número.
//   Colando o endereço, com a senha das fichas digitada aqui.
// O endereço e a senha nunca são falados, mostrados, postos em mensagem de erro nem em relatório. Os campos são de senha e se esvaziam depois do uso.
// Ficam em anima.conectorCelular, fora da cópia de segurança. O conector deste computador fica parado, inteiro, e volta em Voltar ao conector deste computador.
'use strict';

const cxNumero = (n) => n.slice(0, 3) + ' ' + n.slice(3);
const cxHex = (b) => Array.from(new Uint8Array(b), (x) => x.toString(16).padStart(2, '0')).join('');
const cxResumo = (t) => crypto.subtle.digest('SHA-256', new TextEncoder().encode(t));
const cxPar = () => crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, false, ['deriveBits']);
const cxPublica = async (par) => cofreB64(await crypto.subtle.exportKey('raw', par.publicKey));
/** A chave da entrega e o número para conferir, iguais nos dois lados. */
async function cxCombinar(par, dele, id, pubPc, pubCel) {
  const outra = await crypto.subtle.importKey('raw', cofreDeB64(dele), { name: 'ECDH', namedCurve: 'P-256' }, false, []);
  const junto = cxHex(await crypto.subtle.deriveBits({ name: 'ECDH', public: outra }, par.privateKey, 256)), base = '|' + id + '|' + pubPc + '|' + pubCel;
  const n = new DataView(await cxResumo('anima-numero' + base)).getUint32(0) % 1000000;
  return { k: cofreB64(await cxResumo('anima-entrega|' + junto + base)), numero: String(n).padStart(6, '0') };
}

// ---------------------------------------------------------------- a conversa pelo vínculo
const CX_ESPERA = 120000;
let cxVez = null; // no computador: {id, par, pub, k, relogio}; no celular: {id, par, pub, promessa}
const cxMandar = (o) => window.PAR.mandar(Object.assign({ t: 'conector' }, o));
function cxFim(texto) {
  if (!cxVez) return;
  clearTimeout(cxVez.relogio); cxVez = null;
  $('cx-numero').textContent = '';
  if (texto) falar(texto, true);
}
/** O que chegou do outro aparelho. */
window.cxChegou = async (o) => {
  try { await (A.pc ? cxNoComputador(o) : cxNoCelular(o)); } catch (e) { if (A.pc) cxFim('Não consegui ligar: a conversa com o celular falhou. Tente de novo.'); else cxVez = null; }
};
async function cxNoComputador(o) {
  const v = cxVez;
  if (!v || o.id !== v.id) return;
  if (o.passo === 'nao') { cxFim(o.porque === 'ocupado' ? 'O celular está com outra pergunta aberta. Responda lá e peça de novo.' : 'O celular não permitiu. Nada mudou.'); return; }
  if (o.passo === 'chave' && !v.k) {
    const c = await cxCombinar(v.par, o.pub, v.id, v.pub, o.pub);
    if (cxVez !== v) return;
    v.k = c.k;
    $('cx-numero').textContent = 'Número para conferir no celular: ' + cxNumero(c.numero) + '.';
    cxMandar({ passo: 'abre', id: v.id, pub: v.pub });
    falar('Confira no celular o número ' + cxNumero(c.numero) + '. Se for o mesmo, permita lá.', true);
    return;
  }
  if (o.passo === 'entrega' && v.k) {
    const d = await cofreDecifrar(v.k, o.cif);
    if (cxVez !== v) return;
    cxFim();
    await cxLigar(d.chave, { sal: d.sal, k: d.k });
  }
}
async function cxNoCelular(o) {
  if (o.passo === 'pede') {
    if (dialogoAberto) { cxMandar({ passo: 'nao', id: o.id, porque: 'ocupado' }); return; }
    const par = await cxPar(), pub = await cxPublica(par);
    cxVez = { id: o.id, par, pub, promessa: o.promessa };
    cxMandar({ passo: 'chave', id: o.id, pub });
    return;
  }
  const v = cxVez;
  if (o.passo !== 'abre' || !v || o.id !== v.id) return;
  cxVez = null; // cada pedido serve uma vez
  if (cxHex(await cxResumo(o.pub)) !== v.promessa || dialogoAberto) { cxMandar({ passo: 'nao', id: v.id, porque: dialogoAberto ? 'ocupado' : '' }); return; }
  const c = await cxCombinar(v.par, o.pub, v.id, o.pub, v.pub), cofre = fcCofre();
  const sim = await perguntar('O computador pediu para usar o conector do Claude deste celular. No computador aparece o número ' + cxNumero(c.numero) + '? Só permita se for o mesmo. Ele poderá mandar consultas para revisão e ler as que o Claude criar' + (cofre ? ', com a senha das fichas já aberta para ele' : '') + '. Para tirar esse acesso depois, volte no computador ao conector dele ou, aqui, use Trocar o endereço.', { sim: 'Permitir', nao: 'Não permitir' });
  if (!sim) { cxMandar({ passo: 'nao', id: v.id }); falar('Não permiti.', true); return; }
  cxMandar({ passo: 'entrega', id: v.id, cif: await cofreCifrar(c.k, { chave: cnChave(), sal: cofre ? cofre.sal : '', k: cofre ? cofre.k : '' }) });
  falar('Permitido. O computador avisa quando terminar.', true);
}

// ---------------------------------------------------------------- ligar e voltar
const cxOcupado = () => fcOcupado || cnOcupado || cnMandandoBaralho;
/** Passa a usar a chave do celular. senha: texto digitado; ou {sal, k}, vindos do celular. */
async function cxLigar(chave, senha) {
  if (cxOcupado()) { falar('Ainda estou mandando ou buscando. Espere terminar e tente de novo.', true); return false; }
  if (!/^[a-f0-9]{64}$/.test(chave || '') || chave === cnMinhaChave()) { falar('Esse é o endereço do conector deste computador. Copie o do celular.', true); return false; }
  try {
    const e = await cnPedirCom(chave, 'GET', '/api/cofre');
    let sal = '', k = '';
    if (e.existe) {
      if (typeof senha === 'string') {
        if (!senha) { falar('O celular tem senha das fichas. Escreva a senha aqui também.', true); $('cx-senha').focus(); return false; }
        if (!e.sal) { falar('O servidor do conector ainda não sabe conferir a senha digitada aqui. Use Pedir ao celular.', true); $('cx-pedir').focus(); return false; }
        sal = e.sal; k = await cofreDerivar(senha, sal);
      } else { sal = senha.sal; k = senha.k; }
      if (k && !(await cxConfere(chave, k))) {
        if (typeof senha === 'string') { falar('A senha não é essa. Nada mudou.', true); $('cx-senha').focus(); return false; }
        sal = k = ''; // a do celular já não vale lá: a tela pede a certa
      }
    } else if (typeof senha === 'string' && !(await perguntar('O endereço responde, mas não há senha das fichas nele. Se no celular há senha, o endereço está errado ou foi trocado. Usar mesmo assim?', { sim: 'Usar' }))) return false;
    if (!(await cxSoltarLoja())) return false;
    guardar(CN_CEL, { chave, marca: cxHex(crypto.getRandomValues(new Uint8Array(2))), sal: sal || undefined, k: k || undefined, zerado: e.zerado });
    localStorage.removeItem(CN_CEL_ENV); fcUltimo = null;
    cxDesenhar();
    if (telaAtual === 'claude-celular') $('tela-claude-celular').querySelector('h2').focus();
    falar('Pronto. Este computador usa o conector do celular.' + (e.existe && !k ? ' Falta a senha das fichas: escreva nesta tela.' : ' Para testar, abra uma consulta e use Revisar com o Claude.'), true);
    return true;
  } catch (e) { falar('Não liguei: ' + fcErro(e) + '. Nada mudou.', true); return false; }
}
const cxConfere = (chave, k) => cnPedirCom(chave, 'POST', '/api/cofre/tempo', { k }).then(() => true, (x) => { if (x.status === 403) return false; throw x; });
/** O que é da loja não pode ficar valendo no conector antigo sem ninguém para revogar. */
async function cxSoltarLoja() {
  if (!CF_FUNCOES.some((f) => cfDaLoja(f.id) && fnLigada(f.id)) && !LC_ENVIOS.some((e) => guardado(e.foi, null)) && !guardado(LC_CRED, null) && !guardado(LC_LER, null)) return true;
  if (!(await perguntar('A loja está ligada ao Claude pelo conector deste computador. Para usar o do celular, isso é desligado, e os pedidos saem do conector daqui. Continuar?', { sim: 'Desligar e continuar' }))) return false;
  fnLojaDesligar();
  await fnSincronizar(); await lcSincronizar(true);
  return true;
}
async function cxVoltar() {
  if (cxOcupado()) { falar('Ainda estou mandando ou buscando. Espere terminar.', true); return; }
  if (!(await perguntar('Voltar ao conector deste computador? As consultas que ele mandou para revisão saem do conector do celular, e revisão que você ainda não buscou se perde. Aqui e no celular, o resto continua.', { sim: 'Voltar' }))) return;
  let falhou = 0;
  for (const id of Object.keys(cnEnviadas())) try { await cnChamar('DELETE', id); cnGuardarEnvio(id, null); } catch (e) { falhou++; }
  [CN_CEL, CN_CEL_ENV].forEach((x) => localStorage.removeItem(x)); cnCelMeus.clear(); fcUltimo = null;
  cxDesenhar(); $('tela-claude-celular').querySelector('h2').focus();
  falar('Voltei ao conector deste computador, com o que ele já tinha.' + (falhou ? ' Não consegui tirar ' + csPlural(falhou, 'consulta', 'consultas') + ' do conector do celular; em 30 dias saem sozinhas.' : ''), true);
  fnSincronizar().catch(() => {});
}

// ---------------------------------------------------------------- as telas
/** Mostra ou esconde, em todas as telas, o que muda quando o conector é o do celular. */
function cxDesenhar() {
  const c = cnCel();
  document.querySelectorAll('[data-so-pc]').forEach((e) => { e.hidden = !A.pc; });
  document.querySelectorAll('[data-cel-com]').forEach((e) => { e.hidden = !c; });
  document.querySelectorAll('[data-cel-sem]').forEach((e) => { e.hidden = !!c; });
  $('cx-sem').hidden = !!c; $('cx-com').hidden = !c; $('cx-falta').hidden = !c || !!c.k;
  $('cx-estado').textContent = !c ? 'Este computador usa o próprio conector.' : 'Este computador usa o conector do celular.' + (c.k ? '' : ' Sem a senha das fichas, as consultas não vão nem chegam, a não ser que o celular também não tenha senha.');
}
const cxEsquecer = () => ['cx-endereco', 'cx-senha', 'cx-senha2'].forEach((i) => { $(i).value = ''; });
PREPARAR['claude-celular'] = async () => {
  cxEsquecer();
  cxDesenhar();
  if (cnCel()) try { await fcGarantir(); } catch (e) { /* diz ao buscar ou mandar */ }
  cxDesenhar();
};
$('b-claude-celular').onclick = () => ir('claude-celular');
$('cx-pedir').onclick = async () => {
  if (!window.PAR || !window.PAR.ligado()) { ir('remoto'); falar('Primeiro ligue o celular, com o código desta tela. Depois volte e peça de novo.', true); return; }
  if (cxVez) { falar('Já pedi. Responda no celular.', true); return; }
  const par = await cxPar(), pub = await cxPublica(par), id = cxHex(crypto.getRandomValues(new Uint8Array(8)));
  cxVez = { id, par, pub, relogio: setTimeout(() => cxFim('O celular não respondeu. Confira se o Ânima está aberto e atualizado nele, e peça de novo.'), CX_ESPERA) };
  cxMandar({ passo: 'pede', id, promessa: cxHex(await cxResumo(pub)) });
  falar('Pedi ao celular.');
};
let cxFazendo = false; // sem desativar o botão: isso tiraria o foco do leitor de tela
const cxBotao = (id, fazer) => { $(id).onclick = async () => { if (cxFazendo) return; cxFazendo = true; try { await fazer(); } finally { cxFazendo = false; } }; };
cxBotao('cx-ligar', async () => {
  const t = $('cx-endereco').value.trim(), i = t.lastIndexOf('/mcp/'), chave = i > 0 ? t.slice(i + 5).replace(/\/$/, '') : '';
  if (!t) { falar('Cole o endereço do conector do celular.', true); $('cx-endereco').focus(); return; }
  if (t.slice(0, i) !== SERVIDOR_CONECTOR || !/^[a-f0-9]{64}$/.test(chave)) { falar('Isso não é o endereço de um conector do Ânima. No celular, use Copiar o endereço do conector.', true); $('cx-endereco').value = ''; $('cx-endereco').focus(); return; }
  if (await cxLigar(chave, $('cx-senha').value)) { $('cx-endereco').value = ''; $('cx-senha').value = ''; }
});
cxBotao('cx-guardar', async () => {
  const s = $('cx-senha2').value, c = cnCel(), recusar = (t) => { falar(t, true); $('cx-senha2').focus(); };
  if (!s) { recusar('Escreva a senha criada no celular.'); return; }
  try {
    const e = await fcEstado();
    if (!e.existe) { recusar('O celular ainda não criou a senha. Crie lá, em Perfil e ajustes, Assistentes, Claude.'); return; }
    if (!e.sal) { recusar('O servidor do conector ainda não sabe conferir a senha digitada aqui. Volte ao conector deste computador e use Pedir ao celular.'); return; }
    const k = await cofreDerivar(s, e.sal);
    if (!(await cxConfere(c.chave, k))) { recusar('A senha não é essa. Nada mudou.'); return; }
    guardar(CN_CEL, Object.assign(cnCel(), { sal: e.sal, k })); $('cx-senha2').value = '';
    cxDesenhar(); $('tela-claude-celular').querySelector('h2').focus(); falar('Senha conferida e guardada neste computador.', true);
  } catch (x) { recusar('Não consegui conferir: ' + fcErro(x) + '.'); }
});
cxBotao('cx-voltar', cxVoltar);
cxDesenhar();
