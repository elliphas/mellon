// Teste da loja (servidor, página e bot): node tarot-acessivel/ferramentas/testar_loja.js [pasta para as fotos]
// Roda loja/loja.js no Node com armazenamento e Telegram de mentira, e as páginas no Chromium. Só dados inventados.
// Não substitui o teste na Cloudflare, no Telegram de verdade, no banco nem no aparelho.
const assert = require('assert'), path = require('path');
const { chromium } = require('playwright');
const { montar } = require('./loja_de_teste.js');
const { auditar, auditarDocumento } = require('../../_padroes/a11y/auditar.js');
const FOTOS = process.argv[2];
let feitos = 0;
const ok = (c, nome, extra) => { assert(c, nome + (extra === undefined ? '' : ': ' + JSON.stringify(extra))); feitos++; console.log('ok: ' + nome); };
const DONO = 501, OUTRO = 777, CLI = 888;

(async () => {
  const t = await montar(), { selo, chamar, tg, guarda } = t, nav = await chromium.launch();
  const chave = t.selo.seloSorte(32), par = await selo.seloPar(), dono = (m, c, b) => chamar(m, '/api/dono' + c, b, chave), agir = (o) => dono('POST', '/acao', o);
  const tudo = () => JSON.stringify([...guarda.m]);
  try {
    // ---- fechada
    let r = await chamar('GET', '/api/loja');
    ok(r.status === 200 && !r.pronta && !r.pacotes, 'sem dono, a loja diz que não está aberta');
    ok((await chamar('POST', '/api/cadastro', { nome: 'Teste', aceite: 5 })).status >= 400 && (await dono('GET', '')).status === 401, 'sem dono, ninguém cadastra nem manda');
    ok((await dono('POST', '/ativar', { prova: t.sha('anima-loja:outro'), pub: par.pub })).status === 403, 'sem o token do bot, não ativa');
    r = await dono('POST', '/ativar', { prova: t.sha('anima-loja:' + t.TOKEN), pub: par.pub });
    const wh = tg.chamadas.find((c) => c.metodo === 'setWebhook');
    ok(r.ok && r.bot === 'bot_inventado' && !r.aviso && wh.url === t.base + '/telegram' && wh.secret_token.length === 64, 'com o token, ativa e liga o bot com segredo', r);
    ok((await chamar('GET', '/api/dono', null, t.selo.seloSorte(32))).status === 401, 'outra chave não entra');
    // ---- vínculo do Telegram
    ok(!(await t.escrever(OUTRO, '/start dono_' + 'a'.repeat(32))).some((c) => /controla/.test(c.text)), 'código inventado não vincula');
    let cod = await dono('POST', '/codigo');
    t.passar(11 * 60000); await t.escrever(DONO, cod.comando);
    ok(!(await dono('GET', '')).telegram, 'código vencido não vincula');
    cod = await dono('POST', '/codigo');
    ok(/Esta conta controla/.test(t.falas(await t.escrever(DONO, cod.comando))) && (await dono('GET', '')).telegram, 'o código de uso único vincula a conta');
    await t.escrever(OUTRO, cod.comando);
    ok((await guarda.get('dono')).tg === DONO, 'o mesmo código não serve duas vezes');
    ok(await t.mandar({ message: { text: 'oi', chat: { id: DONO, type: 'private' }, from: { id: DONO } } }, { 'X-Telegram-Bot-Api-Secret-Token': 'errado' }) === 403, 'aviso sem o segredo é recusado');
    // ---- ajustes
    ok((await dono('PUT', '/config', { pacotes: [{ id: 'x', nome: 'P', creditos: -5, valor: 100 }] })).status === 400, 'pacote com número errado é recusado');
    r = await dono('PUT', '/config', { nome: 'Loja de Teste', pix: { chave: 'Teste@Exemplo.com', tipo: 'email', nome: 'Nome Inventado', cidade: 'Olinda' }, apresentacao: 'Oi <img src=x onerror=alert(1)>' });
    ok(r.ok && r.config.pix.chave === 'teste@exemplo.com', 'guarda os ajustes');
    r = await chamar('GET', '/api/loja');
    ok(r.aberta && r.pacotes.length === 2 && !JSON.stringify(r).includes('exemplo.com'), 'a página pública não mostra a chave Pix');

    // ---- a página: cadastro
    const ctx = await nav.newContext({ viewport: { width: 390, height: 844 }, locale: 'pt-BR', permissions: ['clipboard-read', 'clipboard-write'] });
    const p = await ctx.newPage(), erros = [];
    p.on('pageerror', (e) => erros.push(String(e))); p.on('console', (m) => { if (m.type() === 'error' && !/status of (4|5)/.test(m.text())) erros.push(m.text()); }); p.on('dialog', (d) => { erros.push('dialog'); d.dismiss(); });
    await p.addInitScript(() => { window.__ritmo = 400; });
    const foto = async (n) => { if (FOTOS) await p.screenshot({ path: path.join(FOTOS, n + '.jpg'), type: 'jpeg', quality: 60, fullPage: true }); };
    const a11y = async (rotulo) => { await p.evaluate(() => { document.querySelector('main').id = 'principal'; }); const a = await p.evaluate('(() => {' + auditar.toString() + '\n' + auditarDocumento.toString() + ';return { t: auditar("principal"), d: auditarDocumento() }; })()'); ok(!a.t.falhas.length && !a.d.length, 'acessibilidade: ' + rotulo, [a.t.falhas, a.d]); };
    const falou = async (re) => { await p.waitForFunction((s) => new RegExp(s).test(document.getElementById('fala').textContent + document.getElementById('alerta').textContent), re.source, { timeout: 8000 }).catch(async () => { throw new Error('não falou ' + re + ': ' + await p.evaluate(() => document.getElementById('fala').textContent + '|' + document.getElementById('alerta').textContent + '|' + document.getElementById('faixa').textContent)); }); };
    await p.goto(t.base + '/'); await p.waitForSelector('#corpo:not([hidden])');
    ok(await p.evaluate(() => document.querySelectorAll('main img:not([hidden]), #apresentacao *').length === 0 && document.getElementById('apresentacao').textContent.includes('<img')), 'texto com HTML aparece como texto');
    await a11y('página da loja'); await foto('1-loja');
    await p.click('#c-criar'); await falou(/Escreva o seu nome/);
    await p.fill('#c-nome', 'William Inventado'); await p.click('#c-criar'); await falou(/data de nascimento com dia, mês e ano/); ok(await p.evaluate(() => document.activeElement.id === 'c-data' && document.activeElement.getAttribute('aria-invalid') === 'true'), 'sem a data, diz o que falta e leva ao campo');
    await p.fill('#c-data', '25/03/1990'); await p.fill('#c-lugar', 'lugar-secreto'); await p.fill('#c-hora', '99:99'); await p.click('#c-criar'); await falou(/Não entendi a hora/); await p.fill('#c-hora', '1430');
    await p.click('#c-criar'); await falou(/concorda/);
    ok(await p.evaluate(() => document.activeElement.id === 'c-aceite'), 'sem o aceite não cadastra, e o foco vai para a caixa');
    await p.fill('#c-contato', 'contato-secreto'); await p.check('#c-aceite');
    let av = await t.novas(async () => { await p.click('#c-criar'); await p.waitForSelector('#pronta:not([hidden])'); await t.quieto(); });
    const link = await p.inputValue('#p-link'), segredo = link.split('#')[1];
    ok(/Cadastro novo: William Inventado/.test(t.falas(av, DONO)) && await p.evaluate(() => document.activeElement.id === 't-pronta'), 'cadastro cria o link e avisa quem atende');
    await a11y('página pronta'); await foto('2-pronta');
    ok(!tudo().includes(segredo) && !tudo().includes('contato-secreto') && !/lugar-secreto|1990-03-25/.test(tudo()), 'o servidor não guarda o segredo do link nem lê o contato e o nascimento');
    let painel = await dono('GET', ''); const cli = painel.clientes[0], cid = cli.id;
    ok((await selo.seloAbrir(par.priv, cli.paraDono)).contato === 'contato-secreto', 'quem atende lê o contato');
    ok(JSON.stringify((await selo.seloAbrir(par.priv, cli.paraDono)).nascimento) === JSON.stringify({ nome: 'William Inventado', data: '1990-03-25', hora: '14:30', lugar: 'lugar-secreto' }), 'e o nome completo, a data, a hora e a cidade');

    // ---- compra
    await p.click('#p-abrir'); await p.waitForSelector('#corpo:not([hidden])');
    ok(/0\s+créditos disponíveis/.test(await p.innerText('#saldo')), 'a página de consulente abre com saldo zero');
    await a11y('página de consulente vazia');
    await p.click('text=Comprar Pacote de 100'); await falou(/Compra aberta/);
    const pix = await p.inputValue('textarea.codigo');
    ok(/teste@exemplo\.com/.test(pix) && /5406100\.00/.test(pix) && /LOJA/.test(pix), 'o Pix copia e cola sai com chave, valor e código', pix);
    await p.click('text=Copiar o código Pix'); ok(await p.evaluate(() => navigator.clipboard.readText()) === pix, 'copia o código');
    await a11y('compra aberta'); await foto('3-compra');
    av = await t.novas(async () => { await p.click('text=Já paguei'); await falou(/processamento/); await t.quieto(); });
    const compra = (await dono('GET', '')).compras[0], bt = t.botoes(av).map((b) => b.text);
    ok(av.filter((c) => c.metodo === 'sendMessage').length === 1 && /William Inventado/.test(t.falas(av)) && /R\$ 100,00/.test(t.falas(av)) && bt.join() === 'Recebi,Não recebi,Ver depois', 'o bot avisa com os três botões', t.falas(av));
    ok(!/exemplo\.com|contato/.test(t.falas(av)) && /Processando/.test(await p.innerText('#compras')), 'aviso sem dados a mais; a página diz processando');
    const cliAuth = (await selo.seloLink(segredo)).auth, eu = () => chamar('GET', '/api/eu', null, cliAuth);
    av = await t.novas(async () => { await chamar('POST', '/api/compra/' + compra.id + '/paguei', {}, cliAuth); });
    ok(!av.length, 'tocar em Já paguei de novo não avisa duas vezes');
    await t.tocar(OUTRO, 'aprovar:' + compra.id);
    ok((await eu()).saldo.disponivel === 0, 'outra conta do Telegram não aprova');
    ok(/Lembro você/.test(t.falas(await t.tocar(DONO, 'depois:' + compra.id))), 'ver depois');
    av = await t.tocar(DONO, 'negar:' + compra.id);
    ok(/não recebido/.test(t.falas(av)) && (await eu()).compras[0].estado === 'negado', 'não recebi aparece para consulente');
    await chamar('POST', '/api/compra/' + compra.id + '/paguei', {}, cliAuth);
    // toques e avisos repetidos ao mesmo tempo
    const antes = tg.chamadas.length; await Promise.all([t.tocar(DONO, 'aprovar:' + compra.id, '', 5001), t.tocar(DONO, 'aprovar:' + compra.id, '', 5001), t.tocar(DONO, 'aprovar:' + compra.id, '', 5002), agir({ acao: 'aprovar', id: compra.id })]);
    r = await eu();
    ok(r.saldo.disponivel === 100 && r.extrato.length === 1 && tg.chamadas.length > antes, 'aprovar quatro vezes ao mesmo tempo credita uma vez só', r.saldo);
    ok((await agir({ acao: 'negar', id: compra.id })).status === 409, 'aprovada não vira negada');
    await p.waitForFunction(() => /100/.test(document.getElementById('saldo').textContent)); ok(true, 'a página mostra o saldo sem recarregar');

    // ---- pergunta
    const texto1 = 'pergunta-secreta <b>oi</b>';
    await p.selectOption('#f-servico', 'pergunta'); await p.click('#f-mandar'); await falou(/Escreva a sua pergunta/);
    await p.fill('#f-pergunta', texto1);
    av = await t.novas(async () => { await p.click('#f-mandar'); await falou(/Pedido mandado/); await t.quieto(); });
    ok(/Uma pergunta/.test(t.falas(av)) && !/secreta/.test(t.falas(av)) && !tudo().includes('secreta'), 'a pergunta não vai ao Telegram nem fica legível no servidor', t.falas(av));
    r = await eu(); const ped = r.pedidos[0];
    ok(r.saldo.disponivel === 80 && r.saldo.reservado === 20, 'os créditos ficam reservados', r.saldo);
    painel = await dono('GET', '');
    ok((await selo.seloAbrir(par.priv, painel.pedidos[0].cif)).pergunta === texto1, 'o app de quem atende abre a pergunta');
    const corpoP = { servico: 'pergunta', preco: 20, dono: par.pub, cif: ped.copia, copia: ped.copia };
    await Promise.all([1, 2, 3].map(() => chamar('PUT', '/api/pedido/' + ped.id, corpoP, cliAuth)));
    ok((await eu()).saldo.reservado === 20, 'mandar o mesmo pedido de novo não cobra de novo');
    ok((await chamar('PUT', '/api/pedido/' + selo.seloSorte(6), Object.assign({}, corpoP, { preco: 1 }), cliAuth)).status === 409, 'preço mudado na página é recusado');
    ok((await chamar('PUT', '/api/pedido/' + selo.seloSorte(6), Object.assign({}, corpoP, { servico: 'sinastria', preco: 100 }), cliAuth)).status === 402, 'sem saldo não passa');
    // recusar, com motivo, pelo bot
    av = await t.tocar(DONO, 'recusar:' + ped.id); ok(/Escreva o motivo/.test(t.falas(av)), 'recusar pergunta o motivo');
    av = await t.escrever(DONO, 'motivo-secreto'); ok(/recusado/.test(t.falas(av)) && !tudo().includes('motivo-secreto'), 'recusa com motivo, guardado fechado');
    await t.tocar(DONO, 'recusarja:' + ped.id);
    r = await eu(); ok(r.saldo.disponivel === 100 && r.saldo.reservado === 0 && r.extrato.length === 3, 'recusar devolve uma vez só', r.saldo);
    ok((await t.tocar(DONO, 'publicar:' + ped.id)).length && (await eu()).saldo.disponivel === 100, 'publicar pedido recusado não cobra');
    await p.waitForFunction(() => /motivo-secreto/.test(document.getElementById('pedidos').textContent)); ok(true, 'o cliente lê o motivo');
    // responder por texto, pelo bot
    await p.fill('#f-pergunta', 'segunda'); await p.click('#f-mandar'); await falou(/Pedido mandado/);
    const ped2 = (await eu()).pedidos[0].id;
    await t.tocar(DONO, 'aceitar:' + ped2); await t.tocar(DONO, 'resp:' + ped2);
    av = await t.escrever(DONO, 'resposta-secreta com <script>alert(1)</script>');
    r = await eu(); ok(/Rascunho/.test(t.falas(av)) && !r.pedidos[0].itens.length && r.saldo.reservado === 20 && !tudo().includes('resposta-secreta'), 'o rascunho não aparece, não cobra e fica fechado');
    await Promise.all([t.tocar(DONO, 'publicar:' + ped2), t.tocar(DONO, 'publicar:' + ped2), agir({ acao: 'publicar', id: ped2 })]);
    r = await eu(); ok(r.saldo.disponivel === 80 && r.saldo.reservado === 0 && r.extrato.filter((x) => x.tipo === 'gasto').length === 1, 'publicar gasta uma vez só', r.saldo);
    await p.waitForFunction(() => /resposta-secreta com <script>/.test(document.getElementById('pedidos').textContent)); ok(!erros.length, 'a resposta aparece como texto', erros);
    // responder pelo app, já fechado
    await agir({ acao: 'responder', id: ped2, item: selo.seloSorte(6), selo: await selo.seloFechar(painel.clientes[0].pub, { texto: 'complemento do app' }) }); await agir({ acao: 'publicar', id: ped2 });
    r = await eu(); ok(r.pedidos[0].itens.length === 2 && r.saldo.disponivel === 80, 'complemento publicado não cobra');
    // desistir
    await p.selectOption('#f-servico', 'pergunta'); await p.fill('#f-pergunta', 'terceira'); await p.click('#f-mandar'); await falou(/Pedido mandado/);
    await p.click('text=Desistir deste pedido'); await falou(/Pedido desfeito/);
    ok((await eu()).saldo.disponivel === 80, 'desistir devolve');
    await a11y('página de consulente com respostas'); await foto('4-cliente');
    const soma = (await eu()).extrato.reduce((s, x) => [s[0] + x.d, s[1] + x.r], [0, 0]); ok(soma[0] === 80 && soma[1] === 0, 'o saldo é a soma do extrato');

    // ---- isolamento
    const b = await selo.seloCliente('Outra Pessoa', '', par.pub); await chamar('POST', '/api/cadastro', Object.assign({ aceite: 5 }, b.corpo));
    const bAuth = b.corpo.auth;
    for (const [m, c] of [['POST', '/api/pedido/' + ped2 + '/cancelar'], ['POST', '/api/compra/' + compra.id + '/paguei'], ['PUT', '/api/pedido/' + ped2], ['PUT', '/api/compra/' + compra.id]]) ok([404, 409].includes((await chamar(m, c, {}, bAuth)).status), 'cliente não mexe no que é de outro: ' + m + ' ' + c.split('/')[2]);
    ok(!(await chamar('GET', '/api/eu', null, bAuth)).pedidos.length && (await chamar('GET', '/api/dono', null, bAuth)).status === 401, 'cliente não vê os outros nem vira dono');
    ok((await chamar('POST', '/api/cadastro', {}, '', { Origin: 'https://outro.exemplo' })).status === 403, 'site de fora não chama a loja');
    for (const n of ['http://golpe.com', 'Clique golpe.com', 'x', 'A<b>', '12345']) assert((await chamar('POST', '/api/cadastro', Object.assign({ aceite: 5 }, (await selo.seloCliente('Teste', '', par.pub)).corpo, { nome: n }))).status === 400, n);
    ok(true, 'nome com endereço ou símbolo é recusado');
    ok((await chamar('POST', '/api/cadastro', { nome: 'x'.repeat(70000) })).status === 413, 'corpo grande demais é recusado');
    let barrou = 0; for (let i = 0; i < 6; i++) if ((await chamar('POST', '/api/cadastro', Object.assign({ aceite: 5 }, (await selo.seloCliente('Mais Gente', '', par.pub)).corpo))).status === 429) barrou++;
    ok(barrou > 0, 'muitos cadastros do mesmo lugar são barrados');

    // ---- link trocado, revogado e novo
    const tudoNaTela = () => p.evaluate(() => document.body.innerText + [...document.querySelectorAll('input,textarea')].map((x) => x.value).join(' ')), dobraConta = '[aria-controls=conta-caixa]';
    ok(!(await p.isVisible('#k-trocar')) && await p.getAttribute(dobraConta, 'aria-expanded') === 'false', 'Minha conta vem recolhida');
    await p.click(dobraConta); const seg0 = (await p.evaluate(() => location.hash)).slice(1);
    ok(await p.isVisible('#k-trocar') && !(await p.isVisible('#k-link')) && !(await tudoNaTela()).includes(seg0), 'aberta, o link secreto não está em lugar nenhum da tela');
    await a11y('minha conta aberta'); await p.click('#k-mostrar'); ok((await p.inputValue('#k-link')).endsWith('#' + seg0) && await p.getAttribute('#k-mostrar', 'aria-expanded') === 'true', 'Mostrar o meu link mostra');
    await a11y('link à mostra'); await p.click('#k-mostrar'); ok(!(await tudoNaTela()).includes(seg0), 'e esconde de novo');
    await p.click('#k-trocar'); await falou(/Link trocado/); ok(!(await p.isVisible('#k-link')) && await p.evaluate(() => document.activeElement.id) === 'k-copiar', 'trocar não mostra o link, e o foco vai para Copiar');
    await p.click('#k-mostrar'); const novoLink = await p.inputValue('#k-link'), auth2 = (await selo.seloLink(novoLink.split('#')[1])).auth;
    ok((await eu()).status === 401 && (await chamar('GET', '/api/eu', null, auth2)).saldo.disponivel === 80, 'o link antigo para, o novo abre com o mesmo saldo');
    await agir({ acao: 'revogar', cliente: cid }); ok((await chamar('GET', '/api/eu', null, auth2)).status === 401, 'revogar fecha o link');
    const daGente = await selo.seloAbrir(par.priv, (await dono('GET', '')).clientes.find((c) => c.id === cid).paraDono), tr = await selo.seloTrocar(daGente.priv);
    await agir({ acao: 'trocarLink', cliente: cid, corpo: tr.corpo });
    await p.goto('about:blank'); await p.goto(t.base + '/c#' + tr.segredo); await p.waitForFunction(() => /resposta-secreta/.test(document.getElementById('pedidos').textContent)); ok(true, 'com o link novo feito pelo app, as respostas antigas abrem');
    await p.goto('about:blank'); await p.goto(t.base + '/c#' + 'a'.repeat(48)); await p.waitForSelector('#fechada:not([hidden])'); await a11y('link que não abre');
    // ---- app em outro aparelho: a página fecha de novo para a chave nova
    const par2 = await selo.seloPar(), chave2 = selo.seloSorte(32);
    r = await chamar('POST', '/api/dono/ativar', { prova: t.sha('anima-loja:' + t.TOKEN), pub: par2.pub }, chave2);
    ok(r.havia && (await dono('GET', '')).status === 401, 'ativar em outro aparelho tira o antigo');
    await p.goto('about:blank'); await p.goto(t.base + '/c#' + tr.segredo); await p.waitForSelector('#corpo:not([hidden])'); await p.waitForTimeout(300); await t.quieto();
    const cn = (await chamar('GET', '/api/dono', null, chave2)).clientes.find((c) => c.id === cid);
    ok(cn.minha && (await selo.seloAbrir(par2.priv, cn.paraDono)).contato === 'contato-secreto' && (await selo.seloAbrir(par2.priv, cn.paraDono)).nascimento.lugar === 'lugar-secreto', 'quando o cliente abre a página, a chave nova passa a ler');
    // ---- Telegram fora do ar
    tg.fora = true; await chamar('PUT', '/api/compra/' + selo.seloSorte(6), { pacote: 'p20', valor: 2000, creditos: 20 }, tr.corpo.auth); const c2 = (await chamar('GET', '/api/eu', null, tr.corpo.auth)).compras[0].id;
    await chamar('POST', '/api/compra/' + c2 + '/paguei', {}, tr.corpo.auth); tg.fora = false; t.passar(120000);
    av = await t.novas(() => t.alarme()); ok(/R\$ 20,00/.test(t.falas(av, DONO)) && av.filter((c) => /R\$ 20,00/.test(c.text || '')).length === 1, 'com o Telegram fora do ar, o aviso sai depois, uma vez');
    // ---- apagar os dados
    await p.click('[aria-controls=conta-caixa]'); await p.click('#d-apagar'); await p.fill('#d-campo', 'apagar'); await foto('5-conta');
    av = await t.novas(async () => { await p.click('#d-sim'); await p.waitForFunction(() => document.getElementById('nome').textContent === 'Tudo apagado'); await t.quieto(); });
    ok(![...guarda.m].some(([k, v]) => k.includes(cid) || (!k.startsWith('av') && JSON.stringify(v).includes('William'))) && /apagou os próprios dados/.test(t.falas(av)), 'apagar some com tudo daquela pessoa e avisa', [...guarda.m.keys()]);
    r = await chamar('GET', '/api/dono', null, chave2); ok(r.resumo.vendas === 1 && r.resumo.total === 10000 && r.resumo.entregues === 1, 'fica só a venda, sem nome');
    ok(!tudo().includes(t.TOKEN) && !JSON.stringify(tg.chamadas).includes(t.TOKEN), 'o token do bot não aparece em lugar nenhum');
    ok(!erros.length && !t.falhas.length, 'nenhum erro no navegador nem no servidor', [erros, t.falhas]);
    console.log('\n' + feitos + ' conferências, todas certas.');
  } finally { await nav.close(); t.fechar(); }
})().catch((e) => { console.log('FALHOU: ' + (e.stack || e)); process.exit(1); });
