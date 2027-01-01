// Loja do Ânima: as permissões da ponte com a Muse que mexem com a loja e com pedidos. ponte.mjs confere antes a chave, a permissão e os limites. Para ela ler: PONTE.md.
//
// Como um pedido chega legível, sem o servidor guardar nada aberto:
//   A pergunta continua fechada só para o aparelho de quem atende. Com a permissão Pedidos ligada, o app abre lá, tira o que não pode ir e fecha uma cópia para a chave da ponte (mp:<pedido>).
//   A chave particular da ponte fica aqui trancada com a chave que só a Muse tem. O servidor abre a cópia na hora do pedido dela e esquece. Vazando os dados guardados, não há pergunta legível.
//   Quem decide o que vai é o app: só ele sabe quem está em Nunca mandar esta ficha. O servidor confere de novo o aceite da privacidade (LJ_PRIVACIDADE_CLAUDE, LJ_PRIVACIDADE_MUSE) e se o pedido espera resposta.
// Regras:
//   Carta só entra em resposta pelo código de um sorteio feito aqui, ou do jogo que o app mandou. Nome de carta escrito pela Muse não vira tiragem.
//   Mudar a loja e guardar rascunho não mudam nada sozinhos: esperam a pessoa decidir no app. Só publicar age na hora.
//   Propor, guardar e publicar vão em duas etapas: a primeira mostra tudo e dá um código de uma vez só, preso àquele conteúdo exato, por 30 minutos. O servidor não tem como saber se a pessoa disse sim: isso é da conversa. Por isso publicar avisa pelo bot, tem limite por dia e fica no registro com o código do pedido.
//   O que é de um pedido some quando ele deixa de esperar resposta (gravar, em loja.js), quando a permissão é desligada e quando a chave é revogada.
import { seloAbrir, seloFechar, seloFecharBytes, seloResumo, seloHex, seloSorte, cofreDecifrar, cofreB64, LJ_REGRAS, LJ_MAX, LJ_TIPOS, LJ_TEMAS, LJ_FUNDOS, LJ_DESTAQUES, LJ_ICONES, LJ_PRIVACIDADE_CLAUDE, LJ_PRIVACIDADE_MUSE, CS_ORACULOS, EMBUTIDOS, TIRAGENS, SORTEIO } from './dados-gerados.mjs';
import { DIA, Problema, selo, creditos, hoje } from './contas.mjs';
import { tapar } from './relatos.mjs';
import { receberAudio, audioCerto, verAudio, audiosPainel } from './audio.mjs';

const VALE = 30 * 60000, MAX_CODIGOS = 20, MAX_SORTEIOS = 8, MAX_MUDANCAS = 20, MAX_CAMINHOS = 40, MAX_TEXTO = 20000, MAX_LETRAS = 60000, MAX_FOTOS = 40, MAX_SELO = 60000, MAX_PEDIDOS = 100;
export const PUBLICAR_DIA = 20;
const CARTAS = 'https://raw.githubusercontent.com/elliphas/mellon/main/tarot-acessivel/web/'; // as fotos públicas dos baralhos do app, as mesmas que a mesa usa
const resumo = async (t) => seloHex(await seloResumo(t));
const quando = (t) => new Date(t).toISOString();
const curto = (id) => id.slice(0, 6);
const eTexto = (v) => typeof v === 'string';
export const PRE_PEDIDO = ['mp:', 'ms:', 'mr:']; // a cópia do pedido, os sorteios e o rascunho. O áudio (ma:) tem partes e cota: sai por audio.mjs

