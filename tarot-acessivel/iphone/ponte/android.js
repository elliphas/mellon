// window.Android no navegador do iPhone: a página do Ânima (a mesma do celular) chama estes métodos como chama a Ponte.java.
// Os arquivos ficam em guarda.js; o sensor, em movimento.js; escolher e mandar, em janela.js. As contas das fotos são as do computador (pc/ponte/imagens.js).
(() => {
  'use strict';
  const G = GUARDA, J = JANELA, M = MOVIMENTO, IM = window.IMAGENS, SITE = window.ANIMA_SITE;
  const chamar = (nome, ...a) => setTimeout(() => { const f = window[nome]; if (typeof f !== 'function') return; try { f(...a); } catch (e) { console.error(nome, e); } }, 0);
  const msg = (e) => String((e && e.message) || e), nada = () => {}, FECHOU = 'você fechou sem mandar nem guardar';
  const idOk = (id) => /^[a-z0-9-]{1,60}$/.test(id || ''), perfilOk = (id) => /^[a-z0-9-]{1,40}$/.test(id || ''), somOk = (n) => (/^som(-[a-z0-9-]{1,36})?$/.test(n || '') ? n : 'som');
  const ARQ = /^[a-z0-9-]{1,40}\.(jpg|png|webp|gif|mp3|m4a|ogg|opus|wav|flac|aac|3gp|amr|webm)$/, FOTO = /^[a-z0-9-]{1,60}\.jpg$/, ID_MESA = /^m[a-z0-9]{1,40}$/, IMG_MESA = /^[a-z0-9-]{1,60}\.(jpg|jpeg|png|webp)$/;
  const nomeArq = (n, ext) => (String(n || '').replace(/[\\/:*?"<>|\n\r]/g, '').trim() || 'Tiragem').slice(0, 80) + ext;
  const hoje = () => { const d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
  let fila = Promise.resolve();
  const naFila = (f) => { fila = fila.then(f, f); return fila; };
  const solta = (c) => { if (c && c.getContext) { c.width = c.height = 0; } }; // o iPhone tem pouca memória para desenho

  // ------------------------------------------------------------ fotos
  /** Abre pela etiqueta de imagem: respeita o giro da câmera e abre o HEIC do iPhone. */
  async function abrirImagem(blob, max) {
    const u = URL.createObjectURL(blob), i = new Image(); i.src = u;
    try { await i.decode(); } catch (e) { throw new Error('não consegui abrir a imagem'); } finally { setTimeout(() => URL.revokeObjectURL(u), 1000); }
    const s = Math.min(1, max / Math.max(i.naturalWidth, i.naturalHeight)), c = IM.tela(i.naturalWidth * s, i.naturalHeight * s), x = c.getContext('2d');
    x.imageSmoothingQuality = 'high'; x.drawImage(i, 0, 0, c.width, c.height); return c;
  }
  function medida(u) { // largura e altura de um JPEG, pelo começo dele
    for (let i = 2; i + 9 < u.length;) { if (u[i] !== 0xff) { i++; continue; } const t = u[i + 1]; if (t >= 0xc0 && t <= 0xcf && t !== 0xc4 && t !== 0xc8 && t !== 0xcc) return { w: u[i + 7] << 8 | u[i + 8], h: u[i + 5] << 8 | u[i + 6] }; i += 2 + (u[i + 2] << 8 | u[i + 3]); }
    return { w: 0, h: 0 };
  }
  const cartaOk = (b, c) => { if (!idOk(b) || !idOk(c)) throw new Error('carta inválida'); return 'baralhos/' + b + '/' + c; };
  async function porPronta(p, c) { const v = await G.gravar(p + '.jpg', await IM.jpeg(c, 0.92), { w: c.width, h: c.height }); return { w: c.width, h: c.height, v: v.m }; }
  async function guardarFoto(b, carta, c) {
    const p = cartaOk(b, carta), o = IM.reduzir(c, IM.ORIGINAL); await G.gravar(p + '-orig.jpg', await IM.jpeg(o, 0.93));
    const pronta = IM.reduzir(o, IM.PRONTA), info = await porPronta(p, pronta); [c, o, pronta].forEach(solta); return info;
  }
  function listarBaralhos() {
    return JSON.stringify(G.pastas('baralhos/').map((id) => {
      try {
        const b = JSON.parse(G.texto('baralhos/' + id + '/baralho.json')); b.id = id; b.fotos = {};
        G.listar('baralhos/' + id + '/').forEach((p) => { const n = p.split('/')[2], v = G.info(p); if (FOTO.test(n) && !n.endsWith('-orig.jpg')) b.fotos[n.slice(0, -4)] = { v: v.m, w: v.w || 0, h: v.h || 0 }; });
        return b;
      } catch (e) { return null; }
    }).filter(Boolean));
  }
  function salvarBaralho(id, json) { if (!idOk(id)) return false; try { const b = JSON.parse(json); delete b.fotos; G.gravarTexto('baralhos/' + id + '/baralho.json', JSON.stringify(b, null, 1)).catch(nada); return true; } catch (e) { return false; } }
  async function fotografar(b, carta) {
    const [f] = await J.escolher({ titulo: 'Foto da carta', aceita: 'image/*' }); if (!f) return chamar('fotoPronta', b, carta, '', 'cancelada');
    return naFila(async () => { try { chamar('fotoPronta', b, carta, JSON.stringify(await guardarFoto(b, carta, await abrirImagem(f, IM.ORIGINAL))), ''); } catch (e) { chamar('fotoPronta', b, carta, '', msg(e)); } });
  }
  async function escolherFotos(b, lista) {
    const cartas = JSON.parse(lista || '[]'), fs = await J.escolher({ titulo: 'Fotos das cartas', aceita: 'image/*', varios: true }); if (!fs.length) return chamar('fotosImportadas', '[]', 'cancelado');
    // na ordem em que a câmera tirou; se as horas não ajudam (fotos copiadas juntas), pelo nome
    const horas = new Set(fs.map((f) => f.lastModified)), nome = (x, y) => x.name.localeCompare(y.name, 'pt-BR', { numeric: true });
    if (horas.size === fs.length) fs.sort((x, y) => x.lastModified - y.lastModified || nome(x, y)); else if (new Set(fs.map((f) => f.name)).size === fs.length) fs.sort(nome);
    return naFila(async () => {
      const feitas = [], total = Math.min(fs.length, cartas.length);
      for (let k = 0; k < total; k++) { try { await guardarFoto(b, cartas[k], await abrirImagem(fs[k], IM.ORIGINAL)); feitas.push({ carta: cartas[k], arquivo: fs[k].name }); } catch (e) { feitas.push({ carta: cartas[k], erro: msg(e) }); } chamar('fotosProgresso', k + 1, total); }
      chamar('fotosImportadas', JSON.stringify(feitas), fs.length > cartas.length ? 'sobraram ' + (fs.length - cartas.length) + ' fotos sem carta' : '');
    });
  }
  const lerBlob = async (p, tipo) => { const d = await G.ler(p); return d && new Blob([d], { type: tipo || 'image/jpeg' }); };
  function ajustarFoto(b, carta, json) {
    naFila(async () => {
      try {
        const p = cartaOk(b, carta), orig = await lerBlob(p + '-orig.jpg'); if (!orig) throw new Error('esta carta não tem a foto original guardada');
        let c = await abrirImagem(orig, IM.ORIGINAL); const a = JSON.parse(json), info = {}, folga = Math.max(0, Math.min(25, a.folga === undefined ? 3.5 : Number(a.folga))) / 100;
        const troca = (nova) => { if (nova && nova !== c) { solta(c); c = nova; } };
        if (!a.inteira) {
          let cantos = null;
          if (a.auto) { cantos = IM.acharCantos(c); info.auto = !!cantos; if (cantos) info.cantos = cantos.map((x) => Math.round(x * 10000) / 10000); } else if (Array.isArray(a.cantos) && a.cantos.length === 8) cantos = a.cantos.map(Number);
          if (cantos) troca(IM.endireitar(c, cantos, folga, IM.ORIGINAL));
        }
        troca(IM.girar(c, Number(a.giro) || 0));
        if (a.corte) {
          const lim = (v) => Math.max(0, Math.min(45, Number(v) || 0)) / 100, w = c.width, h = c.height, e = Math.floor(w * lim(a.corte.e)), d = Math.floor(w * lim(a.corte.d)), x = Math.floor(h * lim(a.corte.c)), y = Math.floor(h * lim(a.corte.b));
          if (w - e - d >= 20 && h - x - y >= 20 && e + d + x + y > 0) troca(IM.recortar(c, e, x, w - e - d, h - x - y));
        }
        troca(IM.reduzir(c, IM.PRONTA)); troca(IM.cor(c, Number(a.brilho) || 0, Number(a.contraste) || 0));
        Object.assign(info, await porPronta(p, c)); solta(c);
        chamar('fotoPronta', b, carta, JSON.stringify(info), '');
      } catch (e) { chamar('fotoPronta', b, carta, '', msg(e)); }
    });
  }
  function guardarEditada(b, carta, b64) { naFila(async () => { try { const u = G.deB64(b64), t = medida(u), v = await G.gravar(cartaOk(b, carta) + '.jpg', u, t); chamar('editadaGuardada', b, carta, JSON.stringify({ w: t.w, h: t.h, v: v.m }), ''); } catch (e) { chamar('editadaGuardada', b, carta, '', msg(e)); } }); }

  // ------------------------------------------------------------ arquivos .zip: mandar, abrir, cópia de segurança
  async function zipar(z, pre, dentro, serve) { for (const p of G.listar(pre)) { const n = p.slice(pre.length); if (serve(n)) z.por(dentro + n, await G.ler(p)); } }
  const arquivo = (blob, nome, tipo) => new File([blob], nome, { type: tipo || blob.type || 'application/zip' });
  /** Faz o arquivo, entrega e responde. */
  function exportar(resposta, titulo, fazer) { naFila(async () => { try { const f = await fazer(); chamar(resposta, ...((await J.entregar(titulo, [f])) ? [true, 'Pronto: ' + f.name + '.'] : [false, FECHOU])); } catch (e) { chamar(resposta, false, msg(e)); } }); }
  const exportarBaralho = (id) => exportar('baralhoExportado', 'Baralho', async () => {
    const j = idOk(id) && G.texto('baralhos/' + id + '/baralho.json'); if (!j) throw new Error('baralho não encontrado');
    const z = new ZIP.Fazer(); await zipar(z, 'baralhos/' + id + '/', '', (n) => n === 'baralho.json' || (FOTO.test(n) && !n.endsWith('-orig.jpg'))); return arquivo(z.fim(), nomeArq('Baralho ' + (JSON.parse(j).nome || ''), '.zip'));
  });
  const exportarPerfil = (id, json, nome) => exportar('perfilExportado', 'Perfil', async () => { if (!perfilOk(id)) throw new Error('perfil inválido'); const z = new ZIP.Fazer(); z.por('perfil.json', json); await zipar(z, 'perfis/' + id + '/', '', (n) => ARQ.test(n)); return arquivo(z.fim(), nomeArq('Perfil ' + (String(nome || '').trim() || 'do Ânima'), '.zip')); });
  const base = (n) => n.split('/').pop(), ZIPS = '.zip,application/zip,application/x-zip-compressed';
  async function importarZip() {
    const [f] = await J.escolher({ titulo: 'Arquivo do Ânima', aceita: ZIPS }); if (!f) return chamar('baralhoImportado', '', 'cancelado');
    return naFila(async () => {
      const e = G.entrada();
      try {
        const itens = await ZIP.abrir(f, { max: 300 << 20 }), tem = (n) => itens.find((i) => base(i.nome) === n), txt = async (i) => new TextDecoder().decode(await i.ler());
        const vez = Date.now().toString(36), bar = tem('baralho.json'), per = !bar && tem('perfil.json'), mesa = !bar && !per && tem('mesa.json');
        if (tem('copia-anima.json')) throw new Error('este arquivo é uma cópia de segurança. Para usar, vá em Perfil e ajustes, Segurança e cópias, Cópia de segurança, Restaurar');
        if (per) {
          const json = await txt(per); JSON.parse(json);
          for (const i of itens) if (ARQ.test(base(i.nome))) await e.por('perfis/p' + vez + '/' + base(i.nome), await i.ler());
          await e.valer(); chamar('perfilImportado', 'p' + vez, json, ''); chamar('baralhoImportado', '', 'perfil'); return;
        }
        if (mesa) {
          if (mesa.tam > 30 << 20) throw new Error('o mesa.json passa de 30 megabytes');
          const pasta = 'mesas-rad/m' + vez + '/'; await e.por(pasta + 'mesa.json', await txt(mesa)); let q = 0;
          for (const i of itens) {
            const n = base(i.nome); if (!IMG_MESA.test(n) || i.tam > 12 << 20) continue; const u = await i.ler();
            try { solta(await abrirImagem(new Blob([u]), 64)); } catch (x) { continue; } // não é imagem
            if (++q > 150) throw new Error('a mesa tem imagens demais. O limite é 150'); await e.por(pasta + n, u);
          }
          await e.valer(); chamar('mesaRadImportada', 'm' + vez, ''); return;
        }
        if (!bar) throw new Error('este arquivo não é um baralho do app Ânima');
        const j = JSON.parse(await txt(bar)); if (!Array.isArray(j.cartas)) throw new Error('o baralho veio sem a lista de cartas');
        const pasta = 'baralhos/b' + vez + '/'; await e.por(pasta + 'baralho.json', JSON.stringify(j, null, 1));
        for (const i of itens) { const n = base(i.nome); if (FOTO.test(n)) { const u = await i.ler(); await e.por(pasta + n, u, medida(u)); } }
        await e.valer(); chamar('baralhoImportado', 'b' + vez, '');
      } catch (x) { await e.desistir(); chamar('baralhoImportado', '', x instanceof SyntaxError ? 'o arquivo veio estragado' : msg(x)); }
    });
  }
  const NA_COPIA = { baralhos: /^baralhos\/[a-z0-9-]{1,60}\/(baralho\.json|[a-z0-9-]{1,60}\.jpg)$/, perfis: new RegExp('^perfis/[a-z0-9-]{1,40}/' + ARQ.source.slice(1)), 'mesas-rad': /^mesas-rad\/m[a-z0-9]{1,40}\/(mesa\.json|[a-z0-9-]{1,60}\.(jpg|jpeg|png|webp))$/ };
  const copiaFazer = (ajustes) => exportar('copiaFeita', 'Cópia de segurança', async () => {
    JSON.parse(ajustes); const z = new ZIP.Fazer(); z.por('copia-anima.json', JSON.stringify({ formato: 1, app: SITE.numero, data: Date.now(), iphone: true })); z.por('ajustes.json', ajustes);
    for (const [raiz, serve] of Object.entries(NA_COPIA)) await zipar(z, raiz + '/', raiz + '/', (n) => serve.test(raiz + '/' + n));
    return arquivo(z.fim(), 'Cópia do Ânima ' + hoje() + '.zip');
  });
  let ajustesVindos = '';
  async function copiaEscolher() {
    const [f] = await J.escolher({ titulo: 'Cópia de segurança', aceita: ZIPS }); if (!f) return chamar('copiaRestaurada', false, 'cancelado');
    return naFila(async () => {
      const e = G.entrada();
      try {
        const itens = await ZIP.abrir(f, { itens: 60000 }), acha = (n) => itens.find((i) => i.nome === n); if (!acha('copia-anima.json')) throw new Error('este arquivo não é uma cópia de segurança do Ânima');
        if (!acha('ajustes.json')) throw new Error('a cópia veio sem os ajustes'); const aj = new TextDecoder().decode(await acha('ajustes.json').ler()); JSON.parse(aj);
        for (const i of itens) { const serve = NA_COPIA[i.nome.split('/')[0]]; if (!serve || !serve.test(i.nome)) continue; const u = await i.ler(); await e.por(i.nome, /\.json$/.test(i.nome) ? new TextDecoder().decode(u) : u, /^baralhos/.test(i.nome) ? medida(u) : {}); }
        await e.valer(['baralhos/', 'perfis/'].concat(itens.some((i) => i.nome.startsWith('mesas-rad/')) ? 'mesas-rad/' : [])); // cópia antiga, sem mesas, não apaga as daqui
        ajustesVindos = aj; chamar('copiaRestaurada', true, '');
      } catch (x) { await e.desistir(); chamar('copiaRestaurada', false, x instanceof SyntaxError ? 'a cópia veio estragada' : msg(x)); }
    });
  }
  let diario = '';
  async function diarioEscolher() { const [f] = await J.escolher({ titulo: 'Cópia do diário', aceita: '.json,application/json' }); if (!f) return chamar('diarioEscolhido', false, 'cancelado'); if (f.size > 30 << 20) return chamar('diarioEscolhido', false, 'o arquivo é grande demais'); diario = await f.text(); return chamar('diarioEscolhido', true, ''); }

  // ------------------------------------------------------------ baralho em PDF
  let pdf = null, pdfCaixas = [], pdfLib = null;
  async function pagina(i, lado) {
    const pg = await pdf.getPage(i + 1), v1 = pg.getViewport({ scale: 1 }), v = pg.getViewport({ scale: lado / Math.max(v1.width, v1.height) }), c = IM.tela(v.width, v.height), x = c.getContext('2d', { willReadFrequently: true });
    x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); await pg.render({ canvasContext: x, viewport: v }).promise; pg.cleanup(); return c;
  }
  async function pdfBaralhoEscolher() {
    const [f] = await J.escolher({ titulo: 'Baralho em PDF', aceita: '.pdf,application/pdf' }); if (!f) return chamar('pdfBaralhoLido', '', 'cancelado');
    return naFila(async () => {
      try {
        if (!pdfLib) { pdfLib = await import(new URL('pdfjs/pdf.min.mjs', document.baseURI).href); pdfLib.GlobalWorkerOptions.workerSrc = new URL('pdfjs/pdf.worker.min.mjs', document.baseURI).href; }
        if (pdf) pdf.destroy();
        try { pdf = await pdfLib.getDocument({ data: new Uint8Array(await f.arrayBuffer()), isEvalSupported: false }).promise; } catch (e) { throw new Error(/password/i.test(msg(e)) ? 'o PDF tem senha; salve sem senha e tente de novo' : 'não consegui ler o PDF'); }
        const paginas = []; pdfCaixas = [];
        for (let i = 0; i < pdf.numPages; i++) { const c = await pagina(i, 500), cx = IM.acharCartasNaPagina(c); pdfCaixas.push(cx); let linhas = cx.length ? 1 : 0; for (let k = 1; k < cx.length; k++) if (cx[k][0] < cx[k - 1][0]) linhas++; paginas.push({ w: c.width, h: c.height, caixas: cx, linhas }); solta(c); if ((i + 1) % 5 === 0 || i + 1 === pdf.numPages) chamar('pdfBaralhoProgresso', i + 1, pdf.numPages); }
        chamar('pdfBaralhoLido', JSON.stringify({ paginas }), '');
      } catch (e) { chamar('pdfBaralhoLido', '', msg(e)); }
    });
  }
  function pdfBaralhoImportar(b, json) {
    naFila(async () => {
      const feitas = []; let erro = '';
      try {
        const p = JSON.parse(json), lim = (v) => Math.max(1, Math.min(10, v || 3)), cartas = p.cartas || []; let k = 0, achadas = 0; if (!pdf) throw new Error('escolha o PDF de novo');
        for (const i of p.paginas || []) {
          if (i < 0 || i >= pdf.numPages) continue;
          const cx = p.jeito === 'pagina' ? [[0, 0, 1, 1]] : p.jeito === 'grade' ? IM.grade(await pagina(i, 500), lim(p.linhas), lim(p.colunas)) : pdfCaixas[i] || []; achadas += cx.length; if (!cx.length || k >= cartas.length) continue;
          const g = await pagina(i, 3000), W = g.width, H = g.height;
          for (const r of cx) {
            if (k >= cartas.length) break; const carta = cartas[k++];
            try {
              const fx = (r[2] - r[0]) * 0.03, fy = (r[3] - r[1]) * 0.03, x0 = Math.max(0, Math.min(W - 2, Math.floor((r[0] - fx) * W))), y0 = Math.max(0, Math.min(H - 2, Math.floor((r[1] - fy) * H))), x1 = Math.max(x0 + 1, Math.min(W, Math.ceil((r[2] + fx) * W))), y1 = Math.max(y0 + 1, Math.min(H, Math.ceil((r[3] + fy) * H)));
              let c = IM.recortar(g, x0, y0, x1 - x0, y1 - y0); const j = IM.acharCarta(c); if (j) c = IM.recortar(c, j[0], j[1], j[2] - j[0], j[3] - j[1]);
              await guardarFoto(b, carta, c); feitas.push({ carta, arquivo: 'página ' + (i + 1) });
            } catch (e) { feitas.push({ carta, erro: msg(e) }); }
            chamar('fotosProgresso', k, cartas.length);
          }
          solta(g);
        }
        if (achadas > cartas.length) erro = 'sobraram ' + (achadas - cartas.length) + ' cartas do PDF sem lugar no baralho';
      } catch (e) { erro = msg(e); }
      chamar('fotosImportadas', JSON.stringify(feitas), erro);
    });
  }

  // ------------------------------------------------------------ perfis: artes e sons
  const ext = (f) => (/\.([a-z0-9]{2,5})$/i.exec(f.name) || ['', ''])[1].toLowerCase();
  const apagarArquivoPerfil = (id, nome) => { if (perfilOk(id) && perfilOk(nome)) G.apagarLista(G.listar('perfis/' + id + '/' + nome + '.')).catch(nada); };
  /** Troca o arquivo de mesmo nome, seja qual for o formato. → o endereço que a página usa. */
  async function porNoPerfil(id, nome, e, dados) { if (!perfilOk(id) || !perfilOk(nome)) throw new Error('perfil inválido'); const p = 'perfis/' + id + '/' + nome, velhos = G.listar(p + '.').filter((x) => x !== p + '.' + e), v = await G.gravar(p + '.' + e, dados); await G.apagarLista(velhos); return 'perfil/' + id + '/' + nome + '.' + e + '?v=' + v.m; }
  async function escolherArte(id, nome) {
    const [f] = await J.escolher({ titulo: 'Imagem', aceita: 'image/*' }); if (!f) return chamar('arteEscolhida', nome, '', 'cancelado');
    return naFila(async () => { try { let e = ext(f), d; if (e === 'gif') d = await f.arrayBuffer(); else { const c = await abrirImagem(f, 2048); e = e === 'png' || e === 'webp' ? 'png' : 'jpg'; d = e === 'png' ? await IM.png(c) : await IM.jpeg(c, 0.9); solta(c); } chamar('arteEscolhida', nome, await porNoPerfil(id, nome, e, d), ''); } catch (x) { chamar('arteEscolhida', nome, '', msg(x)); } });
  }
  async function escolherSomDe(id, nome) {
    const arq = somOk(nome), [f] = await J.escolher({ titulo: 'Som', aceita: 'audio/*,.mp3,.m4a,.wav,.aac,.ogg,.opus,.flac' }); if (!f) return chamar('somEscolhido', '', '', 'cancelado', arq);
    return naFila(async () => { try { if (f.size > 20 << 20) throw new Error('o som é grande demais (até 20 MB)'); const e = /^(mp3|m4a|ogg|opus|wav|flac|aac|webm)$/.test(ext(f)) ? ext(f) : 'mp3'; chamar('somEscolhido', await porNoPerfil(id, arq, e, await f.arrayBuffer()), f.name, '', arq); } catch (x) { chamar('somEscolhido', '', '', msg(x), arq); } });
  }
  let gravador = null, gravando = false;
  async function gravarSomDe(id, nome) {
    if (gravando) return; gravando = true; const arq = somOk(nome);
    try {
      if (!window.MediaRecorder || !navigator.mediaDevices) throw new Error('este aparelho não grava som pelo navegador');
      const m = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: true } }), partes = [], tipo = ['audio/mp4', 'audio/webm;codecs=opus'].find((t) => MediaRecorder.isTypeSupported(t)), r = new MediaRecorder(m, { mimeType: tipo, audioBitsPerSecond: 128000 });
      const relogio = setTimeout(pararGravacao, arq.startsWith('som-leitura') ? 600000 : 10000);
      r.ondataavailable = (e) => { if (e.data.size) partes.push(e.data); };
      r.onstop = async () => {
        gravando = false; gravador = null; clearTimeout(relogio); m.getTracks().forEach((t) => t.stop());
        try { const d = await new Blob(partes).arrayBuffer(); if (d.byteLength < 2000) throw new Error('vazio'); chamar('gravacaoParou', await porNoPerfil(id, arq, tipo.startsWith('audio/mp4') ? 'm4a' : 'webm', d), '', arq); } catch (e) { chamar('gravacaoParou', '', msg(e) === 'vazio' ? 'Não ficou nada gravado. Tente de novo, falando ou tocando por pelo menos um segundo.' : 'Não consegui guardar a gravação: ' + msg(e), arq); }
      };
      gravador = r; r.start(250); chamar('gravacaoComecou', '');
    } catch (e) { gravando = false; chamar('gravacaoComecou', 'Não consegui gravar: ' + (/NotAllowed|Permission/.test(e.name + msg(e)) ? 'o microfone não foi permitido. Toque de novo e escolha Permitir.' : msg(e))); }
  }
  function pararGravacao() { if (gravador && gravador.state !== 'inactive') gravador.stop(); }
  function copiarPerfil(de, para) { if (perfilOk(de) && perfilOk(para)) naFila(async () => { for (const p of G.listar('perfis/' + de + '/')) await G.gravar(p.replace('perfis/' + de + '/', 'perfis/' + para + '/'), await G.ler(p)); }); }

  // ------------------------------------------------------------ imagem, carrossel e material em PDF
  const imagem = (b64, nome) => new File([G.deB64(b64)], nomeArq(nome, '.jpg'), { type: 'image/jpeg' });
  // a cópia da loja (web/loja-copia.js): fica na memória até conferir, e sai pela janela de compartilhar
  let lojaPartes = null, lojaNome = '';
  async function lojaCopiaFim(acao) {
    const p = lojaPartes; lojaPartes = null; if (acao === 'desistir') return undefined; if (!p) return chamar('lojaCopiaPronta', false, 'o arquivo não foi começado');
    return chamar('lojaCopiaPronta', ...((await J.entregar('Cópia da loja', [new File(p, lojaNome, { type: 'application/octet-stream' })])) ? [true, 'Pronto: ' + lojaNome + '.'] : [false, FECHOU]));
  }
  let carrossel = [], pdfPartes = null, pdfNome = '';
  const mandarCarrossel = async (texto) => { if (!carrossel.length) return chamar('aviso', 'Não consegui preparar as imagens.'); return chamar('imagemGuardada', ...((await J.entregar('Carrossel', carrossel, texto)) ? [true, 'As ' + carrossel.length + ' imagens foram, na ordem.'] : [false, FECHOU])); };

  // ------------------------------------------------------------ conferir a foto com o Gemini, com a chave de quem usa
  function conferirFoto(b, carta, chave, modelo) {
    naFila(async () => {
      try {
        const f = await lerBlob(cartaOk(b, carta) + '.jpg'); if (!f) throw new Error('esta carta não tem foto'); if (!String(chave || '').trim()) throw new Error('falta a chave do Gemini (Ajustes)');
        const img = await IM.jpeg(await abrirImagem(f, 1200), 0.85), texto = 'Esta é a foto de uma carta de tarô, oráculo ou baralho cigano, recortada de uma foto maior por um app que também é usado por pessoas cegas. '
          + 'Confira com atenção as quatro bordas e os quatro cantos da carta. Responda só com um objeto JSON com estes campos:\n'
          + '"inteira": true se a carta inteira aparece, com as quatro bordas e os cantos visíveis; false se alguma parte da carta ficou de fora da foto.\n'
          + '"cortado": se faltar algo, diga em português qual lado ficou de fora e o que se perdeu; senão "".\n'
          + '"problema": uma frase curta em português se a foto estiver tremida, escura, com reflexo ou torta; senão "".\n'
          + '"descricao": uma frase curta dizendo como a carta aparece na foto (inteira, centralizada, com quanto de mesa em volta).';
        const r = await fetch('https://generativelanguage.googleapis.com/v1beta/models/' + encodeURIComponent(String(modelo).trim()) + ':generateContent', { method: 'POST', headers: { 'content-type': 'application/json', 'x-goog-api-key': String(chave).trim() }, body: JSON.stringify({ contents: [{ role: 'user', parts: [{ inline_data: { mime_type: 'image/jpeg', data: G.b64(img) } }, { text: texto }] }], generationConfig: { responseMimeType: 'application/json' } }) }).catch(() => { throw new Error('sem internet'); });
        const corpo = await r.text();
        if (r.status === 429) throw new Error('o Gemini pediu para esperar um pouco (limite do plano grátis). Tente de novo daqui a um minuto');
        if (corpo.includes('API_KEY_INVALID')) throw new Error('a chave do Gemini não é válida'); if (r.status === 404) throw new Error('o modelo ' + modelo + ' não foi encontrado; troque o modelo nos Ajustes'); if (!r.ok) throw new Error('o Gemini respondeu com erro ' + r.status);
        const t = ((((JSON.parse(corpo).candidates || [])[0] || {}).content || {}).parts || []).filter((p) => !p.thought && p.text).map((p) => p.text).join(''), a = t.indexOf('{'), z = t.lastIndexOf('}'); if (a < 0 || z < a) throw new Error('o Gemini não respondeu no formato combinado');
        chamar('fotoConferida', JSON.stringify(JSON.parse(t.slice(a, z + 1))), '');
      } catch (e) { chamar('fotoConferida', '', msg(e)); }
    });
  }

  // ------------------------------------------------------------ tela acesa
  let acesos = new Set(), trava = null;
  async function acender() { if (!navigator.wakeLock || document.hidden) return; if (acesos.size && !trava) { try { trava = await navigator.wakeLock.request('screen'); trava.onrelease = () => { trava = null; }; if (!acesos.size) trava.release(); } catch (e) { trava = null; } } else if (!acesos.size && trava) trava.release(); }
  document.addEventListener('visibilitychange', acender);
  const acesa = (quem, sim) => { if (sim) acesos.add(quem); else acesos.delete(quem); acender(); };

  // ------------------------------------------------------------ versão nova: o sw.js baixa, confere e troca (o resto está em iniciar.js)
  async function atualizacaoVerificar() {
    try { const r = await fetch('versao.json?t=' + Date.now(), { cache: 'no-store' }); if (!r.ok) throw new Error(); const j = await r.json(); chamar('atualizacaoVerificada', JSON.stringify({ versionCode: j.montagem, versionName: j.versao, tamanho: 0, instalada: SITE.montagem }), ''); } catch (e) { chamar('atualizacaoVerificada', '', 'sem internet, ou o endereço do Ânima não respondeu.'); }
  }

  // ------------------------------------------------------------ o jeito de usar, os serviços e o que mais é só deste aparelho (fora da cópia de segurança)
  const AP = 'aparelho/iphone.json'; let aparelho = {}; try { aparelho = JSON.parse(G.texto(AP) || '{}'); } catch (e) { /* começa do zero */ }
  window.APARELHO = { ler: (k) => aparelho[k], por: (k, v) => { aparelho[k] = v; return G.gravarTexto(AP, JSON.stringify(aparelho)).catch(nada); } };

  window.Android = Object.assign({
    iphone: true, versao: () => SITE.versao, versaoNumero: () => SITE.numero,
    atualizacaoVerificar: () => { atualizacaoVerificar(); }, atualizacaoBaixar: () => window.BAIXAR_VERSAO(chamar),
    listarBaralhos, salvarBaralho, apagarBaralho: (id) => { if (!idOk(id) || !G.listar('baralhos/' + id + '/').length) return false; G.apagarPasta('baralhos/' + id + '/').catch(nada); return true; },
    apagarFoto: (b, c) => { if (!idOk(b) || !idOk(c)) return false; const p = 'baralhos/' + b + '/' + c, tinha = G.tem(p + '.jpg'); G.apagarLista([p + '.jpg', p + '-orig.jpg'].filter(G.tem)).catch(nada); return tinha; },
    fotografar, escolherFotos, ajustarFoto, guardarEditada, exportarBaralho, exportarPerfil, importarBaralho: importarZip, importarPerfil: importarZip, pdfBaralhoEscolher, pdfBaralhoImportar, conferirFoto,
    temAcelerometro: M.existe, temGiroscopio: M.existe, sacudirConfig: (j) => { M.configurar(j); window.SENSOR_PEDIR(); }, sacudirModo: nada, sacudirLigar: nada, sacudirDesligar: () => { M.parar(); window.SENSOR_SAIU(); },
    vibracaoIntensidade: nada, vibrar: (ms) => { if (navigator.vibrate) navigator.vibrate(ms); }, vibrarEfeito: () => !navigator.vibrate,
    vibrarRitmo: (r) => { if (navigator.vibrate) navigator.vibrate(String(r).split(',').slice(1, 40).map(Number)); },
    leitorDeTela: () => aparelho.jeito !== 'vendo', telaAcesa: (s) => acesa('tela', s), chamadaAtiva: (s) => acesa('chamada', s),
    barras: (cor) => { const m = document.querySelector('meta[name=theme-color]'); if (m && /^#[0-9a-f]{3,8}$/i.test(cor)) m.content = cor; },
    copiaFazer, copiaEscolher, copiaAjustes: () => { const a = ajustesVindos; ajustesVindos = ''; return a; },
    diarioFazer: (json) => exportar('diarioCopiaFeita', 'Cópia do diário', async () => { if (JSON.parse(json).formato !== 'anima-diario') throw new Error('o arquivo não tem a marca do diário'); return new File([json], 'Diário do Ânima ' + hoje() + '.json', { type: 'application/json' }); }),
    diarioEscolher, diarioConteudo: () => { const d = diario; diario = ''; return d; },
    escolherArte, escolherSom: (id) => escolherSomDe(id, 'som'), escolherSomDe, gravarSom: (id) => gravarSomDe(id, 'som'), gravarSomDe, pararGravacao, apagarArquivoPerfil, copiarPerfil,
    apagarPerfil: (id) => { if (perfilOk(id)) G.apagarPasta('perfis/' + id + '/').catch(nada); }, recarregar: () => { fila.then(() => location.reload()); },
    copiarTexto: (t) => { if (!navigator.clipboard) return false; navigator.clipboard.writeText(String(t)).catch(() => chamar('falar', 'Não consegui copiar. Toque de novo.', true)); return true; },
    mandarTexto: (t) => { J.entregarTexto(String(t)); }, abrirNavegador: J.abrirEndereco,
    mandarImagem: (b64, texto, nome) => { J.entregar('Imagem', [imagem(b64, nome)], texto); },
    guardarImagem: async (b64, nome) => { chamar('imagemGuardada', ...((await J.entregar('Guardar a imagem', [imagem(b64, nome)])) ? [true, 'Pronto.'] : [false, FECHOU])); },
    pdfComecar: (nome) => { pdfPartes = []; pdfNome = nomeArq(nome, '.pdf'); return true; }, pdfParte: (b64) => { if (!pdfPartes) return false; pdfPartes.push(G.deB64(b64)); return true; },
    pdfFim: async () => { const p = pdfPartes; pdfPartes = null; if (!p) return chamar('pdfPronto', false, 'o arquivo não foi começado'); return chamar('pdfPronto', ...((await J.entregar('Material em PDF', [new File(p, pdfNome, { type: 'application/pdf' })])) ? [true, 'Pronto: ' + pdfNome + '.'] : [false, FECHOU])); },
    lojaCopiaSemSozinha: true, lojaCopiaComecar: (nome) => { lojaPartes = []; lojaNome = nomeArq(nome, ''); return true; }, lojaCopiaParte: (b64) => { if (!lojaPartes) return false; lojaPartes.push(G.deB64(b64)); return true; },
    lojaCopiaLer: async (pos, n) => (lojaPartes ? cofreB64(await new Blob(lojaPartes).slice(pos, pos + n).arrayBuffer()) : ''), lojaCopiaFim,
    carrosselComecar: () => { carrossel = []; }, carrosselParte: (b64, nome) => { carrossel.push(imagem(b64, String(carrossel.length + 1).padStart(2, '0') + ' ' + nome)); return true; }, carrosselMandar: mandarCarrossel, carrosselGuardar: () => mandarCarrossel(''),
    soloAbrir: nada, soloFechar: nada, autenticar: () => chamar('autenticou', false, 'use a senha'), remotoDesligar: nada, remotoBuscar: nada, remotoConectar: nada, remotoApagados: () => '{}', remotoManifesto: () => '{"baralhos":{},"apagados":{}}'
  }, COFRE); delete window.Android.derivar;

  // ------------------------------------------------------------ mesa radiônica: a leitura contínua e os arquivos (MesaRadionica.java e MesaArquivos.java)
  const RAD = 'aparelho/mesa-rad.json', pastaMesa = (id) => (id === 'pessoas' ? 'mesa-rad-pessoas/' : ID_MESA.test(id || '') ? 'mesas-rad/' + id + '/' : ''), imgMesa = (id, n) => { const p = pastaMesa(id); return p && IMG_MESA.test(n || '') ? p + n : ''; };
  let lote = [], ultimo = 0, lendo = false, cortou = false;
  const ler = (o) => { lote.push([o.t, o.gx, o.gy, o.gz, o.x, o.y, o.z]); if (o.t - ultimo >= 50) { ultimo = o.t; const l = lote; lote = []; if (window.mesaRadLeituras) window.mesaRadLeituras(l); } };
  const desligar = () => { lendo = false; M.desligar(ler); lote = []; acesa('radionica', false); };
  document.addEventListener('visibilitychange', () => { if (document.hidden) { if (lendo) { desligar(); cortou = true; } } else if (cortou) { cortou = false; chamar('mesaRadParou'); } });
  window.AndroidMesaRad = {
    falta: () => (M.existe() ? '' : 'nenhum'),
    ligar: () => { if (!M.existe()) return 'nenhum'; if (M.permissao() !== 'sim') { window.SENSOR_PEDIR(); return 'recusado'; } lendo = true; lote = []; ultimo = 0; acesa('radionica', true); M.ligar(ler); return ''; },
    desligar, acesa: (s) => acesa('radionica', s), ler: () => G.texto(RAD) || '', guardar: (j) => { G.gravarTexto(RAD, j).catch(nada); return true; },
    mesaIds: () => JSON.stringify(G.pastas('mesas-rad/').filter((id) => G.tem('mesas-rad/' + id + '/mesa.json'))),
    mesaLer: (id) => { const p = pastaMesa(id), j = p && G.texto(p + 'mesa.json'); return j ? JSON.stringify({ json: j, imagens: G.listar(p).map(base).filter((n) => IMG_MESA.test(n)) }) : ''; },
    mesaSalvar: (id, j) => { if (!ID_MESA.test(id || '') || j.length > 1 << 20) return false; G.gravarTexto(pastaMesa(id) + 'mesa.json', j).catch(nada); return true; },
    mesaApagar: (id) => { if (!ID_MESA.test(id || '')) return false; G.apagarPasta(pastaMesa(id)).catch(nada); return true; },
    mesaDuplicar: (de, para) => { const a = pastaMesa(de), b = pastaMesa(para); if (!a || !b || !G.tem(a + 'mesa.json') || G.listar(b).length) return false; G.gravarTexto(b + 'mesa.json', G.texto(a + 'mesa.json')).catch(nada); G.listar(a).filter((p) => IMG_MESA.test(base(p))).forEach((p) => porImagem(b + base(p), G.quente(p))); return true; },
    mesaExportar: (id, nome) => exportar('mesaRadExportada', 'Mesa', async () => { if (!ID_MESA.test(id || '') || !G.tem(pastaMesa(id) + 'mesa.json')) throw new Error('mesa não encontrada'); const z = new ZIP.Fazer(); await zipar(z, pastaMesa(id), '', (n) => n === 'mesa.json' || IMG_MESA.test(n)); return arquivo(z.fim(), nomeArq('Mesa ' + nome, '.zip')); }),
    imagemLer: (id, n) => G.quente(imgMesa(id, n)), imagemApagar: (id, n) => { const p = imgMesa(id, n); if (!p || !G.tem(p)) return false; G.apagarLista([p]).catch(nada); return true; },
    imagemGuardar: (id, n, b64) => { const p = imgMesa(id, n); if (!p || b64.length > (16 << 20)) return false; porImagem(p, b64); return true; }
  };
  function porImagem(p, b64) { G.gravar(p, G.deB64(b64)).catch((e) => chamar('falar', 'Não consegui guardar a imagem: ' + msg(e) + '.', true)); }
})();
