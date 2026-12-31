// Ânima: ler um pacote que veio de fora (um .zip ou fotos soltas) e dizer que baralho ou mesa radiônica há nele. Só contas, sem tela.
// O mesmo código roda no app (conector-importar.js) e no servidor (conector/importar.mjs, por preparar.js): lá ele só olha a lista e avisa cedo; quem abre e decide é o app.
// O pacote pode ser de qualquer pessoa. Por isso:
//   Nome de arquivo nunca vira caminho: serve só para achar a foto de cada carta.
//   Há limite de itens, de tamanho aberto e de cada arquivo, contado no que sai de verdade, e não no que o zip diz.
//   O tipo da imagem é o que está nos primeiros bytes. Só jpg, png e webp. O app ainda redesenha cada foto antes de guardar.
//   Só entram os campos conhecidos, em texto simples e cortados no tamanho.
'use strict';

const PAC_MB = 1024 * 1024;
const PAC_MAX = { pacote: 60 * PAC_MB, imagem: 12 * PAC_MB, json: 30 * PAC_MB, aberto: 300 * PAC_MB, itens: 5000, cartas: 200, nome: 200, texto: 4000, pontos: 60e6 };
const PAC_ESTRAGADO = 'o arquivo zip está estragado ou incompleto';
const PAC_IMAGEM = /\.(jpe?g|png|webp)$/i;