/** O corpo só pode ter o que a rota conhece: assim um nome errado não passa em silêncio. */
function certo(corpo, tem) {
  if (!corpo) throw new Problema('Mande um corpo em JSON, com até 150 mil letras.');
  const fora = Object.keys(corpo).find((k) => !tem.includes(k)); if (fora) throw new Problema('Não conheço um dos campos. Esta rota aceita: ' + tem.join(', ') + '.');
  return corpo;
}
/** A primeira chamada devolve a prévia e um código; a segunda, igual e com ele, devolve nulo e segue. */
async function duasEtapas(loja, p, corpo, acao, conteudo, previa, aviso) {
  const t = loja.agora(), l = ((await loja.st.get('ponteConf')) || []).filter((x) => x.ate > t), marca = (c) => resumo('ponte-conf:' + JSON.stringify([p.h, c, acao, conteudo])), veio = String(corpo.confirmar || '').trim().toLowerCase();
  if (veio) { const h = await marca(veio), i = l.findIndex((x) => x.h === h); if (i >= 0) { l.splice(i, 1); await loja.st.put('ponteConf', l); return null; } }
  const codigo = seloSorte(3); await loja.st.put('ponteConf', [{ h: await marca(codigo), ate: t + VALE }, ...l].slice(0, MAX_CODIGOS));
  return Object.assign({ nada_foi_feito_ainda: true }, previa, { codigo, vale_ate: quando(t + VALE), aviso: (veio ? 'O código não vale: já foi usado, venceu ou algo mudou. ' : '') + aviso + ' Só com o sim da pessoa, chame de novo com o mesmo corpo e confirmar = ' + codigo + '.' });
}

