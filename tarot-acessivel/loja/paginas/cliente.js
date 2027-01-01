'use strict';
// A página de cada consulente. O segredo vem depois do # do link e nunca é mandado ao servidor: só a prova que sai dele.
// A lista só é redesenhada quando algo muda, para o leitor de tela não perder o lugar.
let segredo = location.hash.slice(1) || lembrada(), auth = '', k = '', priv = '', eu = null;
const visto = {}; // o que cada parte da tela mostrava
const desdobrados = new Set(); // o que a pessoa deixou aberto
const abertas = new Map(); // respostas já abertas neste aparelho
const pedir = (metodo, caminho, corpo) => (PREVIA ? Promise.reject(new Error('Isto é só uma prévia. Nada foi mandado.')) : chamar(metodo, caminho, corpo, auth));
const TIPO_LIVRO = { compra: 'Compra', reserva: 'Reservado para o pedido', devolucao: 'Devolvido', gasto: 'Pedido entregue', cortesia: 'Cortesia', ajuste: 'Ajuste', estorno: 'Compra devolvida', volta: 'Crédito de volta', semvolta: 'Crédito de volta desfeito', venceu: 'Vencidos' };

function fechar(msg) { $('nome').textContent = 'Não abriu'; $('corpo').hidden = true; $('aceite').hidden = true; $('fechada-texto').textContent = msg; $('fechada').hidden = false; $('nome').focus(); }
const receber = () => { vestir(eu.loja); document.title = 'Minha página, ' + eu.loja.nome; $('nome').textContent = 'Olá, ' + eu.nome; };
const mostrar = () => { $('corpo').hidden = false; opcoes($('rl-area'), Object.entries(LJ_RELATO.areas).map(([a, x]) => [a, x.nome])); mostrarFaq(eu.loja); mostrarRegras(eu.loja); mostrarPrivacidade($('privacidade2'), eu.loja); };
/** A página de alguém que não existe, para quem atende ver como ficou. */
async function entrarPrevia() {
  let l; try { l = await buscarPrevia(); } catch (e) { $('fechada-de-novo').hidden = true; return fechar(e.message); }
  const t = Date.now(), s = l.servicos.filter((x) => !LJ_TIPOS[x.tipo].sobre && !LJ_TIPOS[x.tipo].direto), ped = (id, x, mais) => Object.assign({ id, servico: x, criado: t - 2 * 864e5, prazo: t + 864e5, itens: [] }, mais);
  eu = { loja: l, dono: l.dono, nome: 'Pessoa de Exemplo', aceite: LJ_PRIVACIDADE, telegram: false, precos: {}, falas: {}, saldo: { disponivel: 80, reservado: 20 }, vencem: [], extrato: [], compras: [], refazer: [], relatos: [], triagem: '', refazerRelatos: [], livro: null,
    pedidos: s.length ? [ped('e1', s[0], { estado: 'publicado', publicado: t - 864e5, itens: [{ id: 'e1i', tipo: 'texto', quando: t - 864e5 }] }), ped('e2', s[s.length - 1], { estado: 'aceito' })] : [] };
  abertas.set('qe1', { pergunta: 'Uma pergunta de exemplo?' }); abertas.set('e1i', { texto: 'Aqui aparece a resposta que você publicar.' }); abertas.set('qe2', { pergunta: 'Outra pergunta de exemplo?' });
  segredo = ''; receber(); mostrar(); await desenhar();
}
async function entrar() {
  $('fechada').hidden = true;
  if (PREVIA) return entrarPrevia();
  if (!seloSegredoServe(segredo)) return fechar('Este link está incompleto. Copie o link inteiro, com tudo o que vem depois do sinal de cerquilha.');
  ({ auth, k } = await seloLink(segredo));
  try { eu = await buscarEu(); } catch (e) { if (e.status === 401 && lembrada() === segredo) lembrar(''); return fechar(e.message); }
  try { priv = await cofreDecifrar(k, eu.priv); } catch (e) { return fechar('Não consegui abrir as suas chaves. Peça um link novo a quem atende.'); }
  receber();
  if (eu.aceite !== LJ_PRIVACIDADE) { mostrarPrivacidade($('privacidade'), eu.loja); $('aceite').hidden = false; $('t-aceite').focus(); return; }
  $('aceite').hidden = true; mostrar();
  $('k-lembrar').checked = lembrada() === segredo;
  await refazerSelos();
  await porMeus();
  await desenhar();
  ordenar();
}
// ---------------------------------------------------------------- o cadastro: nome, nascimento e contato
let meus = {}; // {contato, nascimento}, aberto só neste aparelho
async function porMeus() {
  try { meus = await seloAbrir(priv, eu.meu); } catch (e) { meus = {}; }
  const n = meus.nascimento || {}; $('m-nome').value = n.nome || eu.nome; $('m-data').value = n.data ? n.data.split('-').reverse().join('/') : ''; $('m-hora').value = n.hora || ''; $('m-lugar').value = n.lugar || ''; $('m-contato').value = meus.contato || '';
  const falta = [!n.data && 'a sua data de nascimento', !n.lugar && 'a sua cidade de nascimento'].filter(Boolean).join(' e ');
  $('m-diz').textContent = falta ? 'Falta ' + falta + '. Com data e cidade, o mapa e os cálculos já vêm preenchidos nos pedidos.' : 'O seu cadastro está completo.';
  porNascimento();
}
/** Os dados de quem pede já vêm escritos no pedido; dá para mudar ali. */
function porNascimento() {
  const n = meus.nascimento; if (!n) return;
  const br = n.data ? n.data.split('-').reverse().join('/') : '', por = (c, v) => { if (v && !$('f-n-' + c).value) $('f-n-' + c).value = v; };
  // nome ou data de outra pessoa no pedido: não mistura
  if (($('f-n-nome').value && n.nome && $('f-n-nome').value !== n.nome) || ($('f-n-data').value && br && $('f-n-data').value !== br)) return;
  por('nome', n.nome); por('data', br); por('hora', n.hora); por('lugar', n.lugar);
}
$('m-form').addEventListener('submit', (ev) => {
  ev.preventDefault();
  trabalhar($('m-guardar'), async () => {
    const mal = (campo, msg) => { $('m-erro').textContent = msg; $(campo).setAttribute('aria-invalid', 'true'); $(campo).focus(); falar(msg, true); };
    $('m-erro').textContent = ''; $('m-form').querySelectorAll('[aria-invalid]').forEach((x) => x.removeAttribute('aria-invalid'));
    const nome = $('m-nome').value.trim(); if (nome.length < 2) return mal('m-nome', 'Escreva o seu nome completo.');
    const n = lerNascimento('m-', nome); if (n.erro) return mal(n.campo, n.erro);
    const novo = { contato: $('m-contato').value.trim(), nascimento: n };
    try { await pedir('POST', '/api/dados', { dono: eu.loja.dono, nome, paraDono: await seloFechar(eu.loja.dono, Object.assign({ priv }, novo)), meu: await seloFechar(eu.pub, novo) }); } catch (e) { $('m-erro').textContent = e.message; throw e; }
    eu = await buscarEu(); ['nome', 'data', 'hora', 'lugar'].forEach((x) => { $('f-n-' + x).value = ''; }); receber(); await porMeus(); falar('Dados guardados.');
  });
});
/** O aplicativo de quem atende mudou de chave: fecha de novo, para a chave nova. */
async function refazerSelos() {
  if (!eu.loja.dono || (eu.dono === eu.loja.dono && !eu.refazer.length && !eu.refazerRelatos.length)) return;
  try {
    const pedidos = {}, relatos = {}, meu = await seloAbrir(priv, eu.meu);
    for (const id of eu.refazer) pedidos[id] = await seloFechar(eu.loja.dono, await seloAbrir(priv, eu.pedidos.find((p) => p.id === id).copia));
    for (const id of eu.refazerRelatos) relatos[id] = await seloFechar(eu.loja.dono, await seloAbrir(priv, eu.relatos.find((r) => r.id === id).copia));
    await pedir('POST', '/api/selo', { dono: eu.loja.dono, paraDono: await seloFechar(eu.loja.dono, Object.assign({}, meu, { priv })), pedidos, relatos });
  } catch (e) { /* fica para a próxima vez */ }
}
/** Redesenha uma parte só se ela mudou, e devolve o foco ao mesmo botão. */
function parte(nome, dados, caixa, filhos) {
  const agora = JSON.stringify(dados);
  if (visto[nome] === agora) return false;
  visto[nome] = agora;
  const f = document.activeElement, chave = f && caixa.contains(f) && f.dataset.chave;
  caixa.replaceChildren(...filhos());
  if (chave) { const n = [...caixa.querySelectorAll('[data-chave]')].find((x) => x.dataset.chave === chave); if (n) n.focus(); else { const h = caixa.closest('section').querySelector('h2'); if (h) h.focus(); } }
  return true;
}
const botao = (chave, texto, ao, classe) => { const b = el('button', { type: 'button', 'data-chave': chave, classe }, texto); b.onclick = () => trabalhar(b, ao); return b; };

