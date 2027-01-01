// Ânima: a cópia da loja para o aparelho ou o computador, a cópia semanal e a restauração, no mesmo servidor ou em outro. Servidor: loja/copia.mjs.
//
// O arquivo (.anima): 'ANIMALOJA1\n' + tamanho (4 bytes) + cabeçalho em JSON + partes. Cada parte: tipo (1), tamanho (4), conteúdo em AES-GCM.
//   A chave do conteúdo é sorteada a cada cópia e vai no cabeçalho, fechada para a chave da cópia. A particular dessa vai trancada com a senha.
//   Assim a cópia semanal sai sozinha, sem pedir a senha, e só a senha abre o arquivo.
//   Tipos: 1 dados (JSON), 2 pedaço de arquivo, 3 fim, com a contagem. O número da parte entra na cifra: não dá para tirar nem trocar uma.
//   Leva a chave que abre as perguntas de consulentes. Não leva o token do bot nem a chave deste aparelho.
// Conferir: antes de guardar, o app lê de volta o arquivo inteiro, abre, conta e tenta ler os pedidos em aberto.
'use strict';

const LCP = 'anima.lojaCopia', LCP_MARCA = 'ANIMALOJA1\n', LCP_SEMANA = 7 * 864e5; // LCP fica fora da cópia de segurança do Ânima (copia.js, anima.loja...)
const LCP_CONTA = ['c', 'a', 'n', 'l', 'o', 'p', 'x', 'i', 'u', 'd', 'r', 'g', 'v', 'img', 'imq', 'imp'];
const lcp = { indo: false };
const lcpCfg = () => guardado(LCP, null) || {};
const lcpPor = (o) => guardar(LCP, Object.assign(lcpCfg(), o));

// no navegador (testes), o arquivo fica na memória
if (!A.lojaCopiaComecar && window.__teste) {
  const m = window.__teste.lojaCopia = { partes: [], tudo: null, nome: '' };
  const junto = () => { const n = m.partes.reduce((s, p) => s + p.length, 0), t = new Uint8Array(n); let i = 0; m.partes.forEach((p) => { t.set(p, i); i += p.length; }); return t; };
  Object.assign(A, {
    lojaCopiaComecar: (nome) => { m.partes = []; m.nome = nome; return true; }, lojaCopiaParte: (b) => { m.partes.push(cofreDeB64(b)); return true; },
    lojaCopiaLer: (pos, n) => { const t = m.lendo || (m.lendo = junto()); return cofreB64(t.subarray(pos, pos + n)); },
    lojaCopiaFim: (acao) => { m.tudo = acao === 'desistir' ? null : m.lendo || junto(); m.lendo = null; m.partes = []; if (acao !== 'desistir') setTimeout(() => window.lojaCopiaPronta(true, 'Guardei ' + m.nome + ' na pasta Download.'), 20); }
  });
}
window.lojaCopiaPronta = (ok, msg) => { const f = lcp.pronta; lcp.pronta = null; if (f) f(ok, msg); };

// ---------------------------------------------------------------- escrever e ler o arquivo
const lcpN4 = (n) => { const b = new Uint8Array(4); new DataView(b.buffer).setUint32(0, n); return b; };
const lcpJunta = (...l) => { const t = new Uint8Array(l.reduce((s, x) => s + x.length, 0)); let i = 0; l.forEach((x) => { t.set(x, i); i += x.length; }); return t; };
const lcpIv = (tipo, n) => { const b = new Uint8Array(12); b[0] = tipo; new DataView(b.buffer).setUint32(8, n); return b; };
const lcpChave = (k) => crypto.subtle.importKey('raw', cofreDeB64(k), 'AES-GCM', false, ['encrypt', 'decrypt']);
const lcpTexto = (o) => new TextEncoder().encode(JSON.stringify(o));
const lcpDe = (b) => JSON.parse(new TextDecoder().decode(b));

