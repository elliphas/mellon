// Ânima: a área Loja (servidor em loja/). Carregado depois de selo.js, loja-dados.js, arquivo.js e conector-gerir.js.
//
// Regras:
//   Desligada de fábrica. Sem ligar, nada sai do aparelho, nem a chave Pix.
//   O token do bot é usado uma vez, para provar que a loja é sua, e não fica guardado. Vai só um resumo dele.
//   A chave que abre as perguntas nasce e fica aqui (fora da cópia de segurança). Resposta e arquivo saem já fechados para aquela pessoa.
//   O saldo mora no servidor: aqui só aparece. Repetir um toque não faz duas vezes.
'use strict';

// os links antigos, em https://anima-loja.valfenda-sam.workers.dev, continuam valendo (mesma loja)
const SERVIDOR_LOJA = typeof window.__servidorLoja === 'string' ? window.__servidorLoja : 'https://animaescuta.com.br';
const LJ_CHAVE = 'anima.loja', LJ_FICHAS = 'anima.lojaFichas'; // {chave, pub, priv} e {cliente: {ficha, perfil}}
const lj = { dados: null, quando: 0, pedido: '', cliente: '', item: null, abertos: new Map(), refs: {}, textos: {}, indo: false };
const ljEu = () => { const c = guardado(LJ_CHAVE, null); return c && c.ligada && SERVIDOR_LOJA ? c : null; };
const ljReais = (c) => 'R$ ' + (c / 100).toFixed(2).replace('.', ',').replace(/\B(?=(\d{3})+,)/g, '.');
const ljCred = (n) => csPlural(n, 'crédito', 'créditos');
const ljCusto = (n) => (n ? ljCred(n) : 'sem custo');
const ljDia = (iso) => iso.split('-').reverse().join('/');
const ljQuando = (t) => csData(t) + ' às ' + new Date(t).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
const ljClienteDe = (id) => (lj.dados ? lj.dados.clientes.find((c) => c.id === id) : null) || null;
const ljNome = (id) => { const c = ljClienteDe(id); return c ? c.nome : 'consulente que saiu'; };
const ljPedidoDe = (id) => (lj.dados ? lj.dados.pedidos.find((p) => p.id === id) : null) || null;
const LJ_ESTADO = { novo: 'novo', aceito: 'aceito', publicado: 'respondido', recusado: 'recusado', cancelado: 'a pessoa desistiu', aguardando: 'esperando o pagamento', avisou: 'diz que pagou', pago: 'paga', negado: 'não encontrada', devolvido: 'devolvida', desfeito: 'compra desfeita' };
const ljLivro = (p) => p.servico.tipo === 'livro', ljSituacao = (p) => (ljLivro(p) && p.estado === 'publicado' ? 'comprado' : LJ_ESTADO[p.estado]);

