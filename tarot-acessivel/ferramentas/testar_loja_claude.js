// Teste dos pedidos da loja no conector do Claude: node tarot-acessivel/ferramentas/testar_loja_claude.js [pasta para as fotos]
// O app no Chromium, com a loja e o conector rodando no Node, armazenamento de mentira. Só dados inventados.
// Não substitui o teste na Cloudflare, no claude.ai nem no aparelho.
const fs = require('fs'), os = require('os'), path = require('path'), http = require('http'), assert = require('assert');
const { execFileSync } = require('child_process');
const { chromium } = require('playwright');
const { montar, WEB } = require('./loja_de_teste.js');
const { servir, auditar } = require('../../_padroes/a11y/auditar.js');
const CON = path.join(__dirname, '..', 'conector');
let feitos = 0;
const ok = (c, nome, extra) => { assert(c, nome + (extra === undefined ? '' : ': ' + JSON.stringify(extra))); feitos++; console.log('ok: ' + nome); };

async function montarConector(Guarda) {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'conector-')), gerado = path.join(CON, 'dados-gerados.mjs'), havia = fs.existsSync(gerado);
  execFileSync('node', [path.join(CON, 'preparar.js')]);
  ['dados-gerados.mjs', 'gerir.mjs'].forEach((f) => fs.copyFileSync(path.join(CON, f), path.join(tmp, f)));
  if (!havia) fs.unlinkSync(gerado);
  fs.copyFileSync(path.join(CON, 'conector.js'), path.join(tmp, 'conector.mjs'));
  const { default: worker, Caixa } = await import(path.join(tmp, 'conector.mjs')), caixas = {}, env = {}, estado = { fora: false };
  env.CAIXA = { idFromName: (n) => n, get: (n) => (caixas[n] = caixas[n] || new Caixa({ storage: new Guarda() }, env)) };
  const srv = http.createServer(async (q, r) => {
    const partes = []; for await (const x of q) partes.push(x);
    if (estado.fora) { r.writeHead(503, { 'Access-Control-Allow-Origin': '*' }); return r.end(); }
    const res = await worker.fetch(new Request('http://x' + q.url, { method: q.method, headers: q.headers, body: ['GET', 'HEAD', 'OPTIONS'].includes(q.method) ? undefined : Buffer.concat(partes) }), env);
    r.writeHead(res.status, Object.fromEntries(res.headers)); r.end(Buffer.from(await res.arrayBuffer()));
  });
  await new Promise((f) => srv.listen(0, '127.0.0.1', f));
  return { base: 'http://127.0.0.1:' + srv.address().port, caixas, estado, fechar: () => { srv.close(); srv.closeAllConnections(); fs.rmSync(tmp, { recursive: true, force: true }); } };
}

