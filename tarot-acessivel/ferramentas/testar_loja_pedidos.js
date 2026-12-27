// Teste dos pedidos da loja (sinastria, jogos, esclarecimento, PDF, arquivos, prazos, validade): node tarot-acessivel/ferramentas/testar_loja_pedidos.js [pasta para as fotos]
// Servidor e Telegram de mentira, página no Chromium, dados inventados. Não substitui a Cloudflare, o Telegram nem o aparelho.
const assert = require('assert'), path = require('path'), crypto = require('crypto'), fs = require('fs');
const { chromium } = require('playwright');
const { montar } = require('./loja_de_teste.js');
const { auditar } = require('../../_padroes/a11y/auditar.js');
let feitos = 0;
const ok = (c, nome, extra) => { assert(c, nome + (extra === undefined ? '' : ': ' + JSON.stringify(extra))); feitos++; console.log('ok: ' + nome); };
const DONO = 501, DIA = 864e5;

(async () => {
  const t = await montar(), { selo, chamar, tg, guarda } = t, nav = await chromium.launch();
  const chave = selo.seloSorte(32), par = await selo.seloPar(), dono = (m, c, b) => chamar(m, '/api/dono' + c, b, chave), agir = (o) => dono('POST', '/acao', o);
  try {
    await dono('POST', '/ativar', { prova: t.sha('anima-loja:' + t.TOKEN), pub: par.pub });
    await dono('PUT', '/config', { pix: { chave: 'teste@exemplo.com', tipo: 'email' } });
    await t.escrever(DONO, (await dono('POST', '/codigo')).comando);
    const novo = async (nome) => { const c = await selo.seloCliente(nome, '', par.pub); await agir({ acao: 'criarCliente', corpo: c.corpo }); const id = (await dono('GET', '')).clientes.find((x) => x.nome === nome).id; return Object.assign(c, { id, auth: c.corpo.auth, eu: () => chamar('GET', '/api/eu', null, c.corpo.auth) }); };
    const a = await novo('Noa Inventade'), b = await novo('Lu Exemplo');
    const pedir = async (c, servico, mais) => { const id = selo.seloSorte(6), s = (await dono('GET', '')).config.servicos.find((x) => x.id === servico), cif = await selo.seloFechar(par.pub, { pergunta: 'x' }); return Object.assign(await chamar('PUT', '/api/pedido/' + id, Object.assign({ servico, preco: s.preco, dono: par.pub, cif, copia: await selo.seloFechar(c.corpo.pub, { pergunta: 'x' }) }, mais), c.auth), { pid: id }); };
    ok((await pedir(a, 'esclarecimento')).status === 403, 'quem foi cadastrado pelo app precisa aceitar o uso dos dados antes');
    await chamar('POST', '/api/aceite', { versao: 2 }, b.auth);
    const r0 = selo.seloSorte(6); await Promise.all([1, 2, 3].map(() => agir({ acao: 'ajuste', cliente: a.id, creditos: 500, motivo: 'presente', ref: 'ref-' + r0 })));
    ok((await a.eu()).saldo.disponivel === 500, 'cortesia repetida entra uma vez');
    ok((await agir({ acao: 'ajuste', cliente: a.id, creditos: -501, ref: 'ref-outra1' })).status === 409, 'ajuste não deixa o saldo negativo');

    // ---- sinastria pela página
    const ctx = await nav.newContext({ viewport: { width: 390, height: 844 }, locale: 'pt-BR', acceptDownloads: true }), p = await ctx.newPage(), erros = [];
    p.on('pageerror', (e) => erros.push(String(e))); await p.addInitScript(() => { window.__ritmo = 300; });
    const falou = (re) => p.waitForFunction((s) => new RegExp(s).test(document.getElementById('fala').textContent + document.getElementById('alerta').textContent), re.source, { timeout: 8000 });
    const a11y = async (n) => { const x = await p.evaluate('(() => { document.querySelector("main").id = "principal";' + auditar.toString() + ';return auditar("principal"); })()'); ok(!x.falhas.length, 'acessibilidade: ' + n, x.falhas); };
    await p.goto(t.base + '/c#' + a.segredo); await p.waitForSelector('#aceite:not([hidden])'); await a11y('aceite'); await p.click('#aceitar'); await p.waitForSelector('#corpo:not([hidden])');
    ok(await p.evaluate(() => ![...document.querySelectorAll('#f-servico option')].some((o) => ['pdf', 'esclarecimento'].includes(o.value))), 'PDF e esclarecimento não estão na lista');
    const ordem = () => p.evaluate(() => [...document.querySelectorAll('#corpo > section')].filter((s) => /^s-pe/.test(s.id)).map((s) => s.id).join()); ok(await ordem() === 's-pedir,s-pedidos', 'sem resposta nova, Fazer um pedido vem antes');
    await p.click('#ir-comprar'); ok(await p.evaluate(() => document.activeElement.id === 't-comprar' && document.querySelector('.saldo').contains(document.getElementById('ir-comprar'))), 'Comprar créditos, junto do saldo, leva o foco aos pacotes');
    await p.selectOption('#f-servico', 'sinastria'); await a11y('formulário de sinastria');
    if (process.argv[2]) await (await p.$('#pedir')).screenshot({ path: path.join(process.argv[2], '6-sinastria.jpg'), type: 'jpeg', quality: 60 });
    await p.fill('#f-n-nome', 'Noa Inventade'); await p.fill('#f-n-data', '31/02/1990'); await p.click('#f-mandar'); await falou(/data de nascimento/);
    ok(await p.evaluate(() => document.activeElement.id === 'f-n-data'), 'data impossível é recusada, com o foco no campo');
    await p.fill('#f-n-data', '25/03/1990'); await p.fill('#f-n-hora', '14:30'); await p.fill('#f-n-lugar', 'Olinda PE'); await p.fill('#f-o-nome', 'Pessoa Dois'); await p.fill('#f-o-data', '2/1/1985'); await p.click('#f-mandar'); await falou(/Pedido mandado/); await t.quieto();
    const ps = (await dono('GET', '')).pedidos[0], q = await selo.seloAbrir(par.priv, ps.cif);
    ok(q.nascimento.data === '1990-03-25' && q.outra.data === '1985-01-02' && ps.servico.oraculo === 'sinastria' && !JSON.stringify([...guarda.m]).includes('Olinda PE') && !JSON.stringify(tg.chamadas).includes('Olinda'), 'sinastria chega ao app com as duas pessoas, e só ao app');
    ok((await a.eu()).saldo.reservado === 100, 'sinastria reserva o preço dela');

    // ---- arquivos pelo bot
    const pdf = Buffer.concat([Buffer.from('%PDF-1.4 inventado '), crypto.randomBytes(2300000)]), voz = crypto.randomBytes(5000);
    tg.arquivos.arqpdf = pdf; tg.arquivos.arqvoz = voz;
    let av = await t.escrever(DONO, undefined, { document: { file_id: 'arqpdf', file_name: 'solto.pdf', file_size: 10 } }); ok(/qual pedido/.test(t.falas(av)) && t.botoes(av).some((x) => x.callback_data === 'pra:' + ps.id), 'arquivo sem pedido escolhido: o bot pergunta de quem é');
    await t.tocar(DONO, 'resp:' + ps.id);
    av = await t.escrever(DONO, undefined, { document: { file_id: 'arqpdf', file_name: 'enorme.pdf', file_size: 21 * 1048576 } }); ok(/20 megabytes/.test(t.falas(av)), 'acima de 20 MB, o bot diz para usar o Ânima');
    await t.escrever(DONO, undefined, { document: { file_id: 'arqpdf', file_name: 'Sinastria.pdf', mime_type: 'application/pdf', file_size: pdf.length }, caption: 'legenda minha' });
    av = await t.escrever(DONO, undefined, { voice: { file_id: 'arqvoz', mime_type: 'audio/ogg', file_size: 5000 } });
    ok(/3 itens/.test(t.falas(av)) && !(await a.eu()).pedidos[0].itens.length, 'PDF com legenda e áudio ficam no rascunho', t.falas(av));
    await t.tocar(DONO, 'publicar:' + ps.id);
    await p.waitForFunction(() => /Abrir PDF: Sinastria\.pdf/.test(document.getElementById('pedidos').textContent)); await p.waitForTimeout(200);
    await p.click('text=Abrir PDF: Sinastria.pdf'); await p.waitForSelector('a[download]');
    const [baixado] = await Promise.all([p.waitForEvent('download'), p.click('a[download]')]);
    ok(fs.readFileSync(await baixado.path()).equals(pdf), 'o cliente baixa o mesmo PDF, inteiro');
    await p.click('text=Abrir áudio: Áudio'); await p.waitForSelector('audio[aria-label]'); await a11y('respostas com arquivo');
    ok(/legenda minha/.test(await p.innerText('#pedidos')), 'a legenda aparece');
    // resposta nova vem antes; PDF e esclarecimento, só pelos botões dentro dela
    const abrir = async () => { await p.goto('about:blank'); await p.goto(t.base + '/c#' + a.segredo); await p.waitForSelector('#corpo:not([hidden])'); await p.waitForTimeout(300); };
    await p.evaluate(() => localStorage.removeItem('loja.lidas')); await abrir(); ok(await ordem() === 's-pedidos,s-pedir', 'com resposta nova, Pedidos e respostas vem antes'); await a11y('resposta nova em cima');
    await p.waitForTimeout(700); ok(await ordem() === 's-pedidos,s-pedir', 'e não muda de lugar com a página aberta');
    await abrir(); ok(await ordem() === 's-pedir,s-pedidos', 'depois de vista, volta ao lugar');
    await p.evaluate(() => localStorage.removeItem('loja.lidas')); await p.focus('#f-servico'); await p.evaluate(() => document.dispatchEvent(new Event('visibilitychange'))); await p.waitForTimeout(500); ok(await ordem() === 's-pedir,s-pedidos' && await p.evaluate(() => document.activeElement.id === 'f-servico'), 'resposta que chega com a página aberta não tira ninguém do lugar'); await abrir();
    ok(await p.evaluate(() => ![...document.querySelectorAll('#f-servico option')].some((o) => ['pdf', 'esclarecimento'].includes(o.value))), 'com resposta entregue, os dois continuam fora da lista');
    const bot = (re) => p.locator('#pedidos').getByRole('button', { name: re }).first(); await bot(/^Pedir .*esclarecimento/i).click();
    ok(await p.evaluate(() => document.activeElement.id === 'f-pergunta') && !(await p.isVisible('#f-servico')) && /sobre a resposta de/.test(await p.innerText('#f-para')), 'o botão da resposta abre o pedido certo, com o foco na dúvida'); await a11y('pedido de esclarecimento');
    await p.click('#f-outro'); ok(await p.isVisible('#f-servico') && await p.evaluate(() => document.activeElement.id === 'f-servico'), 'Fazer outro pedido volta para a lista');
    await bot(/^Pedir .*PDF/i).click(); ok(await p.evaluate(() => document.activeElement.id === 'f-mandar'), 'PDF completo só pede para mandar'); await p.click('#f-outro');
    const itens = (await a.eu()).pedidos[0].itens, fechado = guarda.m.get([...guarda.m.keys()].find((k) => k.startsWith('f:')));
    ok(!Buffer.from(fechado).includes('%PDF'), 'o arquivo fica fechado no servidor');
    const url = '/api/arquivo/' + ps.id + '/' + itens.find((i) => i.tipo === 'arquivo').id;
    ok((await chamar('GET', url, null, b.auth)).status === 404 && (await chamar('GET', url)).status === 401, 'o arquivo só abre com o link daquele cliente');
    // ---- arquivo pelo app
    const pid1 = (await pedir(a, 'runas')).pid, meu = new Uint8Array(crypto.randomBytes(300000)), iid = selo.seloSorte(6), sl = await selo.seloFechar(a.corpo.pub, { nome: 'Runas.pdf', mime: 'application/pdf' });
    const put = () => dono('PUT', '/arquivo/' + pid1 + '/' + iid + '?selo=' + encodeURIComponent(sl), fecha), fecha = await selo.seloFecharBytes(a.corpo.pub, meu);
    await put(); const cota = guarda.m.get('cota'); await put();
    ok(guarda.m.get('cota') === cota, 'mandar o mesmo arquivo de novo não duplica');
    ok((await chamar('PUT', '/api/dono/arquivo/' + pid1 + '/' + selo.seloSorte(6) + '?selo=' + encodeURIComponent(sl), fecha, a.auth)).status === 401, 'cliente não manda arquivo como dono');
    ok((await dono('PUT', '/arquivo/' + pid1 + '/' + selo.seloSorte(6) + '?selo=' + encodeURIComponent(sl), new Uint8Array(21 * 1048576 + 5000))).status === 413, 'arquivo grande demais é recusado');
    await agir({ acao: 'publicar', id: pid1 });
    const rr = await fetch(t.base + '/api/arquivo/' + pid1 + '/' + iid, { headers: { Authorization: 'Bearer ' + a.auth } }), privA = await selo.cofreDecifrar((await selo.seloLink(a.segredo)).k, (await a.eu()).priv);
    ok(Buffer.from(await selo.seloAbrirBytes(privA, new Uint8Array(await rr.arrayBuffer()))).equals(Buffer.from(meu)), 'arquivo do app abre igual');

    // ---- esclarecimento e PDF completo
    ok((await pedir(a, 'esclarecimento')).status === 400 && (await pedir(b, 'esclarecimento', { sobre: pid1 })).status === 400, 'esclarecimento só sobre resposta entregue, e sua');
    const antes = (await a.eu()).saldo.disponivel, es = await pedir(a, 'esclarecimento', { sobre: pid1 });
    ok(es.status === 200 && (await a.eu()).saldo.disponivel === antes && (await pedir(a, 'esclarecimento', { sobre: pid1 })).status === 409, 'esclarecimento é brinde, um por resposta');
    await t.tocar(DONO, 'resp:' + es.pid); await t.escrever(DONO, 'explico'); await t.tocar(DONO, 'publicar:' + es.pid);
    ok((await a.eu()).saldo.disponivel === antes, 'brinde publicado não cobra');
    const pd = await pedir(a, 'pdf', { sobre: pid1 }); ok(pd.status === 200 && (await a.eu()).saldo.disponivel === antes - 30, 'PDF completo tem preço próprio');
    await agir({ acao: 'recusar', id: pd.pid }); ok((await a.eu()).saldo.disponivel === antes, 'PDF recusado devolve');
    // responder citando o aviso
    const pc = (await pedir(a, 'iching')).pid; av = await t.escrever(DONO, 'resposta citada', { reply_to_message: { text: 'Pedido ' + pc.slice(0, 6) + ' de Noa', from: { id: 1, is_bot: true } } });
    ok(new RegExp('pedido ' + pc.slice(0, 6)).test(t.falas(av)), 'responder ao aviso do pedido também vale'); await t.tocar(DONO, 'descartar:' + pc);
    ok(!(await dono('GET', '')).pedidos.find((x) => x.id === pc).itens.length, 'apagar o rascunho');

    // ---- prazos
    t.passar(61 * 36e5); av = await t.novas(() => t.alarme()); ok(/prazo deste pedido está perto/.test(t.falas(av, DONO)), 'lembra antes do prazo');
    av = await t.novas(() => t.alarme()); ok(!av.length, 'lembra uma vez só');
    t.passar(12 * 36e5); av = await t.novas(() => t.alarme()); ok(/prazo deste pedido passou/.test(t.falas(av, DONO)), 'avisa quando o prazo passa');
    ok(guarda.alarme > Date.now(), 'o próximo alarme fica marcado');
    // ---- aviso ao cliente
    const cod = (await chamar('POST', '/api/telegram', {}, a.auth)).link.split('start=')[1];
    av = await t.escrever(888, '/start ' + cod); ok(/Aviso aqui/.test(t.falas(av, 888)) && (await a.eu()).telegram, 'o cliente liga os avisos pelo link da página');
    ok(!(await b.eu()).telegram, 'só o dele');
    await t.tocar(DONO, 'resp:' + pc); await t.escrever(DONO, 'resposta-secreta'); av = await t.tocar(DONO, 'publicar:' + pc);
    ok(/resposta chegou/.test(t.falas(av, 888)) && !/secreta/.test(t.falas(av, 888)), 'o cliente é avisado sem ver a resposta no Telegram');
    av = await t.escrever(888, '/saldo'); ok(!/créditos/.test(t.falas(av)), 'cliente não usa comando nenhum');
    t.passar(61000); await t.escrever(888, 'parar'); ok(!(await a.eu()).telegram, 'parar desliga');

    // ---- compra devolvida e validade
    const comprar = async (c) => { const id = selo.seloSorte(6); await chamar('PUT', '/api/compra/' + id, { pacote: 'p20', valor: 2000, creditos: 20 }, c.auth); await agir({ acao: 'aprovar', id }); return id; };
    const c1 = await comprar(b); await agir({ acao: 'devolverCompra', id: c1 }); await agir({ acao: 'devolverCompra', id: c1 }); await agir({ acao: 'aprovar', id: c1 });
    ok((await b.eu()).saldo.disponivel === 0 && (await dono('GET', '')).resumo.vendas === 0, 'devolver a compra tira os créditos uma vez, e ela não volta');
    await comprar(b); t.passar(100 * DIA); await comprar(b); const pv = (await pedir(b, 'pergunta')).pid;
    t.passar(81 * DIA);
    let e = await b.eu(); ok(e.saldo.disponivel === 20 && e.saldo.reservado === 20 && !e.extrato.some((x) => x.tipo === 'venceu'), 'gasta primeiro o que vence antes', e.saldo);
    await agir({ acao: 'recusar', id: pv }); ok((await b.eu()).saldo.disponivel === 40, 'devolvido volta com prazo novo');
    t.passar(100 * DIA); e = await b.eu(); ok(e.saldo.disponivel === 20 && e.extrato.filter((x) => x.tipo === 'venceu').length === 1, 'crédito vencido sai uma vez, com lançamento', e.saldo);
    ok((await dono('GET', '')).clientes.find((x) => x.id === b.id).saldo.disponivel === 20, 'o app mostra o mesmo saldo');
    await t.alarme(); ok(![...guarda.m.keys()].some((k) => k.startsWith('f:')) && guarda.m.get('cota') === 0 && (await chamar('GET', url, null, a.auth)).status === 410, 'arquivo fora do prazo é apagado e a página diz');
    await dono('PUT', '/config', { pausada: true, avisoPausa: 'Volto segunda.' }); ok(/Volto segunda/.test((await pedir(a, 'pergunta')).erro) && (await a.eu()).nome, 'em pausa não recebe pedido, mas a página abre');
    ok(!erros.length && !t.falhas.length, 'nenhum erro', [erros, t.falhas]);
    console.log('\n' + feitos + ' conferências, todas certas.');
  } finally { await nav.close(); t.fechar(); }
})().catch((e) => { console.log('FALHOU: ' + (e.stack || e)); process.exit(1); });
