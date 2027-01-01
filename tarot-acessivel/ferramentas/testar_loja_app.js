// Teste da área Loja no app com o servidor da loja: node tarot-acessivel/ferramentas/testar_loja_app.js [pasta para as fotos]
// O app no Chromium, pelos botões da tela; servidor e Telegram de mentira; dados inventados. Não substitui o aparelho, a Cloudflare nem o Telegram.
const assert = require('assert'), path = require('path'), crypto = require('crypto');
const { chromium } = require('playwright');
const { montar, WEB } = require('./loja_de_teste.js');
const { servir, auditar } = require('../../_padroes/a11y/auditar.js');
let feitos = 0;
const ok = (c, nome, extra) => { assert(c, nome + (extra === undefined ? '' : ': ' + JSON.stringify(extra))); feitos++; console.log('ok: ' + nome); };
const DONO = 501;

(async () => {
  const t = await montar(), { selo, chamar, guarda, tg } = t, srv = await servir(WEB), nav = await chromium.launch();
  try {
    const ctx = await nav.newContext({ viewport: { width: 400, height: 900 }, locale: 'pt-BR', permissions: ['clipboard-read', 'clipboard-write'] }), p = await ctx.newPage(), erros = [], idas = [];
    p.on('pageerror', (e) => erros.push(String(e))); p.on('request', (r) => { if (r.url().startsWith(t.base)) idas.push(r); });
    await p.addInitScript((s) => {
      window.__servidorLoja = s; if (localStorage.getItem('teste.semeado')) return; localStorage.setItem('teste.semeado', '1');
      localStorage.setItem('tarot.cfg', JSON.stringify({ pixChave: 'teste@exemplo.com', pixTipo: 'email', pixNome: 'Pessoa Teste', pixCidade: 'Olinda' }));
      localStorage.setItem('tarot.consulentes', JSON.stringify([{ id: 'c1', nome: 'Íris Inventada', nasc: '', hora: '', lugar: '', notas: 'segredo da ficha', criado: 1 }]));
    }, t.base);
    await p.goto('http://127.0.0.1:' + srv.address().port + '/index.html'); await p.waitForTimeout(1200);
    await p.evaluate(() => { window.__falas = []; const f = falar; falar = (x, u) => { window.__falas.push(x); f(x, u); }; });
    const fala = async (re, fazer) => { await p.evaluate(() => { window.__falas = []; }); await fazer(); await p.waitForFunction((s) => window.__falas.some((x) => new RegExp(s).test(x)), re.source, { timeout: 15000 }).catch(async () => { throw new Error('não falou ' + re + '; falou: ' + JSON.stringify(await p.evaluate(() => window.__falas))); }); };
    const tela = async (id) => { await p.evaluate((x) => { pilha.length = 0; pilha.push('inicio'); ir(x, true); }, id); await p.waitForTimeout(350); };
    const b = (nome) => p.locator('section.tela:not([hidden])').getByRole('button', { name: nome, exact: typeof nome === 'string' }).first();
    const sim = async (v) => { await p.waitForSelector('#dialogo[open]'); if (v !== undefined) { const longo = await p.isVisible('#dlg-area'); await p.fill(longo ? '#dlg-area' : '#dlg-campo', v); } await p.click('#dlg-sim'); };
    const a11y = async (n) => { const x = await p.evaluate('(() => {' + auditar.toString() + ';return auditar("tela-" + telaAtual); })()'); ok(!x.falhas.length, 'acessível: ' + n, x.falhas); };
    const foto = async (n) => { if (process.argv[2]) await p.screenshot({ path: path.join(process.argv[2], n + '.jpg'), type: 'jpeg', quality: 70, fullPage: true }); };
    const corpo = () => p.innerText('section.tela:not([hidden])'), dados = () => JSON.stringify([...guarda.m]);

    // ---- desligada
    ok(await p.isVisible('#b-inicio-loja'), 'a Loja está sempre na tela inicial'); await p.click('#b-inicio-loja'); await p.waitForTimeout(200);
    ok(/chave Pix.*saem deste aparelho/.test(await corpo()) && !idas.length, 'diz que a chave Pix sai do aparelho, e nada saiu ainda'); await a11y('loja desligada'); await foto('app-desligada');
    await p.fill('#lj-token', 'outro-token-errado'); await fala(/não é o token/, async () => { await p.click('#lj-ligar'); await sim(); });
    ok(!dados().includes('teste@exemplo.com') && await p.isVisible('#lj-ligar-caixa'), 'token errado: não liga, e a chave Pix não vai');
    await p.fill('#lj-token', t.TOKEN); await fala(/Loja ligada/, async () => { await p.click('#lj-ligar'); await sim(); });
    ok((await chamar('GET', '/api/loja')).aberta && !idas.some((r) => (r.postData() || '').includes(t.TOKEN)) && !(await p.evaluate(() => JSON.stringify(localStorage))).includes(t.TOKEN), 'liga sem mandar nem guardar o token');
    const copia = await p.evaluate(() => ajustesParaCopia()); ok(!/anima\.loja/.test(copia), 'a chave da loja fica fora da cópia de segurança');
    // ---- Telegram
    await p.click('#lj-ir-ajustes'); await p.waitForTimeout(300); await fala(/Código pronto/, () => p.click('#la-tg-ligar')); await t.escrever(DONO, await p.inputValue('#la-tg-comando')); await tela('loja-ajustes'); ok(/está ligado ao bot/.test(await corpo()), 'liga o Telegram por código');
    // ---- ajustes
    await p.fill('#la-limiteDia', '5'); await p.selectOption('#la-bv-tipo', 'credito'); await p.fill('#la-bv-valor', '10'); await p.click('#la-in-ativa'); await p.fill('#la-regras', 'Regra nova'); await fala(/Ajustes guardados/, () => p.click('#la-salvar'));
    let pub = await chamar('GET', '/api/loja'); ok(pub.regras === 'Regra nova' && pub.brinde.valor === 10 && pub.indicacao.quemIndica === 10, 'ajustes vão para a página'); await a11y('ajustes da loja'); await foto('app-ajustes');
    await p.click('#la-pausada'); await p.fill('#la-volta', '01/01/2020'); await fala(/depois de hoje/, () => p.click('#la-salvar')); await p.fill('#la-volta', '20/01/2099'); await fala(/Ajustes guardados/, () => p.click('#la-salvar')); ok((await chamar('GET', '/api/loja')).avisoPausa === 'Volta em 20/01/2099.', 'férias pelo app');
    await tela('loja'); await fala(/Loja aberta/, () => p.click('#lj-pausar'));
    // ---- preços
    await p.click('#lj-ir-precos'); await p.waitForTimeout(300); await a11y('preços'); await foto('app-precos');
    await b('Novo pacote').click(); await p.waitForTimeout(150); await a11y('item'); await p.fill('#li-nome', 'Pacote do teste'); await p.fill('#li-creditos', 'x'); await fala(/só o número/, () => p.click('#li-guardar')); await p.fill('#li-creditos', '60'); await p.fill('#li-valor', '1.055,50'); await fala(/Pacote do teste: 60 créditos/, () => p.click('#li-guardar'));
    ok((await chamar('GET', '/api/loja')).pacotes.some((x) => x.nome === 'Pacote do teste' && x.valor === 105550) && await p.evaluate(() => telaAtual) === 'loja-precos', 'pacote novo');
    await b(/^Sinastria/).click(); await p.fill('#li-preco', '85'); await fala(/85/, () => p.click('#li-guardar')); await b('Novo cupom').click(); await p.fill('#li-id', 'lua 20'); await p.fill('#li-valor', '20'); await p.fill('#li-limite', '3'); await p.fill('#li-ate', '31/12/2099'); await fala(/LUA20/, () => p.click('#li-guardar'));
    await b(/^Pacote do teste/).click(); await p.waitForTimeout(100); await fala(/apagado/, async () => { await p.click('#li-apagar'); await sim(); }); ok(!(await chamar('GET', '/api/loja')).pacotes.some((x) => x.nome === 'Pacote do teste'), 'preço, cupom e apagar pacote');

    // ---- criar página a partir da ficha
    await p.evaluate(() => { pilha.length = 0; pilha.push('inicio'); csAbrirConsulente('c1'); }); await p.waitForTimeout(200); await p.evaluate(() => { $('cn-mais-det').open = true; detalhesAbrir('cn-mais-det', true); });
    await p.click('#cn-loja'); await p.waitForTimeout(300); ok(await p.inputValue('#ln-nome') === 'Íris Inventada', 'da ficha, o cadastro já vem preenchido'); await a11y('criar conta de consulente'); await fala(/Link de Íris Inventada pronto/, () => p.click('#ln-criar')); await p.waitForTimeout(300); await a11y('cliente'); await b('Copiar o link').click();
    const link = await p.evaluate(() => navigator.clipboard.readText()), seg = link.split('#')[1], l = await selo.seloLink(seg); ok(link.startsWith(t.base + '/c#') && !dados().includes(seg), 'o link sai pronto, e o servidor não conhece o segredo');
    const eu = () => chamar('GET', '/api/eu', null, l.auth); ok((await eu()).nome === 'Íris Inventada' && !dados().includes('segredo da ficha'), 'a página abre, e a ficha não vai');
    await p.evaluate(() => { window.__falas = []; }); await b('Dar ou tirar créditos').click(); await sim('300'); await p.waitForTimeout(150); await fala(/Dei 300/, () => sim('presente')); ok((await eu()).saldo.disponivel === 300, 'dar créditos');
    await b('Ver o extrato').click(); await p.waitForSelector('#lk-extrato li'); ok(/mais 300/.test(await corpo()), 'extrato'); await foto('app-cliente');
    // ---- compra
    await chamar('POST', '/api/aceite', { versao: 5 }, l.auth); const cid = selo.seloSorte(6); await chamar('PUT', '/api/compra/' + cid, { pacote: 'p20', valor: 2000, creditos: 20 }, l.auth); await chamar('POST', '/api/compra/' + cid + '/paguei', {}, l.auth);
    const e1 = await eu(), dados1 = { nome: 'Íris Inventada', data: '1990-03-25', hora: '14:30', lugar: 'Olinda' }, envia = async (o, mais) => { const id = selo.seloSorte(6), r = await chamar('PUT', '/api/pedido/' + id, Object.assign({ dono: e1.loja.dono, cif: await selo.seloFechar(e1.loja.dono, o), copia: await selo.seloFechar(e1.pub, o) }, mais), l.auth); assert(r.status === 200, JSON.stringify(r)); return id; };
    const pid = await envia({ pergunta: '<img src=x onerror=alert(1)> Mudo de casa?', nascimento: dados1 }, { servico: 'mapa', preco: 80 });
    await tela('inicio'); await p.evaluate(() => { lj.quando = 0; ir('config', true); ir('inicio', true); }); await p.waitForFunction(() => /1 pedido e 1 outra coisa esperam/.test($('b-inicio-loja').textContent)); ok(true, 'a tela inicial diz quantas coisas esperam');
    await p.click('#b-inicio-loja'); await p.waitForTimeout(400); await a11y('loja ligada'); await foto('app-painel');
    await fala(/Aprovado/, () => b(/^Recebi/).click()); ok((await eu()).saldo.disponivel === 250, 'aprovar compra pelo app', (await eu()).saldo);
    // ---- pedido, ficha, consulta, PDF
    await b(/^Íris Inventada: Mapa/).click(); await p.waitForTimeout(400); ok(/Mudo de casa/.test(await corpo()) && /25\/03\/1990/.test(await corpo()) && !(await p.locator('#lq-corpo img').count()), 'a pergunta abre só no app, como texto'); await a11y('pedido'); await foto('app-pedido');
    await p.evaluate(() => detalhesAbrir('lq-mais-det', true)); await b('Abrir a consulta no Ânima').click(); await p.waitForSelector('#tela-consulta:not([hidden])'); await p.waitForTimeout(300);
    ok(await p.evaluate(() => { const f = csConsulente('c1'); return consulentes.length === 1 && f.nasc === '1990-03-25' && f.hora === '14:30' && consultas[0].consulenteId === 'c1' && consultas[0].oraculos[0] === 'mapa'; }) && /Mudo de casa/.test(await p.innerText('#cc-loja')), 'usa a ficha ligada, completa o que faltava e abre a consulta com a pergunta'); await a11y('consulta com pedido');
    ok((await eu()).pedidos[0].estado === 'aceito', 'abrir a consulta aceita o pedido');
    await p.evaluate(() => { const q = consultas[0]; q.itens.push({ id: 'i1', tipo: 'mapa', titulo: 'Mapa de teste', pergunta: '', texto: 'Sol em Áries', data: Date.now(), nota: 'nota secreta', recado: '' }); csSalvarQ(); PREPARAR.consulta(); });
    await p.click('#cc-loja-pdf'); await p.waitForSelector('#dialogo[open]', { timeout: 30000 }); ok(!(await eu()).pedidos[0].itens.length, 'o PDF fica em rascunho até confirmar'); await fala(/Publicado/, () => sim());
    const it = (await eu()).pedidos[0].itens.find((x) => x.tipo === 'arquivo'), esc = (await eu()).pedidos[0].itens.filter((x) => x.de === it.id), privC = await selo.cofreDecifrar(l.k, (await eu()).priv), rr = await fetch(t.base + '/api/arquivo/' + pid + '/' + it.id, { headers: { Authorization: 'Bearer ' + l.auth } }), pdf = Buffer.from(await selo.seloAbrirBytes(privC, new Uint8Array(await rr.arrayBuffer())));
    ok(pdf.subarray(0, 5).toString() === '%PDF-' && !pdf.includes('nota secreta') && (await selo.seloAbrir(privC, it.selo)).mime === 'application/pdf', 'o cliente abre o PDF da consulta');
    const lido = (await selo.seloAbrir(privC, esc[0].selo)).texto; ok(esc.length === 1 && /Sol em Áries/.test(lido) && !lido.includes('nota secreta'), 'o PDF leva junto a versão escrita, sem as anotações', lido);
    await p.click('#cc-loja-texto'); await p.waitForSelector('#dialogo[open]'); await sim('Um recado da consulta'); await p.waitForFunction(() => /^Publicar/.test($('dlg-texto').textContent)); await fala(/Publicado/, () => sim()); ok((await eu()).pedidos[0].itens.length === 3 && (await eu()).saldo.disponivel === 250, 'texto da consulta também, sem cobrar de novo');
    // ---- responder direto, arquivo e tirar
    const p2 = await envia({ pergunta: 'Outra?' }, { servico: 'pergunta', preco: 20 }); await tela('loja'); await b(/^Íris Inventada: Uma pergunta/).click(); await p.waitForTimeout(400);
    await p.setInputFiles('#lq-arquivo', { name: 'resposta.ogg', mimeType: 'audio/ogg', buffer: crypto.randomBytes(5000) }); await p.waitForFunction(() => /resposta\.ogg/.test($('lq-corpo').textContent)); await p.fill('#lq-texto', 'Sim, e com calma.'); await fala(/Publicado.*20 créditos gastos/, async () => { await p.click('#lq-publicar'); await sim(); });
    ok((await eu()).pedidos.find((x) => x.id === p2).itens.length === 2 && /Sim, e com calma/.test(await corpo()), 'texto e áudio publicados direto do pedido'); await b('Tirar item 1').click(); await fala(/Tirei da página/, () => sim()); ok((await eu()).pedidos.find((x) => x.id === p2).itens.length === 1, 'tirar da página');
    const p3 = await envia({ pergunta: 'Não dá?' }, { servico: 'pergunta', preco: 20 }); await tela('loja'); await b(/^Íris Inventada: Uma pergunta/).click(); await p.waitForTimeout(400); await p.evaluate(() => detalhesAbrir('lq-mais-det', true)); await b('Recusar o pedido').click(); await fala(/recusado/, () => sim('Motivo inventado')); ok((await eu()).pedidos.find((x) => x.id === p3).estado === 'recusado' && (await eu()).saldo.disponivel === 230, 'recusar com motivo');
    // ---- voz
    const som = crypto.randomBytes(4000); tg.arquivos.v1 = som; await t.escrever(888, '/start ' + (await chamar('POST', '/api/telegram', {}, l.auth)).link.split('start=')[1]);
    let av = await t.escrever(888, undefined, { voice: { file_id: 'v1', duration: 65, file_size: 4000, mime_type: 'audio/ogg' } }); await t.tocar(888, t.botoes(av).find((x) => x.text === 'Enviar').callback_data);
    await tela('loja'); await b(/^Íris Inventada: Uma pergunta, novo/).click(); await p.waitForTimeout(400); await b('Ouvir a pergunta').click(); await p.waitForSelector('#lq-corpo audio'); ok(Buffer.from(await p.evaluate(async () => [...new Uint8Array(await (await fetch(document.querySelector('#lq-corpo audio').src)).arrayBuffer())])).equals(som), 'o áudio do cliente toca no app');
    await b('Anotar a pergunta em uma linha').click(); await fala(/anotada/, () => sim('Pergunta falada')); await fala(/autorização/, () => b('São duas perguntas').click()); ok(/Pergunta falada/.test(await corpo()) && /Esperando a pessoa/.test(await corpo()), 'anotar e pedir duas'); await a11y('pedido em áudio');
    // ---- depoimento, fecho, clientes
    await chamar('PUT', '/api/depoimento/' + p2, { texto: 'Gostei', autoriza: true, assina: true }, l.auth); await tela('loja'); await fala(/publicado/, () => b(/^Publicar na loja o depoimento/).click()); ok((await chamar('GET', '/api/loja')).depoimentos[0].nome === 'Íris', 'aprovar depoimento'); await tela('loja-depoimentos'); await a11y('depoimentos');
    await tela('loja-fecho'); await p.waitForFunction(() => /Entraram R\$ 20,00/.test($('lf-texto').textContent)); await a11y('fecho'); await tela('loja-pedidos'); await a11y('pedidos e compras'); await tela('loja-clientes'); await a11y('clientes');
    await b(/^Íris/).click(); await p.waitForTimeout(400); await b('Link novo').click(); await fala(/pronto/, () => sim()); ok((await eu()).status === 401, 'link novo desliga o antigo');
    await b('Apagar da loja').click(); await fala(/Apaguei tudo/, () => sim()); ok(!dados().includes('Íris') && await p.evaluate(() => consulentes.length === 1), 'apagar da loja não apaga a ficha');
    // ---- outro aparelho e encerrar
    const outro = { chave: selo.seloSorte(32), par: await selo.seloPar() }; await chamar('POST', '/api/dono/ativar', { prova: t.sha('anima-loja:' + t.TOKEN), pub: outro.par.pub }, outro.chave); await tela('loja'); await fala(/não é o da loja/, () => p.click('#lj-atualizar'));
    await tela('loja-ajustes'); await fala(/Tirei deste aparelho/, async () => { await p.click('#la-esquecer'); await sim(); }); await p.fill('#lj-token', t.TOKEN); await fala(/Loja ligada/, async () => { await p.click('#lj-ligar'); await sim(); });
    await p.click('#lj-ir-ajustes'); await p.waitForTimeout(300); await fala(/Não encerrei/, async () => { await p.click('#la-encerrar'); await sim('sim'); }); await fala(/Loja encerrada/, async () => { await p.click('#la-encerrar'); await sim('Encerrar'); });
    ok(guarda.m.size <= 1 && await p.isVisible('#lj-ligar-caixa') && /^Loja$/.test(await p.evaluate(() => $('b-inicio-loja').textContent)), 'encerrar apaga tudo do servidor', [...guarda.m.keys()]);
    ok(!erros.length && !t.falhas.length, 'nenhum erro', [erros, t.falhas]);
    console.log('\n' + feitos + ' conferências, todas certas.');
  } finally { await nav.close(); srv.close(); srv.closeAllConnections(); t.fechar(); }
})().catch((e) => { console.log('FALHOU: ' + (e.stack || e)); process.exit(1); });
