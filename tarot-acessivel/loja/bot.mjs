// Loja do Ânima: o bot do Telegram. Avisa quem atende, recebe os botões e as respostas.
//
// Regras:
//   Só a conta vinculada pelo código de uso único do app manda em alguma coisa, e só na conversa particular com o bot.
//   A conversa com o bot não é cifrada de ponta a ponta: daqui só saem nome, valor, tipo e código do pedido.
//   Cliente só recebe aviso se tiver iniciado o bot pelo link da própria página, e o aviso não leva conteúdo nenhum.
//   Botão tocado de novo, ou aviso repetido pelo Telegram, não faz nada duas vezes (quem garante é a ação, em loja.js).
import { seloFechar, seloFecharBytes, seloResumo, seloHex, seloSorte, LJ_MAX } from './dados-gerados.mjs';
import { HORA, Problema, reais, creditos, plural, diaHora, texto } from './contas.mjs';

const resumo = async (t) => seloHex(await seloResumo(t));
export const curto = (id) => id.slice(0, 6);
const TEMPO_RASCUNHO = 6 * HORA;

export function avisoCompra(o, c) {
  return { texto: 'Compra ' + curto(o.id) + ' de ' + c.nome + '.\nDiz que pagou ' + reais(o.pacote.valor) + ' por ' + creditos(o.pacote.creditos) + '.\nConfira no extrato do banco e escolha.',
    botoes: [[['Recebi', 'aprovar:' + o.id], ['Não recebi', 'negar:' + o.id]], [['Ver depois', 'depois:' + o.id]]] };
}
export function avisoPedido(p, c) {
  const n = p.servico.preco, r = p.itens.filter((i) => !i.pub).length;
  return { texto: 'Pedido ' + curto(p.id) + ' de ' + c.nome + ': ' + p.servico.nome + '.\n' + (n ? creditos(n) + (n === 1 ? ' reservado' : ' reservados') : 'Sem custo') + (p.estado === 'aceito' ? ', já aceito' : '') + '.\nPrazo: ' + diaHora(p.prazo) + '.' + (r ? '\nRascunho com ' + plural(r, 'item', 'itens') + '.' : '') + '\nA pergunta está no Ânima, em Loja.',
    botoes: [(p.estado === 'novo' ? [['Aceitar', 'aceitar:' + p.id]] : []).concat([['Recusar', 'recusar:' + p.id]]), [['Responder por aqui', 'resp:' + p.id]]] };
}
const botoesRascunho = (id) => [[['Publicar agora', 'publicar:' + id]], [['Apagar o rascunho', 'descartar:' + id], ['Continuar depois', 'parar:' + id]]];

/** Diz algo na conversa de onde veio a mensagem. */
export const dizer = (loja, chat, t, botoes) => loja.saida('chat', 'sendMessage', { text: t.slice(0, 4000), link_preview_options: { is_disabled: true }, reply_markup: botoes && botoes.length ? { inline_keyboard: botoes.map((l) => l.map(([text, callback_data]) => ({ text, callback_data }))) } : undefined }, chat);

/** Roda dentro da fila da loja. Devolve uma função quando sobra trabalho demorado (baixar arquivo). */
export async function tratarTelegram(loja, u) {
  const cb = u.callback_query, m = cb ? cb.message : u.message;
  if (!m || !m.chat || m.chat.type !== 'private') return null;
  const chat = m.chat.id, de = (cb ? cb.from : m.from) || {};
  if (de.id !== chat || de.is_bot) return null;
  const d = await loja.dono(), t = cb ? '' : String(m.text || '').trim();
  const ini = t.match(/^\/start(?:@\w+)?\s+(dono|c)_([a-f0-9]{32})$/);
  if (ini) { await (ini[1] === 'dono' ? vincularDono(loja, d, chat, ini[2]) : vincularCliente(loja, d, chat, ini[2])); return null; }
  if (!d || d.tg !== chat) { if (cb) await loja.saida('chat', 'answerCallbackQuery', { callback_query_id: cb.id }, chat); else await deFora(loja, chat, t); return null; }
  try {
    return cb ? await botao(loja, chat, cb) : await mensagem(loja, chat, m, t);
  } catch (e) {
    const msg = e instanceof Problema ? e.message : 'Algo falhou aqui. Nada foi confirmado. Tente de novo.';
    if (cb) await loja.saida('chat', 'answerCallbackQuery', { callback_query_id: cb.id }, chat);
    await dizer(loja, chat, msg);
    return null;
  }
}