// ---------------------------------------------------------------- apresentação: ler e propor mudanças
const R = LJ_REGRAS, nomes = (o) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, Array.isArray(v) ? v[0] : v.nome || v]));
const mudancas = async (loja) => (await loja.lista('mm:')).sort((a, b) => a.quando - b.quando);
export async function lerAjustes(loja) {
  return {
    area: 'apresentacao', gerado_em: quando(loja.agora()), ajustes: R.paraClaude(await loja.cfg()),
    opcoes: { tipo: nomes(Object.fromEntries(Object.entries(LJ_TIPOS).filter(([, t]) => !t.velho))), oraculo: Object.fromEntries(CS_ORACULOS.map((o) => [o.id, o.nome])), icone: nomes(LJ_ICONES), tema: nomes(LJ_TEMAS), fundo: nomes(LJ_FUNDOS), destaque: nomes(LJ_DESTAQUES) },
    esperando_a_pessoa: (await mudancas(loja)).map((m) => m.frase)
  };
}
/** O valor pedido precisa sair da conferência do mesmo tipo e com os mesmos campos: "não" no lugar de false não passa. */
function mesmoTipo(pedido, ficou, nome) {
  const ruim = () => { throw new Problema('Valor de tipo errado ou campo que não existe em ' + nome + '. Siga o formato que vem em ajustes.'); };
  if (pedido === null || pedido === '') return;
  if (Array.isArray(pedido)) { if (!Array.isArray(ficou) || pedido.length !== ficou.length) ruim(); return; }
  if (typeof pedido === 'object') { if (!ficou || typeof ficou !== 'object') ruim(); Object.keys(pedido).forEach((k) => { if (k !== 'id') { if (!Object.prototype.hasOwnProperty.call(ficou, k) && pedido[k] !== '') ruim(); mesmoTipo(pedido[k], ficou[k], nome); } }); return; }
  if (typeof pedido !== typeof ficou) ruim();
}
export async function proporAjustes(loja, { p, corpo }) {
  const { mudar } = certo(corpo, ['mudar', 'confirmar']); if (!mudar || typeof mudar !== 'object' || Array.isArray(mudar)) throw new Problema('Em mudar, mande {"caminho": valor}.');
  const pedidos = Object.entries(mudar), espera = await mudancas(loja);
  if (!pedidos.length || pedidos.length > MAX_CAMINHOS) throw new Problema('Mande de 1 a ' + MAX_CAMINHOS + ' mudanças por vez.');
  if (espera.length >= MAX_MUDANCAS) throw new Problema('Há mudanças demais esperando a pessoa. Peça para decidir as que já estão no Ânima, em Loja.', 409);
  pedidos.forEach(([c]) => R.podeMudar(c));
  // o que já foi proposto e espera a pessoa conta como feito, para uma proposta não brigar com a outra
  const antes = R.paraClaude(await loja.cfg()); espera.forEach((m) => Object.entries(m.valores).forEach(([c, v]) => { try { R.por(antes, c, v); } catch (e) { /* o item saiu da loja: o app diz */ } }));
  const depois = structuredClone(antes);
  for (const [c, v] of pedidos) {
    const item = /^(servicos|pacotes|cupons|faq)\/[^/]+$/.test(c), ha = item && R.ler(depois, c);
    if (c === 'ordem' && !(Array.isArray(v) && v.length === depois.faq.length && new Set(v).size === v.length && v.every((x) => depois.faq.some((f) => f.id === x)))) throw new Problema('Em ordem, mande todos os códigos das perguntas, uma vez cada.');
    if (item && v !== null && (typeof v !== 'object' || Array.isArray(v))) throw new Problema('Item inteiro é um objeto, e null apaga. Para mudar um campo, use o caminho com o nome dele.');
    if (item && v === null && !ha) throw new Problema('Não achei um dos itens a apagar.');
    if (item && v && ha) throw new Problema('Este item já existe: mude campo por campo, com o caminho de cada um.');
    if (!item && (v === null || v === undefined)) throw new Problema('Para limpar um campo, mande texto vazio. null só apaga um item.');
    R.por(depois, c, structuredClone(v));
  }
  const { inteira } = R.fechar(antes, depois, hoje(loja.agora())), valores = {}, de = {}, previa = [];
  pedidos.forEach(([c, v]) => {
    const ficou = R.ler(inteira, c), velho = R.ler(antes, c); mesmoTipo(v, ficou, R.falarCaminho(v === null ? antes : inteira, c));
    const novo = ficou === undefined ? (c.split('/').length === 2 && !c.startsWith('avulso/') ? null : '') : ficou; if (JSON.stringify(velho === undefined ? '' : velho) === JSON.stringify(novo)) return;
    valores[c] = novo; de[c] = velho === undefined ? null : velho; previa.push({ caminho: c, campo: R.falarCaminho(novo === null ? antes : inteira, c), de: R.falarValor(antes, c, velho), para: R.falarValor(inteira, c, novo) });
  });
  if (!previa.length) throw new Problema('A loja já está assim. Nada a mudar.', 409);
  const frase = 'Mudar a loja: ' + previa.slice(0, 6).map((x) => (valores[x.caminho] === null ? 'apagar ' : '') + x.campo).join('; ') + (previa.length > 6 ? ' e mais ' + (previa.length - 6) : '') + '.';
  const falta = await duasEtapas(loja, p, corpo, 'propor', [valores, de], { mudancas: previa }, 'Mostre à pessoa cada mudança, com o valor de antes e o de depois.'); if (falta) return falta;
  const t = loja.agora(), id = seloSorte(6); await loja.st.put('mm:' + id, { id, quando: t, frase, valores, antes: de });
  return { area: 'apresentacao', proposta: frase, no_app: 'Nada mudou na loja. A pessoa decide no Ânima, em Loja, Mudanças propostas pela Muse.' };
}

