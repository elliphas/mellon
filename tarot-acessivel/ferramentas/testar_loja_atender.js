// Teste de atender um pedido numa tela só, e do cadastro com nascimento: node tarot-acessivel/ferramentas/testar_loja_atender.js [pasta para as fotos]
// O app no Chromium, com a loja e o conector rodando no Node, armazenamento de mentira. Só dados inventados.
// Não substitui o teste na Cloudflare, no claude.ai nem no aparelho.
const path = require('path'), assert = require('assert');
const { chromium } = require('playwright');
const { montar, montarConector, WEB } = require('./loja_de_teste.js');
const { servir, auditar } = require('../../_padroes/a11y/auditar.js');
let feitos = 0;
const ok = (c, nome, extra) => { assert(c, nome + (extra === undefined ? '' : ': ' + JSON.stringify(extra))); feitos++; console.log('ok: ' + nome); };

(async () => {
  const t = await montar(), { selo, chamar } = t, con = await montarConector(t.guarda.constructor), srv = await servir(WEB), nav = await chromium.launch(), SAIDA = process.argv[2];
  try {
    const p = await nav.newPage({ viewport: { width: 400, height: 900 }, locale: 'pt-BR' }), erros = []; p.on('pageerror', (e) => erros.push(String(e)));
    await p.addInitScript(([l, c]) => { window.__servidorLoja = l; window.__servidorConector = c; if (localStorage.getItem('teste.semeado')) return; localStorage.setItem('teste.semeado', '1'); localStorage.setItem('tarot.cfg', JSON.stringify({ pixChave: 'teste@exemplo.com', pixTipo: 'email', pixNome: 'Pessoa Teste', pixCidade: 'Olinda' })); }, [t.base, con.base]);
    await p.goto('http://127.0.0.1:' + srv.address().port + '/index.html'); await p.waitForTimeout(1200);
    await p.evaluate(() => { window.__falas = []; const f = falar; falar = (x, u) => { window.__falas.push(x); f(x, u); }; });
    const em = (f, a) => p.evaluate(f, a), b = (nome) => p.locator('section.tela:not([hidden])').getByRole('button', { name: nome, exact: typeof nome === 'string' }).first();
    const fala = async (re, fazer) => { await em(() => { window.__falas = []; }); await fazer(); await p.waitForFunction((s) => window.__falas.some((x) => new RegExp(s).test(x)), re.source, { timeout: 15000 }).catch(async () => { throw new Error('não falou ' + re + '; falou: ' + JSON.stringify(await em(() => window.__falas))); }); };
    const tela = async (id) => { await em((x) => { pilha.length = 0; pilha.push('inicio'); ir(x, true); }, id); await p.waitForTimeout(400); }, corpo = () => p.innerText('section.tela:not([hidden])');
    const sim = async (v) => { await p.waitForSelector('#dialogo[open]'); if (v !== undefined) await p.fill('#dlg-campo', v); await p.click('#dlg-sim'); }, dlg = async () => { await p.waitForSelector('#dialogo[open]'); return p.innerText('#dlg-texto'); };
    const a11y = async (n) => { const x = await p.evaluate('(() => {' + auditar.toString() + ';return auditar("tela-" + telaAtual); })()'); ok(!x.falhas.length, 'acessível: ' + n, x.falhas); };
    const foto = async (q, n) => { if (SAIDA) await q.screenshot({ path: path.join(SAIDA, n + '.jpg'), type: 'jpeg', quality: 70, fullPage: true }); };
    const chave = await em(() => cnChave()), st = () => { const c = Object.values(con.caixas).find((x) => x.chave === chave); return c ? c.st : { m: new Map() }; };
    const mcp = async (name, args) => { const r = (await (await fetch(con.base + '/mcp/' + chave, { method: 'POST', body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name, arguments: args || {} } }) })).json()).result, x = r.content[0].text; if (r.isError) return { erro: x }; try { return JSON.parse(x); } catch (e) { return x; } };
    const dizer = async (nome, o) => { const r = await mcp(nome, o); assert(r.codigo, JSON.stringify(r)); return [r, await mcp(nome, Object.assign({ confirmar: r.codigo }, o))]; }, curto = (x) => x.slice(0, 6), guardado = () => JSON.stringify([...t.guarda.m].filter(([, v]) => !(v && v.byteLength !== undefined)));

    // ---- a tela inicial e a tela do Claude
    ok(await p.isVisible('#b-inicio-loja') && await p.innerText('#b-inicio-loja') === 'Loja' && !/Claude|Muse/.test(await corpo()), 'a Loja está sempre na tela inicial, e as assistentes não');
    await tela('cfg-assistentes'); ok(/Claude: desligado[\s\S]*Muse: desligada/.test(await corpo()), 'as duas assistentes lado a lado, dizendo que estão desligadas'); await p.click('#b-claude'); await p.waitForTimeout(300); ok(/Buscar[\s\S]*O que pode ler[\s\S]*O que pode fazer[\s\S]*Senha[\s\S]*Ligação[\s\S]*endereço do conector[\s\S]*Apagar/.test(await corpo()) && await p.isHidden('#fc-buscar'), 'tudo do Claude num lugar só; sem senha, não há o que buscar'); await a11y('Claude'); await foto(p, 'app-claude');
    const nomes = await em(() => ['lj-claude', 'fc-buscar', 'cs-claude-buscar', 'cc-claude-buscar'].map((i) => $(i).textContent).concat(FC_BUSCAR)); ok(new Set(nomes).size === 1 && nomes[0] === 'Buscar do Claude', 'o botão de buscar tem um nome só', nomes);

    // ---- o cadastro na página da loja
    await tela('loja'); await p.fill('#lj-token', t.TOKEN); await fala(/Loja ligada/, async () => { await p.click('#lj-ligar'); await sim(); });
    const ctx = await nav.newContext({ viewport: { width: 390, height: 844 }, locale: 'pt-BR', acceptDownloads: true }), g = await ctx.newPage(); g.on('pageerror', (e) => erros.push(String(e)));
    const pagA11y = async (n) => { const x = await g.evaluate('(() => { document.querySelector("main").id = "principal";' + auditar.toString() + ';return auditar("principal"); })()'); ok(!x.falhas.length, 'página acessível: ' + n, x.falhas); };
    await g.goto(t.base + '/'); await g.waitForSelector('#c-nome'); await g.fill('#c-nome', 'Íris Inventada da Silva'); await g.fill('#c-data', '25/03/1990'); await g.fill('#c-hora', '14h30'); await g.fill('#c-lugar', 'Olinda PE'); await g.check('#c-aceite'); await pagA11y('cadastro'); await foto(g, 'pagina-cadastro');
    await g.click('#c-criar'); await g.waitForSelector('#pronta:not([hidden])'); const seg = (await g.inputValue('#p-link')).split('#')[1], l = await selo.seloLink(seg), auth = l.auth;
    const priv = await selo.cofreDecifrar(l.k, (await chamar('GET', '/api/eu', null, auth)).priv), abrir = (s) => selo.seloAbrir(priv, s), eu = () => chamar('GET', '/api/eu', null, auth), dela = async (id) => (await eu()).pedidos.find((x) => x.id === id);
    const texto = await g.evaluate(() => document.getElementById('privacidade').textContent); ok(/nome completo, a data, a hora, se você souber, e a cidade de nascimento/.test(texto) && /A data, a hora e a cidade de nascimento, o contato e o áudio não vão/.test(texto), 'o texto de privacidade cita os campos e o que não vai ao Claude');
    const cid = [...t.guarda.m.keys()].find((k) => k.startsWith('c:')).slice(2), agir = (o) => em((x) => ljAgir(x), o), atualizar = async () => { await tela('loja'); await em(() => ljAtualizar()); await em(() => lcSincronizar()); await p.waitForTimeout(200); };
    await agir({ acao: 'ajuste', cliente: cid, creditos: 900, motivo: 'teste', ref: 'ref-um-1' });
    const pub = await em(() => lj.dados.pub), pede = async (servico, preco, o) => { const id = selo.seloSorte(6), r = await chamar('PUT', '/api/pedido/' + id, { servico, preco, dono: pub, cif: await selo.seloFechar(pub, o), copia: await selo.seloFechar((await eu()).pub, o) }, auth); assert(r.status === 200, JSON.stringify(r)); return id; };
    const abrirPedido = async (id) => { await em((x) => { lj.pedido = x; }, id); await tela('loja-pedido'); await p.waitForTimeout(500); };

    // ---- cartas: jogar o padrão, sem abrir consulta
    const p1 = await pede('pergunta', 20, { pergunta: 'Mudo de casa?' }); await atualizar(); await abrirPedido(p1);
    ok(/A sua consulta de sempre: Três cartas de/.test(await corpo()) && await p.isHidden('#lq-mais') && await p.isHidden('#lq-fotos-cx'), 'o pedido mostra o padrão, e o resto fica recolhido'); await a11y('pedido de cartas');
    await fala(/Passado|1\./, () => b('Tirar a consulta de sempre').click()); await p.waitForTimeout(500);
    ok(await em(() => telaAtual) === 'loja-pedido' && await em(() => document.activeElement.id) === 'lq-tiragens-d' && await p.locator('#lq-leituras textarea').count() === 1 && await b('Tirar a consulta de sempre').count() === 0, 'as cartas saem ali mesmo, uma vez só');
    ok(await em(() => consultas.length === 1 && consulentes.length === 1 && csItensDe(consultas[0]).length === 1 && !csAtiva()) && await em(() => { const c = consulentes[0]; return c.nome === 'Íris Inventada da Silva' && c.nasc === '1990-03-25' && c.hora === '14:30' && c.lugar === 'Olinda PE'; }), 'ficha e consulta se preenchem por trás, com o cadastro na ficha', await em(() => consulentes));
    ok((await dela(p1)).estado === 'aceito', 'jogar aceita o pedido');

    // ---- pedir o texto ao Claude
    await b('Ajuda para escrever').click(); await p.waitForTimeout(400); ok(await em(() => telaAtual) === 'claude', 'sem senha, leva a criar');
    await fala(/Senha criada/, async () => { await p.click('#fc-senha'); await sim('lua pedra e rio'); }); await mcp('trancar'); await abrirPedido(p1);
    await b('Ajuda para escrever').click(); ok(/Ajuda para escrever, no pedido. Data, hora e cidade de nascimento não vão/.test(await dlg()), 'na primeira vez, pergunta antes de ligar'); await p.click('#dlg-nao'); await p.waitForTimeout(300); ok(!st().m.has('j:loja'), 'sem o sim, nada vai');
    await fala(/Mandei o pedido ao Claude\. A frase está copiada/, async () => { await b('Ajuda para escrever').click(); await sim(); });
    ok(await em(() => window.__teste.copiado.includes(lcCurto(lj.pedido))) && await em(() => document.activeElement.id) === 'lq-abrir-claude', 'a frase pronta leva o código, e o foco vai para Abrir o Claude'); await a11y('pedido já no Claude'); await foto(p, 'app-pedido-claude');
    let r = await mcp('pedidos_loja', { acao: 'ler', id: curto(p1) }); ok(r.jogo && r.jogo.tiragens.length === 1 && r.jogo.tiragens[0].cartas.length === 3 && /não sorteie/.test(r.como_responder), 'destravado, o Claude lê a pergunta e as cartas, sem consulta', r);
    ok(!/1990|14:30|Olinda/.test(JSON.stringify(await em(() => lcMontar()))), 'nenhum dado de nascimento vai'); r = (await mcp('pedidos_loja', { acao: 'listar' })).pedidos[0]; ok(r.com_jogo && !r.jogo, 'a lista só diz que há jogo');
    const tid = (await mcp('pedidos_loja', { acao: 'ler', id: curto(p1) })).jogo.tiragens[0].id;
    r = await dizer('rascunho_loja', { id: curto(p1), texto: 'Fecho inventado.', tiragens: [{ resultado_id: tid, leitura: 'Carta por carta.' }] }); ok(/com as fotos de/.test(JSON.stringify(r[0])), 'o rascunho usa as cartas do pedido');
    await fala(/1 mudança feita/, () => b('Buscar do Claude').click()); await p.waitForTimeout(500); ok(await p.inputValue('#lq-texto') === 'Fecho inventado.' && await p.locator('#lq-leituras textarea').inputValue() === 'Carta por carta.', 'o texto e a leitura caem no pedido');

    // ---- conferir e publicar
    await p.click('#lq-publicar'); let d = await dlg(); ok(/Vai: 1 tiragem, com a foto das cartas.*o texto do final\. 20 créditos são gastos\.$/.test(d), 'conferir diz o que vai', d); await p.click('#dlg-nao'); await p.waitForTimeout(300); ok(!(await dela(p1)).itens.length && !t.guarda.m.get('p:' + cid + ':' + p1).itens.length, 'voltar não manda nada, nem para o rascunho');
    await fala(/Publicado/, async () => { await p.click('#lq-publicar'); await sim(); }); let v = await dela(p1); ok(v.estado === 'publicado' && v.itens.length === 3 && v.itens[0].foto, 'publica foto, leitura e texto');
    ok(await em(() => csItensDe(consultas[0])[0].recado === 'Carta por carta.' && consultas[0].mensagem === 'Fecho inventado.'), 'a leitura e o texto ficam na consulta');

    // ---- mapa: calculado sozinho
    const p2 = await pede('mapa', 80, { pergunta: 'E o trabalho?', nascimento: { nome: 'Íris Inventada da Silva', data: '1990-03-25', hora: '14:30', lugar: 'Olinda PE' } }); await atualizar(); await abrirPedido(p2); await p.waitForSelector('#lq-mapa img', { timeout: 20000 });
    ok(/Sol em Áries/.test(await p.getAttribute('#lq-mapa img', 'alt')) && /Calculado com os dados do pedido/.test(await corpo()) && await p.isChecked('#lq-mapa-vai') && await b('Tirar a consulta de sempre').count() === 0, 'o mapa abre calculado, com a roda e a descrição'); await a11y('pedido de mapa'); await foto(p, 'app-pedido-mapa');
    const ler = b(/^Ler Mapa astral/); await ler.click(); ok(await p.isVisible('#lq-mapa-texto') && await ler.getAttribute('aria-expanded') === 'true' && /Leitura/.test(await p.innerText('#lq-mapa-texto')), 'a explicação abre ali mesmo');
    await fala(/Mandei o pedido/, () => b('Ajuda para escrever').click()); r = await mcp('pedidos_loja', { acao: 'ler', id: curto(p2) }); ok(/Sol em Áries, casa/.test(r.jogo.calculo.texto) && !/1990|março|14|Olinda|Íris|grau/.test(JSON.stringify(r.jogo)), 'ao Claude vão só signos, casas e aspectos', r.jogo);
    ok(/imagem da roda.*não vão por aqui/.test(JSON.stringify(await mcp('publicar_resposta_loja', { id: curto(p2), texto: 'x' }))) || /desligada/.test(JSON.stringify(await mcp('publicar_resposta_loja', { id: curto(p2), texto: 'x' }))), 'publicar pela conversa avisa da roda ou está desligado');
    await p.fill('#lq-texto', 'Texto do mapa.'); await p.click('#lq-mapa-vai'); await p.click('#lq-publicar'); d = await dlg(); ok(/Atenção: A imagem da roda do mapa não vai: você desmarcou/.test(d), 'sem a roda, conferir avisa', d); await p.click('#dlg-nao'); await p.waitForTimeout(200); await p.click('#lq-mapa-vai');
    await p.click('#lq-publicar'); d = await dlg(); ok(/Vai: o mapa com a roda; o texto do final\./.test(d) && !/Atenção/.test(d), 'com a roda, não há aviso', d); await fala(/Publicado/, () => p.click('#dlg-sim')); v = await dela(p2);
    const s = await Promise.all(v.itens.map((i) => abrir(i.selo))); ok(v.itens.length === 3 && v.itens[0].foto && /Roda do mapa astral/.test(s[0].alt) && s[0].cartas.length === 0 && v.itens[1].de === v.itens[0].id && /Leitura/.test(s[1].texto) && s[2].texto === 'Texto do mapa.', 'vão a roda com descrição, a explicação e o texto', s.map((x) => Object.keys(x)));
    ok(await em(async (id) => { const q = consultas.find((x) => x.loja === id), i = q.itens[0]; return i.tipo === 'mapa' && (await csImgGet(i.id)).length === 1; }, p2), 'o mapa fica na consulta, com a imagem'); await abrirPedido(p2); ok(/já está nesta resposta/.test(await corpo()), 'e não vai de novo');
    ok(await em((id) => { const q = consultas.find((x) => x.loja === id), c = csConsulente(q.consulenteId), tudo = JSON.stringify([fcMontar(c, { nasc: true, notas: true, historico: true }), cnPacote(q)]); return !/1990|14:30|Olinda|Nascimento em/.test(tudo) && /Sol em Áries/.test(tudo); }, p2), 'pela ficha e pela consulta, o nascimento que veio da loja também não vai ao conector');
    await em(() => { const c = consulentes[0]; c.lugar = 'Recife PE'; csSalvarC(); }); ok(await em(() => { const f = fcMontar(consulentes[0], { nasc: true }); return f.lugar === 'Recife PE' && !f.nascimento; }), 'o que quem atende escreveu na ficha segue a escolha dela'); await em(() => { consulentes[0].lugar = 'Olinda PE'; csSalvarC(); });

    // ---- cidade que não se acha, sinastria e numerologia
    const p3 = await pede('mapa', 80, { nascimento: { nome: 'Íris', data: '1990-03-25', hora: '', lugar: 'Cidade Que Não Há' } }); await atualizar(); await abrirPedido(p3); ok(/Não achei a cidade/.test(await corpo()), 'cidade desconhecida: diz, e não adivinha'); await a11y('pedido sem cidade');
    await p.fill('#lq-texto', 'Só texto.'); await p.click('#lq-publicar'); d = await dlg(); ok(/A imagem da roda do mapa não vai: não achei a cidade/.test(d), 'e conferir avisa', d); await p.click('#dlg-nao'); await p.waitForTimeout(200);
    await fala(/Calculado\. Roda do mapa/, async () => { await b('Corrigir a cidade de nascimento').click(); await sim('Recife PE'); }); await p.waitForSelector('#lq-mapa img', { timeout: 20000 }); ok(/Faltava no pedido, e usei o que está no cadastro: a hora\./.test(await corpo()), 'com a mesma data, a hora vem do cadastro, e a tela diz');
    const p3b = await pede('mapa', 80, { nascimento: { nome: 'Outra Pessoa', data: '1991-04-26', hora: '', lugar: 'Recife PE' } }); await atualizar(); await abrirPedido(p3b); await p.waitForSelector('#lq-mapa img', { timeout: 20000 }); ok(!/Ascendente em [A-Z]/.test(await p.getAttribute('#lq-mapa img', 'alt')) && !/usei o que está/.test(await corpo()), 'com outra data, não mistura o cadastro; sem hora, sem Ascendente', await p.getAttribute('#lq-mapa img', 'alt'));
    const p4 = await pede('sinastria', 100, { nascimento: { nome: 'Íris', data: '1990-03-25', hora: '14:30', lugar: 'Olinda PE' }, outra: { nome: 'Noa Inventade', data: '1988-11-02', hora: '', lugar: 'Recife PE' } }); await atualizar(); await abrirPedido(p4); await p.waitForFunction(() => document.querySelectorAll('#lq-mapa img').length === 2, null, { timeout: 30000 }); ok(true, 'sinastria: capa e roda dupla');
    r = await em(async () => (await lpParaClaude(ljPedidoDe(lj.pedido), await lpPedidoAberto(ljPedidoDe(lj.pedido)))).calculo.texto); ok(/da outra pessoa/.test(r) && !/Noa|Íris|19\d\d|Recife/.test(r), 'e ao Claude ela vai sem nomes nem datas');
    await fala(/Publicado/, async () => { await p.fill('#lq-texto', 'Texto da sinastria.'); await p.click('#lq-publicar'); await sim(); }); v = await dela(p4); ok(v.itens.filter((i) => i.foto).length === 2 && v.itens.every((i) => !i.foto || i.tam < 301 * 1024), 'as duas imagens cabem e vão');
    const p5 = await pede('calculos', 40, { nascimento: { nome: 'Íris Inventada', data: '1990-03-25', hora: '', lugar: 'x' } }); await atualizar(); await abrirPedido(p5); ok(/Caminho de vida/.test(await corpo()) && await p.isHidden('#lq-fotos-cx'), 'numerologia: em texto, sem imagem');
    const p6 = await pede('iching', 40, { pergunta: 'E agora?' }); await atualizar(); await abrirPedido(p6); ok(/Este serviço usa I Ching/.test(await corpo()) && await b('Abrir a consulta no Ânima').count() === 1, 'outro oráculo: o pedido leva à consulta');

    // ---- quem não aceitou o texto novo
    const c0 = t.guarda.m.get('c:' + cid); c0.aceite.versao = 2; t.guarda.m.set('c:' + cid, c0); await atualizar(); await abrirPedido(p3); ok(/O cálculo ainda não vai/.test(await corpo()) && !(await em(async () => lpParaClaude(ljPedidoDe(lj.pedido), await lpPedidoAberto(ljPedidoDe(lj.pedido))))), 'sem o aceite novo, o cálculo não vai ao Claude');

    // ---- a página da pessoa: aceite novo, meus dados e a roda
    await g.goto(t.base + '/c#' + seg); await g.waitForSelector('#aceite:not([hidden])'); await g.click('#aceitar'); await g.waitForSelector('#corpo:not([hidden])'); await g.waitForTimeout(500);
    ok(await g.locator('img[alt^="Roda do mapa astral"]').count() === 1 && !/0 cartas/.test(await g.innerText('#pedidos')), 'a página mostra a roda com a descrição');
    await g.selectOption('#f-servico', 'mapa'); ok(await g.inputValue('#f-n-data') === '25/03/1990' && await g.inputValue('#f-n-lugar') === 'Olinda PE', 'o pedido já vem com o cadastro escrito');
    await g.click('button[aria-controls="conta-caixa"]'); await g.click('#m-abrir'); await g.fill('#m-lugar', ''); await g.click('#m-guardar'); await g.waitForFunction(() => document.activeElement.id === 'm-lugar'); ok(await g.getAttribute('#m-lugar', 'aria-invalid') === 'true', 'corrigir os dados: diz o que falta'); await g.fill('#m-lugar', 'Recife PE'); await g.click('#m-guardar'); await g.waitForFunction(() => /Dados guardados/.test(document.getElementById('fala').textContent) || /Dados guardados/.test(document.getElementById('faixa').textContent)); await pagA11y('minha conta'); await foto(g, 'pagina-conta');
    const c1 = t.guarda.m.get('c:' + cid); ok((await selo.seloAbrir(await em(() => ljEu().priv), c1.paraDono)).nascimento.lugar === 'Recife PE' && !/Recife|1990-|03\/1990/.test(guardado()), 'o dado corrigido chega fechado a quem atende');
    ok((await chamar('POST', '/api/dados', { nome: 'Outro', dono: 'errado', paraDono: 'x', meu: 'x' }, auth)).status === 409, 'dados para outra chave são recusados');

    // ---- quem atende cria a conta
    await atualizar(); await tela('loja-clientes'); await p.click('#lc-criar'); await p.waitForTimeout(300); await p.click('#ln-criar'); await p.waitForTimeout(200); ok(await em(() => document.activeElement.id) === 'ln-nome', 'sem nome, volta ao campo');
    await p.fill('#ln-nome', 'Noa Inventade'); await p.fill('#ln-data', '32/01/1990'); await fala(/Não entendi a data/, () => p.click('#ln-criar')); await p.fill('#ln-data', '02/11/1988'); await p.fill('#ln-lugar', 'Recife PE'); await a11y('criar conta de consulente'); await foto(p, 'app-criar-conta');
    await fala(/Link de Noa Inventade pronto/, () => p.click('#ln-criar')); await p.waitForTimeout(400); ok(/Nascimento: Noa Inventade, 02\/11\/1988, Recife PE/.test(await corpo()) && !/1988-|11\/1988|Recife/.test(guardado()), 'a conta nasce com o cadastro, fechado no servidor');
    ok(/O antigo para de abrir na hora/.test(await p.innerText('#lk-novo-d')) && /Nada é apagado/.test(await p.innerText('#lk-desligar-d')) && await b('Desligar o link').getAttribute('aria-describedby') === 'lk-desligar-d', 'Link novo e Desligar o link explicam o efeito'); await a11y('cliente');
    await em(() => voltar()); await p.waitForTimeout(200); ok(await em(() => telaAtual) === 'loja-clientes', 'voltar sai para a lista de consulentes');
    await fala(/não abre mais/, async () => { await em((x) => ljAbrirCliente(x), cid); await p.waitForTimeout(400); await b('Desligar o link').click(); await sim(); }); await p.waitForTimeout(300); ok(/está desligado, e a página não abre/.test(await corpo()) && await b('Desligar o link').count() === 0 && (await eu()).status === 401, 'desligado, a tela diz e a página fecha');
    ok(!erros.length && !t.falhas.length, 'nenhum erro', [erros, t.falhas]);
    console.log('\n' + feitos + ' conferências, todas certas.');
  } finally { await nav.close(); srv.close(); srv.closeAllConnections(); con.fechar(); t.fechar(); }
})().catch((e) => { console.log('FALHOU: ' + (e.stack || e)); process.exit(1); });
