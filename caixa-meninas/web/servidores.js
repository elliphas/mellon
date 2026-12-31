// A tela Servidores: confere pelo celular e pede publicação pela caixa. Carregado depois de app.js, que abre a primeira tela no fim da carga.
// Regra: só mostra o que o servidor, o GitHub ou a caixa disseram. O que ninguém disse aparece como "não informado". Pedido nunca aparece como feito.
'use strict';
const NAO_DITO = 'não informado', doCad = (id) => CAD.servidores.find((x) => x.id === id) || {};
const nomeDe = (id) => doCad(id).nome || id;
const tempo = (ms) => (ms < 1000 ? plural(ms, 'milissegundo', 'milissegundos') : (ms / 1000).toFixed(1).replace('.', ',') + (ms < 2000 ? ' segundo' : ' segundos'));
const tamanho = (b) => (b < 1048576 ? 'menos de 1 megabyte' : b < 1e9 ? plural(Math.round(b / 1048576), 'megabyte', 'megabytes') : (b / 1e9).toFixed(1).replace('.', ',') + ' gigabytes');

function resumoServidores(todos_) {
  const l = todos_.filter((r) => !r.falta); if (!l.length) return 'Nenhum servidor com endereço para conferir.';
  const fora = l.filter((r) => !r.ok), rede = fora.filter((r) => r.semInternet);
  if (rede.length) return 'O celular está sem internet. Não dá para saber dos servidores.';
  if (!fora.length) return l.length === 1 ? nomeDe(l[0].id) + ' está no ar.' : 'Os ' + l.length + ' servidores estão no ar.';
  return (fora.length === 1 ? '1 servidor fora do ar. ' : fora.length + ' servidores fora do ar. ') + fora.map((r) => nomeDe(r.id) + ': ' + r.motivo + '.').join(' ') + (fora.length < l.length ? ' ' + (l.length - fora.length === 1 ? 'O outro está no ar.' : 'Os outros ' + (l.length - fora.length) + ' estão no ar.') : '');
}
const andando = (v) => v.estado !== 'completed', certo = (v) => v.fim === 'success';
function frasePublicacao(vezes) {
  if (!vezes.length) return 'nenhuma registrada no GitHub';
  const v = vezes[0], boa = vezes.find(certo);
  if (andando(v)) return 'em andamento, começou ' + ha(v.quando);
  if (certo(v)) return 'deu certo, ' + ha(v.quando);
  return (v.fim === 'failure' ? 'falhou, ' : 'não terminou, ') + ha(v.quando) + (boa ? '. A última que deu certo foi ' + ha(boa.quando) : '');
}
/** O que se sabe depois do pedido. Uma publicação posterior pode não ser a do pedido, e a frase não diz que é. */
function frasePedido(p, vezes) {
  if (!p) return '';
  const c = 'Você pediu para publicar ' + ha(p.quando) + '. '; if (!vezes) return c + 'Não sei se já foi publicado.';
  const v = vezes.find((x) => x.quando >= p.quando); if (!v) return c + 'Ainda não foi publicado.';
  return c + (andando(v) ? 'Uma publicação começou depois do pedido e não terminou.' : certo(v) ? 'Uma publicação deu certo depois do pedido.' : 'A publicação depois do pedido não deu certo.');
}
const MOTIVO_SEM_CHAMAR = { silencio: 'A caixa está em silêncio: Claude só é chamado quando acabar.', sem_campainha: 'A campainha de Claude não está montada: só vai ver quando olhar a caixa.', limite: 'As campainhas de hoje acabaram: Claude só vê quando olhar a caixa.', ja_tocou: 'Claude já tinha sido chamado e ainda não leu.', pausa: 'Claude está em pausa.' };

