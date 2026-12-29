// Ânima: atender um pedido da loja sem sair dele. Carregado depois de loja.js e antes de loja-claude.js (que ele só usa mais tarde, quando a tela abre).
//
// Regras:
//   A tela do pedido basta: jogar o padrão, ver o mapa já calculado, pedir o texto ao Claude, buscar, conferir e publicar. Ficha e consulta se preenchem por trás.
//   Nada chega à pessoa sem o sim em Conferir e publicar. Antes dele, nada disto sai do aparelho.
//   O cálculo é feito aqui. Ao Claude só vão cartas, signos, casas e aspectos, e só depois de tocar em Pedir o texto. Data, hora, cidade e nome do nascimento nunca vão.
'use strict';

const LP_PEDIU = 'anima.lojaClaudePedidos'; // {código curto: quando}: de que pedidos o jogo vai para o conector
const lpPediu = (p) => !!guardado(LP_PEDIU, {})[lcCurto(p.id)];
Object.assign(lj, { calc: new Map(), lugares: {}, semCalc: {} });
const lpPode = (p) => ['novo', 'aceito', 'publicado'].includes(p.estado);
const lpAbrirClaude = () => { const u = 'https://claude.ai/new'; if (A.abrirNavegador) A.abrirNavegador(u); else window.open(u, '_blank', 'noopener'); };