(async () => {
  const t = await montar(), { selo, chamar } = t, con = await montarConector(t.guarda.constructor), srv = await servir(WEB), nav = await chromium.launch();
  try {
    const p = await nav.newPage({ viewport: { width: 400, height: 900 }, locale: 'pt-BR' }), erros = [];
    p.on('pageerror', (e) => erros.push(String(e)));
    await p.addInitScript(([l, c]) => {
      window.__servidorLoja = l; window.__servidorConector = c; if (localStorage.getItem('teste.semeado')) return; localStorage.setItem('teste.semeado', '1');
      localStorage.setItem('tarot.cfg', JSON.stringify({ pixChave: 'teste@exemplo.com', pixTipo: 'email', pixNome: 'Pessoa Teste', pixCidade: 'Olinda' }));
      localStorage.setItem('tarot.consulentes', JSON.stringify([{ id: 'c9', nome: 'Rui Reservado', semClaude: true, nasc: '', hora: '', lugar: '', notas: '', criado: 1 }]));
    }, [t.base, con.base]);
    const abrir = async () => { await p.goto('http://127.0.0.1:' + srv.address().port + '/index.html'); await p.waitForTimeout(1200); await p.evaluate(() => { window.__falas = []; const f = falar; falar = (x, u) => { window.__falas.push(x); f(x, u); }; }); };
    await abrir();
    const fala = async (re, fazer) => { await p.evaluate(() => { window.__falas = []; }); await fazer(); await p.waitForFunction((s) => window.__falas.some((x) => new RegExp(s).test(x)), re.source, { timeout: 15000 }).catch(async () => { throw new Error('não falou ' + re + '; falou: ' + JSON.stringify(await p.evaluate(() => window.__falas))); }); };
    const tela = async (id) => { await p.evaluate((x) => { pilha.length = 0; pilha.push('inicio'); ir(x, true); }, id); await p.waitForTimeout(400); };
    const b = (nome) => p.locator('section.tela:not([hidden])').getByRole('button', { name: nome, exact: typeof nome === 'string' }).first();
    const sim = async (v) => { await p.waitForSelector('#dialogo[open]'); if (v !== undefined) await p.fill('#dlg-campo', v); await p.click('#dlg-sim'); };
    const a11y = async (n) => { const x = await p.evaluate('(() => {' + auditar.toString() + ';return auditar("tela-" + telaAtual); })()'); ok(!x.falhas.length, 'acessível: ' + n, x.falhas); };
    const foto = async (n) => { if (process.argv[2]) await p.screenshot({ path: path.join(process.argv[2], n + '.jpg'), type: 'jpeg', quality: 70, fullPage: true }); };
    const corpo = () => p.innerText('section.tela:not([hidden])'), em = (f, a) => p.evaluate(f, a);
    const chave = await em(() => cnChave());
    const mcp = async (name, args) => { const r = (await (await fetch(con.base + '/mcp/' + chave, { method: 'POST', body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name, arguments: args || {} } }) })).json()).result, x = r.content[0].text; if (r.isError) return { erro: x }; try { return JSON.parse(x); } catch (e) { return x; } };
    const st = () => { const c = Object.values(con.caixas).find((x) => x.chave === chave); return c ? c.st : { m: new Map() }; }, temLoja = () => st().m.has('j:loja'), tudo = () => JSON.stringify([...st().m]);
    const buscar = () => em(() => lcSincronizar());
    const atualizar = async () => { await tela('loja'); await em(() => ljAtualizar()); await buscar(); };

    // ---- a loja ligada, com clientes
    await tela('loja'); await p.fill('#lj-token', t.TOKEN); await fala(/Loja ligada/, async () => { await p.click('#lj-ligar'); await sim(); });
    const dono = (await chamar('GET', '/api/loja')).dono || await em(() => lj.dados.pub);
    const cliente = async (nome, ip) => { const c = await selo.seloCliente(nome, 'contato-secreto', dono), r = await chamar('POST', '/api/cadastro', Object.assign({ aceite: 2 }, c.corpo), null, { 'cf-connecting-ip': ip }), l = await selo.seloLink(c.segredo); assert(r.status === 200, JSON.stringify(r)); const id = [...t.guarda.m].find(([k, v]) => k.startsWith('c:') && v.nome === nome)[1].id; await em((x) => ljAgir({ acao: 'ajuste', cliente: x, creditos: 500, motivo: 'teste', ref: 'ref-' + x }), id); return { id, auth: l.auth, pub: c.corpo.pub }; };
    const pede = async (c, o, mais) => { const id = selo.seloSorte(6), r = await chamar('PUT', '/api/pedido/' + id, Object.assign({ dono, cif: await selo.seloFechar(dono, o), copia: await selo.seloFechar(c.pub, o) }, mais), c.auth); assert(r.status === 200, JSON.stringify(r)); return id; };
    const eu = (c) => chamar('GET', '/api/eu', null, c.auth);
    const iris = await cliente('Íris Inventada', '10.0.0.1'), noa = await cliente('Noa Inventade', '10.0.0.2'), rui = await cliente('Rui Reservado', '10.0.0.3');
    const p1 = await pede(iris, { pergunta: 'Mudo de casa este ano?', detalhes: 'contexto-secreto', nascimento: { nome: 'Íris', data: '1990-03-25', lugar: 'nascimento-secreto' } }, { servico: 'mapa', preco: 80 });
    const p2 = await pede(noa, { pergunta: 'Pergunta de quem não aceitou' }, { servico: 'pergunta', preco: 20 }), p3 = await pede(rui, { pergunta: 'Pergunta reservada' }, { servico: 'pergunta', preco: 20 });
    const velho = t.guarda.m.get('c:' + noa.id); velho.aceite.versao = 1; t.guarda.m.set('c:' + noa.id, velho); // aceitou o texto que não falava do Claude
    const curto = (id) => id.slice(0, 6);

    // ---- desligada de fábrica
    await atualizar(); ok(!(await em(() => fnLigada('loja'))) && !temLoja() && !tudo().includes('casa'), 'desligada de fábrica: nada vai para o conector');
    await tela('aj-conector'); ok(!(await p.isChecked('#fn-loja')) && /a pergunta do cliente passa a ficar no conector.*lida pelo Claude/.test(await p.innerText('#fn-loja-d')) && await p.getAttribute('#fn-loja', 'aria-describedby') === 'fn-loja-d', 'a ajuda diz o que muda, ligada à caixa');
    await a11y('funções do conector');
    await fala(/Crie a senha primeiro/, () => p.click('#fn-loja')); ok(!(await p.isChecked('#fn-loja')), 'sem senha do cofre, não liga');
    const senha = 'lua pedra e rio'; await tela('claude-fichas'); await fala(/Senha criada/, async () => { await p.click('#fc-senha'); await sim(senha); }); await mcp('destrancar', { senha });
    ok(/só se liga no Ânima/i.test((await mcp('pedidos_loja', { acao: 'listar' })).erro) && /só se liga no Ânima/.test((await mcp('mudar_funcoes', { ligar: ['loja'], senha })).erro), 'desligada: o conector recusa, e a conversa não liga');
    await tela('aj-conector'); await fala(/menos Pedidos da loja/, () => p.click('#fn-ligar')); ok(!(await em(() => fnLigada('loja'))), 'Ligar todas não liga os pedidos');
    await p.click('#fn-loja'); await p.waitForSelector('#dialogo[open]'); ok(/pergunta do cliente passa a ficar no conector.*Claude a lê/.test(await p.innerText('#dlg-texto')), 'pergunta antes, dizendo o que vai'); await p.keyboard.press('Escape'); await p.waitForTimeout(200);
    ok(!(await p.isChecked('#fn-loja')) && await em(() => document.activeElement.id) === 'fn-loja' && !temLoja(), 'sem o sim, continua desligada, com o foco na caixa');
    await fala(/ligada\. Os pedidos sem resposta já estão no conector\. 2 ficaram de fora/, async () => { await p.click('#fn-loja'); await sim(); }); ok(temLoja(), 'ligada, a lista vai na hora');

    // ---- o que foi e o que não foi
    const cru = tudo(); ok(!/Mudo de casa|Íris|Uma pergunta/.test(JSON.stringify(st().m.get('j:loja'))), 'no servidor, a lista está cifrada');
    const l = await em(() => lcMontar()), dito = JSON.stringify(l), um = l.pedidos[0];
    ok(l.pedidos.length === 1 && um.id === curto(p1) && um.nome === 'Íris Inventada' && um.pergunta === 'Mudo de casa este ano?' && /^\d{4}-\d\d-\d\d \d\d:\d\d$/.test(um.prazo) && l.fora_daqui === 2, 'vai só o pedido permitido, com nome, serviço, pergunta e prazo', l);
    ok(!/secreto|1990|contato|pub|priv|preco|credito|exemplo\.com/i.test(dito) && !dito.includes(p1) && !/não aceitou|reservad/i.test(dito) && um.so_no_app.length === 2, 'sem contexto, nascimento, contato, pagamento nem chaves; e diz o que só está no app');
    await mcp('trancar'); ok(/trancado/.test((await mcp('pedidos_loja', { acao: 'listar' })).erro), 'trancado, não lista'); await mcp('destrancar', { senha });
    let r = await mcp('pedidos_loja', { acao: 'listar' }); ok(r.pedidos.length === 1 && r.pedidos[0].com_pergunta && !r.pedidos[0].pergunta && /^2 /.test(r.fora_daqui), 'listar', r);
    r = await mcp('pedidos_loja', { acao: 'ler', id: curto(p1) }); ok(r.pergunta === 'Mudo de casa este ano?' && /Mapa/.test(r.servico), 'ler'); ok((await mcp('pedidos_loja', { acao: 'ler', id: curto(p2) })).erro && (await mcp('rascunho_loja', { id: curto(p2), texto: 'x' })).erro, 'pedido que não veio não se lê nem recebe rascunho');
    await tela('loja'); await b(/^Noa Inventade: Uma/).click(); await p.waitForTimeout(400); ok(/não vai para o Claude: a pessoa ainda não aceitou/.test(await corpo()), 'o pedido diz por que ficou de fora');
    await tela('loja'); await b(/^Rui Reservado: Uma/).click(); await p.waitForTimeout(400); ok(/Nunca mandar esta ficha/.test(await corpo()), 'quem está em Nunca mandar esta ficha não vai');
    ok((await chamar('PUT', '/api/compra/' + selo.seloSorte(6), { pacote: 'p20', valor: 2000, creditos: 20 }, noa.auth)).status === 403, 'com o texto novo, a página pede o aceite de novo');
    const livro = () => [...t.guarda.m.keys()].filter((k) => k.startsWith('l:' + noa.id)).length, antes = livro(); await em(() => ljPedir('PUT', '/config', { boasVindas: { tipo: 'credito', valor: 10 } })); await chamar('POST', '/api/aceite', { versao: 2 }, noa.auth);
    ok(livro() === antes, 'aceitar o texto novo não dá boas-vindas de novo'); await atualizar(); ok((await mcp('pedidos_loja', { acao: 'listar' })).pedidos.length === 2, 'depois do aceite, o pedido vai');

    // ---- o rascunho volta e nunca se publica sozinho
    const resp = 'Rascunho inventado, com calma.', rasc = { id: curto(p1), texto: resp }; r = await mcp('rascunho_loja', rasc);
    ok(r.nada_mudou_ainda && r.codigo && !cru.includes('p:') && ![...st().m.keys()].some((k) => k.startsWith('p:')), 'a primeira chamada só mostra');
    r = await mcp('rascunho_loja', Object.assign({ confirmar: r.codigo }, rasc)); ok(/Nada foi publicado/.test(r.no_app) && (await mcp('pedidos_loja', { acao: 'ler', id: curto(p1) })).rascunho_a_buscar_no_app === resp && !tudo().includes(resp), 'o rascunho espera, cifrado');
    const outro = { id: curto(p1), texto: resp + ' Segunda versão.' }; r = await mcp('rascunho_loja', outro); await mcp('rascunho_loja', Object.assign({ confirmar: r.codigo }, outro)); ok([...st().m.keys()].filter((k) => k.startsWith('p:')).length === 1, 'rascunho novo troca o que ainda não foi buscado');
    await tela('loja'); await b(/^Íris Inventada: Mapa/).click(); await p.waitForTimeout(400); await fala(/1 mudança feita/, () => b('Buscar rascunho do Claude').click()); await p.waitForTimeout(500);
    ok(/Segunda versão/.test(await corpo()) && await p.inputValue('#lq-texto') === '', 'o rascunho aparece no pedido, só no app'); await a11y('pedido com rascunho'); await foto('pedido-com-rascunho');
    const item = () => t.guarda.m.get('p:' + iris.id + ':' + p1).itens.length; ok(!item() && !(await eu(iris)).pedidos[0].itens.length && (await eu(iris)).pedidos[0].estado === 'novo', 'nada foi para a loja nem para o cliente');
    ok(!/anima\.loja/.test(await em(() => ajustesParaCopia())), 'o rascunho fica fora da cópia');
    await abrir(); await tela('loja'); await b(/com rascunho do Claude$/).click(); await p.waitForTimeout(400); await fala(/está no campo de resposta/, () => b('Revisar o rascunho do Claude').click());
    ok(/Segunda versão/.test(await p.inputValue('#lq-texto')) && await em(() => document.activeElement.id) === 'lq-texto' && !item(), 'revisar leva o texto e o foco para o campo, sem mandar nada');
    await tela('loja'); await b(/^Noa Inventade: Uma/).click(); await p.waitForTimeout(400); ok(await p.inputValue('#lq-texto') === '', 'o texto de uma pessoa não aparece no pedido de outra');
    await tela('loja'); await b(/^Íris Inventada: Mapa/).click(); await p.waitForTimeout(400); ok(/Segunda versão/.test(await p.inputValue('#lq-texto')), 'e volta no pedido certo');
    await p.fill('#lq-texto', 'Texto revisado por quem atende.'); await fala(/Publicado/, async () => { await p.click('#lq-publicar'); await sim(); }); await buscar();
    ok((await eu(iris)).pedidos[0].itens.length === 1 && !(await em(() => localStorage.getItem('anima.lojaClaudeRascunhos') || '')).includes('Segunda'), 'publicado pela pessoa, e o rascunho some');
    ok((await mcp('pedidos_loja', { acao: 'listar' })).pedidos.every((x) => x.id !== curto(p1)), 'pedido respondido sai do conector');

    // ---- áudio, recusa e desistência
    const p4 = await pede(iris, {}, { servico: 'mapa', preco: 80 }), g = t.guarda.m.get('p:' + iris.id + ':' + p4); g.voz = { dur: 30 }; t.guarda.m.set('p:' + iris.id + ':' + p4, g); await atualizar();
    r = await mcp('pedidos_loja', { acao: 'ler', id: curto(p4) }); ok(r.veio_por_audio && !r.pergunta && /áudio sem anotação/.test(r.so_no_app[0]), 'áudio sem anotação: só avisa', r);
    await em((id) => ljAgir({ acao: 'anotar', id, texto: 'Pergunta anotada' }), p4); await atualizar(); ok((await mcp('pedidos_loja', { acao: 'ler', id: curto(p4) })).pergunta === 'Pergunta anotada', 'com anotação, vai a anotação');
    const rr = { id: curto(p4), texto: 'tarde demais' }; r = await mcp('rascunho_loja', rr); await mcp('rascunho_loja', Object.assign({ confirmar: r.codigo }, rr));
    await em((id) => ljAgir({ acao: 'recusar', id, motivo: '' }), p4); await chamar('POST', '/api/pedido/' + p2 + '/cancelar', {}, noa.auth); await atualizar(); const depois = await mcp('pedidos_loja', { acao: 'listar' });
    ok(typeof depois.pedidos === 'string', 'recusado e cancelado saem do conector', depois);
    await fala(/Não fiz.*já está recusado/, () => em(() => fcBuscar())); ok(![...st().m.keys()].some((k) => k.startsWith('p:')), 'rascunho de pedido fechado não entra');

    // ---- desligar, sem internet, trocar a senha e zerar
    const p5 = await pede(iris, { pergunta: 'Mais uma?' }, { servico: 'mapa', preco: 80 }); await atualizar(); ok((await mcp('pedidos_loja', { acao: 'ler', id: curto(p5) })).pergunta === 'Mais uma?', 'pedido novo vai sozinho');
    await tela('claude-fichas'); await fala(/Senha trocada/, async () => { await p.click('#fc-senha'); await sim('outra pedra e mar'); }); await mcp('destrancar', { senha: 'outra pedra e mar' }); ok((await mcp('pedidos_loja', { acao: 'ler', id: curto(p5) })).pergunta === 'Mais uma?', 'trocar a senha mantém a lista');
    await tela('aj-conector'); con.estado.fora = true; await fala(/não consegui tirar do conector agora/, () => p.click('#fn-loja')); con.estado.fora = false; ok(temLoja(), 'sem internet, avisa que não tirou');
    await tela('inicio'); await p.waitForTimeout(600); ok(!temLoja(), 'e tira quando a tela inicial abre');
    const liga = async () => { await tela('aj-conector'); await fala(/já estão no conector/, async () => { await p.click('#fn-loja'); await sim(); }); assert(temLoja()); };
    await liga(); await mcp('mudar_funcoes', { desligar: ['loja'], senha: 'outra pedra e mar' }); ok(!temLoja(), 'desligar pela conversa apaga na hora'); await buscar(); ok(!temLoja() && !(await em(() => fnLigada('loja'))), 'e o app não manda de novo');
    await liga(); const c = Object.values(con.caixas).find((x) => x.chave === chave), v = st().m.get('j:loja'); v.quando = Date.now() - 31 * 864e5; st().m.set('j:loja', v); await c.alarm(); ok(!temLoja() && st().m.has('cofre'), 'lista parada há 30 dias sai sozinha');
    await em(() => { const x = guardado(LC_FOI, null); x.quando = 1; guardar(LC_FOI, x); }); await buscar(); ok(temLoja(), 'com o app em uso, a lista é renovada');
    await tela('claude-fichas'); await fala(/Zerado/, async () => { await p.click('#fc-zerar'); await sim(); }); ok(!temLoja() && !(await em(() => fnLigada('loja'))), 'zerar tira a lista e desliga o envio');
    await fala(/Senha criada/, async () => { await p.click('#fc-senha'); await sim(senha); }); await atualizar(); ok(!temLoja(), 'senha nova não religa sozinha');
    await liga(); await tela('loja-ajustes'); await fala(/Tirei deste aparelho/, async () => { await p.click('#la-esquecer'); await sim(); }); await p.waitForTimeout(500); ok(!temLoja() && !(await em(() => fnLigada('loja'))), 'tirar a loja do aparelho tira a lista do conector');
    // ---- o texto que o cliente aceita
    await p.goto(t.base + '/'); await p.waitForTimeout(500); ok(/Claude, uma inteligência artificial/.test(await p.innerText('#privacidade')), 'a página da loja diz que o Claude pode ler a pergunta');
    ok(!erros.length && !t.falhas.length, 'nenhum erro', [erros, t.falhas]);
    assert(p3); console.log('\n' + feitos + ' conferências, todas certas.');
  } finally { await nav.close(); srv.close(); srv.closeAllConnections(); con.fechar(); t.fechar(); }
})().catch((e) => { console.log('FALHOU: ' + (e.stack || e)); process.exit(1); });
