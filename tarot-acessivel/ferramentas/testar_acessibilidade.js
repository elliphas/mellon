// Teste de acessibilidade do Ânima (piloto): node tarot-acessivel/ferramentas/testar_acessibilidade.js
// Abre cada tela (função ir() da página) num Chromium sem janela e confere o que o TalkBack lê.
// Com A11Y_VERBOSO=1 lista também cada cenário conferido e quantos controles tinha.
// Saída: relatório em texto (também gravado em RELATORIO_A11Y.txt ao lado deste arquivo) e código 1 se houver falha.
// Não substitui o teste no aparelho: só pega erro estrutural (sem nome, sem alt, foco escondido, id repetido).
const fs = require('fs'), path = require('path');
const { chromium } = require('playwright');
const { servir, auditar, auditarDocumento } = require('../../_padroes/a11y/auditar.js');

const WEB = path.join(__dirname, '..', 'web');
const SAIDA = path.join(__dirname, 'RELATORIO_A11Y.txt');

// Roda dentro da página, uma vez: cria dados de mentira (baralho próprio, consulente, consultas, tiragem, material)
// para as telas que só abrem com estado. Nada disso é gravado fora do navegador do teste.
function semear() {
  const rws = BARALHOS.find((b) => b.embutido);
  const proprio = { id: 'meu-teste', nome: 'Baralho de teste', embutido: false, criado: 1, proporcao: 350 / 600,
    cartas: [{ id: 'c1', nome: 'Carta um' }, { id: 'c2', nome: 'Carta dois' }, { id: 'c3', nome: 'Carta três' }], fotos: { c1: { w: 350, h: 600, v: 1 } } };
  BARALHOS.push(proprio);
  const tiragem = TIRAGENS.find((t) => t.id === 'tres');
  novaLeitura(rws, tiragem, 'Pessoa Teste', false);
  leitura.cartas = leitura.cartas.map((_, i) => ({ id: rws.cartas[i].id, nome: rws.cartas[i].nome, inv: i === 1 }));
  window.__leitura = JSON.parse(JSON.stringify(leitura));
  consulentes.push({ id: 'c-teste', nome: 'Pessoa Teste', nasc: '1990-03-25', hora: '14:30', lugar: 'São Paulo', notas: 'nota', criado: 1 });
  const hoje = Date.now();
  const itens = [
    { id: 'i1', tipo: 'iching', titulo: 'Hexagrama 1', pergunta: 'Devo seguir?', texto: 'primeira linha\nsegunda linha', data: hoje - 2000, nota: 'minha nota', recado: 'um recado' },
    { id: 'i2', tipo: 'calculos', titulo: 'Numerologia', pergunta: '', texto: 'texto do cálculo', data: hoje - 1000 }
  ];
  consultas.push({ id: 'q1', consulenteId: 'c-teste', data: hoje - 5000, tema: 'Amor', oraculos: ['cartas', 'iching', 'calculos'], itens, encerrada: 0 });
  consultas.push({ id: 'q2', consulenteId: 'c-teste', data: hoje - 90000000, tema: '', oraculos: ['cartas'], itens: [], encerrada: hoje - 80000000 });
  consultas.push({ id: 'q-eu', eu: true, data: hoje, itens: JSON.parse(JSON.stringify(itens)) });
  const h = JSON.parse(JSON.stringify(__leitura)); h.consultaId = 'q1'; h.consulenteId = 'c-teste'; historico.unshift(h);
  const m = novoMaterial('Material de teste', __leitura);
  m.paginas.push({ tipo: 'tiragem', titulo: __leitura.tiragem.nome, texto: 'texto da tiragem', leitura: copiaDaLeitura(__leitura) });
  m.paginas.push({ tipo: 'carta', titulo: '', texto: '', carta: { baralhoId: rws.id, id: rws.cartas[0].id, nome: rws.cartas[0].nome, inv: false, posicao: 1, papel: '' } });
  m.paginas.push({ tipo: 'texto', titulo: 'Um texto', texto: 'palavras do texto' });
  window.__mat = m.id;
  window.__rws = rws.id;
  const dia = isoDoDia(hoje), antes = isoDoDia(hoje - 2 * 864e5);
  mmGravar('agenda', 'ag1', { texto: 'Lembrete de teste', data: dia, hora: '15:00', consulente_id: 'c-teste', consulente: 'Pessoa Teste', perfil: perfilId, feito: false });
  mmGravar('agenda', 'ag2', { texto: 'Lembrete atrasado', data: antes, hora: '', consulente_id: '', consulente: '', perfil: '', feito: false });
  mmGravar('diario', 'di1', { texto: 'primeira linha\nsegunda linha', data: dia, tipo: 'dia', perfil: perfilId });
  mmGravar('diario', 'mes-' + dia.slice(0, 7), { texto: 'Resumo de teste', data: dia.slice(0, 7) + '-01', tipo: 'mes', perfil: '' });
  mmGravar('significados', 'rws.m00', { baralho: 'rws', carta: 'm00', nome: 'O Louco', sentido: 'Começo', invertida: 'Freio' });
  mmGravar('modelos', 'amor', { nome: 'Amor', principal: { baralho: 'rws', tiragem: 'tres', quantidade: 0 }, apoio: { baralho: 'lenormand', tiragem: '', quantidade: 2 }, estilo: 'com calma' });
}