/** A compra do livro tem lugar próprio na página: sai da lista de pedidos. */
async function buscarEu() { if (PREVIA) return eu; const e = await pedir('GET', '/api/eu'), meu = (p) => p.servico.tipo === 'livro'; e.livro = e.pedidos.find((p) => meu(p) && p.estado === 'publicado') || null; e.pedidos = e.pedidos.filter((p) => !meu(p)); return e; }
async function atualizar(calado) {
  const antes = eu;
  eu = await buscarEu();
  await desenhar();
  if (calado) avisarMudanca(antes, eu);
}
// As respostas que este aparelho já mostrou. Havendo alguma nova, Pedidos e respostas vem antes de Fazer um pedido.
// Só ao abrir: com a página aberta nada muda de lugar, porque o leitor de tela perderia o ponto. A resposta que chega é avisada por voz.
const LIDAS = 'loja.lidas';
function ordenar() {
  const itens = eu.pedidos.filter((p) => p.estado === 'publicado').flatMap((p) => p.itens.map((i) => i.id));
  let lidas = []; try { lidas = JSON.parse(localStorage.getItem(LIDAS)) || []; } catch (e) { /* navegador sem memória */ }
  const novas = itens.filter((i) => !lidas.includes(i));
  if (!novas.length) return;
  $('s-pedir').before($('s-pedidos'));
  try { localStorage.setItem(LIDAS, JSON.stringify(lidas.concat(novas).slice(-300))); } catch (e) { /* navegador sem memória */ }
}
function avisarMudanca(a, b) {
  const est = (l) => Object.fromEntries(l.map((x) => [x.id, x.estado + (x.itens ? x.itens.length : '')])), ca = est(a.compras), pa = est(a.pedidos), f = [];
  b.compras.forEach((c) => { if (ca[c.id] !== c.estado && c.estado === 'pago') f.push('Pagamento confirmado. Você tem ' + creditos(b.saldo.disponivel) + '.'); if (ca[c.id] !== c.estado && c.estado === 'negado') f.push('Um pagamento não foi encontrado. Veja em Compras em andamento.'); });
  b.pedidos.forEach((p) => { if (pa[p.id] === p.estado + p.itens.length) return; if (p.estado === 'publicado') f.push('Chegou resposta: ' + p.servico.nome + '.'); if (p.estado === 'recusado') f.push('Um pedido não pôde ser atendido. Os créditos voltaram.'); if (p.estado === 'aceito') f.push('Seu pedido foi aceito.'); });
  if (a.livro && !b.livro) f.push('A compra do livro foi desfeita. Veja o saldo.');
  if (f.length) falar(f.join(' '));
}
async function desenhar() {
  const l = eu.loja, s = eu.saldo;
  $('pausa').hidden = !l.pausada && !eu.bloqueado && !l.cheia; $('pausa').textContent = eu.bloqueado ? 'Compras e pedidos novos não estão disponíveis para você agora. Fale com quem atende.' : l.pausada ? 'A loja está em pausa e não recebe compras nem pedidos novos. ' + (l.avisoPausa || '') : 'Os pedidos de hoje já se esgotaram. Amanhã abrem de novo. Você pode comprar créditos.';
  $('cupom').hidden = !l.temCupom; if (!l.temCupom) cupom = null;
  $('ind-caixa').hidden = !eu.ind; if (eu.ind) { $('ind-link').value = location.origin + '/?i=' + eu.ind; const i = l.indicacao; $('ind-texto').textContent = 'Quando alguém que chegou pelo seu link tiver a primeira compra confirmada, ' + [i.quemIndica && 'você ganha ' + creditos(i.quemIndica), i.indicado && 'a pessoa ganha ' + creditos(i.indicado)].filter(Boolean).join(' e ') + '. Vale até ' + i.limite + (i.limite === 1 ? ' indicação.' : ' indicações.'); }
  parte('saldo', s, $('saldo'), () => [el('span', { classe: 'numero' }, String(s.disponivel)), ' ' + (s.disponivel === 1 ? 'crédito disponível' : 'créditos disponíveis')]);
  $('saldo-mais').textContent = [s.reservado ? creditos(s.reservado) + ' em pedidos que esperam resposta.' : '', eu.vencem.length ? creditos(eu.vencem[0].creditos) + (eu.vencem[0].creditos === 1 ? ' vence' : ' vencem') + ' em ' + dia(eu.vencem[0].vence) + '.' : ''].filter(Boolean).join(' ');
  const vivas = eu.compras.filter((c) => ['aguardando', 'avisou', 'negado'].includes(c.estado));
  parte('compras', vivas, $('compras'), () => vivas.map(cartaoCompra)); $('s-compras').hidden = !vivas.length;
  parte('pacotes', [l.pacotes, cupom], $('pacotes'), () => l.pacotes.map(comDesconto).map((p) => el('li', { classe: 'cartao' }, el('h3', {}, p.nome), el('p', { classe: 'preco' }, reais(p.valor)), el('p', {}, creditos(p.creditos) + (cupom ? ', com o cupom' : '')), botao('pc-' + p.id, 'Comprar ' + p.nome, () => comprar(p), 'principal'))));
  $('sem-pacotes').hidden = l.pacotes.length > 0 || !!l.avulso; $('ir-comprar').hidden = !l.pacotes.length && !l.avulso;
  desenharAvulso();
  desenharServicos();
  parte('extrato', eu.extrato, $('extrato'), () => (eu.extrato.length ? eu.extrato.map((x) => el('li', {}, el('strong', {}, (TIPO_LIVRO[x.tipo] || x.tipo) + (x.texto && x.tipo !== 'venceu' ? ': ' + x.texto : '')), dia(x.quando) + '. ' + (x.d > 0 ? 'Entraram ' + creditos(x.d) : x.d < 0 ? 'Saíram ' + creditos(-x.d) : x.r < 0 ? creditos(-x.r) + ' que estavam reservados foram gastos' : 'Sem custo') + '.' + (x.vence ? ' Valem até ' + dia(x.vence) + '.' : ''))) : [el('li', {}, 'Nada ainda.')]));
  $('sem-pedidos').hidden = eu.pedidos.length > 0;
  for (const p of eu.pedidos) await abrirPedido(p);
  parte('pedidos', [eu.pedidos, l.servicos, eu.falas, l.depoe], $('pedidos'), () => eu.pedidos.map(cartaoPedido));
  desenharLivro(); await desenharRelato();
  $('tg-caixa').hidden = !l.bot; $('tg-texto').textContent = eu.telegram ? 'Ligados. Para perguntar em áudio, mande ao bot uma mensagem de voz com até 2 minutos.' : 'O bot avisa quando a sua resposta chegar, sem mostrar o que ela diz. É opcional.';
  $('tg-ligar').hidden = eu.telegram || !$('tg-link').hidden; $('tg-parar').hidden = !eu.telegram; if (eu.telegram) $('tg-link').hidden = true;
}