/** ler(pos, n): bytes. cada(tipo, dados): na ordem. Falha se faltar um pedaço, se algo foi mexido ou se o arquivo acabar antes do fim. */
async function lcpAbrirArquivo(ler, tam, chaveDe, cada, andou) {
  const m = LCP_MARCA.length, ini = await ler(0, m + 4); if (ini.length < m + 4 || new TextDecoder().decode(ini.subarray(0, m)) !== LCP_MARCA) throw new Error('Este arquivo não é uma cópia da loja do Ânima.');
  const nc = new DataView(ini.buffer, ini.byteOffset + m).getUint32(0); if (nc > 20000) throw new Error('O começo do arquivo está estragado.');
  let cab; try { cab = lcpDe(await ler(m + 4, nc)); } catch (e) { throw new Error('O começo do arquivo está estragado.'); }
  if (cab.v !== 1) throw new Error('Esta cópia é de uma versão mais nova do Ânima. Atualize e tente de novo.');
  const k = await lcpChave(await chaveDe(cab)); let pos = m + 4 + nc, n = 0, fim = false;
  while (!fim) {
    const h = await ler(pos, 5); if (h.length < 5) throw new Error('O arquivo está cortado: falta o fim.');
    const t = new DataView(h.buffer, h.byteOffset + 1).getUint32(0); if (t > 40000000) throw new Error('O arquivo está estragado.');
    const c = await ler(pos + 5, t); if (c.length < t) throw new Error('O arquivo está cortado: falta o fim.');
    let d; try { d = new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: lcpIv(h[0], n) }, k, c)); } catch (e) { throw new Error('O arquivo está estragado: um pedaço não abre.'); }
    pos += 5 + t; n++; fim = h[0] === 3; await cada(h[0], h[0] === 2 ? d : lcpDe(d)); if (andou) andou(pos / tam);
  }
  return cab;
}
const lcpPedaco = (d) => { const n = d[0]; return { chave: new TextDecoder().decode(d.subarray(1, 1 + n)), bytes: d.subarray(1 + n) }; };

/** Lê o que chega e confere: contagem, dono de cada coisa, pedaços de cada arquivo e se a chave abre os pedidos em aberto. */
function lcpConferente() {
  const total = {}, clientes = new Set(), pedidos = [], donos = [], chegou = new Map(); let ini = null, fim = null;
  return {
    async por(tipo, d) {
      if (tipo === 1 && d.info) { ini = d; return; }
      if (tipo === 1) d.itens.forEach(([k, v]) => { const i = k.indexOf(':'); if (i < 0) return; const t = k.slice(0, i); total[t] = (total[t] || 0) + 1; if (t === 'c') clientes.add(v.id); if ('lopdr'.includes(t)) donos.push(k.split(':')[1]); if (t === 'p') pedidos.push(v); });
      if (tipo === 2) { const p = lcpPedaco(d), c = p.chave.slice(0, p.chave.lastIndexOf(':')); chegou.set(c, (chegou.get(c) || 0) + p.bytes.length); }
      if (tipo === 3) fim = d;
    },
    async fechar() {
      if (!ini || !fim) throw new Error('A cópia veio sem o começo ou sem o fim.');
      if (LCP_CONTA.some((t) => (total[t] || 0) !== (fim.total[t] || 0))) throw new Error('A cópia não tem tudo o que devia.');
      if (donos.some((c) => !clientes.has(c))) throw new Error('A cópia tem algo de uma pessoa que não está nela.');
      let faltam = 0; pedidos.forEach((p) => p.itens.concat(p.audio || []).forEach((i) => { if (i.tipo === 'arquivo' && !i.foi && chegou.get('f:' + p.cid + ':' + p.id + ':' + i.id) !== i.tam) faltam++; }));
      if (faltam !== fim.faltam) throw new Error('Um arquivo da cópia está incompleto.');
      const meus = pedidos.filter((p) => p.dono === ini.chave.pub && ['novo', 'aceito'].includes(p.estado)).slice(0, 20);
      for (const p of meus) { try { await seloAbrir(ini.chave.priv, p.cif); } catch (e) { throw new Error('A chave da cópia não abre as perguntas dos pedidos.'); } }
      return { ini, fim, clientes: clientes.size, pedidos: pedidos.length, faltam };
    }
  };
}