/** Uma loja ligada de mentira, sem servidor. */
function semearLoja() {
  window.__lojaParada = true; guardar(LJ_CHAVE, { chave: 'x', pub: 'x', priv: 'x', ligada: true });
  const s = LJ_PADRAO.servicos[0], agora = Date.now();
  lj.dados = { config: LJ_PADRAO, telegram: false, bot: 'bot_teste', usos: {}, clientes: [{ id: 'k1', nome: 'Pessoa Teste', criado: agora, minha: false, aceite: true, link: true, saldo: { disponivel: 20, reservado: 20 } }],
    compras: [{ id: 'o1', cid: 'k1', nome: 'Pacote de 20', creditos: 20, valor: 2000, estado: 'avisou', criado: agora }], pedidos: [{ id: 'p1', cid: 'k1', servico: s, estado: 'novo', criado: agora, prazo: agora, itens: [], cif: 'x' }],
    depoimentos: [{ id: 'p0', cid: 'k1', texto: 'Texto', autoriza: true, assina: true, estado: 'novo', quando: agora }], relatos: [{ numero: 2, cid: 'k1', area: 'pagamento', pedido: 'p1', quando: agora, estado: 'novo', cif: 'x', ia: 'vai' }, { numero: 1, cid: 'k1', area: 'outro', quando: agora, estado: 'resolvido', cif: 'x', ia: '' }], ponte: { ligada: true, areas: ['gestao', 'apresentacao', 'pedidos', 'rascunhos'], pub: 'x', foram: { p1: 'h' }, rascunhos: [], mudancas: [] }, resumo: { mes: '2027-01', valorMes: 0, vendasMes: 0, entregues: 0, livres: 20, reservados: 20 } };
}

/** O dedo em cima de um controle precisa cair nele (é assim que o TalkBack acha o foco), com a faixa de avisos na tela. Numa caixa de marcar vale a linha inteira. */
function alvos(tela) {
  const falhas = []; $('avisos').textContent = 'Aviso de teste na parte de baixo da tela'; if (dialogoAberto) return falhas;
  document.querySelectorAll('#' + tela + ' button, #' + tela + ' select, #' + tela + ' input, #' + tela + ' textarea').forEach((c) => {
    const alvo = c.closest('label.marca') || c; let r = alvo.getBoundingClientRect(); if (r.width < 2 || r.height < 2 || getComputedStyle(c).visibility === 'hidden') return;
    alvo.scrollIntoView({ block: 'center' }); r = alvo.getBoundingClientRect(); const mal = [];
    [[0.5, 0.5], [0.04, 0.5], [0.96, 0.5], [0.3, 0.12], [0.7, 0.88]].forEach(([x, y]) => { const px = r.left + r.width * x, py = r.top + r.height * y; if (py < 0 || py > innerHeight) return; const e = document.elementFromPoint(px, py); if (e !== c) mal.push(e ? e.tagName.toLowerCase() + (e.id ? '#' + e.id : '') : 'nada'); });
    if (mal.length) falhas.push('o dedo em cima de ' + (c.id || c.textContent.trim().slice(0, 40)) + ' cai em ' + [...new Set(mal)].join(', '));
  });
  // no fim da tela, a última opção fica por baixo da faixa de avisos, e tem de continuar valendo
  scrollTo(0, 1e6); const e = document.elementFromPoint(innerWidth / 2, innerHeight - 6); if (e && e.closest('#avisos')) falhas.push('a faixa de avisos pega o dedo');
  $('avisos').textContent = ''; scrollTo(0, 0); return falhas;
}