// ---------------------------------------------------------------- o mapa, a sinastria e a numerologia, pelos dados do pedido
/** Que cálculo este serviço pede, ou vazio. */
const lpQual = (s) => (s.oraculo === 'sinastria' || s.tipo === 'sinastria' ? 'sinastria' : s.oraculo === 'calculos' ? 'calculos' : s.oraculo === 'mapa' || (s.tipo === 'mapa' && !s.oraculo) ? 'mapa' : '');
/** Cidade escrita -> a opção do app. Nome que existe em mais de um estado não é adivinhado. */
function lpLugar(escrito, quem) {
  const t = String(escrito || '').replace(/,?\s*brasil\s*$/i, '').trim(), nome = mptSemAcento(t); if (!nome) return { erro: 'Falta a cidade de nascimento' + quem + '.', cidade: true };
  const todas = mptBuscarCidades(t), certas = todas.filter((c) => nome === mptSemAcento(c[1]) || nome === mptSemAcento(c[1] + ' ' + c[2]));
  if (certas.length === 1) return { lugar: 'c' + certas[0][0] };
  const l = (certas.length ? certas : todas).slice(0, 6).map((c) => c[1] + ' ' + c[2]).join(', ');
  return { cidade: true, erro: (certas.length ? 'Há mais de uma cidade com o nome ' : 'Não achei a cidade ') + t + quem + '.' + (l ? (certas.length ? ' São: ' : ' Parecidas: ') + l + '.' : '') };
}
/** Uma pessoa no formato dos mapas guardados do app, ou {erro}. */
function lpPessoa(n, quem) {
  if (!n || !n.data) return { erro: 'Falta a data de nascimento' + quem + '.' };
  const hora = String(n.hora || '').trim(), h = mptHora(hora), l = lpLugar(n.lugar, quem);
  return l.erro ? l : { nome: String(n.nome || '').trim().slice(0, 120), data: ljDia(n.data), hora: h ? hora : '', semhora: !h, casas: 'placidus', lugar: l.lugar, lat: '', lon: '', fusoauto: 'auto', fuso: '', horaRuim: hora && !h ? hora : '' };
}
function lpConta(v) {
  const e = mptLer(v); if (e.erro) throw new Error(e.erro);
  return { e, r: mpCalcular({ ano: e.dt.y, mes: e.dt.m, dia: e.dt.d, hora: e.hora, min: e.min, fuso: e.fuso, lat: e.lat, lon: e.lon, casas: e.casas }) };
}
/** Só signos, casas e aspectos, sem grau: com eles o Claude escreve, e não dá para ler a data nem a cidade. */
function lpSignos(r) {
  const nome = (id) => sntNomePonto(r, id);
  return r.planetas.map((p) => p.nome + ' em ' + p.signoNome + (r.temHora ? ', casa ' + p.casa : '') + (p.retrogrado && p.id !== 'no' ? ', retrógrado' : '')).concat(r.asc ? ['Ascendente em ' + r.asc.signoNome, 'Meio do Céu em ' + r.mc.signoNome] : ['Sem a hora: não há Ascendente nem casas'], r.aspectos.map((a) => nome(a.a) + ' em ' + a.nome + ' com ' + nome(a.b))).join('.\n') + '.';
}
/** Os dados de quem pediu: os do pedido e, no que faltar, os do cadastro ou os da ficha. */
function lpDados(p, q, qual) {
  const cad = ljCadastro(p.cid), ficha = ljFichaDe(p.cid) || {}, f = cad ? { nome: cad.nome, nasc: cad.data, hora: cad.hora, lugar: cad.lugar } : ficha, n = (q && q.nascimento) || {}, l = lj.lugares[p.id] || {}, a = { nome: n.nome || f.nome || ljNome(p.cid), data: n.data || f.nasc || '', hora: n.hora || (n.data && n.data !== f.nasc ? '' : f.hora) || '', lugar: l.a || n.lugar || (n.data && n.data !== f.nasc ? '' : f.lugar) || '' };
  const veio = [['data', 'a data'], ['hora', 'a hora'], ['lugar', 'a cidade']].filter(([k]) => a[k] && !n[k] && !(k === 'lugar' && l.a)).map((x) => x[1]);
  return { a, veio: veio.length ? 'Faltava no pedido, e usei ' + (cad ? 'o que está no cadastro' : 'o que está na ficha') + ': ' + veio.join(', ') + '.' : '', b: qual === 'sinastria' ? Object.assign({}, q && q.outra, l.b ? { lugar: l.b } : {}) : null };
}
/** O cálculo deste pedido, feito na hora e lembrado enquanto os dados forem os mesmos. Nulo se o serviço não pede. {erro} diz o que falta. */
function lpCalcular(p, q) {
  const qual = lpQual(p.servico); if (!qual) return null;
  const { a, b, veio } = lpDados(p, q, qual), chave = JSON.stringify([qual, a, b, veio]), ja = lj.calc.get(p.id); if (ja && ja.chave === chave) return ja;
  let x;
  try {
    if (qual === 'calculos') {
      const r = clNumerologia({ nome: a.nome, nasc: a.data ? clData(ljDia(a.data)) : null });
      x = r.erro ? { erro: r.erro } : { titulo: r.titulo, texto: r.partes.join('\n'), claude: r.partes.join('\n'), resumo: r.partes[0], dito: 'a numerologia, em texto' };
    } else {
      const A1 = lpPessoa(a, ''), B1 = b && lpPessoa(b, ' da outra pessoa'), ruim = A1.erro ? Object.assign({ quem: 'a' }, A1) : b && B1.erro ? Object.assign({ quem: 'b' }, B1) : null;
      if (ruim) x = ruim;
      else {
        const A2 = lpConta(A1), nota = [A1, B1].filter((v) => v && v.horaRuim).map((v) => 'Não entendi a hora ' + v.horaRuim + ': calculei sem ela.').join(' ');
        if (!b) {
          const titulo = 'Mapa astral' + (A1.nome ? ' de ' + A1.nome : '');
          x = { titulo, texto: mptFrases(A2.r, A2.e).join('\n') + '\n\nLeitura\n' + mptLeitura(A2.r).join('\n'), claude: lpSignos(A2.r), resumo: mprDescricao(A2.r, titulo), nota, dito: 'o mapa com a roda', semImagem: 'o mapa em texto',
            desenhar: async () => { const cv = document.createElement('canvas'); await mprDesenhar(cv, A2.r, titulo, mptFrases(A2.r, A2.e)[0].replace(/ Fuso:.*$/, '')); return [{ id: 'mapa', nome: titulo, alt: mprDescricao(A2.r, titulo), cv }]; } };
        } else {
          const B2 = lpConta(B1), s = snCalcular(A2.r, B2.r); let nA = sntNome(A1, 1), nB = sntNome(B1, 2); if (nA === nB) { nA += ' (1)'; nB += ' (2)'; }
          const l = stmCalcular(s, A2.r, B2.r, nA, nB), titulo = 'Sinastria de ' + nA + ' e ' + nB, alt = snrDescricao(A2.r, B2.r, nA, nB);
          x = { titulo, texto: sntTextoCompleto({ resumo: l.resumo, temas: l.temas, partes: sntFrases(s, A2.r, B2.r, nA, nB) }), resumo: l.resumo, nota, dito: 'a sinastria, com a capa e a roda dupla', semImagem: 'a sinastria em texto',
            claude: 'Mapa de quem pediu:\n' + lpSignos(A2.r) + '\n\nMapa da outra pessoa:\n' + lpSignos(B2.r) + '\n\nContatos principais, de quem pediu com a outra pessoa:\n' + s.aspectos.slice(0, 20).map((c) => sntNomePonto(A2.r, c.a) + ' em ' + c.nome + ' com ' + sntNomePonto(B2.r, c.b)).join('.\n') + '.',
            desenhar: async () => { const capa = document.createElement('canvas'), roda = document.createElement('canvas'); await snrCapa(capa, A2.r, B2.r, nA, nB); await snrBiroda(roda, A2.r, B2.r, nA, nB, s.aspectos); return [{ id: 'capa', nome: titulo + ', capa', alt: 'Capa da sinastria. ' + alt, cv: capa }, { id: 'mapa', nome: titulo + ', roda dupla', alt: 'Roda dupla, com os planetas das duas pessoas. ' + alt, cv: roda }]; } };
        }
      }
    }
  } catch (e) { x = { erro: 'Não consegui calcular: ' + e.message }; }
  Object.assign(x, { qual, chave, veio }); lj.calc.set(p.id, x); return x;
}
/** As imagens do cálculo, já no tamanho que cabe: [{id, nome, alt, f}]. Desenha uma vez; se falhar, a próxima chamada tenta de novo. */
function lpImagens(x) {
  if (!x || x.erro || !x.desenhar) return Promise.resolve([]);
  if (!x.imagens) x.imagens = x.desenhar().then(async (l) => { for (const i of l) { i.f = await ljEspremer(i.cv); i.url = i.cv.toDataURL('image/jpeg', 0.88); i.cv = null; } return l; }).catch((e) => { x.imagens = null; throw e; });
  return x.imagens;
}
const lpPartes = (x) => x.texto.match(/[\s\S]{1,40000}/gu);
const lpIdTexto = async (base, k) => (k ? seloHex(await seloResumo(base + k)).slice(0, 12) : base);
/** Se o cálculo já está inteiro na resposta. Vale o texto, que vai depois das imagens: envio pela metade tenta de novo. */
async function lpFoi(p, x) {
  const base = await ljIdFoto(p.id, 'calculo');
  for (let k = 0; k < lpPartes(x).length; k++) { const id = await lpIdTexto(base, k); if (!p.itens.some((i) => i.id === id)) return false; }
  return true;
}
/** Põe o cálculo no rascunho da loja: as imagens com a descrição, e o texto preso à última. Repetir não manda duas vezes. */
async function lpGuardarCalculo(p, x) {
  const pub = ljClienteDe(p.cid).pub, partes = lpPartes(x), imagens = CFG.lojaSemFotos ? [] : await lpImagens(x).catch(() => []); // sem a imagem, o texto vai assim mesmo: Conferir já avisou
  let de; for (const i of imagens) { de = await ljIdFoto(p.id, i.id); await ljMandarFoto(p, de, { nome: i.nome, mime: 'image/jpeg', w: i.f.w, h: i.f.h, cartas: [], alt: i.alt }, i.f.bytes); }
  const base = await ljIdFoto(p.id, 'calculo');
  for (let k = 0; k < partes.length; k++) await ljAgir({ acao: 'responder', id: p.id, de, item: await lpIdTexto(base, k), selo: await seloFechar(pub, { texto: (de || k ? '' : x.titulo + '\n') + partes[k] }) });
}
/** Guarda o cálculo na consulta do pedido, com as imagens, uma vez só. */
async function lpNaConsulta(c, p, x) {
  if (!x || x.erro) return;
  let it = c.itens.find((i) => i.daLoja === p.id && i.tipo === x.qual); if (it && it.texto === x.texto && (!x.desenhar || (await csImgGet(it.id)).length)) return; // imagem que falhou antes é refeita
  if (!it) { it = { id: csId('i'), tipo: x.qual, titulo: x.titulo, pergunta: '', texto: x.texto, data: Date.now(), nota: '', recado: '', daLoja: p.id }; c.itens.push(it); } else Object.assign(it, { titulo: x.titulo, texto: x.texto });
  csSalvarQ(); const l = await lpImagens(x).catch(() => []); if (l.length) await csImgPut(it.id, l.map((i) => i.url));
}
/** O que fica na consulta de um pedido e não vai ao conector: a linha com a data, a hora e a cidade. */
const lpSemNascimento = (q, t) => (q && q.loja ? String(t || '').replace(/^Nascimento em \d[^\n]*\n?/gm, '') : t);

