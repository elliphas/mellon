'use strict';
// O Livro de leituras em PDF. É montado aqui, no aparelho da pessoa, porque só o link dela abre as respostas: o servidor não vê o texto.
// PDF com texto de verdade, marcado para o leitor de tela: idioma, títulos em quatro níveis, parágrafos, marcadores por resposta e enfeite fora da leitura.
// Usa textoPdf, bytesLatin1, hexUtf16 e num (web/pdf-base.js).

// largura de cada letra da Helvetica, do espaço ao til, em milésimos do tamanho
const LIVRO_LARG = [278, 278, 355, 556, 556, 889, 667, 191, 333, 333, 389, 584, 278, 333, 278, 278, 556, 556, 556, 556, 556, 556, 556, 556, 556, 556, 278, 278, 584, 584, 584, 556, 1015, 667, 667, 722, 722, 667, 611, 778, 722, 278, 500, 667, 556, 833, 722, 778, 667, 778, 722, 667, 611, 722, 667, 944, 667, 667, 611, 278, 278, 278, 469, 556, 333, 556, 556, 500, 556, 556, 278, 556, 556, 222, 222, 500, 222, 833, 556, 556, 556, 556, 333, 500, 278, 556, 500, 722, 500, 500, 500, 334, 260, 334, 584];
const livroLetra = (ch) => { const c = (ch.charCodeAt(0) > 126 ? ch.normalize('NFD') : ch).charCodeAt(0) - 32; return LIVRO_LARG[c] || 1000; };
const livroMede = (t, px) => { let n = 0; for (const ch of t) n += livroLetra(ch); return n * px / 1000; };
/** O que a letra do PDF não tem (emoji, runa) sai da vista; o leitor de tela recebe o original. */
const livroPlano = (t) => Array.from(t).map((ch) => { if (ch.charCodeAt(0) < 256 || WIN_ANSI[ch]) return ch; if (ch === '−') return '-'; const n = ch.normalize('NFD')[0]; return n.charCodeAt(0) < 256 ? n : ''; }).join('');
function livroQuebrar(t, px, larg) {
  const linhas = []; let l = '';
  for (let w of t.split(/ +/).filter(Boolean)) {
    if (livroMede(livroPlano(l ? l + ' ' + w : w), px) <= larg) { l = l ? l + ' ' + w : w; continue; }
    if (l) linhas.push(l);
    for (l = ''; livroMede(livroPlano(w), px) > larg;) { let n = 1; const c = Array.from(w); while (n < c.length && livroMede(livroPlano(c.slice(0, n + 1).join('')), px) <= larg) n++; linhas.push(c.slice(0, n).join('')); w = c.slice(n).join(''); }
    l = w;
  }
  if (l) linhas.push(l);
  return linhas;
}
// tag: [fonte, tamanho, altura da linha, espaço antes, espaço depois, cor]
const LIVRO_ESTILO = { H1: ['F2', 30, 36, 0, 10, '0.42 0.29 0.05'], H2: ['F2', 20, 25, 0, 6, '0.42 0.29 0.05'], H3: ['F2', 14, 19, 10, 3, '0.25 0.15 0.40'], H4: ['F2', 13, 18, 12, 4, '0.42 0.29 0.05'], P: ['F1', 13, 19, 0, 7, '0.13 0.10 0.18'] };