// ---------------------------------------------------------------- pedidos sem resposta
export const aceitou = (c) => !!(c && c.aceite && c.aceite.versao >= LJ_PRIVACIDADE_MUSE);
/** As publicações da Muse, pela ponte ou pela caixa dela no conector, somam num limite só. */
export const contarPublicacao = (loja) => loja.frearGuardado('ponte:publicar', PUBLICAR_DIA, DIA, 'O limite é de ' + PUBLICAR_DIA + ' publicações por dia pela Muse. As outras, a pessoa publica no Ânima.');
/** Os pedidos que a Muse pode ver: o app mandou, a pessoa aceitou o texto que fala dela e ainda não há resposta. */
async function visiveis(loja) {
  const r = [], fora = [];
  for (const [k, v] of await loja.st.list({ prefix: 'mp:' })) {
    const p = await loja.achar('p', k.slice(3)).catch(() => null), c = p && await loja.st.get('c:' + p.cid);
    if (p && loja.aberta(p, 'p') && aceitou(c)) r.push({ p, c, v }); else fora.push(k);
  }
  if (fora.length) await loja.apagar(fora);
  return r.sort((a, b) => a.p.prazo - b.p.prazo);
}
const privada = async (p, chave) => cofreDecifrar(cofreB64(await seloResumo('loja-ponte-selo:' + chave)), p.priv);
async function umPedido(loja, { p: ponte, chave }, codigo) {
  const l = /^[a-f0-9]{6}$/.test(codigo || '') ? (await visiveis(loja)).filter((x) => curto(x.p.id) === codigo) : [];
  if (l.length !== 1) throw new Problema('Não achei esse pedido entre os que esperam resposta e podem vir para cá.', 404);
  const x = l[0]; try { x.priv = await privada(ponte, chave); x.q = await seloAbrir(x.priv, x.v.cif); } catch (e) { throw new Problema('Este pedido não abriu. Peça à pessoa para abrir a Loja no Ânima e tocar em Atualizar.', 409); }
  x.sorteios = []; for (const s of (await loja.st.get('ms:' + x.p.id)) || []) x.sorteios.push(await seloAbrir(x.priv, s));
  x.jogo = Array.isArray(x.q.jogo) ? x.q.jogo : [];
  return x;
}
const situacao = (p) => (p.estado === 'aceito' ? 'aceito' : 'novo');
const resumido = async (loja, { p, c }) => ({ pedido: curto(p.id), nome: c.nome, servico: p.servico.nome, situacao: situacao(p), pedido_em: quando(p.criado), prazo: quando(p.prazo), com_rascunho: !!(await loja.st.get('mr:' + p.id)) });
export async function listarPedidos(loja) {
  const l = await visiveis(loja), abertos = (await loja.lista('p:')).filter((p) => loja.aberta(p, 'p')).length;
  return { area: 'pedidos', gerado_em: quando(loja.agora()), pedidos: await Promise.all(l.slice(0, MAX_PEDIDOS).map((x) => resumido(loja, x))), so_no_anima: abertos - Math.min(l.length, MAX_PEDIDOS) };
}
const verTiragem = (t) => ({ id: t.id, titulo: t.titulo, baralho: t.nome_baralho, cartas: t.cartas.map((c, i) => ({ posicao: i + 1, papel: c.papel || undefined, nome: c.nome, invertida: !!c.invertida })) });
export async function lerPedido(loja, ctx) {
  const x = await umPedido(loja, ctx, ctx.codigo);
  return Object.assign({ area: 'pedidos' }, await resumido(loja, x), { pergunta: tapar(x.q.pergunta, '', LJ_MAX.pergunta), veio_por_audio: !!x.q.voz, so_no_anima: x.q.so || [], jogo: x.jogo.map(verTiragem), sorteios: x.sorteios.map(verTiragem) });
}

