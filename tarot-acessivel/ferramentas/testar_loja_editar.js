// Teste de editar a loja pelo conector do Claude: node tarot-acessivel/ferramentas/testar_loja_editar.js [pasta para as fotos]
// O app no Chromium, com a loja e o conector rodando no Node, armazenamento de mentira. Só dados inventados.
// Não substitui o teste na Cloudflare, no claude.ai nem no aparelho.
const path = require('path'), assert = require('assert');
const { chromium } = require('playwright');
const { montar, montarConector, WEB } = require('./loja_de_teste.js');
const { servir, auditar } = require('../../_padroes/a11y/auditar.js');
let feitos = 0;
const ok = (c, nome, extra) => { assert(c, nome + (extra === undefined ? '' : ': ' + JSON.stringify(extra))); feitos++; console.log('ok: ' + nome); };

(async () => {
  const t = await montar(), { selo, chamar } = t, con = await montarConector(t.guarda.constructor), srv = await servir(WEB), nav = await chromium.launch();
  try {
    const p = await nav.newPage({ viewport: { width: 400, height: 900 }, locale: 'pt-BR' }), erros = [];
    p.on('pageerror', (e) => erros.push(String(e)));
    await p.addInitScript(([l, c]) => {
      window.__servidorLoja = l; window.__servidorConector = c; if (localStorage.getItem('teste.semeado')) return; localStorage.setItem('teste.semeado', '1');
      localStorage.setItem('tarot.cfg', JSON.stringify({ pixChave: 'pix-secreto@exemplo.com', pixTipo: 'email', pixNome: 'Pessoa Teste', pixCidade: 'Olinda' }));
    }, [t.base, con.base]);
    await p.goto('http://127.0.0.1:' + srv.address().port + '/index.html'); await p.waitForTimeout(1200);
    await p.evaluate(() => { window.__falas = []; const f = falar; falar = (x, u) => { window.__falas.push(x); f(x, u); }; });
    const em = (f, a) => p.evaluate(f, a);
    const fala = async (re, fazer) => { await em(() => { window.__falas = []; }); await fazer(); await p.waitForFunction((s) => window.__falas.some((x) => new RegExp(s).test(x)), re.source, { timeout: 15000 }).catch(async () => { throw new Error('não falou ' + re + '; falou: ' + JSON.stringify(await em(() => window.__falas))); }); };
    const tela = async (id) => { await em((x) => { pilha.length = 0; pilha.push('inicio'); ir(x, true); }, id); await p.waitForTimeout(400); };
    const sim = async (v) => { await p.waitForSelector('#dialogo[open]'); if (v !== undefined) await p.fill('#dlg-campo', v); await p.click('#dlg-sim'); };
    const a11y = async (n) => { const x = await p.evaluate('(() => {' + auditar.toString() + ';return auditar("tela-" + telaAtual); })()'); ok(!x.falhas.length, 'acessível: ' + n, x.falhas); };
    const foto = async (n) => { if (process.argv[2]) await p.screenshot({ path: path.join(process.argv[2], n + '.jpg'), type: 'jpeg', quality: 70, fullPage: true }); };
    const chave = await em(() => cnChave());
    const mcp = async (name, args) => { const r = (await (await fetch(con.base + '/mcp/' + chave, { method: 'POST', body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name, arguments: args || {} } }) })).json()).result, x = r.content[0].text; if (r.isError) return { erro: x }; try { return JSON.parse(x); } catch (e) { return x; } };
    const st = () => Object.values(con.caixas).find((x) => x.chave === chave).st, tem = () => st().m.has('j:loja_ajustes'), esperam = () => [...st().m.keys()].filter((k) => k.startsWith('p:')).length;
    const cfg = async () => (await em(() => ljPedir('GET', ''))).config, item = (c, l, id) => c[l].find((x) => x.id === id);
    const mostrar = (mudar) => mcp('editar_loja', { acao: 'mudar', mudar });
    const propor = async (mudar) => { const r = await mostrar(mudar); assert(r.codigo, JSON.stringify(r)); const s = await mcp('editar_loja', { acao: 'mudar', mudar, confirmar: r.codigo }); assert(!s.erro, JSON.stringify(s)); return r; };
    const erra = async (mudar, re, nome) => { const r = await mostrar(mudar); ok(r.erro && re.test(r.erro), 'recusa ' + nome, r); };
    const buscar = async (re) => { await tela('loja'); await fala(re, () => p.click('#lj-claude')); };

    // ---- a loja com gente
    await tela('loja'); await p.fill('#lj-token', t.TOKEN); await fala(/Loja ligada/, async () => { await p.click('#lj-ligar'); await sim(); });
    const dono = (await chamar('GET', '/api/loja')).dono || await em(() => lj.dados.pub), cl = await selo.seloCliente('Íris Inventada', 'contato-secreto', dono);
    assert((await chamar('POST', '/api/cadastro', Object.assign({ aceite: 2 }, cl.corpo), null, { 'cf-connecting-ip': '10.0.0.1' })).status === 200);

    // ---- desligada de fábrica, só se liga no app
    await em(() => ljAtualizar()); await em(() => lcSincronizar());
    ok(await em(() => $('lj-claude').hidden && !fnLigada('loja_ajustes')), 'desligada de fábrica, sem botão na loja');
    await tela('aj-conector'); await fala(/Crie a senha primeiro/, () => p.click('#fn-loja_ajustes'));
    const senha = 'lua pedra e rio'; await tela('claude-fichas'); await fala(/Senha criada/, async () => { await p.click('#fc-senha'); await sim(senha); }); await mcp('destrancar', { senha });
    ok(/só se liga no Ânima/i.test((await mcp('editar_loja', { acao: 'ler' })).erro) && /mexe na loja/.test((await mcp('mudar_funcoes', { ligar: ['loja_ajustes'], senha })).erro), 'a conversa não liga, nem com a senha');
    await tela('aj-conector'); await fala(/menos Pedidos da loja e Editar a loja/, () => p.click('#fn-ligar')); ok(!(await em(() => fnLigada('loja_ajustes'))), 'Ligar todas não liga');
    await p.click('#fn-loja_ajustes'); await p.waitForSelector('#dialogo[open]'); ok(/só entra na loja quando você buscar.*Não vão clientes/.test(await p.innerText('#dlg-texto')), 'pergunta antes, dizendo o que vai e o que não vai');
    await p.keyboard.press('Escape'); await p.waitForTimeout(200); ok(!(await p.isChecked('#fn-loja_ajustes')) && !tem(), 'sem o sim, não liga');
    await fala(/Os ajustes da loja já estão no conector/, async () => { await p.click('#fn-loja_ajustes'); await sim(); }); ok(tem() && !st().m.has('j:loja'), 'ligada, vão os ajustes, e os pedidos não');
    await a11y('funções do conector');

    // ---- o que vai
    const vai = JSON.stringify(await em(() => LC_ENVIOS[1].montar()));
    ok(!/secreto|Íris|"pix"|imagens|boasVindas|indicacao|depoimentos"|token/i.test(vai) && !/Tarot|Runas/.test(JSON.stringify(st().m.get('j:loja_ajustes'))), 'sem cliente, Pix, imagem nem token, e cifrado');
    await mcp('trancar'); ok(/trancado/.test((await mcp('editar_loja', { acao: 'ler' })).erro), 'trancado, não lê'); await mcp('destrancar', { senha });
    let r = await mcp('editar_loja', { acao: 'ler' }), c0 = await cfg();
    ok(r.servicos.length === c0.servicos.length && r.pacotes[0].valor_em_reais === c0.pacotes[0].valor / 100 && r.perguntas.length && r.prazos.resposta_horas === c0.prazo && r.visual.tema === c0.tema && r.opcoes.visual.tema.noite, 'ler traz tudo, com as opções');
    r = await mcp('editar_loja', { acao: 'ler', parte: 'pausa' }); ok(r.pausa && !r.servicos, 'ler só uma parte');

    // ---- recusas, com as regras das telas
    const s1 = c0.servicos.find((s) => s.tipo !== 'livro'), pc = c0.pacotes[0];
    await erra({}, /Diga o que mudar/, 'pedido vazio');
    await erra({ servicos: [{ id: s1.id, preco: s1.preco }] }, /já está assim/, 'o que não muda nada');
    await erra({ servicos: [{ id: 'naoha', preco: 5 }] }, /não achei naoha/, 'serviço que não existe');
    await erra({ servicos: [{ id: s1.id, preco: 1.5 }] }, /inteiro/, 'preço quebrado em créditos');
    await erra({ servicos: [{ id: s1.id, nome: 'x'.repeat(3000) }] }, /comprido/, 'texto que seria cortado');
    await erra({ servicos: [{ nome: 'Novo' }] }, /falta: preco, tipo/, 'serviço novo pela metade');
    await erra({ servicos: [{ id: s1.id, icone: 'foguete' }] }, /escolha entre/, 'ícone desconhecido');
    await erra({ pacotes: [{ id: pc.id, valor_em_reais: 10.999 }] }, /2 casas/, 'centavo quebrado');
    await erra({ cupons: [{ codigo: 'TUDO', tipo: 'desconto', valor: 500, limite: 1 }] }, /./, 'desconto acima do permitido');
    await erra({ quantidade: { minimo: 900, maximo: 100 } }, /./, 'mínimo acima do máximo');
    await erra({ prazos: { resposta_horas: 0 } }, /./, 'prazo zero');
    await erra({ pausa: { pausada: true, volta: '2020-01-01' } }, /depois de hoje/, 'volta no passado');
    await erra({ pausa: { volta: '2999-01-01' } }, /em pausa/, 'volta com a loja aberta');
    await erra({ visual: { tema: 'noite', fundo: Object.keys((await mcp('editar_loja', { acao: 'ler', parte: 'visual' })).opcoes.fundo)[0] } }, /tema proprio/, 'cor fora do tema próprio');
    for (const x of ['pix', 'imagens', 'saldo', 'boasVindas', 'token']) await erra({ [x]: 'y' }, /não há/, x);
    ok(!esperam(), 'recusa não deixa pedido');

    // ---- duas etapas, com antes e depois
    const tudo = { servicos: [{ id: s1.id, preco: s1.preco + 7, icone: 'lua' }, { nome: 'Jogo inventado', preco: 33, tipo: 'pergunta', descricao: 'Só para teste.' }], pacotes: [{ id: pc.id, valor_em_reais: 19.9 }], cupons: [{ codigo: 'volta 10', tipo: 'desconto', valor: 10, limite: 5 }], perguntas: [{ pergunta: 'Pergunta inventada?', resposta: 'Resposta inventada.', lugar: 1 }], textos: { boas_vindas: 'Que bom ter você aqui.' }, prazos: { resposta_horas: 72 }, quantidade: { preco_por_credito: 1.1 }, visual: { tema: 'mata' } };
    if (!(await em(() => !!LJ_ICONES.lua))) tudo.servicos[0].icone = await em(() => Object.keys(LJ_ICONES)[0]);
    r = await mostrar(tudo); ok(r.nada_mudou_ainda && r.codigo && !esperam(), 'a primeira chamada só mostra', r);
    const muda = (re) => r.mudancas.find((x) => re.test(x.campo));
    ok(muda(new RegExp(s1.nome + '.*preço')).de === s1.preco + ' créditos' && muda(new RegExp(s1.nome + '.*preço')).para === s1.preco + 7 + ' créditos' && /19,90/.test(muda(/pacote.*valor/).para) && /fora da loja/.test(muda(/Jogo inventado/).de) && muda(/VOLTA10/) && muda(/tema/).de !== 'mata', 'mostra o antes e o depois em palavras', r.mudancas);
    ok((await mcp('editar_loja', { acao: 'mudar', mudar: { prazos: { resposta_horas: 80 } }, confirmar: r.codigo })).erro || !esperam(), 'o código não serve para outra mudança');
    await propor(tudo); ok(esperam() === 1 && JSON.stringify(await cfg()) === JSON.stringify(c0), 'com o código, espera no conector, e a loja não muda');
    ok(!/inventad/.test(JSON.stringify([...st().m])), 'a mudança espera cifrada');
    r = await mostrar({ servicos: [{ id: s1.id, preco: s1.preco + 9 }] }); ok(r.mudancas[0].de === s1.preco + 7 + ' créditos', 'a mudança seguinte parte da que já espera', r.mudancas);
    await propor({ servicos: [{ id: s1.id, preco: s1.preco + 9 }] });

    // ---- sem a loja, nada se perde
    await tela('loja'); const semLoja = (x) => x.abort(); await p.route(t.base + '/**', semLoja);
    await fala(/Ainda não entrou.*Continua esperando/, () => p.click('#lj-claude')); ok(esperam() === 2, 'sem internet, as duas mudanças continuam esperando, na ordem'); await p.unroute(t.base + '/**', semLoja);
    await a11y('loja com o botão'); await foto('loja-buscar-claude');
    await buscar(/2 mudanças feitas/); let c = await cfg();
    ok(!esperam() && item(c, 'servicos', s1.id).preco === s1.preco + 9 && item(c, 'servicos', s1.id).icone === tudo.servicos[0].icone && c.servicos.some((x) => x.nome === 'Jogo inventado' && x.preco === 33 && x.ativo) && item(c, 'pacotes', pc.id).valor === 1990 && item(c, 'cupons', 'VOLTA10').valor === 10 && c.faq[0].p === 'Pergunta inventada?' && c.saudacao === 'Que bom ter você aqui.' && c.prazo === 72 && c.avulso.preco === 110 && c.tema === 'mata', 'entra tudo, sem perguntar', c);
    ok(c.servicos.length === c0.servicos.length + 1 && c.faq.length === c0.faq.length + 1 && JSON.stringify(c.pix) === JSON.stringify(c0.pix) && c.regras === c0.regras, 'o resto não muda');
    const pub = await nav.newPage({ locale: 'pt-BR' }); await pub.goto(t.base + '/'); await pub.waitForTimeout(500); ok(/Que bom ter você aqui/.test(await pub.innerText('body')) && /Jogo inventado/.test(await pub.innerText('body')), 'a página dos clientes já mostra'); await pub.close();
    await em(() => lcSincronizar()); r = await mcp('editar_loja', { acao: 'ler' }); ok(r.prazos.resposta_horas === 72 && r.perguntas[0].pergunta === 'Pergunta inventada?', 'e o Claude lê os ajustes novos');

    // ---- mudou aqui no meio do caminho
    await propor({ prazos: { resposta_horas: 96 } }); await em(() => ljPedir('PUT', '/config', { prazo: 60 })); await tela('loja');
    await p.click('#lj-claude'); await p.waitForSelector('#dialogo[open]'); ok(/aqui, 60 horas; do Claude, 96 horas/.test(await p.innerText('#dlg-texto')), 'mudou no app: pergunta, com os dois valores');
    await fala(/não feita/, () => p.keyboard.press('Escape')); ok((await cfg()).prazo === 60 && !esperam(), 'sem o sim, fica o do app');
    await em(() => ljAtualizar()); await em(() => lcSincronizar());

    // ---- apagar pergunta antes
    const novo = c.servicos.find((x) => x.nome === 'Jogo inventado').id;
    r = await propor({ servicos: [{ id: novo, apagar: true }] }); ok(/apagar/.test(r.vai) && /já foi comprado/.test(r.atencao), 'apagar é dito antes');
    await tela('loja'); await p.click('#lj-claude'); await p.waitForSelector('#dialogo[open]'); await a11y('pergunta de apagar'); await fala(/não feita/, () => p.keyboard.press('Escape')); ok(item(await cfg(), 'servicos', novo), 'sem o sim, o serviço fica');
    await propor({ servicos: [{ id: novo, apagar: true }] }); await tela('loja'); await fala(/1 mudança feita/, async () => { await p.click('#lj-claude'); await sim(); }); ok(!item(await cfg(), 'servicos', novo), 'com o sim, sai');

    // ---- item que sumiu, e pedido adulterado
    await em(() => lcSincronizar()); await propor({ cupons: [{ codigo: 'VOLTA10', valor: 20 }] }); await em(() => ljPedir('PUT', '/config', { cupons: [] })); await buscar(/Não fiz.*não está mais na loja/); ok(!esperam() && !(await cfg()).cupons.length, 'item apagado no app não volta');
    for (const [v, re] of [[{ 'pix': { chave: 'x' } }, /não se muda por aqui/], [{ 'imagens': {} }, /não se muda por aqui/], [{ 'prazo': -4 }, /./], [{ ['servicos/' + s1.id + '/preco']: 'grátis' }, /./]]) {
      const e = await em(async (x) => { try { return await GA_OPS['loja.mudar']({ funcao: 'loja_ajustes', op: 'loja.mudar', alvo: 'loja', valores: x, frase: 'teste' }); } catch (y) { return (y instanceof GaErro ? 'recusou: ' : 'quebrou: ') + y.message; } }, v);
      ok(/^recusou/.test(e) && re.test(e), 'o app confere de novo: ' + Object.keys(v)[0], e);
    }
    ok((await cfg()).pix.chave === c0.pix.chave, 'a chave Pix não muda');

    // ---- pausar e abrir
    await em(() => ljAtualizar()); await em(() => lcSincronizar());
    await propor({ pausa: { pausada: true, volta: '2999-01-10', recado: 'Volto já.' } }); await buscar(/1 mudança feita/); c = await cfg(); ok(c.pausada && c.volta === '2999-01-10' && c.avisoPausa === 'Volto já.' && /Abrir a loja de novo/.test(await p.innerText('#lj-pausar')), 'pausar');
    await em(() => lcSincronizar()); await propor({ pausa: { pausada: false } }); await buscar(/1 mudança feita/); c = await cfg(); ok(!c.pausada && !c.volta, 'abrir de novo tira a data');

    // ---- desligar, zerar, tirar a loja
    await em(() => lcSincronizar()); await propor({ prazos: { resposta_horas: 50 } });
    await tela('aj-conector'); await fala(/Os ajustes saíram do conector/, () => p.click('#fn-loja_ajustes')); ok(!tem(), 'desligar tira do conector');
    await fala(/função desligada/, () => em(() => fcBuscar())); ok((await cfg()).prazo === 60, 'desligada, a mudança que esperava não entra');
    const liga = async () => { await tela('aj-conector'); await fala(/já estão no conector/, async () => { await p.click('#fn-loja_ajustes'); await sim(); }); assert(tem()); };
    await liga(); await mcp('mudar_funcoes', { desligar: ['loja_ajustes'], senha }); ok(!tem(), 'desligar pela conversa apaga na hora');
    await tela('aj-conector'); await liga(); ok((await mcp('zerar_tudo', {})).seria_apagado.ajustes_da_loja === true, 'zerar conta os ajustes');
    await tela('claude-fichas'); await fala(/Zerado/, async () => { await p.click('#fc-zerar'); await sim(); }); ok(!tem() && !(await em(() => fnLigada('loja_ajustes'))), 'zerar tira e desliga');
    await fala(/Senha criada/, async () => { await p.click('#fc-senha'); await sim(senha); }); await liga();
    await tela('loja-ajustes'); await fala(/Tirei deste aparelho/, async () => { await p.click('#la-esquecer'); await sim(); }); await p.waitForTimeout(500); ok(!tem() && !(await em(() => fnLigada('loja_ajustes'))), 'tirar a loja do aparelho tira os ajustes');
    ok(!erros.length && !t.falhas.length, 'nenhum erro', [erros, t.falhas]);
    console.log('\n' + feitos + ' conferências, todas certas.');
  } finally { await nav.close(); srv.close(); srv.closeAllConnections(); con.fechar(); t.fechar(); }
})().catch((e) => { console.log('FALHOU: ' + (e.stack || e)); process.exit(1); });
