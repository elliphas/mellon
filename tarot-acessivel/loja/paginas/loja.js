'use strict';
// A página de entrada da loja: preços, regras e o cadastro.
let loja = null;
const indicou = (new URLSearchParams(location.search).get('i') || '').replace(/[^a-f0-9]/g, '').slice(0, 10) || undefined;
async function abrir() {
  try { loja = PREVIA ? await buscarPrevia() : await chamar('GET', '/api/loja'); } catch (e) { $('nome').textContent = 'A loja não abriu'; $('apresentacao').textContent = e.message; return; }
  vestir(loja); document.title = loja.nome; $('nome').textContent = loja.nome;
  if (lembrada() && !PREVIA) { $('ja').hidden = false; $('ja-abrir').href = linkDe(lembrada()); }
  if (!loja.pronta) { $('apresentacao').textContent = 'A loja ainda não está aberta. Volte em breve.'; return; }
  $('apresentacao').textContent = loja.apresentacao;
  if (loja.pausada) { $('pausa').hidden = false; $('pausa').textContent = 'A loja está em pausa e não recebe compras nem pedidos novos. ' + (loja.avisoPausa || ''); $('criar').hidden = true; }
  else if (loja.cheia) { $('pausa').hidden = false; $('pausa').textContent = 'Os pedidos de hoje já se esgotaram. Você pode criar a sua página e comprar créditos. Amanhã os pedidos abrem de novo.'; }
  $('brinde').hidden = !loja.brinde; $('brinde').textContent = falarBrinde(loja.brinde);
  $('indicada').hidden = !(indicou && loja.indicacao && loja.indicacao.indicado); if (!$('indicada').hidden) $('indicada').textContent = 'Você veio por indicação. Na sua primeira compra confirmada, ganha ' + creditos(loja.indicacao.indicado) + '.';
  $('s-depoimentos').hidden = !loja.depoimentos.length;
  $('depoimentos').replaceChildren(...loja.depoimentos.map((d) => el('li', { classe: 'cartao' }, el('p', { classe: 'solto' }, d.texto), el('p', { classe: 'suave' }, (d.nome || 'Sem nome, a pedido') + ', ' + dia(d.quando)))));
  $('pacotes').replaceChildren(...loja.pacotes.map((p) => el('li', { classe: 'cartao' }, el('h3', {}, p.nome), el('p', { classe: 'preco' }, reais(p.valor)), el('p', {}, creditos(p.creditos)))));
  const a = loja.avulso; if (a) $('pacotes').append(el('li', { classe: 'cartao' }, el('h3', {}, 'A quantidade que você quiser'), el('p', { classe: 'preco' }, reais(a.preco) + ' cada crédito'), el('p', {}, 'De ' + a.min + ' a ' + creditos(a.max) + '.'), a.faixas.length ? el('ul', { classe: 'lista' }, falarFaixas(a)) : null));
  $('sem-pacotes').hidden = loja.pacotes.length > 0 || !!a;
  $('servicos').replaceChildren(...loja.servicos.map((s) => el('li', { classe: 'cartao' }, icone(s), el('h3', {}, s.nome), flyer(s), el('p', { classe: 'preco' }, custo(s.preco)), el('p', {}, descDe(s)))));
  mostrarFaq(loja); mostrarRegras(loja); mostrarPrivacidade($('privacidade'), loja);
  $('corpo').hidden = false;
}
const errar = (campo, msg) => { $('erro').textContent = msg; $(campo).setAttribute('aria-invalid', 'true'); $(campo).focus(); falar(msg, true); };
let feito = null; // se a internet cair no meio, o mesmo cadastro é mandado de novo, sem criar dois
$('cadastro').addEventListener('submit', (ev) => {
  ev.preventDefault();
  trabalhar($('c-criar'), async () => {
    $('erro').textContent = ''; ['c-nome', 'c-data', 'c-hora', 'c-lugar', 'c-aceite'].forEach((i) => $(i).removeAttribute('aria-invalid'));
    const nome = $('c-nome').value.trim(), contato = $('c-contato').value.trim();
    if (nome.length < 2) return errar('c-nome', 'Escreva o seu nome completo.');
    const n = lerNascimento('c-', nome); if (n.erro) return errar(n.campo, n.erro);
    if (!$('c-aceite').checked) return errar('c-aceite', 'Para criar a página, marque que você concorda com o uso dos dados.');
    const chave = JSON.stringify([contato, n]); if (!feito || feito.chave !== chave) feito = Object.assign({ chave }, await seloCliente(nome, contato, loja.dono, n));
    if (PREVIA) throw new Error('Isto é só uma prévia. Nada foi mandado.');
    try { await chamar('POST', '/api/cadastro', Object.assign({ aceite: LJ_PRIVACIDADE }, Object.assign({ indicou }, feito.corpo))); } catch (e) { $('erro').textContent = e.message; throw e; }
    lembrar($('c-lembrar').checked ? feito.segredo : '');
    const link = linkDe(feito.segredo);
    $('p-link').value = link; $('p-abrir').href = link; $('p-mandar').hidden = !navigator.share;
    $('criar').hidden = true; $('pronta').hidden = false; $('t-pronta').focus();
  });
});
$('p-copiar').onclick = () => copiar($('p-link'), 'Link copiado. Guarde num lugar seguro.');
$('p-mandar').onclick = () => navigator.share({ title: 'A minha página', url: $('p-link').value }).catch(() => {});
abrir();