/** 'jpg', 'png', 'webp', 'zip' ou '', pelos primeiros bytes. */
function pacTipo(u) {
  const e = (i, ...b) => b.every((x, k) => u[i + k] === x);
  return e(0, 0xff, 0xd8, 0xff) ? 'jpg' : e(0, 0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a) ? 'png' : e(0, 0x52, 0x49, 0x46, 0x46) && e(8, 0x57, 0x45, 0x42, 0x50) ? 'webp' : e(0, 0x50, 0x4b, 3, 4) ? 'zip' : '';
}
const pacBase = (n) => String(n || '').replace(/\\/g, '/').split('/').pop();
/** O nome como se compara: sem pasta, sem final, sem acento, sem maiúscula. */
const pacChave = (n) => pacBase(n).replace(PAC_IMAGEM, '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
const pacLimpar = (v, max) => (typeof v === 'string' || typeof v === 'number' ? String(v).replace(/\r\n?/g, '\n').replace(/[\u0000-\u0009\u000B-\u001F\u007F\u200E\u200F\u202A-\u202E\u2066-\u2069]/g, ' ').trim().slice(0, max) : '');
const pacConta = (n, um, varios) => n + ' ' + (n === 1 ? um : varios);

// ---------------------------------------------------------------- o zip
const PAC_CRC = new Uint32Array(256).map((_, i) => { for (let k = 0; k < 8; k++) i = i & 1 ? (i >>> 1) ^ 0xEDB88320 : i >>> 1; return i >>> 0; });
function pacCrc(u) { let c = 0xFFFFFFFF; for (let i = 0; i < u.length; i++) c = PAC_CRC[(c ^ u[i]) & 255] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; }
/** Abre o que foi comprimido, e para se sair mais do que o zip dizia. */
async function pacInflar(bruto, tam) {
  let d; try { d = new DecompressionStream('deflate-raw'); } catch (e) { throw new Error('este aparelho precisa de um sistema mais novo para abrir este zip'); }
  const w = d.writable.getWriter(), r = d.readable.getReader(), u = new Uint8Array(tam); let q = 0;
  w.write(bruto).catch(() => {}); w.close().catch(() => {});
  try { for (;;) { const { done, value } = await r.read(); if (done) break; if (q + value.length > tam) throw new Error(); u.set(value, q); q += value.length; } } catch (e) { r.cancel().catch(() => {}); throw new Error(PAC_ESTRAGADO); }
  if (q !== tam) throw new Error(PAC_ESTRAGADO);
  return u;
}
/** ler(de, ate) devolve os bytes desse trecho. → [{ nome, tam, abrir(max) }], sem pastas nem sobras de sistema. */
async function pacZip(ler, tamanho) {
  const ini = Math.max(0, tamanho - 65557), vista = (u) => new DataView(u.buffer, u.byteOffset, u.byteLength), rabo = vista(await ler(ini, tamanho)); let e = rabo.byteLength - 22, resta = PAC_MAX.aberto;
  while (e >= 0 && rabo.getUint32(e, true) !== 0x06054b50) e--;
  if (e < 0) throw new Error(PAC_ESTRAGADO);
  const quantos = rabo.getUint16(e + 10, true), tamC = rabo.getUint32(e + 12, true), posC = rabo.getUint32(e + 16, true), lista = [];
  if (quantos > PAC_MAX.itens) throw new Error('o zip tem itens demais. O limite é ' + PAC_MAX.itens);
  if (posC + tamC > tamanho) throw new Error(PAC_ESTRAGADO);
  const centro = await ler(posC, posC + tamC), c = vista(centro);
  try {
    for (let i = 0, k = 0; k < quantos; k++) {
      if (c.getUint32(i, true) !== 0x02014b50) throw new Error(PAC_ESTRAGADO);
      const senha = c.getUint16(i + 8, true) & 1, jeito = c.getUint16(i + 10, true), soma = c.getUint32(i + 16, true), comp = c.getUint32(i + 20, true), tam = c.getUint32(i + 24, true), nn = c.getUint16(i + 28, true), pos = c.getUint32(i + 42, true);
      const nome = new TextDecoder().decode(centro.subarray(i + 46, i + 46 + nn)).replace(/\\/g, '/');
      i += 46 + nn + c.getUint16(i + 30, true) + c.getUint16(i + 32, true);
      if (nome.endsWith('/') || /(^|\/)(__MACOSX\/|\.[^./])|-orig\.jpg$/i.test(nome)) continue; // -orig: a foto antes do corte, que o app exporta de versões antigas
      if (senha) throw new Error('o zip está protegido por senha. Mande sem senha');
      lista.push({ nome, tam, abrir: async (max) => {
        if (tam > max) throw new Error(pacBase(nome) + ' passa de ' + Math.round(max / PAC_MB) + ' megabytes');
        if (tam > resta) throw new Error('o zip, aberto, passa de ' + PAC_MAX.aberto / PAC_MB + ' megabytes');
        resta -= tam;
        if (pos + 30 > tamanho) throw new Error(PAC_ESTRAGADO);
        const h = vista(await ler(pos, pos + 30)), de = pos + 30 + h.getUint16(26, true) + h.getUint16(28, true);
        if (h.getUint32(0, true) !== 0x04034b50 || de + comp > tamanho || (jeito !== 0 && jeito !== 8) || (jeito === 0 && comp !== tam)) throw new Error(PAC_ESTRAGADO);
        const bruto = await ler(de, de + comp), u = jeito ? await pacInflar(bruto, tam) : bruto;
        if (pacCrc(u) !== soma) throw new Error(PAC_ESTRAGADO);
        return u;
      } });
    }
  } catch (x) { throw x instanceof RangeError ? new Error(PAC_ESTRAGADO) : x; }
  return lista;
}

// ---------------------------------------------------------------- a imagem escrita dentro do mesa.json
/** Tira do mesa.json as imagens embutidas (data:image/...;base64,...). Devolve { texto, imagens: [{ nome, b64 }] }, com o nome no lugar do conteúdo. usados = nomes que já vieram.
 *  Sem nada embutido, ou com o texto estragado, ele volta igual, e validar (mesa-rad-dados.js) diz o motivo. */
function pacSepararEmbutidas(texto, usados) {
  const igual = { texto, imagens: [] }, objeto = (x) => !!x && typeof x === 'object' && !Array.isArray(x);
  let o;
  try { o = JSON.parse(texto.replace(/^\uFEFF/, '')); } catch (e) { return igual; }
  if (!objeto(o) || o.formato !== 'anima-mesa-radionica') return igual;
  const nomes = new Set((usados || []).map((n) => n.replace(/\.\w+$/, ''))), feitas = new Map(), imagens = [];
  const tirar = (x) => {
    if (!objeto(x) || typeof x.imagem !== 'string' || x.imagem.length < 64) return;
    let nome = feitas.get(x.imagem);
    if (!nome) {
      const b64 = pacB64(x.imagem), tipo = b64.startsWith('/9j/') ? 'jpg' : b64.startsWith('iVBORw0KGgo') ? 'png' : b64.startsWith('UklGR') ? 'webp' : ''; // o começo do arquivo diz o tipo
      if (!tipo || !/^[A-Za-z0-9+/]+={0,2}$/.test(b64)) return;
      let n = 1; while (nomes.has('embutida-' + n)) n++;
      nomes.add('embutida-' + n); nome = 'embutida-' + n + '.' + tipo;
      feitas.set(x.imagem, nome); imagens.push({ nome, b64 });
    }
    x.imagem = nome;
  };
  pacQuadros(o).forEach(tirar);
  return imagens.length ? { texto: JSON.stringify(o), imagens } : igual;
}
const pacB64 = (t) => t.replace(/^\s*data:[^,]{0,100};base64,/i, '').replace(/\s+/g, '');
/** Tudo o que pode ter imagem numa mesa ainda não conferida. */
function pacQuadros(o) { const l = (v) => (Array.isArray(v) ? v : []); return [o.desenho, o.foto].concat(...l(o.movimentos).map((m) => l(m && m.cartas))).filter((x) => x && typeof x === 'object'); }

// ---------------------------------------------------------------- o que há no pacote
/** Um baralho escrito por qualquer pessoa: os nomes de campo mais comuns servem. foto: o nome do arquivo, ou a imagem embutida; certa: se foi dita, e não adivinhada pelo id. */
function pacBaralho(o) {
  const l = Array.isArray(o) ? o : o && [o.cartas, o.cards].find(Array.isArray), de = (x, ...n) => n.map((k) => x[k]).find((v) => v !== undefined && v !== null && v !== '');
  if (!l || !l.length) throw new Error('o baralho veio sem a lista de cartas');
  if (l.length > PAC_MAX.cartas) throw new Error('o baralho tem ' + l.length + ' cartas. O limite é ' + PAC_MAX.cartas);
  return { nome: Array.isArray(o) ? '' : pacLimpar(de(o, 'nome', 'name', 'titulo'), 120), cartas: l.map((c, i) => {
    const x = c && typeof c === 'object' ? c : { nome: c }, nome = pacLimpar(de(x, 'nome', 'name', 'titulo'), PAC_MAX.nome), foto = de(x, 'foto', 'imagem', 'image', 'arquivo');
    if (!nome) throw new Error('a carta ' + (i + 1) + ' está sem nome');
    return { nome, descricao: pacLimpar(de(x, 'descricao', 'significado', 'description', 'meaning'), PAC_MAX.texto), foto: typeof foto === 'string' ? foto : typeof x.id === 'string' ? x.id : '', certa: typeof foto === 'string' };
  }) };
}
/**
 * itens: [{ nome, ... }], tudo o que veio, já fora do zip. lerJson(item): o texto dele, ou null se não dá para ler aqui. dito: { nome, cartas } ou { nome, mesa }, o que a pessoa ou o assistente escreveu por fora, e que vale mais.
 * Devolve { tipo, nome, cartas: [{ nome, descricao, item, b64 }], mesa, imagem(nome) → { item } ou { b64 }, com, faltam, sobram, avisos, incerto }. Lança o motivo se não há o que importar.
 */
async function pacPlano(itens, lerJson, dito, validarMesa) {
  dito = dito || {};
  const imagens = itens.filter((i) => PAC_IMAGEM.test(i.nome)), avisos = [], achados = new Map(), usadas = new Set(), faltam = [], inteiro = (n) => String(n).replace(/\\/g, '/').replace(/^\.?\//, '').toLowerCase();
  imagens.forEach((i) => { const c = pacChave(i.nome); if (!achados.has(c)) achados.set(c, i); else achados.set(c, Object.assign({}, achados.get(c), { dupla: true })); });
  const achar = (n) => { const x = imagens.find((i) => inteiro(i.nome) === inteiro(n)) || achados.get(pacChave(n)); if (x && x.dupla) avisos.push('Há mais de uma foto com o nome ' + pacBase(n) + ': usei a primeira.'); if (x) usadas.add(x.nome); return x || null; };
  const chamado = (n) => itens.filter((i) => pacBase(i.nome).toLowerCase() === n), so = (l, o) => { if (l.length > 1) throw new Error('o arquivo tem mais de um ' + o + '. Mande um de cada vez'); return l[0]; };
  let baralho = null, mesa = null;
  if (dito.mesa) mesa = typeof dito.mesa === 'string' ? dito.mesa : JSON.stringify(dito.mesa);
  else if (dito.cartas) baralho = pacBaralho(dito);
  else {
    if (chamado('copia-anima.json').length) throw new Error('este arquivo é uma cópia de segurança do Ânima. Ela só se restaura no próprio aplicativo, em Perfil e ajustes, Segurança e cópias');
    if (chamado('perfil.json').length) throw new Error('este arquivo é um perfil do Ânima, e não um oráculo. Ele se importa no próprio aplicativo');
    const b = so(chamado('baralho.json'), 'baralho'), m = so(chamado('mesa.json'), 'mesa.json'), outros = itens.filter((i) => /\.json$/i.test(i.nome));
    if (b && m) throw new Error('o arquivo tem um baralho e uma mesa. Mande um de cada vez');
    const item = b || m || (outros.length === 1 ? outros[0] : null), t = item ? await lerJson(item) : '';
    if (item && t === null) return { tipo: m ? 'mesa' : 'baralho', nome: pacLimpar(dito.nome, 80), incerto: true, com: 0, faltam: [], sobram: 0, avisos: [pacBase(item.nome) + ' é grande, e só o aplicativo confere.'] };
    if (item) {
      let o; try { o = JSON.parse(t.replace(/^\uFEFF/, '')); } catch (e) { if (!m) throw new Error(pacBase(item.nome) + ' tem um erro de escrita. Confira vírgulas, aspas e chaves'); }
      if (m || (o && o.formato === 'anima-mesa-radionica')) mesa = t; else baralho = pacBaralho(o);
    } else {
      if (!imagens.length) throw new Error(itens.some((i) => /\.zip$/i.test(i.nome)) ? 'há outro zip dentro deste. Mande cada um separado' : 'não achei baralho.json, mesa.json nem fotos (jpg, png ou webp)');
      if (imagens.length > PAC_MAX.cartas) throw new Error('são ' + imagens.length + ' fotos. Um baralho vai até ' + PAC_MAX.cartas);
      baralho = { nome: '', cartas: imagens.slice().sort((x, y) => x.nome.localeCompare(y.nome, 'pt-BR', { numeric: true })).map((i) => ({ nome: pacLimpar(pacBase(i.nome).replace(PAC_IMAGEM, '').replace(/[_-]+/g, ' '), PAC_MAX.nome) || 'Carta', descricao: '', foto: i.nome, certa: true })) };
      avisos.push('Só vieram fotos: o nome de cada carta é o nome do arquivo.');
    }
  }
  const fim = (o) => Object.assign(o, { faltam, sobram: imagens.length - usadas.size, avisos });
  if (baralho) {
    const nome = pacLimpar(dito.nome, 120) || baralho.nome; if (!nome) avisos.push('O baralho veio sem nome.');
    const cartas = baralho.cartas.map((c) => {
      if (/^data:/i.test(c.foto)) { const b64 = pacB64(c.foto); if (/^[A-Za-z0-9+/]+={0,2}$/.test(b64)) return { nome: c.nome, descricao: c.descricao, b64 }; }
      const item = c.foto ? achar(c.foto) : null; if (!item && c.certa) faltam.push(pacLimpar(pacBase(c.foto), 80));
      return { nome: c.nome, descricao: c.descricao, item };
    });
    return fim({ tipo: 'baralho', nome: nome || 'Baralho recebido', cartas, com: cartas.filter((c) => c.item || c.b64).length });
  }
  const s = pacSepararEmbutidas(mesa, imagens.map((i) => pacBase(i.nome))); let t = s.texto;
  try { const o = JSON.parse(t.replace(/^\uFEFF/, '')); pacQuadros(o).forEach((q) => { if (typeof q.imagem === 'string' && PAC_IMAGEM.test(q.imagem) && q.imagem.length < 400) q.imagem = (pacChave(q.imagem) || 'imagem').slice(0, 60) + /\.\w+$/.exec(q.imagem)[0].toLowerCase(); }); t = JSON.stringify(o); } catch (e) { /* validar diz o motivo */ }
  const v = validarMesa(t), refs = new Map(); avisos.push(...v.avisos);
  if (pacLimpar(dito.nome, 80)) v.mesa.nome = pacLimpar(dito.nome, 80);
  const cartas = v.mesa.movimentos.flatMap((m) => m.cartas); let com = 0;
  for (const q of [v.mesa.desenho, v.mesa.foto].concat(cartas)) {
    if (!q.imagem) continue;
    if (!refs.has(q.imagem)) { const e = s.imagens.find((x) => x.nome === q.imagem), item = e ? null : [...achados.values()].find((i) => pacChave(i.nome).slice(0, 60) === pacChave(q.imagem)); if (item) usadas.add(item.nome); refs.set(q.imagem, e ? { b64: e.b64 } : item ? { item } : null); if (!e && !item) faltam.push(q.imagem); }
    if (refs.get(q.imagem)) com++;
  }
  return fim({ tipo: 'mesa', nome: v.mesa.nome, mesa: v.mesa, movimentos: v.mesa.movimentos.length, cartas, com, imagem: (n) => refs.get(n) || null });
}
/** O que vai entrar, em uma frase, sem o ponto. */
function pacDizer(p) {
  if (p.incerto) return (p.tipo === 'mesa' ? 'uma mesa radiônica' : 'um baralho') + (p.nome ? ', ' + p.nome : '');
  const n = p.cartas.length;
  if (p.tipo === 'mesa') return 'a mesa radiônica ' + p.nome + ', com ' + pacConta(p.movimentos, 'movimento', 'movimentos') + ', ' + pacConta(n, 'carta', 'cartas') + ' e ' + (p.com ? pacConta(p.com, 'imagem', 'imagens') : 'nenhuma imagem') + (p.faltam.length ? '. ' + (p.faltam.length === 1 ? 'Falta 1 imagem' : 'Faltam ' + p.faltam.length + ' imagens') : '');
  return 'o baralho ' + p.nome + ', com ' + pacConta(n, 'carta', 'cartas') + ', ' + (p.com === n ? 'todas com foto' : p.com ? p.com + ' com foto e ' + (n - p.com) + ' sem' : 'sem fotos');
}
