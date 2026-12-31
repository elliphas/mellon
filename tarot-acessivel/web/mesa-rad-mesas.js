// Mesas radiônicas: as mesas, as cartas, o atendimento, a emissão, a limpeza e o relato.
// Como tirar tudo: no começo de mesa-rad.js. O modelo e o formato do arquivo: mesa-rad-dados.js. A leitura do movimento: MesaRadMotor.
//
// Guardado: cada mesa em files/mesas-rad/ID (MesaArquivos.java); os atendimentos em mesa-rad.json, com o resto do experimento:
//   { id, perfil, mesaId, mesaNome, pessoaId, data, antes, depois, tirados: { idMovimento: { nome, toques, cartas: [{ id, nome, comando, emissao, emitida }] } },
//     limpeza: null | { inicio, dias, feitos: { 1: 'aaaa-mm-dd' }, notas: { 1: '' } }, recado, comandos }
//   A carta tirada leva uma cópia dos textos, para o atendimento continuar inteiro se a mesa for apagada; enquanto ela existe, vale o que está nela.
//   O nome e o nascimento ficam só na ficha do Ânima (consulentes.js).
// O mesa.json passa por validar toda vez que é lido, e todo texto entra na tela como texto, nunca como HTML.
(() => {
  if (A.pc || !window.MesaRadMotor) return;
  const K = window.MesaRadMotor, D = MesaRadDados, g = K.g;

  // ------------------------------------------------------------ arquivos: o Java ou, no navegador, a memória
  const mem = window.__mesasRadTeste = { pastas: {}, exportadas: [] };
  const arq = K.N.mesaIds ? K.N : {
    mesaIds: () => JSON.stringify(Object.keys(mem.pastas).filter((k) => mem.pastas[k]['mesa.json'] !== undefined)),
    mesaLer: (id) => { const p = mem.pastas[id]; return p ? JSON.stringify({ json: p['mesa.json'], imagens: Object.keys(p).filter((n) => n !== 'mesa.json') }) : ''; },
    mesaSalvar: (id, j) => { (mem.pastas[id] = mem.pastas[id] || {})['mesa.json'] = j; return true; },
    mesaApagar: (id) => delete mem.pastas[id],
    mesaDuplicar: (a, b) => { mem.pastas[b] = Object.assign({}, mem.pastas[a]); return true; },
    mesaExportar: (id, nome, modo) => { mem.exportadas.push({ id, nome, modo }); setTimeout(() => window.mesaRadExportada(true, modo === 'guardar' ? 'Guardei na pasta Download.' : ''), 30); },
    imagemLer: (id, n) => (mem.pastas[id] || {})[n] || '',
    imagemGuardar: (id, n, b) => { (mem.pastas[id] = mem.pastas[id] || {})[n] = b; return true; },
    imagemApagar: (id, n) => { if (mem.pastas[id]) delete mem.pastas[id][n]; return true; }
  };

  // ------------------------------------------------------------ as mesas
  let mesas = []; // [{ id, mesa }]
  const novoId = (() => { let n = Date.now(); return (letra) => letra + (n++).toString(36); })();
  const ler = (id) => { const c = arq.mesaLer(id); if (!c) throw new Error('não consegui ler a mesa'); const v = JSON.parse(c); return Object.assign(D.validar(v.json), { imagens: v.imagens }); };
  // A imagem pode vir embutida no mesa.json (data:image/...;base64,...): na importação ela vira arquivo, e por isso o mesa.json
  // importado pode ter até 30 megabytes. Depois de tiradas as imagens, o que sobra continua no limite de 1 megabyte (validar).
  // Fica aqui, e não em mesa-rad-dados.js, porque mudança em web/*dados.js republica o conector.
  /** Devolve { texto, imagens: [{ nome, b64 }] }, com o nome no lugar do conteúdo. usados = nomes que já vieram no .zip.
   *  Sem nada embutido, ou com o texto estragado, ele volta igual, e validar diz o motivo. */
  function separarEmbutidas(texto, usados) {
    const igual = { texto, imagens: [] }, objeto = (x) => !!x && typeof x === 'object' && !Array.isArray(x);
    let o;
    try { o = JSON.parse(texto.replace(/^\uFEFF/, '')); } catch (e) { return igual; }
    if (!objeto(o) || o.formato !== D.FORMATO) return igual;
    const nomes = new Set((usados || []).map((n) => n.replace(/\.\w+$/, ''))), feitas = new Map(), imagens = [];
    const tirar = (x) => {
      if (!objeto(x) || typeof x.imagem !== 'string' || x.imagem.length < 64) return;
      let nome = feitas.get(x.imagem);
      if (!nome) {
        const b64 = x.imagem.replace(/^\s*data:[^,]{0,100};base64,/i, '').replace(/\s+/g, '');
        const tipo = b64.startsWith('/9j/') ? 'jpg' : b64.startsWith('iVBORw0KGgo') ? 'png' : b64.startsWith('UklGR') ? 'webp' : ''; // o começo do arquivo diz o tipo
        if (!tipo || !/^[A-Za-z0-9+/]+={0,2}$/.test(b64)) return;
        let n = 1; while (nomes.has('embutida-' + n)) n++;
        nomes.add('embutida-' + n); nome = 'embutida-' + n + '.' + tipo;
        feitas.set(x.imagem, nome); imagens.push({ nome, b64 });
      }
      x.imagem = nome;
    };
    const lista = (v) => (Array.isArray(v) ? v : []);
    tirar(o.desenho); tirar(o.foto); lista(o.movimentos).forEach((m) => lista(m && m.cartas).forEach(tirar));
    return imagens.length ? { texto: JSON.stringify(o), imagens } : igual;
  }
  /** A mesa que acabou de chegar: a imagem embutida no mesa.json é guardada como arquivo antes da conferência. */
  function lerImportada(id) {
    const c = arq.mesaLer(id); if (!c) throw new Error('não consegui ler a mesa');
    const v = JSON.parse(c), s = separarEmbutidas(v.json, v.imagens);
    s.imagens.forEach((i) => { if (arq.imagemGuardar(id, i.nome, i.b64)) v.imagens.push(i.nome); }); // a que não couber conta como falta
    return Object.assign(D.validar(s.texto), { imagens: v.imagens });
  }
  function carregar() {
    mesas = [];
    JSON.parse(arq.mesaIds() || '[]').forEach((id) => { try { mesas.push({ id, mesa: ler(id).mesa }); } catch (e) { /* estragada: fica de fora, sem apagar */ } });
    prontas();
    mesas.sort((a, b) => a.mesa.nome.localeCompare(b.mesa.nome, 'pt-BR'));
  }
  /** Põe as mesas que vêm prontas, uma vez cada. Não mexe em mesa que já exista, a não ser a em branco das versões antigas, se ninguém a mudou: ela só ganha o desenho. */
  function prontas() {
    const nova = MesaRadProntas.LISTA.filter((x) => !g.prontas[x.k]); if (!nova.length) return;
    for (const x of nova) {
      if (mesas.some((m) => m.id === x.id || m.mesa.desenho.imagem === x.imagem)) { g.prontas[x.k] = true; continue; } // veio na cópia de segurança
      const mesa = x.mesa(), branca = x.nomeAntigo && JSON.stringify(D.validar(JSON.stringify(D.mesaNova(x.nomeAntigo))).mesa), velha = branca && mesas.find((m) => JSON.stringify(m.mesa) === branca), id = velha ? velha.id : x.id;
      if (!velha && mesas.some((m) => m.mesa.nome === mesa.nome)) mesa.nome += ', pronta';
      if (!arq.mesaSalvar(id, JSON.stringify(mesa, null, 2))) continue; // sem espaço: tenta de novo na próxima vez
      const b = MesaRadProntas.imagem(x); if (b && arq.imagemGuardar(id, x.imagem, b)) { mesa.desenho.imagem = x.imagem; arq.mesaSalvar(id, JSON.stringify(mesa, null, 2)); }
      if (velha) velha.mesa = mesa; else mesas.push({ id, mesa }); g.prontas[x.k] = true;
    }
    K.gravar();
  }
  const S = { mesaId: '', movId: '', cartaId: '', atId: '', pos: 0 };
  const mesaDe = (id) => { const x = mesas.find((m) => m.id === id); return x ? x.mesa : null; };
  const aMesa = () => mesaDe(S.mesaId);
  const oMov = () => { const m = aMesa(); return m && m.movimentos.find((x) => x.id === S.movId); };
  let relogioSalvar = 0, porSalvar = '';
  function salvarJa() {
    clearTimeout(relogioSalvar); if (!porSalvar) return true;
    const id = porSalvar, m = mesaDe(id); porSalvar = ''; if (!m) return true;
    if (!m.nome) m.nome = 'Mesa sem nome';
    const foi = arq.mesaSalvar(id, JSON.stringify(m, null, 2));
    if (!foi) falar('Não consegui guardar a mesa. Pode faltar espaço no celular.', true);
    return foi;
  }
  const salvarLogo = () => { porSalvar = S.mesaId; clearTimeout(relogioSalvar); relogioSalvar = setTimeout(salvarJa, 400); };
  const salvarMesa = () => { porSalvar = S.mesaId; return salvarJa(); };

  // ------------------------------------------------------------ imagens
  /** Vira JPEG de até 1400 pontos, já na posição certa. Devolve base64 ou lança. */
  function normalizar(url) {
    return new Promise((ok, erro) => {
      const i = new Image();
      i.onerror = () => erro(new Error('não consegui abrir a imagem'));
      i.onload = () => {
        try {
          const k = Math.min(1, 1400 / Math.max(i.naturalWidth, i.naturalHeight)), c = document.createElement('canvas');
          if (!(i.naturalWidth > 0)) throw new Error('não consegui abrir a imagem');
          c.width = Math.max(1, Math.round(i.naturalWidth * k)); c.height = Math.max(1, Math.round(i.naturalHeight * k));
          const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(i, 0, 0, c.width, c.height);
          ok(c.toDataURL('image/jpeg', 0.85).split(',')[1]);
        } catch (e) { erro(e); }
      };
      i.src = url;
    });
  }
  const urlDe = (pasta, nome) => { const b = nome && arq.imagemLer(pasta, nome); return b ? 'data:image/' + (/png$/.test(nome) ? 'png' : /webp$/.test(nome) ? 'webp' : 'jpeg') + ';base64,' + b : ''; };
  function tirarSobras(id) { // imagem que nenhuma parte da mesa usa mais
    const m = mesaDe(id), usadas = new Set(D.imagensDe(m)); JSON.parse(arq.mesaLer(id)).imagens.forEach((n) => { if (!usadas.has(n)) arq.imagemApagar(id, n); });
  }

  // ------------------------------------------------------------ importar e mandar
  let pedindo = false;
  const importar = () => { pedindo = true; falar('Escolha o arquivo .zip da mesa.'); A.importarBaralho(); };
  const antesDaMesa = window.baralhoImportado;
  window.baralhoImportado = (id, erro) => { // o mesmo botão de abrir arquivo dos baralhos: aqui só chega o que não era uma mesa
    const era = pedindo; pedindo = false;
    if (!era || id || erro === 'perfil') { antesDaMesa(id, erro); return; }
    if (erro !== 'cancelado') falar('Não consegui importar a mesa: ' + (/não é um baralho/.test(erro) ? 'o arquivo não tem um mesa.json' : erro) + '. Nada mudou.', true);
  };
  window.mesaRadImportada = async (id) => {
    pedindo = false;
    let v;
    try { v = lerImportada(id); } catch (e) { arq.mesaApagar(id); falar('Não consegui importar a mesa: ' + e.message + '. Nada mudou.', true); return; }
    const { mesa, avisos, imagens } = v, feitas = {}, dadas = new Set(); let faltam = 0;
    for (const x of [mesa.desenho, mesa.foto].concat(D.todasAsCartas(mesa))) {
      const n = x.imagem; if (!n) continue;
      if (feitas[n] === undefined) {
        const base = n.replace(/\.\w+$/, ''), tem = imagens.includes(n) ? n : imagens.find((i) => i.replace(/\.\w+$/, '') === base);
        feitas[n] = '';
        try { if (tem) { const b = await normalizar(urlDe(id, tem)); const raizNome = 'i-' + base.replace(/^i-/, '').slice(0, 50); let novo = raizNome + '.jpg'; for (let k = 2; dadas.has(novo) || (novo !== tem && imagens.includes(novo)); k++) novo = raizNome + '-' + k + '.jpg'; dadas.add(novo); if (arq.imagemGuardar(id, novo, b)) feitas[n] = novo; } } catch (e) { /* conta como falta */ }
        if (!feitas[n]) faltam++;
      }
      x.imagem = feitas[n];
    }
    mesas = mesas.filter((m) => m.id !== id).concat({ id, mesa });
    if (!arq.mesaSalvar(id, JSON.stringify(mesa, null, 2))) { arq.mesaApagar(id); mesas = mesas.filter((m) => m.id !== id); falar('Não consegui guardar a mesa. Pode faltar espaço no celular.', true); return; }
    tirarSobras(id);
    if (faltam) avisos.push(faltam + (faltam === 1 ? ' imagem não veio ou não abriu.' : ' imagens não vieram ou não abriram.'));
    const n = D.todasAsCartas(mesa).length, t = 'Mesa ' + mesa.nome + ' recebida, com ' + mesa.movimentos.length + (mesa.movimentos.length === 1 ? ' movimento e ' : ' movimentos e ') + n + (n === 1 ? ' carta.' : ' cartas.');
    S.mesaId = id; S.avisos = avisos; ir('mr-mesa');
    falar(t + (avisos.length ? ' Há ' + avisos.length + (avisos.length === 1 ? ' aviso' : ' avisos') + ' na tela.' : ''), true);
  };
  window.mesaRadExportada = (ok, msg) => { if (!ok) falar('Não consegui: ' + msg, true); else if (msg) falar(msg, true); };
  const mandar = (modo) => { if (!salvarJa()) return; falar('Preparando o arquivo da mesa.'); arq.mesaExportar(S.mesaId, aMesa().nome, modo); };

  // ------------------------------------------------------------ peças de tela
  let conta = 0;
  function h(tag, p, ...filhos) {
    const e = document.createElement(tag);
    Object.entries(p || {}).forEach(([k, v]) => { if (v === undefined || v === null || v === false) return; if (k === 'texto') e.textContent = v; else if (k.startsWith('on')) e[k] = v; else if (k === 'classe') e.className = v; else e.setAttribute(k, v === true ? '' : v); });
    e.append(...filhos.flat().filter((f) => f !== null && f !== undefined && f !== '' && f !== false)); return e;
  }
  const p = (t, classe, id) => h('p', { texto: t, classe, id });
  const ajuda = (t) => p(t, 'ajuda');
  const botao = (t, onclick, classe, id) => h('button', { texto: t, onclick, classe, id });
  const sub = (t, id) => h('h3', { texto: t, id, tabindex: id ? '-1' : null });
  const lista = (itens) => h('ul', { classe: 'lista' }, itens.map((i) => h('li', null, i)));
  const paragrafos = (t) => t.split('\n').filter((l) => l.trim()).map((l) => p(l));
  /** Botão que abre e fecha um trecho; o conteúdo só existe aberto, então as imagens só carregam quando pedidas. */
  function abrivel(rotulo, dentro) {
    const id = 'mr-ab' + (++conta), caixa = h('div', { id, hidden: true }), b = botao(rotulo, () => { const abre = caixa.hidden; caixa.hidden = !abre; caixa.replaceChildren(...(abre ? dentro() : [])); b.setAttribute('aria-expanded', String(abre)); });
    b.setAttribute('aria-expanded', 'false'); b.setAttribute('aria-controls', id); return [b, caixa];
  }
  const focar = (id) => setTimeout(() => { const e = $(id); if (e) e.focus(); }, 90);
  /** tipo: 'texto', 'longo' ou 'numero' (com de e ate; vazio vira null quando `vazio`). Guarda sozinho a cada letra. */
  function campo(rotulo, valor, tipo, aoMudar, op) {
    op = op || {}; const id = op.id || 'mr-f' + (++conta);
    const e = tipo === 'longo' ? h('textarea', { id, rows: op.linhas || 4, maxlength: op.max || D.MAX.texto }) : h('input', { id, type: tipo === 'numero' ? 'number' : 'text', autocomplete: 'off', maxlength: tipo === 'texto' ? op.max || D.MAX.nome : null, min: op.de, max: op.ate, inputmode: tipo === 'numero' ? 'numeric' : op.teclado });
    e.value = valor === null || valor === undefined ? '' : valor;
    if (tipo !== 'numero') e.oninput = () => aoMudar(tipo === 'longo' ? e.value : e.value.trim());
    else e.onchange = () => {
      const v = e.value.trim() === '' && op.vazio && !e.validity.badInput ? null : Math.round(Number(e.value));
      if (v !== null && (e.value.trim() === '' || !(v >= op.de && v <= op.ate))) { e.value = valor === null ? '' : valor; falar('Use de ' + op.de + ' a ' + op.ate + (op.vazio ? ', ou deixe em branco' : '') + '. Voltei para ' + (e.value || 'em branco') + '.', true); return; }
      valor = v; e.value = v === null ? '' : v; aoMudar(v); falar('Guardado.');
    };
    return [h('label', { for: id, texto: rotulo }), e];
  }
  const marca = (rotulo, sim, aoMudar) => { const id = 'mr-f' + (++conta), i = h('input', { type: 'checkbox', id, onchange: () => aoMudar(i.checked, i) }); i.checked = sim; return h('label', { classe: 'marca', for: id }, i, ' ' + rotulo); };
  /** Mostra uma imagem. Sem descrição escrita, diz isso em vez de deixar o leitor de tela no silêncio. */
  const figura = (pasta, q, nome) => { const u = urlDe(pasta, q.imagem); return u ? h('img', { classe: 'mr-img', src: u, alt: q.descricao || nome + ', sem descrição escrita' }) : null; };
  /** Escolher, trocar e tirar uma imagem. guardarEm: { pasta, nome() }. */
  function editarImagem(rotulo, pasta, atual, alt, aoMudar) {
    const caixa = h('div', { classe: 'mr-quadro' }), id = 'mr-im' + (++conta);
    const entrada = h('input', { type: 'file', accept: 'image/*', hidden: true, 'aria-hidden': 'true', tabindex: '-1' });
    entrada.onchange = async () => {
      const f = entrada.files[0]; entrada.value = ''; if (!f) return;
      const u = URL.createObjectURL(f);
      try {
        const nome = novoId('f') + '.jpg'; if (!arq.imagemGuardar(pasta, nome, await normalizar(u))) throw new Error('não consegui guardar');
        atual = nome; aoMudar(nome); montar(); falar(rotulo + ': imagem guardada.'); focar(id);
      } catch (e) { falar('Não deu: ' + e.message + '. Nada mudou.', true); }
      URL.revokeObjectURL(u);
    };
    function montar() {
      const u = urlDe(pasta, atual);
      caixa.replaceChildren(entrada, u ? h('img', { classe: 'mr-img', src: u, alt: alt() }) : p(rotulo + ': sem imagem.', 'ajuda'),
        botao((u ? 'Trocar: ' : 'Escolher: ') + rotulo.toLowerCase(), () => entrada.click(), '', id),
        ...(u ? [botao('Tirar: ' + rotulo.toLowerCase(), () => { atual = ''; aoMudar(''); montar(); falar('Imagem tirada.'); focar(id); })] : []));
    }
    montar(); return caixa;
  }

  // ------------------------------------------------------------ telas
  const TELAS = {}, montadas = [];
  function redesenhar(nome) { const t = $('tela-' + nome); if (!t) return; const r = TELAS[nome](); if (!r) { setTimeout(voltar, 0); return; } t.querySelector('h2').textContent = r[0]; t.querySelector('.mr-corpo').replaceChildren(...r.slice(1).flat(2).filter((x) => x !== null && x !== undefined && x !== '' && x !== false)); }
  const aqui = (foco) => { redesenhar(telaAtual); if (foco) focar(foco); };

  // -------- a primeira tela
  const doPerfil = () => g.atendimentos.filter((a) => a.perfil === perfilId);
  const nomeDaPessoa = (a) => { const c = csConsulente(a.pessoaId); return c ? c.nome : 'pessoa com a ficha apagada'; };
  TELAS['mr-mesas'] = () => {
    salvarJa(); carregar(); S.avisos = null;
    const ats = doPerfil().slice().reverse(), hoje = D.dataDe(new Date());
    return ['Mesas radiônicas', p('Duas mesas vêm prontas para você completar: a do Arcanjo Miguel e a de Tranca-Rua das Almas. Dá para editar, duplicar e apagar. O que está em branco espera você escrever.'),
      sub('Suas mesas'), mesas.length ? lista(mesas.map((x) => botao(x.mesa.nome, () => { S.mesaId = x.id; S.avisos = null; ir('mr-mesa'); }))) : ajuda('Nenhuma mesa.'),
      botao('Criar uma mesa', async () => {
        const nome = await perguntar('Nome da mesa nova', { campo: true, rotulo: 'Nome', sim: 'Criar' }); if (!nome) return;
        const id = novoId('m'), mesa = D.mesaNova(nome.slice(0, D.MAX.nome)); mesas.push({ id, mesa }); S.mesaId = id; if (!salvarMesa()) return;
        S.avisos = null; ir('mr-editar'); falar('Mesa ' + mesa.nome + ' criada, com três movimentos e 27 cartas em branco.');
      }), botao('Importar uma mesa (arquivo .zip)', importar), botao('Como montar o arquivo de uma mesa', () => ir('mr-formato')),
      sub('Atendimentos'), ats.length ? lista(ats.map((a) => botao(nomeDaPessoa(a) + ', ' + a.mesaNome + ', ' + D.dataFalada(a.data) + (a.limpeza ? '. ' + D.textoLimpeza(a.limpeza, hoje) : ''), () => { S.atId = a.id; ir('mr-at'); }))) : ajuda('Nenhum atendimento. Para começar, abra uma mesa.'),
      ajuda('Os atendimentos e as fotos das pessoas ficam só neste celular, fora da cópia de segurança. As mesas entram na cópia.'),
      sub('Leitura'), botao('Leitura do movimento: caminho, teste e ajustes', () => ir('mesa-rad'))];
  };

  // -------- uma mesa
  const oQueFalta = (m) => { const f = D.faltaPreencher(m); return f.length ? 'Falta preencher: ' + f.join('; ') + '.' : 'Tudo preenchido.'; };
  TELAS['mr-mesa'] = () => {
    salvarJa(); const m = aMesa(); if (!m) return null;
    return [m.nome, S.avisos && S.avisos.length ? h('div', { classe: 'caixa' }, sub('Avisos da importação'), lista(S.avisos.map((a) => p(a)))) : null,
      figura(S.mesaId, m.desenho, 'Desenho da mesa'), figura(S.mesaId, m.foto, 'Foto da mesa'), paragrafos(m.descricao), m.preco ? p('Preço: ' + m.preco) : null, ajuda(oQueFalta(m)),
      botao('Começar um atendimento', () => { S.pessoa = ''; ir('mr-novo'); }, 'principal'), botao('Editar esta mesa', () => ir('mr-editar')),
      sub('Cartas'), m.movimentos.map((v) => abrivel(v.nome + ', ' + v.cartas.length + (v.cartas.length === 1 ? ' carta' : ' cartas'), () => [...paragrafos(v.descricao),
        h('ul', { classe: 'mr-grade' }, v.cartas.map((c) => h('li', { classe: 'mr-carta' }, figura(S.mesaId, c, c.nome), h('span', { texto: c.nome }))))])),
      sub('Levar e guardar'), botao('Mandar esta mesa', () => mandar('mandar')), botao('Guardar na pasta Download', () => mandar('guardar')), ajuda('O arquivo leva tudo o que está na mesa, também o preço. Não leva pessoas nem atendimentos.'),
      botao('Duplicar esta mesa', () => {
        const id = novoId('m'), nova = JSON.parse(JSON.stringify(m)); nova.nome = (m.nome + ', cópia').slice(0, D.MAX.nome);
        if (!arq.mesaDuplicar(S.mesaId, id)) { falar('Não consegui duplicar.', true); return; }
        mesas.push({ id, mesa: nova }); S.mesaId = id; S.avisos = null; if (salvarMesa()) { aqui(); $('tela-mr-mesa').querySelector('h2').focus(); falar('Pronto. Você está em ' + nova.nome + '.'); }
      }),
      botao('Apagar esta mesa', async () => {
        if (!await perguntar('Apagar a mesa ' + m.nome + ', com as cartas e as imagens? Os atendimentos feitos com ela continuam. Não dá para desfazer.', { sim: 'Apagar' })) return;
        if (!arq.mesaApagar(S.mesaId)) { falar('Não consegui apagar.', true); return; }
        mesas = mesas.filter((x) => x.id !== S.mesaId); falar('Mesa apagada.'); voltar();
      }, 'perigo')];
  };
  const trocaImagem = (q) => (n) => { q.imagem = n; salvarMesa(); tirarSobras(S.mesaId); };
  const camposDaImagem = (rotulo, q) => [editarImagem(rotulo, S.mesaId, q.imagem, () => q.descricao || rotulo + ', sem descrição escrita', trocaImagem(q)), campo(rotulo + ': descrição em texto, para quem não vê', q.descricao, 'longo', (v) => { q.descricao = v; salvarLogo(); }, { linhas: 3 })];
  TELAS['mr-editar'] = () => {
    const m = aMesa(); if (!m) return null;
    return ['Editar ' + m.nome, ajuda('Tudo se guarda sozinho.'), campo('Nome da mesa', m.nome, 'texto', (v) => { m.nome = v; salvarLogo(); }), campo('Descrição', m.descricao, 'longo', (v) => { m.descricao = v; salvarLogo(); }),
      campo('Preço (não vai no relato)', m.preco, 'texto', (v) => { m.preco = v; salvarLogo(); }, { max: D.MAX.preco }),
      sub('Desenho e foto'), camposDaImagem('Desenho da mesa', m.desenho), camposDaImagem('Foto da mesa', m.foto),
      sub('Movimentos'), lista(m.movimentos.map((v) => botao(v.nome + ', ' + v.cartas.length + (v.cartas.length === 1 ? ' carta' : ' cartas'), () => { S.movId = v.id; ir('mr-mov'); }))),
      botao('Acrescentar um movimento', async () => {
        if (m.movimentos.length >= D.MAX.movimentos) { falar('O limite é de ' + D.MAX.movimentos + ' movimentos.', true); return; }
        const nome = await perguntar('Nome do movimento novo', { campo: true, rotulo: 'Nome', sim: 'Acrescentar' }); if (!nome) return;
        const v = D.movimentoNovo(D.idLivre(m, 'v'), nome.slice(0, D.MAX.nome - 5), D.idLivre(m, 'c')); v.toques = Math.min(D.MAX.toques, m.movimentos.length + 1); m.movimentos.push(v); S.movId = v.id; if (salvarMesa()) ir('mr-mov');
      }),
      sub('Emissão'), campo('De quantos em quantos segundos vibra durante a emissão (0 é nunca)', m.pulso, 'numero', (v) => { m.pulso = v; salvarMesa(); }, { de: 0, ate: D.MAX.pulso }),
      sub('Limpeza'), campo('Quantos dias dura', m.limpeza.dias, 'numero', (v) => { m.limpeza.dias = v; salvarMesa(); }, { de: 1, ate: D.MAX.dias }), campo('O que fazer em cada dia', m.limpeza.texto, 'longo', (v) => { m.limpeza.texto = v; salvarLogo(); })];
  };
  TELAS['mr-mov'] = () => {
    const m = aMesa(), v = m && oMov(); if (!v) return null;
    return [v.nome, campo('Nome do movimento', v.nome, 'texto', (t) => { v.nome = t || 'Movimento'; salvarLogo(); }), campo('Descrição', v.descricao, 'longo', (t) => { v.descricao = t; salvarLogo(); }),
      campo('Quantas cartas sugerir na tiragem', v.tiragem, 'numero', (n) => { v.tiragem = n; salvarMesa(); }, { de: 1, ate: v.cartas.length }), campo('Quantos toques tem a vibração desta etapa', v.toques, 'numero', (n) => { v.toques = n; salvarMesa(); toques(n); }, { de: 1, ate: D.MAX.toques }),
      botao('Sentir a vibração desta etapa', () => { toques(v.toques); falar(v.toques + (v.toques === 1 ? ' toque.' : ' toques.')); }),
      sub('Cartas'), lista(v.cartas.map((c) => botao(c.nome + (c.comando ? '' : ', sem comando'), () => { S.cartaId = c.id; ir('mr-carta'); }))),
      botao('Acrescentar uma carta', () => { if (v.cartas.length >= D.MAX.cartas) { falar('O limite é de ' + D.MAX.cartas + ' cartas por movimento.', true); return; } const c = D.cartaNova(D.idLivre(m, 'c'), (v.nome + ' ' + (v.cartas.length + 1)).slice(0, D.MAX.nome)); v.cartas.push(c); S.cartaId = c.id; if (salvarMesa()) ir('mr-carta'); }),
      botao('Usar o mesmo tempo em todas as cartas', async () => {
        const t = await perguntar('Tempo de emissão, em segundos, para as ' + v.cartas.length + ' cartas de ' + v.nome, { campo: true, rotulo: 'Segundos', sim: 'Usar' }); if (!t) return;
        const n = Math.round(Number(t.replace(',', '.'))); if (!(n >= 1 && n <= D.MAX.emissao)) { falar('Use de 1 a ' + D.MAX.emissao + '. Nada mudou.', true); return; }
        v.cartas.forEach((c) => { c.emissao = n; }); if (salvarMesa()) falar('Pronto, ' + n + ' segundos em cada carta.');
      }),
      m.movimentos.length > 1 ? botao('Apagar este movimento', async () => { if (!await perguntar('Apagar ' + v.nome + ' com as cartas dele? Não dá para desfazer.', { sim: 'Apagar' })) return; m.movimentos = m.movimentos.filter((x) => x !== v); salvarMesa(); tirarSobras(S.mesaId); falar('Movimento apagado.'); voltar(); }, 'perigo') : null];
  };
  TELAS['mr-carta'] = () => {
    const m = aMesa(), v = m && oMov(), i = v ? v.cartas.findIndex((c) => c.id === S.cartaId) : -1; if (i < 0) return null;
    const c = v.cartas[i], para = (k) => { S.cartaId = v.cartas[k].id; aqui(); $('tela-mr-carta').querySelector('h2').focus(); window.scrollTo(0, 0); };
    return [c.nome, ajuda('Carta ' + (i + 1) + ' de ' + v.cartas.length + ' de ' + v.nome + '.'), campo('Nome da carta', c.nome, 'texto', (t) => { c.nome = t || v.nome + ' ' + (i + 1); salvarLogo(); }), campo('Comando, lido em voz alta antes de emitir', c.comando, 'longo', (t) => { c.comando = t; salvarLogo(); }, { linhas: 6 }), ajuda('Onde você escrever [nome], entre colchetes, entra o nome da pessoa atendida.'),
      campo('Tempo de emissão, em segundos (em branco: até você encerrar)', c.emissao, 'numero', (n) => { c.emissao = n; salvarMesa(); }, { de: 1, ate: D.MAX.emissao, vazio: true }),
      camposDaImagem('Imagem da carta', c), i < v.cartas.length - 1 ? botao('Próxima carta', () => para(i + 1), 'principal') : null, i ? botao('Carta anterior', () => para(i - 1)) : null,
      v.cartas.length > 1 ? botao('Apagar esta carta', async () => { if (!await perguntar('Apagar a carta ' + c.nome + '? Não dá para desfazer.', { sim: 'Apagar' })) return; v.cartas.splice(i, 1); v.tiragem = Math.min(v.tiragem, v.cartas.length); salvarMesa(); tirarSobras(S.mesaId); falar('Carta apagada.'); voltar(); }, 'perigo') : null];
  };
  TELAS['mr-formato'] = () => ['Montar o arquivo de uma mesa',
    p('O arquivo é um .zip com um texto chamado mesa.json e, se você quiser, as imagens.'),
    p('O jeito mais fácil: abra uma mesa, toque em Mandar esta mesa, mude o mesa.json no computador, junte as imagens e faça o .zip de novo. Depois, Importar uma mesa.'),
    p('No mesa.json: formato tem de ficar como está; nome é obrigatório; movimentos vai de 1 a ' + D.MAX.movimentos + ', com 1 a ' + D.MAX.cartas + ' cartas cada. O resto pode ficar em branco.'),
    p('Em cada carta: nome, comando, emissao (segundos, ou null para encerrar na mão), imagem (o nome do arquivo) e descricao (o que se vê, em palavras).'),
    p('Imagens em jpg, png ou webp, até 12 megabytes cada. No nome do arquivo, só letras sem acento, números e hífen.'),
    p('Se algo estiver errado, o aplicativo diz o que é e não muda nada.'),
    botao('Copiar um mesa.json em branco', () => K.copiar(JSON.stringify(D.mesaNova('Minha mesa'), null, 2), 'Modelo copiado. Cole num arquivo chamado mesa.json.'))];

  // ------------------------------------------------------------ atendimento
  const oAt = () => g.atendimentos.find((a) => a.id === S.atId) || null;
  TELAS['mr-novo'] = () => {
    const m = aMesa(); if (!m) return null;
    const c = csConsulente(S.pessoa), nova = !c, v = S.nova = { nome: '', nasc: c && c.nasc ? D.dataFalada(c.nasc) : '' };
    const sel = h('select', { id: 'mr-pessoa' }, h('option', { value: '', texto: 'Pessoa nova' }), consulentes.slice().sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR')).map((x) => h('option', { value: x.id, texto: x.nome })));
    sel.value = S.pessoa || ''; sel.onchange = () => { S.pessoa = sel.value; aqui('mr-pessoa'); };
    const nasc = campo('Data de nascimento, por exemplo 25/03/1990', v.nasc, 'texto', (t) => { v.nasc = t; }, { id: 'mr-nasc', teclado: 'numeric' });
    if (c && c.nasc) nasc[1].readOnly = true;
    return ['Novo atendimento', p('Mesa: ' + m.nome), h('label', { for: 'mr-pessoa', texto: 'Pessoa' }), sel, nova ? campo('Nome', '', 'texto', (t) => { v.nome = t; }, { id: 'mr-nome' }) : null, nasc,
      c && c.nasc ? ajuda('A data vem da ficha. Para mudar, abra a ficha da pessoa.') : null, ajuda('Usa as fichas do Ânima. Uma pessoa nova ganha uma ficha.'), botao('Começar', () => comecar(m, c, v), 'principal')];
  };
  function comecar(m, c, v) {
    const dt = clData(v.nasc), nasc = dt ? dt.y + '-' + String(dt.m).padStart(2, '0') + '-' + String(dt.d).padStart(2, '0') : '';
    if (!c && !v.nome) { falar('Escreva o nome.', true); $('mr-nome').focus(); return; }
    if (dt === undefined || (!c && !nasc)) { falar(v.nasc ? 'Não entendi a data. Escreva dia, mês e ano, por exemplo 25/03/1990.' : 'Escreva a data de nascimento.', true); $('mr-nasc').focus(); return; }
    if (!c) {
      const ha = csPorNome(v.nome, false);
      if (ha && ha.nasc && ha.nasc !== nasc) { falar('Já existe uma ficha de ' + ha.nome + ' com outra data. Escolha a ficha em Pessoa, ou escreva o nome completo.', true); $('mr-nome').focus(); return; }
      c = csPorNome(v.nome, true);
    }
    if (nasc && !c.nasc) { c.nasc = nasc; csSalvarC(); }
    const a = { id: novoId('a'), perfil: perfilId, mesaId: S.mesaId, mesaNome: m.nome, pessoaId: c.id, data: D.dataDe(new Date()), antes: null, depois: null, tirados: {}, limpeza: null, recado: '', comandos: false };
    g.atendimentos.push(a); if (!K.gravar()) { g.atendimentos.pop(); return; }
    S.atId = a.id; ir('mr-at', true); // Voltar leva à mesa, não ao formulário
  }
  /** A carta tirada, com os textos de agora se ela ainda está na mesa. */
  function cartaDe(a, t) { const m = mesaDe(a.mesaId), c = m && D.todasAsCartas(m).find((x) => x.id === t.id); return c ? Object.assign({}, t, c, { emitida: t.emitida, pasta: a.mesaId }) : Object.assign({ imagem: '', descricao: '' }, t); }
  /** Os movimentos do atendimento: os da mesa e, se ela mudou, os que só existem no que já foi tirado. */
  function movimentosDe(a) {
    const m = mesaDe(a.mesaId), l = m ? m.movimentos.map((v) => ({ id: v.id, v, nome: v.nome, toques: v.toques, cartas: (a.tirados[v.id] || { cartas: [] }).cartas })) : [];
    Object.keys(a.tirados).forEach((id) => { if (!l.some((x) => x.id === id)) l.push(Object.assign({ id, v: null }, a.tirados[id])); }); return l;
  }
  function tirar(a, v, cartas) { a.tirados[v.id] = { nome: v.nome, toques: v.toques, cartas: cartas.map((c) => ({ id: c.id, nome: c.nome, comando: c.comando, emissao: c.emissao, emitida: false })) }; return K.gravar(); }
  const filaDe = (a) => movimentosDe(a).flatMap((m) => m.cartas.map((t, i) => ({ m, t, i })));

  // o botão que ligou a leitura vira Parar enquanto ela dura
  let ativo = null;
  const mudouALeitura = (modo) => { if (!ativo) return; ativo.e.textContent = modo === 'nada' ? ativo.t : 'Parar'; if (modo === 'nada') ativo = null; };
  const comLeitura = (texto, fn, id) => { const e = botao(texto, async () => { const eu = ativo && ativo.e === e; if (ativo) { K.parar(); ativo = null; if (eu) { K.mudarEstado('Leitura parada. Nada mudou.'); return; } } await fn(() => { ativo = { e, t: texto }; }); }, '', id); return e; };
  const medida = (a, qual, rotulo, sem) => [p('Medida ' + rotulo + ': ' + (Number.isFinite(a[qual]) ? a[qual] + ' de 100.' : 'não feita.'), '', 'mr-med-' + qual),
    sem || !K.podeMedir() ? null : comLeitura('Medir ' + rotulo + ', pelo movimento', (liga) => { liga(); K.medir(g.passo, (v) => { a[qual] = v; K.gravar(); aqui('mr-h-' + qual); K.mudarEstado('Medida ' + rotulo + ': ' + v + ' de 100.'); }); }),
    botao('Escrever a medida ' + rotulo, async () => {
      const t = await perguntar('Medida ' + rotulo + ', de 0 a 100. Em branco, apaga.', { campo: true, rotulo: 'De 0 a 100', valor: Number.isFinite(a[qual]) ? String(a[qual]) : '', sim: 'Guardar' }); if (t === null) return;
      const n = t === '' ? null : Number(t); if (n !== null && !(Number.isInteger(n) && n >= 0 && n <= 100)) { falar('Use um número inteiro de 0 a 100. Nada mudou.', true); return; }
      a[qual] = n; if (K.gravar()) falar('Guardado.'); aqui('mr-h-' + qual);
    })];
  TELAS['mr-at'] = () => {
    const a = oAt(); if (!a) return null;
    ativo = null; K.usar({ estado: 'mr-at-estado', quali: 'mr-at-quali', mudou: mudouALeitura });
    const sem = K.falta(), pessoa = csConsulente(a.pessoaId), nome = nomeDaPessoa(a), hoje = D.dataDe(new Date());
    const passo = h('select', { id: 'mr-passo' }, [[10, 'De 10 em 10, 4 perguntas'], [5, 'De 5 em 5, até 5 perguntas'], [1, 'De 1 em 1, até 7 perguntas']].map(([v, t]) => h('option', { value: v, texto: t })));
    passo.value = g.passo; passo.onchange = () => { g.passo = Number(passo.value); if (K.gravar()) falar('Guardado.'); };
    return ['Atendimento de ' + nome, p(a.mesaNome + ', ' + D.dataFalada(a.data) + '.' + (pessoa && pessoa.nasc ? ' Nascimento: ' + D.dataFalada(pessoa.nasc) + '.' : '')),
      pessoa ? editarImagem('Foto da pessoa', 'pessoas', g.fotos[a.pessoaId] || '', () => 'Foto de ' + nome, (n) => { const velha = g.fotos[a.pessoaId]; if (n) g.fotos[a.pessoaId] = n; else delete g.fotos[a.pessoaId]; K.gravar(); if (velha) arq.imagemApagar('pessoas', velha); }) : null,
      sub('Leitura do movimento'), p(sem ? sem + ' Dá para escolher as cartas na lista e escrever as medidas.' : 'Caminho: ' + (K.noDedo() ? 'dedo na tela' : 'celular apoiado, mão leve') + '. A calibração é pedida na primeira vez.', '', 'mr-at-estado'), p(sem ? '' : 'Leitura parada.', '', 'mr-at-quali'),
      sem ? null : comLeitura('Calibrar de novo', (liga) => { liga(); K.recalibrar(); }), botao('Mudar o caminho ou os ajustes', () => ir('mesa-rad')),
      sub('Medida antes, opcional', 'mr-h-antes'), medida(a, 'antes', 'antes', sem), sem || !K.podeMedir() ? (sem ? null : ajuda('Para medir pelo movimento, algum movimento precisa querer dizer sim e outro, não. Isso fica nos ajustes da leitura.')) : [h('label', { for: 'mr-passo', texto: 'Precisão da medida' }), passo, ajuda('O aplicativo pergunta É 50 ou mais, e cada resposta sua, sim ou não, corta o que sobra ao meio.')],
      movimentosDe(a).map((m) => blocoDoMovimento(a, m, sem)),
      ajuda('O que decide as cartas é o movimento da mão: cada leitura diz quais cartas trocam de lugar, e, quando a mão para, ficam as primeiras. O aplicativo não sorteia, e com a mão parada nada muda de lugar.'),
      sub('Medida depois, opcional', 'mr-h-depois'), medida(a, 'depois', 'depois', sem),
      sub('Limpeza', 'mr-h-limpeza'), a.limpeza ? [p(D.textoLimpeza(a.limpeza, hoje)), botao('Abrir a limpeza', () => ir('mr-limpeza'))] : botao('Começar a limpeza de ' + diasDa(a) + (diasDa(a) === 1 ? ' dia' : ' dias') + ', hoje', () => { a.limpeza = { inicio: hoje, dias: diasDa(a), feitos: {}, notas: {} }; if (K.gravar()) ir('mr-limpeza'); }),
      sub('Relato'), botao('Relato para mandar', () => ir('mr-relato'), 'principal'),
      botao('Apagar este atendimento', async () => { if (!await perguntar('Apagar este atendimento? A ficha da pessoa e a mesa continuam. Não dá para desfazer.', { sim: 'Apagar' })) return; g.atendimentos = g.atendimentos.filter((x) => x !== a); if (K.gravar()) falar('Atendimento apagado.'); voltar(); }, 'perigo')];
  };
  const diasDa = (a) => { const m = mesaDe(a.mesaId); return m ? m.limpeza.dias : 21; };
  function blocoDoMovimento(a, m, sem) {
    const v = m.v, id = 'mr-h-' + m.id, tem = m.cartas.length;
    const trocar = async () => !tem || !!await perguntar('Trocar as cartas de ' + m.nome + ' que já saíram?', { sim: 'Trocar' });
    let quantas = v ? Math.min(tem || v.tiragem, v.cartas.length) : 0;
    return h('div', { classe: 'mr-etapa' }, sub(m.nome, id), v ? paragrafos(v.descricao) : ajuda('Este movimento não está mais na mesa.'),
      v ? campo('Quantas cartas tirar em ' + m.nome, quantas, 'numero', (n) => { quantas = n; }, { de: 1, ate: v.cartas.length }) : null,
      v && !sem ? comLeitura((tem ? 'Embaralhar de novo: ' : 'Embaralhar com a mão: ') + m.nome, async (liga) => {
        if (!await trocar()) return; liga();
        K.embaralhar(v.cartas.length, (ordem) => { const cs = ordem.slice(0, quantas).map((i) => v.cartas[i]); tirar(a, v, cs); aqui(id); K.mudarEstado(m.nome + (cs.length === 1 ? '. Saiu: ' : '. Saíram: ') + cs.map((c) => c.nome).join(', ') + '.'); });
      }) : null,
      v ? botao('Escolher na lista: ' + m.nome, () => { S.movId = v.id; ir('mr-escolher'); }) : null,
      tem ? h('ul', { classe: 'lista' }, m.cartas.map((t, i) => { const c = cartaDe(a, t), b = botao('', () => { S.pos = filaDe(a).findIndex((f) => f.t === t); ir('mr-emitir'); }), u = urlDe(c.pasta, c.imagem); if (u) b.append(h('img', { src: u, alt: '', classe: 'mr-mini' })); b.append(h('span', { texto: (i + 1) + '. ' + c.nome + (t.emitida ? ', emitida' : ', falta emitir') })); return h('li', null, b); })) : ajuda('Nenhuma carta ainda.'));
  }
  TELAS['mr-escolher'] = () => {
    const a = oAt(), m = a && mesaDe(a.mesaId), v = m && m.movimentos.find((x) => x.id === S.movId); if (!v) return null;
    const ids = () => (a.tirados[v.id] || { cartas: [] }).cartas;
    return ['Escolher em ' + v.nome, ajuda('Sugestão: ' + v.tiragem + (v.tiragem === 1 ? ' carta.' : ' cartas.') + ' A ordem é a em que você marca.'),
      v.cartas.map((c) => marca(c.nome, ids().some((t) => t.id === c.id), (sim) => { const l = ids().filter((t) => t.id !== c.id); if (sim) l.push({ id: c.id, nome: c.nome, comando: c.comando, emissao: c.emissao, emitida: false }); if (l.length) a.tirados[v.id] = { nome: v.nome, toques: v.toques, cartas: l }; else delete a.tirados[v.id]; if (K.gravar()) falar(l.length + (l.length === 1 ? ' escolhida.' : ' escolhidas.')); }))];
  };

  // ------------------------------------------------------------ emissão: lê o comando, vibra o ritmo da etapa e conta o tempo
  const toques = (n, ms) => K.toque([0].concat(...Array.from({ length: n }, (_, i) => (i ? [140, ms || 160] : [ms || 160]))));
  let em = null; // { ms, ult, proximo }, enquanto emite
  const acesa = (sim) => { if (K.N.acesa) K.N.acesa(sim); };
  function pararEmissao() { if (!em) return false; clearInterval(em.tique); em = null; acesa(false); return true; }
  TELAS['mr-emitir'] = () => {
    pararEmissao(); const a = oAt(), fila = a ? filaDe(a) : [], f = fila[S.pos]; if (!f) return null;
    const c = cartaDe(a, f.t), comando = D.comNome(c.comando, nomeDaPessoa(a)), m = mesaDe(a.mesaId), pulso = m ? m.pulso : 10, falta = (s) => (s >= 60 ? Math.floor(s / 60) + ' min ' + (s % 60) + ' s' : s + (s === 1 ? ' segundo' : ' segundos'));
    const tempo = p(c.emissao ? 'Tempo: ' + falta(c.emissao) + '.' : 'Sem tempo marcado: a emissão vai até você encerrar.', '', 'mr-em-tempo'), barra = h('div', { classe: 'mr-barra', 'aria-hidden': 'true' }, h('span')), e = botao(f.t.emitida ? 'Emitir de novo' : 'Ouvir o comando e emitir', toque, 'principal', 'mr-em-botao');
    const prox = S.pos + 1 < fila.length ? botao('Próxima carta: ' + cartaDe(a, fila[S.pos + 1].t).nome, () => { S.pos++; aqui(); $('tela-mr-emitir').querySelector('h2').focus(); window.scrollTo(0, 0); }) : null;
    const etapa = p(f.m.nome + ', carta ' + (f.i + 1) + ' de ' + f.m.cartas.length + (f.t.emitida ? ', já emitida.' : '.'), 'ajuda');
    let perguntando = false;
    async function toque() {
      if (em) { if (c.emissao) { pararEmissao(); K.toque([0, 60, 80, 60]); parada('Emissão interrompida antes do tempo. A carta não foi marcada.'); } else acabou(); return; }
      if (perguntando) return; perguntando = true; // lê o nome e o comando, e só emite depois do sim
      const sim = await perguntar(c.nome + '. ' + (comando ? 'Comando: ' + comando : 'Esta carta está sem comando.') + (/[.!?]$/.test(comando) || !comando ? '' : '.') + ' Emitir agora?', { sim: 'Emitir', nao: 'Ainda não' }); perguntando = false;
      if (telaAtual !== 'mr-emitir' || !e.isConnected) return; e.focus(); if (sim) emitir(); else falar('Não emiti.');
    }
    function parada(t) { e.textContent = f.t.emitida ? 'Emitir de novo' : 'Ouvir o comando e emitir'; tempo.textContent = t; falar(t, true); }
    function emitir() {
      em = { ms: 0, ult: Date.now(), proximo: pulso * 1000 }; acesa(true);
      e.textContent = c.emissao ? 'Interromper a emissão' : 'Encerrar a emissão'; toques(f.m.toques, 260); falar('Emitindo.' + (c.emissao ? ' ' + falta(c.emissao) + '.' : ' Toque para encerrar.'));
      em.tique = setInterval(() => {
        const t = Date.now(), d = Math.min(1500, t - em.ult); em.ult = t; if (document.hidden) return; // fora da frente, o tempo não conta
        em.ms += d; const s = Math.floor(em.ms / 1000);
        if (pulso && em.ms >= em.proximo) { em.proximo += pulso * 1000; if (!c.emissao || em.ms < c.emissao * 1000 - 500) toques(f.m.toques, 80); }
        tempo.textContent = c.emissao ? 'Faltam ' + falta(Math.max(0, c.emissao - s)) + '.' : 'Emitindo há ' + falta(s) + '.';
        barra.firstChild.style.width = c.emissao ? Math.min(100, em.ms / c.emissao / 10) + '%' : (s % 10) * 10 + '%';
        if (c.emissao && em.ms >= c.emissao * 1000) acabou();
      }, 250);
    }
    function acabou() {
      pararEmissao(); K.toque([0, 700]); f.t.emitida = true; K.gravar(); barra.firstChild.style.width = '100%';
      const faltam = fila.filter((x) => !x.t.emitida).length; etapa.textContent = f.m.nome + ', carta ' + (f.i + 1) + ' de ' + f.m.cartas.length + ', já emitida.';
      parada('Emissão encerrada. ' + (faltam ? (faltam === 1 ? 'Falta 1 carta.' : 'Faltam ' + faltam + ' cartas.') : 'Todas as cartas foram emitidas.'));
    }
    return [c.nome, etapa, h('div', { classe: 'mr-palco mr-t' + ((f.m.toques - 1) % 3) }, figura(c.pasta, c, c.nome) || h('div', { classe: 'mr-verso', 'aria-hidden': 'true' })), sub('Comando'), comando ? paragrafos(comando) : ajuda('Esta carta está sem comando. Dá para emitir assim, ou escrever em Editar esta mesa.'), tempo, barra, e, prox];
  };

  // ------------------------------------------------------------ limpeza de vários dias
  TELAS['mr-limpeza'] = () => {
    const a = oAt(), l = a && a.limpeza; if (!l) return null;
    const hoje = D.dataDe(new Date()), s = D.situacaoLimpeza(l, hoje), m = mesaDe(a.mesaId), noPrazo = s.hoje >= 1 && s.hoje <= l.dias;
    const virar = (d, foco) => { if (l.feitos[d]) delete l.feitos[d]; else l.feitos[d] = hoje; if (!K.gravar()) return; aqui(foco); falar('Dia ' + d + (l.feitos[d] ? ' feito. ' : ' desmarcado. ') + 'Feitos: ' + Object.keys(l.feitos).length + ' de ' + l.dias + '.'); };
    return ['Limpeza de ' + l.dias + (l.dias === 1 ? ' dia' : ' dias'), p(nomeDaPessoa(a) + ', ' + a.mesaNome + '.'), p(D.textoLimpeza(l, hoje)), h('div', { classe: 'mr-barra', 'aria-hidden': 'true' }, h('span', { style: 'width:' + 100 * s.feitos / l.dias + '%' })),
      m ? paragrafos(m.limpeza.texto) : null,
      noPrazo ? [botao(l.feitos[s.hoje] ? 'Desmarcar o dia de hoje' : 'Marcar o dia de hoje como feito', () => virar(s.hoje, 'mr-lim-hoje'), 'principal', 'mr-lim-hoje'), campo('Anotação de hoje (só sua)', l.notas[s.hoje] || '', 'longo', (t) => { if (t.trim()) l.notas[s.hoje] = t; else delete l.notas[s.hoje]; clearTimeout(relogioNota); notaPendente = true; relogioNota = setTimeout(gravarNota, 500); }, { linhas: 3 })] : null,
      filaDe(a).length ? botao('Emitir as cartas de hoje', () => { filaDe(a).forEach((f) => { f.t.emitida = false; }); K.gravar(); S.pos = 0; ir('mr-emitir'); }) : null,
      sub('Todos os dias'), h('ul', { classe: 'lista mr-dias' }, Array.from({ length: l.dias }, (_, i) => { const d = i + 1, b = botao('Dia ' + d + ', ' + D.dataFalada(D.somarDias(l.inicio, i)) + (l.feitos[d] ? ', feito' : d < s.hoje ? ', sem marcar' : '') + (d === s.hoje ? ', hoje' : '') + (l.notas[d] ? '. ' + l.notas[d] : ''), () => virar(d, 'mr-dia-' + d), l.feitos[d] ? 'mr-feito' : '', 'mr-dia-' + d); return h('li', null, b); })),
      botao('Mudar a data de começo', async () => { const t = await perguntar('Data de começo da limpeza', { campo: true, rotulo: 'Dia, mês e ano', valor: D.dataFalada(l.inicio), sim: 'Mudar' }); if (!t) return; const x = clData(t); if (!x) { falar('Não entendi a data. Nada mudou.', true); return; } l.inicio = x.y + '-' + String(x.m).padStart(2, '0') + '-' + String(x.d).padStart(2, '0'); if (K.gravar()) falar('Começo em ' + D.dataFalada(l.inicio) + '.'); aqui(); }),
      botao('Tirar a limpeza deste atendimento', async () => { if (!await perguntar('Tirar a limpeza, com os dias marcados e as anotações? Não dá para desfazer.', { sim: 'Tirar' })) return; a.limpeza = null; if (K.gravar()) falar('Limpeza tirada.'); voltar(); }, 'perigo')];
  };
  let relogioNota = 0, notaPendente = false;
  const gravarNota = () => { clearTimeout(relogioNota); if (notaPendente) { notaPendente = false; K.gravar(); } };

  // ------------------------------------------------------------ relato
  TELAS['mr-relato'] = () => {
    const a = oAt(); if (!a) return null;
    const caixa = h('div', { classe: 'caixa', id: 'mr-rel-texto' });
    const texto = () => D.relato({ nome: nomeDaPessoa(a), mesa: a.mesaNome, data: a.data, antes: a.antes, depois: a.depois, movimentos: movimentosDe(a).map((m) => ({ nome: m.nome, cartas: m.cartas.map((t) => { const c = cartaDe(a, t); return Object.assign(c, { comando: D.comNome(c.comando, nomeDaPessoa(a)) }); }) })), limpeza: a.limpeza, recado: a.recado.trim(), assina: CFG.oraculista || '' }, { comandos: a.comandos }, D.dataDe(new Date()));
    const mostrar = () => caixa.replaceChildren(...paragrafos(texto())); mostrar();
    return ['Relato', campo('Recado para a pessoa (vai no relato)', a.recado, 'longo', (t) => { a.recado = t; mostrar(); clearTimeout(relogioNota); notaPendente = true; relogioNota = setTimeout(gravarNota, 500); }), marca('Incluir os comandos das cartas', a.comandos, (v) => { a.comandos = v; mostrar(); if (K.gravar()) falar(v ? 'Comandos no relato.' : 'Relato sem os comandos.'); }),
      sub('Como vai ficar'), caixa, botao('Copiar o relato', () => K.copiar(texto(), 'Relato copiado.'), 'principal'), botao('Mandar o relato', () => A.mandarTexto(texto())), ajuda('Vai em texto simples, bom para o WhatsApp. O preço, a data de nascimento, a foto e as anotações não vão.')];
  };

  // ------------------------------------------------------------ montar e tirar
  const CSS = `[id^="tela-mr-"] button { min-height: 3.6rem; } .mr-img { display: block; max-width: 100%; max-height: 60vh; margin: 0.6rem auto; border: 2px solid var(--borda); border-radius: 0.8rem; box-shadow: 0 6px 22px rgba(0,0,0,0.4); }
  .mr-quadro { margin: 0.6rem 0; } .mr-mini { width: 2.6rem; height: 3.6rem; object-fit: cover; border-radius: 0.35rem; flex: none; }
  .mr-etapa { border: 1px solid color-mix(in srgb, var(--borda) 55%, transparent); border-radius: 0.9rem; padding: 0.2rem 0.9rem 0.6rem; margin: 1rem 0; background: color-mix(in srgb, var(--cartao) 60%, transparent); }
  [id^="tela-mr-"] h3:focus { outline: none; } 
  .mr-grade { list-style: none; padding: 0; margin: 0 0 0.8rem; display: grid; grid-template-columns: repeat(auto-fill, minmax(6.4rem, 1fr)); gap: 0.6rem; }
  .mr-carta { min-height: 9rem; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 0.4rem; text-align: center; padding: 0.4rem; border: 2px solid var(--borda); border-radius: 0.7rem; font-family: var(--letra-titulo); font-size: 0.95rem; overflow-wrap: anywhere; background: radial-gradient(circle at 50% 35%, color-mix(in srgb, var(--borda) 26%, var(--botao2)), var(--botao2) 72%); color: var(--botao-texto); }
  .mr-carta .mr-img { margin: 0; max-height: 8rem; border-width: 1px; border-radius: 0.4rem; box-shadow: none; }
  .mr-palco { display: flex; justify-content: center; } .mr-verso { width: 11rem; height: 16rem; border: 3px solid var(--borda); border-radius: 1rem; box-shadow: 0 8px 26px rgba(0,0,0,0.45); background: radial-gradient(circle at 50% 50%, var(--borda) 0 6%, transparent 6.5% 20%, color-mix(in srgb, var(--borda) 60%, transparent) 20.5% 21.5%, transparent 22% 38%, color-mix(in srgb, var(--borda) 45%, transparent) 38.5% 39.5%, transparent 40%), linear-gradient(160deg, var(--botao), var(--botao2)); }
  .mr-t1 .mr-verso { transform: rotate(-1.5deg); } .mr-t2 .mr-verso { transform: rotate(1.5deg); }
  .mr-barra { height: 0.7rem; border: 1px solid var(--borda); border-radius: 1rem; overflow: hidden; margin: 0.6rem 0; } .mr-barra span { display: block; height: 100%; width: 0; background: var(--borda); } .mr-dias .mr-feito { border-style: double; border-width: 5px; } #mr-rel-texto p { margin: 0.35rem 0; }`;
  const existeEmAlgumPerfil = (id) => perfis.some((x) => { try { return (JSON.parse(localStorage.getItem(chaveReal('tarot.consulentes', x.id))) || []).some((c) => c.id === id); } catch (e) { return true; } });
  function montar() {
    if (montadas.length) return;
    // a foto de quem não tem mais ficha não fica para trás
    const orfas = Object.keys(g.fotos).filter((id) => !existeEmAlgumPerfil(id)); orfas.forEach((id) => { arq.imagemApagar('pessoas', g.fotos[id]); delete g.fotos[id]; }); if (orfas.length) K.gravar();
    carregar();
    const estilo = h('style', { texto: CSS }); document.head.append(estilo); montadas.push(estilo);
    Object.keys(TELAS).forEach((nome) => {
      const s = h('section', { classe: 'tela', id: 'tela-' + nome, hidden: true }, h('h2', { tabindex: '-1' }), h('div', { classe: 'mr-corpo' }), botao('Voltar', voltar, 'voltar'));
      $('tela-aj-lab').after(s); montadas.push(s);
      PREPARAR[nome] = () => redesenhar(nome);
      let aberta = false;
      new MutationObserver(() => {
        if (!s.hidden) { aberta = true; return; }
        if (!aberta) return; aberta = false; // ir() reescreve o hidden também das telas já fechadas
        salvarJa(); gravarNota();
        if (nome === 'mr-emitir') pararEmissao();
        if (nome === 'mr-at') { if (telaAtual !== 'mesa-rad') { K.usar(); ativo = null; } if (!/^mr-/.test(telaAtual)) K.esquecer(); }
        s.querySelector('.mr-corpo').replaceChildren(); // nome, foto e cartas não ficam na página escondida
      }).observe(s, { attributes: true, attributeFilter: ['hidden'] });
    });
  }
  function desmontar() { pararEmissao(); salvarJa(); gravarNota(); montadas.splice(0).forEach((e) => e.remove()); Object.keys(TELAS).forEach((n) => delete PREPARAR[n]); }
  document.addEventListener('visibilitychange', () => { if (document.hidden) { salvarJa(); gravarNota(); } });
  K.aoLigar = montar; K.aoDesligar = desmontar;
  montar();
})();