// Cenários das telas que só abrem com estado: { rotulo, tela, preparo (roda na página), depois (opcional, roda depois de abrir) }.
const CENARIOS = [
  { rotulo: 'ajustes, com busca', tela: 'config', preparo: "baFica = true; $('ba-texto').value = 'som';" },
  { rotulo: 'consulente', tela: 'consulente', preparo: "csVendoC = 'c-teste';" },
  { rotulo: 'consulta de consulente em andamento', tela: 'consulta', preparo: "csVendoQ = 'q1'; csDefinirAtiva('q1'); csUltimoItemId = 'i1';" },
  { rotulo: 'consulta encerrada', tela: 'consulta', preparo: "csVendoQ = 'q2'; csDefinirAtiva(null); csUltimoItemId = null;" },
  { rotulo: 'consulta Para mim', tela: 'consulta', preparo: "csVendoQ = 'q-eu'; csDefinirAtiva('q-eu'); csUltimoItemId = '*';" },
  { rotulo: 'consulta com recado pronto', tela: 'consulta', preparo: "consultas.find((q) => q.id === 'q1').mensagem = 'Oi'; csVendoQ = 'q1';" },
  { rotulo: 'modelo de leitura', tela: 'padrao-jogo', preparo: "pjModelo = 'amor';" },
  { rotulo: 'padrão de jogo', tela: 'padrao-jogo', preparo: 'pjModelo = null;' },
  { rotulo: 'embaralhar', tela: 'embaralhar', preparo: "leitura = JSON.parse(JSON.stringify(__leitura)); leitura.cartas = leitura.cartas.map(() => null); embaralhandoClar = null;" },
  { rotulo: 'mesa, tirando', tela: 'mesa', preparo: "leituraNaMesa = JSON.parse(JSON.stringify(__leitura)); mesaSoLeitura = false; baralhoDoMonte = acharBaralho(__rws); monte = monteSemAsDaMesa(baralhoDoMonte, leituraNaMesa);", abas: true },
  { rotulo: 'mesa, só leitura', tela: 'mesa', preparo: "leituraNaMesa = JSON.parse(JSON.stringify(__leitura)); leituraNaMesa.id += 'g'; mesaSoLeitura = true;", abas: true },
  { rotulo: 'material', tela: 'material', preparo: "matAberto = __mat;" },
  { rotulo: 'página, capa', tela: 'pagina', preparo: "matAberto = __mat; paginaAberta = 0;" },
  { rotulo: 'página, tiragem', tela: 'pagina', preparo: "matAberto = __mat; paginaAberta = 1;" },
  { rotulo: 'página, carta', tela: 'pagina', preparo: "matAberto = __mat; paginaAberta = 2;" },
  { rotulo: 'página, texto', tela: 'pagina', preparo: "matAberto = __mat; paginaAberta = 3;" },
  { rotulo: 'baralho embutido', tela: 'baralho', preparo: "baralhoAberto = __rws;" },
  { rotulo: 'baralho próprio', tela: 'baralho', preparo: "baralhoAberto = 'meu-teste';" },
  { rotulo: 'carta de baralho embutido', tela: 'carta', preparo: "baralhoAberto = __rws; cartaAberta = 0; emSequencia = false;" },
  { rotulo: 'carta própria com foto', tela: 'carta', preparo: "baralhoAberto = 'meu-teste'; cartaAberta = 0; emSequencia = false;" },
  { rotulo: 'carta própria sem foto', tela: 'carta', preparo: "baralhoAberto = 'meu-teste'; cartaAberta = 1; emSequencia = false;" },
  { rotulo: 'montagem, tirar foto', tela: 'montagem', preparo: "baralhoAberto = 'meu-teste'; MONTAGEM.comecar(); telaAtual === 'montagem' || ir('montagem', true);" },
  { rotulo: 'montagem, editor da foto', tela: 'montagem', preparo: "baralhoAberto = 'meu-teste'; MONTAGEM.editar('c1');" },
  { rotulo: 'conector do celular, sem ligar', tela: 'claude-celular', preparo: 'A.pc = true; localStorage.removeItem(CN_CEL);' },
  { rotulo: 'conector do celular, ligado e sem senha', tela: 'claude-celular', preparo: "A.pc = true; guardar(CN_CEL, { chave: 'x', marca: '0000', zerado: 0 });" },
  { rotulo: 'Claude, com o conector do celular', tela: 'claude', preparo: 'cxDesenhar();' },
  { rotulo: 'fichas, com o conector do celular', tela: 'claude', preparo: 'cxDesenhar();' },
  { rotulo: 'baralho próprio, com o conector do celular', tela: 'baralho', preparo: "baralhoAberto = 'meu-teste';" },
  { rotulo: 'funções, com o conector do celular', tela: 'aj-conector', preparo: '' },
  { rotulo: 'fichas, com o conector próprio', tela: 'claude', preparo: 'delete A.pc; localStorage.removeItem(CN_CEL); cxDesenhar();' },
  { rotulo: 'loja ligada', tela: 'loja', preparo: 'semearLoja();' },
  { rotulo: 'loja, depoimentos', tela: 'loja-depoimentos', preparo: 'semearLoja();' },
  { rotulo: 'loja, relatos de problemas', tela: 'loja-relatos', preparo: 'semearLoja();' },
  { rotulo: 'loja, pedido', tela: 'loja-pedido', preparo: "semearLoja(); lj.pedido = 'p1';" },
  { rotulo: 'loja, mudanças propostas pela Muse', tela: 'loja', preparo: "semearLoja(); lj.dados.ponte.mudancas = [1, 2].map((n) => ({ id: 'm' + n, quando: Date.now(), frase: 'Mudar a loja: prazo.', valores: { prazo: 40 + n, 'servicos/pergunta/preco': 12 }, antes: { prazo: 72 } }));" },
  { rotulo: 'loja, pedido com rascunho da Muse', tela: 'loja-pedido', preparo: "semearLoja(); lj.pedido = 'p1'; lj.dados.clientes[0].privacidade = LJ_PRIVACIDADE_MUSE; lj.dados.ponte.rascunhos = [{ id: 'p1', quando: Date.now(), cif: 'rascunho-de-mentira' }]; lj.abertos.set('mp1' + 'rascunho-de-mentira'.slice(-12), { texto: 'Texto de teste', tiragens: [] });" },
  { rotulo: 'loja, pedido com áudio de arquivo e áudio da Muse', tela: 'loja-pedido', preparo: "semearLoja(); lj.pedido = 'p1'; lj.dados.ponte.audios = [{ pedido: 'p1', id: 'a1', quando: Date.now(), dur: 65, mime: 'audio/mpeg' }]; lj.sons.set('p1', { id: 'a2', bytes: new Uint8Array(9), mime: 'audio/wav', dur: 3, arquivo: true, de: 'do arquivo teste.wav' });" },
  { rotulo: 'loja, fecho', tela: 'loja-fecho', preparo: 'semearLoja();' },
  { rotulo: 'loja, criar conta de consulente', tela: 'loja-cliente-novo', preparo: 'semearLoja(); ljCriarCliente();' },
  { rotulo: 'loja, clientes', tela: 'loja-clientes', preparo: 'semearLoja();' },
  { rotulo: 'loja, cliente', tela: 'loja-cliente', preparo: "semearLoja(); lj.cliente = 'k1';" },
  { rotulo: 'loja, pedidos', tela: 'loja-pedidos', preparo: 'semearLoja();' },
  { rotulo: 'loja, preços', tela: 'loja-precos', preparo: 'semearLoja();' },
  { rotulo: 'loja, serviço', tela: 'loja-item', preparo: "semearLoja(); lj.item = { lista: 'servicos', x: LJ_PADRAO.servicos[0] };" },
  { rotulo: 'loja, quantidade', tela: 'loja-avulso', preparo: "semearLoja(); lj.dados.config.avulso = Object.assign({}, LJ_AVULSO, { faixas: [{ de: 500, bonus: 50 }] });" },
  { rotulo: 'loja, aparência', tela: 'loja-aparencia', preparo: "semearLoja(); lj.dados.config = Object.assign({}, lj.dados.config, { tema: 'proprio' });" },
  { rotulo: 'loja, perguntas frequentes', tela: 'loja-faq', preparo: 'semearLoja();' },
  { rotulo: 'loja, uma pergunta frequente', tela: 'loja-item', preparo: "semearLoja(); lj.item = { lista: 'faq', x: Object.assign({ pos: 1 }, LJ_FAQ[0]) };" },
  { rotulo: 'loja, ajustes', tela: 'loja-ajustes', preparo: 'semearLoja();' },
  { rotulo: 'Muse, com a chave antiga da ponte', tela: 'muse', preparo: "semearLoja(); guardar(PN_HA, true); pnVisto = { ligada: true, chave: true, areas: ['gestao', 'pedidos'] };" }
];