// ---------------------------------------------------------------- jogar o padrão
/** Os jogos do padrão para este serviço. O cigano e as runas usam o baralho deles. */
function lpJogos(p) {
  const pj = pjLer(), so = { cigano: 'lenormand', runas: 'runas' }[p.servico.id];
  return so ? [Object.assign({}, pj.principal, { baralho: so })] : [pj.principal].concat(pj.apoio ? [Object.assign({ eApoio: true }, pj.apoio)] : []);
}
/** O que dá para jogar daqui: {b, t, n, nome} ou {erro}. */
function lpJogo(j) {
  const b = acharBaralho(j.baralho); if (!b) return { erro: 'O baralho do seu padrão não está neste aparelho.' };
  const t = j.tiragem ? TIRAGENS.find((x) => x.id === j.tiragem) : null; if (j.tiragem && !t) return { erro: 'A tiragem do seu padrão não está neste aparelho.' };
  if (t && (!t.pos || t.pos.some((x) => x.grupo))) return { erro: t.nome + ' precisa da mesa de cartas.' };
  const n = t ? t.pos.length : j.quantidade || 3, total = cartasDoMonte(b).length; if (n > total) return { erro: b.nome + ' não tem cartas para ' + n + '.' };
  return { b, t, n, nome: (t ? t.titulo || t.nome : csPlural(n, 'carta', 'cartas')) + ' de ' + b.nome };
}
function lpSortear(j, g, q, c) {
  const monte = cartasDoMonte(g.b).slice(), cartas = [];
  for (let k = 0; k < g.n; k++) { const x = monte.splice(aleatorio(monte.length), 1)[0], papel = g.t && g.t.pos[k].papel; cartas.push({ id: x.id, nome: x.nome, invertida: !!j.invertidas && !naoInverteCarta(g.b.id, x.id) && aleatorio(2) === 1, papel: papel || '' }); }
  return fcTiragem({ id: csId('t'), baralho: g.b.id, nome_baralho: g.b.nome, titulo: (g.t ? g.t.titulo || g.t.nome : csPlural(g.n, 'carta', 'cartas')) + (j.eApoio ? ', apoio' : ''), tiragem: j.tiragem || '', cartas, pergunta: q.pergunta || '', recado: '', nota: '' }, q, c);
}
/** Guarda tiragens nas daqui, presas à consulta. */
function lpGuardarTiragens(l) {
  const novas = l.filter((h) => !historico.some((x) => x.id === h.id)); if (!novas.length) return;
  historico = novas.slice().reverse().concat(historico); if (historico.length > 300) historico.length = 300; guardar('tarot.historico', historico);
}
async function lpJogar(p, q, nota) {
  const jogos = lpJogos(p), l = jogos.map(lpJogo), ruim = l.find((x) => x.erro); if (ruim) throw new Error(ruim.erro);
  const c = await ljGarantirConsulta(p, q, nota), f = csConsulente(c.consulenteId) || { id: '', nome: '' };
  if (csItensDe(c).some((x) => x.k === 'leitura')) { await ljAtualizar(); throw new Error('Este pedido já tem cartas. Para tirar outra vez, abra a consulta, em Mais opções.'); }
  const t = jogos.map((j, k) => Object.assign(lpSortear(j, l[k], c, f), { data: Date.now() + k }));
  lpGuardarTiragens(t); if (!c.oraculos.includes('cartas')) c.oraculos.push('cartas'); csSalvarQ();
  await ljAtualizar(); if (telaAtual !== 'loja-pedido' || lj.pedido !== p.id) return;
  $('lq-tiragens-d').focus(); falar(t.map((h) => h.tiragem.nome + ': ' + ljCartas(h).join('. ')).join('. ') + '.', true);
}