// ---------------------------------------------------------------- compras
$('ir-comprar').onclick = () => $('t-comprar').focus();
const tentativa = {}; // o mesmo código até dar certo: tocar de novo não cria outra compra
let cupom = null; // {codigo, pacotes: {id: {creditos, valor}}}
const comDesconto = (p) => (cupom && cupom.pacotes[p.id] ? Object.assign({}, p, { creditos: cupom.pacotes[p.id].creditos, valor: cupom.pacotes[p.id].valor }) : p);
$('cupom').addEventListener('submit', (ev) => {
  ev.preventDefault();
  trabalhar($('cp-usar'), async () => {
    const codigo = $('cp-campo').value.trim(); cupom = null; $('cp-texto').textContent = '';
    try { if (codigo) { cupom = await pedir('POST', '/api/cupom', { codigo }); $('cp-texto').textContent = 'Cupom ' + cupom.texto + '. Os preços abaixo já mudaram.'; } } catch (e) { $('cp-texto').textContent = e.message; throw e; } finally { await desenhar(); }
    falar(cupom ? $('cp-texto').textContent : 'Sem cupom.');
  });
});
$('ind-copiar').onclick = () => copiar($('ind-link'), 'Link para indicar copiado.');
async function comprar(p) {
  const id = tentativa[p.id] = tentativa[p.id] || seloSorte(6);
  await pedir('PUT', '/api/compra/' + id, { pacote: p.quantidade ? undefined : p.id, quantidade: p.quantidade, valor: p.valor, creditos: p.creditos, cupom: cupom ? cupom.codigo : undefined });
  delete tentativa[p.id]; if (cupom) { cupom = null; $('cp-campo').value = ''; $('cp-texto').textContent = ''; }
  await atualizar(); $('t-compras').focus(); falar('Compra aberta. O código Pix está logo abaixo.');
}
// ---- a quantidade que a pessoa quiser. O total aparece antes de confirmar, e quem cobra é o servidor, com a mesma conta
let escolha = null; // {quantidade, valor, creditos}: o que está na tela esperando a confirmação
function desenharAvulso() {
  const a = eu.loja.avulso; $('avulso').hidden = !a; if (!a) { escolha = null; return; }
  $('av-diz').textContent = 'De ' + a.min + ' a ' + creditos(a.max) + '. Cada crédito custa ' + reais(a.preco) + '.';
  $('av-faixas').hidden = !a.faixas.length; $('av-faixas').replaceChildren(...falarFaixas(a));
  if (escolha) escolha = contar(escolha.quantidade);
  $('av-caixa').hidden = !escolha; $('av-ver').hidden = !!escolha; if (!escolha) return;
  $('av-total').textContent = 'Total: ' + reais(escolha.valor);
  const mais = escolha.creditos - escolha.quantidade, deFaixa = escolha.bonus, doCupom = mais - deFaixa;
  $('av-conta').textContent = 'Você recebe ' + creditos(escolha.creditos) + (mais ? ': ' + [escolha.quantidade + ' da compra', deFaixa && deFaixa + ' de bônus', doCupom && doCupom + ' do cupom'].filter(Boolean).join(', mais ') : '') + '.' + (cupom && cupom.tipo === 'desconto' ? ' Já com o desconto do cupom.' : '') + ' Eles ' + ljValidade(eu.loja.validade) + '.';
}
function contar(n) { const a = ljAvulso(eu.loja.avulso, n); return a && Object.assign(ljComCupom(a, cupom), { quantidade: n, bonus: a.bonus }); }
$('av-n').oninput = () => { if (escolha) { escolha = null; desenharAvulso(); } };
$('avulso').addEventListener('submit', (ev) => {
  ev.preventDefault();
  const a = eu.loja.avulso, t = $('av-n').value.replace(/[.\s]/g, ''); escolha = /^\d+$/.test(t) ? contar(Number(t)) : null; desenharAvulso();
  const erro = escolha ? '' : 'Escreva um número inteiro, de ' + a.min + ' a ' + a.max + '.'; $('av-erro').textContent = erro;
  if (erro) { $('av-n').setAttribute('aria-invalid', 'true'); $('av-n').focus(); return falar(erro, true); }
  $('av-n').removeAttribute('aria-invalid'); $('av-sim').focus(); falar($('av-total').textContent + '. ' + $('av-conta').textContent);
});
$('av-nao').onclick = () => { escolha = null; desenharAvulso(); $('av-n').focus(); };
$('av-sim').onclick = () => trabalhar($('av-sim'), async () => { if (!escolha) return; await comprar({ id: 'avulso-' + escolha.quantidade, quantidade: escolha.quantidade, valor: escolha.valor, creditos: escolha.creditos }); escolha = null; $('av-n').value = ''; desenharAvulso(); });
function cartaoCompra(c) {
  const nome = c.nome + ', ' + reais(c.valor), titulo = el('h3', {}, nome);
  if (c.estado === 'avisou') return el('article', { classe: 'cartao aviso' }, titulo, el('p', {}, el('strong', {}, 'Processando.'), ' Uma pessoa vai conferir o pagamento no banco. Quando confirmar, ' + creditos(c.creditos) + (c.creditos === 1 ? ' entra' : ' entram') + ' no seu saldo. Não pague de novo.'));
  const cod = el('textarea', { classe: 'codigo', readonly: true, rows: '4', id: 'px-' + c.id }); cod.value = c.pix || '';
  return el('article', { classe: 'cartao' }, titulo,
    el('p', {}, c.estado === 'negado' ? 'O pagamento não foi encontrado. Confira no seu banco. Se já pagou, avise de novo. Se não pagou, o código continua valendo.' : 'Copie o código, pague no seu banco com Pix copia e cola e volte aqui para avisar.'),
    el('label', { for: 'px-' + c.id }, 'Código Pix de ' + reais(c.valor)), cod,
    botao('cp-' + c.id, 'Copiar o código Pix', () => copiar(cod, 'Código Pix copiado.'), 'principal'),
    botao('pg-' + c.id, 'Já paguei', async () => { await pedir('POST', '/api/compra/' + c.id + '/paguei', {}); await atualizar(); falar('Avisei. O pagamento está em processamento.'); }),
    botao('ds-' + c.id, 'Desistir desta compra', async () => { await pedir('POST', '/api/compra/' + c.id + '/cancelar', {}); await atualizar(); falar('Compra desfeita.'); }));
}

