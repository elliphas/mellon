// Teste das fichas, consultas, cálculos e consulta de sempre no conector do Claude: node tarot-acessivel/ferramentas/testar_conector_fichas.js [captura.jpg]
// Roda conector/conector.js no Node, com um armazenamento de mentira, e o app no Chromium pelos botões da tela.
// Não substitui o teste na Cloudflare nem no aparelho.
const fs = require('fs'), os = require('os'), path = require('path'), http = require('http'), assert = require('assert');
const { execFileSync, execFile } = require('child_process');
const { chromium } = require('playwright');
const { servir } = require('../../_padroes/a11y/auditar.js');
const CON = path.join(__dirname, '..', 'conector'), WEB = path.join(__dirname, '..', 'web');

class Guarda {
  constructor() { this.m = new Map(); this.alarme = null; }
  async get(k) { return structuredClone(this.m.get(k)); }
  async put(k, v) { for (const [a, b] of typeof k === 'string' ? [[k, v]] : Object.entries(k)) this.m.set(a, structuredClone(b)); }
  async delete(k) { const l = [].concat(k); assert(l.length <= 128, 'a Cloudflare só apaga 128 por vez'); for (const a of l) this.m.delete(a); }
  async deleteAll() { this.m.clear(); }
  async list({ prefix }) { return new Map([...this.m].filter(([k]) => k.startsWith(prefix)).sort().map(([k, v]) => [k, structuredClone(v)])); }
  async getAlarm() { return this.alarme; }
  async setAlarm(t) { this.alarme = t; }
  async deleteAlarm() { this.alarme = null; }
}

