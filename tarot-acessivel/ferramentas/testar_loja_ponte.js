// Teste da ponte com a Muse: node tarot-acessivel/ferramentas/testar_loja_ponte.js [pasta para as fotos]
// Servidor e Telegram de mentira, dados inventados. Não substitui a Cloudflare, a Muse, o aparelho nem o leitor de tela.
const assert = require('assert'), path = require('path');
const { chromium } = require('playwright');
const { montar, WEB } = require('./loja_de_teste.js');
const { servir, auditar } = require('../../_padroes/a11y/auditar.js');
let feitos = 0;
const ok = (c, nome, extra) => { assert(c, nome + (extra === undefined ? '' : ': ' + JSON.stringify(extra))); feitos++; console.log('ok: ' + nome); };
const HORA = 3600000, RESUMO = '/api/ponte/gestao/resumo';

(async () => {
  const t = await montar(), { selo, chamar, guarda, loja } = t, srv = await servir(WEB), nav = await chromium.launch();
  try {
    const app = selo.seloSorte(32), par = await selo.seloPar(), dono = (m, c, b, k) => chamar(m, '/api/dono' + c, b, k || app), agir = (o) => dono('POST', '/acao', o);
    let vez = 0; const muse = (c, k, m, corpo) => chamar(m || 'GET', c || RESUMO, corpo, k, { 'cf-connecting-ip': '10.9.' + (vez >> 8) + '.' + (vez++ & 255) });
    const nova = () => 'ponte_' + selo.seloSorte(32), por = (k) => dono('POST', '/ponte', { fazer: 'chave', resumo: t.sha('loja-ponte:' + k) }), fazer = (f, mais) => dono('POST', '/ponte', Object.assign({ fazer: f }, mais));
    const recusada = (r) => r.status === 401 && r.erro === 'Acesso recusado.' && Object.keys(r).length === 2;

    // ---- desligada de fábrica
    ok(recusada(await muse(RESUMO, nova())), 'loja sem dono: recusa');
    await dono('POST', '/ativar', { prova: t.sha('anima-loja:' + t.TOKEN), pub: par.pub });
    await dono('PUT', '/config', { pix: { chave: 'teste@exemplo.com', tipo: 'email', nome: 'Pessoa Teste', cidade: 'Olinda' } });
    let v = await dono('GET', '/ponte'); ok(!v.ligada && !v.chave && !v.areas.length && !v.registro.length, 'nasce desligada, sem chave nem permissão', v);
    for (const k of [undefined, '', nova(), app, 'undefined', '0'.repeat(64)]) ok(recusada(await muse(RESUMO, k)), 'desligada: recusa ' + (k === app ? 'até a chave do app' : 'chave ' + String(k).slice(0, 9)));
    ok(!guarda.m.has('ponteReg'), 'sem ponte criada, as tentativas não gastam gravação');
    ok((await fazer('ligar')).status === 409 && (await chamar('GET', '/api/dono/ponte', null, nova())).status === 401, 'sem chave não liga, e só quem atende mexe');

    // ---- dados inventados, com tudo o que não pode sair
    const pub = await chamar('GET', '/api/loja'), segredos = [];
    const cliente = async (nome) => { const c = await selo.seloCliente(nome, 'contato-secreto', pub.dono), r = await chamar('POST', '/api/cadastro', Object.assign({ aceite: 5 }, c.corpo), null, { 'cf-connecting-ip': nome }); assert(r.status === 200, r.erro); const l = await selo.seloLink(c.segredo), id = (await dono('GET', '')).clientes.find((x) => x.nome === nome).id; segredos.push(nome, nome.split(' ')[0], id); return { id, pub: c.corpo.pub, auth: l.auth }; };
    const iris = await cliente('Íris Inventada'), noa = await cliente('Noa Inventade'), pac = pub.pacotes[0];
    const compra = async (c, avisa) => { const id = selo.seloSorte(6); segredos.push(id); assert((await chamar('PUT', '/api/compra/' + id, { pacote: pac.id, valor: pac.valor, creditos: pac.creditos }, c.auth)).status === 200); if (avisa) assert((await chamar('POST', '/api/compra/' + id + '/paguei', {}, c.auth)).status === 200); return id; };
    for (const c of [iris, noa]) { await agir({ acao: 'aprovar', id: await compra(c, true) }); await agir({ acao: 'ajuste', cliente: c.id, creditos: 500, motivo: 'motivo-secreto', ref: selo.seloSorte(6) }); }
    await compra(iris, true); await compra(noa);
    const serv = (id) => pub.servicos.find((s) => s.id === id), pede = async (c, s) => { const id = selo.seloSorte(6), o = { pergunta: 'pergunta-secreta', nascimento: { data: '1990-03-25', lugar: 'lugar-secreto' } }; segredos.push(id, id.slice(0, 6)); const r = await chamar('PUT', '/api/pedido/' + id, { dono: pub.dono, servico: s, preco: serv(s).preco, cif: await selo.seloFechar(pub.dono, o), copia: await selo.seloFechar(c.pub, o) }, c.auth); assert(r.status === 200, r.erro); return id; };
    const ps = []; for (const [c, s] of [[iris, 'pergunta'], [iris, 'mapa'], [noa, 'pergunta'], [noa, 'mapa'], [noa, 'pergunta'], [iris, 'pergunta']]) ps.push(await pede(c, s));
    const prazo = (id, h) => { const k = [...guarda.m.keys()].find((x) => x.startsWith('p:') && x.endsWith(id)), p = guarda.m.get(k); p.prazo = Date.now() + h * HORA; guarda.m.set(k, p); };
    prazo(ps[0], -1); prazo(ps[1], 10); prazo(ps[2], 50); prazo(ps[3], 200); await agir({ acao: 'aceitar', id: ps[2] }); await agir({ acao: 'recusar', id: ps[4], motivo: 'motivo-secreto' });
    await agir({ acao: 'responder', id: ps[5], item: selo.seloSorte(6), selo: await selo.seloFechar(iris.pub, { texto: 'resposta-secreta' }) }); await agir({ acao: 'publicar', id: ps[5] });
    const est = (await dono('GET', '')).pedidos.map((p) => p.estado).sort().join(); ok(est === 'aceito,novo,novo,novo,publicado,recusado', 'cenário pronto', est);

    // ---- ligada: só números
    const k1 = nova(); v = await por(k1); ok(v.ligada && v.chave && v.areas.join() === 'gestao' && !JSON.stringify(v).includes(t.sha('loja-ponte:' + k1)), 'criar liga, só com gestão, e o resumo da chave não volta');
    ok(!JSON.stringify([...guarda.m]).includes(k1) && JSON.stringify([...guarda.m]).includes(t.sha('loja-ponte:' + k1)), 'no servidor fica só o resumo');
    let r = await muse(RESUMO, k1); ok(r.status === 200 && r.area === 'gestao', 'com a chave, lê', r);
    const pe = r.pedidos; ok(pe.sem_resposta === 4 && pe.prazos.vencidos === 1 && pe.prazos.vencem_em_24h === 1 && pe.prazos.vencem_em_72h === 2, 'prazos: vencido, 24 e 72 horas', pe);
    ok(pe.por_estado.novo === 3 && pe.por_estado.aceito === 1 && pe.por_estado.publicado === 1 && pe.por_estado.recusado === 1, 'pedidos por estado', pe.por_estado);
    const de = (n) => pe.por_servico.find((x) => x.servico === serv(n).nome); ok(de('pergunta').total === 4 && de('pergunta').sem_resposta === 2 && de('mapa').total === 2, 'pedidos por serviço', pe.por_servico);
    const f = (await dono('GET', '')).resumo; ok(r.mes.vendas === 2 && r.mes.entrou_em_centavos === 2 * pac.valor && r.mes.creditos_vendidos === 2 * pac.creditos && r.mes.pedidos_respondidos === 1 && r.creditos_por_entregar.livres === f.livres && r.creditos_por_entregar.reservados === f.reservados, 'mês e créditos iguais aos do Ânima', [r.mes, f]);
    ok(r.alertas.pagamentos_para_conferir === 1 && r.alertas.pagamentos_para_conferir_ha_mais_de_24h === 0 && r.loja.situacao === 'aberta', 'pagamento para conferir é só a contagem', r.alertas);

    const limpo = (o) => { const s = JSON.stringify(o); return segredos.concat('secret', 'teste@exemplo', 'Pessoa Teste', '1990', app, k1, iris.pub, noa.pub, pub.dono, t.TOKEN).filter((x) => s.includes(x)); };
    ok(!limpo(r).length, 'a resposta não tem nome, pergunta, contato, nascimento nem código', limpo(r));
    const nomes = new Set(['gestao', 'America/Sao_Paulo', 'aberta', r.gerado_em, r.mes.mes, ...pub.servicos.map((s) => s.nome)]), soltos = []; (function ve(o) { Object.entries(o).forEach(([k, x]) => { if (k !== 'status' && x && typeof x === 'object') ve(x); else if (typeof x === 'string' && !nomes.has(x)) soltos.push(k + '=' + x); }); })(r); ok(!soltos.length, 'todo texto da resposta é fixo ou nome de serviço à venda', soltos);
    const sv = (await dono('GET', '')).config.servicos.map((s) => (s.id === 'mapa' ? Object.assign({}, s, { nome: 'Mapa da Fulana Secreta', ativo: false }) : s)); assert((await dono('PUT', '/config', { servicos: sv })).status === 200);
    r = await muse(RESUMO, k1); ok(!JSON.stringify(r).includes('Fulana') && r.pedidos.por_servico.some((x) => x.servico === 'Serviços que não estão à venda' && x.total === 2), 'nome de serviço fora da página não sai', r.pedidos.por_servico);
    await dono('PUT', '/config', { pausada: true, volta: '2099-01-20', avisoPausa: 'aviso-secreto' }); r = await muse(RESUMO, k1); ok(r.loja.situacao === 'pausada' && r.loja.volta_em === '2099-01-20' && !JSON.stringify(r).includes('secreto'), 'loja em pausa, com a volta e sem o recado', r.loja); await dono('PUT', '/config', { pausada: false, volta: '' });

    // ---- o que a chave não faz
    r = await muse('/api/ponte', k1); ok(r.areas.join() === 'gestao' && r.rotas.join() === RESUMO && r.limites.por_minuto === 30, 'a raiz diz o que a chave pode', r);
    ok((await muse('/api/ponte/fichas', k1)).status === 404 && (await muse('/api/ponte/consultas', k1)).status === 404 && (await muse('/api/ponte/pedidos/abertos', k1)).status === 403, 'fichas e consultas não existem, e pedidos não vem com a chave');
    const antes = JSON.stringify([...guarda.m].filter(([k]) => !k.startsWith('ponte'))); for (const m of ['POST', 'PUT', 'DELETE']) ok((await muse(RESUMO, k1, m, { x: 1 })).status === 405, m + ' é recusado'); ok(antes === JSON.stringify([...guarda.m].filter(([k]) => !k.startsWith('ponte'))), 'nada da loja mudou');
    ok(recusada(await muse(RESUMO + '?chave=' + k1)) && (await muse(RESUMO + '?mes=2026-01', k1)).status === 400, 'chave no endereço não vale, e a rota não aceita nada nele');
    for (const c of ['/api/dono', '/api/dono/ponte', '/api/eu', '/api/claude/pedido/' + ps[0].slice(0, 6)]) ok((await muse(c, k1)).status === 401, 'a chave da ponte não abre ' + c.replace(/\/[a-f0-9]{6}$/, '/...'));
    const cred = selo.seloSorte(32); await agir({ acao: 'credencial', resumo: t.sha('loja-claude:' + cred) }); ok(recusada(await muse(RESUMO, cred)) && recusada(await muse(RESUMO, app)), 'nem a credencial do Claude nem a chave do app abrem a ponte');
    ok((await fazer('areas', { areas: ['fichas'] })).status === 400 && (await fazer('areas', { areas: ['pedidos'] })).status === 409, 'área que não existe não entra, e chave antiga não abre pedidos'); await fazer('areas', { areas: [] }); ok((await muse(RESUMO, k1)).status === 403 && !(await muse('/api/ponte', k1)).areas.length, 'sem a permissão de gestão, não lê'); await fazer('areas', { areas: ['gestao'] });
    ok((await fetch(t.base + RESUMO, { headers: { Authorization: 'Bearer ' + k1, Origin: 'https://exemplo.com' } })).status === 403, 'site de fora não usa a ponte pelo navegador');

    // ---- trocar, desligar, revogar
    const k2 = nova(); await por(k2); ok(recusada(await muse(RESUMO, k1)) && (await muse(RESUMO, k2)).status === 200, 'chave trocada: a antiga não vale, a nova vale');
    await fazer('desligar'); const des = await muse(RESUMO, k2), err = await muse(RESUMO, nova()); ok(recusada(des) && JSON.stringify(des) === JSON.stringify(err) && JSON.stringify(await muse('/api/ponte/nada', k2)) === JSON.stringify(err), 'desligada responde igual a chave errada');
    const k3 = nova(); ok(!(await por(k3)).ligada && recusada(await muse(RESUMO, k3)), 'trocar com a ponte desligada não liga'); await fazer('ligar'); ok((await muse(RESUMO, k3)).status === 200, 'ligada de novo, lê');
    await fazer('revogar'); const rev = await muse(RESUMO, k3); ok(recusada(rev) && JSON.stringify(rev) === JSON.stringify(err) && (await fazer('ligar')).status === 409 && recusada(await muse(RESUMO, k3)), 'revogada recusa igual, e ligar não a traz de volta');

    // ---- registro
    await fetch(t.base + '/api/ponte/endereco-secreto?x=secreto', { headers: { Authorization: 'Bearer chave-secreta' } }); const k4 = nova(); await por(k4); await muse('/api/ponte/caminho-secreto', k4); await muse(RESUMO, k4);
    v = await dono('GET', '/ponte'); const reg = v.registro, tem = (a, b) => reg.some((x) => x.acao === a && x.resultado.startsWith(b));
    ok(tem('ler os números da loja', 'atendida') && tem('tentativa de entrar', 'recusada: chave errada') && tem('tentativa de entrar', 'recusada: ponte desligada') && tem('tentativa de entrar', 'recusada: não há chave') && tem('trocar a chave', 'feito') && tem('revogar a chave', 'feito') && tem('pedir algo que não existe', 'recusada'), 'o registro diz a ação e o resultado', reg);
    ok(reg.every((x) => Object.keys(x).sort().join() === 'acao,n,quando,resultado' && x.quando > 0) && !limpo(reg).length && !limpo(guarda.m.get('ponteReg')).length && !JSON.stringify(guarda.m.get('ponteReg')).includes(k4), 'o registro só tem data, ação, resultado e quantas vezes', reg);
    ok(reg.every((x, i) => !i || reg[i - 1].quando >= x.quando), 'o mais novo vem primeiro');

    // ---- limites
    t.passar(61000); let cod = []; for (let i = 0; i < 32; i++) cod.push((await muse(RESUMO, k4)).status); ok(cod.slice(0, 30).every((c) => c === 200) && cod[30] === 429 && cod[31] === 429, 'passou de 30 por minuto: espera', cod);
    t.passar(61000); ok((await muse(RESUMO, k4)).status === 200, 'um minuto depois, volta');
    cod = []; for (let i = 0; i < 32; i++) cod.push((await chamar('GET', RESUMO, null, nova(), { 'cf-connecting-ip': '10.1.1.1' })).status); ok(cod[29] === 401 && cod[30] === 429, 'quem erra a chave também é freado', cod); ok((await muse(RESUMO, k4)).status === 200, 'e isso não trava quem tem a chave');
    const g = guarda.m.get('ponte'); g.uso.n = 500; guarda.m.set('ponte', g); t.passar(61000); r = await muse(RESUMO, k4); ok(r.status === 429 && /hoje/.test(r.erro), 'passou do limite do dia: só amanhã', r); t.passar(24 * HORA); ok((await muse(RESUMO, k4)).status === 200, 'no outro dia, volta');
    ok((await dono('GET', '/ponte')).registro.some((x) => x.resultado === 'recusada: limite do dia'), 'o limite aparece no registro');
    for (let i = 0; i < 130; i++) await muse(RESUMO, nova()); ok((await dono('GET', '/ponte')).registro.length < 40 && guarda.m.get('ponteReg').some((x) => x.n === 100), 'muita tentativa errada soma numa linha e para de gravar em 100');
    t.passar(91 * 24 * HORA); ok(!(await dono('GET', '/ponte')).registro.length, 'o registro de mais de 90 dias some');

    // ---- outro aparelho
    const app2 = selo.seloSorte(32); await dono('POST', '/ativar', { prova: t.sha('anima-loja:' + t.TOKEN), pub: par.pub }, app2); v = await dono('GET', '/ponte', null, app2); ok(!v.ligada && !v.chave && recusada(await muse(RESUMO, k4)), 'loja ligada em outro aparelho: a chave cai');
    ok((await dono('DELETE', '', undefined, app2)).ok && !guarda.m.size, 'encerrar a loja apaga a ponte também');

    // ---- a tela
    const ctx = await nav.newContext({ viewport: { width: 390, height: 844 }, locale: 'pt-BR' }), p = await ctx.newPage(), erros = [];
    await p.addInitScript((u) => { window.__servidorLoja = u; }, t.base); p.on('pageerror', (e) => erros.push(String(e)));
    await p.goto('http://127.0.0.1:' + srv.address().port + '/index.html?teste=1'); await p.waitForTimeout(900);
    const tela = async (n) => { await p.evaluate((x) => ir(x), n); await p.waitForTimeout(400); }, foco = () => p.evaluate(() => document.activeElement.id);
    const sim = async (x) => { await p.waitForSelector('#dialogo[open]'); if (x !== undefined) await p.fill('#dlg-campo', x); await p.click('#dlg-sim'); };
    await p.evaluate(() => { window.__falas = []; const f = falar; falar = (x, u) => { window.__falas.push(x); f(x, u); }; });
    const fala = async (re, fazer) => { await p.evaluate(() => { window.__falas = []; }); await fazer(); await p.waitForFunction((s) => window.__falas.some((x) => new RegExp(s).test(x)), re.source, { timeout: 15000 }).catch(async () => { throw new Error('não falou ' + re + '; falou: ' + JSON.stringify(await p.evaluate(() => window.__falas))); }); };
    const a11y = async (n) => { const x = await p.evaluate('(() => {' + auditar.toString() + ';return auditar("tela-" + telaAtual); })()'); ok(!x.falhas.length, 'acessível: ' + n, x.falhas); };
    const foto = async (n) => { if (process.argv[2]) await p.screenshot({ path: path.join(process.argv[2], n + '.jpg'), type: 'jpeg', quality: 70, fullPage: true }); };
    await tela('loja'); await p.fill('#lj-token', t.TOKEN); await fala(/Loja ligada/, async () => { await p.click('#lj-ligar'); await p.waitForTimeout(300); if (await p.$('#dialogo[open]')) await sim(); });
    await tela('loja-ajustes'); await p.click('#la-ponte'); await p.waitForFunction(() => /desligada e não há chave/.test(document.getElementById('pn-estado').textContent));
    ok(await p.isHidden('#pn-chave-caixa') && await p.isHidden('#pn-revogar') && /só números/.test(await p.innerText('#tela-loja-ponte')), 'a tela abre desligada e diz o que a Muse vê'); await a11y('ponte desligada'); await foto('ponte-desligada');
    await fala(/Chave criada, ponte ligada/, async () => { await p.click('#pn-criar'); await sim(); }); const c1 = await p.inputValue('#pn-chave');
    ok(/^ponte_[a-f0-9]{64}$/.test(c1) && await foco() === 'pn-copiar' && (await muse(RESUMO, c1)).status === 200, 'a chave criada na tela funciona, e o foco vai para Copiar'); await a11y('chave nova'); await foto('ponte-chave');
    await fala(/Cole só na tela segura/, () => p.click('#pn-copiar')); ok(await p.evaluate(() => window.__teste.copiado) === c1, 'copiar leva a chave inteira');
    ok(!JSON.stringify(await p.evaluate(() => Object.assign({}, localStorage))).includes(c1), 'a chave não fica guardada no aparelho');
    await fala(/saiu da tela/, () => p.click('#pn-pronto')); ok(await p.inputValue('#pn-chave') === '' && await p.isHidden('#pn-chave-caixa'), 'Já colei tira a chave da tela');
    await fala(/Chave trocada/, async () => { await p.click('#pn-criar'); await sim(); }); const c2 = await p.inputValue('#pn-chave'); await tela('loja-ajustes'); ok(await p.evaluate(() => document.getElementById('pn-chave').value) === '' && recusada(await muse(RESUMO, c1)) && (await muse(RESUMO, c2)).status === 200, 'sair da tela apaga a chave, e a antiga não vale');
    await tela('loja-ponte'); await p.waitForSelector('#pn-painel:not([hidden])'); ok(await p.inputValue('#pn-chave') === '' && /ler os números da loja, atendida/.test(await p.innerText('#pn-registro')), 'a chave não volta, e o registro mostra as leituras'); await foto('ponte-ligada');
    await fala(/não pode ler os números/, () => p.click('#pn-gestao')); ok((await muse(RESUMO, c2)).status === 403, 'desmarcar Gestão recusa'); await fala(/A Muse pode ler/, () => p.click('#pn-gestao'));
    await fala(/Ponte desligada/, () => p.click('#pn-ligar')); ok(recusada(await muse(RESUMO, c2)), 'desligar na tela recusa'); await fala(/Ponte ligada\./, () => p.click('#pn-ligar')); ok((await muse(RESUMO, c2)).status === 200, 'ligar na tela volta');
    await fala(/Chave da ponte revogada/, async () => { await p.click('#pn-revogar'); await sim(); }); ok(recusada(await muse(RESUMO, c2)) && await p.isHidden('#pn-revogar'), 'revogar na tela recusa'); await a11y('depois de revogar');
    await fala(/Chave criada, ponte ligada/, async () => { await p.click('#pn-criar'); await sim(); }); const c3 = await p.inputValue('#pn-chave'); await tela('loja-ajustes');
    await ctx.setOffline(true); await fala(/Sem resposta da loja/, async () => { await p.click('#la-esquecer'); await sim(); }); ok(await p.evaluate(() => !!ljEu()), 'sem internet e com chave viva, não tira a loja do aparelho'); await ctx.setOffline(false); await fala(/Tirei deste aparelho/, async () => { await p.click('#la-esquecer'); await sim(); }); ok(recusada(await muse(RESUMO, c3)), 'tirar a loja deste aparelho revoga a chave');
    ok(!erros.length && !t.falhas.length, 'nenhum erro', [erros, t.falhas]);
    console.log('\n' + feitos + ' conferências, todas certas.');
  } finally { await nav.close(); srv.close(); srv.closeAllConnections(); t.fechar(); }
})().catch((e) => { console.log('FALHOU: ' + (e.stack || e)); process.exit(1); });