// ---------------------------------------------------------------- sortear e guardar rascunho
export async function verBaralhos() {
  return { area: 'rascunhos', baralhos: EMBUTIDOS.map((b) => ({ id: b.id, nome: b.nome, cartas: b.cartas().length })), tiragens: TIRAGENS.filter((t) => t.pos || t.europeu).map((t) => ({ id: t.id, nome: t.nome, cartas: t.europeu ? 3 : t.pos.length })) };
}
export async function sortearCartas(loja, ctx) {
  const a = certo(ctx.corpo, ['pedido', 'baralho', 'tiragem', 'quantidade', 'invertidas', 'titulo', 'apoio']);
  if (['baralho', 'tiragem', 'titulo'].some((k) => a[k] !== undefined && !eTexto(a[k])) || ['invertidas', 'apoio'].some((k) => a[k] !== undefined && typeof a[k] !== 'boolean') || (a.quantidade !== undefined && !Number.isInteger(a.quantidade))) throw new Problema('Valor de tipo errado. Veja o exemplo em PONTE.md.');
  const x = await umPedido(loja, ctx, a.pedido), b = SORTEIO.embutidoDe(a.baralho || 'rws');
  if (x.jogo.length) throw new Problema('As cartas deste pedido já saíram no Ânima. Use as que vêm em jogo, sem sortear outras.', 409);
  if (x.sorteios.length >= MAX_SORTEIOS) throw new Problema('Este pedido já tem ' + MAX_SORTEIOS + ' sorteios. Use os que estão em sorteios.', 409);
  if (!b) throw new Problema('Baralho desconhecido. Veja os que há em /api/ponte/rascunhos/baralhos.');
  if (a.tiragem && !TIRAGENS.some((t) => t.id === a.tiragem && (t.pos || t.europeu))) throw new Problema('Tiragem desconhecida. Veja as que há em /api/ponte/rascunhos/baralhos.');
  let s; try { s = SORTEIO.sortear(b, { tiragem: a.tiragem, quantidade: a.quantidade, invertidas: a.invertidas }); } catch (e) { throw new Problema(e.message); }
  const n = s.cartas.length, t = { id: 'tm' + seloSorte(6), baralho: b.id, nome_baralho: b.nome, titulo: SORTEIO.tituloDeApoio(R.texto(a.titulo, 100) || s.nome_tiragem || (n === 1 ? 'Uma carta' : n + ' cartas'), a.apoio), tiragem: s.tiragem || '', cartas: s.cartas.map((c) => ({ id: c.id, nome: c.nome, invertida: c.invertida, papel: c.papel || '' })) };
  await loja.st.put('ms:' + x.p.id, ((await loja.st.get('ms:' + x.p.id)) || []).concat(await seloFechar(ctx.p.pub, t)));
  return { area: 'rascunhos', pedido: curto(x.p.id), sorteio: verTiragem(t), como_ler: s.como_ler, restam: MAX_SORTEIOS - x.sorteios.length - 1 };
}
/** O áudio de uma resposta, pela ponte: só em pedido que ela já pode ver. */
export async function mandarAudio(loja, ctx) {
  if (!ctx.corpo) throw new Problema('Mande um corpo em JSON, com o áudio de até ' + LJ_MAX.audio / 1048576 + ' megabytes.');
  const a = certo(ctx.corpo, ['pedido', 'audio']), x = await umPedido(loja, ctx, a.pedido); return receberAudio(loja, a, x.p, x.c);
}
/** O mesmo pela caixa. Quem confere se o pedido está lá é o conector; aqui, se espera resposta e se a pessoa aceitou o texto que fala de quem manda. */
export async function audioDaCaixa(loja, ctx) {
  if (!ctx.corpo) throw new Problema('O áudio passou de ' + LJ_MAX.audio / 1048576 + ' megabytes, ou o corpo não é JSON.', 413);
  const a = certo(ctx.corpo, ['pedido', 'audio']), ids = /^[a-f0-9]{6}$/.test(a.pedido || '') ? [...(await loja.st.list({ prefix: 'i:' + a.pedido }))].filter(([, t]) => t === 'p').map(([k]) => k.slice(2)) : [];
  if (ids.length !== 1) throw new Problema('Este pedido não está mais sem resposta.', 404);
  const p = await loja.achar('p', ids[0]), c = await loja.cliente(p.cid); const claude = ctx.p.de === 'claude'; if (claude ? !(c && c.aceite && c.aceite.versao >= LJ_PRIVACIDADE_CLAUDE) : !aceitou(c)) throw new Problema('Esta pessoa ainda não aceitou o texto que fala ' + (claude ? 'do Claude' : 'da Muse') + '. Responda pelo Ânima.', 403);
  return receberAudio(loja, a, p, c, claude ? 'claude' : 'muse');
}
/** A resposta que veio, conferida: as cartas saem do sorteio guardado, nunca do que foi escrito aqui. */
async function respostaCerta(loja, ctx) {
  const a = certo(ctx.corpo, ['pedido', 'texto', 'tiragens', 'audio', 'confirmar']), escrito = (v, oque) => { if (!eTexto(v)) throw new Problema(oque + ' precisa ser texto.'); const t = R.texto(v, 1e7); if (t.length > MAX_TEXTO) throw new Problema(oque + ' passou de ' + MAX_TEXTO + ' letras.'); return t; };
  const x = await umPedido(loja, ctx, a.pedido), texto = escrito(a.texto, 'O texto'), l = a.tiragens === undefined ? [] : a.tiragens, tem = x.jogo.concat(x.sorteios);
  if (!texto) throw new Problema('Escreva a resposta em texto.');
  if (!Array.isArray(l) || l.length > 8 || l.some((t) => !t || typeof t !== 'object')) throw new Problema('Em tiragens, mande uma lista de até 8, cada uma com id e leitura.');
  const tiragens = l.map((t) => {
    if (Object.keys(t).some((k) => !['id', 'leitura'].includes(k))) throw new Problema('Cada tiragem leva só id e leitura. As cartas saem do sorteio, e não se escrevem aqui.');
    const s = tem.find((y) => y.id === t.id); if (!s) throw new Problema('Não achei uma das tiragens neste pedido. Use o id que vem em jogo ou em sorteios.');
    return Object.assign({}, s, { leitura: escrito(t.leitura === undefined ? '' : t.leitura, 'A leitura') });
  });
  if (new Set(tiragens.map((t) => t.id)).size !== tiragens.length) throw new Problema('Há tiragem repetida.');
  if (tiragens.reduce((n, t) => n + t.leitura.length, texto.length) > MAX_LETRAS) throw new Problema('A resposta inteira passou de ' + MAX_LETRAS + ' letras.');
  const audio = await audioCerto(loja, x.p, a.audio, 'muse');
  const atencao = [audio && 'Há um áudio com voz gerada, e a página diz isso a quem ouve. A pessoa pode ouvir antes no Ânima, dentro do pedido.', !tiragens.length && tem.length && 'Há cartas neste pedido, e nenhuma vai com a resposta.', tiragens.some((t) => !t.leitura) && 'Há tiragem sem a leitura carta por carta.', (x.q.so || []).length && 'Só no Ânima dá para ver: ' + x.q.so.join(', ') + '.'].filter(Boolean).join(' ');
  return Object.assign(x, { texto, tiragens, audio, previa: { pedido: curto(x.p.id), para: x.c.nome, servico: x.p.servico.nome, pergunta: tapar(x.q.pergunta, '', LJ_MAX.pergunta), tiragens: tiragens.map((t) => Object.assign(verTiragem(t), { leitura: t.leitura })), texto_do_final: texto, audio: audio ? verAudio(audio) : undefined, atencao: atencao || undefined } });
}
const conteudo = (x) => [x.p.id, x.p.servico.preco, x.texto, x.tiragens].concat(x.audio ? x.audio.id : []); // áudio trocado tem outro id, e o código da prévia deixa de valer
export async function guardarRascunho(loja, ctx) {
  const x = await respostaCerta(loja, ctx), d = await loja.dono();
  const falta = await duasEtapas(loja, ctx.p, ctx.corpo, 'rascunho', conteudo(x), x.previa, 'Mostre à pessoa o rascunho inteiro.'); if (falta) return falta;
  await loja.st.put('mr:' + x.p.id, { id: x.p.id, quando: loja.agora(), cif: await seloFechar(d.pub, Object.assign({ texto: x.texto, tiragens: x.tiragens }, x.audio ? { audio: x.audio.id } : {})) });
  return { area: 'rascunhos', pedido: curto(x.p.id), guardado: true, no_app: 'Nada foi publicado. No Ânima, a pessoa abre o pedido, em Loja, toca em Revisar o rascunho da Muse, muda o que quiser e publica.' };
}

