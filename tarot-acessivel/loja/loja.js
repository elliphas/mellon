// Ânima: a loja. Página para consulentes, créditos, pedidos e o bot do Telegram de quem atende. Separada do conector e da mesa.
//
// Rotas de fora (qualquer pessoa):
//   GET  /  /c  /loja.js  /cliente.js  /estilo.css    as páginas (paginas/)
//   GET  /api/loja                    pacotes, serviços e textos. Nunca a chave Pix nem nada de consulente
//   POST /api/dados                   o cadastro corrigido por quem é consulente: nome, contato e nascimento (os dois últimos, fechados)
//   GET  /api/imagem/<código>         a foto e a capa da loja e os flyers dos serviços, que quem atende mandou
//   GET  /previa  /previa-loja  /api/previa    a prévia da aparência, só com o código que o app pede (1 hora)
//   POST /api/cadastro                cria a página de consulente
//   POST /telegram                    o Telegram avisa aqui; só entra com o segredo combinado
// Rotas de consulente (Authorization: Bearer <prova que sai do segredo do link>): /api/eu, /api/compra/<id>, /api/pedido/<id>, /api/arquivo/<pedido>/<item>, /api/relato/<id> (relatos.mjs), /api/telegram
// Rotas de quem atende (Authorization: Bearer <chave do app>): /api/dono/...
// Rotas da ponte com a Muse (Bearer <chave da ponte>): /api/ponte e as rotas de cada permissão: gestao (números somados), relatos (problemas relatados), apresentacao, pedidos, rascunhos e publicar. ponte.mjs, relatos.mjs, ponte-loja.mjs, PONTE.md.
// A caixa do Claude usa as mesmas rotas /api/caixa, com permissão própria, só para gestao/resumo e rascunhos/audio.
// Rotas da caixa da Muse, chamadas pelo conector (Bearer <permissão que o app cria>): /api/caixa/gestao/resumo, /api/caixa/relatos/novos e /api/caixa/relatos/triar, o áudio de uma resposta e o flyer de um serviço, sugerido ou publicado em duas etapas (flyer.mjs). ponte.mjs.
// Rota do conector (Bearer <credencial do Claude ou da Muse>): GET e POST /api/claude/pedido/<6 primeiros do código>. Só publica resposta em pedido sem resposta (doClaude).
//
// Regras:
//   Só uma loja por servidor. Para abrir, o app prova que conhece o token do bot, mandando só o resumo dele.
//   Pergunta e dados de nascimento chegam fechados com a chave pública do app (web/selo.js): o servidor não lê.
//   Resposta fica fechada para consulente. Pelo app já chega fechada; pelo bot, o servidor fecha na hora.
//   No Telegram só aparecem nome, valor, tipo e código do pedido.
//   Tudo o que muda passa por uma fila (so), um de cada vez, e pode ser repetido sem creditar nem cobrar de novo.
import { PAGINAS, pixMontar, seloFechar, seloFecharBytes, seloPubServe, seloResumo, seloHex, seloSorte, LJ_TIPOS, LJ_PADRAO, LJ_MAX, LJ_PRIVACIDADE, ljAvulso } from './dados-gerados.mjs';
import { DIA, HORA, Problema, ordenar, saldoDe, lotes, texto, nomePessoa, selo, inteiro, ajustesCertos, reais, creditos, hoje, diaHora, catalogoEmDia } from './contas.mjs';
import { tratarTelegram, avisoCompra, avisoPedido } from './bot.mjs';
import { ligarComandos } from './bot-comandos.mjs';
import { emPausa, avisoDaPausa, cheia, contarPedido, devolverVaga, fecho, falarFecho, boasVindas, precoPara, cupomPara, comCupom, devolverCupom, falarCupom, premiar, escreverDepoimento, decidirDepoimento, depoimentosPublicos } from './mais.mjs';
import { pedirDuas, decidirDuas, anotar } from './voz.mjs';
import { triagem, mandarRelato, relatosDoCliente, relatosNaPagina, relatosDoDono, mudarRelato, apagarRelato } from './relatos.mjs';
import { aceitou, contarPublicacao, guardarPedidos, pontePainel, PRE_PEDIDO } from './ponte-loja.mjs';
import { atenderPonte, verPonte, mudarPonte, largarPonte, atenderCaixa, mudarCaixa, mudarCaixaClaude, limiteDoCorpo } from './ponte.mjs';
import { atenderCopia, vigiar, EM_RESTAURO, LIMITE_ITENS, LIMITE_PARTE } from './copia.mjs';
import { contarUso, guardarUso, verUso, porToken, falaDoUso, avisarUso, proximaConferida } from './uso.mjs';
import { naHoraPainel, conferirVelha } from './nahora.mjs';
import { audioCerto, itemDoAudio, largarAudio, esperaAudio } from './audio.mjs';
import { PEDACO, tipoDaImagem, flyersPainel, flyerBytes, tirarFlyer, largarFlyers } from './flyer.mjs';