// ---------------------------------------------------------------- o que vai para o Claude, depois de Pedir o texto
/** As cartas que já saíram neste pedido. */
function lpTiragensDe(p) {
  const l = [], con = ljConsultaDe(p);
  if (con) for (const x of csItensDe(con).filter((y) => y.k === 'leitura')) {
    const h = historico.find((y) => y.id === x.id), pos = h.tiragem.pos || []; if (!h.cartas.length || !h.cartas.every(Boolean)) continue;
    l.push({ id: h.id, baralho: h.baralhoId, nome_baralho: h.baralhoNome || '', titulo: h.tiragem.nome, tiragem: h.tiragem.id === 'livre' ? '' : h.tiragem.id, cartas: h.cartas.map((k, i) => ({ id: k.id, nome: k.nome, invertida: !!k.inv, papel: (pos[i] && pos[i].papel) || '' })), leitura: h.recado || '' });
  }
  return l;
}
async function lpParaClaude(p, q) {
  const c = ljClienteDe(p.cid), foi = {}; await ljSegredoDe(c); const l = lpTiragensDe(p);
  if (l.length) foi.tiragens = l.slice(0, 8);
  const x = c && c.privacidade >= LJ_PRIVACIDADE_CALCULO ? lpCalcular(p, q) : null;
  if (x && !x.erro) foi.calculo = { nome: { mapa: 'Mapa astral', sinastria: 'Sinastria', calculos: 'Numerologia' }[x.qual], texto: x.claude };
  return foi.tiragens || foi.calculo ? foi : undefined;
}
/** Manda tudo de uma vez e deixa a frase pronta. Não abre consulta nem pede resultado. */
async function lpPedir(p) {
  if (!cnCel() && !fcCofre()) { ir('claude'); $('fc-senha').focus(); falar('Falta a senha do Claude. Crie aqui, uma vez só, e volte ao pedido.', true); return; }
  const motivo = lcMotivo(p); if (motivo) throw new Error('Este pedido não vai para o Claude: ' + motivo + '.');
  if (!fnLigada('loja')) {
    if (!(await lcPermitir('loja'))) return;
    await fnMudar({ loja: true }, 'Pedidos da loja, ligada.'); guardar(LC_FOI, { h: '', quando: 0 });
  }
  falar('Mandando ao Claude.');
  guardar(LP_PEDIU, Object.assign(guardado(LP_PEDIU, {}), { [lcCurto(p.id)]: Date.now() }));
  if (p.estado === 'novo') { try { await ljAgir({ acao: 'aceitar', id: p.id }); } catch (e) { /* aceitar é só um aviso */ } }
  await ljAtualizar(); await lcSincronizar();
  if (!lcVai('loja')) throw new Error('Não mandei: os pedidos da loja foram desligados na conversa. Toque de novo para ligar.');
  const e = await fcEstado(); let trava = '';
  if (e.bloqueado) trava = ' O conector está bloqueado por senha errada: libere em Perfil e ajustes, Assistentes, Claude.';
  else if (!(e.aberto_ate > Date.now() + 300000)) await cnPedir('POST', '/api/cofre/destravar', { k: fcCofre().k, minutos: fcTempo() });
  const frase = 'Leia o pedido ' + lcCurto(p.id) + ' da loja, com as cartas e o cálculo que o Ânima mandou, e escreva a resposta comigo. Quando eu aprovar, guarde como rascunho da loja.', copiou = A.copiarTexto(frase);
  await LJ_TELAS['loja-pedido'](); const b = $('lq-abrir-claude'); if (b) b.focus();
  falar('Mandei o pedido ao Claude.' + (copiou ? ' A frase está copiada: abra o Claude, cole e mande.' : ' No Claude, escreva: leia o pedido ' + lcCurto(p.id) + ' da loja.') + ' Quando o texto estiver aprovado, volte e toque em ' + FC_BUSCAR + '.' + trava, true);
}
/** Os pedidos já respondidos saem da lista dos que mandam o jogo. */
function lpLimpar() {
  const t = guardado(LP_PEDIU, {}), vivos = new Set(lj.dados.pedidos.filter(lcAberto).map((p) => lcCurto(p.id))), sobram = Object.keys(t).filter((id) => vivos.has(id));
  if (sobram.length !== Object.keys(t).length) guardar(LP_PEDIU, Object.fromEntries(sobram.map((id) => [id, t[id]])));
}

