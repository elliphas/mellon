'use strict';
// O que as duas páginas da loja usam. Texto de gente entra sempre por textContent: nada vira HTML.
const $ = (id) => document.getElementById(id);
function el(tag, dados, ...filhos) {
  const e = document.createElement(tag);
  Object.entries(dados || {}).forEach(([k, v]) => { if (v === undefined || v === null || v === false) return; if (k === 'classe') e.className = v; else if (k === 'ao') e.addEventListener('click', v); else e.setAttribute(k, v === true ? '' : v); });
  filhos.flat().forEach((f) => { if (f !== null && f !== undefined && f !== false) e.append(f); });
  return e;
}
let faixaRelogio = 0;
function falar(t, urgente) {
  const r = $(urgente ? 'alerta' : 'fala');
  r.textContent = ''; setTimeout(() => { r.textContent = t; }, 60); setTimeout(() => { if (r.textContent === t) r.textContent = ''; }, 3000 + t.length * 60);
  $('faixa').textContent = t; $('faixa').hidden = false; clearTimeout(faixaRelogio); faixaRelogio = setTimeout(() => { $('faixa').hidden = true; }, 3000 + t.length * 45);
}
const reais = (c) => { const [i, d] = (c / 100).toFixed(2).split('.'); return 'R$ ' + i.replace(/\B(?=(\d{3})+$)/g, '.') + ',' + d; };
const creditos = (n) => n + (Math.abs(n) === 1 ? ' crédito' : ' créditos');
const custo = (n) => (n ? creditos(n) : 'sem custo');
const dia = (t) => new Date(t).toLocaleDateString('pt-BR');
const diaHora = (t) => dia(t) + ' às ' + new Date(t).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
const horas = (h) => (h % 24 ? h + (h === 1 ? ' hora' : ' horas') : h / 24 + (h === 24 ? ' dia' : ' dias'));
async function chamar(metodo, caminho, corpo, auth) {
  let r;
  try { r = await fetch(caminho, { method: metodo, cache: 'no-store', headers: Object.assign(corpo ? { 'Content-Type': 'application/json' } : {}, auth ? { Authorization: 'Bearer ' + auth } : {}), body: corpo ? JSON.stringify(corpo) : undefined }); } catch (e) { throw new Error('Sem internet. Tente de novo.'); }
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw Object.assign(new Error(j.erro || 'A loja não respondeu. Tente de novo.'), { status: r.status });
  return j;
}
/** Um toque de cada vez. O botão não perde o foco enquanto trabalha. */
async function trabalhar(botao, f) {
  if (botao.getAttribute('aria-disabled') === 'true') return;
  botao.setAttribute('aria-disabled', 'true');
  try { await f(); } catch (e) { falar(e.message || 'Algo falhou. Tente de novo.', true); } finally { botao.removeAttribute('aria-disabled'); }
}
async function copiar(campo, dito) {
  try { await navigator.clipboard.writeText(campo.value); } catch (e) { campo.focus(); campo.select(); if (!document.execCommand('copy')) { falar('Não consegui copiar. O texto está selecionado: copie pelo menu.', true); return; } }
  falar(dito);
}
/** Botão que abre e fecha uma parte (o <details> do navegador é lido errado por alguns leitores de tela). */
function dobrar(b, caixa, aoMudar) { b.addEventListener('click', () => { const abre = caixa.hidden; caixa.hidden = !abre; b.setAttribute('aria-expanded', String(abre)); if (aoMudar) aoMudar(abre); }); }
document.querySelectorAll('button.dobra').forEach((b) => dobrar(b, $(b.getAttribute('aria-controls'))));
const LEMBRADO = 'loja.pagina';
const lembrada = () => { try { const s = localStorage.getItem(LEMBRADO); return seloSegredoServe(s) ? s : ''; } catch (e) { return ''; } };
function lembrar(s) { try { if (s) localStorage.setItem(LEMBRADO, s); else localStorage.removeItem(LEMBRADO); } catch (e) { /* navegador sem memória */ } }
const linkDe = (s) => location.origin + '/c#' + s;
const descDe = (s) => s.desc + (s.volta ? ' Você recebe ' + creditos(s.volta) + ' de volta na compra.' : '');
const falarBrinde = (b) => (!b ? '' : b.tipo === 'credito' ? 'Boas-vindas: quem cria a primeira página ganha ' + creditos(b.valor) + '.' : b.valor === 100 ? 'Boas-vindas: a primeira pergunta é grátis.' : 'Boas-vindas: a primeira pergunta tem ' + b.valor + ' por cento de desconto.');
function vestir(l) { document.documentElement.dataset.tema = l.tema; }
function mostrarRegras(l) {
  $('regras').textContent = l.regras || ''; $('reembolso').textContent = l.reembolso ? 'Devolução: ' + l.reembolso : '';
  $('prazos').replaceChildren(el('li', {}, 'Resposta em até ' + horas(l.prazo) + '. Se o pedido for recusado, os créditos voltam na hora.'), el('li', {}, l.validade ? 'Os créditos valem por ' + l.validade + ' dias, contados da compra.' : 'Os créditos não vencem.'), el('li', {}, 'PDF e áudio ficam na sua página por ' + l.guardar + ' dias. Baixe para guardar.'));
  if (l.servicos.some((s) => s.tipo === 'livro')) $('prazos').append(el('li', {}, 'O Livro de leituras é uma compra só, por pessoa. Leva a sua pergunta e as respostas publicadas em texto, também as de antes da compra, e não tem prazo. Áudio, imagem e arquivo entram só pelo nome.'));
}
function mostrarPrivacidade(caixa, l) {
  caixa.replaceChildren(el('ul', { classe: 'lista' }, [
    'Guardamos o seu nome, o contato que você deixar, os seus pedidos, as respostas, as compras e o extrato.',
    'Perguntas, contato e dados de nascimento são fechados no seu aparelho antes de sair, e só quem atende abre, com a exceção do próximo item. As respostas só abrem com o seu link ou por quem atende.',
    'Quem atende pode usar o Claude, uma inteligência artificial da empresa Anthropic, para ler o pedido e escrever um rascunho da resposta. Nesse caso, o seu nome, o serviço, as datas e o texto da sua pergunta ficam também no servidor que liga o aplicativo Ânima ao Claude, cifrados com a senha de quem atende, até o pedido ser respondido. O Claude lê esse texto, e ele pode continuar no histórico da conversa de quem atende. O áudio, o contato e os dados de nascimento não vão por esse caminho. Quem revisa e publica a resposta é sempre quem atende.',
    'No Telegram de quem atende aparecem só o seu nome, o valor e o tipo do pedido. Se a resposta for mandada por lá, ela passa pelo Telegram antes de chegar aqui.',
    'Você não precisa de Telegram. Se escolher mandar a pergunta em áudio pelo bot, o áudio passa pelo Telegram, e quem atende ouve por lá ou no Ânima.',
    'Depoimento é opcional e só vai para a página da loja se você autorizar. Diferente das perguntas, ele fica guardado sem cifra.',
    'O Livro de leituras é montado no seu aparelho, só com as suas perguntas e o que foi publicado como resposta para você. Ele nunca leva anotações de quem atende.',
    'O servidor fica na Cloudflare. Nada é vendido nem usado para propaganda.',
    'Quem atende pode copiar o seu pedido para uma ficha de atendimento, no aplicativo Ânima.',
    'Você pode baixar ou apagar os seus dados quando quiser, na sua página. Fica só o registro da venda, com data e valor, sem o seu nome.'
  ].map((t) => el('li', {}, t))));
}