(async () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'conector-'));
  const gerado = path.join(CON, 'dados-gerados.mjs'), jaHavia = fs.existsSync(gerado);
  execFileSync('node', [path.join(CON, 'preparar.js')]);
  fs.copyFileSync(gerado, path.join(tmp, 'dados-gerados.mjs'));
  if (!jaHavia) fs.unlinkSync(gerado);
  ['gerir.mjs', 'importar.mjs', 'pix.mjs', 'muse.mjs'].forEach((f) => fs.copyFileSync(path.join(CON, f), path.join(tmp, f)));
  fs.copyFileSync(path.join(CON, 'conector.js'), path.join(tmp, 'conector.mjs'));
  fs.copyFileSync(path.join(CON, 'conferir.mjs'), path.join(tmp, 'conferir.mjs'));
  const { default: worker, Caixa } = await import(path.join(tmp, 'conector.mjs'));
  const mesasApagadas = [];
  const env = { MESA_SVC: { fetch: async (r) => {
    const p = new URL(r.url).pathname;
    if (r.method === 'DELETE') mesasApagadas.push(p);
    if (p.startsWith('/carta/')) return new Response(fs.readFileSync(path.join(WEB, p.slice(7))), { headers: { 'Content-Type': 'image/jpeg' } });
    return p === '/api/mesa' ? Response.json({ id: 'mesa1', segredo: 's', expira: Date.now() + 864e5 }) : Response.json({ ok: true });
  } } };
  const caixas = {};
  env.CAIXA = { idFromName: (n) => n, get: (n) => (caixas[n] = caixas[n] || new Caixa({ storage: new Guarda() }, env)) };
  const srvC = http.createServer(async (q, r) => {
    const partes = []; for await (const x of q) partes.push(x);
    const res = await worker.fetch(new Request('http://x' + q.url, { method: q.method, headers: q.headers, body: ['GET', 'HEAD', 'OPTIONS'].includes(q.method) ? undefined : Buffer.concat(partes) }), env);
    r.writeHead(res.status, Object.fromEntries(res.headers)); r.end(Buffer.from(await res.arrayBuffer()));
  });
  await new Promise((ok) => srvC.listen(0, '127.0.0.1', ok));
  const base = 'http://127.0.0.1:' + srvC.address().port;
  const srvW = await servir(WEB), nav = await chromium.launch();
  const relogio = Date.now; // para adiantar o tempo do servidor
  let feitos = 0;
  const ok = (cond, nome) => { assert(cond, nome); feitos++; console.log('ok: ' + nome); };
  try {
    await new Promise((bom, ruim) => execFile('node', [path.join(tmp, 'conferir.mjs'), base], (e, s, err) => (e ? ruim(new Error(err)) : bom())));
    ok(true, 'conferir.mjs, o mesmo que o fluxo roda depois de publicar');

    const p = await nav.newPage({ viewport: { width: 400, height: 900 } }), erros = [];
    p.on('pageerror', (e) => erros.push(String(e)));
    await p.addInitScript((s) => {
      window.__servidorConector = s;
      if (localStorage.getItem('teste.semeado')) return;
      localStorage.setItem('teste.semeado', '1');
      const cartas = ['O Um', 'A Dama', 'O Rei', 'O Anel', 'A Torre', 'O Mago', 'A Ponte', 'O Rio', 'A Lua', 'O Sol', 'A Porta'].map((nome, i) => ({ id: 'k' + (i + 1), nome, descricao: '' }));
      const fotos = {}; cartas.forEach((c) => { fotos[c.id] = { v: 1, w: 350, h: 600 }; });
      localStorage.setItem('teste.baralhos', JSON.stringify({ bmeu: { nome: 'Baralho Inventado', criado: 1, prox: 12, cartas, fotos } }));
      localStorage.setItem('tarot.consulentes', JSON.stringify([
        { id: 'c1', nome: 'Íris Inventada', nasc: '1990-03-25', hora: '14:30', lugar: 'Olinda', notas: 'segredo da ficha', criado: 1 },
        { id: 'c2', nome: 'Noa Inventade', nasc: '', hora: '', lugar: '', notas: '', criado: 1 }]));
      localStorage.setItem('tarot.consultas', JSON.stringify([{ id: 'q1', consulenteId: 'c1', data: 1700000000000, tema: '', pergunta: 'Mudo de casa?', oraculos: ['iching'], nota: 'nota da consulta', recado: 'recado antigo', proxima: '', v2: 1, encerrada: 1700000000000,
        itens: [{ id: 'i1', tipo: 'iching', titulo: 'Hexagrama 1', pergunta: '', texto: 'O Criativo', data: 1700000000000, nota: '', recado: '' }] }]));
    }, base);
    await p.route('**/meus/**', (r) => r.fulfill({ path: path.join(WEB, 'rws', 'm00.jpg'), contentType: 'image/jpeg' }));
    await p.goto('http://127.0.0.1:' + srvW.address().port + '/index.html');
    await p.waitForTimeout(1200);
    await p.evaluate(() => { window.__falas = []; const f = falar; falar = (t, u) => { window.__falas.push(t); f(t, u); }; });
    const chave = await p.evaluate(() => cnChave());
    const mcp = async (name, args, k) => {
      const r = await (await fetch(base + '/mcp/' + (k || chave), { method: 'POST', body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name, arguments: args || {} } }) })).json();
      const t = r.result.content[0].text;
      return r.result.isError ? { erro: t } : (() => { try { return JSON.parse(t); } catch (e) { return t; } })();
    };
    const fala = async (re, fazer) => {
      await p.evaluate(() => { window.__falas = []; });
      await fazer();
      await p.waitForFunction((s) => window.__falas.some((t) => new RegExp(s).test(t)), re.source, { timeout: 15000 }).catch(async () => { throw new Error('não falou ' + re + '; falou: ' + JSON.stringify(await p.evaluate(() => window.__falas))); });
      return p.evaluate(() => window.__falas.join(' | '));
    };
    const tela = async (id) => { await p.evaluate((t) => { pilha.length = 0; pilha.push('inicio'); ir(t, true); }, id); await p.waitForTimeout(250); };
    const criarSenha = async (s) => { await p.click('#fc-senha'); await p.fill('#dlg-campo', s); await p.click('#dlg-sim'); };
    const caixa = () => Object.values(caixas).find((c) => c.chave === chave).st;
    const guardadoNoServidor = () => JSON.stringify([...caixa().m]);

    // ---- senha e envio
    ok(/Ainda não há senha/.test((await mcp('destrancar', { senha: 'qualquer coisa' })).erro), 'sem senha criada, o Claude é avisado');
    await tela('claude'); await p.waitForTimeout(300);
    ok(await p.evaluate(() => !$('fc-mandar').checked && $('fc-partes').hidden && $('fc-destravar').hidden && $('fc-buscar').hidden), 'de fábrica, desligado');
    await fala(/Crie a senha primeiro/, () => p.click('#fc-mandar'));
    ok(await p.evaluate(() => !$('fc-mandar').checked), 'sem senha não liga o envio');
    await fala(/Senha curta/, () => criarSenha('abc 12'));
    await fala(/Senha criada/, () => criarSenha('Lua, Pedra e Rio'));
    ok(await p.evaluate(() => $('fc-estado').textContent === 'Trancado.' && !JSON.stringify(localStorage).toLowerCase().includes('pedra')), 'senha criada; ela não fica escrita no aparelho');
    ok(![...caixa().m.keys()].some((k) => /^[kh]:/.test(k)), 'criar a senha não manda ficha nenhuma');
    await p.click('#fc-mandar');
    await fala(/2 fichas mandadas/, () => p.click('#dlg-sim'));
    ok(!/Inventad|segredo|Olinda|Mudo de casa/.test(guardadoNoServidor()), 'no servidor as fichas estão cifradas');
    await fala(/Nada novo para mandar/, () => p.click('#fc-agora'));
    ok(true, 'mandar de novo não repete');

    // ---- trancado, senha errada, bloqueio
    for (const [n, a] of [['listar_fichas'], ['ler_ficha', { consulente_id: 'c1' }], ['criar_consulta', { consulente: 'X', tiragens: [{ quantidade: 1 }] }], ['listar_consultas']]) assert(/trancado/.test((await mcp(n, a)).erro), n);
    ok(true, 'trancado, nada é lido nem criado');
    ok(/Restam 2/.test((await mcp('destrancar', { senha: 'errada errada' })).erro), 'senha errada conta');
    ok(/Destrancado/.test(await mcp('destrancar', { senha: 'lua pedra e RIO.' })), 'senha certa abre, sem ligar para maiúsculas e pontuação');
    ok((await mcp('listar_fichas')).length === 2, 'destrancado, lista as fichas');
    ok((await mcp('listar_fichas', { busca: 'iris' })).length === 1, 'busca sem acento');
    const f = await mcp('ler_ficha', { consulente_id: 'c1' });
    ok(f.nascimento === '1990-03-25' && f.anotacoes === 'segredo da ficha' && f.consultas[0].resultados[0].texto === 'O Criativo' && f.consultas[0].recado === 'recado antigo' && !('perfil' in f), 'a ficha vem com dados, anotações e histórico');
    ok(!guardadoNoServidor().includes(await p.evaluate(() => fcCofre().k)), 'aberto, a chave não fica solta no servidor');
    ok(/Ainda não há senha/.test((await mcp('listar_fichas', {}, 'a'.repeat(64))).erro), 'outro endereço não vê nada');
    await mcp('trancar');
    ok(/trancado/.test((await mcp('listar_fichas')).erro), 'o comando trancar tranca');
    const varias = await Promise.all(Array.from({ length: 8 }, (_, i) => mcp('destrancar', { senha: 'tentativa ' + i })));
    ok(varias.every((r) => r.erro) && (await caixa().get('cofre')).erros === 3, 'oito tentativas juntas: só três são conferidas');
    ok(/Bloqueado/.test((await mcp('destrancar', { senha: 'lua pedra e rio' })).erro), 'bloqueado, nem a senha certa abre');
    await tela('claude-fichas'); await p.waitForTimeout(300);
    ok(await p.evaluate(() => /Bloqueado/.test($('fc-estado').textContent) && $('fc-destravar').textContent.startsWith('Liberar')), 'o app mostra o bloqueio');
    await fala(/Destravado até/, () => p.click('#fc-destravar'));
    ok((await mcp('listar_fichas')).length === 2, 'o botão libera e destrava, sem senha no chat');

    // ---- tempo escolhido no app
    await fala(/passa a durar 2 horas/, () => p.selectOption('#fc-tempo', '120'));
    await fala(/Destravado até/, () => p.click('#fc-destravar'));
    ok(caixa().m.get('aberto').ate - relogio() > 119 * 60000, 'o botão abre por 2 horas');
    await mcp('trancar');
    ok(/2 horas/.test(JSON.stringify(await mcp('destrancar', { senha: 'lua pedra e rio' }))), 'a senha no chat também abre por 2 horas');
    await fala(/passa a durar 30 minutos/, () => p.selectOption('#fc-tempo', '30'));
    ok(caixa().m.get('aberto').ate - relogio() <= 30 * 60000 + 1000, 'tempo menor encurta o que estava aberto');
    await fala(/Destravado até/, () => p.click('#fc-destravar'));

    // ---- 30 minutos
    const alarme = caixa().alarme;
    ok(alarme - relogio() <= 30 * 60000 + 1000, 'o servidor marcou a hora de trancar');
    Date.now = () => relogio() + 31 * 60000;
    ok(/trancado/.test((await mcp('listar_fichas')).erro), 'depois de 30 minutos está trancado');
    Date.now = relogio;
    await fala(/Destravado até/, () => p.click('#fc-destravar'));
    Date.now = () => relogio() + 31 * 60000;
    await Object.values(caixas).find((c) => c.chave === chave).alarm();
    ok(!(await caixa().get('aberto')) && caixa().m.has('k:c1'), 'o alarme apaga a chave do servidor, e as fichas ficam');
    Date.now = relogio;
    await fala(/Destravado até/, () => p.click('#fc-destravar'));
    if (process.argv[2]) await p.screenshot({ path: process.argv[2], type: 'jpeg', quality: 70, fullPage: true });

    // ---- criar consultas
    await p.evaluate(async () => { await cnMandarBaralho(acharBaralho('bmeu')); });
    ok(/No máximo 8/.test((await mcp('criar_consulta', { consulente_id: 'c1', tiragens: Array(9).fill({ quantidade: 1 }) })).erro), 'tiragens demais são recusadas');
    ok(/nome exato.*Íris Inventada/.test((await mcp('criar_consulta', { consulente: 'Iris', tiragens: [{ quantidade: 1 }] })).erro), 'nome parecido não é adivinhado');
    ok(/Data errada/.test((await mcp('criar_consulta', { consulente_id: 'c1', data_hora: '2026-02-31', tiragens: [{ quantidade: 1 }] })).erro), 'data que não existe é recusada');
    ok(/Carta desconhecida/.test((await mcp('criar_consulta', { consulente_id: 'c1', tiragens: [{ cartas: [{ id: 'zz' }] }] })).erro), 'carta inventada é recusada');
    ok(/repetida/.test((await mcp('criar_consulta', { consulente_id: 'c1', tiragens: [{ cartas: [{ id: 'm00' }, { id: 'm00' }] }] })).erro), 'carta repetida é recusada');
    const papeis = ['Terra', 'Ar', 'Fogo', 'Água', 'Espírito', 'Conselho', 'Desfecho'];
    const c = await mcp('criar_consulta', { consulente: 'iris inventada', pergunta: 'Vai em paz?', data_hora: '2026-12-20 21:15', tiragens: [{ quantidade: 7, titulo: 'Roda de sete', papeis }, { baralho: 'bmeu', tiragem: 'celta', apoio: true }, { cartas: [{ id: 'm13', invertida: true }, { id: 'c02' }], tiragem: 'europeu', apoio: true }] });
    ok(c.consulta_id && c.resultados[0].cartas.length === 7 && c.resultados[1].cartas.length === 10 && c.resultados[2].cartas[0].nome === 'A Morte' && c.resultados[2].cartas[0].invertida, 'cria com sorteio, baralho próprio e cartas já sorteadas');
    await mcp('revisar_consulta', { consulta_id: c.consulta_id, recado: 'Leitura geral.', anotacao: 'só minha', itens: [{ id: c.resultados[0].id, recado: 'Leitura das sete.' }] });
    ok((await mcp('ler_consulta', { consulta_id: c.consulta_id })).recado === 'Leitura geral.' && (await mcp('ler_ficha', { consulente_id: 'c1' })).criadas_aqui.length === 1, 'a leitura entra na consulta criada, que aparece na ficha');
    ok(!/Leitura|Vai em paz/.test(guardadoNoServidor()), 'a consulta criada fica cifrada');
    const nova = await mcp('criar_consulta', { consulente: 'Pessoa Nova', nascimento: '1989-06-21', tiragens: [{ baralho: 'runas', quantidade: 3 }] });
    ok(/cria a ficha/.test(nova.ficha), 'quem não tem ficha vai como nova');

    // ---- buscar no app
    await tela('consulentes');
    const falou = await fala(/consultas novas/, () => p.click('#cs-claude-buscar'));
    ok(/2 consultas novas: Íris Inventada, Pessoa Nova/.test(falou), 'o app busca e diz de quem são');
    const r = await p.evaluate((id) => { const q = consultas.find((x) => x.id === id), h = historico.filter((x) => x.consultaId === id).sort((a, b) => a.data - b.data);
      return { c: q.consulenteId, d: new Date(q.data).toString().slice(0, 21), recado: q.recado, nota: q.nota, n: h.length, papel: h[0].tiragem.pos[2].papel, rec: h[0].recado, nome: h[1].tiragem.nome, bar: h[1].baralhoId, inv: h[2].cartas[0].inv, perg: h[1].pergunta, x: h.map((l) => Math.max(...l.tiragem.pos.map((z) => z.x))), nova: consulentes.find((x) => x.nome === 'Pessoa Nova').nasc }; }, c.consulta_id);
    ok(r.c === 'c1' && r.d === 'Sun Dec 20 2026 21:15' && r.n === 3 && r.recado === 'Leitura geral.' && r.nota === 'só minha', 'entra na ficha certa, com data, hora, leitura e três tiragens');
    ok(r.papel === 'Fogo' && r.rec === 'Leitura das sete.' && r.nome === 'Cruz Celta, apoio' && r.bar === 'bmeu' && r.inv && r.perg === 'Vai em paz?', 'posições, baralho próprio, invertida e pergunta conferem');
    ok(r.nova === '1989-06-21', 'a ficha nova nasce com o nascimento');
    await fala(/Nada novo/, () => p.click('#cs-claude-buscar'));
    ok(await p.evaluate(() => consultas.length === 3 && historico.length === 4), 'buscar de novo não duplica');

    await p.evaluate((id) => csAbrirConsulta(id), c.consulta_id); await p.waitForTimeout(700);
    const itens = await p.$$('#cc-itens > .resultado-item');
    ok(itens.length === 3, 'a consulta mostra as três tiragens');
    await p.evaluate(() => { document.querySelectorAll('#cc-itens .topico').forEach((b) => detalhesAbrir(b.id, true)); });
    await p.click('#cc-itens > .resultado-item:nth-child(2) >> text=Abrir a tiragem na mesa das cartas'); await p.waitForTimeout(600);
    ok(await p.evaluate(() => telaAtual === 'mesa' && /Cruz Celta, apoio/.test($('mesa-titulo').textContent)), 'a tiragem abre na mesa');
    const pdf = await p.evaluate(async (id) => { const q = consultas.find((x) => x.id === id), k = csConsulente(q.consulenteId), m = csMontarArquivo(k, q, 'consulta'); let fotos = 0; const antes = carregarImagem; carregarImagem = async (u) => { const im = await antes(u); if (im && u.startsWith('meus/')) fotos++; return im; }; const imgs = []; for (const i of m.sec[0].itens) imgs.push((await csCanvasesDe(i)).length); return { imgs, fotos, t: csTextoArquivo(k, m) }; }, c.consulta_id);
    ok(pdf.imgs.join() === '1,1,1' && pdf.fotos === 10, 'o arquivo leva a imagem das três, com as fotos do baralho próprio');
    ok(/Leitura das sete/.test(pdf.t) && /Leitura geral/.test(pdf.t) && !/só minha/.test(pdf.t), 'o arquivo leva a leitura e não leva a anotação');

    // ---- completar depois
    await p.evaluate((id) => { const q = consultas.find((x) => x.id === id); q.recado = 'Escrevi aqui.'; csSalvarQ(); }, c.consulta_id);
    await mcp('revisar_consulta', { consulta_id: c.consulta_id, recado: 'Outra leitura.', itens: [{ id: c.resultados[1].id, recado: 'Leitura do apoio.' }] });
    await tela('consulentes');
    await fala(/o que você escreveu aqui ficou/, () => p.click('#cs-claude-buscar'));
    ok(await p.evaluate(([id, t]) => consultas.find((x) => x.id === id).recado === 'Escrevi aqui.' && historico.find((x) => x.id === t).recado === 'Leitura do apoio.' && consultas.length === 3, [c.consulta_id, c.resultados[1].id]), 'completar depois entra, sem passar por cima do que foi escrito no app');
    await p.evaluate((id) => { consultas = consultas.filter((x) => x.id !== id); csSalvarQ(); }, nova.consulta_id);
    await fala(/Nada novo/, () => p.click('#cs-claude-buscar'));
    ok(await p.evaluate(() => consultas.length === 2), 'consulta apagada no app não volta');

    // ---- revisão de consulta com senha, troca de senha
    await p.evaluate(() => csAbrirConsulta('q1')); await p.waitForTimeout(600);
    await fala(/Consulta enviada/, () => p.click('#cc-ajuda'));
    ok(!/recado antigo/.test(guardadoNoServidor()) && (await mcp('ler_consulta', { consulta_id: 'q1' })).recado === 'recado antigo', 'com senha, a consulta para revisar também vai cifrada');
    await mcp('revisar_consulta', { consulta_id: 'q1', recado: 'recado revisto', pronta: true });
    ok(!/recado revisto/.test(guardadoNoServidor()), 'a revisão fica cifrada');
    await tela('claude-fichas');
    await fala(/Senha trocada/, () => criarSenha('outra senha boa'));
    ok(/Senha errada/.test((await mcp('destrancar', { senha: 'lua pedra e rio' })).erro), 'a senha antiga não abre mais');
    await mcp('destrancar', { senha: 'outra senha boa' });
    ok((await mcp('listar_fichas')).length === 2 && (await mcp('ler_ficha', { consulente_id: 'c1' })).anotacoes === 'segredo da ficha' && (await mcp('listar_consultas')).length === 3, 'com a nova, fichas e consultas continuam lá');
    await p.evaluate(() => csAbrirConsulta('q1')); await p.waitForTimeout(900);
    ok(await p.evaluate(() => consultas.find((x) => x.id === 'q1').recado === 'recado revisto'), 'a revisão pronta entra no app');

    // ---- mapa, sinastria e cálculos
    const noa = { nome: 'Noa Inventade', nascimento: '1992-11-03', lugar: 'Campinas SP' };
    ok(/nascimento de Noa/.test((await mcp('calcular', { calculo: 'mapa', pessoa: { consulente_id: 'c2', lugar: 'Olinda PE' } })).erro), 'ficha sem nascimento é avisada');
    ok(/mais de uma cidade/.test((await mcp('calcular', { calculo: 'mapa', pessoa: { ...noa, lugar: 'Palmas' } })).erro), 'cidade repetida não é adivinhada');
    const mapa = await mcp('calcular', { calculo: 'mapa', pessoa: { consulente_id: 'c1' } });
    ok(mapa.titulo === 'Mapa astral de Íris Inventada' && /Olinda, PE/.test(mapa.texto) && /Ascendente em/.test(mapa.texto), 'mapa com os dados da ficha');
    ok(/Caminho de vida/.test((await mcp('calcular', { calculo: 'numerologia', pessoa: noa }, 'b'.repeat(64))).texto), 'com dados escritos, calcula sem ficha e sem senha');
    const igual = await p.evaluate(() => { const v = { nome: 'Íris Inventada', data: '25/03/1990', hora: '14:30', semhora: false, lugar: 'c' + mptBuscarCidades('Olinda pe')[0][0], lat: '', lon: '', fusoauto: 'auto', fuso: '', casas: 'placidus' }, e = mptLer(v), r = mpCalcular({ ano: e.dt.y, mes: e.dt.m, dia: e.dt.d, hora: e.hora, min: e.min, fuso: e.fuso, lat: e.lat, lon: e.lon, casas: e.casas }); return mptFrases(r, e).join('\n') + '\n\nLeitura\n' + mptLeitura(r).join('\n'); });
    ok(igual === mapa.texto, 'o mapa do conector é igual ao do app, letra por letra');
    const sin = await mcp('calcular', { calculo: 'sinastria', pessoa: { consulente_id: 'c1' }, pessoa2: noa, salvar: true, pergunta: 'Combina?' });
    ok(sin.consulta_id && /Resumo da relação/.test(sin.resultados[0].texto), 'sinastria salva como consulta');
    ok(/não muda/.test((await mcp('revisar_consulta', { consulta_id: sin.consulta_id, itens: [{ id: sin.resultados[0].id, texto: 'x' }] })).erro), 'o texto do cálculo não é reescrito');
    await mcp('revisar_consulta', { consulta_id: sin.consulta_id, itens: [{ id: sin.resultados[0].id, recado: 'Leitura da sinastria.' }] });
    const mista = await mcp('criar_consulta', { consulente_id: 'c1', pergunta: 'E agora?', calculos: [{ calculo: 'mapa' }, { calculo: 'numerologia' }] });
    await tela('consulentes');
    await fala(/2 consultas novas/, () => p.click('#cs-claude-buscar'));
    await p.waitForTimeout(1500);
    const s1 = await p.evaluate(async ([a, b]) => { const q = consultas.find((x) => x.id === a), m = consultas.find((x) => x.id === b); return { o: q.oraculos.join(), t: q.itens[0].tipo, r: q.itens[0].recado, pg: q.itens[0].pergunta, i: (await csImgGet(q.itens[0].id)).length, mo: m.oraculos.join(), mi: (await csImgGet(m.itens[0].id)).length, n: historico.length }; }, [sin.consulta_id, mista.consulta_id]);
    ok(s1.o === 'sinastria' && s1.t === 'sinastria' && s1.r === 'Leitura da sinastria.' && s1.pg === 'Combina?' && s1.i === 2 && s1.mo === 'mapa,calculos' && s1.mi === 1 && s1.n === 4, 'entram na ficha com texto, leitura e as imagens da roda e da capa');

    // ---- padrão de jogo
    ok((await mcp('ler_padrao')).definido === false, 'sem padrão, o Claude sabe que não há');
    await tela('modelos-jogo'); await p.click('#md-lista button'); await p.waitForTimeout(400);
    await p.selectOption('#pj-baralho', 'lenormand'); await p.selectOption('#pj-tiragem', ''); await p.fill('#pj-qtd', '40');
    await fala(/vai de 1 a 36/, () => p.click('#pj-salvar'));
    await p.fill('#pj-qtd', '10'); await p.click('#pj-apoio');
    await p.selectOption('#pja-baralho', 'bmeu'); await p.selectOption('#pja-tiragem', 'cinco'); await p.fill('#pj-estilo', 'direta');
    await p.evaluate(() => cnTirarBaralho('bmeu'));
    await fala(/Pronto\. A consulta de sempre já vale/, async () => { await p.click('#pj-salvar'); await p.click('#dlg-sim'); });
    if (process.argv[3]) await p.screenshot({ path: process.argv[3], type: 'jpeg', quality: 70, fullPage: true });
    const pd = await mcp('ler_padrao');
    ok(pd.principal.baralho === 'lenormand' && pd.principal.quantidade === 10 && pd.apoio.nome_baralho === 'Baralho Inventado' && pd.apoio.tiragem === 'cinco' && pd.estilo === 'direta', 'o padrão salvo no app chega ao conector, com o baralho próprio');
    const pj = await mcp('criar_consulta', { consulente_id: 'c1', pergunta: 'Pelo padrão?' });
    ok(pj.resultados.length === 2 && pj.resultados[0].cartas.length === 10 && pj.resultados[1].cartas.length === 5 && /apoio/.test(pj.resultados[1].titulo), 'consulta sem tiragem joga o padrão');
    ok((await mcp('listar_consultas')).find((x) => x.consulta_id === pj.consulta_id).leitura === 'falta escrever', 'a lista mostra a leitura que falta');
    ok(/de 1 a 36/.test((await mcp('mudar_padrao', { principal: { quantidade: 50 } })).erro) && (await mcp('ler_padrao')).principal.quantidade === 10, 'padrão que não dá para jogar é recusado');
    const mp = await mcp('mudar_padrao', { principal: { quantidade: 7 }, sem_apoio: true });
    ok(mp.principal.baralho === 'lenormand' && mp.principal.quantidade === 7 && mp.apoio === 'sem apoio' && mp.estilo === 'direta', 'mudar pela conversa troca só o que foi dito');
    await tela('inicio'); await fala(/A consulta de sempre mudou na conversa/, () => tela('padrao-jogo'));
    ok(await p.evaluate(() => $('pj-qtd').value === '7' && !$('pj-apoio').checked && $('pj-apoio-caixa').hidden), 'a mudança volta para o app');

    // ---- escolhas
    await tela('claude-fichas');
    await p.click('#fc-notas'); await p.click('#fc-nasc');
    await fala(/fichas mandadas/, () => p.click('#fc-agora'));
    const f2 = await mcp('ler_ficha', { consulente_id: 'c1' });
    ok(!('anotacoes' in f2) && !('nascimento' in f2) && !/nota da consulta/.test(JSON.stringify(f2.consultas)) && f2.consultas.length === 4, 'sem anotações e sem nascimento, eles não vão');
    await p.evaluate(() => csAbrirConsulente('c2')); await p.waitForTimeout(300);
    await p.evaluate(() => { detalhesAbrir('cn-mais-det', true); });
    await fala(/saiu do servidor/, () => p.click('#cn-sem-claude'));
    ok(!caixa().m.has('k:c2') && !caixa().m.has('h:c2') && caixa().m.has('k:c1'), 'uma pessoa pode ficar de fora');
    const copia = await p.evaluate(() => ajustesParaCopia());
    ok(!copia.includes(chave) && !/anima\.conector/.test(copia) && /tarot\.conectorVindas/.test(copia), 'endereço e chave do cofre não entram na cópia');
    await tela('claude-fichas');
    await fala(/Desligado\. As fichas/, () => p.click('#fc-mandar'));
    ok(![...caixa().m.keys()].some((k) => /^[kh]:/.test(k)), 'desligar tira as fichas do servidor');
    await p.click('#fc-mandar'); await fala(/mandadas/, () => p.click('#dlg-sim'));

    // ---- 30 dias, zerar
    Date.now = () => relogio() + 31 * 86400000;
    await Object.values(caixas).find((x) => x.chave === chave).alarm();
    Date.now = relogio;
    ok(![...caixa().m.keys()].some((k) => /^([khncr]:|cofre|aberto)/.test(k)) && caixa().m.has('b:bmeu'), 'depois de 30 dias sem uso, some tudo menos os baralhos');
    await fala(/fichas mandadas/, () => p.click('#fc-agora'));
    ok(/Destrancado/.test(await mcp('destrancar', { senha: 'outra senha boa' })), 'mandar de novo repõe a mesma senha');
    await mcp('criar_mesa', { baralho: 'rws', cartas: [{ id: 'm00' }] });
    const conta = await mcp('zerar_tudo');
    ok(conta.seria_apagado.fichas === 2 && caixa().m.has('k:c1'), 'zerar sem confirmar só conta');
    ok(/Zerado/.test(await mcp('zerar_tudo', { confirmar: true })) && [...caixa().m.keys()].join() === 'zerado' && mesasApagadas.includes('/api/mesa/mesa1'), 'zerar pela conversa apaga tudo, com os links de mesa');
    await tela('claude-fichas'); await p.waitForTimeout(400);
    ok(await p.evaluate(() => !$('fc-mandar').checked && /Ainda não há senha/.test($('fc-estado').textContent) && consulentes.length === 3 && consultas.length === 4), 'o app percebe, desliga o envio e não perde nada');
    await fala(/Senha criada/, () => criarSenha('terceira senha'));
    await p.click('#fc-zerar'); await fala(/Zerado/, () => p.click('#dlg-sim'));
    ok([...caixa().m.keys()].join() === 'zerado' && await p.evaluate(() => !fcCofre() && consulentes.length === 3), 'o botão zerar apaga do servidor e não do aparelho');

    ok((await fetch(base + '/api/cofre')).status === 401 && (await fetch(base + '/api/novas')).status === 401, 'sem o endereço secreto, recusa');
    ok(!erros.length, 'nenhum erro de JavaScript: ' + erros.join('; '));
    console.log(feitos + ' conferências, todas passaram.');
  } finally { Date.now = relogio; await nav.close(); srvC.close(); srvW.close(); fs.rmSync(tmp, { recursive: true, force: true }); }
})().catch((e) => { console.error('FALHOU: ' + (e.stack || e)); process.exit(1); });
