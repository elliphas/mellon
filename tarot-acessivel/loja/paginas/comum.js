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
// a prévia que quem atende abre pelo Ânima: a mesma página, com o rascunho dos ajustes. Nada é mandado nem lembrado
const PREVIA = location.pathname.startsWith('/previa');
const LEMBRADO = 'loja.pagina';
const lembrada = () => { try { const s = localStorage.getItem(LEMBRADO); return seloSegredoServe(s) ? s : ''; } catch (e) { return ''; } };
function lembrar(s) { if (PREVIA) return; try { if (s) localStorage.setItem(LEMBRADO, s); else localStorage.removeItem(LEMBRADO); } catch (e) { /* navegador sem memória */ } }
const linkDe = (s) => location.origin + '/c#' + s;
const descDe = (s) => s.desc + (s.volta ? ' Você recebe ' + creditos(s.volta) + ' de volta na compra.' : '');
const falarBrinde = (b) => (!b ? '' : b.tipo === 'credito' ? 'Boas-vindas: quem cria a primeira página ganha ' + creditos(b.valor) + '.' : b.valor === 100 ? 'Boas-vindas: a primeira pergunta é grátis.' : 'Boas-vindas: a primeira pergunta tem ' + b.valor + ' por cento de desconto.');
async function buscarPrevia() {
  const cod = location.hash.slice(1), r = await chamar('GET', '/api/previa', null, cod), daLoja = location.pathname === '/previa-loja';
  $('previa').hidden = false; $('previa-outra').href = (daLoja ? '/previa' : '/previa-loja') + '#' + cod; $('previa-outra').textContent = daLoja ? 'Ver a página de consulente' : 'Ver a página de entrada';
  return r.loja;
}
/** O ícone do serviço. Só enfeite: o leitor de tela não o encontra. */
function icone(s) {
  const n = 'http://www.w3.org/2000/svg', v = document.createElementNS(n, 'svg'), p = document.createElementNS(n, 'path');
  Object.entries({ class: 'icone', viewBox: '0 0 24 24', 'aria-hidden': 'true', focusable: 'false' }).forEach(([k, x]) => v.setAttribute(k, x)); p.setAttribute('d', (LJ_ICONES[ljIcone(s)] || LJ_ICONES.estrela)[1]); v.append(p); return v;
}
/** O flyer do serviço, com o texto alternativo de quem atende. Se não abrir, some. */
function flyer(s) {
  if (!s.img) return null;
  const i = el('img', { classe: 'flyer', alt: s.img.alt, src: '/api/imagem/' + s.img.v }); i.addEventListener('error', () => i.remove()); return i;
}
/** Cores, foto, capa e boas-vindas. */
function vestir(l) {
  const r = document.documentElement, p = ljPaletaDe(l.tema, l.cores); r.dataset.tema = l.tema;
  if (p) Object.entries(p.cores).forEach(([k, v]) => r.style.setProperty('--' + k, v));
  r.style.colorScheme = p ? (p.claro ? 'light' : 'dark') : '';
  ['logo', 'capa'].forEach((k) => {
    const i = (l.imagens || {})[k], e = $(k); if (!i) return;
    e.onerror = () => { e.hidden = true; if (k === 'logo') $('enfeite').removeAttribute('hidden'); }; e.alt = i.alt; e.src = '/api/imagem/' + i.v; e.hidden = false; if (k === 'logo') $('enfeite').setAttribute('hidden', '');
  });
  $('saudacao').textContent = l.saudacao || ''; $('saudacao').hidden = !l.saudacao;
}
const falarFaixas = (a) => a.faixas.map((f) => el('li', {}, 'A partir de ' + creditos(f.de) + ', mais ' + f.bonus + ' de bônus.'));
/** Perguntas frequentes: cada pergunta é um título com um botão que abre a resposta. */
function mostrarFaq(l) {
  $('s-faq').hidden = !(l.faq && l.faq.length); if ($('s-faq').hidden) return;
  $('faq').replaceChildren(...l.faq.map((f) => { const id = 'fq-' + f.id, c = el('div', { id, hidden: true }, el('p', { classe: 'solto' }, ljPreencher(f.r, l))), b = el('button', { type: 'button', classe: 'dobra', 'aria-expanded': 'false', 'aria-controls': id }, f.p); dobrar(b, c); return el('div', { classe: 'pergunta' }, el('h3', {}, b), c); }));
}
/** Data escrita com dia, mês e ano -> AAAA-MM-DD, ou vazio se não existe. */
function dataCerta(t) { const m = t.match(/^(\d{1,2})[/. -]?(\d{1,2})[/. -]?(\d{4})$/), d = m && new Date(Date.UTC(+m[3], +m[2] - 1, +m[1])); return d && d.getUTCDate() === +m[1] && d.getUTCMonth() === +m[2] - 1 && d <= new Date() && +m[3] > 1850 ? m[3] + '-' + m[2].padStart(2, '0') + '-' + m[1].padStart(2, '0') : ''; }
const horaCerta = (t) => { const m = t.trim().toLowerCase().match(/^(\d{1,2})\s*[:h.]\s*(\d{1,2})?$/) || t.trim().match(/^(\d{1,2})(\d{2})?$/); return m && +m[1] < 24 && +(m[2] || 0) < 60 ? m[1].padStart(2, '0') + ':' + (m[2] || '0').padStart(2, '0') : ''; };
/** Nascimento, dos campos com este começo de id: {nome, data, hora, lugar}, ou {erro, campo}. */
function lerNascimento(pre, nome) {
  const v = (x) => $(pre + x).value.trim(), data = dataCerta(v('data')), hora = v('hora') && horaCerta(v('hora'));
  if (!data) return { campo: pre + 'data', erro: 'Escreva a data de nascimento com dia, mês e ano, por exemplo 25/03/1990.' };
  if (v('hora') && !hora) return { campo: pre + 'hora', erro: 'Não entendi a hora. Escreva assim: 14:30. Se não souber, deixe vazio.' };
  if (v('lugar').length < 2) return { campo: pre + 'lugar', erro: 'Escreva a cidade e o estado onde você nasceu.' };
  return { nome, data, hora, lugar: v('lugar') };
}
const PRIV_CURTA = 'Pedimos nome completo, data, hora se souber, e cidade de nascimento, para os mapas e os cálculos. Só quem atende lê esses dados e as suas perguntas, e pode usar inteligência artificial, o Claude, da Anthropic, ou a Muse, da Meta, para ler o seu nome e a sua pergunta e ajudar na resposta. Nada é vendido. Você apaga tudo quando quiser.';
function mostrarRegras(l) {
  $('regras').textContent = l.regras || ''; $('reembolso').textContent = l.reembolso ? 'Devolução: ' + l.reembolso : '';
  $('prazos').replaceChildren(el('li', {}, 'Resposta em até ' + horas(l.prazo) + '. Se o pedido for recusado, os créditos voltam na hora.'), el('li', {}, 'Os créditos ' + ljValidade(l.validade) + '.'), el('li', {}, 'PDF e áudio ficam na sua página por ' + l.guardar + ' dias. Baixe para guardar.'));
}
function mostrarPrivacidade(caixa, l) {
  $('priv-curta').textContent = PRIV_CURTA;
  caixa.replaceChildren(el('ul', { classe: 'lista' }, [
    'Guardamos o seu nome completo, a data, a hora, se você souber, e a cidade de nascimento, o contato que você deixar, os seus pedidos, as respostas, as compras e o extrato. O nascimento serve para o mapa astral, a sinastria, a numerologia e a sua ficha de atendimento.',
    'Perguntas, contato e dados de nascimento são fechados no seu aparelho antes de sair, e só quem atende abre, com a exceção dos dois próximos itens. As respostas só abrem com o seu link ou por quem atende.',
    'Quem atende pode usar o Claude, uma inteligência artificial da empresa Anthropic, para ler o pedido e escrever um rascunho da resposta. Nesse caso, o seu nome, o serviço, as datas e o texto da sua pergunta ficam também no servidor que liga o aplicativo Ânima ao Claude, cifrados com a senha de quem atende, até o pedido ser respondido. O Claude lê esse texto, e ele pode continuar no histórico da conversa de quem atende. Em mapa, sinastria e numerologia, pode ir também o resultado do cálculo: signos, casas, aspectos e números. A data, a hora e a cidade de nascimento, o contato e o áudio não vão por esse caminho. Nenhuma resposta sai sem quem atende revisar e aprovar.',
    'Quem atende pode também usar a Muse, a assistente de inteligência artificial da empresa Meta. Nesse caso, ela lê o seu nome, a sua pergunta, o serviço, as datas do pedido e as cartas que saíram, e pode escrever a resposta e publicar aqui, com a aprovação de quem atende. O que ela lê fica também com a Meta, pelas regras dela. O seu aparelho continua fechando a pergunta: o aplicativo de quem atende faz uma cópia fechada para a Muse, que o servidor só abre na hora de entregar a ela e apaga quando o pedido é respondido. O que parece contato, link, código, data ou valor é tapado antes, mas isso não reconhece tudo: não escreva na pergunta o que não quer que ela leia. A data, a hora e a cidade de nascimento do cadastro, o contato, o áudio e os pagamentos não vão. Se não quiser que a Muse leia os seus pedidos, avise quem atende antes de pedir: dá para deixar você de fora.',
    'No Telegram de quem atende aparecem só o seu nome, o valor e o tipo do pedido. Se a resposta for mandada por lá, ela passa pelo Telegram antes de chegar aqui.',
    'Você não precisa de Telegram. Se escolher mandar a pergunta em áudio pelo bot, o áudio passa pelo Telegram, e quem atende ouve por lá ou no Ânima.',
    'Depoimento é opcional e só vai para a página da loja se você autorizar. Diferente das perguntas, ele fica guardado sem cifra.',
    'O Livro de leituras é montado no seu aparelho, só com as suas perguntas e o que foi publicado como resposta para você. Ele nunca leva anotações de quem atende.',
    'Em Algo deu errado?, o seu relato é fechado no seu aparelho, e quem atende lê. Se a triagem por inteligência artificial estiver ligada, a página avisa antes de você enviar: a Muse, da empresa Meta, lê também, para separar os problemas. Ela recebe o que você escreveu, onde foi, o tipo de tela, a data e um número. O seu nome, o contato e os seus pedidos não vão, e o que parece contato, link, código ou data é tapado antes. O servidor só abre o texto na hora de entregar a ela. O problema, com outras palavras e sem dizer de quem veio, pode entrar na lista pública de defeitos do aplicativo.',
    'O servidor fica na Cloudflare. Nada é vendido nem usado para propaganda.',
    'Quem atende pode copiar o seu cadastro e o seu pedido para uma ficha de atendimento, no aplicativo Ânima.',
    'Você pode corrigir, baixar ou apagar os seus dados quando quiser, na sua página, em Minha conta. Fica só o registro da venda, com data e valor, sem o seu nome.'
  ].map((t) => el('li', {}, t))));
}
