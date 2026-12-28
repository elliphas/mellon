// Ânima: a ponte com a Muse, outra assistente de IA, dentro da loja. Carregado depois de loja.js. No servidor: loja/ponte.mjs; para ela ler: loja/PONTE.md.
//
// Regras:
//   Desligada de fábrica. Ao ligar, a Muse só lê números somados da loja. Cada outra permissão se liga à parte, com pergunta que diz o risco: relatos, aqui; ajustes, pedidos, rascunhos e publicar, em loja-muse.js.
//   O par de chaves que abre relatos e pedidos nasce aqui (PN_PAR, fora da cópia). A particular vai para a loja trancada com a chave da ponte: só com ela o servidor abre um relato. Trocar a chave mantém o par, e os relatos à espera continuam legíveis; revogar o apaga.
//   A chave nasce aqui, aparece uma vez e não fica guardada: some ao sair da tela. Para a loja vai só o resumo dela.
//   Não tem nada a ver com o conector do Claude: outra chave, outro endereço, outra permissão.
//   A caixa da Muse no conector (conector-muse.js) faz tudo o que a ponte faz, com a chave dela. A ponte continua para quem quiser, e esta tela diz quando dá para desligar.
'use strict';

const pn = { dados: null, tudo: false }, PN_AREAS = ['gestao', 'relatos', 'apresentacao', 'pedidos', 'rascunhos', 'publicar'];
const PN_MOSTRA = 20, PN_PAR = 'anima.lojaPontePar', PN_HA = 'anima.lojaPonte'; // só a marca de que há uma chave na loja, nunca a chave
const pnPedir = async (metodo, corpo) => { try { return await ljPedir(metodo, '/ponte', corpo); } catch (e) { throw e.status === 404 ? Object.assign(new Error('A loja que está no ar ainda não tem a ponte. É preciso publicar a loja nova antes.'), { status: 404 }) : e; } };
/** A chave some da tela. Chamada também por ir (app.js), ao sair daqui. */
function pnEsquecer() { $('pn-chave').value = ''; $('pn-chave-caixa').hidden = true; }
/** O que continua valendo sem a ponte. */
const pnResta = () => (muAtiva() ? ' A caixa da Muse, no conector, continua como estava.' : '');
const pnTitulo = () => document.querySelector('#tela-loja-ponte h2').focus();

function pnMostrar() {
  const d = pn.dados; $('pn-painel').hidden = !d; if (!d) return;
  if (d.chave) guardar(PN_HA, true); else localStorage.removeItem(PN_HA);
  $('pn-estado').textContent = !d.chave ? 'A ponte está desligada e não há chave da ponte.' : (d.ligada ? 'A ponte está ligada.' : 'A ponte está desligada. A chave continua guardada, mas não abre nada.') + ' Chave da ponte criada em ' + ljQuando(d.criada) + '.';
  $('pn-criar').textContent = d.chave ? 'Trocar a chave da ponte' : 'Criar a chave da ponte e ligar';
  $('pn-caixa').textContent = !muAtiva() ? '' : d.chave && d.ligada ? 'A caixa da Muse também está ligada, e faz tudo o que a ponte faz. Se ela já funciona, toque em Desligar a ponte: a caixa continua igual.' : 'A caixa da Muse está ligada, e faz tudo o que a ponte faz. Você não precisa da ponte.';
  $('pn-ligar').hidden = $('pn-revogar').hidden = $('pn-areas').hidden = !d.chave; $('pn-ligar').textContent = d.ligada ? 'Desligar a ponte' : 'Ligar a ponte';
  PN_AREAS.forEach((a) => { $('pn-' + a).checked = d.areas.includes(a); });
  $('pn-velha').textContent = d.relatos ? '' : 'Para ligar relatos ou pedidos, antes toque em Trocar a chave da ponte: a que está valendo é antiga e não abre textos.'; $('pn-velha').hidden = d.relatos;
  const r = pn.tudo ? d.registro : d.registro.slice(0, PN_MOSTRA);
  ljPor('pn-registro', [
    r.length ? ljLista(r.map((x) => ljQuando(x.quando) + ': ' + x.acao + ', ' + x.resultado + (x.n > 1 ? ', ' + (x.n >= 100 ? '100 vezes ou mais' : x.n + ' vezes') + ' em uma hora' : '') + '.')) : ljP('Nada ainda.'),
    d.registro.length > r.length && ljBotao('Mostrar o registro inteiro', () => { pn.tudo = true; pnMostrar(); falar(csPlural(d.registro.length, 'linha', 'linhas') + ' no registro.'); })
  ]);
}
async function pnMudar(corpo) { pn.dados = await pnPedir('POST', corpo); pnMostrar(); }