// ---------------------------------------------------------------- publicar
async function fotoDaCarta(loja, baralho, id) {
  const b = SORTEIO.embutidoDe(baralho); if (!b || !b.cartas().some((c) => c.id === id)) return null; // baralho próprio: a foto só existe no aparelho
  try {
    const r = await fetch((loja.env.CARTAS_URL || CARTAS) + b.pasta + '/' + id + '.jpg', { signal: AbortSignal.timeout(8000) }), u = r.ok ? new Uint8Array(await r.arrayBuffer()) : null;
    return u && u[0] === 0xff && u[1] === 0xd8 && u.length <= 1000000 ? u : null;
  } catch (e) { return null; }
}
/** O corpo de publicarDoClaude (loja.js), o mesmo que o conector monta: as cartas de uma tiragem vão soltas numa foto só, e a página as junta. */
async function montarResposta(loja, x) {
  const itens = [], fotos = [], pub = x.c.pub, codigo = async (t) => (await resumo(t)).slice(0, 12), escrever = async (id, t, de) => itens.push({ id, tipo: 'texto', selo: await seloFechar(pub, { texto: t }), de });
  let livre = LJ_MAX.publicar - 1100000, vagas = MAX_FOTOS, faltaram = 0;
  for (const t of x.tiragens) {
    const vao = t.cartas.slice(0, vagas); vagas -= vao.length; const dados = []; for (let i = 0; i < vao.length; i += 6) dados.push(...await Promise.all(vao.slice(i, i + 6).map((c) => fotoDaCarta(loja, t.baralho, c.id))));
    const boas = t.cartas.map((c, i) => { const d = dados[i]; if (d && d.length <= livre) { livre -= d.length; return d; } faltaram++; return null; });
    const todos = new Uint8Array(boas.reduce((n, d) => n + (d ? d.length : 0), 0) || 1); let o = 0; boas.forEach((d) => { if (d) { todos.set(d, o); o += d.length; } });
    const id = await codigo('foto:' + x.p.id + ':' + t.id), cif = await seloFecharBytes(pub, todos); // o mesmo código que o app daria: ele não manda de novo
    itens.push({ id, tipo: 'foto', selo: await seloFechar(pub, { nome: t.titulo + (t.nome_baralho ? ' (' + t.nome_baralho + ')' : ''), mime: 'image/jpeg', cartas: t.cartas.map((c, i) => (i + 1) + '. ' + (c.papel ? c.papel + ': ' : '') + c.nome + (c.invertida ? ', invertida' : '')), partes: boas.map((d, i) => [d ? d.length : 0, t.cartas[i].invertida ? 1 : 0, t.cartas[i].nome]) }), tam: cif.length }); fotos.push(cif);
    if (t.leitura) await escrever(await codigo(id + t.leitura), t.leitura, id);
  }
  await escrever(await codigo('texto:' + x.p.id + x.texto), x.texto); if (x.audio) itens.push({ id: x.audio.id, tipo: 'audio' });
  const cab = new TextEncoder().encode(JSON.stringify({ preco: x.p.servico.preco, itens })), bytes = new Uint8Array(4 + cab.length + fotos.reduce((n, f) => n + f.length, 0));
  new DataView(bytes.buffer).setUint32(0, cab.length); bytes.set(cab, 4); let onde = 4 + cab.length; fotos.forEach((f) => { bytes.set(f, onde); onde += f.length; });
  return { bytes, faltaram };
}
export async function publicarResposta(loja, ctx) {
  const x = await respostaCerta(loja, ctx), d = await loja.dono(), preco = x.p.servico.preco;
  if (!d.tg) throw new Problema('Publicar por aqui exige o bot do Telegram ligado, para avisar a pessoa a cada publicação. Peça para ligar em Loja, Ajustes da loja.', 409);
  if (x.p.itens.length) throw new Problema('Há um rascunho começado neste pedido, no Ânima. Peça à pessoa para terminar por lá, para nada sair sem querer.', 409);
  const sera_gasto = preco ? creditos(preco) : 'nada, o pedido é sem custo';
  ctx.nota('mostrar a resposta do pedido ' + curto(x.p.id) + ', antes de publicar');
  const falta = await duasEtapas(loja, ctx.p, ctx.corpo, 'publicar', conteudo(x), Object.assign({}, x.previa, { sera_gasto }), 'Mostre à pessoa o pedido, o que será gasto e a resposta inteira, sem resumir. Diga que vai para a página de consulente na hora e que não tem volta.'); if (falta) return falta;
  ctx.nota('publicar a resposta do pedido ' + curto(x.p.id));
  await contarPublicacao(loja);
  const { bytes, faltaram } = await montarResposta(loja, x); await loja.publicarDoClaude(x.p, bytes, { via: 'muse', quem: 'A Muse' });
  return { area: 'publicar', publicado: true, pedido: curto(x.p.id), para: x.c.nome, gasto: sera_gasto, cartas_sem_foto: faltaram, aviso: 'Já está na página de consulente. O bot avisou quem atende.' };
}