(async () => {
  const srv = await servir(WEB);
  const url = 'http://127.0.0.1:' + srv.address().port + '/index.html';
  const t0 = Date.now();
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 412, height: 915 }, deviceScaleFactor: 1, locale: 'pt-BR' });
  const p = await ctx.newPage();
  const errosJs = [];
  p.on('pageerror', (e) => errosJs.push(String(e).split('\n')[0]));
  await p.goto(url);
  await p.waitForTimeout(1200);
  await p.addScriptTag({ content: auditar.toString() + '\n' + auditarDocumento.toString() + '\n' + semear.toString() + '\n' + semearLoja.toString() + '\n' + alvos.toString() });
  await p.evaluate(() => semear());

  const out = [];
  let totalFalhas = 0, totalAvisos = 0;
  const doc = await p.evaluate(() => auditarDocumento());
  if (doc.length) { out.push('DOCUMENTO'); doc.forEach((f) => out.push('  FALHA: ' + f)); totalFalhas += doc.length; }

  const cobertas = new Set(CENARIOS.map((c) => c.tela));
  const todas = await p.evaluate(() => [...document.querySelectorAll('section.tela')].map((t) => t.id.replace(/^tela-/, '')));
  const telas = todas.filter((n) => !cobertas.has(n));
  const naoAbriu = [];
  const conferir = (n) => p.evaluate((t) => { const r = auditar(t); r.falhas.push(...alvos(t)); return r; }, 'tela-' + n);
  for (const nome of telas) {
    const abriu = await p.evaluate((n) => {
      try { ir(n, true); return document.getElementById('tela-' + n).hidden ? 'a tela continuou escondida depois de ir()' : ''; }
      catch (e) { return 'ir() lançou: ' + e.message; }
    }, nome);
    if (abriu) { naoAbriu.push(nome + ': ' + abriu); continue; }
    await p.waitForTimeout(120);
    // as telas da mesa radiônica sem nada escolhido voltam sozinhas (são conferidas com estado em testar_mesa_rad.js)
    if (/^mr-/.test(nome) && await p.evaluate((n) => document.getElementById('tela-' + n).hidden, nome)) continue;
    const r = await conferir(nome);
    totalFalhas += r.falhas.length; totalAvisos += r.avisos.length;
    if (r.falhas.length || r.avisos.length) {
      out.push('TELA ' + nome + ' (' + r.controles + ' controles)');
      r.falhas.forEach((f) => out.push('  FALHA: ' + f));
      r.avisos.forEach((f) => out.push('  aviso: ' + f));
    }
  }
  // telas com estado: cada cenário prepara os dados e abre a tela; a mesa é conferida em todas as abas
  let cenariosOk = 0;
  const registrar = (rotulo, r, cont) => {
    totalFalhas += r.falhas.length; totalAvisos += r.avisos.length;
    if (process.env.A11Y_VERBOSO) out.push('conferida: ' + rotulo + ', ' + cont + ' controles');
    if (r.falhas.length || r.avisos.length) {
      out.push('TELA ' + rotulo + ' (' + cont + ' controles)');
      r.falhas.forEach((f) => out.push('  FALHA: ' + f));
      r.avisos.forEach((f) => out.push('  aviso: ' + f));
    }
  };
  for (const c of CENARIOS) {
    const abriu = await p.evaluate(({ preparo, tela }) => {
      try {
        (0, eval)(preparo);
        ir(tela, true);
        return document.getElementById('tela-' + tela).hidden ? 'a tela continuou escondida (o app voltou para outra tela)' : '';
      } catch (e) { return 'falhou: ' + e.message; }
    }, c);
    if (abriu) { naoAbriu.push(c.rotulo + ': ' + abriu); continue; }
    cenariosOk++;
    await p.waitForTimeout(150);
    if (c.abas) {
      const abas = await p.evaluate(() => ABAS_MESA.slice());
      for (const a of abas) {
        await p.evaluate((n) => mostrarAba(n), a);
        const r = await conferir(c.tela);
        registrar(c.rotulo + ', aba ' + a, r, r.controles);
      }
    } else {
      const r = await conferir(c.tela);
      registrar(c.rotulo, r, r.controles);
    }
  }
  // a loja se redesenha quando a rede responde: o que não mudou tem de continuar sendo o mesmo botão, com o toque novo
  const mantem = await p.evaluate(() => { semearLoja(); ir('loja', true); const b = document.querySelector('#lj-esperando ul button'); lj.dados = JSON.parse(JSON.stringify(lj.dados)); lj.dados.depoimentos = []; LJ_TELAS.loja(); const o = document.querySelector('#lj-esperando ul button'); let foi = ''; const antes = ljAbrirPedido; ljAbrirPedido = (id) => { foi = id; }; o.click(); ljAbrirPedido = antes; return b === o && foi === 'p1' && !document.querySelector('#lj-esperando').textContent.includes('Depoimentos novos'); });
  if (!mantem) { totalFalhas++; out.push('LOJA', '  FALHA: redesenhar trocou um botão que não mudou'); }
  await b.close(); srv.close();

  const cab = [
    'Teste de acessibilidade do Ânima (piloto), ' + new Date().toISOString().slice(0, 16).replace('T', ' ') + ' UTC',
    'Telas abertas: ' + (todas.length - naoAbriu.filter((m) => !CENARIOS.some((c) => m.startsWith(c.rotulo + ':'))).length) + ' de ' + todas.length + ', mais ' + cenariosOk + ' de ' + CENARIOS.length + ' cenários com estado. Falhas: ' + totalFalhas + '. Avisos: ' + totalAvisos + '. Tempo: ' + ((Date.now() - t0) / 1000).toFixed(1) + ' s.',
    'Falha = o TalkBack lê errado ou não lê. Aviso = vale olhar, mas pode ser intencional.',
    ''
  ];
  if (naoAbriu.length) { out.push('TELAS OU CENÁRIOS QUE NÃO ABRIRAM (ficaram sem teste):'); naoAbriu.forEach((m) => out.push('  ' + m)); }
  if (errosJs.length) { out.push('ERROS DE JAVASCRIPT DURANTE O TESTE:'); [...new Set(errosJs)].slice(0, 10).forEach((m) => out.push('  ' + m)); }
  const rel = cab.concat(out).join('\n') + '\n';
  fs.writeFileSync(SAIDA, rel);
  console.log(rel);
  // Os três conectores andam por igual (regra do CONTEXTO.md). É rápido, e roda junto daqui ao fim de cada turno.
  const igual = require('child_process').spawnSync(process.execPath, [path.join(__dirname, 'testar_conector_igual.js')], { encoding: 'utf8', timeout: 30000 });
  if (igual.status) console.log(igual.stdout + igual.stderr);
  // a palavra é consulente, e não cliente, em tudo que se vê ou ouve
  const palavra = require('child_process').spawnSync(process.execPath, [path.join(__dirname, 'testar_consulente.js')], { encoding: 'utf8', timeout: 30000 });
  if (palavra.status) console.log(palavra.stdout + palavra.stderr);
  process.exit(totalFalhas || igual.status !== 0 || palavra.status !== 0 ? 1 : 0);
})().catch((e) => { console.log('O teste quebrou: ' + e.message); process.exit(2); });