// ---------------------------------------------------------------- fazer
async function lcpBuscarDados() {
  for (let vez = 0; vez < 4; vez++) {
    const itens = []; let de = '', marca = '', mudou = false;
    do { const r = await ljPedir('GET', '/copia' + (de ? '?de=' + encodeURIComponent(de) : '')); if (marca && r.marca !== marca) { mudou = true; break; } marca = r.marca; itens.push(...r.itens); de = r.proximo; } while (de);
    if (!mudou) return itens;
  }
  throw new Error('A loja está mudando agora. Tente daqui a alguns minutos.');
}
/** acao: 'guardar', 'mandar' ou 'semanal'. Devolve o que há na cópia. */
async function lcpFazer(acao, dizer) {
  const eu = ljEu(), cfg = lcpCfg(); if (!eu) throw new Error('A loja está desligada neste aparelho.'); if (!cfg.pub) throw new Error('Crie antes a senha da cópia.');
  if (lcp.indo) throw new Error('Já há uma cópia andando.'); lcp.indo = true;
  let comecou = false;
  try {
    if (!lj.dados) lj.dados = await ljPedir('GET', '');
    const itens = await lcpBuscarDados(), total = {}, chaves = []; itens.forEach(([k]) => { const i = k.indexOf(':'); if (i > 0) { const t = k.slice(0, i); total[t] = (total[t] || 0) + 1; } });
    const comArquivos = cfg.arquivos !== false; itens.forEach(([k, v]) => { if (k.startsWith('p:')) v.itens.concat(v.audio || []).forEach((i) => { if (i.tipo === 'arquivo' && !i.foi) chaves.push(Array.from({ length: i.partes }, (_, n) => 'f:' + v.cid + ':' + v.id + ':' + i.id + ':' + n)); }); });
    const quando = Date.now(), k = cofreB64(crypto.getRandomValues(new Uint8Array(32))), kk = await lcpChave(k); let n = 0;
    const por = async (b) => { if (!(await A.lojaCopiaParte(cofreB64(b)))) throw new Error('Não consegui gravar o arquivo. Confira o espaço livre.'); };
    const parte = async (tipo, d) => { const c = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv: lcpIv(tipo, n++) }, kk, d)); await por(lcpJunta(new Uint8Array([tipo]), lcpN4(c.length), c)); tam += 5 + c.length; };
    const dia = isoDoDia(quando), cab = lcpTexto({ formato: 'anima-loja', v: 1, quando, sal: cfg.sal, priv: cfg.priv, selo: await seloFechar(cfg.pub, { k }) });
    if (!A.lojaCopiaComecar('Loja do Ânima ' + (acao === 'semanal' ? 'semanal ' : '') + dia + '.anima')) throw new Error('Não consegui criar o arquivo.'); comecou = true;
    let tam = LCP_MARCA.length + 4 + cab.length; await por(lcpJunta(new TextEncoder().encode(LCP_MARCA), lcpN4(cab.length), cab));
    await parte(1, lcpTexto({ info: { quando, url: SERVIDOR_LOJA, bot: lj.dados.bot, nome: lj.dados.config.nome }, chave: { pub: eu.pub, priv: eu.priv }, fichas: guardado(LJ_FICHAS, {}) }));
    for (let i = 0; i < itens.length;) { const l = []; let s = 0; while (i < itens.length && s < 1500000 && l.length < 400) { s += JSON.stringify(itens[i][1]).length; l.push(itens[i++]); } await parte(1, lcpTexto({ itens: l })); }
    let faltam = 0, feitos = 0;
    for (const l of chaves) {
      if (!comArquivos) { faltam++; continue; }
      try { for (const c of l) await parte(2, lcpJunta(new Uint8Array([c.length]), new TextEncoder().encode(c), await ljPedir('GET', '/copia/parte/' + encodeURIComponent(c)))); } catch (e) { if (e.status !== 404) throw e; faltam++; } // venceu no meio
      if (dizer && ++feitos % 20 === 0) dizer(feitos + ' de ' + chaves.length + ' arquivos.');
    }
    await parte(3, lcpTexto({ total, faltam }));
    // a prova: lê de volta o que foi gravado
    if (dizer) dizer('Conferindo a cópia.');
    const conf = lcpConferente(); await lcpAbrirArquivo(async (p, q) => { const l = []; for (let i = 0; i < q; i += 1048576) { const b = cofreDeB64((await A.lojaCopiaLer(p + i, Math.min(1048576, q - i))) || ''); l.push(b); if (!b.length) break; } return lcpJunta(...l); }, tam, async () => k, conf.por);
    const r = await conf.fechar();
    const [ok, msg] = await new Promise((f) => { lcp.pronta = (...a) => f(a); A.lojaCopiaFim(acao); }); comecou = false;
    if (!ok) throw new Error(msg || 'o arquivo não foi guardado');
    lcpPor({ ultima: quando, clientes: r.clientes, pedidos: r.pedidos, erro: '' });
    return Object.assign(r, { msg, tam });
  } finally { lcp.indo = false; if (comecou) A.lojaCopiaFim('desistir'); }
}
const lcpFala = (r) => 'Cópia da loja feita e conferida: ' + csPlural(r.clientes, 'consulente', 'consulentes') + ' e ' + csPlural(r.pedidos, 'pedido', 'pedidos') + '.' + (r.faltam ? ' ' + csPlural(r.faltam, 'arquivo ficou', 'arquivos ficaram') + ' de fora.' : '');