// ---------------------------------------------------------------- quem atende, pelo app
/** O app manda as cópias dos pedidos. ficam: todos os que podem ir; o que não está na lista sai daqui na hora. */
export async function guardarPedidos(loja, { pub, ficam, novos }) {
  const p = (await loja.st.get('ponte')) || {}, tem = [...(await loja.st.list({ prefix: 'mp:' })).keys()].map((k) => k.slice(3)), foram = {};
  if (!p.h || !p.ligada || !p.pub || !p.areas.includes('pedidos')) throw new Problema('A permissão Pedidos não está ligada.', 409);
  if (pub !== p.pub) throw new Problema('A chave da ponte mudou. Atualize e tente de novo.', 409);
  if (!Array.isArray(ficam) || ficam.length > MAX_PEDIDOS) throw new Problema('Lista de pedidos mal formada.');
  await loja.apagar(tem.filter((id) => !ficam.includes(id)).flatMap((id) => ['mp:' + id, 'ms:' + id]));
  for (const [id, v] of Object.entries(novos || {})) {
    const x = ficam.includes(id) && await loja.achar('p', id).catch(() => null), c = x && await loja.st.get('c:' + x.cid);
    if (x && loja.aberta(x, 'p') && aceitou(c) && v && /^[a-f0-9]{32}$/.test(v.h || '')) await loja.st.put('mp:' + id, { h: v.h, quando: loja.agora(), cif: selo(v.cif, MAX_SELO, 'O pedido') });
  }
  (await loja.st.list({ prefix: 'mp:' })).forEach((v, k) => { foram[k.slice(3)] = v.h; });
  return { foram };
}
/** O que o painel da loja diz da ponte ao app. */
export async function pontePainel(loja) {
  const p = (await loja.st.get('ponte')) || {}, foram = {}; (await loja.st.list({ prefix: 'mp:' })).forEach((v, k) => { foram[k.slice(3)] = v.h; });
  return { ligada: !!(p.h && p.ligada), areas: p.areas || [], pub: p.pub || '', foram, rascunhos: await loja.lista('mr:'), audios: await audiosPainel(loja), mudancas: await mudancas(loja) };
}
/** Uma permissão caiu: o que só existia por causa dela sai daqui. */
export async function largarAreas(loja, areas) {
  const pre = [!areas.includes('pedidos') && ['mp:', 'ms:'], !areas.includes('rascunhos') && ['mr:'], !areas.includes('apresentacao') && ['mm:']].filter(Boolean).flat();
  for (const x of pre) await loja.apagar([...(await loja.st.list({ prefix: x })).keys()]);
  await loja.st.delete('ponteConf');
}