PREPARAR['loja-ponte'] = () => {
  if (!ljEu()) { ir('loja', true); return; }
  pnEsquecer(); pn.tudo = false;
  if (window.__lojaParada) { pnMostrar(); return; }
  pn.dados = null; pnMostrar(); $('pn-estado').textContent = 'Buscando.';
  pnPedir('GET').then((d) => { pn.dados = d; pnMostrar(); }).catch((e) => { if (telaAtual === 'loja-ponte') { $('pn-estado').textContent = e.message; falar(e.message, true); } });
};
$('la-ponte').onclick = () => ir('loja-ponte');
ljTravar('pn-atualizar', async () => { falar('Buscando.'); pn.dados = await pnPedir('GET'); pnMostrar(); falar($('pn-estado').textContent); });
ljTravar('pn-criar', async () => {
  const troca = pn.dados.chave;
  if (!(await perguntar(troca ? 'Trocar a chave da ponte? A antiga para de valer na hora, e a Muse só volta a ler pela ponte com a nova.' : 'Criar a chave da ponte e ligar? A Muse, que é da Meta, passa a ler os números da loja. Nada de cliente vai.', { sim: troca ? 'Trocar' : 'Criar e ligar' }))) return;
  const chave = 'ponte_' + seloSorte(32);
  const par = guardado(PN_PAR, null) || await seloPar(); guardar(PN_PAR, par);
  pnEsquecer(); await pnMudar({ fazer: 'chave', resumo: seloHex(await seloResumo('loja-ponte:' + chave)), pub: par.pub, priv: await cofreCifrar(cofreB64(await seloResumo('loja-ponte-selo:' + chave)), par.priv) });
  if (telaAtual !== 'loja-ponte') { falar('A chave foi criada, mas você saiu da tela antes de ela aparecer. Volte e toque em Trocar a chave da ponte.', true); return; }
  $('pn-chave').value = chave; $('pn-chave-caixa').hidden = false; $('pn-copiar').focus();
  falar((troca ? 'Chave trocada.' : 'Chave criada, ponte ligada.') + ' Copie agora: ela só aparece esta vez.');
});
$('pn-copiar').onclick = async () => {
  const c = $('pn-chave').value; let foi = false;
  try { foi = !!(A.copiarTexto && A.copiarTexto(c)); if (!foi) { await navigator.clipboard.writeText(c); foi = true; } } catch (e) { /* cai no aviso */ }
  if (!foi) { $('pn-chave').focus(); $('pn-chave').select(); }
  falar(foi ? 'Chave da ponte copiada. Cole só na tela segura da Muse, nunca na conversa.' : 'Não consegui copiar. A chave está selecionada no campo: copie por lá.', true);
};
$('pn-pronto').onclick = () => { pnEsquecer(); pnTitulo(); falar('A chave saiu da tela. Se perder, é só trocar.'); };
ljTravar('pn-ligar', async () => { const l = !pn.dados.ligada; await pnMudar({ fazer: l ? 'ligar' : 'desligar' }); await ljAtualizar().catch(() => {}); falar(l ? 'Ponte ligada.' : 'Ponte desligada. A Muse não lê mais nada por ela.' + pnResta()); });
ljTravar('pn-revogar', async () => {
  if (!(await perguntar('Revogar a chave da ponte? Ela para de valer para sempre, e a ponte desliga. Para voltar, crie outra.', { sim: 'Revogar' }))) return;
  pnEsquecer(); await pnMudar({ fazer: 'revogar' }); if (!muCfg().ler) localStorage.removeItem(PN_PAR); pnTitulo(); falar('Chave da ponte revogada. A Muse não lê mais nada por ela.' + pnResta());
});
/** Uma permissão da chave. antes: o que perguntar ao ligar. depois: o que fazer ao ligar; devolve o que mais dizer. */
function pnPermissao(area, antes, ligou, desligou, depois) {
  const c = $('pn-' + area);
  c.onchange = async () => {
    const quer = c.checked;
    if (lj.indo) { c.checked = !quer; falar('Espere terminar o que está em andamento.', true); return; }
    lj.indo = true;
    try {
      if (quer && antes && !(await perguntar(antes, { sim: 'Permitir' }))) { c.checked = false; c.focus(); return; }
      await pnMudar({ fazer: 'areas', areas: pn.dados.areas.filter((a) => a !== area).concat(quer ? [area] : []) });
      let mais = ''; if (quer && depois) try { mais = ' ' + await depois(); } catch (e) { mais = ' Mas não consegui mandar agora: ' + e.message + ' Vai quando a loja atualizar.'; } else await ljAtualizar().catch(() => {});
      falar((quer ? ligou : desligou) + mais);
    } catch (e) { c.checked = pn.dados.areas.includes(area); falar(e.message, true); } finally { lj.indo = false; }
  };
}
pnPermissao('gestao', '', 'A Muse pode ler os números da loja.', 'A Muse não pode ler os números da loja.');
pnPermissao('relatos', 'Deixar a Muse, que é da Meta, ler os relatos novos de problemas? Vai o que a pessoa escreveu, com contato, link, código e data tapados. A página avisa a pessoa antes de enviar. Os relatos que já chegaram não vão.', 'A Muse pode ler os relatos novos.', 'A Muse não pode mais ler os relatos.');
/** Ao tirar a loja deste aparelho: sem ele, ninguém poderia desligar a ponte. Loja antiga, sem ponte (404), e loja que já é de outro aparelho (401, a chave caiu lá) não atrapalham; sem internet, só se há chave. */
async function pnLargar() { try { await pnPedir('POST', { fazer: 'revogar' }); } catch (e) { if (![401, 404].includes(e.status) && guardado(PN_HA, false)) throw e; } localStorage.removeItem(PN_HA); localStorage.removeItem(PN_PAR); pn.dados = null; pnEsquecer(); }