// ---------------------------------------------------------------- fazer um pedido
const precoDe = (s) => (s.id in eu.precos ? eu.precos[s.id] : s.preco); // a primeira pergunta pode ter desconto
let sobre = null; // {servico, pedido}: esclarecimento ou PDF, pedidos pelo botão dentro da resposta. Não estão na lista
const servico = () => eu.loja.servicos.find((s) => s.id === (sobre ? sobre.servico : $('f-servico').value));
/** O que ainda dá para pedir sobre uma resposta entregue. */
const extrasDe = (p) => (p.estado !== 'publicado' || LJ_TIPOS[p.servico.tipo].sobre ? [] : eu.loja.servicos.filter((s) => LJ_TIPOS[s.tipo].sobre && !eu.pedidos.some((x) => x.sobre === p.id && x.servico.tipo === s.tipo && ['novo', 'aceito', 'publicado'].includes(x.estado))));
function opcoes(sel, lista) { const v = sel.value; sel.replaceChildren(...lista.map(([a, b]) => el('option', { value: a }, b))); if (lista.some(([a]) => a === v)) sel.value = v; }
function desenharServicos() {
  opcoes($('f-servico'), eu.loja.servicos.filter((s) => !LJ_TIPOS[s.tipo].sobre && !LJ_TIPOS[s.tipo].direto).map((s) => [s.id, s.nome + ', ' + custo(precoDe(s))]));
  if (sobre) { const p = eu.pedidos.find((x) => x.id === sobre.pedido); if (!p || !extrasDe(p).some((s) => s.id === sobre.servico)) sobre = null; }
  desenharForm();
}
let flyerNoForm = '';
function desenharForm() {
  const s = servico(), t = s ? LJ_TIPOS[s.tipo] : { campos: [] };
  $('pedir').hidden = !s; if (!s) return;
  $('f-desc').textContent = s.desc; $('f-icone').replaceChildren(icone(s));
  const im = s.img ? s.img.v + s.img.alt : ''; if (flyerNoForm !== im) { flyerNoForm = im; $('f-flyer').replaceChildren(...[flyer(s)].filter(Boolean)); } // só troca quando muda, para a imagem não piscar
  const p = sobre && eu.pedidos.find((x) => x.id === sobre.pedido);
  $('f-servico-caixa').hidden = !!p; $('f-para-caixa').hidden = !p; $('f-para').textContent = p ? s.nome + ', sobre a resposta de ' + p.servico.nome + ', ' + dia(p.publicado) + '.' : '';
  ['pergunta', 'detalhes', 'nascimento', 'outra'].forEach((c) => { $('f-' + c + '-caixa').hidden = !t.campos.includes(c); });
  $('f-pergunta-rot').textContent = t.campos.includes('nascimento') ? 'O que você quer saber, se quiser dizer' : s.tipo === 'esclarecimento' ? 'Sua dúvida' : 'Sua pergunta';
  const falta = precoDe(s) - eu.saldo.disponivel;
  $('f-custo').textContent = precoDe(s) ? 'Custa ' + creditos(precoDe(s)) + '. Você tem ' + eu.saldo.disponivel + '.' + (falta > 0 ? ' Faltam ' + falta + ': compre créditos antes de mandar.' : ' Só são gastos quando a resposta chegar.') : 'Este pedido não custa créditos.';
}
$('f-servico').onchange = desenharForm;
$('f-outro').onclick = () => { sobre = null; desenharForm(); $($('pedir').hidden ? 't-pedir' : 'f-servico').focus(); };
function pedirSobre(s, p) { sobre = { servico: s.id, pedido: p.id }; $('f-erro').textContent = ''; desenharForm(); $('f-pergunta').focus(); falar($('f-para').textContent + ' ' + $('f-custo').textContent); }
function errar(campo, msg) { $('f-erro').textContent = msg; if (campo) { $(campo).setAttribute('aria-invalid', 'true'); $(campo).focus(); } falar(msg, true); }
let pedidoId = '';
$('pedir').addEventListener('submit', (ev) => {
  ev.preventDefault();
  trabalhar($('f-mandar'), async () => {
    const s = servico(), t = LJ_TIPOS[s.tipo], v = (id) => $(id).value.trim(), o = { servico: s.nome }, custa = precoDe(s);
    $('f-erro').textContent = ''; $('pedir').querySelectorAll('[aria-invalid]').forEach((x) => x.removeAttribute('aria-invalid'));
    for (const [c, pre, quem] of [['nascimento', 'f-n-', ''], ['outra', 'f-o-', ' da outra pessoa']]) {
      if (!t.campos.includes(c)) continue;
      const d = dataCerta(v(pre + 'data'));
      if (!v(pre + 'nome')) return errar(pre + 'nome', 'Escreva o nome' + (quem || ' completo') + '.');
      if (!d) return errar(pre + 'data', 'Escreva a data de nascimento' + quem + ' com dia, mês e ano, por exemplo 25/03/1990.');
      o[c] = { nome: v(pre + 'nome'), data: d, hora: v(pre + 'hora'), lugar: v(pre + 'lugar') };
    }
    if (t.campos.includes('pergunta')) { o.pergunta = v('f-pergunta'); if (!o.pergunta && !t.campos.includes('nascimento')) return errar('f-pergunta', 'Escreva a sua pergunta.'); }
    if (t.campos.includes('detalhes')) o.detalhes = v('f-detalhes');
    if (eu.saldo.disponivel < precoDe(s)) return errar('', 'Faltam ' + creditos(precoDe(s) - eu.saldo.disponivel) + ' para este pedido. Compre créditos primeiro.');
    pedidoId = pedidoId || seloSorte(6);
    try {
      await pedir('PUT', '/api/pedido/' + pedidoId, { servico: s.id, preco: precoDe(s), sobre: sobre ? sobre.pedido : undefined, dono: eu.loja.dono, cif: await seloFechar(eu.loja.dono, o), copia: await seloFechar(eu.pub, o) });
    } catch (e) { if (e.status) pedidoId = ''; $('f-erro').textContent = e.message; throw e; }
    pedidoId = ''; sobre = null; $('pedir').reset(); porNascimento(); await atualizar(); $('t-pedidos').focus();
    falar('Pedido mandado: ' + s.nome + '. ' + (custa ? creditos(custa) + (custa === 1 ? ' reservado.' : ' reservados.') : ''));
  });
});