// ---------------------------------------------------------------- a tela
const lpVaiCalculo = (p) => (p.id in lj.semCalc ? !lj.semCalc[p.id] : p.estado !== 'publicado');
/** O cálculo que vai com a resposta, ou nulo. */
async function lpQueVai(p, q) { const x = lpCalcular(p, q); return x && !x.erro && lpVaiCalculo(p) && !(await lpFoi(p, x)) ? x : null; }
const lpPedidoAberto = async (p) => ljAbrirSelo('p' + p.id + p.cif.slice(-12), p.cif);
/** As partes de cartas e mapa, do Claude e de mais opções. */
async function lpTela(p, q, nota) {
  const nome = ljNome(p.cid), aberto = lcAberto(p), pode = lpPode(p) && !!ljClienteDe(p.cid), x = pode ? lpCalcular(p, q) : null, foi = x && !x.erro && await lpFoi(p, x), con = ljConsultaDe(p);
  const tem = lj.tir.length || p.itens.some((i) => i.foto) || (con && csItensDe(con).some((y) => y.k === 'leitura')), o = p.servico.oraculo, outro = o && !['cartas', 'mapa', 'sinastria', 'calculos'].includes(o);
  if (telaAtual !== 'loja-pedido' || lj.pedido !== p.id) return;
  const consulta = (classe) => ljBotao('Abrir a consulta no Ânima', () => ljConsulta(p, q, nota), classe);
  // cartas
  const jogos = aberto && !tem && !outro && !lpQual(p.servico) ? lpJogos(p).map(lpJogo) : [], ruim = jogos.find((j) => j.erro);
  ljPor('lq-jogar', !pode ? [] : [
    outro && aberto && !tem && ljP('Este serviço usa ' + csNomeOraculo(o) + '. Tire na consulta: o que sair fica guardado lá.'), outro && aberto && consulta('principal'),
    ruim && ljP(ruim.erro + ' Mude em Consultar, Consultas prontas, ou tire na consulta, em Mais opções.'),
    jogos.length && !ruim && ljP('A sua consulta de sempre: ' + jogos.map((j) => j.nome).join(' e ') + '.'),
    jogos.length && !ruim && ljBotao('Tirar a consulta de sempre', () => lpJogar(p, q, nota), 'principal')]);
  // mapa e cálculos
  let caixa = null, mostra = null, figura = null;
  if (x && !x.erro && !foi) {
    const id = 'lq-mapa-texto', abre = lj.mapaAberto === p.id;
    caixa = ljEl('p', { id, classe: 'texto-loja', hidden: !abre }, x.texto);
    mostra = ljBotao('Ler ' + x.titulo + ' inteiro', () => { const sim = caixa.hidden; caixa.hidden = !sim; mostra.setAttribute('aria-expanded', String(sim)); lj.mapaAberto = sim ? p.id : ''; }); mostra.setAttribute('aria-expanded', String(abre)); mostra.setAttribute('aria-controls', id);
    if (x.desenhar) { figura = ljEl('div', {}); lpImagens(x).then((l) => figura.replaceChildren(...l.map((i) => ljEl('img', { classe: 'roda-loja', src: i.url, alt: i.alt })))).catch((e) => figura.replaceChildren(ljP('A roda não ficou pronta: ' + e.message + '. Sem ela, vai o texto.'))); }
  }
  const marca = x && !x.erro && !foi && ljEl('input', { type: 'checkbox', id: 'lq-mapa-vai', checked: lpVaiCalculo(p) }); if (marca) { marca.dataset.lj = 'mapa-vai'; marca.onchange = () => { lj.semCalc[p.id] = !marca.checked; falar(marca.checked ? 'Vai com a resposta.' : 'Não vai com a resposta.'); }; }
  ljPor('lq-mapa', !x ? [] : foi ? [ljP(x.erro ? 'O cálculo já está nesta resposta.' : x.titulo + ' já está nesta resposta.')] : x.erro ? [ljP(x.erro + ' O cálculo ainda não foi feito.'),
    x.cidade && ljBotao('Corrigir a cidade de nascimento' + (x.quem === 'b' ? ' da outra pessoa' : ''), async () => { const t = await perguntar('Em que cidade ' + (x.quem === 'b' ? 'a outra pessoa' : nome) + ' nasceu? Escreva a cidade e a sigla do estado. Vale só aqui.', { campo: true, rotulo: 'Cidade e estado, por exemplo Campinas SP', sim: 'Calcular' }); if (!t) return; lj.lugares[p.id] = Object.assign({}, lj.lugares[p.id], { [x.quem]: t }); await LJ_TELAS['loja-pedido'](); const y = lpCalcular(p, q); falar(y.erro || 'Calculado. ' + y.resumo, true); }, 'principal')]
    : [ljEl('h4', {}, x.titulo), ljP('Calculado com os dados do pedido. ' + x.resumo + (x.veio ? ' ' + x.veio : '') + (x.nota ? ' ' + x.nota : '')), figura, mostra, caixa, ljEl('label', { classe: 'marca' }, marca, x.desenhar ? ' Levar o cálculo, com a roda, na resposta' : ' Levar o cálculo na resposta')]);
  $('lq-cartas-t').hidden = !(x || jogos.length || lj.tir.length || (outro && aberto));
  $('lq-cartas-t').textContent = x ? (x.qual === 'calculos' ? 'Cálculo' : 'Mapa') : 'Cartas';
  $('lq-fotos-cx').hidden = !(lj.tir.length || (x && !x.erro && !foi && x.desenhar)); $('lq-fotos').checked = !CFG.lojaSemFotos;
  // Claude e Muse
  const ajuda = await lcNoPedido(p); if (telaAtual !== 'loja-pedido' || lj.pedido !== p.id) return; ljPor('lq-ajuda', ajuda.flat());
  // o resto
  const semOutra = !(outro && aberto);
  ljPor('lq-mais', [p.estado === 'novo' && ljBotao('Aceitar o pedido', () => ljFazer({ id: p.id, acao: 'aceitar' })), pode && semOutra && consulta(), ...lcBuscas(p).mais,
    aberto && ljBotao('Recusar o pedido', async () => { const t = await perguntar('Recusar? ' + (p.servico.preco ? 'Os créditos voltam para ' + nome + '.' : ''), { campo: true, rotulo: 'Motivo, que a pessoa vai ler, se quiser', sim: 'Recusar' }); if (t !== null) await ljFazer({ acao: 'recusar', id: p.id, motivo: t }); }, 'perigo')]);
  $('lq-mais-cx').hidden = !pode && !aberto;
}
/** O rascunho entra sozinho no campo vazio, ou no lugar da versão anterior da mesma assistente. O que a pessoa escreveu, e o que é da outra, nunca é trocado sem perguntar. de: para pôr este, já perguntado. */
function lpPorRascunho(p, de) {
  const c = $('lq-texto'), l = lcRascunhos(p).filter((x) => x.texto), v = c.value, posto = lj.postos[p.id] || {};
  const r = de ? l.find((x) => x.de === de) : !v.trim() ? l.find((x) => x.de === lj.rascDe[p.id]) || l[0] : (v === posto.texto && l.find((x) => x.de === posto.de)) || l.find((x) => x.texto.trim() === v.trim()); if (!r) return;
  if (c.value !== r.texto) c.value = r.texto; lj.rascDe[p.id] = r.de; lj.postos[p.id] = { de: r.de, texto: r.texto }; lj.doClaude = p.id; lsDoRascunho(p, r.audio);
}

