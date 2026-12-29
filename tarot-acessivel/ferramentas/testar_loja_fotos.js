// Teste das fotos das cartas na resposta da loja e da permissão de o Claude publicar: node tarot-acessivel/ferramentas/testar_loja_fotos.js [pasta para as fotos e o PDF]
// O app e a página no Chromium, com a loja e o conector no Node, armazenamento de mentira. Só dados inventados. Precisa do pacote pdfjs-dist.
// Não substitui o teste na Cloudflare, no claude.ai nem no aparelho.
const fs = require('fs'), path = require('path'), assert = require('assert');
const { pathToFileURL } = require('url');
const { chromium } = require('playwright');
const { montar, montarConector, WEB } = require('./loja_de_teste.js');
const { servir, auditar } = require('../../_padroes/a11y/auditar.js');
let feitos = 0;
const ok = (c, nome, extra) => { assert(c, nome + (extra === undefined ? '' : ': ' + JSON.stringify(extra))); feitos++; console.log('ok: ' + nome); };
async function lerPdf(bytes) {
  const pdfjs = await import(pathToFileURL(require.resolve('pdfjs-dist/legacy/build/pdf.mjs', { paths: [__dirname, '/opt/node-tools', ...(process.env.NODE_PATH || '').split(':')] })).href), d = await pdfjs.getDocument({ data: new Uint8Array(bytes), verbosity: 0 }).promise, r = { texto: '', marcas: [], alts: [], imagens: 0 };
  for (let n = 1; n <= d.numPages; n++) {
    const p = await d.getPage(n), ops = await p.getOperatorList(); r.imagens += ops.fnArray.filter((f) => f === pdfjs.OPS.paintImageXObject).length;
    r.texto += (await p.getTextContent()).items.map((i) => i.str).join('').replace(/ +/g, ' ') + '\n';
    const anda = (x) => { if (!x) return; r.marcas.push(x.role); if (x.alt) r.alts.push(x.alt); (x.children || []).forEach(anda); }; anda(await p.getStructTree());
  }
  return r;
}