// ---------------------------------------------------------------- pedidos e respostas
async function abrirUm(id, s) { if (s && !abertas.has(id)) { try { abertas.set(id, await seloAbrir(priv, s)); } catch (e) { abertas.set(id, null); } } }
async function abrirPedido(p) { await abrirUm('q' + p.id, p.copia); await abrirUm('m' + p.id, p.motivo); await abrirUm('n' + p.nota, p.nota); for (const i of p.itens) await abrirUm(i.id, i.selo); }
const rascunhos = new Map();
function depoimento(p) {
  const d = eu.falas[p.id], id = 'dep-' + p.id, aberto = desdobrados.has(id), caixa = el('form', { id, hidden: !aberto, novalidate: true });
  const b = el('button', { type: 'button', classe: 'dobra', 'data-chave': id, 'aria-expanded': String(aberto), 'aria-controls': id }, d ? 'Seu depoimento' : 'Deixar um depoimento');
  dobrar(b, caixa, (sim) => { if (sim) desdobrados.add(id); else desdobrados.delete(id); });
  const campo = el('textarea', { id: id + '-t', rows: '3', maxlength: '600' }), aut = el('input', { type: 'checkbox', id: id + '-a' }), nome = el('input', { type: 'checkbox', id: id + '-n' });
  const r = rascunhos.get(p.id); // o que estava sendo escrito quando a lista mudou
  if (r) { campo.value = r[0]; aut.checked = r[1]; nome.checked = r[2]; } else if (d) { campo.value = d.texto; aut.checked = d.autoriza; nome.checked = d.assina; }
  const manda = el('button', { 'data-chave': id + '-m', classe: 'principal' }, d ? 'Mandar de novo' : 'Mandar o depoimento');
  caixa.append(el('p', { classe: 'suave' }, d ? (d.estado === 'publicado' ? 'Está na página da loja.' : d.autoriza ? 'Recebido. Só vai para a página da loja se quem atende aprovar.' : 'Recebido. Só quem atende lê.') : 'É opcional. Não ponha nada que não queira tornar público.'),
    el('label', { for: id + '-t' }, 'Como foi para você'), campo,
    el('label', { classe: 'marca' }, aut, ' ', el('span', {}, 'Autorizo publicar na página da loja')), el('label', { classe: 'marca' }, nome, ' ', el('span', {}, 'Pode mostrar o meu primeiro nome')), manda);
  caixa.addEventListener('input', () => rascunhos.set(p.id, [campo.value, aut.checked, nome.checked]));
  if (d) caixa.append(botao(id + '-x', 'Apagar o depoimento', async () => { await pedir('DELETE', '/api/depoimento/' + p.id); await atualizar(); falar('Depoimento apagado.'); }));
  caixa.addEventListener('submit', (ev) => { ev.preventDefault(); trabalhar(manda, async () => { await pedir('PUT', '/api/depoimento/' + p.id, { texto: campo.value.trim(), autoriza: aut.checked, assina: nome.checked }); rascunhos.delete(p.id); await atualizar(); falar('Depoimento recebido. Agradeço.'); }); });
  return [b, caixa];
}
const SITUACAO = { novo: 'Recebido', aceito: 'Aceito, em andamento', publicado: 'Respondido', recusado: 'Não atendido', cancelado: 'Você desistiu' };
const pessoa = (r, n) => el('p', { classe: 'solto' }, r + ': ' + [n.nome, n.data.split('-').reverse().join('/'), n.hora, n.lugar].filter(Boolean).join(', ') + '.');
function cartaoPedido(p) {
  const q = abertas.get('q' + p.id) || {}, m = abertas.get('m' + p.id), a = el('article', { classe: 'cartao' });
  a.append(icone(eu.loja.servicos.find((s) => s.id === p.servico.id) || p.servico), el('h3', {}, p.servico.nome + ', ' + dia(p.criado)), el('p', {}, el('strong', {}, SITUACAO[p.estado] + '.'), p.estado === 'novo' || p.estado === 'aceito' ? ' Resposta até ' + diaHora(p.prazo) + '.' : p.estado === 'recusado' ? ' Os créditos voltaram para o seu saldo.' : ''));
  if (m && m.texto) a.append(el('p', { classe: 'solto' }, 'Motivo: ' + m.texto));
  if (p.duas === 'pediu' && ['novo', 'aceito'].includes(p.estado)) {
    const decidir = (sim) => async () => { const r = await pedir('POST', '/api/pedido/' + p.id + '/duas', { sim }); await atualizar(); falar(r.texto); };
    a.append(el('p', {}, 'Quem atende entendeu duas perguntas no seu áudio. Responder às duas ' + (p.precoDuas ? 'custa mais ' + creditos(p.precoDuas) + '.' : 'não custa nada a mais.')), botao('d2s-' + p.id, 'Autorizar as duas perguntas', decidir(true), 'principal'), botao('d2n-' + p.id, 'Quero só uma', decidir(false)));
  }
  if (p.itens.length) a.append(el('h4', {}, 'Resposta'));
  daResposta(p).forEach(([i, fecho]) => a.append(...(i.foto ? tiragem(p, i) : [fecho && el('h5', {}, FECHO), item(p, i), lerArquivo(p, i)]).filter(Boolean)));
  const nota = p.nota && abertas.get('n' + p.nota), det = [p.voz && el('p', {}, 'Pergunta em áudio, ' + Math.floor(p.voz.dur / 60) + ' min ' + (p.voz.dur % 60) + ' s.'), nota && el('p', { classe: 'solto' }, 'Anotada por quem atende: ' + nota.texto), q.nascimento && pessoa('Nascimento', q.nascimento), q.outra && pessoa('Outra pessoa', q.outra), q.pergunta && el('p', { classe: 'solto' }, q.pergunta), q.detalhes && el('p', { classe: 'solto' }, q.detalhes)].filter(Boolean);
  if (det.length) {
    const id = 'mandou-' + p.id, aberto = desdobrados.has(id), caixa = el('div', { id, hidden: !aberto }, det), b = el('button', { type: 'button', classe: 'dobra', 'data-chave': id, 'aria-expanded': String(aberto), 'aria-controls': id }, 'O que você mandou');
    dobrar(b, caixa, (sim) => { if (sim) desdobrados.add(id); else desdobrados.delete(id); });
    a.append(b, caixa);
  }
  if (p.estado === 'novo') a.append(botao('dp-' + p.id, 'Desistir deste pedido', async () => { await pedir('POST', '/api/pedido/' + p.id + '/cancelar', {}); await atualizar(); falar('Pedido desfeito. Os créditos voltaram.'); }));
  extrasDe(p).forEach((s) => a.append(botao('so-' + s.id + p.id, 'Pedir ' + s.nome + ', ' + custo(precoDe(s)), async () => pedirSobre(s, p))));
  a.append(botao('rl-' + p.id, 'Algo deu errado neste pedido?', async () => relatarSobre(p)));
  if (p.estado === 'publicado' && (eu.loja.depoe || eu.falas[p.id])) a.append(...depoimento(p));
  return a;
}
const MIMES = /^(application\/pdf|text\/plain|audio\/[\w.+-]+|video\/(mp4|webm)|image\/(jpeg|png|webp|gif))$/;
const TIPO_FALADO = (m) => (m === 'application/pdf' ? 'PDF' : m.startsWith('audio/') ? 'áudio' : m.startsWith('image/') ? 'imagem' : m.startsWith('video/') ? 'vídeo' : 'arquivo');
async function baixarItem(p, i) {
  const r = await fetch('/api/arquivo/' + p.id + '/' + i.id, { headers: { Authorization: 'Bearer ' + auth }, cache: 'no-store' });
  if (!r.ok) throw new Error((await r.json().catch(() => ({}))).erro || 'Não consegui baixar.');
  return seloAbrirBytes(priv, new Uint8Array(await r.arrayBuffer()));
}
/** O áudio da resposta. Nunca toca sozinho; só baixa quando a pessoa toca. Guardado, para a lista poder se refazer sem parar o som. */
const sons = new Map();
function somDaResposta(p, i, o) {
  const t = el('h5', {}, 'Áudio da resposta'), ia = i.ia && el('p', {}, 'Voz gerada por inteligência artificial.');
  if (i.foi) return el('div', {}, t, el('p', {}, 'O áudio saiu da página, porque o prazo passou.'));
  const mime = AD_FORMATOS[o.mime] ? o.mime : 'application/octet-stream';
  if (!sons.has(i.id)) sons.set(i.id, adTocador({ el, id: 'som-' + i.id, nome: 'o áudio da resposta', dur: Number(o.dur) || 0, dizer: falar, arquivo: 'resposta.' + (AD_FORMATOS[mime] || ['', 'bin'])[1], pegar: async () => new Blob([await baixarItem(p, i)], { type: mime }) }));
  return el('div', {}, t, ia, el('p', { classe: 'suave' }, 'Duração: ' + adFala(Number(o.dur) || 0) + '. Fica aqui até ' + dia(i.vence) + '.'), sons.get(i.id));
}
function item(p, i) {
  const o = abertas.get(i.id);
  if (!o) return el('p', { classe: 'erro' }, 'Uma parte da resposta não abriu. Fale com quem atende.');
  if (i.tipo === 'texto') return el('p', { classe: 'solto' }, o.texto);
  if (i.som) return somDaResposta(p, i, o);
  const tipo = TIPO_FALADO(o.mime || '');
  if (i.foi) return el('p', {}, 'O ' + tipo + ' ' + o.nome + ' saiu da página, porque o prazo passou.');
  const caixa = el('div', {}), b = botao('ar-' + i.id, 'Abrir ' + tipo + ': ' + o.nome, async () => {
    falar('Baixando ' + o.nome + '.');
    const mime = MIMES.test(o.mime || '') ? o.mime : 'application/octet-stream', url = URL.createObjectURL(new Blob([await baixarItem(p, i)], { type: mime }));
    const partes = [];
    if (mime.startsWith('audio/')) partes.push(el('audio', { controls: true, src: url, 'aria-label': o.nome }));
    if (mime.startsWith('video/')) partes.push(el('video', { controls: true, src: url, 'aria-label': o.nome, classe: 'imagem' }));
    if (mime.startsWith('image/')) partes.push(el('img', { src: url, alt: o.nome, classe: 'imagem' }));
    const a = el('a', { classe: 'botao principal', href: url, download: o.nome }, 'Baixar ' + tipo + ': ' + o.nome);
    caixa.replaceChildren(...partes, a); a.focus(); falar(o.nome + ' aberto.');
  });
  caixa.append(b, el('span', { classe: 'suave' }, 'Fica aqui até ' + dia(i.vence) + '.'));
  return caixa;
}