// ---------------------------------------------------------------- conferir e publicar
/** O que está na tela: {p, q, t, tir, calc}. */
async function lpDaTela() {
  const p = ljPedidoDe(lj.pedido), q = await lpPedidoAberto(p);
  return { p, q, t: $('lq-texto').value.trim(), tir: $('lq-tiragens').hidden ? [] : lj.tir, calc: await lpQueVai(p, q) };
}
const lpTemAlgo = (o) => !!(o.t || o.som || o.calc || (o.tir.length && (!CFG.lojaSemFotos || o.tir.some((x) => x.leitura))));
/** Guarda no aparelho o que foi para a pessoa: a leitura de cada tiragem, as que vieram do Claude, o cálculo e o texto. */
async function lpFicaNaConsulta(o) {
  const doClaude = o.tir.some((x) => !historico.some((h) => h.id === x.id)); let c = ljConsultaDe(o.p);
  if (!c && (doClaude || o.calc)) c = await ljGarantirConsulta(o.p, o.q, null);
  if (!c) return;
  if (doClaude) { lpGuardarTiragens(o.tir.map((x) => Object.assign(x.h, { consultaId: c.id, consulenteId: c.consulenteId, data: x.h.data || Date.now(), recado: x.leitura }))); if (!c.oraculos.includes('cartas')) c.oraculos.push('cartas'); }
  o.tir.forEach((x) => { const h = historico.find((y) => y.id === x.id); if (h && h.consultaId === c.id && (h.recado || '') !== x.leitura) csGravarLeitura(x.id, { recado: x.leitura }); });
  if (o.calc) await lpNaConsulta(c, o.p, o.calc);
  if (o.t && !c.mensagem) c.mensagem = o.t; csSalvarQ();
}
async function lpMandar(o) {
  if (o.som) await lsMandar(o.p, o.som); // primeiro: se falhar, nada mais foi
  await ljGuardarResposta(o.p, o.t, o.tir, o.calc);
  $('lq-texto').value = ''; lj.textos[o.p.id] = ''; lj.tirDe = ''; lsTirar(o.p); lcUsado(o.p.id);
  try { await lpFicaNaConsulta(o); } catch (e) { /* a resposta já foi: a cópia na consulta não pode impedir */ }
  await ljAtualizar();
}
/** O que vai e o que falta, em frases. */
async function lpConferir(o) {
  const { p, q, t, tir, calc } = o, vai = [], falta = [], semFoto = CFG.lojaSemFotos, todos = p.itens, rasc = todos.filter((i) => !i.pub && !todos.some((x) => x.id === i.de)), x = lpCalcular(p, q), foi = x && !x.erro && await lpFoi(p, x);
  let roda = true; if (calc && calc.desenhar && !semFoto) { falar('Conferindo.'); try { await lpImagens(calc); } catch (e) { roda = false; falta.push('A roda do mapa não ficou pronta: ' + e.message + '. Vai só o texto.'); } }
  if (calc) vai.push(calc.desenhar && (semFoto || !roda) ? calc.semImagem : calc.dito);
  if (tir.length) vai.push(csPlural(tir.length, 'tiragem', 'tiragens') + (semFoto ? ', sem foto' : ', com a foto das cartas') + ': ' + tir.map((y) => y.nome).join(' e '));
  if (t) vai.push(tir.length || calc ? 'o texto do final' : 'o texto');
  const rs = o.som ? null : rasc.find((i) => i.som); if (o.som) vai.push('o áudio ' + o.som.de + ', ' + lsFala(o.som) + ', que você ouviu'); if (rs) vai.push('o áudio que já estava no rascunho' + (rs.ia ? ', com voz gerada por inteligência artificial' : '')); if (rasc.some((i) => i.som)) rasc.splice(rasc.findIndex((i) => i.som), 1);
  if (rasc.length) vai.push(csPlural(rasc.length, 'item que já estava no rascunho', 'itens que já estavam no rascunho'));
  const mapa = x && x.qual !== 'calculos';
  if (x && !foi && !calc) falta.push((mapa ? 'A imagem da roda do mapa não vai: ' : 'O cálculo não vai: ') + (x.erro ? x.erro.replace(/\.$/, '').replace(/^./, (l) => l.toLowerCase()) : 'você desmarcou') + '.');
  if (semFoto && ((calc && calc.desenhar) || tir.length)) falta.push('As imagens estão desligadas: ' + (calc && calc.desenhar ? 'a roda' : 'as fotos das cartas') + ' não ' + (calc && calc.desenhar ? 'vai.' : 'vão.'));
  if (!x && p.servico.oraculo === 'cartas' && !tir.length && !todos.some((i) => i.foto)) falta.push('Nenhuma foto de cartas vai.');
  const semBaralho = tir.filter((y) => !acharBaralho(y.h.baralhoId)); if (semBaralho.length && !semFoto) falta.push('A foto sai só com os nomes em: ' + semBaralho.map((y) => y.nome).join(', ') + ', porque o baralho não está neste aparelho.');
  const mudas = tir.filter((y) => !y.leitura); if (mudas.length) falta.push('Sem a leitura carta por carta: ' + mudas.map((y) => y.nome).join(', ') + '.');
  if (!t && !rasc.length) falta.push('Não há texto seu.');
  const g = p.estado !== 'publicado' && p.servico.preco;
  return 'Publicar para ' + ljNome(p.cid) + '? Vai: ' + vai.join('; ') + '.' + (g ? ' ' + ljCred(g) + (g === 1 ? ' é gasto' : ' são gastos') + '.' : '') + (falta.length ? ' Atenção: ' + falta.join(' ') : '');
}
ljTravar('lq-guardar', async () => {
  const o = await lpDaTela(); if (lsVai(o.p) || ls.grava) o.som = lsPronto(o); if (!lpTemAlgo(o)) { $('lq-texto').focus(); falar('Escreva a resposta.', true); return; }
  await lpMandar(o); falar('No rascunho.');
});
ljTravar('lq-publicar', async () => {
  const o = await lpDaTela(); o.som = lsPronto(o); const tem = lpTemAlgo(o); if (!tem && !o.p.itens.some((i) => !i.pub)) { $('lq-texto').focus(); falar('Escreva a resposta.', true); return; }
  if (!(await perguntar(await lpConferir(o), { sim: 'Publicar', nao: 'Voltar' }))) { falar('Não publiquei. Nada saiu deste aparelho.'); return; }
  if (lj.pedido !== o.p.id) return;
  if (tem) await lpMandar(o);
  await ljFazer({ acao: 'publicar', id: o.p.id });
});