(async () => {
  const t = await montar(), { selo, chamar } = t, con = await montarConector(t.guarda.constructor, t.atender), srv = await servir(WEB), nav = await chromium.launch(), SAIDA = process.argv[2];
  try {
    const p = await nav.newPage({ viewport: { width: 400, height: 900 }, locale: 'pt-BR' }), erros = [];
    p.on('pageerror', (e) => erros.push(String(e)));
    await p.addInitScript(([l, c]) => { window.__servidorLoja = l; window.__servidorConector = c; if (!localStorage.getItem('tarot.cfg')) localStorage.setItem('tarot.cfg', JSON.stringify({ nomes: false, numeros: false, pixChave: 'teste@exemplo.com', pixTipo: 'email', pixNome: 'Pessoa Teste', pixCidade: 'Olinda' })); }, [t.base, con.base]);
    await p.goto('http://127.0.0.1:' + srv.address().port + '/index.html'); await p.waitForTimeout(1200); await p.evaluate(() => { window.__falas = []; const f = falar; falar = (x, u) => { window.__falas.push(x); f(x, u); }; });
    const fala = async (re, fazer) => { await p.evaluate(() => { window.__falas = []; }); await fazer(); await p.waitForFunction((s) => window.__falas.some((x) => new RegExp(s).test(x)), re.source, { timeout: 20000 }).catch(async () => { throw new Error('não falou ' + re + '; falou: ' + JSON.stringify(await p.evaluate(() => window.__falas))); }); };
    const tela = async (id) => { await p.evaluate((x) => { pilha.length = 0; pilha.push('inicio'); ir(x, true); }, id); await p.waitForTimeout(400); };
    const b = (nome) => p.locator('section.tela:not([hidden])').getByRole('button', { name: nome, exact: typeof nome === 'string' }).first();
    const sim = async (v) => { await p.waitForSelector('#dialogo[open]'); if (v !== undefined) await p.fill('#dlg-campo', v); await p.click('#dlg-sim'); };
    const a11y = async (n) => { const x = await p.evaluate('(() => {' + auditar.toString() + ';return auditar("tela-" + telaAtual); })()'); ok(!x.falhas.length, 'acessível: ' + n, x.falhas); };
    const em = (f, a) => p.evaluate(f, a), corpo = () => p.innerText('section.tela:not([hidden])');
    const chave = await em(() => cnChave()), senha = 'lua pedra e rio';
    const mcp = async (name, args) => { const r = (await (await fetch(con.base + '/mcp/' + chave, { method: 'POST', body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name, arguments: args || {} } }) })).json()).result, x = r.content[0].text; if (r.isError) return { erro: x }; try { return JSON.parse(x); } catch (e) { return x; } };
    const st = () => Object.values(con.caixas).find((x) => x.chave === chave).st, dono = async (m, c, x) => chamar(m, '/api/dono' + c, x, await em(() => ljEu().chave)), agir = (o) => dono('POST', '/acao', o);

    await tela('loja'); await p.fill('#lj-token', t.TOKEN); await fala(/Loja ligada/, async () => { await p.click('#lj-ligar'); await sim(); });
    const pub = await em(() => lj.dados.pub), c = await selo.seloCliente('Íris Inventada', 'contato-secreto', pub); await chamar('POST', '/api/cadastro', Object.assign({ aceite: 5 }, c.corpo)); const auth = c.corpo.auth;
    const cid = (await dono('GET', '')).clientes[0].id; await agir({ acao: 'ajuste', cliente: cid, creditos: 900, motivo: 'teste', ref: 'ref-um-1' });
    const pede = async (pergunta, mais) => { const id = selo.seloSorte(6), o = { pergunta }, r = await chamar('PUT', '/api/pedido/' + id, Object.assign({ servico: 'pergunta', preco: 20, dono: pub, cif: await selo.seloFechar(pub, o), copia: await selo.seloFechar(c.corpo.pub, o) }, mais), auth); assert(r.status === 200, JSON.stringify(r)); return id; };
    const eu = () => chamar('GET', '/api/eu', null, auth), dela = async (id) => (await eu()).pedidos.find((x) => x.id === id), priv = await selo.cofreDecifrar((await selo.seloLink(c.segredo)).k, c.corpo.priv), abrir = (s) => selo.seloAbrir(priv, s);
    const foto = async (pid, i) => Buffer.from(await selo.seloAbrirBytes(priv, new Uint8Array(await (await fetch(t.base + '/api/arquivo/' + pid + '/' + i.id, { headers: { Authorization: 'Bearer ' + auth } })).arrayBuffer())));
    const jpeg = (x) => x[0] === 0xff && x[1] === 0xd8, atualizar = async () => { await tela('loja'); await em(() => ljAtualizar()); await em(() => lcSincronizar()); await p.waitForTimeout(200); };
    const abrirPedido = async (id) => { await em((x) => { lj.pedido = x; }, id); await tela('loja-pedido'); await p.waitForTimeout(300); };

    // ---- pelo app: pedido ligado a uma consulta
    const p1 = await pede('Mudo de casa?'); await atualizar();
    await em((id) => {
      const ficha = { id: 'c1', nome: 'Nome-da-Ficha', nasc: '', hora: '', lugar: '', notas: 'nota-da-ficha', criado: 1 }; consulentes.push(ficha);
      const q = { id: 'q1', consulenteId: 'c1', data: Date.now(), pergunta: 'x', oraculos: [], itens: [], nota: 'anotacao-secreta', recado: 'recado-da-consulta', proxima: '', v2: 1, loja: id, lojaPedidos: [id] }; consultas.unshift(q);
      const n = (l) => l.map(([i, nome, invertida, papel]) => ({ id: i, nome, invertida, papel }));
      historico.unshift(fcTiragem({ id: 't1', baralho: 'rws', nome_baralho: 'Rider', titulo: 'Três cartas', tiragem: 'tres', cartas: n([['m00', 'O Louco', true, 'Passado'], ['m01', 'O Mago', false, 'Presente'], ['m02', 'A Sacerdotisa', false, 'Futuro']]), pergunta: 'x', recado: 'O Louco pede calma.', nota: 'nota-secreta' }, q, ficha));
      historico.unshift(fcTiragem({ id: 't2', baralho: 'sumiu', nome_baralho: 'Baralho Que Sumiu', titulo: 'Apoio', tiragem: '', cartas: n([['z1', 'Carta Solta', false, '']]), pergunta: 'x', recado: '', nota: 'nota-secreta' }, q, ficha));
    }, p1);
    await abrirPedido(p1); ok(await p.isVisible('#lq-tiragens') && /2 tiragens vão junto/.test(await corpo()) && /não está neste aparelho.*Apoio/.test(await p.innerText('#lq-tiragens-d')) && await p.isChecked('#lq-fotos'), 'o pedido mostra as tiragens que vão, e avisa o baralho que falta');
    ok(await p.locator('#lq-leituras textarea').count() === 2 && (await p.locator('#lq-leituras textarea').evaluateAll((l) => l.map((x) => x.value))).includes('O Louco pede calma.') && await p.innerText('#lq-publicar') === 'Conferir e publicar', 'cada tiragem com a leitura dela, para mudar'); await a11y('pedido com tiragens');
    if (SAIDA) await p.locator('#lq-responder').screenshot({ path: path.join(SAIDA, 'app-pedido.jpg'), type: 'jpeg', quality: 70 });
    const lida = p.getByLabel(/^Leitura de Três cartas/); await lida.fill('O Louco pede calma, revisto.'); await p.fill('#lq-texto', 'Tudo junto: vá com calma.'); await em(() => ljAtualizar()); await p.waitForTimeout(300); ok(await lida.inputValue() === 'O Louco pede calma, revisto.', 'atualizar a tela não perde o que se escreveu');
    await fala(/Publicado/, async () => { await p.click('#lq-publicar'); await sim(); }); let v = await dela(p1), f = v.itens.filter((i) => i.foto); ok(f.length === 2 && v.itens.length === 4 && f.every((i) => !i.vence && i.tam < 300 * 1024 + 100), 'publicar manda foto, leitura e texto; a foto não vence e é pequena', v.itens.map((i) => i.tam));
    const s1 = (await Promise.all(f.map((i) => abrir(i.selo)))), tres = s1.findIndex((x) => /^Três cartas/.test(x.nome)); ok(tres === 0 && s1[tres].cartas.join('|').includes('Passado: O Louco, invertida') && jpeg(await foto(p1, f[tres])) && jpeg(await foto(p1, f[1 - tres])), 'a principal antes da de apoio, nomes com posição, e foto em JPEG mesmo sem o baralho', s1);
    if (SAIDA) fs.writeFileSync(path.join(SAIDA, 'foto-do-app.jpg'), await foto(p1, f[tres]));
    const tudo = JSON.stringify([s1, await Promise.all(v.itens.filter((i) => i.tipo === 'texto').map((i) => abrir(i.selo)))]); ok(!/secreta|Nome-da-Ficha|nota-da-ficha|recado-da-consulta/.test(tudo) && /revisto/.test(tudo) && !/Louco|Mago/.test(JSON.stringify([...t.guarda.m].filter(([k]) => k.startsWith('p:')))), 'sem anotações nem ficha, e tudo cifrado no servidor');
    ok(v.itens.filter((i) => i.de).length === 1 && v.itens.find((i) => i.de).de === f[tres].id && v.itens[v.itens.length - 1].tipo === 'texto' && !v.itens[v.itens.length - 1].de, 'a leitura anda com a foto, e o texto corrido fecha');
    await abrirPedido(p1); ok(await p.isHidden('#lq-tiragens') && /Tiragem com foto das cartas: Três cartas/.test(await corpo()), 'o que já foi não vai de novo');
    // sem as fotos, e tirando uma
    const p2 = await pede('Outra?'); await atualizar(); await em((id) => { consultas[0].lojaPedidos = [id]; consultas[0].loja = id; }, p2); await abrirPedido(p2); await b(/^Não mandar Apoio/).click(); ok(/1 tiragem vai junto/.test(await corpo()), 'dá para tirar uma tiragem');
    await fala(/imagens não vão/, () => p.click('#lq-fotos')); await fala(/Publicado/, async () => { await p.click('#lq-publicar'); await sim(); }); v = await dela(p2); ok(v.itens.length === 1 && !v.itens[0].foto && /^Três cartas.*\nO Louco pede calma/.test((await abrir(v.itens[0].selo)).texto), 'sem as fotos, vai a leitura em texto, mesmo sem texto do final'); await abrirPedido(p1); await em(() => { CFG.lojaSemFotos = false; salvarCfg(); });
    // Pela tela da consulta
    const p2b = await pede('Pela consulta?'); await atualizar(); await em((id) => { consultas[0].lojaPedidos = [id]; consultas[0].loja = id; csVendoQ = 'q1'; }, p2b); await tela('consulta'); await p.click('#cc-loja-texto'); await p.waitForSelector('#dialogo[open]'); ok(/2 tiragens vão antes, com a foto das cartas/.test(await p.innerText('#dlg-texto')), 'publicar pela consulta avisa o que vai junto');
    await p.click('#dlg-nao'); await p.waitForTimeout(300); ok(!(await dela(p2b)).itens.length, 'desistir não manda nada'); await fala(/Publicado/, async () => { await p.click('#cc-loja-pdf'); await sim(); }); v = await dela(p2b); ok(v.itens.filter((i) => i.foto).length === 2 && v.itens.some((i) => i.tipo === 'arquivo' && !i.foto && i.vence), 'publicar o PDF da consulta manda também as fotos');
    // o servidor confere
    const px = await pede('Limite?'), sf = encodeURIComponent(await selo.seloFechar(c.corpo.pub, { nome: 'x', cartas: [] })); ok((await dono('PUT', '/arquivo/' + px + '/' + selo.seloSorte(6) + '?foto=1&selo=' + sf, new Uint8Array(300 * 1024 + 2000))).status === 413, 'foto acima do limite é recusada');

    // ---- rascunho do Claude com as cartas
    await tela('claude-fichas'); await fala(/Senha criada/, async () => { await p.click('#fc-senha'); await sim(senha); }); await mcp('destrancar', { senha });
    await tela('aj-conector'); ok(await em(() => !fnLigada('loja_publicar')) && /créditos do pedido são gastos/.test(await p.innerText('#fn-loja_publicar-d')), 'publicar nasce desligado, com a explicação'); await fala(/Ligue antes Pedidos da loja/, () => p.click('#fn-loja_publicar'));
    await fala(/já estão no conector/, async () => { await p.click('#fn-loja'); await sim(); });
    await atualizar();
    const tir = [{ baralho: 'rws', cartas: [{ id: 'm00', invertida: true }, { id: 'm19' }], titulo: 'Duas cartas', papeis: ['Agora', 'Depois'], leitura: 'O Louco invertido freia. O Sol abre.' }, { baralho: 'lenormand', cartas: [{ id: (await em(() => acharBaralho('lenormand').cartas[0].id)) }], titulo: 'Conselho', apoio: true, leitura: 'O Cavaleiro traz notícia.' }];
    const curto = (x) => x.slice(0, 6), dizer = async (nome, o) => { const r = await mcp(nome, o); assert(r.codigo, JSON.stringify(r)); return [r, await mcp(nome, Object.assign({ confirmar: r.codigo }, o))]; };
    ok(/Carta desconhecida/.test((await mcp('rascunho_loja', { id: curto(px), texto: 'x', tiragens: [{ baralho: 'rws', cartas: [{ id: 'zz99' }] }] })).erro) && /papeis precisa/.test((await mcp('rascunho_loja', { id: curto(px), texto: 'x', tiragens: [{ baralho: 'rws', cartas: [{ id: 'm00' }], papeis: ['a', 'b'] }] })).erro), 'carta que não existe é recusada');
    ok(/não vê foto/.test(JSON.stringify(await mcp('rascunho_loja', { id: curto(px), texto: 'x' }))), 'sem as cartas, o conector avisa que não haverá foto');
    let r = await dizer('rascunho_loja', { id: curto(px), texto: 'Fecho do Claude.', tiragens: tir }); ok(/com as fotos de Duas cartas.*Conselho, apoio/.test(JSON.stringify(r[0])) && /Nada foi publicado/.test(r[1].no_app), 'o rascunho leva as cartas', r[0]);
    ok((await mcp('pedidos_loja', { acao: 'ler', id: curto(px) })).tiragens_do_rascunho.length === 2, 'ler mostra as tiragens do rascunho'); ok(/desligada/.test((await mcp('publicar_resposta_loja', { id: curto(px), texto: 'x' })).erro), 'desligado, o conector não publica');
    await abrirPedido(px); await fala(/1 mudança feita/, () => b('Buscar do Claude').click()); await p.waitForTimeout(400); ok(/2 tiragens vão junto/.test(await corpo()) && /Duas cartas/.test(await p.innerText('#lq-leituras')), 'o rascunho mostra as tiragens', await corpo()); await p.fill('#lq-texto', 'outra coisa'); await em(() => LJ_TELAS['loja-pedido']());
    await fala(/com 2 tiragens/, async () => { await b('Revisar o rascunho do Claude').click(); await sim(); }); ok(await em(() => document.activeElement.id) === 'lq-tiragens-d' && /O Louco invertido freia/.test(await p.locator('#lq-leituras textarea').first().inputValue()) && await p.inputValue('#lq-texto') === 'Fecho do Claude.', 'revisar enche os campos, sem passo a mais'); await a11y('rascunho com tiragens');
    await fala(/Publicado/, async () => { await p.click('#lq-publicar'); await sim(); }); v = await dela(px); const s2 = await Promise.all(v.itens.map((i) => abrir(i.selo))); ok(v.itens.length === 5 && s2[0].cartas[0].includes('Agora: O Louco, invertida') && s2[1].texto.startsWith('O Louco invertido') && /apoio/i.test(s2[2].nome) && s2[4].texto === 'Fecho do Claude.', 'publica principal, apoio e o fecho, nessa ordem', s2);

    // ---- a permissão de publicar
    const pz = await pede('Publica daqui?'), py = await pede('E esta?'); await atualizar(); await tela('aj-conector'); await p.click('#fn-loja_publicar'); await p.waitForSelector('#dialogo[open]'); ok(/risco: quem estiver na sua conversa.*Desligar aqui revoga na hora/.test(await p.innerText('#dlg-texto')), 'ligar explica o risco'); await p.keyboard.press('Escape'); await p.waitForTimeout(200); ok(!(await p.isChecked('#fn-loja_publicar')) && !t.guarda.m.get('dono').credencial, 'sem o sim, nada é criado');
    ok(/só se liga no Ânima/.test((await mcp('mudar_funcoes', { ligar: ['loja_publicar'], senha })).erro), 'a conversa não liga');
    const liga = async () => { await tela('aj-conector'); await fala(/O Claude já pode publicar/, async () => { await p.click('#fn-loja_publicar'); await sim(); }); }; await liga(); await a11y('funções do conector');
    const cred = await em(() => guardado(LC_CRED).chave), app = await em(() => ljEu().chave), nosServ = JSON.stringify([...st().m]) + JSON.stringify([...t.guarda.m]); ok(cred !== app && /^[a-f0-9]{64}$/.test(cred) && !nosServ.includes(cred) && !nosServ.includes(app) && st().m.has('j:loja_publicar') && !/lojaClaude|anima\.loja/.test(await em(() => ajustesParaCopia())), 'a credencial é outra, não é a chave do app, e em nenhum servidor aparece aberta');
    // não faz mais nada
    const antes = JSON.stringify([...t.guarda.m].filter(([k]) => k !== 'uso')), nao = [['GET', '/api/dono'], ['POST', '/api/dono/acao', { acao: 'ajuste', cliente: cid, creditos: 500, ref: 'ref-mau-1' }], ['POST', '/api/dono/acao', { acao: 'aprovar', id: pz }], ['POST', '/api/dono/acao', { acao: 'devolver', id: p1 }], ['POST', '/api/dono/acao', { acao: 'publicar', id: pz }], ['POST', '/api/dono/acao', { acao: 'credencial', resumo: 'a'.repeat(64) }], ['PUT', '/api/dono/config', { pausada: true }], ['POST', '/api/dono/codigo'], ['DELETE', '/api/dono'], ['GET', '/api/eu'], ['GET', '/api/claude/pedido/' + curto(p1)], ['DELETE', '/api/claude/pedido/' + curto(pz)], ['GET', '/api/claude/pedidos'], ['POST', '/api/claude/acao', { acao: 'ajuste' }], ['POST', '/api/claude/pedido/' + curto(p1), new Uint8Array(10)], ['POST', '/api/claude/pedido/' + curto(pz), new Uint8Array(10)]];
    for (const [m, u, x] of nao) { const z = await chamar(m, u, x, cred); assert(z.status >= 400 && z.status < 500, m + ' ' + u + ' ' + z.status); } ok(JSON.stringify([...t.guarda.m].filter(([k]) => k !== 'uso')) === antes, 'com a credencial, saldo, pagamento, devolução, ajustes, token e pedido já respondido são recusados, e nada muda');
    const vis = await chamar('GET', '/api/claude/pedido/' + curto(pz), null, cred); ok(Object.keys(vis).sort().join() === 'id,preco,pub,rascunho,servico,status', 'e só vê o necessário para responder', vis); ok((await chamar('GET', '/api/claude/pedido/' + curto(pz), null, app)).status === 401, 'a rota do Claude não aceita outra chave');
    // publica em duas etapas
    const saldo = async () => (await eu()).saldo.disponivel, sl = await saldo(), resp = { id: curto(pz), texto: 'Resposta pelo Claude.', tiragens: tir };
    await mcp('trancar'); ok(/trancad/.test((await mcp('publicar_resposta_loja', resp)).erro), 'trancado, não publica'); await mcp('destrancar', { senha });
    r = await mcp('publicar_resposta_loja', resp); ok(r.nada_foi_publicado_ainda && r.sera_gasto === '20 créditos' && r.para === 'Íris Inventada' && r.pergunta === 'Publica daqui?' && r.texto_do_final === resp.texto && r.tiragens[0].leitura === tir[0].leitura && r.tiragens[0].cartas[0] === '1. Agora: O Louco, invertida' && !(await dela(pz)).itens.length, 'a primeira chamada mostra tudo e não publica', r);
    ok((await mcp('publicar_resposta_loja', Object.assign({}, resp, { texto: 'Outro texto.', confirmar: r.codigo }))).nada_foi_publicado_ainda && !(await dela(pz)).itens.length, 'com o texto mudado, o código não vale');
    const av = await t.novas(async () => { r = await mcp('publicar_resposta_loja', Object.assign({ confirmar: r.codigo }, resp)); await t.quieto(); }); v = await dela(pz); ok(r.publicado && r.fotos === undefined && v.estado === 'publicado' && v.itens.length === 5 && v.itens[0].foto && await saldo() <= sl, 'com o código, publica com as fotos', r);
    const x0 = await abrir(v.itens[0].selo); ok(x0.partes.length === 2 && x0.partes.every((y) => y[0] > 1000) && !/secret/.test(JSON.stringify(x0)) && (await foto(pz, v.itens[0])).length === x0.partes.reduce((s, y) => s + y[0], 0), 'as fotos das cartas vão cifradas para a pessoa');
    ok(/não está mais|Não achei|não chegou/i.test((await mcp('publicar_resposta_loja', Object.assign({ confirmar: r.codigo }, resp))).erro) && (await eu()).extrato.filter((x) => x.id === 'gasto-' + pz).length <= 1, 'repetir não publica nem gasta de novo'); void av;
    // rascunho pela metade
    await agir({ acao: 'responder', id: py, item: selo.seloSorte(6), selo: await selo.seloFechar(c.corpo.pub, { texto: 'pela metade' }) }); ok(/rascunho começado/.test((await mcp('publicar_resposta_loja', { id: curto(py), texto: 'x' })).erro) && (await dela(py)).estado !== 'publicado', 'com rascunho começado no app, não publica por cima');
    // revogar
    await tela('aj-conector'); await fala(/A permissão foi revogada/, () => p.click('#fn-loja_publicar')); ok(!t.guarda.m.get('dono').credencial && !st().m.has('j:loja_publicar') && (await chamar('GET', '/api/claude/pedido/' + curto(py), null, cred)).status === 401 && !(await em(() => guardado(LC_CRED, null))), 'desligar revoga na loja e apaga do conector na hora');
    await liga(); const nova = await em(() => guardado(LC_CRED).chave); ok(nova !== cred && (await chamar('GET', '/api/claude/pedido/' + curto(py), null, cred)).status === 401 && (await chamar('GET', '/api/claude/pedido/' + curto(py), null, nova)).status === 200, 'ligar de novo cria outra, e a antiga continua sem valer');
    await mcp('mudar_funcoes', { desligar: ['loja_publicar'], senha }); ok(!st().m.has('j:loja_publicar'), 'desligar pela conversa apaga do conector'); await em(() => lcSincronizar()); ok(!t.guarda.m.get('dono').credencial, 'e o app revoga na loja');
    await liga(); await fala(/Os pedidos saíram/, () => p.click('#fn-loja')); ok(!t.guarda.m.get('dono').credencial && !(await p.isChecked('#fn-loja_publicar')) && !(await em(() => fnLigada('loja_publicar'))), 'desligar os pedidos também revoga');
    await fala(/já estão no conector/, async () => { await p.click('#fn-loja'); await sim(); }); await liga(); await tela('claude-fichas'); await fala(/Zerado/, async () => { await p.click('#fc-zerar'); await sim(); }); await em(() => lcSincronizar()); ok(!t.guarda.m.get('dono').credencial, 'zerar o conector revoga');
    await agir({ acao: 'credencial', resumo: 'b'.repeat(64) }); await chamar('POST', '/api/dono/ativar', { prova: t.sha('anima-loja:' + t.TOKEN), pub: (await selo.seloPar()).pub }, 'c'.repeat(64)); ok(!t.guarda.m.get('dono').credencial, 'ativar noutro aparelho derruba a permissão');

    // ---- a página da pessoa e o livro
    const ctx = await nav.newContext({ viewport: { width: 390, height: 844 }, locale: 'pt-BR', acceptDownloads: true }), g = await ctx.newPage(); g.on('pageerror', (e) => erros.push(String(e)));
    const pagA11y = async (n) => { const x = await g.evaluate('(() => { document.querySelector("main").id = "principal";' + auditar.toString() + ';return auditar("principal"); })()'); ok(!x.falhas.length, 'acessível: ' + n, x.falhas); };
    let cortar = false; await g.route('**/api/arquivo/**', (q) => (cortar ? q.abort() : q.continue()));
    cortar = true; await g.goto(t.base + '/c#' + c.segredo); await g.waitForSelector('#corpo:not([hidden])'); await g.waitForTimeout(500);
    const abreTudo = () => g.evaluate(() => document.querySelectorAll('#pedidos button.dobra[aria-expanded=false]').forEach((x) => { if (!x.dataset.chave.startsWith('cartas-')) x.click(); })); await abreTudo();
    const im = g.locator('img[alt^="Foto das cartas"]'); await im.first().waitFor({ state: 'attached' }); for (const x of await im.all()) await x.scrollIntoViewIfNeeded().catch(() => {}); await g.getByRole('button', { name: /^Tentar de novo a foto de/ }).first().waitFor({ timeout: 8000 }); cortar = false; ok(true, 'sem internet, a foto dá lugar a Tentar de novo');
    for (let n = 0; n < 12; n++) { const x = g.getByRole('button', { name: /^Tentar de novo a foto de/ }); if (!(await x.count())) break; await x.first().evaluate((y) => { y.focus(); y.click(); }).catch(() => {}); await g.waitForTimeout(400); }
    ok(/^cartas-/.test(await g.evaluate(() => document.activeElement.dataset.chave || '')), 'e, quando a foto chega, o foco vai para as cartas dela');
    for (const x of await im.all()) await x.scrollIntoViewIfNeeded().catch(() => {}); await g.waitForFunction(() => [...document.querySelectorAll('img[alt^="Foto das cartas"]')].every((x) => x.naturalWidth > 100), null, { timeout: 15000 }); ok(await im.count() === 8, 'todas as fotos abrem', await im.count());
    const alts = await im.evaluateAll((l) => l.map((x) => x.alt)); ok(alts.some((x) => /Passado: O Louco, invertida\. .*O Mago/.test(x)) && alts.some((x) => /1\. Agora: O Louco, invertida/.test(x)), 'texto alternativo com os nomes', alts);
    const cartas = g.getByRole('button', { name: /^Cartas desta tiragem: Três cartas/ }).first(); await cartas.click(); ok(await cartas.getAttribute('aria-expanded') === 'true' && /O Mago/.test(await g.innerText('#pedidos')) && await g.getByRole('heading', { name: 'Juntando tudo' }).count() >= 3, 'lista das cartas, e o título antes do texto do fim'); await pagA11y('respostas com fotos');
    if (SAIDA) { const alvo = g.locator('img[alt*="1. Agora"]'); for (const [k, n] of [[0, 'pagina-a'], [1, 'pagina-b']]) { await alvo.nth(k).scrollIntoViewIfNeeded(); await alvo.nth(k).evaluate((x) => window.scrollBy(0, x.getBoundingClientRect().top - 90)); await g.waitForTimeout(200); await g.screenshot({ path: path.join(SAIDA, n + '.jpg'), type: 'jpeg', quality: 75 }); } }
    await g.click('#lv-comprar'); await g.click('#lv-sim'); await g.waitForSelector('#lv-baixar:not([hidden])'); const [d] = await Promise.all([g.waitForEvent('download'), g.click('#lv-baixar')]), bytes = fs.readFileSync(await d.path()), l = await lerPdf(bytes); if (SAIDA) fs.writeFileSync(path.join(SAIDA, 'livro.pdf'), bytes);
    ok(l.imagens === 8 && l.marcas.filter((x) => x === 'Figure').length === 8 && l.alts.length === 8, 'o livro leva as 8 fotos, com texto alternativo', l); ok(/Cartas: 1\. Passado: O Louco, invertida; 2\. Presente: O Mago/.test(l.texto) && /Juntando tudo/.test(l.texto) && !/secreta|nota-da-ficha|contato-secreto/.test(l.texto), 'e os nomes em texto, sem nada privado');
    ok(!erros.length && !t.falhas.length, 'nenhum erro', [erros, t.falhas]);
    console.log('\n' + feitos + ' conferências, todas certas.');
  } finally { await nav.close(); srv.close(); srv.closeAllConnections(); con.fechar(); t.fechar(); }
})().catch((e) => { console.log('FALHOU: ' + (e.stack || e)); process.exit(1); });
