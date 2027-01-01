// Ânima: o baralho ou a mesa radiônica que chegou pela conversa (Claude, Muse ou ChatGPT). Carregado depois de conector-gerir.js. No servidor: conector/importar.mjs. O que há no pacote: pacote-dados.js.
//
// O pedido só diz qual arquivo é. Aqui ele é baixado, aberto e conferido de novo, e a pergunta fala do que veio de verdade, e não do que o assistente disse.
// Entra sempre como novo, com outro nome se já houver igual. Cada foto é redesenhada antes de guardar: do arquivo de fora só ficam os pontos da imagem.
'use strict';

/** A pergunta antes de ligar a função, uma por assistente. */
async function impPermitir(quem) {
  const [nome, cofre, busca] = { claude: ['o Claude', fcCofre, FC_BUSCAR], muse: ['a Muse', muCofre, 'Buscar da Muse'], gpt: ['o ChatGPT', gpCofre, 'Buscar do ChatGPT'] }[quem];
  if (quem === 'claude' && cnCel()) { falar('Este computador usa o conector do celular. Ligue no celular.', true); return false; }
  if (!cofre()) { falar('Crie a senha primeiro, em Perfil e ajustes, Assistentes. O arquivo só fica na caixa cifrado.', true); return false; }
  return !!(await perguntar('Deixar ' + nome + ' trazer baralhos e mesas radiônicas? O arquivo que você recebeu fica na caixa, cifrado, até você tocar em ' + busca + '. Lá o Ânima abre, diz o que veio e pergunta. Entra sempre como novo, e nada do que você tem muda. O arquivo pode ser de outra pessoa: importe só de quem você confia.', { sim: 'Ligar' }));
}
/** Um nome que ainda não há na lista. */
const impNomeLivre = (nome, usados) => { const tem = new Set(usados.map(csSemAcento)); let n = nome; for (let i = 2; tem.has(csSemAcento(n)); i++) n = nome + ', ' + i; return n; };

/** Bytes de imagem viram JPEG de até 1400 pontos, em base64. Lança se não abrir. */
function impFoto(u) {
  return new Promise((ok, erro) => {
    const t = pacTipo(u); if (!t || t === 'zip') { erro(new Error('não é imagem')); return; }
    const url = URL.createObjectURL(new Blob([u], { type: 'image/' + (t === 'jpg' ? 'jpeg' : t) })), i = new Image(), fim = (f, v) => { URL.revokeObjectURL(url); f(v); };
    i.onerror = () => fim(erro, new Error('a imagem não abriu'));
    i.onload = () => {
      try {
        const l = i.naturalWidth, a = i.naturalHeight, k = Math.min(1, 1400 / Math.max(l, a)), c = document.createElement('canvas');
        if (!(l > 0 && a > 0) || l * a > PAC_MAX.pontos) throw new Error('a imagem é grande demais');
        c.width = Math.max(1, Math.round(l * k)); c.height = Math.max(1, Math.round(a * k));
        const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(i, 0, 0, c.width, c.height);
        fim(ok, c.toDataURL('image/jpeg', 0.85).split(',')[1]);
      } catch (e) { fim(erro, e); }
    };
    i.src = url;
  });
}
/** Guarda a foto pronta de uma carta e espera o aparelho responder. */
function impGuardarFoto(id, carta, b64) {
  return new Promise((ok) => {
    const antes = window.editadaGuardada, fim = (v) => { clearTimeout(t); window.editadaGuardada = antes; ok(v); }, t = setTimeout(() => fim(false), 20000);
    window.editadaGuardada = (b, c, info, erro) => { if (b !== id || c !== carta) { antes(b, c, info, erro); return; } fim(!erro); };
    try { A.guardarEditada(id, carta, b64); } catch (e) { fim(false); }
  });
}

/** Baixa tudo e devolve { itens, dito }: cada item tem o nome e abrir(max) → bytes. */
async function impBaixar(id, caixa) {
  const pegar = async (fim) => {
    let r; try { r = await caixa.pedir('GET', '/api/importacao/' + id + (fim ? '/' + fim : '')); } catch (e) { if (e.status === 404) gaFalta('o arquivo não está mais na caixa. Peça para mandar de novo'); throw new GaDepois('Não consegui baixar o arquivo: ' + fcErro(e) + '.'); }
    return cofreDecifrar(caixa.k(), r.cif);
  };
  const m = await pegar(''), itens = [], pecas = Object.values(m.arquivos).reduce((n, f) => n + Object.values(f.veio).flat().length, 0); let feitas = 0, dita = 0;
  for (const [nome, f] of Object.entries(m.arquivos)) {
    const partes = Object.keys(f.veio).map(Number).sort((a, b) => a - b), tam = partes.flatMap((p) => f.veio[p]).reduce((a, b) => a + b, 0);
    if (partes.length !== f.partes || tam > PAC_MAX.pacote) gaFalta('o arquivo chegou incompleto');
    const u = new Uint8Array(tam); let i = 0;
    for (const p of partes) for (let s = 0; s < f.veio[p].length; s++) {
      const b = cofreDeB64(await pegar(f.n + '-' + p + '-' + s)); if (i + b.length > tam) gaFalta('o arquivo chegou estragado'); u.set(b, i); i += b.length;
      const q = Math.floor(++feitas / pecas * 4) * 25; if (pecas > 8 && q > dita && q < 100) { dita = q; falar('Baixando, ' + q + ' por cento.'); }
    }
    if (pacTipo(u) === 'zip') itens.push(...await pacZip(async (de, ate) => u.subarray(de, ate), u.length)); else itens.push({ nome, abrir: async (max) => { if (u.length > max) throw new Error('foto grande demais'); return u; } });
  }
  return { itens, dito: m.dito };
}