async function vincularDono(loja, d, chat, cod) {
  const c = d && d.cod;
  if (!c || c.ate < loja.agora() || c.h !== await resumo(cod)) { await freioDeFora(loja, chat, 'Esse código não vale mais. Gere outro no Ânima, em Loja.'); return; }
  const velho = d.tg; delete d.cod; d.tg = chat; await loja.st.put('dono', d);
  if (velho && velho !== chat) await dizer(loja, velho, 'Esta conta não controla mais a loja: outra foi vinculada pelo Ânima.');
  if (loja.aoVincular) await loja.aoVincular(chat);
  await dizer(loja, chat, 'Pronto. Esta conta controla a loja. Aqui chegam as compras e os pedidos, com botões para responder.\nEscreva ajuda para ouvir o que eu faço.');
}
async function vincularCliente(loja, d, chat, cod) {
  const k = 'cod:' + (await resumo(cod)), v = await loja.st.get(k), c = v && v.ate > loja.agora() && await loja.st.get('c:' + v.cid);
  if (!c) { await freioDeFora(loja, chat, 'Esse link não vale mais. Abra a sua página e toque de novo em Receber avisos no Telegram.'); return; }
  c.tg = chat; await loja.st.delete(k); await loja.st.put('c:' + c.id, c);
  await dizer(loja, chat, 'Certo. Aviso aqui quando algo mudar na sua página. O aviso não mostra a resposta. Para parar, escreva parar.');
}
/** Uma resposta por minuto para quem não é da loja: o bot não vira brinquedo. */
async function freioDeFora(loja, chat, msg) { try { loja.frear('tg:' + chat, 1, 60000); } catch (e) { return; } await dizer(loja, chat, msg); }
async function deFora(loja, chat, t) {
  if (/^\/?parar$/i.test(t)) {
    let n = 0;
    for (const c of await loja.lista('c:')) if (c.tg === chat) { delete c.tg; await loja.st.put('c:' + c.id, c); n++; }
    await freioDeFora(loja, chat, n ? 'Parei de avisar. Para voltar, use o botão na sua página.' : 'Você não recebe avisos daqui.');
    return;
  }
  await freioDeFora(loja, chat, 'Este bot só avisa. Compras, pedidos e respostas ficam na página da loja.');
}

// ---------------------------------------------------------------- botões
const DIRETAS = ['aprovar', 'negar', 'depois', 'aceitar', 'publicar', 'descartar'];
async function botao(loja, chat, cb) {
  const [acao, id, resto] = String(cb.data || '').split(':'), msg = cb.message;
  const ok = (texto1) => loja.saida('chat', 'answerCallbackQuery', { callback_query_id: cb.id, text: texto1 ? texto1.slice(0, 190) : undefined }, chat);
  // o aviso fica com o resultado escrito e sem os botões já usados
  const fechar = async (r, botoes) => { await ok(r); await loja.saida('chat', 'editMessageText', { message_id: msg.message_id, text: ((msg.text || '') + '\n\n' + r).slice(-4000), reply_markup: botoes ? { inline_keyboard: botoes.map((l) => l.map(([text, callback_data]) => ({ text, callback_data }))) } : undefined }, chat); await dizer(loja, chat, r); };
  if (DIRETAS.includes(acao)) {
    const r = await loja.agir({ acao, id });
    if (acao === 'publicar' || acao === 'descartar') await loja.st.delete('conversa');
    await fechar(r.texto, acao === 'aceitar' ? [[['Recusar', 'recusar:' + id]], [['Responder por aqui', 'resp:' + id]]] : acao === 'depois' ? avisoCompra(await loja.achar('o', id), { nome: '' }).botoes : null);
    return null;
  }
  if (acao === 'recusar') {
    const p = await loja.achar('p', id);
    if (!loja.aberta(p, 'p')) throw new Problema('Este pedido não está mais aberto.');
    await loja.st.put('conversa', { t: 'motivo', id, ate: loja.agora() + HORA });
    await ok(); await dizer(loja, chat, 'Recusar o pedido ' + curto(id) + ' de ' + (await loja.nomeDe(p.cid)) + '? Os créditos voltam para o saldo. Escreva o motivo, que aparece na página da pessoa, ou escolha.', [[['Recusar sem motivo', 'recusarja:' + id]], [['Não recusar', 'parar:' + id]]]);
    return null;
  }
  if (acao === 'recusarja') { await loja.st.delete('conversa'); await fechar((await loja.agir({ acao: 'recusar', id })).texto); return null; }
  if (acao === 'resp') {
    const p = await loja.achar('p', id);
    if (!['novo', 'aceito', 'publicado'].includes(p.estado)) throw new Problema('Este pedido não está mais aberto.');
    await loja.st.put('conversa', { t: 'resp', id, ate: loja.agora() + TEMPO_RASCUNHO });
    await ok(); await dizer(loja, chat, 'Respondendo ao pedido ' + curto(id) + ' de ' + (await loja.nomeDe(p.cid)) + ': ' + p.servico.nome + '.\nMande texto, áudio, PDF ou foto, quantos quiser. Nada aparece para a pessoa até você tocar em Publicar agora.\nCada arquivo pode ter até 20 megabytes. Maior que isso, publique pelo Ânima.', [[['Cancelar', 'parar:' + id]]]);
    return null;
  }
  if (acao === 'parar') { await loja.st.delete('conversa'); await fechar('Certo, parei. O rascunho continua guardado, se houver.'); return null; }
  if (loja.botaoExtra && await loja.botaoExtra(chat, acao, id, resto, ok, fechar)) return null;
  await ok('Esse botão não vale mais.');
  return null;
}

