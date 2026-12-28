// Teste do canal de relato de problemas: node tarot-acessivel/ferramentas/testar_loja_relatos.js [pasta para as fotos]
// Servidor e Telegram de mentira, dados inventados. Não substitui a Cloudflare, a Muse, o aparelho nem o leitor de tela.
const assert = require('assert'), path = require('path');
const { chromium } = require('playwright');
const { montar, WEB } = require('./loja_de_teste.js');
const { servir, auditar } = require('../../_padroes/a11y/auditar.js');
let feitos = 0;
const ok = (c, nome, extra) => { assert(c, nome + (extra === undefined ? '' : ': ' + JSON.stringify(extra))); feitos++; console.log('ok: ' + nome); };
const NOVOS = '/api/ponte/relatos/novos', TRIAR = '/api/ponte/relatos/triar', DIA = 86400000;

(async () => {
  const t = await montar(), { selo, chamar, guarda } = t, srv = await servir(WEB), nav = await chromium.launch();
  try {
    const app = selo.seloSorte(32), par = await selo.seloPar(), dono = (m, c, b, k) => chamar(m, '/api/dono' + c, b, k || app), agir = (o) => dono('POST', '/acao', o);
    await dono('POST', '/ativar', { prova: t.sha('anima-loja:' + t.TOKEN), pub: par.pub }); await dono('PUT', '/config', { pix: { chave: 'teste@exemplo.com', tipo: 'email', nome: 'Pessoa Teste', cidade: 'Olinda' } });
    const cod = await dono('POST', '/codigo'); await t.escrever(77, cod.comando);
    const pub = await chamar('GET', '/api/loja'), cliente = async (nome) => { const c = await selo.seloCliente(nome, 'contato-secreto', pub.dono), r = await chamar('POST', '/api/cadastro', Object.assign({ aceite: 5 }, c.corpo), null, { 'cf-connecting-ip': nome }); assert(r.status === 200, r.erro); return { id: (await dono('GET', '')).clientes.find((x) => x.nome === nome).id, segredo: c.segredo, pub: c.corpo.pub, auth: (await selo.seloLink(c.segredo)).auth }; };
    const iris = await cliente('Íris Inventada'), noa = await cliente('Noa Inventade');
    const eu = (c) => chamar('GET', '/api/eu', null, c.auth), corpo = async (c, texto, area, mais) => { const e = await eu(c), o = { texto }; return Object.assign({ area, dono: e.loja.dono, triagem: e.triagem || undefined, cif: await selo.seloFechar(e.loja.dono, o), copia: await selo.seloFechar(c.pub, o), paraIa: e.triagem ? await selo.seloFechar(e.triagem, o) : undefined }, mais); };
    const relata = async (c, texto, area, mais, id) => chamar('PUT', '/api/relato/' + (id || selo.seloSorte(6)), await corpo(c, texto, area, mais), c.auth), guardado = (n) => [...guarda.m].filter(([k]) => k.startsWith('r:')).map(([, v]) => v).find((v) => v.numero === n);

    // ---- sem triagem
    const id1 = selo.seloSorte(6); let r = await relata(iris, 'texto-secreto um', 'outro', {}, id1); ok(r.status === 200 && r.numero === 1, 'relato entra e ganha número', r);
    r = await relata(iris, 'texto-secreto um', 'outro', {}, id1); ok(r.numero === 1 && (await eu(iris)).relatos.length === 1, 'mandar de novo não duplica');
    ok(!(await eu(noa)).relatos.length, 'outra pessoa não vê');
    let pn = await dono('GET', ''), d = pn.relatos[0]; ok(d.numero === 1 && d.ia === '' && (await selo.seloAbrir(par.priv, d.cif)).texto === 'texto-secreto um', 'quem atende lê com a própria chave');
    ok((await relata(iris, 'x', 'inventada')).status === 400 && (await relata(iris, 'x', '__proto__')).status === 400 && (await relata(iris, 'x', 'pedido', { pedido: selo.seloSorte(6) })).status === 404 && (await relata(iris, 'x', 'outro', { dono: 'velho' })).status === 409, 'área, pedido e chave errados são recusados');
    ok((await chamar('PUT', '/api/relato/' + selo.seloSorte(6), await corpo(iris, 'x', 'outro'), 'a'.repeat(64))).status === 401, 'sem o link, não relata');

    // ---- aviso urgente
    let l = await t.novas(() => relata(noa, 'paguei e texto-secreto', 'pagamento')), f = t.falas(l, 77); ok(/Relato urgente, número 2\. Área: Pagamento/.test(f) && !/secreto|Noa/.test(f), 'pagamento avisa quem atende na hora, sem nome e sem texto', f);
    l = await t.novas(() => relata(noa, 'cor feia', 'imagens')); ok(!t.falas(l), 'o que não é urgente não toca o Telegram');

    // ---- permissão própria
    let vez = 0; const muse = (c, k, m, b) => chamar(m || 'GET', c, b, k, { 'cf-connecting-ip': '10.9.0.' + (vez++ & 255) }), museSelo = await selo.seloPar(), nova = () => 'ponte_' + selo.seloSorte(32);
    const b64 = (hex) => Buffer.from(hex, 'hex').toString('base64'), cifrar = new Function(require('fs').readFileSync(path.join(WEB, 'cofre-cripto.js'), 'utf8').replace("'use strict';", '') + 'return cofreCifrar;')();
    const por = async (k, p) => dono('POST', '/ponte', Object.assign({ fazer: 'chave', resumo: t.sha('loja-ponte:' + k) }, p ? { pub: p.pub, priv: await cifrar(b64(t.sha('loja-ponte-selo:' + k)), p.priv) } : {})), areas = (a) => dono('POST', '/ponte', { fazer: 'areas', areas: a });
    const k0 = nova(); await por(k0); ok((await areas(['gestao', 'relatos'])).status === 409, 'chave antiga, sem par, não liga os relatos');
    const k1 = nova(); let v = await por(k1, museSelo); ok(v.relatos && v.areas.join() === 'gestao', 'chave nova nasce sem a permissão dos relatos', v);
    ok((await muse(NOVOS, k1)).status === 403 && (await muse(TRIAR, k1, 'POST', { numeros: [1] })).status === 403 && !(await eu(iris)).triagem, 'desligada de fábrica: não lê, não tria, e a página não fala da Muse');
    await areas(['relatos']); ok((await muse('/api/ponte/gestao/resumo', k1)).status === 403 && (await muse('/api/ponte', k1)).rotas.join() === NOVOS + ',' + TRIAR, 'cada permissão é uma: só relatos não abre os números');
    r = await muse(NOVOS, k1); ok(r.status === 200 && !r.relatos.length, 'relato de antes da permissão nunca vai', r);

    // ---- o que a Muse lê
    const s = pub.servicos.find((x) => x.id === 'pergunta'); await agir({ acao: 'ajuste', cliente: iris.id, creditos: 100, motivo: 'x', ref: selo.seloSorte(6) });
    const pid = selo.seloSorte(6), o = { pergunta: 'pergunta-secreta' }; assert((await chamar('PUT', '/api/pedido/' + pid, { dono: pub.dono, servico: s.id, preco: s.preco, cif: await selo.seloFechar(pub.dono, o), copia: await selo.seloFechar(iris.pub, o) }, iris.auth)).status === 200);
    const longo = 'Sou a Iris INVENTADA, fone (81) 99999-1234, mail iris@exemplo.com, @iris_x, nasci 25/03/1990 ou 25 de março de 1990, paguei R$ 45,00, código ' + pid + ', link https://x.dev/c#' + iris.segredo + ' e loja.com.br/c. Às 14:30 o botão 3 da página não abriu.';
    r = await relata(iris, longo, 'resposta', { pedido: pid }); ok(r.numero === 4 && guardado(4).ia, 'com a triagem ligada, o relato também vai fechado para a ponte');
    ok(!JSON.stringify([...guarda.m]).includes('99999-1234') && !JSON.stringify([...guarda.m]).includes('texto-secreto') && !JSON.stringify([...guarda.m]).includes(museSelo.priv) && !JSON.stringify([...guarda.m]).includes(k1), 'no servidor nada fica legível: nem relato, nem a chave que o abre');
    r = await muse(NOVOS, k1); const x = r.relatos[0]; ok(r.relatos.length === 1 && Object.keys(x).sort().join() === 'area,data,numero,tela,texto,urgente' && x.area === 'resposta' && x.tela === 'pedido' && x.urgente === true && x.numero === 4, 'vêm só número, data, área, tela, urgência e texto', x);
    const vazou = ['99999', 'exemplo', 'iris', 'Íris', 'INVENTADA', '1990', 'março', '45,00', pid, iris.segredo, iris.id, 'http', 'loja.com'].filter((y) => JSON.stringify(r).includes(y)); ok(!vazou.length && /Às 14:30 o botão 3 da página não abriu\./.test(x.texto), 'contato, nome, data, valor, código e link saem tapados, e o problema fica', [vazou, x.texto]);
    ok((await muse(NOVOS, k1, 'POST', {})).status === 405 && (await muse(TRIAR, k1)).status === 405, 'cada rota só aceita o seu método');
    for (const b of [{}, { numeros: [] }, { numeros: ['4'] }, { numeros: [1.5] }]) ok((await muse(TRIAR, k1, 'POST', b)).status === 400, 'triar mal formado é recusado: ' + JSON.stringify(b));
    r = await muse(TRIAR, k1, 'POST', { numeros: [4, 1, 999] }); ok(r.triados.join() === '4' && r.sem_mudanca.join() === '1,999' && guardado(1).estado === 'novo', 'marca só o que ela podia ler', r);
    ok(!(await muse(NOVOS, k1)).relatos.length && !guardado(4).paraIa && guardado(4).estado === 'triado' && (await muse(TRIAR, k1, 'POST', { numeros: [4] })).sem_mudanca.join() === '4', 'triado sai da fila e a cópia dela é apagada');
    const reg = (await dono('GET', '/ponte')).registro; ok(['ler os relatos novos', 'marcar relatos como triados'].every((a) => reg.some((y) => y.acao === a && y.resultado === 'atendida')) && !/botão|secret/.test(JSON.stringify(reg)), 'as chamadas entram no registro, sem conteúdo');

    // ---- trocar, desligar, revogar
    await relata(noa, 'novo relato', 'creditos'); const k2 = nova(); await por(k2, museSelo); ok((await muse(NOVOS, k1)).status === 401 && (await muse(NOVOS, k2)).relatos[0].texto === 'novo relato', 'trocar a chave mantém os relatos à espera');
    await areas([]); ok((await muse(NOVOS, k2)).status === 403 && !(await eu(noa)).triagem, 'tirar a permissão fecha na hora'); await areas(['relatos']);
    r = await corpo(noa, 'mandado com aviso', 'outro'); await areas([]); await chamar('PUT', '/api/relato/' + selo.seloSorte(6), r, noa.auth); ok(!guardado(6).ia, 'desligou antes de chegar: não vai para a Muse'); await areas(['relatos']);
    ok((await agir({ acao: 'relato', numero: 5, estado: 'triado' })).status === 400 && (await agir({ acao: 'relato', numero: 5, estado: 'resolvido' })).status === 200 && !(await muse(NOVOS, k2)).relatos.length && (await eu(noa)).relatos.find((y) => y.numero === 5).estado === 'resolvido', 'quem atende muda a situação, a pessoa vê, e encerrado não vai');
    r = await relata(noa, 'quinto', 'outro'); ok(r.status === 200, 'cinco relatos por dia'); r = await relata(noa, 'sexto', 'outro'); ok(r.status === 429 && /texto continua aqui/.test(r.erro), 'o sexto espera, com o motivo', r); t.passar(DIA + 1000); ok((await relata(noa, 'sexto', 'outro')).status === 200, 'no outro dia, pode');
    ok(guardado(8).paraIa, 'há relato à espera'); await dono('POST', '/ponte', { fazer: 'revogar' }); ok(![...guarda.m].some(([, y]) => y && y.paraIa) && !guarda.m.get('ponte').priv && (await muse(NOVOS, k2)).status === 401, 'revogar apaga o que estava fechado para a Muse');
    t.passar(61000); const k3 = nova(); await por(k3, museSelo); await areas(['relatos']); let cods = []; for (let i = 0; i < 31; i++) cods.push((await muse(NOVOS, k3)).status); ok(cods[29] === 200 && cods[30] === 429, 'vale o limite por minuto da ponte'); t.passar(61000);

    // ---- outro aparelho e apagar
    const kc = selo.seloSorte(32), daCaixa = (p) => ({ acao: 'caixaMuse', resumo: t.sha('loja-caixa:' + kc), areas: ['relatos', 'gestao'], pub: p.pub, priv: 'x'.repeat(60) });
    r = await agir(daCaixa(await selo.seloPar())); ok(r.status === 409 && /outra chave/.test(r.erro), 'a caixa da Muse no conector não troca o par da ponte por engano', r); ok((await agir(daCaixa(museSelo))).status === 200 && (await muse('/api/caixa/gestao/resumo', kc)).status === 200, 'com o mesmo par, a caixa entra');
    const par2 = await selo.seloPar(), app2 = selo.seloSorte(32); await dono('POST', '/ativar', { prova: t.sha('anima-loja:' + t.TOKEN), pub: par2.pub }, app2); ok((await muse(NOVOS, k3)).status === 401 && (await dono('GET', '', null, app2)).relatos.every((y) => !y.minha), 'em outro aparelho, a chave da Muse cai'); ok(!guarda.m.get('caixaMuse') && (await muse('/api/caixa/gestao/resumo', kc)).status === 401, 'e a permissão da caixa também');

    // ---- a página
    const ctx = await nav.newContext({ viewport: { width: 390, height: 844 }, locale: 'pt-BR' }), p = await ctx.newPage(), erros = []; p.on('pageerror', (e) => erros.push(String(e)));
    const foto = async (g, n, sel) => { if (process.argv[2]) { if (sel) await g.locator(sel).screenshot({ path: path.join(process.argv[2], n + '.jpg'), type: 'jpeg', quality: 75 }); else await g.screenshot({ path: path.join(process.argv[2], n + '.jpg'), type: 'jpeg', quality: 70, fullPage: true }); } };
    const a11y = async (g, id, n) => { const y = await g.evaluate('(() => {' + auditar.toString() + ';return auditar("' + id + '"); })()'); ok(!y.falhas.length, 'acessível: ' + n, y.falhas); }, foco = (g) => g.evaluate(() => document.activeElement.id), erro = (g) => g.waitForFunction(() => document.getElementById('rl-erro').textContent);
    await p.goto(t.base + '/c#' + iris.segredo); await p.waitForSelector('#corpo:not([hidden])'); await p.waitForTimeout(500);
    const resselados = (await dono('GET', '', null, app2)).relatos.filter((y) => y.cid === iris.id); ok(resselados.every((y) => y.minha) && (await selo.seloAbrir(par2.priv, resselados.find((y) => y.numero === 1).cif)).texto === 'texto-secreto um', 'abrir a página devolve os relatos ao aparelho novo');
    await p.click('#rl-abrir'); ok(await p.getAttribute('#rl-abrir', 'aria-expanded') === 'true' && /só quem atende vai ler/.test(await p.innerText('#rl-aviso')) && !/Muse/.test(await p.innerText('#rl-aviso')), 'sem triagem, o aviso diz que só quem atende lê');
    await p.click('#rl-mandar'); await erro(p); ok(await foco(p) === 'rl-texto' && await p.getAttribute('#rl-texto', 'aria-invalid') === 'true', 'só a descrição é obrigatória, e o foco volta a ela');
    await p.locator('button', { hasText: 'Algo deu errado neste pedido?' }).first().click(); await p.waitForTimeout(200); ok(await foco(p) === 'rl-texto' && /Sobre o pedido Uma pergunta/.test(await p.innerText('#rl-sobre')) && await p.inputValue('#rl-area') === 'pedido', 'do pedido, já vem ligado a ele'); await p.fill('#rl-texto', 'O botão sumiu.'); await foto(p, 'relato-pagina', '#s-relato');
    await ctx.setOffline(true); await p.click('#rl-mandar'); await erro(p); ok(await p.inputValue('#rl-texto') === 'O botão sumiu.' && /Sem internet.*texto continua aqui/.test(await p.innerText('#rl-erro')), 'sem internet: diz o motivo e guarda o texto'); await ctx.setOffline(false);
    const k4 = nova(); assert((await dono('POST', '/ponte', { fazer: 'chave', resumo: t.sha('loja-ponte:' + k4), pub: museSelo.pub, priv: await cifrar(b64(t.sha('loja-ponte-selo:' + k4)), museSelo.priv) }, app2)).chave); await dono('POST', '/ponte', { fazer: 'areas', areas: ['relatos'] }, app2);
    const antes = (await eu(iris)).relatos.length; await p.click('#rl-mandar'); await p.waitForFunction(() => /Muse, uma inteligência artificial da empresa Meta/.test(document.getElementById('rl-aviso').textContent)); await p.waitForTimeout(400); ok((await eu(iris)).relatos.length === antes && await p.inputValue('#rl-texto') === 'O botão sumiu.', 'mudou quem lê: avisa e não manda sem novo toque');
    await a11y(p, 's-relato', 'formulário'); await foto(p, 'relato-pagina-muse', '#s-relato');
    await p.click('#rl-mandar'); await p.waitForFunction(() => /Relato enviado/.test(document.getElementById('faixa').textContent)); ok(await p.inputValue('#rl-texto') === '' && await foco(p) === 'rl-abrir' && /O botão sumiu/.test(await p.innerText('#rl-lista')), 'enviado: confirma, limpa e mostra na lista');
    r = await muse(NOVOS, k4); ok(r.relatos.length === 1 && r.relatos[0].texto === 'O botão sumiu.' && r.relatos[0].tela === 'pedido', 'a página e a ponte combinam', r);
    await p.locator('button[aria-controls=privacidade2], button[aria-controls=regras-caixa]').first().click(); ok(/Muse, da empresa Meta/.test(await p.innerText('#privacidade2')), 'o texto de privacidade fala da triagem');

    // ---- o app
    const c2 = await nav.newContext({ viewport: { width: 390, height: 844 }, locale: 'pt-BR' }), g = await c2.newPage(); g.on('pageerror', (e) => erros.push(String(e))); await g.addInitScript((u) => { window.__servidorLoja = u; }, t.base);
    await g.goto('http://127.0.0.1:' + srv.address().port + '/index.html?teste=1'); await g.waitForTimeout(900); await g.evaluate(() => { window.__falas = []; const f0 = falar; falar = (a, u) => { window.__falas.push(a); f0(a, u); }; });
    const tela = async (n) => { await g.evaluate((y) => ir(y), n); await g.waitForTimeout(500); }, sim = async () => { await g.waitForSelector('#dialogo[open]'); await g.click('#dlg-sim'); }, fala = async (re, faz) => { await g.evaluate(() => { window.__falas = []; }); await faz(); await g.waitForFunction((q) => window.__falas.some((y) => new RegExp(q).test(y)), re.source, { timeout: 15000 }).catch(async () => { throw new Error('não falou ' + re + ': ' + JSON.stringify(await g.evaluate(() => window.__falas))); }); };
    await tela('loja'); await g.fill('#lj-token', t.TOKEN); await fala(/Loja ligada/, async () => { await g.click('#lj-ligar'); await g.waitForTimeout(300); if (await g.$('#dialogo[open]')) await sim(); });
    await p.reload(); await p.waitForSelector('#corpo:not([hidden])'); await p.waitForTimeout(600); await fala(/para conferir/, () => g.click('#lj-atualizar')); ok(/Ver \d+ relatos, \d+ urgentes?/.test(await g.innerText('#lj-esperando')), 'a loja mostra os relatos que esperam');
    await tela('loja-relatos'); await g.waitForFunction(() => /O botão sumiu/.test(document.getElementById('lr-lista').textContent)); ok(/De Íris Inventada/.test(await g.innerText('#lr-lista')), 'a tela mostra o texto, já aberto neste aparelho'); await a11y(g, 'tela-loja-relatos', 'relatos no app'); await foto(g, 'relatos-app');
    await fala(/Relato 1: resolvido/, () => g.click('button:text-is("Resolvido: relato 1")')); ok(guardado(1).estado === 'resolvido', 'mudar a situação pela tela');
    await fala(/Relato 1 apagado/, async () => { await g.click('button:text-is("Apagar: relato 1")'); await sim(); }); ok(!guardado(1), 'apagar pela tela');
    await tela('loja-ponte'); await g.waitForSelector('#pn-painel:not([hidden])'); await fala(/Chave criada, ponte ligada/, async () => { await g.click('#pn-criar'); await sim(); }); const c = await g.inputValue('#pn-chave'); ok(!(await g.isChecked('#pn-relatos')) && (await muse(NOVOS, c)).status === 403, 'no app, relatos nascem desligados');
    await fala(/pode ler os relatos novos/, async () => { await g.click('#pn-relatos'); await sim(); }); await a11y(g, 'tela-loja-ponte', 'ponte com relatos'); await foto(g, 'ponte-relatos');
    ok((await relata(iris, 'pelo app', 'outro')).status === 200 && (await muse(NOVOS, c)).relatos[0].texto === 'pelo app', 'a chave criada no app abre os relatos');
    await fala(/Chave trocada/, async () => { await g.click('#pn-criar'); await sim(); }); const cn = await g.inputValue('#pn-chave'); ok((await muse(NOVOS, cn)).relatos[0].texto === 'pelo app' && (await dono('GET', '/ponte', null, app)).status === 401, 'trocada no app, continua abrindo');
    await fala(/não pode mais ler os relatos/, () => g.click('#pn-relatos')); ok((await muse(NOVOS, cn)).status === 403 && (await muse('/api/ponte/gestao/resumo', cn)).status === 200, 'desmarcar tira só os relatos');
    await chamar('DELETE', '/api/eu', undefined, iris.auth); ok(![...guarda.m.keys()].some((k) => k.startsWith('r:' + iris.id)), 'quem apaga os dados leva os relatos');
    ok(!erros.length && !t.falhas.length, 'nenhum erro', [erros, t.falhas]);
    console.log('\n' + feitos + ' conferências, todas certas.');
  } finally { await nav.close(); srv.close(); srv.closeAllConnections(); t.fechar(); }
})().catch((e) => { console.log('FALHOU: ' + (e.stack || e)); process.exit(1); });
