// Teste da caixa da Muse no conector: node tarot-acessivel/ferramentas/testar_conector_muse.js [pasta para as fotos]
// Duas caixas ligadas ao mesmo tempo, a do Claude e a da Muse: prova que uma não lê nem muda a outra e que só vai ficha autorizada.
// O app no Chromium, com a loja, o Telegram e o conector de mentira, no Node. Só dados inventados. Não substitui o teste na Cloudflare, na Muse nem no aparelho.
const path = require('path'), assert = require('assert');
const { chromium } = require('playwright');
const { montar, montarConector, WEB } = require('./loja_de_teste.js');
const { servir, auditar } = require('../../_padroes/a11y/auditar.js');
let feitos = 0;
const ok = (c, nome, extra) => { assert(c, nome + (extra === undefined ? '' : ': ' + JSON.stringify(extra))); feitos++; console.log('ok: ' + nome); };

(async () => {
  const t = await montar(), { selo, chamar } = t, con = await montarConector(t.guarda.constructor, t.atender), srv = await servir(WEB), nav = await chromium.launch();
  try {
    const p = await nav.newPage({ viewport: { width: 400, height: 900 }, locale: 'pt-BR' }), erros = [];
    p.on('pageerror', (e) => erros.push(String(e)));
    await p.addInitScript(([l, c]) => {
      window.__servidorLoja = l; window.__servidorConector = c; if (localStorage.getItem('teste.semeado')) return; localStorage.setItem('teste.semeado', '1');
      const f = (id, nome, mais) => Object.assign({ id, nome, nasc: '1990-03-25', hora: '10:00', lugar: 'Olinda', notas: '', criado: 1 }, mais);
      const item = (id, tipo, titulo, texto) => ({ id, tipo, titulo, pergunta: '', texto, data: 1700000000000, nota: '', recado: '' });
      const q = (id, cid, pergunta, itens) => ({ id, consulenteId: cid, data: 1700000000000, tema: '', pergunta, oraculos: ['iching'], nota: 'anotacao-' + id, recado: '', proxima: '', v2: 1, encerrada: 1700000000000, itens });
      localStorage.setItem('tarot.cfg', JSON.stringify({ oraculista: 'Lia Leitora', pixChave: 'teste@exemplo.com', pixTipo: 'email', pixNome: 'Pessoa Teste', pixCidade: 'Olinda' }));
      localStorage.setItem('tarot.consulentes', JSON.stringify([f('c1', 'Íris Inventada', { notas: 'Falou da Noá Inventade e do trabalho.' }), f('c2', 'Noa Inventade'), f('c9', 'Rui Reservado', { semClaude: true }), f('c4', 'Íris Inventada da Silva')]));
      localStorage.setItem('tarot.consultas', JSON.stringify([q('q1', 'c1', 'O Rui volta?', [item('i1', 'iching', 'Hexagrama 1', 'O Criativo'), item('i2', 'sinastria', 'Sinastria de Íris e Fulano', 'Nascimento de Fulano Terceiro em 1988')]), q('q2', 'c2', 'Segredo de Noa', [item('i3', 'iching', 'Hexagrama 2', 'O Receptivo')])]));
      const ag = (texto, consulente_id, consulente) => ({ quando: 5, v: { texto, data: '2030-01-01', hora: '', consulente_id, consulente, feito: false, perfil: 'p1' } });
      localStorage.setItem('tarot.memoria', JSON.stringify({ agenda: { a1: ag('ligar para combinar', 'c1', 'Íris Inventada'), a2: ag('segredo da agenda', 'c2', 'Noa Inventade'), a3: ag('avisar o Rui', '', '') }, diario: { d1: { quando: 5, v: { texto: 'Dia de sol', data: '2030-01-01', tipo: 'dia', perfil: 'p1' } }, d2: { quando: 5, v: { texto: 'Conversa com Noa', data: '2030-01-02', tipo: 'dia', perfil: 'p1' } } } }));
    }, [t.base, con.base]);
    const preparar = () => p.evaluate(() => { window.__falas = []; const f = falar; falar = (x, u) => { window.__falas.push(x); f(x, u); }; A.copiarTexto = (x) => { window.__copiado = x; return true; }; });
    await p.goto('http://127.0.0.1:' + srv.address().port + '/index.html'); await p.waitForTimeout(1200); await preparar();
    const fala = async (re, fazer) => { await p.evaluate(() => { window.__falas = []; }); await fazer(); await p.waitForFunction((s) => window.__falas.some((x) => new RegExp(s).test(x)), re.source, { timeout: 15000 }).catch(async () => { throw new Error('não falou ' + re + '; falou: ' + JSON.stringify(await p.evaluate(() => window.__falas))); }); return p.evaluate(() => window.__falas.join(' | ')); };
    const em = (f, a) => p.evaluate(f, a), tela = async (id) => { await em((x) => { pilha.length = 0; pilha.push('inicio'); ir(x, true); }, id); await p.waitForTimeout(500); };
    const sim = async (v) => { await p.waitForSelector('#dialogo[open]'); const d = await p.innerText('#dlg-texto'); if (v !== undefined) await p.fill('#dlg-campo', v); await p.click('#dlg-sim'); return d; };
    const a11y = async (n) => { const x = await em('(() => {' + auditar.toString() + ';return auditar("tela-" + telaAtual); })()'); ok(!x.falhas.length, 'acessível: ' + n, x.falhas); };
    const foto = async (n) => { if (process.argv[2]) await p.screenshot({ path: path.join(process.argv[2], n + '.jpg'), type: 'jpeg', quality: 70, fullPage: true }); };
    const ficha = async (id) => { await em((c) => { csVendoC = c; }, id); await tela('consulente'); await em(() => { document.getElementById('cn-mais-det-corpo').hidden = false; }); };
    const troca = () => em(() => muSincronizar());

    // ---- as duas portas
    const chaveC = await em(() => cnChave()), caixaDe = (k) => Object.values(con.caixas).find((c) => c.chave === k), ler = async (r) => { const x = r.result.content[0].text; if (r.result.isError) return { erro: x }; try { return JSON.parse(x); } catch (e) { return x; } };
    const rpc = (method, params) => JSON.stringify({ jsonrpc: '2.0', id: 1, method, params });
    const claude = async (name, args) => ler(await (await fetch(con.base + '/mcp/' + chaveC, { method: 'POST', body: rpc('tools/call', { name, arguments: args || {} }) })).json());
    let chaveM = ''; const porta = (caminho, o = {}) => fetch(con.base + caminho, { method: o.corpo ? 'POST' : o.metodo || 'GET', headers: o.chave === null ? {} : { Authorization: 'Bearer ' + (o.chave || chaveM) }, body: o.corpo });
    const muse = async (name, args) => ler(await (await porta('/muse/mcp', { corpo: rpc('tools/call', { name, arguments: args || {} }) })).json());
    const pedir = async (quem, name, args) => { const r = await quem(name, args); return r.codigo ? quem(name, Object.assign({}, args, { confirmar: r.codigo })) : r; };
    const retratoDe = (k) => JSON.stringify([...caixaDe(k).st.m].filter(([x]) => !['uso', 'aberto'].includes(x)).sort()), chaves = (k, re) => [...caixaDe(k).st.m.keys()].filter((x) => re.test(x));

    // ---- o Claude já em uso
    const senhaC = 'lua pedra e rio', senhaM = 'mar vento e folha';
    await tela('claude-fichas'); await fala(/Senha criada/, async () => { await p.click('#fc-senha'); await sim(senhaC); }); await fala(/3 fichas mandadas/, async () => { await p.click('#fc-mandar'); await sim(); }); await claude('destrancar', { senha: senhaC });
    ok((await claude('listar_fichas')).length === 3 || JSON.stringify(await claude('listar_fichas')).includes('Noa'), 'o Claude lê as fichas dele'); const antesC = retratoDe(chaveC);

    // ---- desligada de fábrica
    await ficha('c1'); ok(await p.isHidden('#cn-muse-caixa'), 'sem a caixa, a ficha não mostra a marca');
    await tela('claude'); await p.click('#b-muse'); await p.waitForTimeout(400); ok(/Desligada/.test(await p.innerText('#mu-estado')) && await p.isHidden('#mu-corpo') && !(await em(() => localStorage.getItem('anima.conectorMuse'))), 'desligada de fábrica'); await a11y('Muse, desligada'); await foto('muse-desligada');
    ok(/fica também com a Meta/.test(await (async () => { let d; await fala(/Caixa criada/, async () => { await p.click('#mu-criar'); d = await sim(); }); return d; })()), 'criar diz o risco');
    chaveM = await p.inputValue('#mu-chave'); const dona = await em(() => muCfg().dona); ok(/^muse_[a-f0-9]{64}$/.test(chaveM) && !chaveM.includes(dona) && !chaveM.includes(chaveC) && await em(() => document.activeElement.id) === 'mu-copiar', 'chave própria, sorteada, e o foco em copiar'); await a11y('Muse, com a chave na tela');
    await tela('inicio'); await tela('muse'); ok(await p.inputValue('#mu-chave') === '' && await p.isHidden('#mu-chave-caixa'), 'a chave some ao sair');
    ok(!/conectorMuse/.test(await em(() => ajustesParaCopia())), 'nada disso entra na cópia de segurança');

    // ---- quem entra por onde
    const s = async (c, o) => (await porta(c, o)).status, lista = rpc('tools/list');
    ok(await s('/muse/mcp', { corpo: lista }) === 200 && await s('/muse/ferramentas') === 200, 'a chave da Muse abre a caixa dela, por MCP e por HTTPS');
    ok(await s('/mcp/' + chaveM, { corpo: lista, chave: null }) === 404 && await s('/api/cofre') === 401 && await s('/api/muse/cofre') === 401 && await s('/api/muse/funcoes') === 401, 'e não abre a do Claude nem o que é do app');
    ok(await s('/muse/mcp', { corpo: lista, chave: chaveC }) === 401 && await s('/muse/mcp', { corpo: lista, chave: dona }) === 401 && await s('/muse/ferramentas', { chave: null }) === 401, 'nem a chave do Claude, nem a do app, nem sem chave entram na da Muse');
    const nCaixas = Object.keys(con.caixas).length, falsa = 'muse_' + 'a'.repeat(64); ok(await s('/muse/mcp', { corpo: lista, chave: falsa }) === 401 && !Object.values(con.caixas).slice(nCaixas).some((c) => c.st.m.size), 'chave inventada é recusada e nada se grava');
    ok(await s('/muse/mcp/' + chaveM, { corpo: lista, chave: null }) === 401, 'chave no endereço, recusada de fábrica');
    await em(() => { document.getElementById('mu-mais-det-corpo').hidden = false; }); await fala(/Aceita também no endereço/, async () => { await p.click('#mu-endereco'); await sim(); }); ok(await s('/muse/mcp/' + chaveM, { corpo: lista, chave: null }) === 200, 'só depois de permitir');
    await fala(/Só aceita a chave no cabeçalho/, () => p.click('#mu-endereco')); ok(await s('/muse/mcp/' + chaveM, { corpo: lista, chave: null }) === 401, 'e volta a recusar');

    // ---- as mesmas funções, todas desligadas
    const nomes = async (c, o) => (await (await porta(c, o)).json()).result.tools, dela = await nomes('/muse/mcp', { corpo: lista }), dele = await nomes('/mcp/' + chaveC, { corpo: lista, chave: null });
    const soDela = ['numeros_loja', 'relatos_loja'];
    ok(JSON.stringify(dela.map((x) => x.name)) === JSON.stringify(dele.map((x) => x.name).concat(soDela)) && dela.length > 45, 'as mesmas ' + dele.length + ' ferramentas do Claude, e mais números e relatos da loja'); ok((await (await porta('/mcp/' + chaveC, { corpo: rpc('tools/call', { name: 'numeros_loja', arguments: {} }), chave: null })).json()).error && !(await claude('listar_funcoes')).desligadas.some((x) => /numeros|relatos/.test(x.id)), 'que na caixa do Claude não existem'); ok(!/Buscar do Claude|O que o Claude pode fazer/.test(JSON.stringify(dela)), 'com os nomes de tela da Muse');
    ok((await muse('listar_funcoes')).ligadas.length === 0 && /desligada\. Só se liga no Ânima, em Claude, Caixa da Muse/.test((await muse('sortear_cartas', { baralho: 'rws', quantidade: 1 })).erro), 'todas desligadas');
    ok(/só desliga/.test((await muse('mudar_funcoes', { ligar: ['sorteio'], senha: senhaM })).erro), 'a conversa não liga');
    const st = retratoDe(chaveC) === antesC; ok(st, 'a caixa do Claude não mudou em nada');

    // ---- senha própria
    await tela('muse'); await fala(/Esta é a senha do Claude/, async () => { await p.click('#mu-senha'); await sim('Lua, pedra e rio!'); }); ok(!(await em(() => muCofre())), 'a senha do Claude é recusada'); await fala(/Senha da Muse criada/, async () => { await p.click('#mu-senha'); await sim(senhaM); });
    await tela('claude-fichas'); await fala(/Esta é a senha da Muse/, async () => { await p.click('#fc-senha'); await sim(senhaM); }); ok(true, 'e a da Muse não serve para o Claude');
    await tela('muse'); await p.click('#mu-funcoes'); await p.waitForTimeout(400); await a11y('O que a Muse pode fazer'); await fala(/Liguei todas, menos as da loja/, () => p.click('#mf-ligar')); ok(!(await p.isChecked('#mf-loja')) && await p.isChecked('#mf-fichas') && await em(() => fnLigada('fichas')), 'Ligar todas não liga a loja'); await foto('muse-funcoes');
    ok(/Senha errada/.test((await muse('destrancar', { senha: senhaC })).erro) && !(await muse('destrancar', { senha: senhaM })).erro, 'cada senha abre só a sua caixa');

    // ---- a trava de autorização
    await tela('muse'); await fala(/0 fichas autorizadas/, async () => { await p.click('#mu-mandar'); await sim(); }); ok(!chaves(chaveM, /^[kh]:/).length && /Nenhuma ficha/.test(await muse('listar_fichas')), 'sem marcar ninguém, nenhuma ficha vai');
    for (const k of ['nasc', 'notas', 'historico']) await fala(/Ligado/, () => p.click('#mu-' + k)); await fala(/Ligado/, async () => { await p.click('#mu-memoria'); await sim(); }); await fala(/Ligado/, async () => { await p.click('#mu-retrato'); await sim(); });
    ok(chaves(chaveM, /^e:agenda:/).length === 0 && chaves(chaveM, /^e:diario:/).length === 1, 'sem autorização, nenhum lembrete com nome vai, e o diário que cita alguém fica de fora', chaves(chaveM, /^e:/));
    await foto('muse-ligada'); await a11y('Muse, ligada');
    await ficha('c1'); ok(!(await p.isChecked('#cn-muse')), 'a marca nasce desligada'); let d; await fala(/já está na caixa da Muse/, async () => { await p.click('#cn-muse'); d = await sim(); }); ok(/só se a pessoa autorizou/.test(d) && /fica também com a Meta/.test(d), 'marcar explica e pergunta'); await a11y('ficha com a marca'); await foto('ficha');
    ok(JSON.stringify(chaves(chaveM, /^h:/)) === '["h:c1"]' && chaves(chaveM, /^e:agenda:/).length === 1, 'vai só a ficha marcada, com o lembrete dela');
    const cru = retratoDe(chaveM); ok(!/Inventad|Hexagrama|trabalho/.test(cru), 'no servidor, tudo cifrado');
    const lida = JSON.stringify(await muse('ler_ficha', { consulente_id: 'c1' })); ok(/Íris Inventada/.test(lida) && /1990-03-25/.test(lida) && /Hexagrama 1/.test(lida), 'a Muse lê a ficha autorizada'); ok(!/Noa|Noá|Rui|Fulano|1988/.test(lida) && /\[fora: outra pessoa\]/.test(lida) && /\[fora: sinastria/.test(lida), 'os outros nomes saem tapados, e a sinastria não vai', lida);
    const tudoM = JSON.stringify([await muse('listar_fichas'), await muse('listar_consultas'), await muse('agenda', { acao: 'listar' }), await muse('diario', { acao: 'ler', mes: '2030-01' }), await muse('tiragens_guardadas', { acao: 'listar' }), await muse('fecho_do_mes', { mes: '2023-11' }), await muse('materiais', { acao: 'listar' }), await muse('cobrancas', { acao: 'listar' })]);
    ok(!/Noa|Rui|Segredo|segredo/.test(tudoM) && /ligar para combinar/.test(tudoM), 'listas e somas só com o que é autorizado', tudoM); const mes = JSON.stringify(await muse('fecho_do_mes', { mes: '2023-11' })), mesC = JSON.stringify(await claude('fecho_do_mes', { mes: '2023-11' })); ok(mes !== mesC, 'o fecho do mês dela conta só a ficha autorizada', [mes, mesC]);
    ok(/Não há ficha autorizada/.test((await muse('criar_consulta', { consulente: 'Noa Inventade', novo: true, pergunta: 'x', tiragens: [{ baralho: 'rws', quantidade: 1 }] })).erro) && /Não há ficha autorizada/.test((await muse('agenda', { acao: 'marcar', consulente: 'Noa Inventade', texto: 'x', data: '2030-02-02' })).erro || ''), 'nome sem ficha autorizada não entra em consulta nem em lembrete');
    // o servidor também recusa, mesmo se o app se enganar
    const http = (m, c, b) => fetch(con.base + '/api/muse' + c, { method: m, headers: { Authorization: 'Bearer ' + dona }, body: JSON.stringify(b) }).then((r) => r.status);
    ok(await http('PUT', '/ficha/c2', { resumo: 'x', ficha: 'y' }) === 403 && await http('PUT', '/consulta/q2', { cif: 'x' }) === 403, 'o servidor recusa ficha e consulta sem a marca');
    await ficha('c9'); await fala(/Nunca mandar esta ficha/, () => p.click('#cn-muse')); ok(!(await p.isChecked('#cn-muse')), 'Nunca mandar esta ficha vale mais');

    // ---- trocas: cada caixa com a sua busca
    const antes = retratoDe(chaveC); let r = await muse('criar_consulta', { consulente: 'Íris Inventada', pergunta: 'Pela Muse?', tiragens: [{ baralho: 'rws', quantidade: 3 }] }); ok(r.consulta_id, 'a Muse cria consulta para quem está autorizado', r);
    r = await muse('editar_ficha', { consulente_id: 'c1', lugar: 'Recife' }); ok(r.nada_mudou_ainda && r.codigo, 'corrigir vai em duas etapas'); await muse('editar_ficha', { consulente_id: 'c1', lugar: 'Recife', confirmar: r.codigo });
    r = await claude('editar_ficha', { consulente_id: 'c1', hora: '11:11' }); await claude('editar_ficha', { consulente_id: 'c1', hora: '11:11', confirmar: r.codigo }); const semPedido = (x) => JSON.stringify(JSON.parse(x).filter(([k]) => !k.startsWith('p:'))); ok(semPedido(retratoDe(chaveC)) === semPedido(antes) && chaves(chaveC, /^p:/).length === 1 && !(await muse('pedidos', { acao: 'listar' })).some((x) => /hora/.test(x.pedido)), 'o que uma pede não aparece na outra');
    await tela('claude-fichas'); const falouC = await fala(/mudança feita/, () => p.click('#fc-buscar')); let c1 = await em(() => csConsulente('c1')); ok(c1.hora === '11:11' && c1.lugar === 'Olinda' && !/Recife|Pela Muse/.test(falouC) && chaves(chaveM, /^p:/).length === 1, 'Buscar do Claude não traz o que é da Muse');
    await tela('muse'); await fala(/Nada mudou\. O que a Muse pediu continua esperando/, async () => { await p.click('#mu-buscar'); await p.waitForSelector('#dialogo[open]'); d = await p.innerText('#dlg-texto'); await p.click('#dlg-nao'); }); ok(/^A Muse pediu: .*consulta de Íris Inventada.*Corrigir a ficha/s.test(d) && (await em(() => csConsulente('c1').lugar)) === 'Olinda', 'Buscar da Muse diz a lista, e o não deixa tudo como está', d);
    await fala(/^Da Muse\..*mudança feita.*consulta nova/, async () => { await p.click('#mu-buscar'); await sim(); }); c1 = await em(() => csConsulente('c1')); ok(c1.lugar === 'Recife' && c1.hora === '11:11' && await em(() => consultas.some((q) => q.pergunta === 'Pela Muse?' && q.consulenteId === 'c1')) && /Da Muse/.test(await p.innerText('#mu-resultado')), 'com o sim, entra, e a tela diz que veio da Muse');
    await em(() => muFila); await fala(/não pediu nada novo/, () => p.click('#mu-buscar')); ok(true, 'buscar de novo não repete');

    // ---- apagar em duas etapas
    const ag = (await muse('agenda', { acao: 'marcar', texto: 'regar as plantas', data: '2030-03-03' })); r = await muse('agenda', { acao: 'apagar', id: ag.id }); ok(r.nada_mudou_ainda && /regar as plantas/.test(r.vai) && chaves(chaveM, new RegExp('^e:agenda:' + ag.id)).length === 1, 'apagar lembrete também mostra antes', [ag, r]); ok(!(await muse('agenda', { acao: 'apagar', id: ag.id, confirmar: r.codigo })).erro, 'e apaga só com o código');
    r = await muse('apagar_ficha', { consulente_id: 'c1' }); await muse('apagar_ficha', { consulente_id: 'c1', confirmar: r.codigo }); await fala(/como você escolheu/, async () => { await p.click('#mu-buscar'); await sim(); await p.waitForFunction(() => /^A Muse propôs: Apagar/.test(document.getElementById('dlg-texto').textContent)); await p.click('#dlg-nao'); }); ok(await em(() => !!csConsulente('c1')), 'apagar ficha: o app diz quem pediu e pergunta de novo');
    r = await muse('editar_ficha', { consulente_id: 'c1', anotacoes: 'Falou da [fora: outra pessoa] ontem.' }); await muse('editar_ficha', { consulente_id: 'c1', anotacoes: 'Falou da [fora: outra pessoa] ontem.', confirmar: r.codigo }); await fala(/trecho tapado/, async () => { await p.click('#mu-buscar'); await sim(); }); ok(/Noá Inventade/.test(await em(() => csConsulente('c1').notas)), 'texto tapado não apaga o que estava escrito');
    r = await muse('editar_ficha', { consulente_id: 'c1', lugar: 'Natal' }); await muse('editar_ficha', { consulente_id: 'c1', lugar: 'Natal', confirmar: r.codigo }); await fala(/Descartado/, async () => { await p.click('#mu-descartar'); await sim(); }); ok(!chaves(chaveM, /^p:/).length && await em(() => csConsulente('c1').lugar) === 'Recife', 'descartar joga fora');

    // ---- revisar uma consulta
    await em(() => { csVendoQ = 'q1'; }); await tela('consulta'); await em(() => { document.querySelectorAll('#tela-consulta [id$="-corpo"]').forEach((x) => { x.hidden = false; }); }); ok(await p.isVisible('#cc-muse'), 'a consulta autorizada mostra Revisar com a Muse'); await fala(/Consulta na caixa da Muse/, () => p.click('#cc-muse')); await a11y('consulta');
    r = await muse('ler_consulta', { consulta_id: 'q1' }); ok(!/Rui|Fulano/.test(JSON.stringify(r)) && /fora: outra pessoa/.test(JSON.stringify(r)), 'a consulta também vai com os nomes tapados', r);
    r = await muse('revisar_consulta', { consulta_id: 'q1', recado: 'Recado da Muse.', pronta: true }); await fala(/A revisão entrou/, async () => { await p.click('#cc-muse-buscar'); await sim(); }); ok(await em(() => consultas.find((q) => q.id === 'q1').recado) === 'Recado da Muse.', 'a revisão dela entra pela busca dela');
    await em(() => { csVendoQ = 'q2'; }); await tela('consulta'); ok(await p.isHidden('#cc-muse') && await p.isHidden('#cc-muse-buscar'), 'consulta de quem não autorizou não tem os botões');

    // ---- jogar com baralho próprio
    await em(() => { const b = { id: 'bmeu', nome: 'Baralho Inventado', criado: 1, prox: 4, cartas: [1, 2, 3].map((n) => ({ id: 'k' + n, nome: 'Carta ' + n, descricao: n === 1 ? 'Lembra Noa' : '' })), fotos: {} }; BARALHOS.push(b); baralhoAberto = 'bmeu'; }); await em(() => muMandarBaralho(acharBaralho('bmeu')));
    r = await muse('sortear_cartas', { baralho: 'bmeu', quantidade: 2 }); ok(JSON.stringify(r).includes('Carta ') && !chaves(chaveC, /^b:/).length && !/Noa/.test(JSON.stringify(caixaDe(chaveM).st.m.get('b:bmeu'))), 'joga com baralho próprio, que só foi para a caixa dela', r);
    ok(!(await muse('calcular', { calculo: 'mapa', pessoa: { consulente_id: 'c1' } })).erro && !(await muse('consultar_oraculo', { oraculo: 'iching' })).erro, 'mapa e outros oráculos');

    // ---- HTTPS sem MCP, limite e registro
    r = await (await porta('/muse/ferramentas')).json(); ok(r.ferramentas.length === dela.length && r.ferramentas.some((x) => x.ligada === false) && /Esta é a caixa da Muse/.test(r.instrucoes), 'por HTTPS, a lista diz o que está ligado');
    r = await (await porta('/muse/ferramentas/sortear_cartas', { corpo: JSON.stringify({ baralho: 'rws', quantidade: 1 }) })).json(); ok(r.resultado, 'e chama a ferramenta', r); ok(await s('/muse/ferramentas/nada', { corpo: '{}' }) === 404 && await s('/muse/ferramentas/sortear_cartas', { corpo: 'x' }) === 400, 'com erros claros');
    const reg = caixaDe(chaveM).st.m.get('museReg'); ok(reg.some((x) => x.acao === 'ler_ficha' && x.resultado === 'feito') && !/Inventad|c1/.test(JSON.stringify(reg)), 'o registro guarda a ferramenta, sem conteúdo'); await tela('muse'); ok(/ler ficha, feito/.test(await p.innerText('#mu-registro')), 'e aparece no app');
    const cM = caixaDe(chaveM); cM.museN = 60; cM.museMin = Math.floor(Date.now() / 60000); const [x1, x2] = [await s('/muse/ferramentas/listar_funcoes', { corpo: '{}' }), await s('/muse/ferramentas/listar_funcoes', { corpo: '{}' })]; ok(x1 === 429 || x2 === 429, 'passou do limite por minuto: 429'); cM.museN = -500;

    // ---- a loja
    await tela('loja'); await p.fill('#lj-token', t.TOKEN); await fala(/Loja ligada/, async () => { await p.click('#lj-ligar'); await sim(); }); const dono = await em(() => lj.dados.pub);
    const cliente = async (nome, ip) => { const c = await selo.seloCliente(nome, 'contato-secreto', dono), q = await chamar('POST', '/api/cadastro', Object.assign({ aceite: 5 }, c.corpo), null, { 'cf-connecting-ip': ip }), l = await selo.seloLink(c.segredo); assert(q.status === 200, JSON.stringify(q)); const id = [...t.guarda.m].find(([y, z]) => y.startsWith('c:') && z.nome === nome)[1].id; await em((x) => ljAgir({ acao: 'ajuste', cliente: x, creditos: 500, motivo: 'teste', ref: 'ref-' + x }), id); return { id, auth: l.auth, pub: c.corpo.pub }; };
    const eva = await cliente('Eva Exemplo', '10.0.0.1'), ian = await cliente('Ian Imaginado', '10.0.0.2');
    const pede = async (c, o, id = selo.seloSorte(6)) => { const q = await chamar('PUT', '/api/pedido/' + id, { dono, servico: 'pergunta', preco: 20, cif: await selo.seloFechar(dono, o), copia: await selo.seloFechar(c.pub, o) }, c.auth); assert(q.status === 200, JSON.stringify(q)); return id; };
    const p1 = await pede(eva, { pergunta: 'Mudo de casa? Meu número é (81) 99999-0000', detalhes: 'contexto-secreto' }), p2 = await pede(ian, { pergunta: 'Pergunta de quem não aceitou' }); const vi = t.guarda.m.get('c:' + ian.id); vi.aceite.versao = 3; t.guarda.m.set('c:' + ian.id, vi);
    await em(() => ljAtualizar()); await troca(); ok(!chaves(chaveM, /^j:/).length && /Só se liga no Ânima/.test((await muse('pedidos_loja', { acao: 'listar' })).erro), 'loja desligada de fábrica também para ela');
    await tela('muse-funcoes'); await fala(/Pedidos da loja, ligada/, async () => { await p.click('#mf-loja'); d = await sim(); }); ok(/fica também com a Meta/.test(d) && chaves(chaveM, /^j:loja$/).length === 1 && !chaves(chaveC, /^j:/).length, 'ligada, os pedidos vão só para a caixa dela');
    if ((await muse('listar_fichas')).erro) await muse('destrancar', { senha: senhaM });
    r = await muse('pedidos_loja', { acao: 'listar' }); ok(r.pedidos.length === 1 && r.pedidos[0].id === p1.slice(0, 6) && /^1 /.test(r.fora_daqui), 'só o pedido de quem aceitou o texto da Muse', r); r = await muse('pedidos_loja', { acao: 'ler', id: p1.slice(0, 6) }); ok(/Mudo de casa/.test(r.pergunta) && !/99999|secreto/.test(JSON.stringify(r)), 'com o contato tapado', r);
    await fala(/Telegram ao bot/, () => p.click('#mf-loja_publicar')).catch(async (e) => { if (!(await em(() => lj.dados.telegram))) throw e; await p.click('#dlg-nao'); }); ok(!(await em(() => muLigada('loja_publicar'))), 'publicar exige o Telegram ligado');
    const dn = t.guarda.m.get('dono'); dn.tg = 77; t.guarda.m.set('dono', dn); await em(() => ljAtualizar());
    await em(() => ljAgir({ acao: 'credencial', resumo: 'a'.repeat(64) })); const credC = t.guarda.m.get('dono').credencial;
    await fala(/publicar respostas, ligada/, async () => { await p.click('#mf-loja_publicar'); d = await sim(); }); ok(/maior risco/.test(d) && t.guarda.m.get('dono').credencialMuse && t.guarda.m.get('dono').credencial === credC, 'a permissão de publicar dela é outra: a do Claude fica igual');
    const resp = { id: p1.slice(0, 6), texto: 'Resposta inventada.' }; r = await muse('publicar_resposta_loja', resp); ok(r.nada_foi_publicado_ainda && !t.guarda.m.get('p:' + eva.id + ':' + p1).itens.length, 'publicar mostra antes', r);
    const falas = t.falas(await t.novas(async () => { r = await muse('publicar_resposta_loja', Object.assign({ confirmar: r.codigo }, resp)); await t.quieto(); })); ok(r.publicado && /A Muse publicou a sua resposta/.test(falas), 'publica com o código, e o bot avisa que foi a Muse', [r, falas]);
    r = await fetch(t.base + '/api/claude/pedido/' + p2.slice(0, 6), { headers: { Authorization: 'Bearer ' + await em(() => muCfg().cred.chave) } }); ok(r.status === 403, 'a loja recusa publicar para quem não aceitou o texto da Muse');
    await em((id) => { const x = guardado(LJ_FICHAS, {}); x[id] = { perfil: perfilId, ficha: 'c2' }; guardar(LJ_FICHAS, x); }, ian.id); await em(() => ljAtualizar()); await ficha('c2'); await fala(/ainda não aceitou o texto que fala da Muse/, () => p.click('#cn-muse')); ok(!(await p.isChecked('#cn-muse')), 'ficha de cliente da loja que não aceitou não pode ser marcada');
    await tela('muse-funcoes'); { const x = t.guarda.m.get('dono'); x.credencial = credC; t.guarda.m.set('dono', x); } d = await fala(/Pedidos da loja, desligada/, () => p.click('#mf-loja')); ok(!chaves(chaveM, /^j:/).length && !t.guarda.m.get('dono').credencialMuse && t.guarda.m.get('dono').credencial === credC, 'desligar tira os pedidos e revoga só a permissão dela', [d, chaves(chaveM, /^j:/), t.guarda.m.get('dono'), credC]);

    // ---- uma chave só: números e relatos da loja pela caixa, sem chave da ponte
    if ((await muse('listar_fichas')).erro) await muse('destrancar', { senha: senhaM });
    ok(!t.guarda.m.get('ponte') && /desligada/.test((await muse('numeros_loja')).erro) && /desligada/.test((await muse('relatos_loja', { acao: 'ler' })).erro) && !t.guarda.m.get('caixaMuse'), 'números e relatos: desligados de fábrica, e a ponte nunca foi ligada');
    const relata = async (c, texto, area = 'outro') => { const e = await chamar('GET', '/api/eu', null, c.auth), o = { texto }; const q = await chamar('PUT', '/api/relato/' + selo.seloSorte(6), Object.assign({ dono, area, cif: await selo.seloFechar(dono, o), copia: await selo.seloFechar(c.pub, o) }, e.triagem ? { triagem: e.triagem, paraIa: await selo.seloFechar(e.triagem, o) } : {}), c.auth); assert(q.status === 200, JSON.stringify(q)); return q.numero; };
    await relata(eva, 'antes de ligar');
    await tela('muse-funcoes'); await fala(/Números da loja, ligada/, async () => { await p.click('#mf-loja_numeros'); d = await sim(); }); ok(/só contas somadas/i.test(d) && t.guarda.m.get('caixaMuse').areas.join() === 'gestao', 'ligar explica, e a loja dá só os números');
    r = await muse('numeros_loja'); ok(r.area === 'gestao' && r.pedidos.sem_resposta === 1 && !/Eva|Ian|Exemplo/.test(JSON.stringify(r)), 'a Muse lê os números, sem nome nenhum', r);
    ok(!(await chamar('GET', '/api/eu', null, eva.auth)).triagem, 'e a página ainda não fala de triagem');
    await fala(/Relatos de problemas, ligada/, async () => { await p.click('#mf-loja_relatos'); d = await sim(); }); ok(/avisa a pessoa antes de enviar/.test(d) && (await chamar('GET', '/api/eu', null, eva.auth)).triagem, 'com relatos ligado, a página passa a avisar'); await a11y('funções da Muse, com números e relatos'); await foto('muse-funcoes-loja');
    const n2 = await relata(eva, 'Sou Eva Exemplo, (81) 99999-1234, o botão do áudio não abre.', 'resposta'); r = await muse('relatos_loja', { acao: 'ler' });
    ok(r.relatos.length === 1 && r.relatos[0].numero === n2 && /o botão do áudio não abre/.test(r.relatos[0].texto) && !/99999|Eva|antes de ligar/.test(JSON.stringify(r)), 'lê só o relato novo, com o mesmo tapado da ponte', r);
    ok(!/botão do áudio/.test(JSON.stringify([...t.guarda.m])) && !/botão do áudio/.test(retratoDe(chaveM)) && !JSON.stringify([...t.guarda.m]).includes(await em(() => guardado(PN_PAR, null).priv)) && !retratoDe(chaveM).includes(await em(() => muCfg().ler.chave)), 'nada legível na loja nem na caixa');
    const cx = await em(() => muCfg().ler.chave), naLoja = (c, k, m2) => fetch(t.base + c, { method: m2 || 'GET', headers: { Authorization: 'Bearer ' + k } }).then((x) => x.status);
    ok(await naLoja('/api/caixa/gestao/resumo', cx) === 200 && await naLoja('/api/ponte/gestao/resumo', cx) === 401 && await naLoja('/api/dono', cx) === 401 && await naLoja('/api/claude/pedido/' + p2.slice(0, 6), cx) === 401 && await naLoja('/api/caixa/gestao/resumo', chaveM) === 401 && await naLoja('/api/caixa/pedidos/abertos', cx) === 404 && await naLoja('/api/caixa/relatos/triar', cx) === 405, 'a permissão só lê isto: não abre a ponte, o app nem publica, e a chave da caixa não vale direto na loja');
    ok(/números|Mande/.test((await muse('relatos_loja', { acao: 'triar' })).erro) && (await muse('relatos_loja', { acao: 'triar', numeros: [n2] })).triados.join() === String(n2) && !(await muse('relatos_loja', { acao: 'ler' })).relatos.length, 'marca como triado, e o relato sai da fila');
    r = caixaDe(chaveM).st.m.get('museReg'); ok(r.some((x) => x.acao === 'triar relatos_loja') && !/áudio/.test(JSON.stringify(r)), 'o registro diz que triou, sem o texto');
    await muse('trancar'); ok((await muse('numeros_loja')).erro, 'com a caixa trancada, não lê'); await muse('destrancar', { senha: senhaM });
    // com a ponte ligada junto, e depois sem ela
    await tela('loja-ponte'); await p.waitForSelector('#pn-painel:not([hidden])'); ok(/não precisa da ponte/.test(await p.innerText('#pn-caixa')), 'a tela da ponte diz que a caixa basta'); await fala(/Chave criada, ponte ligada/, async () => { await p.click('#pn-criar'); await sim(); }); const kp = await p.inputValue('#pn-chave'); ok(/^ponte_/.test(kp) && /Desligar a ponte/.test(await p.innerText('#pn-caixa')), 'com as duas, a tela diz que dá para desligar'); await a11y('ponte, com a caixa ligada'); await foto('ponte-e-caixa');
    await fala(/pode ler os relatos novos/, async () => { await p.click('#pn-relatos'); await sim(); }); const n3 = await relata(eva, 'cor ruim'); const pelaPonte = async () => (await (await fetch(t.base + '/api/ponte/relatos/novos', { headers: { Authorization: 'Bearer ' + kp } })).json()).relatos; ok((await pelaPonte())[0].texto === 'cor ruim' && (await muse('relatos_loja', { acao: 'ler' })).relatos[0].numero === n3, 'as duas ligadas leem o mesmo relato'); ok(await s('/muse/ferramentas', { chave: kp }) === 401 && await naLoja('/api/ponte', chaveM) === 401, 'e uma chave não vale na outra');
    await tela('muse'); ok(/ponte da loja também tem uma chave/.test(await p.innerText('#mu-ponte')), 'a tela da caixa lembra da ponte'); await foto('caixa-e-ponte');
    await tela('loja-ponte'); await p.waitForSelector('#pn-revogar:not([hidden])'); await fala(/A caixa da Muse, no conector, continua como estava/, async () => { await p.click('#pn-revogar'); await sim(); }); ok(await naLoja('/api/ponte', kp) === 401 && (await muse('relatos_loja', { acao: 'ler' })).relatos[0].texto === 'cor ruim' && (await muse('numeros_loja')).area === 'gestao', 'sem a ponte, a caixa segue lendo números e relatos');
    await relata(eva, 'depois da ponte'); ok((await muse('relatos_loja', { acao: 'ler' })).relatos.length === 2, 'e os relatos novos também');
    ok(retratoDe(chaveC).includes('loja_relatos') === false && !chaves(chaveC, /^j:/).length, 'a caixa do Claude não ganhou nada');
    await tela('muse-funcoes'); await fala(/Relatos de problemas, desligada/, () => p.click('#mf-loja_relatos')); ok(/desligada/.test((await muse('relatos_loja', { acao: 'ler' })).erro) && t.guarda.m.get('caixaMuse').areas.join() === 'gestao' && ![...t.guarda.m.values()].some((x) => x && x.paraIa) && !(await chamar('GET', '/api/eu', null, eva.auth)).triagem && !(await muse('numeros_loja')).erro, 'desligar relatos apaga as cópias e para o aviso, e os números continuam');
    r = await muse('mudar_funcoes', { desligar: ['loja_numeros'], senha: senhaM }); ok(!r.erro && /desligada/.test((await muse('numeros_loja')).erro), 'a Muse consegue desligar pela conversa', r); await troca(); ok(!t.guarda.m.get('caixaMuse') && !(await em(() => muCfg().ler)), 'e o app revoga a permissão na loja');
    await tela('muse-funcoes'); await fala(/Relatos de problemas, ligada/, async () => { await p.click('#mf-loja_relatos'); await sim(); }); await relata(eva, 'para revogar'); ok([...t.guarda.m.values()].some((x) => x && x.paraIa), 'ligada de novo');

    // ---- tirar a autorização
    r = await muse('criar_consulta', { consulente_id: 'c1', pergunta: 'Ainda não buscada', tiragens: [{ baralho: 'rws', quantidade: 1 }] }); r = await muse('editar_ficha', { consulente_id: 'c1', lugar: 'Belém' }); await muse('editar_ficha', { consulente_id: 'c1', lugar: 'Belém', confirmar: r.codigo });
    await ficha('c1'); await fala(/Autorização tirada/, () => p.click('#cn-muse')); ok(!chaves(chaveM, /^([hknpxcr]:|e:agenda:)/).filter((x) => !caixaDe(chaveM).st.m.get(x).apagado).length && !/Íris/.test(JSON.stringify([await muse('tiragens_guardadas', { acao: 'listar' }), await muse('cobrancas', { acao: 'listar' }), await muse('fecho_do_mes', { mes: '2023-11' }), await muse('agenda', { acao: 'listar' })])), 'desmarcar tira da caixa a ficha, as consultas, os pedidos e os lembretes dela', chaves(chaveM, /./)); ok(chaves(chaveC, /^h:/).length === 3, 'e o Claude continua com as dele');

    // ---- zerar e revogar sem tocar na do Claude
    const fimC = retratoDe(chaveC); await tela('muse'); await fala(/Caixa da Muse zerada/, async () => { await p.click('#mu-zerar'); await sim(); }); ok(!chaves(chaveM, /^(cofre|[a-z]:)/).length && await s('/muse/ferramentas') === 200, 'zerar esvazia a dela, e a chave continua'); ok(retratoDe(chaveC) === fimC, 'sem tocar na do Claude'); ok(!t.guarda.m.get('caixaMuse') && ![...t.guarda.m.values()].some((x) => x && x.paraIa), 'e a loja não guarda mais permissão nem cópia para ela');
    await fala(/Chave da caixa revogada/, async () => { await p.click('#mu-revogar'); await sim(); }); ok(!cM.st.m.size && await s('/muse/ferramentas') === 401 && await s('/muse/mcp', { corpo: lista }) === 401, 'revogar apaga tudo, e a chave morre'); ok(retratoDe(chaveC) === fimC && !(await claude('listar_fichas')).erro, 'e o Claude segue igual');
    await fala(/Caixa criada/, async () => { await p.click('#mu-criar'); await sim(); }); ok(await p.inputValue('#mu-chave') !== chaveM, 'a próxima chave é outra');

    // ---- conector antigo no ar
    await p.route('**/api/muse/**', (q) => q.fulfill({ status: 404, headers: { 'Access-Control-Allow-Origin': '*' }, body: '{}' })); await fala(/ainda não conhece a Muse/, async () => { await p.click('#mu-senha'); await sim(senhaM); }); ok(true, 'com o conector antigo no ar, o app diz o motivo');
    ok(!erros.length && !t.falhas.length, 'nenhum erro', [erros, t.falhas]);
    console.log('\n' + feitos + ' conferências, todas certas.');
  } finally { await nav.close(); srv.close(); srv.closeAllConnections(); con.fechar(); t.fechar(); }
})().catch((e) => { console.log('FALHOU: ' + (e.stack || e)); process.exit(1); });