// ---------------------------------------------------------------- mensagens de quem atende
const NOMES_TIPO = { voice: 'Áudio', audio: 'Áudio', document: 'Arquivo', photo: 'Foto', video: 'Vídeo' };
function arquivoDe(m) {
  const k = Object.keys(NOMES_TIPO).find((x) => m[x]);
  if (!k) return null;
  const f = k === 'photo' ? m.photo[m.photo.length - 1] : m[k];
  const mime = f.mime_type || (k === 'photo' ? 'image/jpeg' : k === 'voice' ? 'audio/ogg' : 'application/octet-stream');
  return { id: f.file_id, tam: f.file_size || 0, mime: String(mime).slice(0, 80), nome: texto(f.file_name, 120) || NOMES_TIPO[k], tipo: NOMES_TIPO[k] };
}
async function mensagem(loja, chat, m, t) {
  let conv = await loja.st.get('conversa');
  if (conv && conv.ate < loja.agora()) { await loja.st.delete('conversa'); conv = null; }
  const arq = arquivoDe(m);
  // responder citando o aviso do pedido também vale
  const cit = m.reply_to_message, cod = cit && cit.from && cit.from.is_bot && (String(cit.text || '').match(/pedido ([a-f0-9]{6})\b/i) || [])[1];
  if (cod && !t.startsWith('/')) { const p = (await loja.abertos()).find(([k, v]) => k === 'p' && curto(v.id) === cod); if (p) conv = { t: 'resp', id: p[1].id, ate: loja.agora() + TEMPO_RASCUNHO }; }
  if (conv && !t.startsWith('/')) {
    if (conv.t === 'motivo' && t) { await loja.st.delete('conversa'); await dizer(loja, chat, (await loja.agir({ acao: 'recusar', id: conv.id, motivo: t })).texto); return null; }
    if (conv.t === 'resp') {
      await loja.st.put('conversa', conv);
      const p = await loja.achar('p', conv.id), c = await loja.cliente(p.cid);
      if (arq) return receberArquivo(loja, chat, conv.id, c, arq, m.caption);
      if (t) { await loja.guardarTexto(conv.id, seloSorte(6), await seloFechar(c.pub, { texto: texto(t, 20000) }), 'bot'); await dizerRascunho(loja, chat, conv.id, 'Texto guardado.'); return null; }
    }
  }
  if (arq) { await dizer(loja, chat, 'Não sei de quem é este arquivo. Toque em Responder por aqui no aviso do pedido e mande de novo.'); return null; }
  if (t && loja.comando) { await loja.comando(chat, t); return null; }
  await dizer(loja, chat, 'Não entendi. Use os botões dos avisos.');
  return null;
}
async function dizerRascunho(loja, chat, id, antes) {
  const p = await loja.achar('p', id), n = p.itens.filter((i) => !i.pub).length;
  await dizer(loja, chat, antes + ' Rascunho do pedido ' + curto(id) + ' com ' + plural(n, 'item', 'itens') + '. Mande mais ou publique.', botoesRascunho(id));
}
async function receberArquivo(loja, chat, id, c, arq, legenda) {
  if (arq.tam > LJ_MAX.arquivo) throw new Problema('O arquivo passa de 20 megabytes, o limite do Telegram para o bot. Publique pelo Ânima, em Loja.');
  await dizer(loja, chat, 'Recebendo: ' + arq.nome + '.');
  const leg = texto(legenda, 4000);
  // fora da fila: baixar demora, e a loja não pode parar por isso
  return async () => {
    try {
      const bytes = await seloFecharBytes(c.pub, await loja.baixarTelegram(arq.id)), selo = await seloFechar(c.pub, { nome: arq.nome, mime: arq.mime }), t = leg && await seloFechar(c.pub, { texto: leg });
      await loja.so(async () => { await loja.guardarArquivo(id, seloSorte(6), selo, bytes, 'bot'); if (t) await loja.guardarTexto(id, seloSorte(6), t, 'bot'); await dizerRascunho(loja, chat, id, arq.tipo + ' guardado.'); });
    } catch (e) { await loja.so(() => dizer(loja, chat, e instanceof Problema ? e.message : 'Não consegui guardar o arquivo. Mande de novo.')); }
  };
}