GA_OPS.importar = async (p, caixa) => {
  if (p.auto) throw new GaEspera('é um arquivo feito por outra pessoa: o Ânima mostra o que veio e pergunta antes');
  if (p.valores.tipo === 'mesa' && !window.mesaRadReceber) throw new GaDepois('A mesa radiônica se importa no celular.');
  let plano;
  try {
    const { itens, dito } = await impBaixar(p.valores.id, caixa);
    plano = await pacPlano(itens, async (i) => new TextDecoder().decode(await i.abrir(PAC_MAX.json)), dito, MesaRadDados.validar);
  } catch (e) { if (e instanceof GaErro || e instanceof GaDepois) throw e; throw new GaErro(e.message); }
  if (plano.tipo === 'mesa' && !window.mesaRadReceber) throw new GaDepois('A mesa radiônica se importa no celular.');
  const quem = p.deGpt ? 'do ChatGPT' : p.deMuse ? 'da Muse' : 'do Claude', avisos = (plano.faltam.length ? [(plano.faltam.length === 1 ? 'Não veio a foto ' : 'Não vieram as fotos ') + plano.faltam.slice(0, 5).join(', ') + (plano.faltam.length > 5 ? ' e mais ' + (plano.faltam.length - 5) : '') + '.'] : []).concat(plano.avisos.slice(0, 4), plano.avisos.length > 4 ? ['Há mais ' + (plano.avisos.length - 4) + ' avisos.'] : []);
  const nomes = plano.cartas.slice(0, 5).map((c) => c.nome).join(', ') + (plano.cartas.length > 5 ? ' e outras' : '');
  if (!(await perguntar('Chegou ' + quem + ' ' + pacDizer(plano) + '. Cartas: ' + nomes + '.' + (avisos.length ? ' ' + avisos.join(' ') : '') + ' Importar? Entra como ' + (plano.tipo === 'mesa' ? 'mesa nova' : 'baralho novo') + ', e nada do que você tem muda. Se não importar, o arquivo sai da caixa.', { sim: 'Importar', nao: 'Não importar' }))) return 'recusado';
  falar('Importando.');
  let ruins = 0;
  const foto = async (x) => { if (!x) return ''; try { return await impFoto(x.b64 ? cofreDeB64(x.b64) : await x.item.abrir(PAC_MAX.imagem)); } catch (e) { ruins++; return ''; } }, sem = () => (ruins ? ' ' + csPlural(ruins, 'foto não abriu e ficou', 'fotos não abriram e ficaram') + ' de fora.' : '');
  if (plano.tipo === 'mesa') {
    const m = await window.mesaRadReceber(plano.mesa, (n) => foto(plano.imagem(n))); if (!m) gaFalta('não consegui guardar a mesa. Pode faltar espaço');
    p.frase = 'A mesa ' + m.nome + ' entrou, com ' + csPlural(m.imagens, 'imagem', 'imagens') + '.' + sem() + ' Está em Consultar, Mesas radiônicas.'; return 'feito';
  }
  const nome = impNomeLivre(plano.nome, BARALHOS.map((b) => b.nome)), b = { id: 'b' + Date.now().toString(36) + Math.random().toString(36).slice(2, 4), nome, criado: Date.now(), prox: plano.cartas.length + 1, cartas: plano.cartas.map((c, i) => ({ id: 'k' + (i + 1), nome: c.nome, descricao: c.descricao })), fotos: {} };
  if (!salvarBaralho(b)) gaFalta('não consegui guardar o baralho');
  let com = 0;
  for (let i = 0; i < plano.cartas.length; i++) {
    const c = plano.cartas[i]; if (!c.item && !c.b64) continue;
    const f = await foto(c); if (f) { if (await impGuardarFoto(b.id, 'k' + (i + 1), f)) com++; else ruins++; }
    if (i % 20 === 19) falar('Carta ' + (i + 1) + ' de ' + plano.cartas.length + '.');
  }
  carregarBaralhos(); if (telaAtual === 'baralhos') PREPARAR.baralhos();
  p.frase = 'O baralho ' + nome + ' entrou, com ' + csPlural(plano.cartas.length, 'carta', 'cartas') + ' e ' + csPlural(com, 'foto', 'fotos') + '.' + sem() + ' Está em Baralhos.';
  return 'feito';
};