// ---------------------------------------------------------------- a versão escrita de um PDF, e o livro
/** O arquivo de que este texto é a versão escrita, se ainda estiver aqui. */
const escritoDe = (p, i) => (i.de ? p.itens.find((x) => x.id === i.de) : null);
const textoDe = (p, i) => p.itens.filter((x) => x.de === i.id).map((x) => (abertas.get(x.id) || {}).texto).filter(Boolean).join('');
function lerArquivo(p, i) {
  const t = textoDe(p, i); if (!t) return null;
  const id = 'ler-' + i.id, aberto = desdobrados.has(id), caixa = el('div', { id, hidden: !aberto }, el('p', { classe: 'solto' }, t)), b = el('button', { type: 'button', classe: 'dobra', 'data-chave': id, 'aria-expanded': String(aberto), 'aria-controls': id }, 'Ler o texto de ' + ((abertas.get(i.id) || {}).nome || 'arquivo'));
  dobrar(b, caixa, (sim) => { if (sim) desdobrados.add(id); else desdobrados.delete(id); });
  return el('div', {}, b, caixa);
}
// ---------------------------------------------------------------- as tiragens, com a foto das cartas
const FECHO = 'Juntando tudo';
/** As partes da resposta, o áudio por último, sem as que andam com outra: [item, se é o texto que fecha as tiragens]. */
const daResposta = (p) => { const l = p.itens.filter((i) => !escritoDe(p, i)).sort((a, b) => !!a.som - !!b.som), f = l.findIndex((i, k) => i.tipo === 'texto' && k && l[k - 1].foto); return l.map((i, k) => [i, k === f]); };
/** O app manda a tiragem pronta, numa imagem só. O conector do Claude manda as cartas soltas (partes: [[tamanho, invertida, nome]]): aqui elas se juntam do mesmo jeito, com o nome embaixo. */
async function juntarCartas(o, bytes) {
  const n = o.partes.length, col = Math.min(n, o.colunas || (n <= 5 ? n : n > 27 ? 9 : Math.ceil(n / Math.ceil(n / 5)))), ims = []; let onde = 0;
  for (const [tam] of o.partes) { ims.push(tam ? await createImageBitmap(new Blob([bytes.slice(onde, onde + tam)], { type: 'image/jpeg' })).catch(() => null) : null); onde += tam; }
  const CW = Math.min(300, Math.floor(1500 / (col * 1.16))), CH = Math.round(CW * Math.max(1, ...ims.filter(Boolean).map((b) => b.height / b.width), ims.some(Boolean) ? 1 : 1.7)), px = Math.max(14, Math.round(CW * 0.1)), passo = Math.round(px * 1.25), vao = Math.round(CW * 0.16);
  const cv = document.createElement('canvas'), x = cv.getContext('2d'), letra = '600 ' + px + 'px sans-serif'; x.font = letra;
  const dobra = (t) => { const l = []; let a = ''; for (const w of t.split(' ')) { const j = a ? a + ' ' + w : w; if (a && x.measureText(j).width > CW * 1.1) { l.push(a); a = w; } else a = j; } return l.concat(a); };
  const nomes = o.partes.map(([, inv, nome], k) => dobra((k + 1) + '. ' + nome + (inv ? ' (invertida)' : ''))), alt = CH + Math.max(...nomes.map((l) => l.length)) * passo + px;
  cv.width = col * (CW + vao) + vao; cv.height = Math.ceil(n / col) * (alt + vao) + vao;
  x.fillStyle = '#1b1230'; x.fillRect(0, 0, cv.width, cv.height); x.textAlign = 'center'; x.textBaseline = 'top'; x.font = letra;
  ims.forEach((b, k) => {
    const cx = vao + (k % col) * (CW + vao) + CW / 2, cy = vao + Math.floor(k / col) * (alt + vao);
    x.save(); x.translate(cx, cy + CH / 2); if (o.partes[k][1]) x.rotate(Math.PI);
    if (b) { const s = Math.min(CW / b.width, CH / b.height); x.drawImage(b, -b.width * s / 2, -b.height * s / 2, b.width * s, b.height * s); b.close(); } else { x.strokeStyle = '#dcb84a'; x.lineWidth = 2; x.strokeRect(-CW / 2, -CH / 2, CW, CH); }
    x.restore(); x.fillStyle = '#f6eedc'; nomes[k].forEach((t, j) => x.fillText(t, cx, cy + CH + px * 0.5 + j * passo));
  });
  const f = await new Promise((ok) => cv.toBlob(ok, 'image/jpeg', 0.85)); if (!f) throw new Error('A foto não abriu.');
  return new Uint8Array(await f.arrayBuffer());
}
const urls = new Map(), fotoBytes = new Map(); // a foto já aberta não é baixada de novo quando a lista muda
function fotoDe(p, i) { if (!fotoBytes.has(i.id)) fotoBytes.set(i.id, baixarItem(p, i).then((b) => { const o = abertas.get(i.id); return o.partes ? juntarCartas(o, b) : b; }).catch((e) => { fotoBytes.delete(i.id); throw e; })); return fotoBytes.get(i.id); }
async function porFoto(p, i, im) { if (!urls.has(i.id)) urls.set(i.id, URL.createObjectURL(new Blob([await fotoDe(p, i)], { type: 'image/jpeg' }))); im.src = urls.get(i.id); }
const vigia = new IntersectionObserver((l) => l.forEach((x) => { if (x.isIntersecting) { vigia.unobserve(x.target); x.target.pedirFoto(); } }), { rootMargin: '600px' });
function tiragem(p, i) {
  const o = abertas.get(i.id), leitura = textoDe(p, i);
  if (!o) return [el('p', { classe: 'erro' }, 'A foto de uma tiragem não abriu. Fale com quem atende.'), leitura && el('p', { classe: 'solto' }, leitura)];
  const c = o.cartas || [], id = 'cartas-' + i.id, aberto = desdobrados.has(id), quantas = c.length + (c.length === 1 ? ' carta' : ' cartas');
  const im = el('img', { classe: 'imagem', width: Number(o.w) || 800, height: Number(o.h) || 600, alt: o.alt ? String(o.alt) : 'Foto das cartas. ' + (c.length > 13 ? quantas + '. Os nomes estão em Cartas desta tiragem.' : c.join('. ') + '.') }), aviso = el('div', { hidden: true });
  im.onload = () => { im.width = im.naturalWidth; im.height = im.naturalHeight; };
  const tenta = async () => { try { await porFoto(p, i, im); im.hidden = false; if (aviso.contains(document.activeElement)) { b.focus(); falar('A imagem de ' + o.nome + ' chegou.'); } aviso.hidden = true; } catch (e) { im.hidden = true; aviso.replaceChildren(el('p', {}, o.alt ? 'Esta imagem não veio.' : 'A foto desta tiragem não veio.'), botao('ft-' + i.id, 'Tentar de novo a ' + (o.alt ? 'imagem' : 'foto') + ' de ' + o.nome, tenta)); aviso.hidden = false; } };
  im.pedirFoto = tenta; if (urls.has(i.id)) im.src = urls.get(i.id); else vigia.observe(im);
  const caixa = el('ul', { id, classe: 'lista', hidden: !aberto }, c.map((x) => el('li', {}, x))), b = el('button', { type: 'button', classe: 'dobra', 'data-chave': id, 'aria-expanded': String(aberto), 'aria-controls': id }, 'Cartas desta tiragem: ' + o.nome + ', ' + quantas);
  dobrar(b, caixa, (sim) => { if (sim) desdobrados.add(id); else desdobrados.delete(id); });
  return [el('h5', {}, o.nome), im, aviso, c.length && b, c.length && caixa, leitura && el('p', { classe: 'solto' }, leitura)];
}
const noLivro = () => eu.pedidos.filter((p) => p.estado === 'publicado' && p.itens.length).sort((a, b) => a.publicado - b.publicado);
const quantas = (n) => (n === 1 ? '1 resposta' : n + ' respostas');
let livroId = ''; // o mesmo código até dar certo: tocar de novo não compra duas vezes
function desenharLivro() {
  const s = eu.loja.servicos.find((x) => x.tipo === 'livro'), n = noLivro().length, tem = eu.livro;
  $('s-livro').hidden = !s && !tem; if ($('s-livro').hidden) return;
  $('t-livro').textContent = (tem ? tem.servico : s).nome;
  $('lv-desc').textContent = tem ? 'O livro é seu desde ' + dia(tem.publicado) + '. Ele cresce a cada resposta, sem pagar de novo.' : descDe(s);
  $('lv-tem').textContent = (tem ? 'Hoje ele tem ' : 'Hoje ele teria ') + (n ? quantas(n) : 'só a capa, porque ainda não há resposta publicada') + '.' + (tem ? '' : ' As fotos das cartas entram também. Áudio e outros arquivos entram só pelo nome.');
  $('lv-comprar').hidden = !!tem || !$('lv-caixa').hidden; $('lv-baixar').hidden = !tem; if (tem) $('lv-caixa').hidden = true;
  if (!tem) { $('lv-comprar').textContent = 'Comprar o livro, ' + custo(s.preco); $('lv-custo').textContent = 'Custa ' + custo(s.preco) + '. Você tem ' + eu.saldo.disponivel + '.' + (s.volta ? ' Na mesma hora voltam ' + creditos(s.volta) + '.' : ''); }
}
$('lv-comprar').onclick = () => {
  const s = eu.loja.servicos.find((x) => x.tipo === 'livro'), falta = s.preco - eu.saldo.disponivel;
  if (falta > 0) return falar('Faltam ' + creditos(falta) + '. Compre créditos primeiro.', true);
  $('lv-caixa').hidden = false; $('lv-comprar').hidden = true; $('lv-sim').focus(); falar($('lv-custo').textContent);
};
$('lv-nao').onclick = () => { $('lv-caixa').hidden = true; $('lv-comprar').hidden = false; $('lv-comprar').focus(); };
$('lv-sim').onclick = () => trabalhar($('lv-sim'), async () => {
  const s = eu.loja.servicos.find((x) => x.tipo === 'livro'); if (!s) throw new Error('O livro saiu da loja agora há pouco.');
  livroId = livroId || seloSorte(6);
  try { await pedir('PUT', '/api/pedido/' + livroId, { servico: s.id, preco: s.preco, dono: eu.loja.dono, cif: await seloFechar(eu.loja.dono, { servico: s.nome }), copia: await seloFechar(eu.pub, { servico: s.nome }) }); } catch (e) { if (e.status) livroId = ''; throw e; }
  livroId = ''; await atualizar(); $('lv-baixar').focus(); falar('O livro é seu.' + (s.volta ? ' Voltaram ' + creditos(s.volta) + ' para o seu saldo.' : '') + ' Já dá para baixar.');
});
/** Uma parte do livro: a pergunta da pessoa e o que foi publicado para ela. Nada além disso entra. fotos: as que vieram. */
function parteDoLivro(p, fotos) {
  const q = abertas.get('q' + p.id) || {}, nota = p.nota && abertas.get('n' + p.nota), perg = q.pergunta || (nota && nota.texto), de = p.sobre && eu.pedidos.find((x) => x.id === p.sobre), b = [];
  if (de) b.push(['P', 'Sobre a resposta de ' + de.servico.nome + ', de ' + dia(de.publicado) + '.']);
  if (perg || p.voz) b.push(['H3', 'Pergunta'], ['P', perg || 'Feita em áudio.']);
  b.push(['H3', 'Resposta']);
  daResposta(p).forEach(([i, fecho]) => {
    if (fecho) b.push(['H4', FECHO]);
    if (i.foto && abertas.get(i.id)) {
      const o = abertas.get(i.id), f = fotos.get(i.id), leitura = textoDe(p, i);
      b.push(['H4', o.nome]);
      if (f) b.push(['IMG', { bytes: f, alt: o.alt ? String(o.alt) : 'Foto das cartas de ' + o.nome + '. Os nomes estão a seguir.' }]);
      if ((o.cartas || []).length) b.push(['P', 'Cartas: ' + o.cartas.join('; ') + '.']);
      if (leitura) b.push(['P', leitura]);
      return;
    }
    const o = abertas.get(i.id), t = i.tipo === 'texto' ? o && o.texto : textoDe(p, i);
    if (!o) b.push(['P', 'Uma parte da resposta não abriu.']);
    else if (t) b.push(['P', t]);
    else if (i.som) b.push(['P', 'Junto da resposta foi um áudio de ' + adFala(Number(o.dur) || 0) + (i.ia ? ', com voz gerada por inteligência artificial' : '') + '.']);
    else { const tipo = TIPO_FALADO(o.mime || ''); b.push(['P', tipo[0].toUpperCase() + tipo.slice(1) + ' entregue na página: ' + o.nome + '.']); }
  });
  return { titulo: p.servico.nome + ', ' + dia(p.publicado), blocos: b };
}
$('lv-baixar').onclick = () => trabalhar($('lv-baixar'), async () => {
  await atualizar(); if (!eu.livro) throw new Error('A compra do livro foi desfeita.');
  const l = noLivro(), titulo = 'Livro de leituras de ' + eu.nome, fotos = new Map(); let faltou = 0;
  if (l.some((p) => p.itens.some((i) => i.foto))) falar('Juntando as fotos.');
  for (const p of l) for (const i of p.itens) if (i.foto && abertas.get(i.id)) try { fotos.set(i.id, await fotoDe(p, i)); } catch (e) { faltou++; }
  const pdf = livroPdf({ titulo, rodape: eu.loja.nome, secoes: l.map((p) => parteDoLivro(p, fotos)), abertura: [eu.loja.nome, l.length ? quantas(l.length) + ', ' + 'de ' + [...new Set([dia(l[0].publicado), dia(l[l.length - 1].publicado)])].join(' a ') + (l.length > 1 ? ', da mais antiga para a mais nova' : '') + '.' : 'Ainda não há resposta publicada.', 'Versão de ' + dia(Date.now()) + '. O livro cresce a cada resposta nova: baixe de novo na sua página.'] });
  const url = URL.createObjectURL(new Blob([pdf], { type: 'application/pdf' })), a = el('a', { href: url, download: titulo.replace(/[\\/:*?"<>|]+/g, '') + '.pdf', hidden: true });
  document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 60000);
  falar('Livro pronto, com ' + quantas(l.length) + '. O PDF foi para os seus downloads.' + (faltou ? ' ' + (faltou === 1 ? 'Uma foto não veio' : faltou + ' fotos não vieram') + ': baixe de novo mais tarde.' : ''));
});

// ---------------------------------------------------------------- algo deu errado?
const relato = { pedido: '', chave: '', id: '', aviso: null, lido: false }; // lido: se a Muse lia, quando a pessoa abriu o formulário e pôde ler o aviso
const AVISO_COMUM = ' Não escreva aqui o seu nome, telefone, pergunta, resposta nem dados de pagamento. O problema, com outras palavras e sem dizer de quem veio, pode entrar na lista pública de defeitos do aplicativo.';
async function desenharRelato() {
  const p = relato.pedido && eu.pedidos.find((x) => x.id === relato.pedido); if (!p) relato.pedido = '';
  $('rl-sobre').hidden = $('rl-outro').hidden = !p; $('rl-sobre').textContent = p ? 'Sobre o pedido ' + p.servico.nome + ', ' + dia(p.criado) + '.' : '';
  if (relato.aviso !== eu.triagem) { relato.aviso = eu.triagem; $('rl-aviso').textContent = (eu.triagem ? 'Antes de enviar: a Muse, uma inteligência artificial da empresa Meta, vai ler este relato para fazer a triagem. Quem atende também lê. Com o relato, o seu nome e os seus pedidos não vão para ela.' : 'Antes de enviar: só quem atende vai ler este relato.') + AVISO_COMUM; }
  for (const r of eu.relatos) await abrirUm('r' + r.id, r.copia);
  $('rl-meus').hidden = !eu.relatos.length;
  parte('relatos', eu.relatos, $('rl-lista'), () => eu.relatos.map((r) => el('li', {}, el('strong', {}, 'Relato ' + r.numero + ', ' + dia(r.quando) + ': ' + LJ_RELATO.estados[r.estado].cliente), el('span', { classe: 'solto' }, LJ_RELATO.areas[r.area].nome + '. ' + ((abertas.get('r' + r.id) || {}).texto || '')))));
}
async function relatarSobre(p) {
  relato.pedido = p.id; $('rl-area').value = 'pedido'; await desenharRelato();
  if ($('rl-caixa').hidden) $('rl-abrir').click();
  $('rl-texto').focus(); falar('Relato. ' + $('rl-sobre').textContent);
}
$('rl-abrir').addEventListener('click', () => { relato.lido = !!eu.triagem; });
$('rl-outro').onclick = async () => { relato.pedido = ''; await desenharRelato(); $('rl-texto').focus(); falar('Relato sem pedido.'); };
$('rl-form').addEventListener('submit', (ev) => {
  ev.preventDefault();
  trabalhar($('rl-mandar'), async () => {
    const texto = $('rl-texto').value.trim(), area = $('rl-area').value; $('rl-erro').textContent = ''; $('rl-texto').removeAttribute('aria-invalid');
    if (!texto) { $('rl-erro').textContent = 'Escreva o que aconteceu.'; $('rl-texto').setAttribute('aria-invalid', 'true'); $('rl-texto').focus(); return falar('Escreva o que aconteceu.', true); }
    try {
      if (PREVIA) await pedir();
      await atualizar();
      if (relato.lido !== !!eu.triagem) { relato.lido = !!eu.triagem; $('rl-mandar').focus(); return falar('Não enviei ainda, porque mudou quem lê o relato. ' + $('rl-aviso').textContent + ' Se concordar, toque de novo em Enviar relato.', true); }
      const chave = JSON.stringify([texto, area, relato.pedido]); if (relato.chave !== chave) { relato.chave = chave; relato.id = seloSorte(6); } // o mesmo relato, tentado de novo, entra uma vez só
      const o = { texto }, r = await pedir('PUT', '/api/relato/' + relato.id, { area, pedido: relato.pedido || undefined, dono: eu.loja.dono, triagem: eu.triagem || undefined, cif: await seloFechar(eu.loja.dono, o), copia: await seloFechar(eu.pub, o), paraIa: eu.triagem ? await seloFechar(eu.triagem, o) : undefined });
      Object.assign(relato, { pedido: '', chave: '', id: '' }); $('rl-form').reset(); await atualizar().catch(() => {});
      $('rl-abrir').focus(); falar('Relato enviado, número ' + r.numero + '. Agradeço o aviso.');
    } catch (e) { const m = e.message + (/texto continua/.test(e.message) ? '' : ' O seu texto continua aqui.'); $('rl-erro').textContent = m; throw new Error(m); }
  });
});

// ---------------------------------------------------------------- minha conta
$('fechada-de-novo').onclick = () => { segredo = location.hash.slice(1) || segredo; entrar(); };
$('aceitar').onclick = () => trabalhar($('aceitar'), async () => { await pedir('POST', '/api/aceite', { versao: LJ_PRIVACIDADE }); await entrar(); $('nome').focus(); });
// o link é a chave da página: só entra na tela, e no leitor, quando a pessoa pede
const porLink = () => { $('k-link').value = $('k-caixa').hidden ? '' : linkDe(segredo); };
$('k-mostrar').addEventListener('click', porLink);
$('k-copiar').onclick = async () => {
  try { await navigator.clipboard.writeText(linkDe(segredo)); falar('Link copiado.'); } catch (e) { if ($('k-caixa').hidden) $('k-mostrar').click(); await copiar($('k-link'), 'Link copiado.'); }
};
$('k-lembrar').onchange = () => { lembrar($('k-lembrar').checked ? segredo : ''); falar($('k-lembrar').checked ? 'Lembrada neste aparelho.' : 'Esquecida neste aparelho. Guarde o link.'); };
$('k-trocar').onclick = () => trabalhar($('k-trocar'), async () => {
  const n = await seloTrocar(priv);
  await pedir('POST', '/api/link', n.corpo);
  const lembra = lembrada() === segredo;
  segredo = n.segredo; ({ auth, k } = await seloLink(segredo)); history.replaceState(null, '', '/c#' + segredo); if (lembra) lembrar(segredo);
  porLink(); $('k-copiar').focus(); falar('Link trocado. O antigo não abre mais. Copie e guarde o novo.', true);
});
$('tg-ligar').onclick = () => trabalhar($('tg-ligar'), async () => { const r = await pedir('POST', '/api/telegram', {}); if (!/^https:\/\/t\.me\//.test(r.link)) return; $('tg-link').href = r.link; $('tg-link').hidden = false; $('tg-ligar').hidden = true; $('tg-link').focus(); });
$('tg-parar').onclick = () => trabalhar($('tg-parar'), async () => { await pedir('DELETE', '/api/telegram'); await atualizar(); $('tg-ligar').focus(); falar('Avisos parados.'); });
$('d-baixar').onclick = () => trabalhar($('d-baixar'), async () => {
  await atualizar();
  const m = await seloAbrir(priv, eu.meu), o = { nome: eu.nome, contato: m.contato, nascimento: m.nascimento, desde: new Date(eu.desde).toISOString(), saldo: eu.saldo, extrato: eu.extrato, compras: eu.compras.map(({ pix, ...c }) => c), pedidos: eu.pedidos.map((p) => ({ servico: p.servico.nome, estado: p.estado, criado: new Date(p.criado).toISOString(), enviado: abertas.get('q' + p.id), motivo: (abertas.get('m' + p.id) || {}).texto, resposta: p.itens.map((i) => abertas.get(i.id)), depoimento: eu.falas[p.id] })), relatos: eu.relatos.map((r) => ({ numero: r.numero, area: LJ_RELATO.areas[r.area].nome, estado: LJ_RELATO.estados[r.estado].cliente, criado: new Date(r.quando).toISOString(), texto: (abertas.get('r' + r.id) || {}).texto })) };
  const a = el('a', { href: URL.createObjectURL(new Blob([JSON.stringify(o, null, 2)], { type: 'application/json' })), download: 'meus-dados.json' });
  document.body.append(a); a.click(); a.remove(); falar('Arquivo com os seus dados pronto.');
});
$('d-apagar').onclick = () => { $('d-texto').textContent = 'Isto apaga agora o seu nome, os pedidos, as respostas e os arquivos. ' + (eu.saldo.disponivel + eu.saldo.reservado ? 'Você perde ' + creditos(eu.saldo.disponivel + eu.saldo.reservado) + '. Se quiser o dinheiro de volta, peça antes. ' : '') + 'Não dá para desfazer.'; $('d-caixa').hidden = false; $('d-campo').value = ''; $('d-campo').focus(); falar($('d-texto').textContent, true); };
$('d-nao').onclick = () => { $('d-caixa').hidden = true; $('d-apagar').focus(); };
$('d-sim').onclick = () => trabalhar($('d-sim'), async () => {
  if ($('d-campo').value.trim().toLowerCase() !== 'apagar') { $('d-campo').focus(); throw new Error('Escreva apagar para confirmar.'); }
  await pedir('DELETE', '/api/eu'); lembrar(''); clearInterval(relogio); segredo = ''; history.replaceState(null, '', '/c');
  fechar('Seus dados foram apagados desta loja.'); $('nome').textContent = 'Tudo apagado'; $('fechada-de-novo').hidden = true;
});
// enquanto algo espera, confere sozinho a cada meio minuto, com a página à vista
const relogio = setInterval(() => { if (document.hidden || !eu || $('corpo').hidden) return; if (eu.compras.some((c) => c.estado === 'avisou') || eu.pedidos.some((p) => ['novo', 'aceito'].includes(p.estado))) atualizar(true).catch(() => {}); }, window.__ritmo || 30000);
document.addEventListener('visibilitychange', () => { if (!document.hidden && eu && !$('corpo').hidden) atualizar(true).catch(() => {}); });
window.addEventListener('hashchange', () => { if (location.hash.slice(1) !== segredo) location.reload(); });
entrar();