/** A senha tranca a chave da cópia. Trocar vale para as próximas: as antigas abrem com a senha antiga. */
async function lcpSenha() {
  const s = await perguntar('Crie a senha da cópia da loja, com pelo menos ' + COFRE_MINIMO + ' letras e números. Sem ela ninguém abre o arquivo, nem você. Anote num lugar seguro.', { campo: true, rotulo: 'Senha da cópia', sim: 'Continuar' }); if (s === null) return false;
  if (!cofreSenhaServe(s)) throw new Error('A senha precisa de pelo menos ' + COFRE_MINIMO + ' letras e números.');
  const s2 = await perguntar('Escreva a senha de novo, para conferir.', { campo: true, rotulo: 'A mesma senha', sim: 'Guardar' }); if (s2 === null) return false;
  if (cofreNormal(s) !== cofreNormal(s2)) throw new Error('As duas não são iguais. Nada mudou.');
  const par = await seloPar(), sal = cofreSal(), priv = await cofreCifrar(await cofreDerivar(s, sal), par.priv);
  lcpPor({ pub: par.pub, sal, priv, desde: Date.now() }); return true;
}

// ---------------------------------------------------------------- restaurar
async function lcpRestaurar(arq) {
  if (lcp.indo) throw new Error('Já há uma cópia andando.');
  const ler = async (p, n) => new Uint8Array(await arq.slice(p, p + n).arrayBuffer()), m = LCP_MARCA.length; let k = '';
  const comSenha = async (cab) => {
    if (k) return k;
    for (let q = 'Escreva a senha desta cópia, feita em ' + csData(cab.quando) + '.'; ;) {
      const s = await perguntar(q, { campo: true, rotulo: 'Senha da cópia', sim: 'Abrir' }); if (s === null) throw Object.assign(new Error('Nada mudou.'), { calmo: true });
      falar('Abrindo.'); try { k = (await seloAbrir(await cofreDecifrar(await cofreDerivar(s, cab.sal), cab.priv), cab.selo)).k; return k; } catch (e) { q = 'Essa não é a senha desta cópia. Tente de novo.'; }
    }
  };
  if (arq.size < m + 4) throw new Error('Este arquivo não é uma cópia da loja do Ânima.');
  lcp.indo = true;
  try {
    // primeiro a prova inteira, sem tocar em nada
    const conf = lcpConferente(); await lcpAbrirArquivo(ler, arq.size, comSenha, conf.por); const r = await conf.fechar(), i = r.ini.info, eu = guardado(LJ_CHAVE, null);
    if (!eu || !eu.ligada) throw new Error('A cópia está boa: ' + csPlural(r.clientes, 'consulente', 'consulentes') + ' e ' + csPlural(r.pedidos, 'pedido', 'pedidos') + '. Para pôr num servidor, ligue antes a loja dele, na tela Loja, com o token do bot.');
    const outro = i.url !== SERVIDOR_LOJA;
    if (!(await perguntar('A cópia está inteira: loja ' + i.nome + ', de ' + csData(i.quando) + ', com ' + csPlural(r.clientes, 'consulente', 'consulentes') + ' e ' + csPlural(r.pedidos, 'pedido', 'pedidos') + '. Pôr tudo no servidor ' + SERVIDOR_LOJA.replace(/^https?:\/\//, '') + '? Ele fica fora do ar até terminar.' + (outro ? ' O endereço é outro: os links que consulentes já têm só funcionam aqui se o domínio for o mesmo. Se não for, crie um link novo para cada um.' : ''), { sim: 'Restaurar' }))) return;
    falar('Restaurando. Não feche o Ânima.');
    await ljPedir('POST', '/copia/comecar', { pub: r.ini.chave.pub, bot: i.bot }); let dito = 0;
    await lcpAbrirArquivo(ler, arq.size, comSenha, async (tipo, d) => {
      if (tipo === 1 && d.itens) await ljPedir('PUT', '/copia/itens', { itens: d.itens });
      if (tipo === 2) { const p = lcpPedaco(d); await ljPedir('PUT', '/copia/parte/' + encodeURIComponent(p.chave), new Uint8Array(p.bytes)); }
    }, (f) => { const q = Math.floor(f * 4); if (q > dito && q < 4) { dito = q; falar(q * 25 + ' por cento.'); } });
    // a chave entra antes de a loja abrir: se cair aqui, repetir a restauração resolve
    guardar(LJ_CHAVE, Object.assign({}, eu, r.ini.chave));
    const f = await ljPedir('POST', '/copia/terminar', { total: r.fim.total });
    const ids = new Set(consulentes.map((c) => c.id)), fichas = guardado(LJ_FICHAS, {}); Object.entries(r.ini.fichas || {}).forEach(([c, x]) => { if (!fichas[c] && x && (x.perfil !== perfilId || ids.has(x.ficha))) fichas[c] = x; }); guardar(LJ_FICHAS, fichas);
    Object.assign(lj, { abertos: new Map(), refs: {} }); await ljAtualizar(); lcpMostrar();
    falar('Loja restaurada, com ' + csPlural(f.clientes, 'consulente', 'consulentes') + '.' + (f.semArquivo ? ' ' + csPlural(f.semArquivo, 'arquivo antigo não estava', 'arquivos antigos não estavam') + ' na cópia.' : '') + (f.outroBot ? ' O bot é outro: quem recebia avisos no Telegram precisa ligar de novo.' : ''), true);
  } finally { lcp.indo = false; }
}

// ---------------------------------------------------------------- a tela
function lcpMostrar() {
  const c = lcpCfg(), eu = ljEu();
  $('lcp-estado').textContent = (!c.ultima ? 'Nenhuma cópia feita neste aparelho.' : 'Última cópia em ' + ljQuando(c.ultima) + ', com ' + csPlural(c.clientes, 'consulente', 'consulentes') + ' e ' + csPlural(c.pedidos, 'pedido', 'pedidos') + '. Conferida.') + (c.erro ? ' A última tentativa sozinha falhou: ' + c.erro : '');
  $('lcp-senha').textContent = c.pub ? 'Trocar a senha da cópia' : 'Criar a senha da cópia';
  ['lcp-guardar', 'lcp-mandar', 'lcp-senha', 'lcp-auto-cx', 'lcp-arquivos-cx'].forEach((i) => { $(i).hidden = !eu; }); if (A.pc) $('lcp-mandar').hidden = true;
  if (A.lojaCopiaSemSozinha) $('lcp-auto-cx').hidden = true;
  $('lcp-auto').checked = !!c.auto; $('lcp-arquivos').checked = c.arquivos !== false;
}
PREPARAR['loja-copia'] = lcpMostrar;
$('lj-ir-copia').onclick = $('lj-ir-copia-2').onclick = () => ir('loja-copia');
const lcpBotao = (id, f) => { $(id).onclick = async (ev) => { const b = ev.currentTarget; if (b.getAttribute('aria-disabled') === 'true') return; b.setAttribute('aria-disabled', 'true'); try { await f(); } catch (e) { falar(e.message || 'Algo falhou.', true); } finally { b.removeAttribute('aria-disabled'); lcpMostrar(); } }; };
['guardar', 'mandar'].forEach((q) => lcpBotao('lcp-' + q, async () => { if (!lcpCfg().pub && !(await lcpSenha())) return; falar('Fazendo a cópia da loja. Pode demorar.'); const r = await lcpFazer(q, falar); falar(lcpFala(r) + ' ' + r.msg, true); }));
lcpBotao('lcp-senha', async () => { if (await lcpSenha()) falar('Senha guardada. Vale para as próximas cópias.'); });
$('lcp-auto').onchange = async () => { const q = $('lcp-auto'); try { if (q.checked && !lcpCfg().pub && !(await lcpSenha())) q.checked = false; } catch (e) { q.checked = false; falar(e.message, true); } lcpPor({ auto: q.checked }); lcpMostrar(); falar(q.checked ? 'Cópia semanal ligada.' : 'Cópia semanal desligada.'); };
$('lcp-arquivos').onchange = () => lcpPor({ arquivos: $('lcp-arquivos').checked });
$('lcp-restaurar').onclick = async () => { $('lcp-arquivo').value = ''; $('lcp-arquivo').click(); };
$('lcp-arquivo').onchange = async () => { const f = $('lcp-arquivo').files[0]; if (!f) return; falar('Abrindo a cópia.'); try { await lcpRestaurar(f); } catch (e) { falar(e.message || 'Não consegui abrir.', !e.calmo); } };
lcpBotao('lcp-desistir', async () => { if (!(await perguntar('Desistir da restauração? O que entrou no servidor sai, e a loja volta vazia.', { sim: 'Desistir' }))) return; await ljPedir('POST', '/copia/desistir', {}); await ljAtualizar().catch(() => {}); falar('Restauração desfeita.'); });

/** Uma vez por semana, com o app aberto. Pelos dados do celular, só se for pequena. */
async function lcpSemanal() {
  const c = lcpCfg(); if (!c.auto || !c.pub || !ljEu() || A.lojaCopiaSemSozinha || window.__lojaParada || !navigator.onLine || Date.now() - (c.ultima || 0) < LCP_SEMANA || Date.now() - (c.tentou || 0) < 6 * 36e5) return;
  try {
    lcpPor({ tentou: Date.now() }); if (!lj.dados) lj.dados = await ljPedir('GET', ''); if (navigator.connection && navigator.connection.type === 'cellular' && c.arquivos !== false && lj.dados.cota > 20 * 1048576) return;
    const r = await lcpFazer('semanal'); falar(lcpFala(r).replace('Cópia da loja feita', 'Cópia semanal da loja feita'));
  } catch (e) { lcpPor({ erro: e.message }); falar('A cópia semanal da loja não saiu: ' + e.message); }
}
setTimeout(lcpSemanal, 20000);
