// Teste da chave antiga da ponte com a Muse, nas permissões que mexem na loja (ajustes, pedidos, rascunhos, publicar), e de Apagar a chave antiga, em Perfil e ajustes, Assistentes, Muse: node tarot-acessivel/ferramentas/testar_loja_muse.js [pasta para as fotos]
// Servidor e Telegram de mentira, dados inventados. Não substitui a Cloudflare, a Muse, o Telegram, o aparelho nem o leitor de tela.
const assert = require('assert'), path = require('path');
const { chromium } = require('playwright');
const { montar, WEB, chaveDaPonte, areasDaPonte } = require('./loja_de_teste.js');
const { servir, auditar } = require('../../_padroes/a11y/auditar.js');
let feitos = 0;
const ok = (c, nome, extra) => { assert(c, nome + (extra === undefined ? '' : ': ' + JSON.stringify(extra))); feitos++; console.log('ok: ' + nome); };
const R = '/api/ponte';

(async () => {
  const t = await montar(), { selo, chamar, guarda } = t, srv = await servir(WEB), nav = await chromium.launch(); t.env.CARTAS_URL = 'http://127.0.0.1:' + srv.address().port + '/';
  try {
    const ctx = await nav.newContext({ viewport: { width: 390, height: 844 }, locale: 'pt-BR' }), p = await ctx.newPage(), erros = [];
    await p.addInitScript((u) => { window.__servidorLoja = u; }, t.base); p.on('pageerror', (e) => erros.push(String(e)));
    await p.goto('http://127.0.0.1:' + srv.address().port + '/index.html?teste=1'); await p.waitForTimeout(900);
    const em = (f, a) => p.evaluate(f, a), tela = async (n) => { await em((x) => ir(x), n); await p.waitForTimeout(500); };
    const sim = async () => { await p.waitForSelector('#dialogo[open]'); const x = await p.innerText('#dlg-texto'); await p.click('#dlg-sim'); return x; };
    await em(() => { window.__falas = []; const f = falar; falar = (x, u) => { window.__falas.push(x); f(x, u); }; });
    const fala = async (re, fazer) => { await em(() => { window.__falas = []; }); const r = await fazer(); await p.waitForFunction((s) => window.__falas.some((x) => new RegExp(s).test(x)), re.source, { timeout: 15000 }).catch(async () => { throw new Error('não falou ' + re + '; falou: ' + JSON.stringify(await em(() => window.__falas))); }); return r; };
    const a11y = async (n) => { const x = await p.evaluate('(() => {' + auditar.toString() + ';return auditar("tela-" + telaAtual); })()'); ok(!x.falhas.length, 'acessível: ' + n, x.falhas); };
    const foto = async (n) => { if (process.argv[2]) await p.screenshot({ path: path.join(process.argv[2], n + '.jpg'), type: 'jpeg', quality: 70, fullPage: true }); };
    const botao = (re) => p.getByRole('button', { name: re });

    // ---- a loja, com pedidos inventados
    await tela('loja'); await p.fill('#lj-token', t.TOKEN); await fala(/Loja ligada/, async () => { await p.click('#lj-ligar'); await p.waitForTimeout(300); if (await p.$('#dialogo[open]')) await sim(); });
    const app = await em(() => ljEu().chave), dono = (m, c, b) => chamar(m, '/api/dono' + c, b, app), agir = (o) => dono('POST', '/acao', o);
    await dono('PUT', '/config', { pix: { chave: 'teste@exemplo.com', tipo: 'email', nome: 'Pessoa Teste', cidade: 'Olinda' } });
    const pub = await chamar('GET', '/api/loja'), serv = (id) => pub.servicos.find((s) => s.id === id);
    const cliente = async (nome) => { const c = await selo.seloCliente(nome, 'contato-secreto', pub.dono, { nome, data: '1990-03-25', hora: '', lugar: 'lugar-secreto' }), r = await chamar('POST', '/api/cadastro', Object.assign({ aceite: 5 }, c.corpo), null, { 'cf-connecting-ip': nome }); assert(r.status === 200, r.erro); const l = await selo.seloLink(c.segredo), id = (await dono('GET', '')).clientes.find((x) => x.nome === nome).id; await agir({ acao: 'ajuste', cliente: id, creditos: 500, motivo: 'x', ref: selo.seloSorte(6) }); return { id, pub: c.corpo.pub, auth: l.auth, k: l.k, priv: c.corpo.priv }; };
    const iris = await cliente('Íris Inventada'), noa = await cliente('Noa Inventade'), velha = await cliente('Lia Inventada');
    const pede = async (c, s, pergunta) => { const id = selo.seloSorte(6), o = { pergunta, detalhes: 'contexto-secreto', nascimento: { data: '1990-03-25', lugar: 'lugar-secreto' } }, r = await chamar('PUT', '/api/pedido/' + id, { dono: pub.dono, servico: s, preco: serv(s).preco, cif: await selo.seloFechar(pub.dono, o), copia: await selo.seloFechar(c.pub, o) }, c.auth); assert(r.status === 200, r.erro); return id; };
    const p1 = await pede(iris, 'pergunta', 'Devo mudar de casa? Escreva para eu@exemplo.com, nasci em 25/03/1990.'), p2 = await pede(noa, 'pergunta', 'pergunta-da-noa'), p3 = await pede(velha, 'pergunta', 'pergunta-da-lia');
    const kv = 'c:' + velha.id, cv = guarda.m.get(kv); cv.aceite.versao = 4; guarda.m.set(kv, cv);
    const c6 = (id) => id.slice(0, 6), mp = () => [...guarda.m.keys()].filter((k) => k.startsWith('mp:')).map((k) => k.slice(3)).sort();

    // ---- as permissões nascem desligadas
    const chave = await chaveDaPonte(p);
    let vez = 0; const muse = (c, corpo, k) => { t.passar(2500); return chamar(corpo ? 'POST' : 'GET', R + c, corpo, k || chave, { 'cf-connecting-ip': '10.8.0.' + (vez++ & 255) }); };
    ok((await dono('GET', '')).ponte.areas.join() === 'gestao', 'só os números, no começo');
    const TODAS = [['/apresentacao/ajustes'], ['/apresentacao/propor', {}], ['/pedidos/abertos'], ['/pedidos/' + c6(p1)], ['/rascunhos/baralhos'], ['/rascunhos/sortear', {}], ['/rascunhos/guardar', {}], ['/publicar/resposta', {}]];
    for (const [c, b] of TODAS) ok((await muse(c, b)).status === 403, 'desligada, recusa ' + c.replace(/[a-f0-9]{6}$/, '...'));
    ok((await muse('/pedidos/abertos', null, 'ponte_' + selo.seloSorte(32))).status === 401 && (await dono('GET', '')).ponte.areas.join() === 'gestao', 'chave errada não entra, e a chave nova só tem gestão');
    ok(!((await dono('POST', '/ponte', { fazer: 'areas', areas: ['gestao', 'rascunhos'] })).areas || []).includes('rascunhos'), 'rascunhos exige Pedidos');

    // ---- 1. ajustes: ler e propor
    await areasDaPonte(p, ['gestao', 'apresentacao']);
    let r = await muse('/apresentacao/ajustes'); ok(r.status === 200 && r.ajustes.prazo === 72 && r.opcoes.tema && !/teste@exemplo|Pessoa Teste|boasVindas|indicacao|imagens|"pix"/.test(JSON.stringify(r)), 'lê os ajustes, sem Pix, imagens nem brinde');
    for (const [m, nome] of [[{ pix: { chave: 'x' } }, 'chave Pix'], [{ imagens: {} }, 'imagens'], [{ indicacao: {} }, 'indicação'], [{ 'clientes/x/saldo': 1 }, 'saldo'], [{ prazo: 'dez' }, 'texto no lugar de número'], [{ pausada: 'não' }, 'texto no lugar de sim ou não'], [{ prazo: 9000 }, 'fora do limite'], [{ 'servicos/pergunta/segredo': 1 }, 'campo que não existe'], [{ 'servicos/pergunta': { nome: 'x' } }, 'trocar um item inteiro'], [{ 'servicos/novo1': { nome: 'N', preco: 1, tipo: 'pergunta', truque: 1 } }, 'item com campo estranho'], [{}, 'nada']]) ok((await muse('/apresentacao/propor', { mudar: m })).status === 400, 'não aceita: ' + nome);
    const mudar = { 'servicos/pergunta/preco': 33, saudacao: 'Boas-vindas de teste' }, preco0 = serv('pergunta').preco; r = await muse('/apresentacao/propor', { mudar }); ok(r.nada_foi_feito_ainda && r.mudancas.length === 2 && /^[a-f0-9]{6}$/.test(r.codigo) && !(await dono('GET', '')).ponte.mudancas.length, 'primeira etapa só mostra', r);
    ok((await muse('/apresentacao/propor', { mudar: { saudacao: 'Outra' }, confirmar: r.codigo })).nada_foi_feito_ainda, 'o código não vale para outro conteúdo');
    ok((await muse('/apresentacao/propor', { mudar, confirmar: r.codigo })).proposta && (await chamar('GET', '/api/loja')).saudacao !== mudar.saudacao, 'confirmada, a proposta espera: a loja não mudou');
    ok((await muse('/apresentacao/propor', { mudar, confirmar: r.codigo })).status === 409, 'repetir não cria outra');
    r = await muse('/apresentacao/propor', { mudar: { prazo: 48 } }); await muse('/apresentacao/propor', { mudar: { prazo: 48 }, confirmar: r.codigo });
    await tela('loja'); await p.click('#lj-atualizar').catch(() => {}); await p.waitForFunction(() => /Mudanças propostas pela Muse/.test(document.getElementById('lj-esperando').textContent)); await p.waitForTimeout(400);
    { const x = await p.innerText('#lj-esperando'); ok(/preço: de .*, para 33 créditos/.test(x), 'a primeira tela diz o de antes e o de depois', x); }; await a11y('mudanças propostas'); await foto('muse-mudancas');
    await fala(/Publicada na loja/, () => botao(/^Publicar a proposta 1/).click()); let l = await chamar('GET', '/api/loja'); ok(l.saudacao === mudar.saudacao && l.servicos.find((s) => s.id === 'pergunta').preco === 33 && l.prazo === 72, 'publicada no app, entra só aquela');
    await fala(/Recusada/, () => botao(/^Recusar a proposta/).click()); l = await chamar('GET', '/api/loja'); ok(l.prazo === 72 && !(await dono('GET', '')).ponte.mudancas.length, 'recusada, some e a loja não muda'); await dono('PUT', '/config', { servicos: (await dono('GET', '')).config.servicos.map((s) => (s.id === 'pergunta' ? Object.assign(s, { preco: preco0 }) : s)) });

    const faq0 = (await muse('/apresentacao/ajustes')).ajustes.faq, m2 = { 'faq/nova1': { p: 'Pergunta de teste?', r: 'Resposta de teste.' }, ['faq/' + faq0[0].id]: null, 'pacotes/p20/valor': 2100 };
    r = await muse('/apresentacao/propor', { mudar: m2 }); ok(r.mudancas.length === 3 && r.mudancas.some((x) => x.para === 'fora da loja'), 'item novo, item apagado e preço', r); await muse('/apresentacao/propor', { mudar: m2, confirmar: r.codigo });
    await p.click('#lj-atualizar'); await botao(/^Publicar a proposta/).waitFor(); ok(/A Muse propôs/.test(await fala(/Publicada na loja/, async () => { await botao(/^Publicar a proposta/).click(); return sim(); })), 'apagar pergunta de novo no app, dizendo que foi a Muse');
    l = (await dono('GET', '')).config; ok(l.faq.some((x) => x.id === 'nova1') && !l.faq.some((x) => x.id === faq0[0].id) && l.pacotes.find((x) => x.id === 'p20').valor === 2100, 'e entra tudo');

    // ---- 2. pedidos
    await areasDaPonte(p, ['gestao', 'apresentacao', 'pedidos']);
    ok(mp().join() === [p1, p2].sort().join(), 'quem aceitou só o texto antigo não vai', mp());
    const tudo = JSON.stringify([...guarda.m]); ok(!/mudar de casa|pergunta-da-noa|pergunta-da-lia/.test(tudo) && !tudo.includes(chave), 'no servidor, nenhuma pergunta legível nem a chave');
    r = await muse('/pedidos/abertos'); ok(r.pedidos.length === 2 && r.so_no_anima === 1 && r.pedidos.some((x) => x.nome === 'Íris Inventada' && x.pedido === c6(p1)) && !/casa|Lia/.test(JSON.stringify(r)), 'a lista traz nome, serviço e prazo, sem a pergunta', r);
    r = await muse('/pedidos/' + c6(p1)); ok(/Devo mudar de casa/.test(r.pergunta) && !/exemplo\.com|1990|contexto-secreto|lugar-secreto|contato-secreto/.test(JSON.stringify(r)) && r.so_no_anima.length === 2 && !JSON.stringify(r).includes(p1) && !JSON.stringify(r).includes(iris.id), 'lê a pergunta, com contato e data tapados, sem contexto, nascimento nem código inteiro', r);
    ok((await muse('/pedidos/' + c6(p3))).status === 404 && (await muse('/pedidos/ffffff')).status === 404 && (await muse('/pedidos/{pedido}')).status === 404, 'pedido fora da lista não abre');
    ok((await dono('PUT', '/ponte/pedidos', { pub: await em(() => guardado(PN_PAR).pub), ficam: [p1, p2, p3], novos: { [p3]: { h: '0'.repeat(32), cif: 'x'.repeat(200) } } })).foram[p3] === undefined, 'o servidor também recusa quem não aceitou');
    await em(async (id) => { consulentes.push({ id: 'c-noa', nome: 'Noa Inventade', criado: 1, semClaude: true }); await pmFichaMudou(); }, noa.id); ok(mp().join() === p1 && (await muse('/pedidos/' + c6(p2))).status === 404, 'Nunca mandar esta ficha tira a cópia na hora', mp());
    await em(async () => { consulentes.pop(); await pmFichaMudou(); }); ok(mp().length === 2, 'desmarcada, volta');

    // ---- 3. sortear e rascunho
    await areasDaPonte(p, ['gestao', 'apresentacao', 'pedidos', 'rascunhos']); r = await muse('/rascunhos/baralhos'); ok(r.baralhos.some((b) => b.id === 'rws' && b.cartas === 78) && r.tiragens.length, 'lista os baralhos do app');
    ok((await muse('/rascunhos/sortear', { pedido: c6(p1), cartas: ['m00'] })).status === 400 && (await muse('/rascunhos/sortear', { pedido: c6(p1), baralho: 'meu' })).status === 400 && (await muse('/rascunhos/sortear', { pedido: c6(p1), quantidade: 99 })).status === 400, 'não escolhe carta, nem baralho que não há');
    const s1 = (await muse('/rascunhos/sortear', { pedido: c6(p1), tiragem: 'tres', invertidas: true })).sorteio; ok(s1.cartas.length === 3 && new Set(s1.cartas.map((c) => c.nome)).size === 3, 'sorteia no servidor', s1); ok(!JSON.stringify([...guarda.m].filter(([k]) => k.startsWith('ms:'))).includes(s1.cartas[0].nome), 'o sorteio fica fechado');
    ok((await muse('/pedidos/' + c6(p1))).sorteios[0].id === s1.id, 'e aparece no pedido');
    const corpo = { pedido: c6(p1), texto: 'Leitura corrida de teste.', tiragens: [{ id: s1.id, leitura: 'Carta por carta.' }] };
    for (const [m, nome] of [[{ tiragens: [{ id: 'tminventada', leitura: 'x' }] }, 'tiragem inventada'], [{ tiragens: [{ id: s1.id, cartas: [{ nome: 'O Sol' }] }] }, 'carta escrita à mão'], [{ texto: '' }, 'sem texto'], [{ texto: 'x'.repeat(20001) }, 'texto comprido demais']]) ok((await muse('/rascunhos/guardar', Object.assign({}, corpo, m))).status === 400, 'rascunho recusa: ' + nome);
    r = await muse('/rascunhos/guardar', corpo); ok(r.nada_foi_feito_ainda && r.texto_do_final === corpo.texto && r.tiragens[0].cartas[0].nome === s1.cartas[0].nome, 'mostra o rascunho inteiro antes'); r = await muse('/rascunhos/guardar', Object.assign({ confirmar: r.codigo }, corpo)); ok(r.guardado && !/Leitura corrida/.test(JSON.stringify([...guarda.m])), 'guardado, e fechado para o aparelho', r);
    ok((await dono('GET', '')).pedidos.find((x) => x.id === p1).estado === 'novo' && !(await chamar('GET', '/api/eu', null, iris.auth)).pedidos[0].itens.length, 'nada chegou à pessoa');
    await em((id) => ljAbrirPedido(id), p1); await p.waitForFunction(() => /A Muse deixou um rascunho/.test(document.getElementById('lq-ajuda').textContent), null, { timeout: 15000 }); await a11y('pedido com rascunho da Muse'); await foto('muse-pedido'); ok(await p.inputValue('#lq-texto') === '', 'o rascunho não entra sozinho no campo');
    await fala(/O rascunho está no campo de resposta, com 1 tiragem/, () => botao(/^Revisar o rascunho da Muse/).click()); ok(await p.inputValue('#lq-texto') === corpo.texto && await p.inputValue('#lq-l0') === 'Carta por carta.' && !guarda.m.has('mr:' + p1), 'Revisar põe o texto e a tiragem, e tira a cópia da loja');
    await fala(/Publicado na página/, async () => { await p.click('#lq-publicar'); await sim(); }); let eu = await chamar('GET', '/api/eu', null, iris.auth); const itens = eu.pedidos[0].itens; ok(itens.some((i) => i.foto) && itens.length === 3, 'a pessoa publica no app, com a foto das cartas', itens.length);
    ok(!['mp:', 'ms:', 'mr:'].some((k) => guarda.m.has(k + p1)) && (await muse('/pedidos/' + c6(p1))).status === 404, 'respondido, tudo dele sai da ponte');

    // ---- 4. publicar
    const cod = await dono('POST', '/codigo', {}); await t.escrever(777, cod.comando); ok((await dono('GET', '')).telegram, 'bot ligado');
    await areasDaPonte(p, ['gestao', 'apresentacao', 'pedidos', 'rascunhos', 'publicar']);
    const s2 = (await muse('/rascunhos/sortear', { pedido: c6(p2), quantidade: 2 })).sorteio, resp = { pedido: c6(p2), texto: 'Resposta da ponte.', tiragens: [{ id: s2.id, leitura: 'Duas cartas.' }] };
    ok((await muse('/publicar/resposta', Object.assign({ confirmar: 'abcdef' }, resp))).nada_foi_feito_ainda, 'código inventado não publica'); r = await muse('/publicar/resposta', resp); ok(r.nada_foi_feito_ainda && r.sera_gasto === preco0 + ' créditos' && r.pergunta === 'pergunta-da-noa' && r.texto_do_final === resp.texto && r.tiragens[0].leitura === 'Duas cartas.', 'mostra pedido, gasto e resposta inteira', r);
    const antes = (await dono('GET', '')).pedidos.find((x) => x.id === p2); ok(antes.estado === 'novo', 'e nada foi publicado'); t.passar(31 * 60000); ok((await muse('/publicar/resposta', Object.assign({ confirmar: r.codigo }, resp))).nada_foi_feito_ainda, 'o código vence em 30 minutos');
    r = await muse('/publicar/resposta', resp); ok((await muse('/publicar/resposta', Object.assign({}, resp, { texto: 'Outra', confirmar: r.codigo }))).nada_foi_feito_ainda, 'texto trocado depois do sim não passa');
    r = await muse('/publicar/resposta', resp); let f; const saiu = await t.novas(async () => { f = await muse('/publicar/resposta', Object.assign({ confirmar: r.codigo }, resp)); }); ok(f.publicado && f.cartas_sem_foto === 0, 'com o código, publica, com as fotos', f);
    ok(/A Muse publicou a sua resposta no pedido/.test(t.falas(saiu, 777)) && !/Resposta da ponte|pergunta-da-noa/.test(t.falas(saiu)), 'o bot avisa, sem a pergunta nem a resposta', t.falas(saiu));
    eu = await chamar('GET', '/api/eu', null, noa.auth); const priv = await selo.cofreDecifrar(noa.k, noa.priv), it = eu.pedidos[0].itens, abre = (i) => selo.seloAbrir(priv, i.selo); ok(eu.pedidos[0].estado === 'publicado' && (await abre(it[it.length - 1])).texto === resp.texto && (await abre(it[0])).partes.every((x) => x[0] > 1000) && !/Resposta da ponte/.test(JSON.stringify([...guarda.m])), 'a pessoa abre a resposta, e o servidor não a guarda legível');
    ok((await muse('/publicar/resposta', Object.assign({ confirmar: r.codigo }, resp))).status === 404 && eu.saldo.reservado === 0, 'só uma vez: respondido não se publica de novo');
    const reg = (await dono('GET', '/ponte')).registro, tem = (x, y) => reg.some((z) => z.acao.includes(x) && z.resultado.startsWith(y)); ok(tem('publicar a resposta do pedido ' + c6(p2), 'atendida') && tem('mostrar a resposta do pedido ' + c6(p2), 'atendida') && tem('guardar rascunho', 'atendida') && tem('propor mudança', 'atendida') && tem('ler um pedido', 'atendida') && tem('publicar uma mudança proposta', 'feito') && tem('ler um pedido', 'recusada'), 'o registro diz cada passo', reg); ok(!/Íris|Noa|casa|Resposta da/.test(JSON.stringify(reg)), 'e não guarda nome nem texto');

    // ---- rascunho começado, limite do dia e desligar
    const p4 = await pede(noa, 'pergunta', 'outra-pergunta'); await em(async () => { await ljAtualizar(); await pmSincronizar(); }); ok(mp().join() === p4, 'pedido novo chega quando a loja atualiza'); const r4 = { pedido: c6(p4), texto: 'Oi.' };
    await agir({ acao: 'responder', id: p4, item: selo.seloSorte(6), selo: await selo.seloFechar(noa.pub, { texto: 'meu' }) }); ok((await muse('/publicar/resposta', r4)).status === 409, 'com rascunho começado no app, não publica'); await agir({ acao: 'descartar', id: p4 });
    for (const [k, v] of guarda.m) if (k.startsWith('lim:') && v.n === 1 && v.ate - t.loja.agora() > 3600000 * 20) { v.n = 20; guarda.m.set(k, v); } r = await muse('/publicar/resposta', r4); r = await muse('/publicar/resposta', Object.assign({ confirmar: r.codigo }, r4)); ok(r.status === 429 && (await dono('GET', '')).pedidos.find((x) => x.id === p4).estado === 'novo', 'passou de 20 publicações no dia: para', r);
    r = await muse('/rascunhos/guardar', r4); await muse('/rascunhos/guardar', Object.assign({ confirmar: r.codigo }, r4)); ok(guarda.m.has('mr:' + p4), 'outro rascunho');
    await areasDaPonte(p, ['gestao', 'apresentacao']); ok(!mp().length && !guarda.m.has('mr:' + p4) && (await muse('/publicar/resposta', r4)).status === 403, 'sem Pedidos, as cópias saem');
    await areasDaPonte(p, ['gestao', 'apresentacao', 'pedidos', 'rascunhos']); ok(mp().length === 1, 'com Pedidos de novo, voltam'); r = await muse('/rascunhos/guardar', r4); await muse('/rascunhos/guardar', Object.assign({ confirmar: r.codigo }, r4)); ok(guarda.m.has('mr:' + p4), 'e um rascunho à espera');

    // ---- 5. apagar a chave antiga, em Perfil e ajustes, Assistentes, Muse
    ok(await p.locator('#la-ponte, #tela-loja-ponte').count() === 0, 'a tela e o botão da ponte saíram');
    await tela('muse'); await p.waitForFunction(() => /ainda pode ler os números, propor mudanças na loja, ler os pedidos e deixar rascunhos/.test(document.getElementById('mu-ponte-d').textContent)); ok(/crie a caixa e ligue nela: Números da loja, Editar a loja e Pedidos da loja/.test(await p.innerText('#mu-ponte-d')), 'a caixa diz o que a chave antiga pode, e o que ligar antes'); await a11y('Caixa da Muse, com a chave antiga'); await foto('muse-chave-antiga');
    await p.click('#mu-ponte-apagar'); await p.waitForSelector('#dialogo[open]'); ok(/1 rascunho/.test(await p.innerText('#dlg-texto')), 'a pergunta diz o que some'); await p.click('#dlg-nao'); await p.waitForTimeout(400); ok((await muse('/pedidos/abertos')).status === 200, 'desistiu: nada muda');
    await ctx.setOffline(true); await fala(/Não consegui/, async () => { await p.click('#mu-ponte-apagar'); await sim(); }); ok(await p.isVisible('#mu-ponte-apagar'), 'sem internet, diz e o botão continua'); await ctx.setOffline(false);
    await fala(/Chave antiga da ponte apagada/, async () => { await p.click('#mu-ponte-apagar'); await sim(); }); ok(!mp().length && !guarda.m.has('mr:' + p4) && (await muse('/pedidos/abertos')).status === 401, 'apagada: a chave morre e nada fica'); ok(await p.isHidden('#mu-ponte') && await em(() => document.activeElement.id) === 'mu-titulo' && !(await em(() => guardado(PN_HA, false) || guardado(PN_PAR, null))), 'o aviso some, o foco vai para o título, e nada sobra no aparelho'); await a11y('Caixa da Muse, sem a chave antiga');
    await chaveDaPonte(p); await em((k) => localStorage.removeItem(k), 'anima.lojaPonte'); await tela('inicio'); await tela('muse'); await p.waitForSelector('#mu-ponte-apagar:visible'); ok(true, 'sem a marca no aparelho, a loja conta que há chave');
    ok((await chamar('DELETE', '/api/eu', {}, noa.auth)).ok && ![...guarda.m.keys()].some((k) => k.includes(p4)), 'quem apaga os dados some da ponte também');
    ok(!erros.length && !t.falhas.length, 'nenhum erro', [erros, t.falhas]);
    console.log('\n' + feitos + ' conferências, todas certas.');
  } finally { await nav.close(); srv.close(); srv.closeAllConnections(); t.fechar(); }
})().catch((e) => { console.log('FALHOU: ' + (e.stack || e)); process.exit(1); });