async function ljPedir(metodo, caminho, corpo) {
  const bin = corpo instanceof Uint8Array, eu = guardado(LJ_CHAVE, null);
  let r;
  try { r = await fetch(SERVIDOR_LOJA + '/api/dono' + caminho, { method: metodo, cache: 'no-store', headers: Object.assign({ Authorization: 'Bearer ' + (eu ? eu.chave : '') }, corpo ? { 'Content-Type': bin ? 'application/octet-stream' : 'application/json' } : {}), body: corpo ? (bin ? corpo : JSON.stringify(corpo)) : undefined }); } catch (e) { throw new Error('Sem resposta da loja. Confira a internet e tente de novo.'); }
  if (/^\/(audio|resposta|flyer|copia\/parte)\//.test(caminho) && metodo === 'GET' && r.ok) return new Uint8Array(await r.arrayBuffer());
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw Object.assign(new Error(j.erro || 'A loja respondeu ' + r.status + '. Tente de novo.'), { status: r.status });
  return j;
}
const ljAgir = (o) => ljPedir('POST', '/acao', o);

// ---------------------------------------------------------------- montar a tela
/** Elemento com texto sempre por texto: nada de consulente vira HTML. */
function ljEl(tag, props, ...filhos) {
  const e = document.createElement(tag);
  Object.entries(props || {}).forEach(([k, v]) => { if (v === undefined || v === null || v === false) return; if (k === 'classe') e.className = v; else if (k in e && k !== 'list') e[k] = v; else e.setAttribute(k, v === true ? '' : v); });
  filhos.flat().forEach((f) => { if (f || f === 0) e.append(f); });
  return e;
}
const ljP = (t, classe) => ljEl('p', { classe }, t);
/** Botão que não aceita dois toques e diz o erro em voz alta. */
function ljBotao(texto, fazer, classe) {
  const b = ljEl('button', { classe }, texto); b.dataset.lj = texto;
  b.onclick = async (ev) => {
    const b = ev.currentTarget; // e não o botão criado aqui: o ljPor pode ter mantido o que já estava na tela
    if (b.getAttribute('aria-disabled') === 'true') return;
    b.setAttribute('aria-disabled', 'true');
    try { await fazer(b); } catch (e) { falar(e.message || 'Algo falhou. Tente de novo.', true); } finally { b.removeAttribute('aria-disabled'); }
  };
  return b;
}
/** Um botão com a explicação embaixo, ligada a ele para o leitor de tela. */
function ljComAjuda(b, id, texto) { b.setAttribute('aria-describedby', id); return ljEl('div', {}, b, ljEl('p', { id, classe: 'ajuda' }, texto)); }
const LJ_VIVO = 'input,textarea,select,canvas,img,audio,video,progress,[id]';
const ljIgual = (a, b) => a.nodeType === 1 && b.nodeType === 1 && !b.matches(LJ_VIVO) && !b.querySelector(LJ_VIVO) && a.outerHTML === b.outerHTML;
/** Deixa cx com os filhos novos, mantendo no lugar os que não mudaram: trocar um botão igual por outro tiraria dele o foco do TalkBack e o dedo que já está em cima. */
function ljMesclar(cx, novos) {
  let aqui = cx.firstChild;
  novos.forEach((n) => {
    let v = aqui; while (v && !ljIgual(v, n)) v = v.nextSibling;
    if (v) {
      while (aqui !== v) { const fora = aqui; aqui = aqui.nextSibling; fora.remove(); }
      const de = n.querySelectorAll('*'); [v, ...v.querySelectorAll('*')].forEach((x, i) => { x.onclick = (i ? de[i - 1] : n).onclick; }); aqui = v.nextSibling;
    } else if (aqui && aqui.nodeName === 'UL' && n.nodeName === 'UL') { const l = aqui; aqui = aqui.nextSibling; ljMesclar(l, [...n.childNodes]); } else cx.insertBefore(n, aqui);
  });
  while (aqui) { const fora = aqui; aqui = aqui.nextSibling; fora.remove(); }
}
/** Troca o conteúdo sem perder o foco: volta ao mesmo botão ou, se ele sumiu, ao título da tela. */
function ljPor(id, filhos) {
  const cx = $(id), f = document.activeElement, dentro = f && f !== document.body && cx.contains(f), rot = dentro && f.dataset.lj, novos = filhos.flat().filter(Boolean);
  if (cx.querySelector(LJ_VIVO) || novos.some((n) => n.matches(LJ_VIVO) || n.querySelector(LJ_VIVO))) cx.replaceChildren(...novos); else ljMesclar(cx, novos);
  if (!dentro || cx.contains(f)) return;
  const n = rot && [...cx.querySelectorAll('[data-lj]')].find((x) => x.dataset.lj === rot), h = document.querySelector('#tela-' + telaAtual + ' h2');
  if (n) n.focus(); else if (h) h.focus();
}
const ljLista = (l) => ljEl('ul', { classe: 'lista' }, l.map((x) => ljEl('li', {}, x)));

/** Traz tudo do servidor e redesenha a tela aberta. */
async function ljAtualizar() {
  const d = await ljPedir('GET', '');
  lj.dados = d; lj.quando = Date.now(); ljBotaoInicio(); lcQuieto(); pmQuieto(); muQuieto(true);
  const nova = lhAvisar(); if (nova) setTimeout(() => falar(nova), 1500); // depois do que a tela ou o botão disser
  if (LJ_TELAS[telaAtual]) await LJ_TELAS[telaAtual]();
}
const ljSo = (o, ks) => Object.fromEntries(ks.map((k) => [k, o[k]]));
/** Compara sem ligar para a ordem dos campos. */
const ljMesmo = (a, b) => a === b || (!!a && !!b && typeof a === 'object' && typeof b === 'object' && Array.isArray(a) === Array.isArray(b) && [...new Set(Object.keys(a).concat(Object.keys(b)))].every((k) => ljMesmo(a[k], b[k])));
const ljMudouLa = (nomes) => perguntar('A loja mudou enquanto esta tela estava aberta: ' + nomes + '. Pôr o que está nesta tela por cima?', { sim: 'Pôr o meu' });
const LJ_NAO_PUS = 'Não guardei. Agora a tela mostra o que está na loja.';
/** Guarda só o que mudou em relação ao que a tela mostrava (de). Se a loja mudou nesse meio-tempo, pela conversa ou pelo bot, pergunta em vez de pôr a cópia velha por cima. Falso se a pessoa não quis. */
async function ljGuardarConfig(novo, de) {
  const ks = Object.keys(novo).filter((k) => !ljMesmo(novo[k], de[k])); if (!ks.length) return true;
  const vai = ljSo(novo, ks), mandar = (c) => ljPedir('PUT', '/config', Object.assign({ de: ljSo(c, ks) }, vai));
  try { await mandar(de); } catch (e) {
    if (e.status !== 412) throw e;
    const c = (await ljPedir('GET', '')).config, mudou = ks.filter((k) => !ljMesmo(c[k], de[k]));
    if (!(await ljMudouLa(mudou.map((k) => (k === 'avulso' ? 'quantidade à escolha' : LJ_REGRAS.CHAVES.includes(k) ? LJ_REGRAS.falarCaminho(c, k) : k)).join(', ')))) return false;
    await mandar(c);
  }
  return true;
}
/** O que o Claude ou a Muse mudou direto, com Loja na hora: fica na tela Loja, e o que é novo é falado uma vez. */
const LJ_NAHORA = 'anima.lojaNaHoraVisto', lhQuem = (x) => (x.de === 'claude' ? 'O Claude' : 'A Muse');
const lhItem = (i) => (/^apagar /.test(i.campo) ? i.campo : i.campo + ': de ' + i.de + ' para ' + i.para) + '.';
function lhAvisar() {
  const l = (lj.dados && lj.dados.naHora) || [], visto = guardado(LJ_NAHORA, 0), novas = l.filter((x) => x.n > visto); if (!novas.length) return '';
  guardar(LJ_NAHORA, l[0].n); const itens = novas.flatMap((x) => x.itens.map((i) => i.campo));
  return [...new Set(novas.map(lhQuem))].join(' e ') + ' mudou a loja pela conversa: ' + itens.slice(0, 5).join('; ') + (itens.length > 5 ? ' e mais ' + (itens.length - 5) : '') + '. Os detalhes estão em Loja, Mudou pela conversa.';
}
const lhNaTela = () => { const l = lj.dados.naHora || []; return l.length ? [ljEl('h3', { id: 'lj-nahora' }, 'Mudou pela conversa'), ljLista(l.slice(0, 10).map((x) => lhQuem(x) + ', ' + ljQuando(x.quando) + '. ' + x.itens.map(lhItem).join(' ') + (x.mais ? ' E mais ' + x.mais + '.' : '')))] : []; };
async function ljFazer(o, antes) { const r = await ljAgir(o); if (antes) antes(); await ljAtualizar(); falar(r.texto); return r; }
/** Mostra o que já sabe e busca o novo. */
function ljAbrir(nome) {
  if (!ljEu()) { if (nome !== 'loja') { ir('loja', true); return; } LJ_TELAS.loja(); return; }
  if (lj.dados) LJ_TELAS[nome]();
  if (window.__lojaParada) return;
  ljAtualizar().catch((e) => { if (telaAtual === nome) { $('lj-estado').textContent = e.message; falar(e.message, true); } });
}
const ljPedidosAbertos = () => (lj.dados ? lj.dados.pedidos.filter((p) => ['novo', 'aceito'].includes(p.estado)).sort((a, b) => a.prazo - b.prazo) : []);
const ljEsperando = () => (lj.dados ? lj.dados.compras.filter((c) => c.estado === 'avisou').length + ljPedidosAbertos().length + lj.dados.depoimentos.filter((x) => x.estado === 'novo').length + lrEsperam().length + pmMudancas().length : 0);
function ljBotaoInicio() {
  const n = ljEsperando(), ped = ljPedidosAbertos().length, mais = n - ped; // sempre à vista: desligada, leva a ligar
  const t = 'Loja' + (n ? ', ' + [ped && csPlural(ped, 'pedido', 'pedidos'), mais && csPlural(mais, ped ? 'outra coisa' : 'coisa', ped ? 'outras coisas' : 'coisas')].filter(Boolean).join(' e ') + (n === 1 ? ' espera você' : ' esperam você') : ''); if ($('b-inicio-loja').textContent !== t) $('b-inicio-loja').textContent = t;
}

const LJ_TELAS = {};
// ---------------------------------------------------------------- a primeira tela
LJ_TELAS.loja = () => {
  const eu = ljEu(), d = lj.dados;
  $('lj-sem-servidor').hidden = !!SERVIDOR_LOJA; if (!SERVIDOR_LOJA) { $('lj-ligar-caixa').hidden = $('lj-painel').hidden = true; $('lj-estado').textContent = 'Ainda não há uma loja neste aparelho.'; return; }
  $('lj-ligar-caixa').hidden = !!eu; $('lj-painel').hidden = !eu || !d;
  if (!eu) { $('lj-estado').textContent = 'A loja está desligada neste aparelho.'; $('lj-pix-vai').textContent = CFG.pixChave ? 'Ao ligar, a chave Pix, o nome e a cidade que estão em Perfil e ajustes, Pagamentos e arquivo, Pagamentos saem deste aparelho e ficam no servidor da loja. Ele precisa deles para montar o código que a pessoa paga. Ela vê a chave ao pagar.' : 'Falta a chave Pix. Ponha em Perfil e ajustes, Pagamentos e arquivo, Pagamentos. Ao ligar, ela sai deste aparelho e fica no servidor da loja, que monta o código que a pessoa paga.'; return; }
  if (!d) { $('lj-estado').textContent = 'Buscando.'; return; }
  const c = d.config, compras = d.compras.filter((x) => x.estado === 'avisou'), ped = ljPedidosAbertos(), dep = d.depoimentos.filter((x) => x.estado === 'novo');
  $('lj-estado').textContent = (!c.pix ? 'Falta a chave Pix: a loja ainda não abre. Veja em Ajustes da loja.' : c.pausada ? 'Loja em pausa.' + (c.volta ? ' Volta em ' + ljDia(c.volta) + '.' : '') : 'Loja aberta.') + ' ' + csPlural(ped.length, 'pedido', 'pedidos') + ' sem resposta, ' + csPlural(compras.length, 'compra', 'compras') + ' para conferir.' + (d.telegram ? '' : ' Seu Telegram ainda não está ligado ao bot.') + (d.avisoUso ? ' ' + d.avisoUso : '');
  ljPor('lj-esperando', [
    ped.length && ljEl('h3', {}, 'Pedidos sem resposta'),
    ped.length && ljLista(ped.map(ljBotaoPedido)), // por prazo: o que vence antes vem primeiro
    compras.length && ljEl('h3', {}, 'Compras para conferir'),
    compras.map((o) => ljEl('div', { classe: 'barra-consulta' }, ljEl('h4', {}, ljNome(o.cid) + ', ' + ljReais(o.valor)), ljP(o.nome + ', ' + ljCred(o.creditos) + '. Avisou em ' + ljQuando(o.avisou || o.criado) + '. Confira no banco antes.'),
      ljBotao('Recebi ' + ljReais(o.valor) + ' de ' + ljNome(o.cid), () => ljFazer({ acao: 'aprovar', id: o.id }), 'principal'), ljBotao('Não recebi de ' + ljNome(o.cid), () => ljFazer({ acao: 'negar', id: o.id })))),
    pmAviso(),
    flAviso(),
    lrAviso(),
    dep.length && ljEl('h3', {}, 'Depoimentos novos'),
    dep.map((x) => ljDepoimento(x)),
    !compras.length && !ped.length && !dep.length && !lrEsperam().length && !pmMudancas().length && !flSugeridos().length && ljP('Nada esperando você.'),
    lhNaTela()
  ]);
  const f = d.resumo; $('lj-resumo').textContent = 'Neste mês entraram ' + ljReais(f.valorMes) + ', em ' + csPlural(f.vendasMes, 'venda', 'vendas') + '. ' + csPlural(f.entregues, 'pedido respondido', 'pedidos respondidos') + '. Ainda por entregar: ' + ljCred(f.livres + f.reservados) + '.';
  $('lj-claude').hidden = !lcVai('loja_ajustes');
  $('lj-pausar').textContent = c.pausada ? 'Abrir a loja de novo' : 'Pausar a loja';
};
/** De quem há rascunho, para dizer no botão do pedido. */
function ljComRascunho(p) { const l = [...new Set(lcRascunhos(p).map(lcDe).concat(pmRascunho(p) ? 'da Muse' : []))].sort(); return l.length ? ', com rascunho ' + l.join(' e ') : ''; }
const ljBotaoPedido = (p) => { const b = ljBotao(ljNome(p.cid) + ': ' + p.servico.nome + ', ' + ljSituacao(p) + (['novo', 'aceito'].includes(p.estado) ? ', prazo ' + ljQuando(p.prazo) + ljComRascunho(p) : ', ' + csData(p.publicado || p.criado)), () => ljAbrirPedido(p.id)); return b; };
function ljDepoimento(x) {
  const nome = ljNome(x.cid);
  return ljEl('div', { classe: 'barra-consulta' }, ljEl('h4', {}, 'De ' + nome + ', ' + csData(x.quando)), ljP(x.texto, 'texto-loja'), ljP(!x.autoriza ? 'Só para você: a pessoa não autorizou publicar.' : (x.estado === 'publicado' ? 'Está na página da loja' : 'Pode publicar') + (x.assina ? ', com o primeiro nome.' : ', sem o nome.')),
    x.autoriza && x.estado !== 'publicado' && ljBotao('Publicar na loja o depoimento de ' + nome, () => ljFazer({ acao: 'depoimento', id: x.id, sim: true }), 'principal'),
    x.estado !== 'guardado' && ljBotao((x.estado === 'publicado' ? 'Tirar da loja' : x.autoriza ? 'Não publicar' : 'Já li') + ': depoimento de ' + nome, () => ljFazer({ acao: 'depoimento', id: x.id, sim: false })));
}
$('lj-ligar').onclick = async () => {
  if (lj.indo) return;
  const token = $('lj-token').value.replace(/\s+/g, '');
  if (!/^[0-9A-Za-z:_-]{10,100}$/.test(token)) { falar('Cole o token que o BotFather deu.', true); $('lj-token').focus(); return; }
  if (CFG.pixChave && !(await perguntar('Ligar a loja? A chave Pix, o nome e a cidade de Pagamentos vão para o servidor da loja.', { sim: 'Ligar' }))) return;
  lj.indo = true; falar('Ligando.');
  try {
    const antes = guardado(LJ_CHAVE, null), eu = antes || Object.assign({ chave: seloSorte(32) }, await seloPar());
    guardar(LJ_CHAVE, Object.assign({}, eu, { ligada: false })); // guardada antes: se a resposta se perder, ligar de novo usa a mesma
    const r = await ljPedir('POST', '/ativar', { prova: seloHex(await seloResumo('anima-loja:' + token)), pub: eu.pub });
    guardar(LJ_CHAVE, Object.assign({}, eu, { ligada: true })); $('lj-token').value = '';
    if (CFG.pixChave && !r.havia) await ljMandarPix();
    await ljAtualizar(); document.querySelector('#tela-loja h2').focus();
    falar('Loja ligada.' + (r.aviso ? ' ' + r.aviso : ' Agora ligue o seu Telegram, em Ajustes da loja.'));
  } catch (e) { falar(e.message, true); } finally { lj.indo = false; }
};
const ljMandarPix = () => ljPedir('PUT', '/config', { pix: { chave: CFG.pixChave, tipo: CFG.pixTipo || 'aleatoria', nome: CFG.pixNome || '', cidade: CFG.pixCidade || '' } });
$('lj-atualizar').onclick = () => { falar('Buscando.'); ljAtualizar().then(() => falar($('lj-estado').textContent)).catch((e) => falar(e.message, true)); };
$('lj-copiar').onclick = async () => { try { await navigator.clipboard.writeText(SERVIDOR_LOJA + '/'); falar('Link da loja copiado. É este que você divulga.'); } catch (e) { A.mandarTexto(SERVIDOR_LOJA + '/'); } };
$('lj-pausar').onclick = async () => {
  try {
    const c = lj.dados.config;
    if (c.pausada) { const foi = await ljGuardarConfig({ pausada: false, volta: '' }, c); await ljAtualizar(); falar(foi ? 'Loja aberta.' : LJ_NAO_PUS); return; }
    const t = await perguntar('Pausar a loja? Ninguém compra nem pede, e as páginas de consulentes continuam abrindo.', { campo: true, rotulo: 'Recado para consulentes, se quiser', sim: 'Pausar' });
    if (t === null) return;
    const foi = await ljGuardarConfig({ pausada: true, volta: '', avisoPausa: t }, c); await ljAtualizar(); falar(foi ? 'Loja em pausa.' : LJ_NAO_PUS);
  } catch (e) { falar(e.message, true); }
};
['loja-pedidos', 'loja-clientes', 'loja-precos', 'loja-aparencia', 'loja-faq', 'loja-ajustes', 'loja-fecho', 'loja-depoimentos'].forEach((t) => { $('lj-ir-' + t.slice(5)).onclick = () => ir(t); });

// ---------------------------------------------------------------- todos os pedidos e compras, e depoimentos
LJ_TELAS['loja-pedidos'] = () => {
  const d = lj.dados;
  ljPor('lp-lista', [ljEl('h3', {}, 'Pedidos'), d.pedidos.length ? ljLista(d.pedidos.map(ljBotaoPedido)) : ljP('Nenhum pedido ainda.'), ljEl('h3', {}, 'Compras'),
    d.compras.length ? d.compras.map((o) => ljEl('div', { classe: 'barra-consulta' }, ljP(ljNome(o.cid) + ', ' + o.nome + ', ' + ljReais(o.valor) + ', ' + csData(o.criado) + ': ' + LJ_ESTADO[o.estado] + '.'),
      ['aguardando', 'avisou', 'negado'].includes(o.estado) && ljBotao('Recebi ' + ljReais(o.valor) + ' de ' + ljNome(o.cid) + ', ' + csData(o.criado), async () => { if (await perguntar('Aprovar ' + ljCred(o.creditos) + ' para ' + ljNome(o.cid) + '?', { sim: 'Aprovar' })) await ljFazer({ acao: 'aprovar', id: o.id }); }),
      o.estado === 'pago' && ljBotao('Devolver a compra de ' + ljNome(o.cid) + ', ' + csData(o.criado), async () => { if (await perguntar('Devolver esta compra? Tiro ' + ljCred(o.creditos) + ' de ' + ljNome(o.cid) + '. O dinheiro você devolve pelo banco.', { sim: 'Devolver' })) await ljFazer({ acao: 'devolverCompra', id: o.id }); }))) : ljP('Nenhuma compra ainda.')]);
};
LJ_TELAS['loja-depoimentos'] = () => ljPor('ld-lista', lj.dados.depoimentos.length ? lj.dados.depoimentos.map(ljDepoimento) : [ljP('Nenhum depoimento ainda.')]);

// ---------------------------------------------------------------- um pedido
function ljAbrirPedido(id) { lj.pedido = id; ir('loja-pedido'); }
async function ljAbrirSelo(chave, selo, priv) { if (!selo) return null; if (!lj.abertos.has(chave)) { try { lj.abertos.set(chave, await seloAbrir(priv || ljEu().priv, selo)); } catch (e) { lj.abertos.set(chave, null); } } return lj.abertos.get(chave); }
/** O que só o dono abre do cadastro: {priv, contato, nascimento}. Nulo se a pessoa ainda não abriu a página depois da troca de aparelho. */
const ljSegredoDe = (c) => (c && c.minha ? ljAbrirSelo('c' + c.id + c.paraDono.slice(-12), c.paraDono) : Promise.resolve(null));
/** O nascimento que está no cadastro, se já foi aberto nesta sessão. */
const ljCadastro = (cid) => { const c = ljClienteDe(cid), s = c && c.minha && lj.abertos.get('c' + c.id + c.paraDono.slice(-12)); return (s && s.nascimento) || null; };
const ljNasc = (n) => [n.nome, n.data && ljDia(n.data), n.hora, n.lugar].filter(Boolean).join(', ') + '.';
LJ_TELAS['loja-pedido'] = async () => {
  const p = ljPedidoDe(lj.pedido); if (!p) { $('lq-titulo').textContent = 'Pedido'; ljPor('lq-corpo', [ljP('Este pedido não está mais na loja.')]); $('lq-responder').hidden = $('lq-mais-cx').hidden = true; return; }
  if (lj.textoDe !== p.id) { if (lj.textoDe) lj.textos[lj.textoDe] = $('lq-texto').value; $('lq-texto').value = lj.textos[p.id] || ''; lj.textoDe = p.id; } // o que se escreveu para uma pessoa não aparece no pedido de outra
  const nome = ljNome(p.cid), c = ljClienteDe(p.cid), q = await ljAbrirSelo('p' + p.id + p.cif.slice(-12), p.cif), nota = p.nota && await ljAbrirSelo('n' + p.nota.slice(-20), p.nota), aberto = ['novo', 'aceito'].includes(p.estado);
  const sg = p.itens.length ? await ljSegredoDe(c) : null, todos = p.itens.length ? (await ljPedir('GET', '/pedido/' + p.id).catch(() => p)).itens : [], itens = todos.filter((i) => !todos.some((x) => x.id === i.de)); // a versão escrita de um PDF anda com ele
  const ditos = [], sons = {}; for (const i of itens) { const o = sg && i.selo ? await ljAbrirSelo('i' + i.id, i.selo, sg.priv) : null; if (i.foto) { const l = []; for (const x of todos.filter((y) => y.de === i.id)) { const s = sg && x.selo && await ljAbrirSelo('i' + x.id, x.selo, sg.priv); if (s) l.push(s.texto); } ditos.push('Tiragem com foto das cartas' + (o ? ': ' + o.nome : '') + (l.length ? '\n' + l.join('') : '')); continue; } if (i.som) { ditos.push('Áudio da resposta' + (o ? ', de ' + adFala(o.dur) : '') + (i.ia ? ', com voz gerada por inteligência artificial' : '') + (i.foi ? '. Saiu da página, porque o prazo passou' : '')); sons[i.id] = o; continue; } ditos.push(i.tipo === 'texto' ? 'Texto' + (o ? ': ' + o.texto : '') : 'Arquivo' + (o ? ': ' + o.nome : '') + ', ' + (i.tam / 1048576).toFixed(1).replace('.', ',') + ' megabytes' + (todos.some((x) => x.de === i.id) ? ', com o texto para ler na página e no livro' : '')); }
  if (telaAtual !== 'loja-pedido' || lj.pedido !== p.id) return;
  $('lq-titulo').textContent = p.servico.nome + ', de ' + nome;
  const mexe = (rot, o, classe) => ljBotao(rot, () => ljFazer(Object.assign({ id: p.id }, o)), classe), linha = (i, k) => ljEl('div', {}, ljP(ditos[k], 'texto-loja'), lsDoItem(p, i, sons[i.id]), ljBotao('Tirar item ' + (k + 1), async () => { if (!i.pub || await perguntar('Tirar da página de ' + nome + '?', { sim: 'Tirar' })) await ljFazer({ acao: 'tirarItem', id: p.id, item: i.id }); }));
  if (ljLivro(p)) {
    const v = p.servico.volta || 0;
    ljPor('lq-corpo', [ljP('Situação: ' + ljSituacao(p) + ', em ' + ljQuando(p.criado) + '. ' + (p.servico.preco ? ljCred(p.servico.preco) : 'Sem custo') + (v ? ', com ' + ljCred(v) + ' de volta' : '') + '.'),
      p.estado === 'publicado' && ljP('O livro se monta sozinho, na página de ' + nome + ', com as perguntas e o que você publicou como resposta. Sua ficha, anotações e rascunhos nunca entram. Você não precisa fazer nada.'),
      p.estado === 'publicado' && ljBotao('Desfazer a compra do livro', async () => { if (await perguntar('Desfazer? ' + nome + ' recebe ' + ljCred(p.servico.preco) + ' de volta' + (v ? ', menos ' + ljCred(v) + ' que a compra deu' : '') + ', e o livro sai da página. As respostas continuam lá.', { sim: 'Desfazer' })) await ljFazer({ acao: 'desfazerLivro', id: p.id }); }, 'perigo')]);
    $('lq-responder').hidden = $('lq-mais-cx').hidden = true; return;
  }
  const rasc = itens.filter((i) => !i.pub), pubs = itens.filter((i) => i.pub);
  ljPor('lq-corpo', [
    ljP('Situação: ' + LJ_ESTADO[p.estado] + '. ' + (p.servico.preco ? ljCred(p.servico.preco) : 'Sem custo') + '. ' + (aberto ? 'Prazo: ' + ljQuando(p.prazo) + '.' : 'Pedido em ' + ljQuando(p.criado) + '.')),
    p.sobre && ljPedidoDe(p.sobre) && ljBotao('Ver a resposta a que se refere', () => ljAbrirPedido(p.sobre)),
    ljEl('h3', {}, 'O que a pessoa mandou'),
    q === null && ljP('Não consigo abrir neste aparelho. O pedido foi feito para outro: quando ' + nome + ' abrir a página, ele se ajusta sozinho.'),
    q && q.nascimento && ljP('Nascimento: ' + ljNasc(q.nascimento)), q && q.outra && ljP('Outra pessoa: ' + ljNasc(q.outra)),
    q && q.pergunta && ljP(q.pergunta, 'texto-loja'), q && q.detalhes && ljP('Contexto: ' + q.detalhes, 'texto-loja'),
    p.voz && ljP('Pergunta em áudio, ' + (p.voz.dur >= 60 ? Math.floor(p.voz.dur / 60) + ' min ' : '') + (p.voz.dur % 60) + ' s.'), nota && ljP('Anotada: ' + nota.texto),
    p.audio ? ljAudio(p) : p.voz && ljP('O áudio está na sua conversa com o bot.'),
    p.voz && ljBotao('Anotar a pergunta em uma linha', async () => { const t = await perguntar('A pergunta em uma linha, para o histórico. ' + nome + ' também vê.', { campo: true, rotulo: 'Pergunta', valor: nota ? nota.texto : '' }); if (t) await ljFazer({ acao: 'anotar', id: p.id, texto: t }); }),
    p.voz && aberto && !p.duas && mexe('São duas perguntas', { acao: 'duasPerguntas' }), p.duas === 'pediu' && ljP('Esperando a pessoa autorizar duas perguntas.'), p.duas === 'sim' && ljP('A pessoa autorizou duas perguntas.'), p.duas === 'nao' && ljP('A pessoa quer só uma pergunta.'),
    pubs.length && ljEl('h3', {}, 'Já publicado'), pubs.map((i) => linha(i, itens.indexOf(i))),
    rasc.length && ljEl('h3', {}, 'Rascunho, que só você vê'), rasc.map((i) => linha(i, itens.indexOf(i)))
  ]);
  $('lq-responder').hidden = !['novo', 'aceito', 'publicado'].includes(p.estado) || !c;
  await ljSegredoDe(c); lpPorRascunho(p); await ljMostrarTiragens(p); lsDesenhar(p); await lpTela(p, q, nota);
};
function ljAudio(p) {
  const cx = ljEl('div', {});
  cx.append(ljBotao('Ouvir a pergunta', async (b0) => {
    falar('Abrindo o áudio.'); const b = await seloAbrirBytes(ljEu().priv, await ljPedir('GET', '/audio/' + p.id));
    const a = ljEl('audio', { controls: true, src: URL.createObjectURL(new Blob([b], { type: 'audio/ogg' })), 'aria-label': 'Pergunta em áudio' });
    b0.parentNode.append(a); a.play().catch(() => a.focus());
  }));
  return cx;
}
async function ljPublicar(p) {
  const nome = ljNome(p.cid), gasta = p.estado !== 'publicado' && p.servico.preco;
  if (!(await perguntar('Publicar para ' + nome + '?' + (gasta ? ' ' + ljCred(p.servico.preco) + (gasta === 1 ? ' é gasto' : ' são gastos') + '.' : ''), { sim: 'Publicar' }))) { falar('Não publiquei. Ficou no rascunho.'); return false; }
  await ljFazer({ acao: 'publicar', id: p.id }); return true;
}
/** Texto ou arquivo no rascunho. O mesmo conteúdo, tentado de novo, entra uma vez só. */
async function ljGuardarTexto(p, t) {
  const k = p.id + '\n' + t, item = lj.refs[k] = lj.refs[k] || seloSorte(6);
  await ljAgir({ acao: 'responder', id: p.id, item, selo: await seloFechar(ljClienteDe(p.cid).pub, { texto: t }) }); delete lj.refs[k];
}
/** escrito: o mesmo conteúdo em texto. Vai antes, preso ao arquivo: a pessoa lê na página, e entra no Livro de leituras mesmo depois que o arquivo sair. */
async function ljGuardarArquivo(p, nome, mime, bytes, escrito) {
  if (bytes.length > LJ_MAX.arquivo) throw new Error('O arquivo tem ' + Math.round(bytes.length / 1048576) + ' megabytes. O limite é 20.');
  const pub = ljClienteDe(p.cid).pub, k = p.id + '\n' + nome + bytes.length, item = lj.refs[k] = lj.refs[k] || seloSorte(6), ts = (escrito || '').match(/[\s\S]{1,40000}/gu) || [];
  for (let i = 0; i < ts.length; i++) await ljAgir({ acao: 'responder', id: p.id, de: item, item: seloHex(await seloResumo(item + i)).slice(0, 12), selo: await seloFechar(pub, { texto: ts[i] }) });
  await ljPedir('PUT', '/arquivo/' + p.id + '/' + item + '?selo=' + encodeURIComponent(await seloFechar(pub, { nome, mime })), await seloFecharBytes(pub, bytes)); delete lj.refs[k];
}

// ---------------------------------------------------------------- as tiragens que vão com a resposta
// Vai a foto das cartas, os nomes e a leitura de cada tiragem (o recado dela). Anotação, nome da ficha e o resto da consulta nunca vão.
const ljIdFoto = async (pid, id) => seloHex(await seloResumo('foto:' + pid + ':' + id)).slice(0, 12); // sai do pedido e da tiragem: repetir não manda duas vezes. O conector faz a mesma conta
const ljConsultaDe = (p) => consultas.find((x) => (x.lojaPedidos || []).includes(p.id)) || null;
const ljDaTiragem = (h, leitura) => ({ id: h.id, h, nome: h.tiragem.nome + ' (' + (h.baralhoNome || 'baralho') + ')', leitura: String(leitura || '').trim() });
/** Os nomes das cartas, com a posição. */
function ljCartas(h) {
  const M = h.tiragem.montes;
  return h.cartas.map((c, i) => {
    if (!c) return '';
    const p = h.tiragem.pos[i] || {}, nome = c.nome + (c.inv ? ', invertida' : '');
    return M ? nomeDoMonte(M, p.monte).replace(' · ', ', ') + ': ' + nome : ehClar(h, i) ? papelClar(h, p) + ', ' + numeroNaMesa(h, i) + ': ' + nome : numeroNaMesa(h, i) + '. ' + (p.papel ? p.papel + ': ' : '') + nome;
  }).filter(Boolean);
}
/** O que ainda não foi para a loja: as tiragens do rascunho do Claude que está no campo ou, sem ele, as da consulta deste pedido. */
async function ljTiragensDe(p) {
  const r = lj.doClaude === p.id && lcRascunho(p), q = ljConsultaDe(p);
  return r && (r.tiragens || []).length ? ljFaltam(p, q, r.tiragens.map(lcTiragem)) : q ? ljTiragensDaConsulta(p, q) : [];
}
/** As da consulta, a principal antes das de apoio. */
const ljTiragensDaConsulta = (p, q) => ljFaltam(p, q, csItensDe(q).filter((x) => x.k === 'leitura').map((x) => ljDaTiragem(historico.find((h) => h.id === x.id), x.recado)).sort((a, b) => /\bapoio\b/i.test(a.h.tiragem.nome) - /\bapoio\b/i.test(b.h.tiragem.nome)));
async function ljFaltam(p, q, l) {
  const vao = [], irmaos = [p].concat(((q && q.lojaPedidos) || []).filter((id) => id !== p.id).map(ljPedidoDe).filter(Boolean));
  for (const x of l) {
    // foto ainda no rascunho sem a leitura dela é envio pela metade, e vai de novo
    let foi = false; for (const y of irmaos) { const f = await ljIdFoto(y.id, x.id), foto = y.itens.find((i) => i.id === f); if (foto && (foto.pub || !x.leitura || y.itens.some((i) => i.de === f))) foi = true; }
    if (!foi && x.h.cartas.some(Boolean)) vao.push(x);
  }
  return vao;
}
/** As caixas de leitura, uma por tiragem. Só se refazem quando a lista muda, para não perder o que se escreveu. */
async function ljMostrarTiragens(p) {
  const l = await ljTiragensDe(p), chave = p.id + (lj.doClaude === p.id ? ' claude ' : ' ') + l.map((x) => x.id).join(); if (lj.pedido !== p.id) return;
  if (lj.tirDe !== chave) { lj.tirDe = chave; lj.tir = l; ljDesenharTiragens(); }
}
function ljDesenharTiragens() {
  const l = lj.tir, sem = l.filter((x) => !acharBaralho(x.h.baralhoId)).map((x) => x.nome);
  $('lq-tiragens').hidden = !l.length; $('lq-texto-r').textContent = l.length ? 'Texto do final, que junta tudo' : 'Resposta em texto';
  $('lq-tiragens-d').textContent = csPlural(l.length, 'tiragem vai', 'tiragens vão') + ' junto. A pessoa vê a foto, os nomes das cartas e a leitura. Suas anotações não vão.' + (sem.length ? ' O baralho não está neste aparelho, e a foto sai só com os nomes em: ' + sem.join(', ') + '.' : '');
  $('lq-leituras').replaceChildren(...l.flatMap((x, k) => {
    const c = ljEl('textarea', { id: 'lq-l' + k, rows: '4', maxlength: '20000' }); c.value = x.leitura; c.oninput = () => { x.leitura = c.value.trim(); };
    return [ljEl('label', { for: 'lq-l' + k }, 'Leitura de ' + x.nome + ', carta por carta'), c, ljBotao('Não mandar ' + x.nome, async () => { lj.tir = lj.tir.filter((y) => y !== x); ljDesenharTiragens(); (lj.tir.length ? $('lq-tiragens-d') : $('lq-texto')).focus(); falar(x.nome + ' não vai.'); })];
  }));
}
const ljFoto = async (h) => ljEspremer(await desenharTiragem(Object.assign({}, h, { cliente: '' }), true));
/** Um desenho em JPEG, do maior tamanho que a loja aceita. */
async function ljEspremer(cv) {
  const foto = document.createElement('canvas'), cx = foto.getContext('2d');
  for (const [lado, q] of [[1600, 0.82], [1400, 0.74], [1200, 0.66], [1000, 0.6], [800, 0.5], [600, 0.4]]) {
    const k = Math.min(1, lado / Math.max(cv.width, cv.height)); foto.width = Math.round(cv.width * k); foto.height = Math.round(cv.height * k);
    cx.imageSmoothingQuality = 'high'; cx.drawImage(cv, 0, 0, foto.width, foto.height);
    const b = await new Promise((f) => foto.toBlob(f, 'image/jpeg', q)); if (b && b.size <= LJ_MAX.foto) return { bytes: new Uint8Array(await b.arrayBuffer()), w: foto.width, h: foto.height };
  }
  throw new Error('a imagem ficou grande demais');
}
const ljMandarFoto = async (p, id, selo, bytes) => { const pub = ljClienteDe(p.cid).pub; await ljPedir('PUT', '/arquivo/' + p.id + '/' + id + '?foto=1&selo=' + encodeURIComponent(await seloFechar(pub, selo)), await seloFecharBytes(pub, bytes)); };
/** Foto e leitura de uma tiragem, no rascunho. A leitura fica presa à foto. */
async function ljGuardarTiragem(p, x) {
  const pub = ljClienteDe(p.cid).pub, id = await ljIdFoto(p.id, x.id);
  let f; try { f = await ljFoto(x.h); } catch (e) { throw new Error('Não consegui montar a foto de ' + x.nome + ': ' + e.message + '. Desmarque Levar as fotos para mandar só o texto.'); }
  await ljMandarFoto(p, id, { nome: x.nome, mime: 'image/jpeg', w: f.w, h: f.h, cartas: ljCartas(x.h) }, f.bytes);
  if (x.leitura) await ljAgir({ acao: 'responder', id: p.id, de: id, item: seloHex(await seloResumo(id + x.leitura)).slice(0, 12), selo: await seloFechar(pub, { texto: x.leitura }) });
}
/** Primeiro o cálculo e cada tiragem, depois o texto que junta tudo. */
async function ljGuardarResposta(p, t, tir, calc) {
  if ((tir.length || calc) && !CFG.lojaSemFotos) falar(calc ? 'Montando as imagens.' : 'Montando as fotos das cartas.');
  if (calc) await lpGuardarCalculo(p, calc);
  for (const x of tir) if (!CFG.lojaSemFotos) await ljGuardarTiragem(p, x); else if (x.leitura) await ljGuardarTexto(p, x.nome + '\n' + x.leitura);
  if (t) await ljGuardarTexto(p, t);
}
$('lq-fotos').onchange = () => { CFG.lojaSemFotos = !$('lq-fotos').checked; salvarCfg(); falar(CFG.lojaSemFotos ? 'As imagens não vão. As leituras vão como texto.' : 'As imagens vão com a resposta.'); };
const ljTravar = (id, f) => { const b = $(id); b.onclick = async () => { if (lj.indo) return; lj.indo = true; try { await f(); } catch (e) { falar(e.message, true); } finally { lj.indo = false; } }; };
$('lq-arquivo').onchange = async () => {
  const f = $('lq-arquivo').files[0], p = ljPedidoDe(lj.pedido); if (!f || lj.indo) return;
  lj.indo = true; falar('Mandando ' + f.name + '.');
  try { await ljGuardarArquivo(p, f.name.slice(0, 120), f.type || 'application/octet-stream', new Uint8Array(await f.arrayBuffer())); await ljAtualizar(); falar(f.name + ' no rascunho.'); } catch (e) { falar(e.message, true); } finally { lj.indo = false; $('lq-arquivo').value = ''; }
};

ljTravar('ln-criar', async () => {
  const v = (x) => $('ln-' + x).value.trim(), erro = (x, msg) => { $('ln-' + x).focus(); throw new Error(msg); }, nome = v('nome');
  if (nome.length < 2) erro('nome', 'Escreva o nome completo.');
  const d = clData(v('data')); if (d === undefined) erro('data', 'Não entendi a data. Escreva dia, mês e ano, por exemplo 25/03/1990.');
  if (d && Date.UTC(d.y, d.m - 1, d.d) > Date.now()) erro('data', 'Essa data de nascimento ainda não chegou. Confira o ano.');
  if (mptHora(v('hora')) === undefined) erro('hora', 'Não entendi a hora. Escreva assim: 14:30.');
  const n = { nome, data: d ? ljDataIso(d.d + '/' + d.m + '/' + d.y) : '', hora: v('hora'), lugar: v('lugar') }, contato = v('contato');
  if (!lj.dados) lj.dados = await ljPedir('GET', '');
  // se a resposta se perder, tentar de novo manda a mesma página, sem criar duas
  const chave = JSON.stringify([n, contato]); if (!lj.nova || lj.nova.chave !== chave) lj.nova = { ficha: lj.nova ? lj.nova.ficha : '', chave, c: await seloCliente(nome, contato, ljEu().pub, n.data || n.hora || n.lugar ? n : undefined) };
  const nova = lj.nova, r = await ljAgir({ acao: 'criarCliente', corpo: nova.c.corpo }); if (nova.ficha) ljLigarFicha(r.cliente, nova.ficha);
  lj.dados = await ljPedir('GET', ''); lj.nova = null; ['nome', 'data', 'hora', 'lugar', 'contato'].forEach((x) => { $('ln-' + x).value = ''; });
  lj.cliente = r.cliente; ir('loja-cliente', true); ljMostrarLink(nova.c.segredo, nome);
});

// ---------------------------------------------------------------- a ficha e a consulta do pedido
const ljFichaDe = (cid) => { const v = guardado(LJ_FICHAS, {})[cid]; return v && v.perfil === perfilId ? csConsulente(v.ficha) : null; };
function ljLigarFicha(cid, ficha) { const t = guardado(LJ_FICHAS, {}); if (ficha) t[cid] = { ficha, perfil: perfilId }; else delete t[cid]; guardar(LJ_FICHAS, t); }
async function ljAcharFicha(cid) {
  await ljSegredoDe(ljClienteDe(cid)); const n = ljCadastro(cid), por = (x) => { if (n && (!x.nasc || x.nasc === n.data)) ljPreencherFicha(x, n); return x; };
  const c = ljFichaDe(cid); if (c) return por(c);
  const nome = (n && n.nome) || ljNome(cid), ha = csPorNome(nome) || csPorNome(ljNome(cid));
  let f = null;
  if (ha && await perguntar('Já existe uma ficha com o nome ' + ha.nome + '. É a mesma pessoa? Se não, crio outra.', { sim: 'É a mesma', nao: 'Criar outra' })) f = ha;
  if (!f) { f = { id: csId('c'), nome, nasc: '', hora: '', lugar: '', notas: '', criado: Date.now() }; consulentes.push(f); csSalvarC(); }
  ljLigarFicha(cid, f.id); return por(f);
}
/** Preenche a ficha com o que a pessoa contou, só no que está vazio. nascLoja lembra o que veio da loja: isso não vai ao conector (fcMontar). */
function ljPreencherFicha(f, n) {
  if (!n) return; const veio = {};
  [['nasc', n.data], ['hora', n.hora], ['lugar', n.lugar]].forEach(([k, v]) => { if (v && !f[k]) { f[k] = v; veio[k] = v; } });
  if (Object.keys(veio).length) { f.nascLoja = Object.assign({}, f.nascLoja, veio); csSalvarC(); }
}
/** A consulta deste pedido. Na primeira vez, cria a ficha e a consulta por trás, sem sair da tela. Também aceita o pedido. */
async function ljGarantirConsulta(p, q, nota) {
  let c = ljConsultaDe(p) || (p.sobre && consultas.find((x) => (x.lojaPedidos || []).includes(p.sobre)));
  if (!c) {
    const f = await ljAcharFicha(p.cid), n = q && q.nascimento, com = (q && q.detalhes) || '';
    if (n && (!f.nasc || f.nasc === n.data)) ljPreencherFicha(f, n);
    c = { id: csId('q'), consulenteId: f.id, data: Date.now(), pergunta: (nota && nota.texto) || (q && q.pergunta) || '', oraculos: CS_ORACULOS.some((o) => o.id === p.servico.oraculo) ? [p.servico.oraculo] : [], itens: [], nota: com, recado: '', proxima: '', v2: 1, lojaPedidos: [] };
    if (q && q.outra) c.lojaOutra = q.outra;
    consultas.unshift(c);
  }
  c.loja = p.id; if (!c.lojaPedidos.includes(p.id)) c.lojaPedidos.push(p.id); csSalvarQ();
  if (p.estado === 'novo') { try { await ljAgir({ acao: 'aceitar', id: p.id }); } catch (e) { /* aceitar é só um aviso */ } }
  return c;
}
/** Abre a consulta, com o cálculo do pedido já dentro. */
async function ljConsulta(p, q, nota) {
  const c = await ljGarantirConsulta(p, q, nota);
  if (p.estado !== 'publicado') await lpNaConsulta(c, p, lpCalcular(p, q));
  if (!c.encerrada) csDefinirAtiva(c.id);
  csAbrirConsulta(c.id);
}
const ljConsultaPreparar = PREPARAR.consulta;
PREPARAR.consulta = () => {
  ljConsultaPreparar();
  const q = consultas.find((x) => x.id === csVendoQ), sim = !!(q && q.loja && ljEu());
  $('cc-loja').hidden = !sim; if (!sim) return;
  $('cc-loja-pergunta').textContent = (q.pergunta ? 'Pergunta: ' + q.pergunta : 'Este atendimento veio da loja.') + (q.lojaOutra ? ' Outra pessoa: ' + ljNasc(q.lojaOutra) : '');
};
const ljDaConsulta = async () => { const q = consultas.find((x) => x.id === csVendoQ); if (!lj.dados) lj.dados = await ljPedir('GET', ''); const p = ljPedidoDe(q.loja); if (!p || !ljClienteDe(p.cid)) throw new Error('Este pedido não está mais na loja.'); if (!['novo', 'aceito', 'publicado'].includes(p.estado)) throw new Error('Este pedido está ' + LJ_ESTADO[p.estado] + ' e não recebe resposta.'); return { q, p }; };
ljTravar('cc-loja-pdf', async () => {
  csGravarCamposConsulta();
  const { q, p } = await ljDaConsulta(), c = csConsulente(q.consulenteId), m = csMontarArquivo(c, q, 'consulta');
  if (!m.sec.length && !m.unicos.length) { falar('Ainda não há nada para colocar no arquivo.', true); return; }
  falar('Montando o PDF. Pode levar alguns segundos.', true);
  const nome = arqNomeSeguro('Consulta de ' + c.nome + ', ' + isoDoDia(q.data)) + '.pdf', { pdf } = await maisBytesPdf(nome, await csBlocosArquivo(c, m), arqOpcoesPdf());
  await ljGuardarArquivo(p, nome, 'application/pdf', pdf, csTextoArquivo(c, m));
  if (!CFG.lojaSemFotos && arq().itens.imagens) await ljGuardarResposta(p, '', (await ljTiragensDaConsulta(p, q)).map((x) => Object.assign(x, { leitura: '' }))); // a leitura já está no PDF
  await ljPublicar(p);
});
ljTravar('cc-loja-texto', async () => {
  csGravarCamposConsulta();
  const { q, p } = await ljDaConsulta(), tir = await ljTiragensDaConsulta(p, q), t = await perguntar((tir.length ? csPlural(tir.length, 'tiragem vai', 'tiragens vão') + ' antes, ' + (CFG.lojaSemFotos ? 'sem foto, só com ' : 'com a foto das cartas e ') + 'o recado de cada uma: ' + tir.map((x) => x.nome).join(', ') + '. Depois, o' : 'O') + ' texto que ' + ljNome(p.cid) + ' vai ler na página. Confira antes.', { campo: true, longo: true, rotulo: 'Texto da resposta', valor: q.mensagem || q.recado || '', sim: 'Continuar' });
  if (t === null || (!t.trim() && !tir.length)) return;
  await ljGuardarResposta(p, t.trim(), tir); await ljAtualizar(); await ljPublicar(p);
});
$('cc-loja-pedido').onclick = () => { lj.pedido = consultas.find((x) => x.id === csVendoQ).loja; ir('loja-pedido'); };

// ---------------------------------------------------------------- clientes
LJ_TELAS['loja-clientes'] = () => ljPor('lc-lista', lj.dados.clientes.length ? [ljLista(lj.dados.clientes.slice().sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR')).map((c) => ljBotao(c.nome + ', ' + ljCred(c.saldo.disponivel) + (c.saldo.reservado ? ' e ' + c.saldo.reservado + ' reservados' : '') + (c.bloqueado ? ', bloqueado' : ''), () => ljAbrirCliente(c.id))))] : [ljP('Ninguém ainda. Divulgue o link da loja ou crie a página de alguém aqui.')]);
function ljAbrirCliente(id) { lj.cliente = id; ir('loja-cliente'); }
/** Abre o cadastro de uma pessoa nova. Com a ficha, os campos já vêm preenchidos e a página nasce ligada a ela. */
function ljCriarCliente(ficha) {
  const f = ficha || {}; lj.nova = { ficha: f.id || '' };
  $('ln-nome').value = f.nome || ''; $('ln-data').value = f.nasc ? ljDia(f.nasc) : ''; $('ln-hora').value = f.hora || ''; $('ln-lugar').value = f.lugar || ''; $('ln-contato').value = '';
  ir('loja-cliente-novo');
}
LJ_TELAS['loja-cliente-novo'] = () => {}; // não apaga o que está sendo escrito
/** O link só existe agora: o servidor não o conhece. */
function ljMostrarLink(segredo, nome) {
  lj.link = { cid: lj.cliente, url: SERVIDOR_LOJA + '/c#' + segredo }; LJ_TELAS['loja-cliente']();
  falar('Link de ' + nome + ' pronto. Mande agora: ele não aparece de novo.');
}
$('lc-criar').onclick = () => ljCriarCliente();
$('ln-lugar').onchange = () => { const t = $('ln-lugar').value.trim(), l = t && lpLugar(t, ''); if (l && l.erro) falar(l.erro + ' Pode guardar assim, mas o mapa vai precisar da cidade certa.'); };
LJ_TELAS['loja-cliente'] = async () => {
  const c = ljClienteDe(lj.cliente); if (!c) { $('lk-titulo').textContent = 'Consulente'; ljPor('lk-corpo', [ljP('Esta pessoa não está mais na loja.')]); return; }
  const s = await ljSegredoDe(c); if (telaAtual !== 'loja-cliente' || lj.cliente !== c.id) return;
  $('lk-titulo').textContent = c.nome;
  const f = ljFichaDe(c.id), peds = lj.dados.pedidos.filter((p) => p.cid === c.id), faz = (rot, o, perg, classe) => ljBotao(rot, async () => { if (!perg || await perguntar(perg, { sim: rot })) await ljFazer(Object.assign({ cliente: c.id }, o)); }, classe);
  const link = lj.link && lj.link.cid === c.id ? lj.link.url : '', extrato = ljEl('div', { id: 'lk-extrato' });
  ljPor('lk-corpo', [
    ljP(ljCred(c.saldo.disponivel) + (c.saldo.reservado ? ' livres e ' + c.saldo.reservado + ' reservados' : '') + '. Na loja desde ' + csData(c.criado) + '.' + (c.aceite ? '' : ' Ainda não aceitou o uso dos dados.') + (c.bloqueado ? ' Compras e pedidos bloqueados.' : '') + (c.link ? '' : ' O link está desligado.') + (c.telegram ? ' Recebe avisos no Telegram.' : '')),
    s && s.contato && ljP('Contato: ' + s.contato), s && s.nascimento && ljP('Nascimento: ' + ljNasc(s.nascimento)), s && !s.nascimento && ljP('Sem dados de nascimento no cadastro. A pessoa completa na página dela, em Minha conta.'),
    link && ljEl('div', { classe: 'barra-consulta' }, ljP('Link da página de ' + c.nome + '. Mande só para essa pessoa. Ele não aparece de novo.'), ljBotao('Mandar o link', () => A.mandarTexto('Esta é a sua página na loja. O link é a sua chave, não passe a ninguém: ' + link), 'principal'), ljBotao('Copiar o link', async () => { await navigator.clipboard.writeText(link); falar('Link copiado.'); })),
    ljEl('h3', {}, 'Créditos'),
    ljBotao('Dar ou tirar créditos', async () => {
      const n = await perguntar('Quantos créditos? Para tirar, ponha o sinal de menos.', { campo: true, rotulo: 'Quantidade', sim: 'Continuar' }); if (!n) return;
      if (!/^[+-]?\d{1,6}$/.test(n.replace(/\s/g, '')) || !Number(n)) throw new Error('Escreva só o número, por exemplo 10 ou -5.');
      const v = Number(n.replace(/\s/g, '')), m = await perguntar((v > 0 ? 'Dar ' + ljCred(v) + ' a ' : 'Tirar ' + ljCred(-v) + ' de ') + c.nome + '?', { campo: true, rotulo: 'Motivo, que a pessoa vê no extrato', sim: 'Confirmar' }); if (m === null) return;
      const k = 'aj' + c.id + v + m, ref = lj.refs[k] = lj.refs[k] || 'app-' + seloSorte(6);
      await ljFazer({ acao: 'ajuste', cliente: c.id, creditos: v, motivo: m, ref }, () => { delete lj.refs[k]; });
    }),
    ljBotao('Ver o extrato', async () => {
      const e = await ljPedir('GET', '/cliente/' + c.id), N = { compra: 'Compra', reserva: 'Reserva', devolucao: 'Devolução', gasto: 'Entregue', cortesia: 'Cortesia', ajuste: 'Ajuste', estorno: 'Compra devolvida', venceu: 'Venceu', volta: 'Crédito de volta', semvolta: 'Crédito de volta desfeito' };
      extrato.replaceChildren(ljEl('h4', { tabIndex: -1 }, 'Extrato'), ljEl('ul', { classe: 'lista' }, e.extrato.map((x) => ljEl('li', {}, csData(x.quando) + ', ' + (N[x.tipo] || x.tipo) + (x.texto ? ', ' + x.texto : '') + ': ' + (x.d > 0 ? 'mais ' + x.d : x.d < 0 ? 'menos ' + -x.d : x.r < 0 ? -x.r + ' gastos' : 'zero'))))); extrato.firstChild.focus();
    }), extrato,
    peds.length && ljEl('h3', {}, 'Pedidos'), peds.length && ljLista(peds.map(ljBotaoPedido)),
    ljEl('h3', {}, 'Ficha'),
    ljBotao(f ? 'Abrir a ficha de ' + f.nome : 'Ligar a uma ficha do Ânima', async () => { const x = await ljAcharFicha(c.id); csAbrirConsulente(x.id); }), f && ljBotao('Desligar da ficha', () => { ljLigarFicha(c.id); LJ_TELAS['loja-cliente'](); falar('Desliguei. Nada foi apagado.'); }),
    ljEl('h3', {}, 'Página e link'),
    ljP('O link é a chave da página: quem tem o link abre.' + (c.link ? '' : ' Agora ele está desligado, e a página não abre.'), 'ajuda'),
    ljComAjuda(ljBotao('Link novo', async () => {
      if (!s) throw new Error('Não consigo fazer link novo neste aparelho antes de ' + c.nome + ' abrir a página uma vez.');
      if (!(await perguntar('Criar um link novo para ' + c.nome + '? O antigo para de abrir na hora, e você precisa mandar o novo. Pedidos, respostas e créditos continuam.', { sim: 'Criar' }))) return;
      const n = await seloTrocar(s.priv); await ljAgir({ acao: 'trocarLink', cliente: c.id, corpo: n.corpo }); await ljAtualizar(); ljMostrarLink(n.segredo, c.nome);
    }), 'lk-novo-d', c.link ? 'Faz outro link para a mesma página. O antigo para de abrir na hora. Use se o link se perdeu ou se alguém mais viu. Pedidos, respostas e créditos continuam.' : 'Faz um link para a mesma página, que volta a abrir com tudo o que tinha.'),
    c.link && ljComAjuda(faz('Desligar o link', { acao: 'revogar' }, 'Desligar o link de ' + c.nome + '? A página deixa de abrir na hora, também para ' + c.nome + ', até você criar um link novo. Nada é apagado.'), 'lk-desligar-d', 'Fecha a página para todo mundo, também para a pessoa. Nada é apagado: pedidos, respostas e créditos ficam guardados. Para abrir de novo, crie um Link novo e mande.'),
    ljBotao('Mudar o nome', async () => { const n = await perguntar('Nome na loja', { campo: true, rotulo: 'Nome', valor: c.nome, sim: 'Guardar' }); if (n) await ljFazer({ acao: 'renomear', cliente: c.id, nome: n }); }),
    c.bloqueado ? faz('Liberar', { acao: 'bloquear', sim: false }) : faz('Bloquear', { acao: 'bloquear', sim: true }, 'Bloquear ' + c.nome + '? Não compra nem pede, mas a página continua abrindo.'),
    faz('Apagar da loja', { acao: 'apagarCliente' }, 'Apagar ' + c.nome + ' da loja? Somem a página, os pedidos, as respostas e ' + ljCred(c.saldo.disponivel + c.saldo.reservado) + '. A ficha no Ânima continua. Não dá para desfazer.', 'perigo')
  ]);
};
// na ficha: criar ou abrir a página da pessoa
const ljConsulentePreparar = PREPARAR.consulente;
const ljClienteDaFicha = () => { const t = guardado(LJ_FICHAS, {}); return Object.keys(t).find((k) => t[k].ficha === csVendoC && t[k].perfil === perfilId); };
PREPARAR.consulente = () => { ljConsulentePreparar(); $('cn-loja').hidden = !ljEu(); $('cn-loja').textContent = ljClienteDaFicha() ? 'Ver esta pessoa na loja' : 'Criar a página desta pessoa na loja'; };
$('cn-loja').onclick = () => { const id = ljClienteDaFicha(), c = csConsulente(csVendoC); if (id) ljAbrirCliente(id); else ljCriarCliente(c); };

// ---------------------------------------------------------------- pacotes, serviços e cupons
/** O livro é um só e não vira outra coisa. */
const ljTiposPara = (x) => Object.entries(LJ_TIPOS).filter(([k, v]) => !v.velho && (x && x.tipo === 'livro' ? k === 'livro' : k !== 'livro' || !lj.dados.config.servicos.some((s) => s.tipo === 'livro'))).map(([k, v]) => [k, v.nome]);
/** [chave, rótulo, tipo, opções]. valor: reais na tela, centavos no servidor. Número com função só aparece quando ela aceita o tipo do serviço. */
const LJ_CAMPOS = {
  pacotes: ['pacote', 'Pacote', [['nome', 'Nome', 'texto'], ['creditos', 'Créditos', 'numero'], ['valor', 'Valor em reais, por exemplo 90,00', 'reais'], ['ativo', 'À venda', 'marca']]],
  servicos: ['servico', 'Serviço', [['nome', 'Nome', 'texto'], ['desc', 'Descrição', 'texto'], ['preco', 'Preço em créditos. Zero é brinde', 'numero'], ['volta', 'Créditos que voltam para a pessoa na compra. Zero não devolve', 'numero', (t) => t === 'livro'], ['tipo', 'O que a página pede', 'escolha', ljTiposPara], ['oraculo', 'Oráculo que abre no Ânima', 'escolha', () => [['', 'Nenhum']].concat(CS_ORACULOS.map((o) => [o.id, csNomeOraculo(o.id)]))], ['icone', 'Ícone na página, só enfeite', 'escolha', (x) => [['', 'Automático' + (x ? ': ' + LJ_ICONES[ljIcone(Object.assign({}, x, { icone: '' }))][0] : '')]].concat(Object.entries(LJ_ICONES).map(([k, v]) => [k, v[0]]))], ['ativo', 'Aparece na loja', 'marca']]],
  faq: ['faq', 'Pergunta', [['p', 'Pergunta', 'texto'], ['r', 'Resposta', 'longo'], ['pos', 'Lugar na lista. 1 é a primeira', 'numero'], ['ativo', 'Aparece na página', 'marca']]],
  cupons: ['cupom', 'Cupom', [['id', 'Código, só letras e números', 'codigo'], ['tipo', 'O que ele dá', 'escolha', () => [['desconto', 'Desconto por cento'], ['bonus', 'Créditos a mais']]], ['valor', 'Quanto: por cento ou créditos', 'numero'], ['limite', 'Quantos usos ao todo, um por pessoa', 'numero'], ['ate', 'Vale até, por exemplo 31/12/2027. Vazio não vence', 'data'], ['ativo', 'Valendo', 'marca']]]
};
LJ_TELAS['loja-precos'] = () => {
  const c = lj.dados.config, sec = (lista, titulo, novo, dito) => [ljEl('h3', {}, titulo), c[lista].length ? ljLista(c[lista].map((x) => ljBotao(dito(x) + (x.ativo ? '' : ', desligado'), () => ljAbrirItem(lista, x)))) : ljP('Nenhum.'), ljBotao(novo, () => ljAbrirItem(lista, null))];
  ljPor('lv-corpo', [ljEl('h3', {}, 'Quantidade à escolha'), ljBotao(ljFalarAvulso(c.avulso), () => ir('loja-avulso')), sec('pacotes', 'Pacotes de créditos', 'Novo pacote', (x) => x.nome + ': ' + ljCred(x.creditos) + ' por ' + ljReais(x.valor)), sec('servicos', 'Serviços', 'Novo serviço', (x) => x.nome + ': ' + ljCusto(x.preco) + (x.volta ? ', devolve ' + x.volta : '') + (x.img ? ', com flyer' : '') + (flSugestao(x.id) ? ', flyer sugerido pela Muse' : '')),
    sec('cupons', 'Cupons', 'Novo cupom', (x) => x.id + ': ' + (x.tipo === 'desconto' ? x.valor + ' por cento de desconto' : 'mais ' + ljCred(x.valor)) + ', ' + ((lj.dados.usos || {})[x.id] || 0) + ' de ' + x.limite + ' usos')].flat());
};
function ljAbrirItem(lista, x) { lj.item = { lista, x }; ir('loja-item'); }
const ljDataIso = (t) => { const m = t.trim().match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/); if (!t.trim()) return ''; if (!m) throw new Error('Escreva a data com dia, mês e ano, por exemplo 25/03/2027.'); return m[3] + '-' + m[2].padStart(2, '0') + '-' + m[1].padStart(2, '0'); };
LJ_TELAS['loja-item'] = () => {
  if (lj.item) flSugerir();
  if (!lj.item || $('li-corpo').dataset.de === JSON.stringify(lj.item)) return; // não apaga o que está sendo escrito
  $('li-corpo').dataset.de = JSON.stringify(lj.item);
  const { lista, x } = lj.item, [, nome, campos] = LJ_CAMPOS[lista], de = x || { ativo: true, tipo: lista === 'servicos' ? 'jogo' : 'desconto', oraculo: 'cartas', pos: lj.dados.config.faq.length + 1 };
  $('li-titulo').textContent = x ? nome + ': ' + (x.nome || x.p || x.id) : (lista === 'faq' ? 'Nova ' : 'Novo ') + nome.toLowerCase();
  ljPor('li-corpo', campos.map(([k, rot, tipo, ops]) => {
    const id = 'li-' + k, v = de[k];
    if (tipo === 'marca') return ljEl('label', { classe: 'marca' }, ljEl('input', { type: 'checkbox', id, checked: v !== false }), ' ' + rot);
    if (tipo === 'escolha') return ljEl('div', {}, ljEl('label', { htmlFor: id }, rot), ljEl('select', { id }, ops(x).map(([a, b]) => ljEl('option', { value: a, selected: a === v }, b))));
    if (tipo === 'longo') return ljEl('div', {}, ljEl('label', { htmlFor: id }, rot), ljEl('textarea', { id, value: v || '', rows: 6, maxLength: 3000 }));
    const val = v === undefined ? '' : tipo === 'reais' ? (v / 100).toFixed(2).replace('.', ',') : tipo === 'data' ? (v ? ljDia(v) : '') : String(v);
    return ljEl('div', { id: id + '-cx' }, ljEl('label', { htmlFor: id }, rot), ljEl('input', { type: 'text', id, value: val, autocomplete: 'off', inputMode: tipo === 'numero' ? 'numeric' : tipo === 'reais' ? 'decimal' : 'text', readOnly: k === 'id' && !!x }));
  }));
  const ajeitar = () => campos.forEach(([k, , tipo, f]) => { if (tipo === 'numero' && f) $('li-' + k + '-cx').hidden = !f($('li-tipo').value); });
  if ($('li-tipo')) { $('li-tipo').onchange = ajeitar; ajeitar(); }
  $('li-apagar').hidden = !x; flAbrir();
};
ljTravar('li-guardar', async () => {
  const { lista, x } = lj.item, [acao, , campos] = LJ_CAMPOS[lista], o = x ? { id: x.id } : { id: { pacotes: 'p', servicos: 's', faq: 'f' }[lista] + seloSorte(4) };
  for (const [k, rot, tipo, f] of campos) {
    if (tipo === 'numero' && f && !f($('li-tipo').value)) continue;
    const e = $('li-' + k), t = tipo === 'marca' ? '' : e.value.trim();
    if (tipo === 'marca') o[k] = e.checked;
    else if (tipo === 'numero') { if (!/^\d+$/.test(t)) { e.focus(); throw new Error(rot + ': escreva só o número.'); } o[k] = Number(t); } else if (tipo === 'reais') { if (!lerValor(t)) { e.focus(); throw new Error('Escreva o valor em reais.'); } o[k] = Math.round(lerValor(t) * 100); } else if (tipo === 'data') o[k] = ljDataIso(t);
    else if (tipo === 'codigo') o[k] = semAcento(t).replace(/ /g, '').toUpperCase(); else o[k] = t;
  }
  if (!x && lista === 'cupons' && lj.dados.config.cupons.some((y) => y.id === o.id)) throw new Error('Já existe um cupom com esse código.');
  if (lista === 'faq') { const { pos, ...f } = o, por = (faq) => { const i = faq.findIndex((y) => y.id === f.id), l = faq.filter((y) => y.id !== f.id); l.splice(x && pos === x.pos && i >= 0 ? i : Math.max(0, pos - 1), 0, f); return l; }; return ljGuardarFaq(por, 'Pergunta guardada. A página já mudou.', x); }
  const fl = lista === 'servicos' ? flJuntar(o) : {};
  // só vai o que mudou aqui, com o que a tela mostrava: o que o Claude, a Muse ou o bot mudou nesse meio-tempo não volta atrás
  const ks = x ? Object.keys(o).filter((k) => k !== 'id' && !ljMesmo(o[k], x[k])) : [], manda = (de) => ljAgir(Object.assign({ acao, [acao]: x ? Object.assign({ id: x.id }, ljSo(o, ks)) : o }, x ? { de: ljSo(de, ks) } : {}, fl)); let r;
  try { r = await manda(x); } catch (e) {
    if (e.status !== 412) throw e;
    const la = (await ljPedir('GET', '')).config[lista].find((y) => y.id === x.id); if (!la) throw e;
    r = (await ljMudouLa(x.nome || x.id)) ? await manda(la) : { texto: LJ_NAO_PUS };
  }
  await ljAtualizar(); lj.item = null; voltar(); falar(r.texto);
});
ljTravar('li-apagar', async () => {
  const { lista, x } = lj.item, [acao, nome] = LJ_CAMPOS[lista];
  if (lista === 'faq') { if (await perguntar('Apagar esta pergunta da página?', { sim: 'Apagar' })) await ljGuardarFaq((l) => l.filter((y) => y.id !== x.id), 'Pergunta apagada.'); return; }
  if (!(await perguntar('Apagar ' + nome.toLowerCase() + ' ' + (x.nome || x.id) + '? O que já foi comprado ou pedido continua.', { sim: 'Apagar' }))) return;
  const r = await ljAgir({ acao, [acao]: { id: x.id }, apagar: true }); await ljAtualizar(); lj.item = null; voltar(); falar(r.texto);
});

// ---------------------------------------------------------------- fecho do mês
const ljMes = (m, n) => { const [a, b] = m.split('-').map(Number); return new Date(Date.UTC(a, b - 1 + n, 15)).toISOString().slice(0, 7); };
LJ_TELAS['loja-fecho'] = () => { if (!lj.mes) { lj.mes = lj.dados.resumo.mes; $('lf-texto').textContent = ''; } if (!$('lf-texto').textContent && !window.__lojaParada) ljFecho(0); };
async function ljFecho(n) { try { lj.mes = ljMes(lj.mes, n); const f = await ljPedir('GET', '/fecho/' + lj.mes); $('lf-texto').textContent = f.texto; $('lf-seguinte').hidden = f.mes >= lj.dados.resumo.mes; if (n) falar(f.texto); } catch (e) { falar(e.message, true); } }
$('lf-anterior').onclick = () => ljFecho(-1); $('lf-seguinte').onclick = () => { ljFecho(1); $('lf-anterior').focus(); };
$('lf-mandar').onclick = () => A.mandarTexto($('lf-texto').textContent);

// ---------------------------------------------------------------- a quantidade que a pessoa quiser
const ljFalarAvulso = (a) => (a.ativo ? 'Ligada: de ' + a.min + ' a ' + ljCred(a.max) + ', ' + ljReais(a.preco) + ' cada' + a.faixas.map((f) => '; a partir de ' + f.de + ', mais ' + f.bonus).join('') : 'Desligada: só os pacotes');
let ljAvulsoDe = '', lqNum = 0;
LJ_TELAS['loja-avulso'] = () => {
  const c = lj.dados.config, a = c.avulso, de = JSON.stringify([a, c.validade]); if (ljAvulsoDe === de) return; ljAvulsoDe = de; // não apaga o que está sendo escrito
  $('lu-ativo').checked = a.ativo; $('lu-min').value = a.min; $('lu-max').value = a.max; $('lu-preco').value = (a.preco / 100).toFixed(2).replace('.', ',');
  $('lu-faixas').replaceChildren(...a.faixas.map((f) => lqFaixa(f)));
  $('lu-validade').textContent = c.validade ? 'Os créditos valem por ' + csPlural(c.validade, 'dia', 'dias') + ', contados da sua aprovação.' + (c.validade < 365 ? ' Quem comprar para o ano todo perde o que sobrar. Para mudar: Ajustes da loja, Prazos.' : '') : 'Os créditos não vencem.';
};
function lqFaixa(f) {
  const n = ++lqNum, cx = ljEl('div', { classe: 'lu-faixa', role: 'group', 'aria-label': 'Faixa de bônus' }, ljEl('label', { htmlFor: 'lu-de-' + n }, 'A partir de quantos créditos'), ljEl('input', { type: 'text', id: 'lu-de-' + n, value: f.de || '', inputMode: 'numeric', autocomplete: 'off' }), ljEl('label', { htmlFor: 'lu-mais-' + n }, 'Créditos a mais'), ljEl('input', { type: 'text', id: 'lu-mais-' + n, value: f.bonus || '', inputMode: 'numeric', autocomplete: 'off' }));
  cx.append(ljBotao('Tirar esta faixa', () => { cx.remove(); $('lu-nova').focus(); falar('Faixa tirada. Falta guardar.'); })); return cx;
}
$('lu-nova').onclick = () => { if ($('lu-faixas').children.length >= LJ_MAX.faixas) return falar('O máximo é ' + LJ_MAX.faixas + ' faixas.', true); const f = lqFaixa({}); $('lu-faixas').append(f); f.querySelector('input').focus(); };
const lqInteiro = (e) => { const t = e.value.trim().replace(/\./g, ''); if (!/^\d+$/.test(t)) { e.focus(); throw new Error('Escreva só o número em: ' + document.querySelector('label[for="' + e.id + '"]').textContent + '.'); } return Number(t); };
ljTravar('lu-guardar', async () => {
  const min = lqInteiro($('lu-min')), max = lqInteiro($('lu-max')), v = lerValor($('lu-preco').value.trim()); if (!v) { $('lu-preco').focus(); throw new Error('Escreva o preço de cada crédito em reais.'); }
  const faixas = [...$('lu-faixas').children].map((x) => { const [a, b] = x.querySelectorAll('input'); return { de: lqInteiro(a), bonus: lqInteiro(b) }; });
  const foi = await ljGuardarConfig({ avulso: { ativo: $('lu-ativo').checked, min, max, preco: Math.round(v * 100), faixas } }, { avulso: JSON.parse(ljAvulsoDe)[0] }); ljAvulsoDe = ''; await ljAtualizar(); falar(!foi ? LJ_NAO_PUS : 'Guardado. ' + ljFalarAvulso(lj.dados.config.avulso) + '.');
});

// ---------------------------------------------------------------- perguntas frequentes
LJ_TELAS['loja-faq'] = () => { const l = lj.dados.config.faq; ljPor('lz-lista', [l.length ? ljLista(l.map((x, i) => ljBotao(x.p + (x.ativo ? '' : ', desligada'), () => ljAbrirItem('faq', Object.assign({ pos: i + 1 }, x))))) : ljP('Nenhuma. A seção não aparece na página.'), ljBotao('Nova pergunta', () => ljAbrirItem('faq', null))]); };
/** fazer: a lista nova a partir da que está na loja agora, e não da que a tela tinha. x: a pergunta como a tela a abriu. */
async function ljGuardarFaq(fazer, dito, x) {
  const de = (await ljPedir('GET', '')).config.faq, la = x && de.find((y) => y.id === x.id), { pos, ...era } = x || {};
  if (x && !ljMesmo(la, era) && !(await ljMudouLa(la ? 'esta pergunta' : 'esta pergunta foi apagada'))) dito = LJ_NAO_PUS; else await ljPedir('PUT', '/config', { de: { faq: de }, faq: fazer(de) });
  await ljAtualizar(); if (lj.item) { lj.item = null; voltar(); } falar(dito); }
ljTravar('lz-padrao', async () => { lj.item = null; if (await perguntar('Voltar às perguntas prontas? As que você escreveu ou mudou se perdem.', { sim: 'Voltar às prontas' })) await ljGuardarFaq(() => LJ_FAQ, 'As perguntas prontas voltaram.'); });

// ---------------------------------------------------------------- aparência
const LX_IMAGENS = { logo: [480, 480, 'foto ou logotipo'], capa: [1400, 900, 'imagem de capa'] };
let ljAparenciaDe = '', lxImg = { logo: null, capa: null }, lxIndo = false;
const lxOpcoes = (id, l, v) => $(id).replaceChildren(...Object.entries(l).map(([k, x]) => ljEl('option', { value: k, selected: k === v }, Array.isArray(x) ? x[0] : x)));
LJ_TELAS['loja-aparencia'] = () => {
  const c = lj.dados.config, de = JSON.stringify([c.tema, c.cores, c.saudacao, c.imagens]); if (ljAparenciaDe === de) return; ljAparenciaDe = de; // não apaga o que está sendo mudado
  lxOpcoes('lx-tema', LJ_TEMAS, c.tema); lxOpcoes('lx-fundo', LJ_FUNDOS, c.cores.fundo); lxOpcoes('lx-destaque', LJ_DESTAQUES, c.cores.destaque); $('lx-saudacao').value = c.saudacao;
  lxImg = { logo: c.imagens.logo, capa: c.imagens.capa }; Object.keys(LX_IMAGENS).forEach((k) => { $('lx-' + k + '-alt').value = lxImg[k] ? lxImg[k].alt : ''; lxMostrar(k); }); lxCores();
};
function lxCores() {
  const t = $('lx-tema').value, p = ljPaletaDe(t, { fundo: $('lx-fundo').value, destaque: $('lx-destaque').value }); $('lx-cores').hidden = t !== 'proprio';
  $('lx-contraste').textContent = p ? 'Contraste: ' + p.contraste.toFixed(1).replace('.', ',') + ' para 1. O mínimo é 4,5.' + (t === 'proprio' && p.cores.borda !== LJ_DESTAQUES[$('lx-destaque').value][1] ? ' ' + (p.claro ? 'Escureci' : 'Clareei') + ' a cor dos títulos para dar leitura.' : '') : 'Contraste acima do mínimo.';
}
['lx-tema', 'lx-fundo', 'lx-destaque'].forEach((i) => { $(i).onchange = () => { lxCores(); falar($('lx-contraste').textContent); }; });
function lxMostrar(k, dito) {
  const i = lxImg[k], e = $('lx-' + k + '-img'); $('lx-' + k + '-caixa').hidden = !i; e.hidden = !i; if (i) e.src = SERVIDOR_LOJA + '/api/imagem/' + i.v; else e.removeAttribute('src');
  $('lx-' + k + '-diz').textContent = dito || (i ? 'Há uma imagem na loja.' : 'Nenhuma imagem.');
}
/** Diminui até caber no limite. Desenhar de novo também tira o lugar e os dados da câmera. */
async function lxReduzir(f, maxW, maxH) {
  let im; try { im = await createImageBitmap(f); } catch (e) { throw new Error('Não consegui abrir essa imagem. Tente uma foto em JPEG ou PNG.'); }
  let k = Math.min(1, maxW / im.width, maxH / im.height);
  for (let n = 0; n < 12; n++, k *= 0.8) {
    const cv = document.createElement('canvas'); cv.width = Math.max(1, Math.round(im.width * k)); cv.height = Math.max(1, Math.round(im.height * k)); cv.getContext('2d').drawImage(im, 0, 0, cv.width, cv.height);
    const b = await new Promise((ok) => cv.toBlob(ok, 'image/webp', 0.86)); if (b && b.size <= LJ_MAX.imagem) return { bytes: new Uint8Array(await b.arrayBuffer()), w: cv.width, h: cv.height };
  }
  throw new Error('Não consegui diminuir essa imagem. Escolha outra.');
}
Object.entries(LX_IMAGENS).forEach(([k, [w, h, nome]]) => {
  $('lx-' + k).onchange = async () => {
    const f = $('lx-' + k).files[0]; if (!f || lxIndo) return; lxIndo = true; falar('Preparando a imagem.');
    try {
      const r = await lxReduzir(f, w, h), { v } = await ljPedir('POST', '/imagem', r.bytes); lxImg[k] = { v, alt: '' }; $('lx-' + k + '-alt').value = '';
      lxMostrar(k, 'Imagem pronta: ' + r.w + ' por ' + r.h + ' pontos, ' + Math.max(1, Math.round(r.bytes.length / 1024)) + ' quilobytes. Falta guardar.'); $('lx-' + k + '-alt').focus(); falar('Imagem pronta. Escreva o texto alternativo, que é o que o leitor de tela diz.');
    } catch (e) { falar(e.message, true); } finally { lxIndo = false; $('lx-' + k).value = ''; }
  };
  $('lx-' + k + '-tirar').onclick = () => { lxImg[k] = null; lxMostrar(k, 'Sem imagem. Falta guardar.'); $('lx-' + k).focus(); falar('Tirei: ' + nome + '. Falta guardar.'); };
});
function lxJuntar() {
  const imagens = {};
  Object.entries(LX_IMAGENS).forEach(([k, [, , nome]]) => { const alt = $('lx-' + k + '-alt').value.trim(); if (lxImg[k] && !alt) { $('lx-' + k + '-alt').focus(); throw new Error('Escreva o texto alternativo: ' + nome + '.'); } imagens[k] = lxImg[k] && { v: lxImg[k].v, alt }; });
  return { tema: $('lx-tema').value, cores: { fundo: $('lx-fundo').value, destaque: $('lx-destaque').value }, saudacao: $('lx-saudacao').value, imagens };
}
ljTravar('lx-previa', async () => { const r = await ljPedir('POST', '/previa', lxJuntar()); falar('Abrindo a prévia no navegador. Ainda não guardei.'); if (A.abrirNavegador) A.abrirNavegador(r.link); else window.open(r.link, '_blank', 'noopener'); });
ljTravar('lx-guardar', async () => { const [tema, cores, saudacao, imagens] = JSON.parse(ljAparenciaDe), foi = await ljGuardarConfig(lxJuntar(), { tema, cores, saudacao, imagens }); ljAparenciaDe = ''; await ljAtualizar(); falar(foi ? 'Aparência guardada. A página já mudou.' : LJ_NAO_PUS); });

// ---------------------------------------------------------------- ajustes da loja
const LJ_TEXTOS = ['nome', 'apresentacao', 'regras', 'reembolso', 'avisoPausa'], LJ_NUMEROS = ['prazo', 'lembrete', 'validade', 'guardar', 'limiteDia'];
let ljAjustesDe = '';
LJ_TELAS['loja-ajustes'] = () => {
  const d = lj.dados, c = d.config;
  $('la-pix').textContent = c.pix ? 'No servidor: chave Pix que termina em ' + c.pix.chave.slice(-4) + '.' : 'Nenhuma chave Pix no servidor. A loja não abre sem ela.';
  $('la-pix-mandar').textContent = c.pix ? 'Trocar pela chave que está em Pagamentos' : 'Mandar a chave que está em Pagamentos';
  $('la-tg').textContent = !d.bot ? 'O bot ainda não respondeu.' : d.telegram ? 'Seu Telegram está ligado ao bot ' + d.bot + '. Escreva ajuda para ele.' : 'O bot é ' + d.bot + '. Falta ligar o seu Telegram.';
  $('la-tg-ligar').hidden = !d.bot || d.telegram; $('la-tg-desligar').hidden = !d.telegram; if (d.telegram) $('la-tg-caixa').hidden = true;
  const de = JSON.stringify(c); if (ljAjustesDe === de) return; ljAjustesDe = de; // só preenche quando mudou lá, para não apagar o que está sendo escrito
  LJ_TEXTOS.concat(LJ_NUMEROS).forEach((k) => { $('la-' + k).value = c[k]; });
  $('la-pausada').checked = c.pausada; $('la-volta').value = c.volta ? ljDia(c.volta) : ''; $('la-fechoAviso').checked = c.fechoAviso; $('la-depoimentos').checked = c.depoimentos;
  $('la-bv-tipo').value = c.boasVindas.tipo; $('la-bv-valor').value = c.boasVindas.valor || ''; $('la-in-ativa').checked = c.indicacao.ativa; ['quemIndica', 'indicado', 'limite'].forEach((k) => { $('la-in-' + k).value = c.indicacao[k]; });
  ljMostrarBv();
};
const ljMostrarBv = () => { const t = $('la-bv-tipo').value; $('la-bv-caixa').hidden = t === 'nada'; $('la-bv-rot').textContent = t === 'desconto' ? 'Desconto por cento. 100 é grátis' : 'Quantos créditos'; $('la-in-caixa').hidden = !$('la-in-ativa').checked; };
$('la-bv-tipo').onchange = ljMostrarBv; $('la-in-ativa').onchange = ljMostrarBv;
ljTravar('la-salvar', async () => {
  const num = (id) => { const t = $(id).value.trim(); if (!/^\d+$/.test(t)) { $(id).focus(); throw new Error('Escreva só o número em: ' + document.querySelector('label[for="' + id + '"]').textContent + '.'); } return Number(t); };
  const o = { pausada: $('la-pausada').checked, volta: $('la-pausada').checked ? ljDataIso($('la-volta').value) : '', fechoAviso: $('la-fechoAviso').checked, depoimentos: $('la-depoimentos').checked, boasVindas: $('la-bv-tipo').value === 'nada' ? { tipo: 'nada' } : { tipo: $('la-bv-tipo').value, valor: num('la-bv-valor') }, indicacao: $('la-in-ativa').checked ? { ativa: true, quemIndica: num('la-in-quemIndica'), indicado: num('la-in-indicado'), limite: num('la-in-limite') } : { ativa: false } };
  if (o.volta && o.volta <= isoDoDia(Date.now())) { $('la-volta').focus(); throw new Error('A data de volta precisa ser depois de hoje.'); }
  LJ_TEXTOS.forEach((k) => { o[k] = $('la-' + k).value; }); LJ_NUMEROS.forEach((k) => { o[k] = num('la-' + k); });
  const foi = await ljGuardarConfig(o, JSON.parse(ljAjustesDe)); if (!foi) ljAjustesDe = ''; await ljAtualizar(); falar(foi ? 'Ajustes guardados. A página já mudou.' : LJ_NAO_PUS);
});
ljTravar('la-pix-mandar', async () => {
  if (!CFG.pixChave) throw new Error('Ponha a chave Pix em Perfil e ajustes, Pagamentos e arquivo, Pagamentos.');
  if (!(await perguntar('Mandar a chave Pix, o nome e a cidade de Pagamentos para o servidor da loja? Cada consulente vê a chave ao pagar.', { sim: 'Mandar' }))) return;
  await ljMandarPix(); await ljAtualizar(); falar('Chave Pix trocada na loja.');
});
ljTravar('la-tg-ligar', async () => { const r = await ljPedir('POST', '/codigo'); if (!/^https:\/\/t\.me\//.test(r.link)) return; $('la-tg-comando').value = r.comando; $('la-tg-caixa').hidden = false; $('la-tg-abrir').onclick = () => { if (A.abrirNavegador) A.abrirNavegador(r.link); else window.open(r.link, '_blank', 'noopener'); }; $('la-tg-abrir').focus(); falar('Código pronto. Vale uma vez, por 10 minutos.'); });
$('la-tg-copiar').onclick = async () => { try { await navigator.clipboard.writeText($('la-tg-comando').value); falar('Copiado. Cole na conversa com o bot.'); } catch (e) { A.mandarTexto($('la-tg-comando').value); } };
ljTravar('la-tg-desligar', async () => { if (!(await perguntar('Desligar o seu Telegram? O bot para de avisar e de obedecer.', { sim: 'Desligar' }))) return; await ljPedir('DELETE', '/telegram'); $('la-tg-caixa').hidden = true; await ljAtualizar(); falar('Telegram desligado.'); });
ljTravar('la-bot', async () => { const r = await ljPedir('POST', '/bot'); await ljAtualizar(); falar(r.aviso || 'Bot ligado: ' + r.bot + '.'); });
const ljEsquecer = () => { [LJ_CHAVE, LJ_FICHAS, LC_RASC, LP_PEDIU, PN_HA, PN_PAR, LJ_NAHORA].forEach((k) => localStorage.removeItem(k)); fnLojaDesligar(); muLojaDesligar(); lcQuieto(); $('lq-texto').value = ''; Object.assign(lj, { dados: null, abertos: new Map(), refs: {}, textos: {}, textoDe: '', doClaude: '', postos: {}, rascDe: {}, pediuMuse: {}, calc: new Map(), lugares: {}, semCalc: {}, sons: new Map(), semSom: {}, tocs: new Map(), item: null, link: null, mes: '' }); ljAjustesDe = ljAparenciaDe = ljAvulsoDe = ''; ljBotaoInicio(); pilha.length = 0; pilha.push('inicio'); ir('loja', true); };
ljTravar('la-encerrar', async () => {
  const t = await perguntar('Encerrar a loja e apagar tudo do servidor: consulentes, saldos, pedidos, respostas e vendas. Os links de consulentes param de abrir. Não dá para desfazer. Se só quer descansar, use Pausar.', { campo: true, rotulo: 'Para confirmar, escreva encerrar', sim: 'Encerrar' });
  if (t === null) return; if (semAcento(t) !== 'encerrar') throw new Error('Não encerrei. Escreva encerrar para confirmar.');
  await ljPedir('DELETE', ''); ljEsquecer(); falar('Loja encerrada. Nada mais está no servidor.');
});
ljTravar('la-esquecer', async () => { if (!(await perguntar('Tirar a loja só deste aparelho? Ela continua no ar. Para voltar a cuidar dela, ligue de novo com o token do bot.', { sim: 'Tirar daqui' }))) return; if (guardado(LC_CRED, null)) await lcRevogar(); if (guardado(LC_LER, null)) await lcRevogarLeitura(); await muLojaSair(); await pnLargar(); ljEsquecer(); falar('Tirei deste aparelho. A loja continua no ar.'); });

Object.keys(LJ_TELAS).forEach((t) => { PREPARAR[t] = () => ljAbrir(t); });
$('b-inicio-loja').onclick = () => ir('loja'); $('lj-tenho').onclick = () => { ir('servicos'); setTimeout(() => $('sv-loja').focus(), 180); };
const prepararInicioAntesLoja = PREPARAR.inicio;
PREPARAR.inicio = () => {
  prepararInicioAntesLoja(); ljBotaoInicio(); if (LC_ENVIOS.some((e) => !lcVai(e.id))) lcQuieto(); // ainda por tirar do conector
  // na tela inicial confere sozinha, calada, no máximo a cada 5 minutos
  if (ljEu() && Date.now() - lj.quando > 300000 && !window.__lojaParada) { lj.quando = Date.now(); ljPedir('GET', '').then((d) => { lj.dados = d; ljBotaoInicio(); lcQuieto(); pmQuieto(); muQuieto(true); }).catch(() => {}); }
};
ljBotaoInicio();