const MAX_CLIENTES = 2000, MAX_COMPRAS = 3, MAX_PEDIDOS = 10, MAX_ITENS = 30, MAX_AVISOS = 3, COTA = 800 * 1048576, PARTE = 1000000;
const TIPOS_ARQUIVO = { html: 'text/html; charset=utf-8', js: 'text/javascript; charset=utf-8', css: 'text/css; charset=utf-8' };
const SEGURO = {
  'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'no-referrer', 'X-Frame-Options': 'DENY', 'Permissions-Policy': 'camera=(), microphone=(), geolocation=()',
  'Content-Security-Policy': "default-src 'none'; script-src 'self'; style-src 'self'; connect-src 'self'; img-src 'self' data: blob:; media-src blob:; base-uri 'none'; form-action 'none'; frame-ancestors 'none'"
};
const CORS = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS', 'Access-Control-Allow-Headers': 'Authorization, Content-Type', 'Access-Control-Max-Age': '86400' };
const json = (o, status) => new Response(JSON.stringify(o), { status: status || 200, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' } });
const resumo = async (t) => seloHex(await seloResumo(t));
const idServe = (i) => /^[a-f0-9]{12}$/.test(i || '');
const provaServe = (a) => /^[a-f0-9]{64}$/.test(a || '');
/** Pelo começo do arquivo, não pelo que dizem dele. */
/** Compara sem revelar, pelo tempo, onde parou de bater. */
function igual(a, b) { if (typeof a !== 'string' || typeof b !== 'string' || a.length !== b.length) return false; let d = 0; for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i); return d === 0; }

/** Lê o corpo sem passar do limite, mesmo que o tamanho anunciado seja falso. */
async function ler(req, max) {
  if (Number(req.headers.get('Content-Length')) > max) throw new Problema('Grande demais.', 413);
  if (!req.body) return new Uint8Array();
  const l = req.body.getReader(), p = []; let n = 0;
  for (;;) { const { done, value } = await l.read(); if (done) break; n += value.length; if (n > max) { l.cancel().catch(() => {}); throw new Problema('Grande demais.', 413); } p.push(value); }
  const t = new Uint8Array(n); let i = 0; p.forEach((x) => { t.set(x, i); i += x.length; });
  return t;
}
async function lerJson(req, max) {
  let o; try { o = JSON.parse(new TextDecoder().decode(await ler(req, max || 65536)) || '{}'); } catch (e) { if (e instanceof Problema) throw e; throw new Problema('Pedido mal escrito.'); }
  if (!o || typeof o !== 'object' || Array.isArray(o)) throw new Problema('Pedido mal escrito.');
  return o;
}

export default {
  async fetch(req, env) {
    const u = new URL(req.url), p = u.pathname;
    // um endereço só: www e http vão para o https sem www (o 308 mantém o método, e o navegador mantém o que vem depois do #)
    if (u.hostname.startsWith('www.') || (u.protocol === 'http:' && /\.(br|dev)$/.test(u.hostname))) return Response.redirect('https://' + u.hostname.replace(/^www\./, '') + p + u.search, 308);
    if (Object.prototype.hasOwnProperty.call(PAGINAS, p) && (req.method === 'GET' || req.method === 'HEAD')) {
      const ext = p.includes('.') ? p.split('.').pop() : 'html';
      return new Response(req.method === 'HEAD' ? null : PAGINAS[p], { headers: Object.assign({ 'Content-Type': TIPOS_ARQUIVO[ext], 'Cache-Control': 'no-cache' }, SEGURO, /^\/(c$|previa)/.test(p) ? { 'X-Robots-Tag': 'noindex' } : {}) });
    }
    if (p === '/no-ar') { let v = false; try { v = (await (await env.LOJA.get(env.LOJA.idFromName('loja')).fetch(new Request('https://loja/no-ar'))).json()).restaurando; } catch (e) { return new Response('não responde', { status: 503, headers: CORS }); } return new Response(JSON.stringify({ servidor: 'anima-loja', restaurando: v }), { headers: Object.assign({ 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' }, CORS) }); } // o app confere se está no ar
    const doDono = p.startsWith('/api/dono');
    if (!p.startsWith('/api/') && p !== '/telegram') return new Response('Não há nada aqui.', { status: 404, headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
    if (req.method === 'OPTIONS') return new Response(null, { status: doDono ? 204 : 405, headers: doDono ? CORS : {} });
    // site de fora não usa a loja pelo navegador de ninguém; o app é o único que chama de outro endereço
    if (!doDono && req.headers.get('Origin') && req.headers.get('Origin') !== u.origin) return json({ erro: 'Endereço de fora.' }, 403);
    let r;
    try { r = await env.LOJA.get(env.LOJA.idFromName('loja')).fetch(req); } catch (e) { r = json({ erro: 'A loja não respondeu. Tente de novo.' }, 503); }
    if (!doDono) return r;
    const h = new Headers(r.headers); Object.entries(CORS).forEach(([k, v]) => h.set(k, v));
    return new Response(r.body, { status: r.status, headers: h });
  }
};

export class Loja {
  constructor(ctx, env) { this.ctx = ctx; this.st = vigiar(ctx.storage, this); this.env = env; this.fila = Promise.resolve(); this.conta = new Map(); ligarComandos(this); }
  get token() { return this.env.TELEGRAM_BOT_TOKEN || ''; }
  agora() { return Date.now(); }
  /** Um de cada vez: duas chamadas juntas nunca leem o mesmo saldo antes de uma delas gravar. */
  so(f) { const r = this.fila.then(f); this.fila = r.then(() => {}, () => {}); return r; }
  depois(p) { const q = p.catch(() => {}); if (this.ctx.waitUntil) this.ctx.waitUntil(q); return q; }

  async fetch(req) {
    const u = new URL(req.url), p = u.pathname, m = req.method;
    if (contarUso(this)) this.depois(this.so(async () => { if (await guardarUso(this) >= 75000) await avisarUso(this); }));
    try {
      if (p === '/no-ar') return json({ restaurando: !!(await this.st.get('restauro')) });
      if (!p.startsWith('/api/dono') && await this.st.get('restauro')) return json({ erro: 'A loja está voltando de uma cópia. Tente daqui a pouco.' }, 503); // o Telegram repete depois
      if (p === '/telegram') return await this.doTelegram(req);
      const chave = (req.headers.get('Authorization') || '').replace(/^Bearer /, '');
      let r;
      if (p.startsWith('/api/dono')) r = await this.doDono(req, u, chave);
      else if (p === '/api/ponte' || p.startsWith('/api/ponte/')) {
        const corpo = m === 'POST' ? await lerJson(req, await limiteDoCorpo(this, p, chave, resumo, igual)).catch(() => null) : null; // lido fora da fila: corpo lento não para a loja
        r = await this.so(async () => json(await atenderPonte(this, { caminho: p, metodo: m, chave, corpo, busca: !!u.search, ip: this.ip(req) }, { resumoDe: resumo, igual })));
      } else if (p.startsWith('/api/caixa/')) {
        const corpo = m === 'POST' ? await lerJson(req, await limiteDoCorpo(this, p, chave, resumo, igual)).catch(() => null) : null;
        r = await this.so(async () => json(await atenderCaixa(this, { caminho: p, metodo: m, chave, corpo, ip: this.ip(req) }, { resumoDe: resumo, igual })));
      } else if (p.startsWith('/api/claude/')) r = await this.doClaude(req, p, chave);
      else if (p === '/api/loja' && m === 'GET') { this.frear('ip:' + this.ip(req), 120, 60000); r = json(await this.publico()); } else if (p.startsWith('/api/imagem/') && m === 'GET') r = await this.imagem(req, p.slice(12)); else if (p === '/api/previa' && m === 'GET') {
        this.frear('pv:' + this.ip(req), 60, 60000);
        const v = await this.st.get('previa'); if (!v || v.ate < this.agora() || !igual(v.h, await resumo(chave))) throw new Problema('Esta prévia venceu. No Ânima, toque de novo em Ver a prévia.', 404);
        r = json({ loja: Object.assign(await this.publico(v.cfg), { aberta: true, pronta: true, pausada: false, cheia: false }) });
      } else if (p === '/api/cadastro' && m === 'POST') {
        const ip = this.ip(req); this.frear('ip:' + ip, 120, 60000);
        const corpo = await lerJson(req);
        r = await this.so(() => this.cadastro(corpo, ip));
      } else r = await this.doCliente(req, p, m, chave);
      return r;
    } catch (e) {
      if (e instanceof Problema) return json({ erro: e.message }, e.status);
      return json({ erro: 'Algo falhou aqui. Tente de novo.' }, 500);
    } finally { this.depois(this.soltar()); }
  }

  // ---------------------------------------------------------------- limites
  ip(req) { return req.headers.get('CF-Connecting-IP') || 'local'; }
  /** Freio na memória: segura rajada. */
  frear(k, max, janela) {
    const t = this.agora(), c = this.conta.get(k);
    if (this.conta.size > 5000) this.conta.clear();
    if (!c || c.ate < t) { this.conta.set(k, { n: 1, ate: t + janela }); return; }
    if (++c.n > max) throw new Problema('Muitos pedidos seguidos. Espere um minuto e tente de novo.', 429);
  }
  /** Freio guardado: vale mesmo que o servidor adormeça. O endereço de internet nunca é guardado, só um resumo com sal. */
  async frearGuardado(quem, max, janela, msg) {
    let sal = await this.st.get('sal'); if (!sal) { sal = seloSorte(16); await this.st.put('sal', sal); }
    const k = 'lim:' + (await resumo(sal + quem)).slice(0, 32), t = this.agora(), c = await this.st.get(k), v = c && c.ate > t ? c : { n: 0, ate: t + janela };
    if (v.n >= max) throw new Problema(msg, 429);
    v.n++; await this.st.put(k, v);
  }

  // ---------------------------------------------------------------- guardados
  async cfg() { const c = Object.assign({}, LJ_PADRAO, catalogoEmDia(await this.st.get('cfg'))); c.pausada = emPausa(c, this.agora()); return c; }
  dono() { return this.st.get('dono'); }
  async lista(prefixo) { return [...(await this.st.list({ prefix: prefixo })).values()]; }
  async apagar(chaves) { for (let i = 0; i < chaves.length; i += 100) await this.st.delete(chaves.slice(i, i + 100)); }
  async por(mudancas) { const e = Object.entries(mudancas); for (let i = 0; i < e.length; i += 100) await this.st.put(Object.fromEntries(e.slice(i, i + 100))); }
  async cliente(id) { const c = /^[a-f0-9]{12}$/.test(id || '') && await this.st.get('c:' + id); if (!c) throw new Problema('Não achei essa pessoa.', 404); return c; }
  /** Compra (o) ou pedido (p) pelo código. */
  async achar(t, id) {
    const x = idServe(id) && await this.st.get('x:' + id);
    const v = x && x.t === t && await this.st.get(t + ':' + x.cid + ':' + id);
    if (!v) throw new Problema(t === 'o' ? 'Não achei essa compra.' : 'Não achei esse pedido.', 404);
    return v;
  }
  aberta(v, t) { return t === 'o' ? ['aguardando', 'avisou'].includes(v.estado) : ['novo', 'aceito'].includes(v.estado); }
  /** Grava a compra ou o pedido, com o índice do que está aberto, junto com o que mais mudar (lançamentos). */
  async gravar(t, v, mais) {
    const m = Object.assign({ [t + ':' + v.cid + ':' + v.id]: v, ['x:' + v.id]: { cid: v.cid, t } }, mais);
    const aberta = this.aberta(v, t); if (aberta) m['i:' + v.id] = t;
    await Promise.all([this.por(m), aberta ? null : this.st.delete(['i:', ...PRE_PEDIDO].map((x) => x + v.id))]); // sem espera no meio: grava tudo ou nada
    if (t === 'p' && !aberta) await largarAudio(this, v);
  }

  // ---------------------------------------------------------------- o livro
  async livro(cid) { return ordenar(await this.lista('l:' + cid + ':')); }
  /** O lançamento pronto para gravar, ou nada, se este já existe. */
  lancar(l, cid, id, x) {
    if (l.some((y) => y.id === id)) return {};
    const v = Object.assign({ id, n: l.length ? l[l.length - 1].n + 1 : 1, quando: this.agora(), d: 0, r: 0, texto: '' }, x);
    l.push(v);
    return { ['l:' + cid + ':' + id]: v };
  }
  /** Tira do saldo o que venceu e devolve o livro em dia. */
  async emDia(cid) {
    const l = await this.livro(cid), t = this.agora(); let m = {};
    lotes(l).filter((x) => x.vence && x.vence <= t).forEach((x) => { m = Object.assign(m, this.lancar(l, cid, 'venceu-' + x.id, { tipo: 'venceu', d: -x.resta, lote: x.id, texto: 'Créditos vencidos' })); });
    if (Object.keys(m).length) await this.por(m);
    return l;
  }
  vencimento(cfg) { return cfg.validade ? this.agora() + cfg.validade * DIA : 0; }

  // ---------------------------------------------------------------- o que qualquer pessoa vê
  async publico(rascunho) {
    const c = rascunho || await this.cfg(), d = await this.dono(), pronta = !!(d && c.pix);
    const o = { nome: c.nome, tema: c.tema, cores: c.cores, imagens: c.imagens, saudacao: c.saudacao, aberta: pronta && !c.pausada, pronta, pausada: c.pausada, avisoPausa: avisoDaPausa(c), privacidade: LJ_PRIVACIDADE };
    if (!d) return o;
    return Object.assign(o, { apresentacao: c.apresentacao, regras: c.regras, reembolso: c.reembolso, prazo: c.prazo, validade: c.validade, guardar: c.guardar, dono: d.pub, bot: d.bot || '', cheia: await cheia(this, c), depoimentos: await depoimentosPublicos(this, c), depoe: c.depoimentos,
      brinde: c.boasVindas.tipo === 'nada' ? undefined : c.boasVindas, indicacao: c.indicacao.ativa ? c.indicacao : undefined, temCupom: c.cupons.some((x) => x.ativo),
      faq: c.faq.filter((x) => x.ativo).map(({ id, p, r }) => ({ id, p, r })), avulso: c.avulso.ativo ? c.avulso : undefined,
      pacotes: c.pacotes.filter((x) => x.ativo).map(({ id, nome, creditos: n, valor }) => ({ id, nome, creditos: n, valor })),
      servicos: c.servicos.filter((x) => x.ativo).map(({ id, nome, desc, tipo, preco, volta, icone, oraculo, img }) => ({ id, nome, desc, tipo, preco, volta, icone, oraculo, img })) });
  }
  // ---------------------------------------------------------------- foto, capa e flyers dos serviços
  /** O app já manda reduzida e sem os dados da câmera. Aqui se confere se é mesmo imagem.
   *  O flyer que a Muse publica vem como ela mandou, até LJ_MAX.flyer: o que passa de um pedaço continua em imp:<código>:<n>, porque um valor só vai até 2 MB. */
  async guardarImagem(bytes) {
    if (!tipoDaImagem(bytes)) throw new Problema('A imagem precisa ser JPEG, PNG ou WebP.', 415);
    const usa = await this.imagensEmUso(); // o limite é das que ninguém usa: as da loja e os flyers em uso não contam
    if ([...(await this.st.list({ prefix: 'imq:' })).keys()].filter((k) => !usa.has(k.slice(4))).length >= 30) await this.limparImagens(0);
    const v = seloSorte(6); const partes = pedacosDe(v); await this.st.put(Object.fromEntries([['img:' + v, bytes.slice(0, PEDACO)], ['imq:' + v, this.agora()], ...partes.map((k, i) => [k, bytes.slice((i + 1) * PEDACO, (i + 2) * PEDACO)]).filter((x) => x[1].length)]));
    return { v };
  }
  async imagem(req, v) {
    this.frear('im:' + this.ip(req), 300, 60000);
    const b = idServe(v) && await this.st.get('img:' + v); if (!b) throw new Problema('Não há nada aqui.', 404);
    let u = new Uint8Array(b); if (u.length === PEDACO) { const l = [u, ...[...(await this.st.list({ prefix: 'imp:' + v + ':' })).values()].map((x) => new Uint8Array(x))]; u = new Uint8Array(l.reduce((n, x) => n + x.length, 0)); let n = 0; for (const x of l) { u.set(x, n); n += x.length; } }
    return new Response(u, { headers: { 'Content-Type': tipoDaImagem(u), 'Cache-Control': 'public, max-age=86400', 'X-Content-Type-Options': 'nosniff', 'Content-Security-Policy': "default-src 'none'" } });
  }
  async imagensEmUso() { const c = await this.cfg(); return new Set([c.imagens.logo, c.imagens.capa, ...c.servicos.map((s) => s.img)].filter(Boolean).map((x) => x.v)); }
  /** Tira a imagem que nenhum ajuste usa. A recém-mandada espera um dia, porque a pessoa pode estar na prévia. */
  async limparImagens(espera) {
    const usa = await this.imagensEmUso(), fora = [];
    (await this.st.list({ prefix: 'imq:' })).forEach((q, k) => { const v = k.slice(4); if (!usa.has(v) && q + espera <= this.agora()) fora.push('imq:' + v, 'img:' + v, ...pedacosDe(v)); });
    await this.apagar(fora);
  }
  async exigirAberta() {
    const c = await this.cfg();
    if (!(await this.dono()) || !c.pix) throw new Problema('A loja ainda não está aberta.', 409);
    if (c.pausada) throw new Problema('A loja está em pausa. ' + (avisoDaPausa(c) || 'Volte mais tarde.'), 409);
    return c;
  }

  // ---------------------------------------------------------------- cadastro
  async clienteNovo(corpo, aceite) {
    const d = await this.dono();
    if (!d) throw new Problema('A loja ainda não está aberta.', 409);
    const nome = nomePessoa(corpo.nome);
    if (corpo.dono !== d.pub) throw new Problema('A loja mudou enquanto esta página estava aberta. Recarregue e tente de novo.', 409);
    if (!provaServe(corpo.auth) || !(await seloPubServe(corpo.pub))) throw new Problema('Cadastro mal formado.');
    const a = 'a:' + (await resumo(corpo.auth)), ja = await this.st.get(a);
    if (ja) return this.cliente(ja); // o mesmo cadastro mandado de novo
    if ((await this.st.list({ prefix: 'c:' })).size >= MAX_CLIENTES) throw new Problema('A loja não está aceitando cadastros agora.', 503);
    const c = { id: seloSorte(6), nome, criado: this.agora(), pub: corpo.pub, priv: selo(corpo.priv, 2000), paraDono: selo(corpo.paraDono, 6000), meu: selo(corpo.meu, 6000), dono: d.pub, a, aceite, ind: seloSorte(5) };
    if (/^[a-f0-9]{10}$/.test(corpo.indicou || '')) { const q = await this.st.get('n:' + corpo.indicou); if (q && await this.st.get('c:' + q)) c.indicadoPor = q; }
    if (corpo.semBrinde) c.semBrinde = true;
    await this.por(Object.assign({ ['c:' + c.id]: c, [a]: c.id, ['n:' + c.ind]: c.id }, await boasVindas(this, c, await this.cfg())));
    return c;
  }
  async cadastro(corpo, ip) {
    if ((await this.cfg()).pausada) await this.exigirAberta();
    if (corpo.aceite !== LJ_PRIVACIDADE) throw new Problema('Para criar a página, é preciso aceitar o uso dos dados.');
    nomePessoa(corpo.nome);
    if (!(provaServe(corpo.auth) && await this.st.get('a:' + (await resumo(corpo.auth))))) {
      await this.frearGuardado('cad:' + ip, 5, HORA, 'Muitos cadastros daqui. Tente de novo em uma hora.');
      await this.frearGuardado('cad:todos', 100, DIA, 'A loja recebeu cadastros demais hoje. Tente amanhã.');
    }
    // o brinde de boas-vindas é um por lugar a cada 30 dias. Sem ele, o cadastro segue normal
    let semBrinde = false;
    if ((await this.cfg()).boasVindas.tipo !== 'nada') { try { await this.frearGuardado('brinde:' + ip, 1, 30 * DIA, ''); } catch (e) { semBrinde = true; } }
    const antes = (await this.st.list({ prefix: 'c:' })).size, c = await this.clienteNovo(Object.assign({}, corpo, { semBrinde }), { versao: LJ_PRIVACIDADE, quando: this.agora() });
    if ((await this.st.list({ prefix: 'c:' })).size > antes) await this.avisar('dono', 'Cadastro novo: ' + c.nome + '.');
    return json({ ok: true });
  }

  // ---------------------------------------------------------------- o cliente
  async doCliente(req, p, m, chave) {
    this.frear('cl:' + this.ip(req), 240, 60000);
    const cid = provaServe(chave) && await this.st.get('a:' + (await resumo(chave)));
    if (!cid) throw new Problema('Este link não abre mais. Peça um link novo a quem atende.', 401);
    this.frear('c:' + cid, 120, 60000);
    const partes = p.split('/').slice(2); // ['', 'api', ...]
    if (partes[0] === 'arquivo' && m === 'GET') return this.arquivo(cid, partes[1], partes[2]);
    const corpo = m === 'GET' ? {} : await lerJson(req);
    return this.so(async () => {
      const c = await this.cliente(cid), rota = m + ' ' + partes[0] + (partes[2] ? '/' + partes[2] : ''), id = partes[1];
      if (rota === 'GET eu') return json(await this.eu(c));
      if (rota === 'DELETE eu') {
        const nome = c.nome;
        await this.apagarCliente(c);
        await this.avisar('dono', nome + ' apagou os próprios dados da loja. Se houver ficha dessa pessoa no Ânima, ela continua lá até você apagar.');
        return json({ ok: true });
      }
      if (rota === 'POST aceite') { if (corpo.versao !== LJ_PRIVACIDADE) throw new Problema('Recarregue a página.'); const novo = !c.aceite; c.aceite = { versao: LJ_PRIVACIDADE, quando: this.agora() }; await this.por(Object.assign({ ['c:' + c.id]: c }, novo ? await boasVindas(this, c, await this.cfg()) : {})); return json({ ok: true }); }
      if (rota === 'POST selo') return json(await this.resselar(c, corpo));
      if (rota === 'POST link') { await this.trocarLink(c, corpo); return json({ ok: true }); }
      if (rota === 'POST telegram') return json(await this.codigoCliente(c));
      if (rota === 'DELETE telegram') { delete c.tg; await this.st.put('c:' + c.id, c); return json({ ok: true }); }
      if (!c.aceite || c.aceite.versao !== LJ_PRIVACIDADE) throw new Problema('Primeiro, leia e aceite o uso dos dados.', 403);
      if (rota === 'POST dados') return json(await this.mudarDados(c, corpo));
      if (rota === 'POST cupom') { this.frear('cup:' + c.id, 10, 60000); const cfg = await this.cfg(), k = await cupomPara(this, c, corpo.codigo, cfg); return json({ codigo: k.id, tipo: k.tipo, valor: k.valor, texto: falarCupom(k).replace(/, até \d+ usos?/, ''), pacotes: Object.fromEntries(cfg.pacotes.filter((x) => x.ativo).map((x) => [x.id, comCupom(x, k)])) }); }
      if (!idServe(id)) throw new Problema('Não há nada aqui.', 404);
      if (rota === 'PUT depoimento') { await escreverDepoimento(this, c, id, corpo); return json({ ok: true }); }
      if (rota === 'DELETE depoimento') { await this.st.delete('d:' + c.id + ':' + id); return json({ ok: true }); }
      if (rota === 'PUT relato') return json(await mandarRelato(this, c, id, corpo));
      if (rota === 'PUT compra') return json(await this.comprar(c, id, corpo));
      if (rota === 'POST compra/paguei') return json(await this.paguei(c, id));
      if (rota === 'POST compra/cancelar') return json(await this.desistirCompra(c, id));
      if (rota === 'PUT pedido') return json(await this.pedir(c, id, corpo));
      if (rota === 'POST pedido/duas') return json({ texto: await decidirDuas(this, c, id, corpo.sim === true) });
      if (rota === 'POST pedido/cancelar') return json(await this.desistirPedido(c, id));
      throw new Problema('Não há nada aqui.', 404);
    });
  }
  compraVer(o, cfg) {
    const v = { id: o.id, nome: o.pacote.nome, creditos: o.pacote.creditos, valor: o.pacote.valor, estado: o.estado, criado: o.criado };
    if (['aguardando', 'negado'].includes(o.estado) && cfg.pix) v.pix = pixMontar(cfg.pix, o.pacote.valor / 100, 'LOJA' + o.id);
    if (o.avisos) v.avisos = o.avisos;
    return v;
  }
  pedidoVer(p) { return { id: p.id, servico: p.servico, estado: p.estado, criado: p.criado, prazo: p.prazo, publicado: p.publicado, sobre: p.sobre, copia: p.copia, motivo: p.motivo, voz: p.voz, duas: p.duas, precoDuas: p.precoDuas, nota: p.nota && p.nota.cliente, itens: p.itens.filter((i) => i.pub).map(({ id, tipo, selo: s, tam, quando, vence, foi, foto, de, som, ia }) => ({ id, tipo, selo: s, tam, quando, vence, foi, foto, de, som, ia })) }; }
  async eu(c) {
    const cfg = await this.cfg(), d = (await this.dono()) || {}, l = await this.emDia(c.id), recente = (a, b) => b.criado - a.criado;
    const pedidos = (await this.lista('p:' + c.id + ':')).sort(recente), relatos = await relatosDoCliente(this, c.id), falas = Object.fromEntries((await this.lista('d:' + c.id + ':')).map((x) => [x.id, { texto: x.texto, autoriza: x.autoriza, assina: x.assina, estado: x.estado }]));
    if (!c.ind) { c.ind = seloSorte(5); await this.por({ ['c:' + c.id]: c, ['n:' + c.ind]: c.id }); }
    return {
      loja: await this.publico(), nome: c.nome, desde: c.criado, aceite: c.aceite ? c.aceite.versao : 0, bloqueado: !!c.bloqueado, telegram: !!c.tg, pub: c.pub, priv: c.priv, meu: c.meu, dono: c.dono,
      precos: Object.fromEntries(cfg.servicos.filter((s) => s.ativo && precoPara(c, s, cfg) !== s.preco).map((s) => [s.id, precoPara(c, s, cfg)])), falas, ind: cfg.indicacao.ativa ? c.ind : undefined,
      saldo: saldoDe(l), vencem: lotes(l).filter((x) => x.vence).sort((a, b) => a.vence - b.vence).map((x) => ({ creditos: x.resta, vence: x.vence })).slice(0, 5),
      extrato: l.slice().reverse().slice(0, 200).map(({ quando, tipo, d, r, texto: t, vence }) => ({ quando, tipo, d, r, texto: t, vence })),
      compras: (await this.lista('o:' + c.id + ':')).sort(recente).slice(0, 50).map((o) => this.compraVer(o, cfg)), pedidos: pedidos.map((p) => this.pedidoVer(p)),
      relatos: relatosNaPagina(relatos), triagem: await triagem(this), refazerRelatos: relatos.filter((r) => r.dono !== d.pub).slice(0, 50).map((r) => r.id),
      refazer: pedidos.filter((p) => this.aberta(p, 'p') && p.dono !== d.pub).map((p) => p.id)
    };
  }
  /** Quem é consulente completa ou corrige o cadastro. O servidor só vê o nome: contato e nascimento chegam fechados. */
  async mudarDados(c, corpo) {
    const d = await this.dono();
    if (!d || corpo.dono !== d.pub) throw new Problema('A loja mudou enquanto esta página estava aberta. Recarregue e tente de novo.', 409);
    this.frear('dados:' + c.id, 10, 600000);
    c.nome = nomePessoa(corpo.nome); c.paraDono = selo(corpo.paraDono, 6000); c.meu = selo(corpo.meu, 6000); c.dono = d.pub;
    await this.st.put('c:' + c.id, c);
    return { ok: true, nome: c.nome };
  }
  /** O app de quem atende mudou de chave: a página fecha de novo, para a chave nova, o que é preciso. */
  async resselar(c, corpo) {
    const d = await this.dono();
    if (!d || corpo.dono !== d.pub) throw new Problema('Recarregue a página.', 409);
    c.paraDono = selo(corpo.paraDono, 6000); c.dono = d.pub;
    const m = { ['c:' + c.id]: c };
    for (const [id, cif] of Object.entries(corpo.pedidos || {}).slice(0, 200)) {
      const p = idServe(id) && await this.st.get('p:' + c.id + ':' + id);
      if (p && p.dono !== d.pub) { p.cif = selo(cif, 30000); p.dono = d.pub; m['p:' + c.id + ':' + id] = p; }
    }
    for (const [id, cif] of Object.entries(corpo.relatos || {}).slice(0, 50)) {
      const r = idServe(id) && await this.st.get('r:' + c.id + ':' + id);
      if (r && r.dono !== d.pub) { r.cif = selo(cif, 20000); r.dono = d.pub; m['r:' + c.id + ':' + id] = r; }
    }
    await this.por(m);
    return { ok: true };
  }
  async trocarLink(c, corpo) {
    if (!provaServe(corpo.auth)) throw new Problema('Link mal formado.');
    const a = 'a:' + (await resumo(corpo.auth)), dele = await this.st.get(a);
    if (dele && dele !== c.id) throw new Problema('Link repetido.', 409);
    const velho = c.a;
    c.priv = selo(corpo.priv, 2000); c.a = a;
    if (velho && velho !== a) await this.st.delete(velho);
    await this.por({ ['c:' + c.id]: c, [a]: c.id });
  }
  async codigoCliente(c) {
    const d = await this.dono();
    if (!d || !d.bot) throw new Problema('Os avisos pelo Telegram não estão ligados nesta loja.', 409);
    const cod = seloSorte(16);
    await this.st.put('cod:' + (await resumo(cod)), { cid: c.id, ate: this.agora() + HORA });
    return { link: 'https://t.me/' + d.bot + '?start=c_' + cod };
  }

  // ---- compras
  async comprar(c, id, corpo) {
    const ja = await this.st.get('x:' + id), cfg = await this.cfg();
    if (ja) { if (ja.cid !== c.id || ja.t !== 'o') throw new Problema('Código repetido. Tente de novo.', 409); return this.compraVer(await this.achar('o', id), cfg); }
    await this.exigirAberta();
    if (c.bloqueado) throw new Problema('Não é possível comprar agora. Fale com quem atende.', 403);
    // o valor é sempre contado aqui; o que a página diz só serve para conferir que a pessoa viu o mesmo preço
    const avulsa = corpo.quantidade !== undefined, pacote = avulsa ? ljAvulso(cfg.avulso, corpo.quantidade) : cfg.pacotes.find((x) => x.id === corpo.pacote && x.ativo);
    if (avulsa && !pacote) throw new Problema(cfg.avulso.ativo ? 'Escolha de ' + cfg.avulso.min + ' a ' + cfg.avulso.max + ' créditos.' : 'A loja não vende mais por quantidade. Recarregue a página.', cfg.avulso.ativo ? 400 : 409);
    if (!pacote) throw new Problema('Esse pacote não está mais à venda. Recarregue a página.', 409);
    const certo = comCupom(pacote, corpo.cupom ? await cupomPara(this, c, corpo.cupom, cfg) : null);
    if (avulsa) Object.assign(certo, { quantidade: pacote.quantidade, bonus: pacote.bonus });
    if (corpo.valor !== certo.valor || corpo.creditos !== certo.creditos) throw new Problema('O preço mudou. Recarregue a página e confira.', 409);
    if ((await this.lista('o:' + c.id + ':')).filter((o) => this.aberta(o, 'o')).length >= MAX_COMPRAS) throw new Problema('Você já tem ' + MAX_COMPRAS + ' compras em aberto. Termine ou desista de uma.', 409);
    const o = { id, cid: c.id, pacote: certo, estado: 'aguardando', criado: this.agora() };
    await this.gravar('o', o, certo.cupom ? { ['u:' + certo.cupom + ':' + c.id]: id } : {});
    return this.compraVer(o, cfg);
  }
  async doCliente1(t, c, id) { const v = await this.achar(t, id); if (v.cid !== c.id) throw new Problema('Não há nada aqui.', 404); return v; }
  async paguei(c, id) {
    const o = await this.doCliente1('o', c, id), cfg = await this.cfg();
    if (['aguardando', 'negado'].includes(o.estado)) {
      if ((o.avisos || 0) >= MAX_AVISOS) throw new Problema('Você já avisou ' + MAX_AVISOS + ' vezes. Fale com quem atende.', 429);
      o.estado = 'avisou'; o.avisos = (o.avisos || 0) + 1; o.avisou = this.agora(); o.lembrar = this.agora() + 12 * HORA;
      await this.gravar('o', o);
      const a = avisoCompra(o, c); await this.avisar('dono', a.texto, a.botoes);
    }
    return this.compraVer(o, cfg);
  }
  async desistirCompra(c, id) {
    const o = await this.doCliente1('o', c, id);
    if (o.estado === 'avisou') throw new Problema('Você já avisou que pagou. Espere a confirmação.', 409);
    if (o.estado === 'aguardando' || o.estado === 'negado') { o.estado = 'cancelado'; await this.gravar('o', o); await devolverCupom(this, o); }
    return this.compraVer(o, await this.cfg());
  }

  // ---- pedidos
  /** voz: só o bot manda, com a duração; pela página não chega. */
  async pedir(c, id, corpo, voz) {
    const ja = await this.st.get('x:' + id);
    if (ja) { if (ja.cid !== c.id || ja.t !== 'p') throw new Problema('Código repetido. Tente de novo.', 409); return this.pedidoVer(await this.achar('p', id)); }
    const cfg = await this.exigirAberta(), d = await this.dono();
    if (c.bloqueado) throw new Problema('Não é possível pedir agora. Fale com quem atende.', 403);
    const s = cfg.servicos.find((x) => x.id === corpo.servico && x.ativo);
    if (!s) throw new Problema('Esse serviço não está mais disponível. Recarregue a página.', 409);
    const preco = precoPara(c, s, cfg);
    if (corpo.preco !== preco) throw new Problema('O preço deste serviço mudou. Recarregue a página e confira.', 409);
    if (corpo.dono !== d.pub) throw new Problema('Recarregue a página e tente de novo.', 409);
    const todos = await this.lista('p:' + c.id + ':');
    if (todos.filter((p) => this.aberta(p, 'p')).length >= MAX_PEDIDOS) throw new Problema('Você já tem ' + MAX_PEDIDOS + ' pedidos esperando resposta.', 409);
    const p = { id, cid: c.id, servico: { id: s.id, nome: s.nome, tipo: s.tipo, preco, oraculo: s.oraculo }, estado: 'novo', criado: this.agora(), prazo: this.agora() + cfg.prazo * HORA, dono: d.pub, cif: selo(corpo.cif, 30000, 'O pedido'), copia: selo(corpo.copia, 30000, 'O pedido'), itens: [] };
    if (voz) p.voz = voz;
    if (preco !== s.preco) { p.cheio = s.preco; c.primeira = id; }
    if (LJ_TIPOS[s.tipo].sobre) {
      const o = todos.find((x) => x.id === corpo.sobre && x.estado === 'publicado' && !LJ_TIPOS[x.servico.tipo].sobre);
      if (!o) throw new Problema('Escolha uma resposta que você já recebeu.');
      if (todos.some((x) => x.sobre === o.id && x.servico.tipo === s.tipo && (this.aberta(x, 'p') || (x.estado === 'publicado' && s.preco === 0)))) throw new Problema(s.tipo === 'pdf' ? 'O PDF dessa resposta já foi pedido.' : 'Essa resposta já teve o esclarecimento.', 409);
      p.sobre = o.id;
    }
    const livro = !!LJ_TIPOS[s.tipo].direto;
    if (livro && todos.some((x) => x.servico.tipo === s.tipo && x.estado === 'publicado')) throw new Problema('Você já tem o livro. Recarregue a página.', 409);
    const l = await this.emDia(c.id), tem = saldoDe(l).disponivel;
    if (tem < preco) throw new Problema('Faltam ' + creditos(preco - tem) + '. Você tem ' + tem + ' e este pedido custa ' + preco + '.', 402);
    if (livro) return this.venderLivro(c, p, l, s.volta || 0);
    const vaga = await contarPedido(this, cfg, p);
    await this.gravar('p', p, Object.assign(vaga, p.cheio ? { ['c:' + c.id]: c } : {}, this.lancar(l, c.id, 'reserva-' + id, { tipo: 'reserva', d: -preco || 0, r: preco, texto: s.nome })));
    if (!voz) { const a = avisoPedido(p, c); await this.avisar('dono', a.texto, a.botoes); }
    return this.pedidoVer(p);
  }
  /** O livro é entregue na hora: a página o monta com o que já foi publicado, e ele cresce sozinho. Compra e crédito de volta entram juntos, uma vez. */
  async venderLivro(c, p, l, volta) {
    const n = p.servico.preco, nome = p.servico.nome, m = {};
    p.servico.volta = volta; p.estado = 'publicado'; p.publicado = this.agora();
    Object.assign(m, { ['g:' + p.id]: { quando: p.publicado, creditos: n } }, this.lancar(l, c.id, 'gasto-' + p.id, { tipo: 'gasto', d: -n || 0, texto: nome }));
    if (volta) Object.assign(m, this.lancar(l, c.id, 'volta-' + p.id, { tipo: 'volta', d: volta, texto: nome, vence: this.vencimento(await this.cfg()) }));
    await this.gravar('p', p, m);
    await this.avisar('dono', c.nome + ' comprou: ' + nome + ', ' + creditos(n) + (volta ? ', com ' + creditos(volta) + ' de volta' : '') + '. Já está na página, você não precisa fazer nada. Para desfazer, abra a compra no Ânima, em Loja.');
    return this.pedidoVer(p);
  }
  /** Devolve o que estava reservado. Os créditos voltam com o prazo de validade inteiro. */
  async devolver(p, estado) {
    const l = await this.emDia(p.cid), n = p.servico.preco;
    if (p.audio) { await this.tirarPartes(p, p.audio); delete p.audio; }
    p.estado = estado;
    const c = await this.st.get('c:' + p.cid), m = estado === 'cancelado' ? await devolverVaga(this, p) : {};
    if (c && c.primeira === p.id) { delete c.primeira; m['c:' + c.id] = c; } // o desconto não foi aproveitado: continua valendo
    await this.gravar('p', p, Object.assign(m, this.lancar(l, p.cid, 'devolucao-' + p.id, { tipo: 'devolucao', d: n, r: -n || 0, texto: p.servico.nome, vence: this.vencimento(await this.cfg()) })));
  }
  async desistirPedido(c, id) {
    const p = await this.doCliente1('p', c, id);
    if (p.estado === 'aceito') throw new Problema('Este pedido já está sendo feito. Fale com quem atende.', 409);
    if (p.estado === 'novo') { await this.devolver(p, 'cancelado'); await this.avisar('dono', c.nome + ' desistiu do pedido ' + p.id.slice(0, 6) + ': ' + p.servico.nome + '. Os créditos voltaram para o saldo.'); }
    return this.pedidoVer(p);
  }
  async arquivo(cid, pid, iid) {
    const p = idServe(pid) && await this.st.get('p:' + cid + ':' + pid), i = p && p.itens.find((x) => x.id === iid && x.pub && x.tipo === 'arquivo');
    if (!i) throw new Problema('Não há nada aqui.', 404);
    if (i.foi) throw new Problema('O prazo deste arquivo passou.', 410);
    return new Response(await this.juntarPartes(p, i), { headers: { 'Content-Type': 'application/octet-stream', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', 'Content-Disposition': 'attachment' } });
  }
  async juntarPartes(p, i) {
    const t = new Uint8Array(i.tam); let n = 0;
    for (let k = 0; k < i.partes; k++) { const b = new Uint8Array(await this.st.get('f:' + p.cid + ':' + p.id + ':' + i.id + ':' + k)); t.set(b, n); n += b.length; }
    return t;
  }

  // ---------------------------------------------------------------- o Claude, com a credencial que o app cria e revoga
  /** Faz só duas coisas, e só em pedido ainda sem resposta: dizer o que falta para responder (serviço, preço e a chave pública da pessoa) e publicar a resposta, uma vez.
   *  Corpo do POST: 4 bytes com o tamanho do cabeçalho, o cabeçalho em JSON ({preco, itens: [{id, tipo, selo, de, tam}]}) e as fotos, já cifradas, uma depois da outra.
   *  O áudio não vem no corpo: da Muse, o item {id, tipo: 'audio'} aponta para o que ela já mandou (audio.mjs), e do Claude também, cada um só para o seu. */
  async doClaude(req, caminho, chave) {
    const d = await this.dono();
    const qual = !provaServe(chave) || !d ? '' : d.credencial && igual(d.credencial, await resumo('loja-claude:' + chave)) ? 'credencial' : d.credencialMuse && igual(d.credencialMuse, await resumo('loja-muse:' + chave)) ? 'credencialMuse' : '', muse = qual === 'credencialMuse';
    if (!qual) { this.frear('cl:' + this.ip(req), 30, 60000); throw new Problema('A permissão de publicar não vale mais.', 401); }
    const r = caminho.match(/^\/api\/claude\/pedido\/([a-f0-9]{6})$/), publica = req.method === 'POST';
    if (!r || !(publica || req.method === 'GET')) throw new Problema('Esta permissão só publica respostas.', 404);
    const bytes = publica && await ler(req, LJ_MAX.publicar);
    return this.so(async () => {
      if (((await this.dono()) || {})[qual] !== d[qual]) throw new Problema('A permissão de publicar não vale mais.', 401); // revogada enquanto o corpo chegava
      const ids = [...(await this.st.list({ prefix: 'i:' + r[1] }))].filter(([, t]) => t === 'p').map(([k]) => k.slice(2));
      if (ids.length !== 1) throw new Problema('Este pedido não está mais sem resposta.', 404);
      const p = await this.achar('p', ids[0]), c = await this.cliente(p.cid);
      if (muse && !aceitou(c)) throw new Problema('Esta pessoa ainda não aceitou o texto que fala da Muse. Responda pelo Ânima.', 403);
      if (muse && !d.tg) throw new Problema('Para a Muse publicar, o Telegram de quem atende precisa estar ligado ao bot.', 409);
      if (!publica) return json({ id: p.id, servico: p.servico.nome, preco: p.servico.preco, pub: c.pub, rascunho: p.itens.some((i) => !i.pub) });
      if (muse) await contarPublicacao(this);
      return json(await this.publicarDoClaude(p, bytes, muse ? { via: 'muse', quem: 'A Muse' } : undefined));
    });
  }
  async darCredencial(r, muse) {
    const d = await this.dono(), onde = muse ? 'credencialMuse' : 'credencial';
    if (r) { if (!provaServe(r)) throw new Problema('Credencial mal formada.'); d[onde] = r; } else delete d[onde];
    await this.st.put('dono', d); return (muse ? 'A Muse' : 'O Claude') + (r ? ' pode publicar respostas.' : ' não pode mais publicar.');
  }
  /** de: quem publicou, para o item e para o aviso. A ponte com a Muse usa este mesmo caminho (ponte-loja.mjs). */
  async publicarDoClaude(p, bytes, de = { via: 'claude', quem: 'O Claude' }) {
    const n = bytes.length > 4 ? new DataView(bytes.buffer, bytes.byteOffset).getUint32(0) : 0;
    let o; try { o = JSON.parse(new TextDecoder().decode(bytes.subarray(4, 4 + n))); } catch (e) { o = null; }
    if (!o || !Array.isArray(o.itens) || !o.itens.length || o.itens.length > MAX_ITENS || o.itens.some((i) => !i || typeof i !== 'object')) throw new Problema('Resposta mal formada.');
    if (p.itens.length) throw new Problema('Há um rascunho começado neste pedido. Termine por lá, para nada sair sem querer.', 409);
    if (o.preco !== p.servico.preco) throw new Problema('O preço do pedido mudou. Confira de novo.', 409);
    if (LJ_TIPOS[p.servico.tipo].direto) throw new Problema('Este pedido não recebe resposta.', 409);
    let onde = 4 + n, letras = 0; const t = this.agora(), fotos = new Set(), som = o.itens.filter((i) => i.tipo === 'audio');
    if (som.length > 1) throw new Problema('Áudio mal formado.');
    if (!o.itens.some((i) => i.tipo === 'texto' && i.de === undefined)) throw new Problema('A resposta precisa do texto.');
    const espera = som.length ? await audioCerto(this, p, som[0].id, de.via) : null, itens = o.itens.map((i) => {
      if (!idServe(i.id)) throw new Problema('Item mal formado.');
      if (i.tipo === 'audio') return itemDoAudio(espera, t);
      if (i.tipo === 'foto') { if (!Number.isInteger(i.tam) || i.tam < 78 || onde + i.tam > bytes.length) throw new Problema('Foto mal formada.'); fotos.add(i.id); onde += i.tam; return { id: i.id, tipo: 'arquivo', foto: true, selo: selo(i.selo, 20000, 'A tiragem'), tam: i.tam, quando: t, pub: false, via: de.via }; }
      if (i.tipo !== 'texto' || (i.de !== undefined && !fotos.has(i.de))) throw new Problema('Item mal formado.');
      letras += String(i.selo).length; return Object.assign({ id: i.id, tipo: 'texto', selo: selo(i.selo, 120000, 'O texto'), quando: t, pub: false, via: de.via }, i.de ? { de: i.de } : {});
    });
    if (onde !== bytes.length || new Set(itens.map((i) => i.id)).size !== itens.length) throw new Problema('Resposta mal formada.');
    if (letras > 900000) throw new Problema('Texto demais para uma resposta.', 413);
    onde = 4 + n; const feitos = [];
    try {
      for (const i of itens) if (i.foto) { const g = await this.partir(p, i.id, bytes.subarray(onde, onde + i.tam)); i.partes = g.partes; await this.st.put('cota', g.cota); feitos.push(i); onde += i.tam; }
      p.itens = itens; await this.gravar('p', p); if (espera) await this.st.delete('ma:' + p.id); // as partes agora são da resposta
    } catch (e) { for (const i of feitos) await this.tirarPartes(p, i); throw e; }
    const dito = await ACOES.publicar.call(this, { id: p.id });
    await this.avisar('dono', de.quem + ' publicou a sua resposta' + (espera ? ', com áudio,' : '') + ' no pedido ' + p.id.slice(0, 6) + ': ' + p.servico.nome + ', de ' + await this.nomeDe(p.cid) + '.');
    return { texto: dito };
  }

  // ---------------------------------------------------------------- quem atende
  async doDono(req, u, chave) {
    const p = u.pathname, m = req.method;
    if (!provaServe(chave)) throw new Problema('Falta a chave do app.', 401);
    if (p === '/api/dono/ativar' && m === 'POST') { this.frear('at:' + this.ip(req), 10, 600000); const c = await lerJson(req); return this.so(() => this.ativar(c, chave, u.origin)); }
    const ha = await this.dono();
    if (!ha || !igual(ha.chave, await resumo(chave))) { this.frear('ch:' + this.ip(req), 30, 60000); throw new Problema(ha ? 'Este aparelho não é o da loja. Ative de novo com o token do bot.' : 'A loja ainda não foi ativada.', 401); }
    const partes = p.split('/').slice(3);
    if (partes[0] === 'arquivo' && m === 'PUT') { // /api/dono/arquivo/<pedido>/<item>?selo=, foto=1 para a foto de uma tiragem, som=1 para o áudio da resposta (e ia=1 se a voz foi gerada)
      const tem = (x) => u.searchParams.get(x) === '1', foto = tem('foto'), som = !foto && tem('som') ? { som: true, ia: tem('ia') || undefined } : null, bytes = await ler(req, (foto ? LJ_MAX.foto : som ? LJ_MAX.audio : LJ_MAX.arquivo) + 1024), s = selo(u.searchParams.get('selo'), foto ? 12000 : 3000);
      return this.so(async () => json(await this.guardarArquivo(partes[1], partes[2], s, bytes, undefined, foto, som)));
    }
    if (partes[0] === 'resposta' && m === 'GET') { // /api/dono/resposta/<pedido>/<item>: o áudio da resposta, fechado como está, para quem atende ouvir antes. Vale para o da Muse, que ainda espera
      const v = await this.achar('p', partes[1]), i = [await esperaAudio(this, v), ...v.itens.filter((x) => x.som && !x.foi)].find((x) => x && x.id === partes[2]);
      if (!i) throw new Problema('Este áudio não está mais aqui.', 404);
      return new Response(await this.juntarPartes(v, i), { headers: { 'Content-Type': 'application/octet-stream', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' } });
    }
    if (partes[0] === 'flyer' && m === 'GET') { const b = await flyerBytes(this, partes[1], partes[2]); return new Response(b, { headers: { 'Content-Type': 'application/octet-stream', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' } }); } // /api/dono/flyer/<serviço>/<código>: o que a Muse sugeriu, para quem atende ver antes
    if (partes[0] === 'imagem' && m === 'POST') { this.frear('imagem', 30, 600000); const b = await ler(req, LJ_MAX.imagem); return this.so(async () => json(await this.guardarImagem(b))); }
    if (partes[0] === 'audio' && m === 'GET') {
      const v = await this.achar('p', partes[1]);
      if (!v.audio || v.audio.foi) throw new Problema('Este áudio não está mais aqui.', 404);
      return new Response(await this.juntarPartes(v, v.audio), { headers: { 'Content-Type': 'application/octet-stream', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' } });
    }
    const copia = partes[0] === 'copia', emParte = copia && partes[1] === 'parte';
    const corpo = m === 'GET' ? {} : emParte ? await ler(req, LIMITE_PARTE) : await lerJson(req, copia ? LIMITE_ITENS : 400000);
    return this.so(async () => {
      const d = await this.dono(); // de novo, já na vez: pode ter mudado enquanto esperava
      if (!d || !igual(d.chave, await resumo(chave))) throw new Problema('Este aparelho não é o da loja.', 401);
      if (copia) {
        const x = await atenderCopia(this, { metodo: m, fazer: partes[1], chave: decodeURIComponent(partes[2] || ''), de: u.searchParams.get('de'), dados: corpo });
        return x instanceof Uint8Array ? new Response(x, { headers: { 'Content-Type': 'application/octet-stream', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' } }) : json(x);
      }
      if ((p.split('/')[3] || m !== 'DELETE') && await this.st.get('restauro')) throw new Problema(EM_RESTAURO, 409);
      if (!p.split('/')[3] && m === 'GET') return json(await this.painel());
      if (!p.split('/')[3] && m === 'DELETE') { await this.tg('deleteWebhook', {}); await this.st.deleteAlarm(); await this.st.deleteAll(); return json({ ok: true }); }
      if (partes[0] === 'uso' && m === 'GET') return json(await verUso(this, u.searchParams.get('ja') === '1'));
      if (partes[0] === 'uso' && partes[1] === 'token' && m === 'PUT') return json(await porToken(this, corpo));
      if (partes[0] === 'uso' && partes[1] === 'token' && m === 'DELETE') { await this.st.delete('cfToken'); return json(await verUso(this)); }
      if (partes[0] === 'config' && m === 'PUT') { const { de, ...novo } = corpo; conferirVelha(await this.cfg(), de); await this.ajustar(novo); return json({ ok: true, config: await this.cfg() }); }
      if (partes[0] === 'previa' && m === 'POST') { const cod = seloSorte(16), cfg = await this.conferir(corpo); await this.st.put('previa', { h: await resumo(cod), ate: this.agora() + HORA, cfg }); return json({ link: u.origin + '/previa#' + cod }); }
      if (partes[0] === 'codigo' && m === 'POST') return json(await this.codigoDono());
      if (partes[0] === 'telegram' && m === 'DELETE') { delete d.tg; await this.st.put('dono', d); return json({ ok: true }); }
      if (partes[0] === 'bot' && m === 'POST') return json({ aviso: await this.ligarBot(d, u.origin), bot: d.bot || '' });
      if (partes[0] === 'cliente' && m === 'GET') { const c = await this.cliente(partes[1]), l = await this.emDia(c.id); return json({ id: c.id, nome: c.nome, saldo: saldoDe(l), extrato: l.slice().reverse().slice(0, 300).map(({ quando, tipo, d: x, r, texto: t, vence }) => ({ quando, tipo, d: x, r, texto: t, vence })) }); }
      if (partes[0] === 'pedido' && m === 'GET') { const v = await this.achar('p', partes[1]), r = this.pedidoDono(v); r.itens.forEach((i, k) => { i.selo = v.itens[k].selo; }); return json(r); }
      if (partes[0] === 'fecho' && m === 'GET') { const f = await fecho(this, partes[1]); return json(Object.assign(f, { texto: falarFecho(f) })); }
      if (partes[0] === 'ponte' && m === 'GET') return json(await verPonte(this));
      if (partes[0] === 'ponte' && partes[1] === 'pedidos' && m === 'PUT') return json(await guardarPedidos(this, corpo));
      if (partes[0] === 'ponte' && m === 'POST') return json(await mudarPonte(this, corpo));
      if (partes[0] === 'acao' && m === 'POST') return json(await this.agir(corpo));
      throw new Problema('Não há nada aqui.', 404);
    });
  }
  /** Quem conhece o token do bot é quem manda na loja. Ativar de novo troca o aparelho. */
  async ativar(corpo, chave, origem) {
    if (!this.token) throw new Problema('Falta o token do bot no servidor. Crie o segredo TELEGRAM_BOT_TOKEN no GitHub e publique de novo.', 409);
    if (!igual(corpo.prova, await resumo('anima-loja:' + this.token))) throw new Problema('Esse não é o token do bot desta loja. Copie de novo no BotFather.', 403);
    if (!(await seloPubServe(corpo.pub))) throw new Problema('Chave mal formada.');
    const antes = await this.dono(), d = Object.assign({}, antes, { chave: await resumo(chave), pub: corpo.pub, desde: this.agora() });
    if (antes && antes.chave !== d.chave) { delete d.credencial; delete d.credencialMuse; await largarPonte(this); } // outro aparelho: as permissões dadas ao Claude e à Muse acabam
    await this.st.put('dono', d);
    const aviso = await this.ligarBot(d, origem);
    if (antes && antes.tg && antes.chave !== d.chave) await this.avisar('dono', 'A loja foi ativada em outro aparelho. Se não foi você, troque o token no BotFather agora.');
    return json({ ok: true, havia: !!antes, bot: d.bot || '', aviso });
  }
  async segredoTelegram() { return resumo('anima-webhook:' + this.token); }
  /** Diz ao Telegram onde avisar e guarda o nome do bot. Devolve o motivo, se falhar. */
  async ligarBot(d, origem) {
    const eu = await this.tg('getMe', {});
    if (!eu.ok) return 'O Telegram não respondeu: ' + eu.motivo + '. Toque em Ligar o bot de novo.';
    d.bot = eu.result.username; d.url = origem; await this.st.put('dono', d);
    const w = await this.tg('setWebhook', { url: origem + '/telegram', secret_token: await this.segredoTelegram(), allowed_updates: ['message', 'callback_query'], max_connections: 5 });
    return w.ok ? '' : 'O bot não ficou ligado: ' + w.motivo + '. Toque em Ligar o bot de novo.';
  }
  async codigoDono() {
    const d = await this.dono();
    if (!d.bot) throw new Problema('O bot ainda não está ligado. Toque em Ligar o bot de novo.', 409);
    const cod = seloSorte(16), ate = this.agora() + 10 * 60000;
    await this.st.put('dono', Object.assign(d, { cod: { h: await resumo(cod), ate } })); // um só por vez: pedir outro anula o anterior
    return { link: 'https://t.me/' + d.bot + '?start=dono_' + cod, comando: '/start dono_' + cod, ate };
  }
  /** Os ajustes com as mudanças, conferidos e ainda não guardados. */
  async conferir(m) {
    const antes = catalogoEmDia(await this.st.get('cfg')), c = ajustesCertos(antes, m), tinha = new Set(((antes || {}).servicos || []).map((s) => s.img && s.img.v)); // flyer que já estava não trava a mudança de outro serviço
    for (const i of (m.imagens ? [c.imagens.logo, c.imagens.capa] : []).concat(m.servicos ? c.servicos.map((s) => s.img).filter((x) => x && !tinha.has(x.v)) : [])) if (i && !(await this.st.get('imq:' + i.v))) throw new Problema('Uma imagem não está mais no servidor. Escolha de novo.', 409);
    return c;
  }
  async ajustar(m) { const c = await this.conferir(m); await this.st.put('cfg', c); return c; }
  pedidoDono(p) { return { id: p.id, cid: p.cid, servico: p.servico, estado: p.estado, criado: p.criado, prazo: p.prazo, publicado: p.publicado, sobre: p.sobre, cif: p.cif, minha: p.dono, voz: p.voz, duas: p.duas, nota: p.nota && p.nota.dono, audio: !!(p.audio && !p.audio.foi), itens: p.itens.map(({ id, tipo, tam, quando, pub, foi, foto, via, de, som, ia }) => ({ id, tipo, tam, quando, pub, foi, foto, via, de, som, ia })) }; }
  async painel() {
    const d = await this.dono(), t = this.agora(), livros = new Map();
    (await this.st.list({ prefix: 'l:' })).forEach((v, k) => { const c = k.split(':')[1]; if (!livros.has(c)) livros.set(c, []); livros.get(c).push(v); });
    // o que já venceu e ainda não foi lançado também não conta
    const saldo = (l) => { const s = saldoDe(l); lotes(l).forEach((x) => { if (x.vence && x.vence <= t) s.disponivel -= x.resta; }); return s; };
    const aberto = (tipo, l) => { const o = l.sort((a, b) => b.criado - a.criado), ab = o.filter((x) => this.aberta(x, tipo)); return ab.concat(o.filter((x) => !this.aberta(x, tipo)).slice(0, 100)); };
    return {
      config: await this.cfg(), telegram: !!d.tg, bot: d.bot || '', claude: !!d.credencial, claudeCaixa: ((await this.st.get('caixaClaude')) || {}).areas || [], museConector: !!d.credencialMuse, museCaixa: ((await this.st.get('caixaMuse')) || {}).areas || [], pub: d.pub, cota: (await this.st.get('cota')) || 0, avisoUso: await falaDoUso(this),
      clientes: (await this.lista('c:')).map((c) => ({ id: c.id, nome: c.nome, criado: c.criado, pub: c.pub, paraDono: c.paraDono, minha: c.dono === d.pub, aceite: !!c.aceite, privacidade: c.aceite ? c.aceite.versao : 0, bloqueado: !!c.bloqueado, telegram: !!c.tg, link: !!c.a, saldo: saldo(livros.get(c.id) || []) })),
      depoimentos: (await this.lista('d:')).sort((a, b) => b.quando - a.quando).slice(0, 100), usos: Object.fromEntries(await Promise.all((await this.cfg()).cupons.map(async (k) => [k.id, (await this.st.list({ prefix: 'u:' + k.id + ':' })).size]))),
      compras: aberto('o', await this.lista('o:')).map((o) => ({ id: o.id, cid: o.cid, nome: o.pacote.nome, creditos: o.pacote.creditos, valor: o.pacote.valor, estado: o.estado, criado: o.criado, avisou: o.avisou })),
      pedidos: aberto('p', await this.lista('p:')).map((p) => this.pedidoDono(p)), resumo: await fecho(this), relatos: await relatosDoDono(this, d.pub), ponte: await pontePainel(this), flyers: await flyersPainel(this), naHora: await naHoraPainel(this)
    };
  }

  /** Tudo o que quem atende faz, pelo app ou pelo bot. Repetir não faz duas vezes. Devolve { texto } para falar. */
  async agir(a) {
    const f = Object.prototype.hasOwnProperty.call(ACOES, a.acao) && ACOES[a.acao];
    if (!f) throw new Problema('Ação desconhecida.', 404);
    const r = await f.call(this, a);
    return typeof r === 'string' ? { texto: r } : r;
  }
  async nomeDe(cid) { const c = await this.st.get('c:' + cid); return c ? c.nome : 'consulente que saiu'; }

  // ---- respostas
  itemNovo(p, iid) {
    if (!['novo', 'aceito', 'publicado'].includes(p.estado)) throw new Problema('Este pedido está ' + ESTADOS[p.estado] + '. Não dá para responder.', 409);
    if (LJ_TIPOS[p.servico.tipo].direto) throw new Problema('O livro se monta sozinho, com as respostas publicadas. Responda no pedido da pessoa.', 409);
    if (!idServe(iid)) throw new Problema('Item mal formado.');
    if (p.itens.length >= MAX_ITENS) throw new Problema('Este pedido já tem ' + MAX_ITENS + ' itens.');
  }
  /** de: o arquivo de que este texto é a versão escrita. Sai junto com ele, serve de leitura na página e entra no livro. */
  async guardarTexto(pid, iid, s, via, de) {
    const p = await this.achar('p', pid);
    if (p.itens.some((i) => i.id === iid)) return { texto: 'Já estava guardado.' };
    this.itemNovo(p, iid);
    if (p.itens.reduce((n, i) => n + (i.selo || '').length, 0) + s.length > 900000) throw new Problema('Este pedido já tem texto demais. Mande como arquivo.', 413);
    p.itens.push(Object.assign({ id: iid, tipo: 'texto', selo: selo(s, 120000, 'O texto'), quando: this.agora(), pub: false, via }, idServe(de) ? { de } : {}));
    await this.gravar('p', p);
    return { texto: 'Texto guardado como rascunho.' };
  }
  /** foto: a de uma tiragem. É pequena e faz parte da resposta, como o texto: não vence. som: o áudio da resposta, um por vez; vence como os outros arquivos. */
  async guardarArquivo(pid, iid, s, bytes, via, foto, som) {
    const p = await this.achar('p', pid);
    if (p.itens.some((i) => i.id === iid)) return { texto: 'Já estava guardado.' };
    if (som) await this.tirarSom(p);
    this.itemNovo(p, iid);
    if (bytes.length < 78) throw new Problema('O arquivo veio vazio.');
    const g = await this.partir(p, iid, bytes);
    p.itens.push(Object.assign({ id: iid, tipo: 'arquivo', selo: s, tam: bytes.length, partes: g.partes, quando: this.agora(), pub: false, via, foto: foto || undefined }, som));
    await this.gravar('p', p, { cota: g.cota });
    return { texto: 'Arquivo guardado como rascunho.' };
  }
  /** O áudio que estava no rascunho dá lugar a outro. O que já foi publicado fica. */
  async tirarSom(p) { for (const i of p.itens.filter((x) => x.som && !x.pub)) await this.tirarPartes(p, i); p.itens = p.itens.filter((x) => !x.som || x.pub); await this.gravar('p', p); }
  async partir(p, iid, bytes) {
    const cota = (await this.st.get('cota')) || 0;
    if (cota + bytes.length > COTA) throw new Problema('A loja está cheia de arquivos. Apague respostas antigas ou diminua os dias que o arquivo fica na página.', 507);
    let k = 0;
    for (let i = 0; i < bytes.length; i += PARTE) await this.st.put('f:' + p.cid + ':' + p.id + ':' + iid + ':' + k++, bytes.slice(i, i + PARTE));
    return { partes: k, cota: cota + bytes.length };
  }
  /** A pergunta em áudio, fechada para o app de quem atende. */
  async guardarAudio(pid, bytes) {
    const p = await this.achar('p', pid);
    if (p.audio || !['novo', 'aceito', 'publicado'].includes(p.estado)) return;
    const iid = seloSorte(6), g = await this.partir(p, iid, bytes);
    p.audio = { id: iid, tipo: 'arquivo', tam: bytes.length, partes: g.partes };
    await this.gravar('p', p, { cota: g.cota });
  }
  async tirarPartes(p, i) {
    if (i.tipo !== 'arquivo' || i.foi) return;
    await this.apagar(Array.from({ length: i.partes }, (_, k) => 'f:' + p.cid + ':' + p.id + ':' + i.id + ':' + k));
    await this.st.put('cota', Math.max(0, ((await this.st.get('cota')) || 0) - i.tam));
  }
  async apagarCliente(c) {
    for (const p of await this.lista('p:' + c.id + ':')) { await largarAudio(this, p); for (const i of p.itens.concat(p.audio || [])) await this.tirarPartes(p, i); }
    const chaves = ['c:' + c.id]; if (c.a) chaves.push(c.a);
    for (const [k, v] of await this.st.list({ prefix: 'u:' })) if (k.endsWith(':' + c.id)) { chaves.push(k); await this.st.put(k.slice(0, -c.id.length) + 'x' + seloSorte(6), 'saiu'); } // o uso do cupom continua contado, sem a pessoa
    if (c.ind) chaves.push('n:' + c.ind);
    for (const pre of ['l:', 'o:', 'p:', 'f:', 'd:', 'r:']) chaves.push(...(await this.st.list({ prefix: pre + c.id + ':' })).keys());
    chaves.slice().filter((k) => /^[op]:/.test(k)).forEach((k) => { const id = k.split(':')[2]; chaves.push('x:' + id, 'i:' + id, ...PRE_PEDIDO.map((x) => x + id)); });
    for (const pre of ['cod:', 'vz:']) (await this.st.list({ prefix: pre })).forEach((v, k) => { if (v.cid === c.id) chaves.push(k); });
    (await this.st.list({ prefix: 'av:' })).forEach((v, k) => { if (v.para === c.id) chaves.push(k); });
    await this.apagar(chaves);
  }

  // ---------------------------------------------------------------- Telegram: mandar
  /** Fala com o Telegram. O endereço leva o token: por isso nenhum erro sai daqui com ele. */
  async tg(metodo, corpo) {
    if (!this.token) return { ok: false, motivo: 'falta o token', status: 0 };
    try {
      const r = await fetch((this.env.TELEGRAM_API || 'https://api.telegram.org') + '/bot' + this.token + '/' + metodo, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(corpo), signal: AbortSignal.timeout(15000) });
      const j = await r.json().catch(() => ({}));
      return j.ok ? j : { ok: false, status: r.status, motivo: r.status === 401 || r.status === 404 ? 'o token não vale mais' : 'erro ' + r.status, espera: j.parameters && j.parameters.retry_after };
    } catch (e) { return { ok: false, status: 0, motivo: 'sem resposta' }; }
  }
  async baixarTelegram(fileId) {
    const f = await this.tg('getFile', { file_id: fileId });
    if (!f.ok || !f.result.file_path) throw new Problema('O Telegram não entregou o arquivo. O limite dele para o bot é 20 megabytes. Maior que isso, publique pelo Ânima.');
    let r; try { r = await fetch((this.env.TELEGRAM_API || 'https://api.telegram.org') + '/file/bot' + this.token + '/' + f.result.file_path, { signal: AbortSignal.timeout(60000) }); } catch (e) { r = null; }
    if (!r || !r.ok) throw new Problema('O Telegram não entregou o arquivo. Mande de novo.');
    return ler(r, LJ_MAX.arquivo);
  }
  /** Põe um recado na saída. para: 'dono' ou o código de consulente. Sai logo depois; se falhar, o alarme tenta de novo. */
  async avisar(para, t, botoes) { await this.saida(para, 'sendMessage', { text: t.slice(0, 4000), link_preview_options: { is_disabled: true }, reply_markup: botoes && botoes.length ? { inline_keyboard: botoes.map((l) => l.map(([text, callback_data]) => ({ text, callback_data }))) } : undefined }); }
  async saida(para, metodo, corpo, chat) {
    const n = ((await this.st.get('avn')) || 0) + 1;
    await this.por({ avn: n, ['av:' + String(n).padStart(10, '0')]: { para, metodo, corpo, chat, criado: this.agora(), vezes: 0, quando: 0 } });
  }
  soltar() {
    if (this.soltando) { this.denovo = true; return this.soltando; }
    this.soltando = (async () => { do { this.denovo = false; await this.soltarTudo(); } while (this.denovo); })().finally(() => { this.soltando = null; });
    return this.soltando;
  }
  async soltarTudo() {
    const t = this.agora(), parou = new Set();
    for (const [k, v] of await this.st.list({ prefix: 'av:' })) {
      const fio = v.chat || v.para; // cada conversa na sua ordem
      if (v.quando > t || parou.has(fio)) { parou.add(fio); continue; }
      const alvo = v.chat || (v.para === 'dono' ? ((await this.dono()) || {}).tg : ((await this.st.get('c:' + v.para)) || {}).tg);
      if (!alvo) { if (v.para !== 'dono' || t - v.criado > 7 * DIA) await this.st.delete(k); continue; } // o recado de quem atende espera o vínculo
      const r = await this.tg(v.metodo, Object.assign({}, v.corpo, v.metodo === 'answerCallbackQuery' ? {} : { chat_id: alvo }));
      if (r.status === 400 && v.corpo.caption) { await this.st.put(k, Object.assign(v, { metodo: 'sendMessage', corpo: { text: v.corpo.caption, reply_markup: v.corpo.reply_markup } })); this.denovo = true; continue; } // o áudio não foi, mas o aviso tem de ir
      if (r.ok || r.status === 400 || (r.status === 403 && v.para !== 'dono') || v.vezes >= 30) {
        await this.st.delete(k);
        if (r.status === 403) await this.so(async () => { const c = await this.st.get('c:' + v.para); if (c && c.tg === alvo) { delete c.tg; await this.st.put('c:' + c.id, c); } }); // bloqueou o bot
        continue;
      }
      parou.add(fio);
      await this.st.put(k, Object.assign(v, { vezes: v.vezes + 1, quando: t + (r.espera ? r.espera * 1000 : Math.min(HORA, 30000 * 2 ** v.vezes)) }));
    }
    await this.so(() => this.agendar());
  }

  // ---------------------------------------------------------------- Telegram: receber
  async doTelegram(req) {
    if (req.method !== 'POST' || !this.token || !igual(req.headers.get('X-Telegram-Bot-Api-Secret-Token') || '', await this.segredoTelegram())) return new Response('não', { status: 403 });
    const u = await lerJson(req, 200000).catch(() => null);
    if (u && Number.isInteger(u.update_id)) {
      const tarefa = await this.so(async () => {
        const vistos = (await this.st.get('tgvistos')) || [];
        if (vistos.includes(u.update_id)) return null; // o Telegram repete quando não recebe a resposta
        await this.st.put('tgvistos', vistos.concat(u.update_id).slice(-300));
        try { return await tratarTelegram(this, u); } catch (e) { return null; }
      });
      if (tarefa) this.depois(tarefa().then(() => this.soltar())); // baixar arquivo demora: o Telegram não espera
    }
    return new Response('ok');
  }

  // ---------------------------------------------------------------- alarme: lembretes, prazos e limpeza
  async abertos() { const r = []; for (const [k, t] of await this.st.list({ prefix: 'i:' })) { try { r.push([t, await this.achar(t, k.slice(2))]); } catch (e) { await this.st.delete(k); } } return r; }
  async agendar() {
    if (!(await this.dono()) || await this.st.get('restauro')) return;
    const cfg = await this.cfg(), t = this.agora(), q = [((await this.st.get('limpo')) || t) + DIA], olhar = proximaConferida(await this.st.get('cfToken'), t); if (olhar) q.push(olhar);
    (await this.abertos()).forEach(([tipo, v]) => {
      if (tipo === 'o') q.push(v.estado === 'avisou' ? v.lembrar : v.criado + 7 * DIA);
      else { if (cfg.lembrete && !v.lembrado) q.push(v.prazo - cfg.lembrete * HORA); if (!v.passou) q.push(v.prazo); }
    });
    (await this.lista('av:')).forEach((v) => { if (v.quando) q.push(v.quando); });
    const novo = Math.max(t + 1000, Math.min(...q));
    if ((await this.st.getAlarm()) !== novo) await this.st.setAlarm(novo);
  }
  async alarm() { await this.so(() => this.acordar()); await this.soltar(); }
  async acordar() {
    if (await this.st.get('restauro')) return this.st.setAlarm(this.agora() + HORA);
    const cfg = await this.cfg(), t = this.agora();
    for (const [tipo, v] of await this.abertos()) {
      if (tipo === 'o') {
        if (v.estado === 'avisou' && v.lembrar <= t) { v.lembrar = t + DIA; await this.gravar('o', v); const a = avisoCompra(v, await this.cliente(v.cid)); await this.avisar('dono', 'Ainda sem conferir.\n' + a.texto, a.botoes); } else if (v.estado === 'aguardando' && v.criado + 7 * DIA <= t) { v.estado = 'cancelado'; await this.gravar('o', v); await devolverCupom(this, v); }
      } else if (!v.passou && v.prazo <= t) { v.passou = v.lembrado = true; await this.gravar('p', v); const a = avisoPedido(v, await this.cliente(v.cid)); await this.avisar('dono', 'O prazo deste pedido passou.\n' + a.texto, a.botoes); } else if (cfg.lembrete && !v.lembrado && v.prazo - cfg.lembrete * HORA <= t) { v.lembrado = true; await this.gravar('p', v); const a = avisoPedido(v, await this.cliente(v.cid)); await this.avisar('dono', 'O prazo deste pedido está perto.\n' + a.texto, a.botoes); }
    }
    await guardarUso(this); await avisarUso(this, true);
    if (((await this.st.get('limpo')) || 0) + DIA <= t) {
      const velho = [];
      for (const pre of ['lim:', 'cod:', 'cf:', 'vz:']) (await this.st.list({ prefix: pre })).forEach((v, k) => { if (v.ate <= t) velho.push(k); });
      await this.apagar(velho); await this.limparImagens(DIA); await largarFlyers(this, true);
      for (const p of await this.lista('p:')) {
        const fora = p.itens.filter((i) => i.tipo === 'arquivo' && !i.foi && i.vence && i.vence <= t);
        for (const i of fora) { await this.tirarPartes(p, i); i.foi = true; }
        const som = p.audio && !p.audio.foi && p.publicado && p.publicado + cfg.guardar * DIA <= t;
        if (som) { await this.tirarPartes(p, p.audio); p.audio.foi = true; }
        if (fora.length || som) await this.gravar('p', p);
      }
      await this.st.put('limpo', t);
      const cru = await this.st.get('cfg');
      if (cru && cru.pausada && cru.volta && !cfg.pausada) { await this.ajustar({ pausada: false, volta: '' }); await this.avisar('dono', 'As férias acabaram: a loja abriu de novo.'); }
      const mes = hoje(t).slice(0, 7), antes = await this.st.get('fechado');
      if (antes !== mes) { await this.st.put('fechado', mes); if (antes && cfg.fechoAviso) await this.avisar('dono', falarFecho(await fecho(this, antes))); }
    }
    await this.agendar();
  }
}

export const ESTADOS = { aguardando: 'esperando o pagamento', avisou: 'esperando a sua conferência', pago: 'paga', negado: 'não confirmada', cancelado: 'cancelado', novo: 'novo', aceito: 'aceito', recusado: 'recusado', publicado: 'publicado', devolvido: 'devolvida', desfeito: 'desfeito' };

/** Os pedaços de uma imagem além do primeiro, no máximo que ela pode ter. */
const pedacosDe = (v) => Array.from({ length: Math.ceil(LJ_MAX.flyer / PEDACO) - 1 }, (_, n) => 'imp:' + v + ':' + (n + 1));
async function mudarLista(qual, x, apagar, nome, de) {
  const l = (await this.cfg())[qual].slice(), i = l.findIndex((y) => y.id === (x || {}).id);
  if (de && typeof de === 'object' && !(apagar && i < 0)) { // o que o app tinha na tela: se já mudou aqui, não entra por cima
    if (i < 0) throw new Problema(nome + ' não está mais na loja. Volte e confira.', 412);
    const k = Object.keys(de).find((y) => JSON.stringify(l[i][y]) !== JSON.stringify(de[y])); if (k) throw new Problema(nome + ' ' + (l[i].nome || l[i].id) + ' mudou na loja enquanto você editava. Atualize e confira antes de guardar.', 412);
  }
  if (apagar) { if (i < 0) return nome + ' já não existe.'; const [v] = l.splice(i, 1); await this.ajustar({ [qual]: l }); return nome + ' ' + (v.nome || v.id) + ' apagado.'; }
  if (i < 0) l.push(x); else l[i] = Object.assign({}, l[i], x);
  const c = await this.ajustar({ [qual]: l }), v = c[qual].find((y) => y.id === x.id);
  if (qual === 'cupons') return falarCupom(v) + '.';
  return v.nome + ': ' + (qual === 'pacotes' ? creditos(v.creditos) + ' por ' + reais(v.valor) : v.preco ? creditos(v.preco) : 'sem custo') + (v.volta ? ', devolve ' + v.volta : '') + (v.ativo ? '' : ', desligado') + '.';
}
const ACOES = {
  // ---- compras
  async aprovar({ id }) {
    const o = await this.achar('o', id), c = await this.cliente(o.cid);
    if (o.estado === 'pago') return 'Esta compra já estava aprovada. Nada mudou.';
    if (o.estado === 'devolvido') throw new Problema('Esta compra já foi devolvida.', 409);
    const l = await this.emDia(c.id);
    o.estado = 'pago'; o.pago = this.agora();
    const cfg = await this.cfg();
    const credito = this.lancar(l, c.id, 'compra-' + o.id, { tipo: 'compra', d: o.pacote.creditos, texto: o.pacote.nome + (o.pacote.cupom ? ', com cupom' : ''), vence: this.vencimento(cfg) }), premio = await premiar(this, c, l, cfg, seloSorte(6));
    await this.gravar('o', o, Object.assign({ ['v:' + o.id]: { quando: o.pago, valor: o.pacote.valor, creditos: o.pacote.creditos } }, credito, premio.m));
    for (const [q, t] of premio.avisos) if (q.tg) await this.avisar(q.id, t);
    if (c.tg) await this.avisar(c.id, 'Pagamento confirmado: ' + creditos(o.pacote.creditos) + ' na sua página.');
    return 'Aprovado. ' + c.nome + ' recebeu ' + creditos(o.pacote.creditos) + ' e tem ' + saldoDe(l).disponivel + '.';
  },
  async negar({ id }) {
    const o = await this.achar('o', id), c = await this.cliente(o.cid);
    if (o.estado === 'pago') throw new Problema('Esta compra já foi aprovada. Para desfazer, use Devolver a compra, no Ânima.', 409);
    if (o.estado === 'negado') return 'Já estava marcada como não recebida. Nada mudou.';
    if (o.estado !== 'avisou') throw new Problema('Esta compra está ' + ESTADOS[o.estado] + '.', 409);
    o.estado = 'negado'; await this.gravar('o', o);
    if (c.tg) await this.avisar(c.id, 'O pagamento ainda não foi encontrado. Confira na sua página.');
    return 'Marquei como não recebido. ' + c.nome + ' vê isso na página e pode avisar de novo.';
  },
  async depois({ id }) {
    const o = await this.achar('o', id);
    if (o.estado !== 'avisou') return 'Esta compra está ' + ESTADOS[o.estado] + '. Nada mudou.';
    o.lembrar = this.agora() + 3 * HORA; await this.gravar('o', o);
    return 'Certo. Lembro você às ' + diaHora(o.lembrar).split(' às ')[1] + '.';
  },
  /** O dinheiro foi devolvido no banco: tira os créditos daquela compra, se ainda estiverem lá. */
  async devolverCompra({ id }) {
    const o = await this.achar('o', id), c = await this.cliente(o.cid);
    if (o.estado === 'devolvido') return 'Esta compra já estava devolvida. Nada mudou.';
    if (o.estado !== 'pago') throw new Problema('Só dá para devolver compra aprovada.', 409);
    const l = await this.emDia(c.id), n = o.pacote.creditos, tem = saldoDe(l).disponivel;
    if (tem < n) throw new Problema(c.nome + ' só tem ' + creditos(tem) + ' livres, e a compra foi de ' + n + '. Use o ajuste para tirar uma parte.', 409);
    const v = await this.st.get('v:' + o.id); o.estado = 'devolvido';
    await this.gravar('o', o, Object.assign(v ? { ['v:' + o.id]: Object.assign(v, { devolvida: true }) } : {}, this.lancar(l, c.id, 'estorno-' + o.id, { tipo: 'estorno', d: -n, texto: o.pacote.nome })));
    await devolverCupom(this, o);
    return 'Compra devolvida. Tirei ' + creditos(n) + ' de ' + c.nome + '. O dinheiro você devolve pelo banco.';
  },
  // ---- pedidos
  async aceitar({ id }) {
    const p = await this.achar('p', id), nome = await this.nomeDe(p.cid);
    if (p.estado === 'aceito') return 'Este pedido já estava aceito.';
    if (p.estado !== 'novo') throw new Problema('Este pedido está ' + ESTADOS[p.estado] + '.', 409);
    p.estado = 'aceito'; await this.gravar('p', p);
    return 'Pedido de ' + nome + ' aceito. Prazo: ' + diaHora(p.prazo) + '.';
  },
  async recusar({ id, motivo }) {
    const p = await this.achar('p', id), c = await this.cliente(p.cid);
    if (p.estado === 'recusado') return 'Este pedido já estava recusado. Nada mudou.';
    if (!this.aberta(p, 'p')) throw new Problema('Este pedido está ' + ESTADOS[p.estado] + '.', 409);
    const m = texto(motivo, 1000); if (m) p.motivo = await seloFechar(c.pub, { texto: m });
    for (const i of p.itens) await this.tirarPartes(p, i);
    p.itens = [];
    await this.devolver(p, 'recusado');
    if (c.tg) await this.avisar(c.id, 'Um pedido seu não pôde ser atendido, e os créditos voltaram. Veja na sua página.');
    return 'Pedido recusado. ' + (p.servico.preco ? creditos(p.servico.preco) + ' de volta para ' + c.nome + '.' : 'Era sem custo.');
  },
  /** A permissão de o conector publicar, uma para o Claude e outra para a Muse. resumo: o da credencial, que nasce no app. Sem ele, revoga. */
  credencial({ resumo: r }) { return this.darCredencial(r, false); },
  credencialMuse({ resumo: r }) { return this.darCredencial(r, true); },
  /** O mesmo para a caixa do Claude: números somados e áudio de resposta. */
  caixaClaude(a) { return mudarCaixaClaude(this, a); },
  /** A permissão de a caixa da Muse, no conector, ler números e relatos (ponte.mjs). */
  caixaMuse(a) { return mudarCaixa(this, a); },
  responder({ id, item, selo: s, de }) { return this.guardarTexto(id, item, s, 'app', de); },
  /** O áudio que a Muse ou o Claude mandou entra no rascunho, sem baixar e mandar de novo: sai o mesmo que a pessoa ouviu. Trocado depois, o código não bate. */
  async usarAudioMuse({ id, audio }) {
    const p = await this.achar('p', id); if (p.itens.some((i) => i.id === audio)) return 'Já estava no rascunho.';
    const a = await audioCerto(this, p, String(audio)); await this.tirarSom(p); this.itemNovo(p, a.id);
    p.itens.push(itemDoAudio(a, this.agora())); await this.gravar('p', p); await this.st.delete('ma:' + p.id); return 'O áudio ' + (a.de === 'claude' ? 'do Claude' : 'da Muse') + ' está no rascunho.';
  },
  async tirarAudioMuse({ id }) { const p = await this.achar('p', id), a = await esperaAudio(this, p); return (await largarAudio(this, p)) ? 'Apaguei o áudio ' + (a.de === 'claude' ? 'do Claude' : 'da Muse') + '.' : 'Já não estava lá.'; },
  duasPerguntas(a) { return pedirDuas(this, a); },
  anotar(a) { return anotar(this, a); },
  async tirarItem({ id, item }) {
    const p = await this.achar('p', id), i = p.itens.find((x) => x.id === item);
    if (!i) return 'Já não estava lá.';
    await this.tirarPartes(p, i); p.itens = p.itens.filter((x) => x !== i && x.de !== i.id); await this.gravar('p', p);
    return i.pub ? 'Tirei da página de consulente.' : 'Tirei do rascunho.';
  },
  async descartar({ id }) {
    const p = await this.achar('p', id), fora = p.itens.filter((i) => !i.pub);
    for (const i of fora) await this.tirarPartes(p, i);
    p.itens = p.itens.filter((i) => i.pub); await this.gravar('p', p);
    return 'Rascunho apagado.';
  },
  /** Desfaz a compra do livro: volta o preço e sai o crédito que a compra deu. As respostas continuam na página. */
  async desfazerLivro({ id }) {
    const p = await this.achar('p', id), c = await this.cliente(p.cid), n = p.servico.preco, volta = p.servico.volta || 0;
    if (!LJ_TIPOS[p.servico.tipo].direto) throw new Problema('Isto não é a compra do livro.', 409);
    if (p.estado === 'desfeito') return 'Esta compra já estava desfeita. Nada mudou.';
    const l = await this.emDia(c.id), nome = p.servico.nome; p.estado = 'desfeito';
    const m = this.lancar(l, c.id, 'devolucao-' + id, { tipo: 'devolucao', d: n, texto: nome, vence: this.vencimento(await this.cfg()) });
    if (volta) Object.assign(m, this.lancar(l, c.id, 'semvolta-' + id, { tipo: 'semvolta', d: -volta, texto: nome }));
    await this.gravar('p', p, m); await this.st.delete('g:' + id);
    if (c.tg) await this.avisar(c.id, 'A compra do seu livro foi desfeita. Veja o saldo na sua página.');
    return 'Compra do livro desfeita. ' + c.nome + ' recebeu ' + creditos(n) + ' de volta' + (volta ? ', menos ' + (volta === 1 ? 'o crédito' : 'os ' + volta) + ' que a compra deu' : '') + '. Saldo: ' + saldoDe(l).disponivel + '.';
  },
  /** Só aqui o crédito é gasto. Publicar mais coisa num pedido já publicado não cobra de novo. */
  async publicar({ id }) {
    const p = await this.achar('p', id), c = await this.cliente(p.cid), novos = p.itens.filter((i) => !i.pub);
    if (!['novo', 'aceito', 'publicado'].includes(p.estado)) throw new Problema('Este pedido está ' + ESTADOS[p.estado] + '.', 409);
    if (!novos.length) { if (p.estado === 'publicado') return 'Já estava publicado. Nada mudou.'; throw new Problema('Ainda não há resposta para publicar.', 409); }
    const som = novos.some((i) => i.som); if (som && !p.itens.some((i) => i.tipo === 'texto' && !i.de)) throw new Problema('O áudio vai junto do texto, e ainda não há texto. Escreva a resposta também.', 409);
    const cfg = await this.cfg(), t = this.agora();
    novos.forEach((i) => { i.pub = true; i.quando = t; if (i.tipo === 'arquivo' && !i.foto) i.vence = t + cfg.guardar * DIA; });
    const primeira = p.estado !== 'publicado', n = p.servico.preco;
    p.estado = 'publicado'; p.publicado = p.publicado || t;
    await this.gravar('p', p, Object.assign(primeira ? { ['g:' + p.id]: { quando: t, creditos: n } } : {}, this.lancar(await this.emDia(c.id), c.id, 'gasto-' + p.id, { tipo: 'gasto', r: -n || 0, texto: p.servico.nome })));
    if (c.tg) await this.avisar(c.id, (primeira ? 'A sua resposta chegou' + (som ? ', com um áudio' : '') : 'Há ' + (som ? 'um áudio novo' : 'algo novo') + ' numa resposta sua') + '. Abra a sua página.');
    return 'Publicado na página de ' + c.nome + '.' + (primeira && n ? ' ' + creditos(n) + ' ' + (n === 1 ? 'gasto' : 'gastos') + '.' : '');
  },
  // ---- a loja
  async config({ mudancas }) { await this.ajustar(mudancas || {}); return 'Mudei na loja.'; },
  /** Cria, muda (só o que vier) ou apaga. Compra e pedido já feitos guardam o preço que tinham. */
  async pacote({ pacote: p, apagar, de }) { return mudarLista.call(this, 'pacotes', p, apagar, 'Pacote', de); },
  async cupom({ cupom: k, apagar, de }) {
    const r = await mudarLista.call(this, 'cupons', k, apagar, 'Cupom', de);
    if (apagar) await this.apagar([...(await this.st.list({ prefix: 'u:' + k.id + ':' })).keys()]);
    return r;
  },
  relato(a) { return mudarRelato(this, a); },
  apagarRelato(a) { return apagarRelato(this, a); },
  depoimento({ id, sim }) { return decidirDepoimento(this, id, sim); },
  /** flyer: o código da sugestão da Muse que a pessoa usou agora. Guardado o serviço, a sugestão sai. */
  async servico({ servico: s, apagar, flyer, de }) { const ja = s && (await this.cfg()).servicos.find((x) => x.id === s.id); if (ja && ja.tipo === 'livro') s = Object.assign({}, s, { tipo: 'livro' }); /* o app antigo não conhece o tipo e mandaria outro */ const r = await mudarLista.call(this, 'servicos', s, apagar, 'Serviço', de); if (apagar || flyer) await tirarFlyer(this, (s || {}).id, apagar ? undefined : String(flyer)); return r; },
  async tirarFlyer({ servico, id }) { return (await tirarFlyer(this, servico, String(id))) ? 'Descartei o flyer sugerido. A página não mudou.' : 'Já não estava lá.'; },
  // ---- clientes
  async ajuste({ cliente, creditos: quanto, motivo, ref }) {
    const c = await this.cliente(cliente), n = inteiro(quanto, -LJ_MAX.creditos, LJ_MAX.creditos, 'Créditos'), l = await this.emDia(c.id);
    if (!n) throw new Problema('Diga quantos créditos.');
    if (!/^[a-z0-9-]{8,40}$/.test(ref || '')) throw new Problema('Falta o código do ajuste.');
    if (l.some((x) => x.id === 'ajuste-' + ref)) return 'Este ajuste já foi feito. Nada mudou.';
    if (saldoDe(l).disponivel + n < 0) throw new Problema(c.nome + ' só tem ' + creditos(saldoDe(l).disponivel) + '.', 409);
    await this.por(this.lancar(l, c.id, 'ajuste-' + ref, { tipo: n > 0 ? 'cortesia' : 'ajuste', d: n, texto: texto(motivo, 120), vence: n > 0 ? this.vencimento(await this.cfg()) : undefined }));
    if (c.tg && n > 0) await this.avisar(c.id, 'Você ganhou ' + creditos(n) + ' de cortesia.');
    return (n > 0 ? 'Dei ' + creditos(n) + ' a ' : 'Tirei ' + creditos(-n) + ' de ') + c.nome + '. Saldo: ' + saldoDe(l).disponivel + '.';
  },
  async bloquear({ cliente, sim }) { const c = await this.cliente(cliente); c.bloqueado = !!sim; await this.st.put('c:' + c.id, c); return c.nome + (sim ? ': compras e pedidos bloqueados. A página continua abrindo.' : ': liberado.'); },
  async renomear({ cliente, nome }) { const c = await this.cliente(cliente); c.nome = nomePessoa(nome); await this.st.put('c:' + c.id, c); return 'Agora é ' + c.nome + '.'; },
  async criarCliente({ corpo }) { const c = await this.clienteNovo(corpo || {}, null); return { texto: 'Página criada para ' + c.nome + '.', cliente: c.id }; },
  async trocarLink({ cliente, corpo }) { const c = await this.cliente(cliente); await this.trocarLink(c, corpo || {}); return 'Link novo pronto. O antigo não abre mais.'; },
  async revogar({ cliente }) { const c = await this.cliente(cliente); if (c.a) { await this.st.delete(c.a); c.a = ''; await this.st.put('c:' + c.id, c); } return 'O link de ' + c.nome + ' não abre mais. Para dar outro, use Link novo, no Ânima.'; },
  async apagarCliente({ cliente }) { const c = await this.cliente(cliente); await this.apagarCliente(c); return 'Apaguei tudo de ' + c.nome + ' na loja. No Ânima, a ficha continua até você apagar lá.'; }
};