/** Largura e altura escritas no próprio JPEG, ou null se não for um de cores comuns. */
function livroJpeg(b) {
  if (b[0] !== 0xff || b[1] !== 0xd8) return null;
  for (let i = 2; i + 9 < b.length && b[i] === 0xff;) { const m = b[i + 1]; if (m >= 0xc0 && m <= 0xc2) return b[i + 9] === 3 ? { h: b[i + 5] * 256 + b[i + 6], w: b[i + 7] * 256 + b[i + 8] } : null; i += 2 + b[i + 2] * 256 + b[i + 3]; }
  return null;
}
/** secoes: [{titulo, blocos: [['H3', 'H4' ou 'P', texto] ou ['IMG', {bytes, alt}]]}]. bytes é um JPEG. Devolve os bytes do PDF. */
function livroPdf({ titulo, abertura, rodape, secoes }) {
  const W = 595, H = 842, M = 62, FIM = 78, paginas = [], partes = [], marcas = [], fotos = [];
  let pag, y;
  const nova = () => { pag = { ops: [], mc: [], fotos: [] }; paginas.push(pag); y = H - M; };
  const escrever = (tag, texto) => {
    const [fonte, px, passo, antes, depois, cor] = LIVRO_ESTILO[tag], linhas = livroQuebrar(texto, px, W - 2 * M);
    if (!linhas.length) return;
    if (y < H - M) y -= antes;
    if (tag !== 'P' && y - passo * linhas.length - 45 < FIM) nova(); // título não fica sozinho no pé da folha
    const elem = { tag, pedacos: [], pag: paginas.length - 1, y }; partes.push(elem);
    let grupo = [];
    const soltar = () => {
      if (!grupo.length) return;
      const n = pag.mc.length, cru = grupo.map((g) => g[0]).join(' '); pag.mc.push(elem); elem.pedacos.push([paginas.length - 1, n]);
      pag.ops.push('/' + tag + ' << /MCID ' + n + (livroPlano(cru) === cru ? '' : ' /ActualText ' + hexUtf16(cru)) + ' >> BDC\nBT /' + fonte + ' ' + px + ' Tf ' + cor + ' rg\n' + grupo.map(([t, yy]) => '1 0 0 1 ' + M + ' ' + num(yy) + ' Tm (' + textoPdf(livroPlano(t).trim() + ' ') + ') Tj').join('\n') + '\nET EMC');
      grupo = [];
    };
    for (const l of linhas) { if (y - passo < FIM) { soltar(); nova(); } y -= passo; grupo.push([l, y + passo * 0.25]); }
    soltar(); y -= depois;
    return elem;
  };
  const medida = (bytes) => { const m = livroJpeg(bytes); if (!m) return null; const k = Math.min((W - 2 * M) / m.w, 520 / m.h, 1); return { m, w: m.w * k, h: m.h * k }; };
  const figura = ({ bytes, alt }) => {
    const f = medida(bytes); if (!f) return;
    const { m, w, h } = f;
    if (y - h - 6 < FIM) nova();
    y -= h + 6;
    const x = (W - w) / 2, elem = { tag: 'Figure', pedacos: [[paginas.length - 1, pag.mc.length]], pag: paginas.length - 1, y, alt, caixa: [x, y, x + w, y + h] }, n = fotos.push(Object.assign({ bytes }, m)) - 1;
    pag.ops.push('/Figure << /MCID ' + pag.mc.length + ' >> BDC q ' + [w, 0, 0, h, x, y].map(num).join(' ') + ' cm /I' + n + ' Do Q EMC');
    partes.push(elem); pag.mc.push(elem); pag.fotos.push(n); y -= 10;
  };
  const risco = () => { pag.ops.push('/Artifact BMC 0.78 0.63 0.24 RG 1.5 w ' + M + ' ' + num(y) + ' m ' + (M + 90) + ' ' + num(y) + ' l S EMC'); y -= 18; };
  nova(); y = H - 250; escrever('H1', titulo); risco(); abertura.forEach((t) => escrever('P', t));
  nova();
  secoes.forEach((s) => {
    if (y < H - M) { y -= 26; if (y < FIM + 170) nova(); }
    const e = escrever('H2', s.titulo); marcas.push([s.titulo, e]); risco();
    s.blocos.forEach(([tag, t], i) => {
      const depois = tag === 'H4' && s.blocos[i + 1], f = depois && depois[0] === 'IMG' && medida(depois[1].bytes);
      if (f && y - f.h - 60 < FIM) nova(); // o título fica na folha da foto
      return (tag === 'IMG' ? figura(t) : String(t).split('\n').forEach((l) => { const x = l.replace(/[\u0000-\u001f\u007f-\u009f]/g, ' ').trim(); if (x) escrever(tag, x); }));
    });
  });

  // ---- os objetos do arquivo
  const saida = [], onde = []; let pos = 0;
  const add = (t) => { const b = bytesLatin1(t); saida.push(b); pos += b.length; };
  const N = { cat: 1, pags: 2, f1: 3, f2: 4, info: 5, raiz: 6, arvore: 7, doc: 8, marcas: 9 }, m0 = 10, e0 = m0 + marcas.length, p0 = e0 + partes.length, i0 = p0 + paginas.length * 2, total = i0 + fotos.length - 1;
  const obj = (n, corpo) => { onde[n] = pos; add(n + ' 0 obj\n' + corpo + '\nendobj\n'); }, idPag = (i) => p0 + i * 2, idElem = (e) => e0 + partes.indexOf(e);
  add('%PDF-1.7\n%\xE2\xE3\xCF\xD3\n');
  obj(N.cat, '<< /Type /Catalog /Pages 2 0 R /Lang (pt-BR) /MarkInfo << /Marked true >> /StructTreeRoot 6 0 R /ViewerPreferences << /DisplayDocTitle true >> /Outlines 9 0 R >>');
  obj(N.pags, '<< /Type /Pages /Kids [' + paginas.map((_, i) => idPag(i) + ' 0 R').join(' ') + '] /Count ' + paginas.length + ' >>');
  [['f1', 'Helvetica'], ['f2', 'Times-Bold']].forEach(([k, f]) => obj(N[k], '<< /Type /Font /Subtype /Type1 /BaseFont /' + f + ' /Encoding /WinAnsiEncoding >>'));
  obj(N.info, '<< /Title ' + hexUtf16(titulo) + ' /Author ' + hexUtf16(rodape) + ' /Creator ' + hexUtf16(rodape) + ' >>');
  obj(N.raiz, '<< /Type /StructTreeRoot /K 8 0 R /ParentTree 7 0 R /ParentTreeNextKey ' + paginas.length + ' >>');
  obj(N.arvore, '<< /Nums [' + paginas.map((p, i) => i + ' [' + p.mc.map((e) => idElem(e) + ' 0 R').join(' ') + ']').join(' ') + '] >>');
  obj(N.doc, '<< /Type /StructElem /S /Document /P 6 0 R /K [' + partes.map((_, i) => (e0 + i) + ' 0 R').join(' ') + '] >>');
  obj(N.marcas, '<< /Type /Outlines' + (marcas.length ? ' /First ' + m0 + ' 0 R /Last ' + (e0 - 1) + ' 0 R /Count ' + marcas.length : '') + ' >>');
  marcas.forEach(([t, e], i) => obj(m0 + i, '<< /Title ' + hexUtf16(t) + ' /Parent 9 0 R' + (i ? ' /Prev ' + (m0 + i - 1) + ' 0 R' : '') + (i < marcas.length - 1 ? ' /Next ' + (m0 + i + 1) + ' 0 R' : '') + ' /Dest [' + idPag(e.pag) + ' 0 R /XYZ 0 ' + num(e.y + 10) + ' null] >>'));
  partes.forEach((e, i) => obj(e0 + i, '<< /Type /StructElem /S /' + e.tag + (e.alt ? ' /Alt ' + hexUtf16(e.alt) + ' /A << /O /Layout /Placement /Block /BBox [' + e.caixa.map(num).join(' ') + '] >>' : '') + ' /P 8 0 R /K [' + e.pedacos.map(([p, n]) => '<< /Type /MCR /Pg ' + idPag(p) + ' 0 R /MCID ' + n + ' >>').join(' ') + '] >>'));
  paginas.forEach((p, i) => {
    const pe = livroPlano(rodape + ', página ' + (i + 1) + ' de ' + paginas.length);
    const c = '/Artifact BMC 0.984 0.969 0.933 rg 0 0 ' + W + ' ' + H + ' re f 0.78 0.63 0.24 RG 1 w 26 26 ' + (W - 52) + ' ' + (H - 52) + ' re S EMC\n' + p.ops.join('\n') + '\n/Artifact BMC BT /F1 10 Tf 0.35 0.29 0.42 rg 1 0 0 1 ' + num((W - livroMede(pe, 10)) / 2) + ' 42 Tm (' + textoPdf(pe) + ') Tj ET EMC';
    obj(idPag(i), '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ' + W + ' ' + H + '] /Resources << /Font << /F1 3 0 R /F2 4 0 R >>' + (p.fotos.length ? ' /XObject << ' + p.fotos.map((n) => '/I' + n + ' ' + (i0 + n) + ' 0 R').join(' ') + ' >>' : '') + ' >> /Contents ' + (idPag(i) + 1) + ' 0 R /StructParents ' + i + ' /Tabs /S >>');
    obj(idPag(i) + 1, '<< /Length ' + c.length + ' >>\nstream\n' + c + '\nendstream');
  });
  fotos.forEach((f, n) => {
    onde[i0 + n] = pos; add((i0 + n) + ' 0 obj\n<< /Type /XObject /Subtype /Image /Width ' + f.w + ' /Height ' + f.h + ' /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ' + f.bytes.length + ' >>\nstream\n');
    saida.push(f.bytes); pos += f.bytes.length; add('\nendstream\nendobj\n');
  });
  const xref = pos;
  add('xref\n0 ' + (total + 1) + '\n0000000000 65535 f \n' + Array.from({ length: total }, (_, i) => String(onde[i + 1]).padStart(10, '0') + ' 00000 n \n').join('') + 'trailer\n<< /Size ' + (total + 1) + ' /Root 1 0 R /Info 5 0 R >>\nstartxref\n' + xref + '\n%%EOF\n');
  const tudo = new Uint8Array(pos); let o = 0; saida.forEach((b) => { tudo.set(b, o); o += b.length; });
  return tudo;
}