let ultimaFala = 'Ainda não conferi.';
TELAS.servidores = async () => {
  const ligado = !precisaServidor(), cartoes = {}, sabido = {}; // sabido[id] = { vezes, pedido }
  const linha = (rotulo) => { const v = el('span', {}, 'conferindo'); return { p: el('p', {}, el('strong', {}, rotulo + ': '), v), diz: (t) => { v.textContent = t + '.'; } }; };
  const resumo = el('p', { cls: 'cartao resumo', id: 'sv-resumo' }, 'Conferindo.');
  const publicar = async (id) => {
    const texto = [nos('O app não publica. Ele manda, pela caixa, um pedido seu para Claude rodar a publicação no GitHub uma vez.'), 'Vai ao ar o que já está na ' + CAD.principal + '. A versão de agora é trocada na hora.', id === 'caixa' && 'Se a caixa estiver fora do ar, o pedido não chega. Nesse caso, use Ver no GitHub.'].filter(Boolean);
    if (!await perguntar({ titulo: 'Pedir para publicar: ' + nomeDe(id) + '?', texto, sim: 'Pedir com digital' })) return;
    const r = await tentar(() => pedir('publicar', { id })); if (!r) return;
    sabido[id].pedido = { quando: r.quando, assunto_id: r.assunto_id, titulo: 'Publicar de novo: ' + nomeDe(id) }; mostrarPedido(id);
    falar('Pedido enviado. Ainda não foi publicado. ' + (r.chamou ? nos('Claude está sendo chamado.') : (MOTIVO_SEM_CHAMAR[r.motivo] && nos(MOTIVO_SEM_CHAMAR[r.motivo])) || nos('Claude não foi chamado agora.')));
  };
  const mostrarPedido = (id) => { const s = sabido[id], c = cartoes[id], p = s.pedido && Date.now() - s.pedido.quando < 7 * 86400000 ? s.pedido : null; c.pedido.hidden = c.conversa.hidden = !p; c.pedido.textContent = frasePedido(p, s.vezes); };
  const cartao = ([id, nome]) => {
    const c = cartoes[id] = { estado: el('p', { cls: 'sv-estado' }, 'Conferindo.'), versao: linha('Versão'), publicacao: linha('Última publicação'), uso: linha('Plano grátis'), pedido: el('p', { hidden: true }), situacao: doCad(id).loja ? linha('Situação') : null }; sabido[id] = {};
    c.conversa = el('button', { type: 'button', hidden: true, 'aria-label': 'Ver a conversa do pedido: ' + nome, ao: () => ir('assunto', { id: sabido[id].pedido.assunto_id, titulo: sabido[id].pedido.titulo }) }, 'Ver a conversa do pedido');
    c.uso.diz(doCad(id).loja ? NAO_DITO + ' aqui. No Ânima, veja em Loja, Uso do servidor' : id === 'caixa' && ligado ? 'conferindo' : NAO_DITO);
    if (id === 'caixa' && ligado) { c.pausa = el('button', { type: 'button', id: 'sv-pausa', hidden: true, ao: async () => { const liga = !est.pausa.tudo, r = await tentar(() => rede('PUT', '/ajustes', { pausa: { tudo: liga } }), liga ? 'Caixa em pausa. Ninguém lê, escreve nem é chamado.' : 'Caixa reaberta.'); if (r) { est = r; mostrarPausa(); } } }); }
    return el('section', { cls: 'cartao servidor', id: 'sv-' + id }, el('h3', {}, nome), c.estado, c.situacao && c.situacao.p, c.versao.p, c.publicacao.p, c.uso.p, c.pedido,
      el('div', { cls: 'linha' }, ligado && app.deus && doCad(id).fluxo && quemFaz() && botao('Pedir para publicar', () => publicar(id), '', 'Pedir para publicar de novo: ' + nome), doCad(id).loja && botao('Pausar ou reabrir a loja', () => ir('pausarloja')), c.pausa, c.conversa, CAD.repositorio && doCad(id).fluxo && botao('Ver no GitHub', () => tentar(() => pedir('abrir', { qual: 'fluxo', id })), '', 'Ver no GitHub a publicação: ' + nome)));
  };
  const mostrarPausa = () => { const b = cartoes.caixa.pausa; b.hidden = false; b.textContent = est.pausa.tudo ? 'Reabrir a caixa' : 'Pausar a caixa'; };
  let vez = 0;
  const conferir = async () => {
    const minha = ++vez, vale = () => minha === vez && resumo.isConnected;
    const l = await Promise.all(SERVIDORES.map(async ([id]) => {
      let r; try { r = await pedir('conferir', { id }); } catch (e) { r = { id, ok: false, motivo: e.message }; }
      if (!vale()) return r; const c = cartoes[id], sec = $('#sv-' + id);
      sec.classList.toggle('fora', !r.ok && !r.semInternet && !r.falta); sec.classList.toggle('no-ar', !!r.ok);
      c.estado.textContent = r.ok ? 'No ar. Respondeu em ' + tempo(r.ms) + '.' : r.falta ? 'Não conferi: ' + r.motivo + '.' : r.semInternet ? 'Não sei: o celular está sem internet.' : 'Fora do ar: ' + r.motivo + '.';
      c.versao.diz(r.versao || NAO_DITO); if (c.situacao) c.situacao.diz(r.pronta === false ? 'incompleta, ainda não abre' : r.pausada === true ? 'em pausa' : r.pausada === false ? 'aberta' : NAO_DITO);
      return r;
    }));
    if (!vale()) return; ultimaFala = resumoServidores(l); resumo.textContent = ultimaFala; falar(ultimaFala, true);
  };
  const conferirResto = async () => {
    let s = null; if (ligado) { try { s = await rede('GET', '/servidores'); await atualizar(); } catch (e) { /* a caixa fora do ar já aparece no cartão dela */ } }
    if (!resumo.isConnected) return;
    if (ligado) cartoes.caixa.uso.diz(s && s.espaco !== null ? 'espaço usado, ' + tamanho(s.espaco) + ' de ' + tamanho(s.limite_espaco) + '. Pedidos do dia: ' + NAO_DITO : NAO_DITO);
    if (s) { mostrarPausa(); desenharAbas(); }
    for (const [id] of SERVIDORES) if (s) { sabido[id].pedido = s.pedidos[id]; mostrarPedido(id); }
    await Promise.all(SERVIDORES.map(async ([id]) => {
      let frase; try { const { vezes } = await pedir('publicacao', { id }); sabido[id].vezes = vezes; frase = frasePublicacao(vezes); } catch (e) { sabido[id].vezes = null; frase = NAO_DITO + ', porque ' + e.message; }
      cartoes[id].publicacao.diz(frase); mostrarPedido(id);
    }));
  };
  const tudo = () => { conferir(); conferirResto(); };
  setTimeout(tudo, 0); // a tela abre logo; o resumo é falado quando chega
  app = { ...app, ...(await pedir('estadoApp').catch(() => ({}))) };
  return [el('h2', {}, 'Servidores'), resumo,
    el('div', { cls: 'linha' }, botao('Conferir de novo', () => { falar('Conferindo.'); tudo(); }, 'principal'), botao('Ouvir o resumo', () => ouvir([{ quem: 'dono', texto: ultimaFala }]))),
    !ligado && el('p', { cls: 'cartao' }, 'Para pedir publicação, ligue este app à caixa em Mais, Servidor.'),
    ligado && !app.deus && el('p', { cls: 'suave' }, 'Para pedir publicação e ver diagnóstico, DNS e versões, abra o modo deus, em Mais.'),
    SERVIDORES.map(cartao), chaveAviso('vigiaServidor', 'Avisar no celular quando algum cair ou voltar'), botao('Mudar os endereços', () => ir('enderecos'), 'larga'), app.deus && botao('Incluir ou tirar servidores', () => ir('cadservidores'), 'larga'),
    app.deus && [el('h3', {}, 'Na sua conta da Cloudflare'), el('p', { cls: 'suave' }, 'Usam a chave guardada em Mais, Cofre, que abre com a digital.'), NA_NUVEM.map(([id, nome, valor]) => larga(nome, valor || '', () => ir(id)))],
    el('p', { cls: 'suave' }, 'Quem confere é este celular. Responder não quer dizer que tudo no servidor funciona. O limite diário do plano grátis é um só para a conta inteira.')];
};
TELAS.enderecos = async () => {
  app = { ...app, ...(await pedir('estadoApp')) };
  return [el('h2', {}, 'Endereços'), el('p', { cls: 'suave' }, 'Deixe vazio e guarde para voltar ao endereço do cadastro. Vale só neste celular. O da caixa não pode ficar vazio.'), SERVIDORES.flatMap(([id, nome]) => {
    const c = el('input', { type: 'url', id: 'ed-' + id, value: app.enderecos[id] || '', autocapitalize: 'none', spellcheck: 'false' });
    return [el('label', { for: 'ed-' + id }, nome), c, el('div', { cls: 'linha' }, botao('Guardar', async () => { const r = await tentar(() => pedir('endereco', { id, endereco: c.value.trim() }), 'Endereço guardado: ' + nome + '.'); if (r) c.value = r.endereco; }, '', 'Guardar endereço: ' + nome))];
  })];
};
TELAS.pausarloja = async () => [el('h2', {}, 'Pausar ou reabrir a loja'), el('div', { cls: 'cartao' }, el('p', {}, 'Só o Ânima pausa a loja: a chave dela fica no aparelho em que ela foi ativada, e não vem para este app.'),
  el('ol', {}, ['Abra o Ânima no aparelho da loja.', 'Entre em Loja.', 'Toque em Pausar a loja. Para voltar, o mesmo botão diz Abrir a loja de novo.', 'Volte aqui e toque em Conferir de novo: a linha Situação diz se a loja está em pausa ou aberta.'].map((t) => el('li', {}, t)))),
  botao('Abrir o Ânima', () => tentar(() => pedir('abrir', { qual: 'anima' })), 'principal larga')];

iniciar();
