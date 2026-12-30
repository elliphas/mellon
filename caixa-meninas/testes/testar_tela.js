// A página do app no Chromium, ligada ao servidor de verdade rodando no Node. A ponte do Java é de mentira.
// node caixa-meninas/testes/testar_tela.js [pasta para as fotos]
const fs = require('fs'), path = require('path'), assert = require('assert'), { spawn, spawnSync } = require('child_process'), { createHash } = require('crypto');
const { chromium } = require('playwright'); let axe = ''; try { axe = require.resolve('axe-core'); } catch (e) { /* sem axe, pula o contraste */ }
const PORTA = 18931, BASE = 'http://127.0.0.1:' + PORTA, sha = (t) => createHash('sha256').update(t).digest('hex');
const DONO = 'dono_' + 'a'.repeat(64), CL = 'claude_' + 'b'.repeat(64), MU = 'muse_' + 'c'.repeat(64);
let n = 0; const ok = (c, nome, x) => { assert(c, nome + (x === undefined ? '' : ': ' + JSON.stringify(x))); n++; };
(async () => {
  const srv = spawn(process.execPath, [path.join(__dirname, 'testar_servidor.mjs'), '--servir', String(PORTA)], { stdio: 'inherit' }), nav = await chromium.launch();
  try {
    for (let i = 0; i < 50; i++) { try { await fetch(BASE); break; } catch (e) { await new Promise((r) => setTimeout(r, 100)); } }
    const rede = async (metodo, caminho, corpo, k = DONO, raiz = '/dono') => { const r = await fetch(BASE + raiz + caminho, { method: metodo, headers: { Authorization: 'Bearer ' + k }, body: corpo && JSON.stringify(corpo) }), j = await r.json(); if (!r.ok) throw new Error(j.erro); return j; };
    const muse = (f, a) => rede('POST', '/ferramentas/' + f, a || {}, MU, '/muse'), claude = async (name, args) => { const r = await (await fetch(BASE + '/mcp/' + CL, { method: 'POST', body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name, arguments: args || {} } }) })).json(); return JSON.parse(r.result.content[0].text); };
    const ctx = await nav.newContext({ viewport: { width: 412, height: 915 }, locale: 'pt-BR' }), p = await ctx.newPage(), erros = [], feitos = [];
    p.on('pageerror', (e) => erros.push(String(e))); p.on('console', (m) => { if (m.type() === 'error') erros.push(m.text()); });
    let digital = true, conf = {}, vezes = {}; const enderecos = { loja: 'https://loja.test', conector: 'https://conector.test', mesa: 'https://mesa.test', caixa: BASE };
    const todos = (o) => { for (const i of ['loja', 'conector', 'mesa', 'caixa']) conf[i] = { id: i, ok: true, motivo: '', versao: '', ms: 300, ...o }; }; todos();
    await p.exposeFunction('__java', async (acao, a) => {
      feitos.push([acao, a]);
      if (acao === 'rede') return rede(a.metodo, a.caminho, a.corpo);
      if (acao === 'decidir') { if (a.acao !== 'perguntar' && !digital) throw new Error('Não confirmado. Nada mudou.'); return rede('POST', '/consenso/' + a.id, { acao: a.acao, texto: a.texto }); }
      if (acao === 'conferir') return conf[a.id]; if (acao === 'publicacao') { if (!vezes[a.id]) throw new Error('o GitHub não respondeu'); return { vezes: vezes[a.id] }; }
      if (acao === 'publicar') { if (!digital) throw new Error('Não confirmado. Nada mudou.'); return rede('POST', '/publicar', { servidor: a.id }); }
      if (acao === 'endereco') { if (a.endereco && !/^https:/.test(a.endereco)) throw new Error('O endereço tem de começar com https.'); enderecos[a.id] = a.endereco || 'https://fabrica.test'; return { endereco: enderecos[a.id] }; }
      if (acao === 'novaChave') { const k = a.quem === 'claude' ? CL : MU; await rede('PUT', '/chave/' + a.quem, { resumo: sha(k) }); return { texto: k }; }
      if (acao === 'estadoApp') return { servidor: BASE, resumoDono: sha(DONO), versao: '0.1', vigia: false, vigiaRecado: false, vigiaServidor: false, enderecos };
      if (acao === 'vozes') return []; if (acao === 'ditar') return 'Texto ditado.'; return { ok: true };
    });
    await p.addInitScript(() => { window.Caixa = { pedir: (id, acao, args) => window.__java(acao, JSON.parse(args)).then((r) => window.caixaVolta(id, true, JSON.stringify(r)), (e) => window.caixaVolta(id, false, e.message.replace(/^.*?Error: /, ''))) }; });
    await p.goto('file://' + path.join(__dirname, '../web/index.html')); await p.waitForTimeout(400);
    const h2 = () => p.innerText('#tela h2'), espera = async (re, sel = '#status') => { try { await p.waitForFunction(([s, x]) => new RegExp(x).test(document.querySelector(s).textContent), [sel, re.source], { timeout: 4000 }); } catch (e) { throw new Error('não falou ' + re + '; está: ' + await p.textContent(sel)); } };
    const toca = (nome, raiz = p) => raiz.getByRole('button', { name: nome, exact: true }).click(), aba = async (t) => { await p.locator('#abas button', { hasText: t }).click(); await p.waitForTimeout(150); };
    const noTitulo = () => p.evaluate(() => document.activeElement.tagName === 'H2'), foto = async (nome) => { if (process.argv[2]) await p.screenshot({ path: path.join(process.argv[2], nome + '.jpg'), type: 'jpeg', quality: 75 }); };

    ok(await h2() === 'Começar' && await noTitulo(), 'primeira vez explica o que falta');
    await aba('Servidores'); await espera(/Os 4 servidores estão no ar/); ok(await noTitulo() && await p.getByRole('button', { name: /^Pedir para publicar/ }).count() === 0 && /ligue este app à caixa/.test(await p.innerText('main')), 'os servidores aparecem mesmo sem a caixa ligada, sem botão que não funcionaria'); await aba('Início'); await toca('Abrir Servidor'); await p.waitForTimeout(100);
    await toca('Testar'); await espera(/Funcionou/); await aba('Mais'); await p.locator('main button', { hasText: 'Assistentes e chaves' }).click(); await p.waitForTimeout(150);
    for (const q of ['Claude', 'Muse']) { await toca('Criar chave de ' + q); await espera(/Chave criada/); ok((await p.inputValue('#k-chave')).startsWith(q.toLowerCase() + '_'), 'mostra a chave de ' + q); }
    await aba('Mais'); ok(!await p.$('#k-chave') && !(await p.evaluate(() => JSON.stringify(localStorage))).includes('claude_'), 'a chave some ao sair e não fica guardada na página');

    const s = await claude('escrever', { titulo: 'Tela de abertura', texto: 'Proponho <img src=x onerror="window.__furo=1"> falar o que mudou.' }); await muse('escrever', { assunto_id: s.assunto_id, texto: 'Concordo.' });
    const c = await claude('propor_consenso', { assunto_id: s.assunto_id, proposta: 'Falar o que mudou ao abrir.', vai_ao_ar: 'Uma frase nova.', sem_volta: 'Nada.' });
    await aba('Início'); await espera(/1 decisão espera você\. 3 recados novos: 2 de Claude e 1 de Muse/); ok(await noTitulo(), 'abre falando o resumo, com o foco no título'); await foto('1-inicio');
    ok(await p.getByRole('button', { name: /^Esperando ?, 1$/ }).count() === 1, 'a aba diz quantas esperam');
    await toca('Ouvir os novos'); await p.waitForTimeout(200); const fala = feitos.filter((x) => x[0] === 'falar').pop()[1]; ok(fala.itens.length === 3 && fala.itens[0].quem === 'claude' && fala.itens[1].quem === 'muse' && /^Claude disse\. Assunto, Tela/.test(fala.itens[0].texto) && fala.vozes.claude.tom !== fala.vozes.muse.tom, 'ouve em sequência, com voz para cada uma');

    await aba('Recados'); ok(await p.locator('article').count() === 3 && !await p.evaluate(() => window.__furo) && !await p.$('main img'), 'recado é texto, nunca código'); await foto('2-recados');
    await toca('Filtros'); await p.selectOption('#f-autor', 'muse'); await toca('Filtrar'); await espera(/1 recado na tela/); await toca('Tirar filtros'); await espera(/Sem filtros/);
    await p.evaluate(() => caixaEvento('fala', { i: 0 }));

    await aba('Esperando'); await foto('3-esperando'); digital = false; await toca('Aprovar Tela de abertura'); ok(/Uma frase nova/.test(await p.innerText('#dialogo')), 'antes de aprovar, repete o que vai ao ar'); await foto('4-aprovar');
    await toca('Aprovar com digital'); await espera(/Nada mudou/); ok((await rede('GET', '/estado')).esperando.length === 1 && await p.evaluate(() => document.activeElement.getAttribute('aria-label')) === 'Aprovar Tela de abertura', 'sem digital não aprova, e o foco volta');
    await toca('Perguntar mais sobre Tela de abertura'); await p.fill('#dlg-entrada', 'Dá para desligar?'); await toca('Enviar pergunta'); await espera(/Pergunta enviada/); await muse('escrever', { assunto_id: s.assunto_id, texto: 'Dá, em Ajustes.' }); await aba('Esperando'); ok(/Responderam/.test(await p.innerText('article')), 'diz que responderam');
    digital = true; await toca('Aprovar Tela de abertura'); await p.keyboard.press('Escape'); ok((await rede('GET', '/estado')).esperando.length === 1, 'fechar o diálogo não aprova');
    await toca('Aprovar Tela de abertura'); await toca('Aprovar com digital'); await espera(/Aprovado/); ok((await claude('ver_decisoes')).decisoes.find((x) => x.consenso_id === c.consenso_id).estado === 'aprovado' && /Nada espera/.test(await p.innerText('main')), 'aprovado de ponta a ponta');

    await aba('Recados'); await toca('Escrever recado'); await p.waitForTimeout(100); await toca('Ditar'); await espera(/Escrito/); await p.getByLabel('Muse', { exact: true }).check(); await toca('Enviar'); await espera(/Recado enviado/); ok((await muse('ler_novos')).recados.some((r) => r.texto === 'Texto ditado.' && r.autor === 'dono') && await h2() === 'Texto ditado.', 'ditar e enviar para uma só');
    await toca('Fechar assunto'); await espera(/fechado/); await toca('Reabrir'); await espera(/reaberto/);
    ok(await p.evaluate(() => caixaVoltar()) && (await p.waitForTimeout(200), await h2()) === 'Recados', 'voltar');
    await aba('Mais'); await p.locator('main button', { hasText: 'Rotinas' }).click(); await p.waitForTimeout(150); await foto('5-rotinas'); await p.locator('main button', { hasText: 'Bugs novos' }).first().click(); await espera(/Pedido enviado/); ok((await claude('ler_novos')).recados.some((r) => r.tipo === 'rotina'), 'rotina chega como recado');
    await toca('Nova rotina'); await p.fill('#r-nome', 'Ideias'); await p.fill('#r-texto', 'Que ideias há?'); await toca('Guardar'); await espera(/Rotina guardada/); ok(await p.locator('main button', { hasText: 'Ideias' }).count() === 2, 'rotina nova');
    await aba('Início'); await toca('Pausar tudo'); await espera(/Tudo em pausa/); ok((await claude('tem_novidade')).pausa && await p.evaluate(() => document.activeElement.id) === 'b-pausa' && await p.innerText('#b-pausa') === 'Ligar a conversa', 'pausar tudo num toque'); await toca('Ligar a conversa'); await espera(/ligada/);
    // servidores
    const sv = (id) => p.innerText('#sv-' + id), agora = Date.now(), H = 3600000;
    vezes = { loja: [{ quando: agora - 2 * H, estado: 'completed', fim: 'failure' }, { quando: agora - 5 * H, estado: 'completed', fim: 'success' }], conector: [{ quando: agora - 60000, estado: 'in_progress', fim: '' }], mesa: [] };
    conf.conector = { id: 'conector', ok: false, motivo: 'não respondeu a tempo', versao: '', ms: 0 }; conf.loja = { ...conf.loja, pausada: true, pronta: true, ms: 1500 }; conf.caixa = { ...conf.caixa, versao: '0.2.0' };
    await aba('Servidores'); await espera(/1 servidor fora do ar\. Conector do Ânima: não respondeu a tempo\. Os outros 3 estão no ar/); await p.waitForTimeout(150); await foto('7-servidores');
    ok(await noTitulo() && /No ar\. Respondeu em 1,5 segundo\./.test(await sv('loja')) && /Situação: em pausa/.test(await sv('loja')) && /falhou, há 2 horas\. A última que deu certo foi há 5 horas/.test(await sv('loja')), 'cartão da loja', await sv('loja'));
    ok(/Fora do ar: não respondeu a tempo/.test(await sv('conector')) && /em andamento/.test(await sv('conector')) && /nenhuma registrada/.test(await sv('mesa')) && /não informado, porque o GitHub não respondeu/.test(await sv('caixa')), 'publicação de cada um');
    ok(/Versão: não informado/.test(await sv('mesa')) && /Versão: 0\.2\.0/.test(await sv('caixa')) && /Plano grátis: não informado/.test(await sv('caixa')) && /Plano grátis: não informado aqui/.test(await sv('loja')), 'o que ninguém informou não é inventado');
    digital = false; await toca('Pedir para publicar de novo: Servidor da mesa'); ok(/O app não publica/.test(await p.innerText('#dialogo')), 'explica antes'); await toca('Pedir com digital'); await espera(/Nada mudou/); ok(!(await rede('GET', '/servidores')).pedidos.mesa, 'sem digital, nenhum pedido');
    digital = true; await toca('Pedir para publicar de novo: Servidor da mesa'); await toca('Pedir com digital'); await espera(/Pedido enviado\. Ainda não foi publicado\./); ok(/Ainda não foi publicado/.test(await sv('mesa')) && await p.evaluate(() => /publicar de novo: Servidor da mesa/.test(document.activeElement.getAttribute('aria-label'))), 'pedido não vira feito, e o foco volta', await sv('mesa'));
    ok((await claude('ver_decisoes')).decisoes.some((d) => d.estado === 'aprovado' && /anima-mesa\.yml/.test(d.proposta)), 'o pedido chega ao Claude como decisão');
    await toca('Pedir para publicar de novo: Servidor da mesa'); await toca('Pedir com digital'); await espera(/há menos de 10 minutos/);
    vezes.mesa = [{ quando: Date.now() + 1000, estado: 'completed', fim: 'success' }]; todos(); await toca('Conferir de novo'); await espera(/Os 4 servidores estão no ar/); await p.waitForTimeout(150); ok(/Uma publicação deu certo depois do pedido/.test(await sv('mesa')) && await p.evaluate(() => document.activeElement.textContent) === 'Conferir de novo', 'só o GitHub diz que publicou, e o foco fica no botão');
    todos({ ok: false, motivo: 'x', semInternet: true }); await toca('Conferir de novo'); await espera(/O celular está sem internet/); ok(!/Fora do ar/.test(await p.innerText('main')), 'sem internet no celular, não culpa o servidor'); todos();
    await toca('Pausar a caixa'); await espera(/Caixa em pausa/); ok((await rede('GET', '/estado')).pausa.tudo && await p.innerText('#sv-pausa') === 'Reabrir a caixa', 'pausa a caixa'); await toca('Reabrir a caixa'); await espera(/reaberta/);
    await p.getByLabel('Avisar no celular quando algum cair ou voltar').check(); await espera(/Ligado/); ok(feitos.some((x) => x[0] === 'vigia' && x[1].vigiaServidor === true), 'liga o aviso');
    await toca('Pausar ou reabrir a loja'); await p.waitForTimeout(100); ok(/Só o Ânima pausa a loja/.test(await p.innerText('main')), 'pausa da loja é explicada'); await toca('Abrir o Ânima'); ok(feitos.some((x) => x[0] === 'abrir' && x[1].qual === 'anima'), 'abre o Ânima'); await p.evaluate(() => caixaVoltar()); await p.waitForTimeout(150);
    await toca('Mudar os endereços'); await p.waitForTimeout(100); await p.fill('#ed-mesa', 'http://x'); await toca('Guardar endereço: Servidor da mesa'); await espera(/começar com https/); await p.fill('#ed-mesa', ''); await toca('Guardar endereço: Servidor da mesa'); await espera(/Endereço guardado/); ok(await p.inputValue('#ed-mesa') === 'https://fabrica.test', 'endereços');
    ok(await p.innerText('h1') === await p.title() && fs.readFileSync(path.join(__dirname, '../web/nome.js'), 'utf8').match(/NOME_DO_APP = '([^'"&<\\]+)'/)[1] === await p.title(), 'o nome do app vem de nome.js');
    for (const x of ['silencio', 'limites', 'historico']) { await p.evaluate((t) => ir(t), x); await p.waitForTimeout(200); if (x === 'silencio') { await toca('Silêncio por 1 hora'); await espera(/Silêncio por 1 hora/); ok((await rede('GET', '/estado')).silencio > 0, 'silêncio'); } if (x === 'limites') { await p.fill('#l-dia', '7'); await toca('Guardar limites'); await espera(/Limites guardados/); ok((await rede('GET', '/estado')).limite_dia === 7, 'limites'); } if (x === 'historico') { await toca('Exportar agora'); await espera(/Guardado em Downloads/); ok(/Proponho/.test(feitos.filter((y) => y[0] === 'salvar').pop()[1].conteudo), 'exportar'); } }
    if (axe) { await ctx.close(); const cx = await nav.newContext({ viewport: { width: 412, height: 915 }, bypassCSP: true, locale: 'pt-BR' }), q = await cx.newPage(); await q.goto('file://' + path.join(__dirname, '../web/index.html')); await q.waitForTimeout(500); await q.addScriptTag({ path: axe });
      for (const tema of ['escuro', 'claro', 'contraste']) for (const t of await q.evaluate(() => Object.keys(TELAS))) { await q.evaluate(async ([m, x]) => { document.documentElement.dataset.tema = m; await ir(x); }, [tema, t]); const v = await q.evaluate(async () => (await axe.run(document)).violations.map((y) => y.id + ' ' + y.nodes.slice(0, 2).map((z) => z.target + ' ' + z.failureSummary).join('; '))); ok(!v.length, 'axe, ' + tema + ', ' + t, v); }
      if (process.argv[2]) { await q.evaluate(async () => { document.documentElement.dataset.tema = 'claro'; await ir('inicio'); }); await q.screenshot({ path: path.join(process.argv[2], '6-claro.jpg'), type: 'jpeg', quality: 75 }); } }
    const tmp = fs.mkdtempSync(path.join(require('os').tmpdir(), 'sinal-')); try { const jc = spawnSync('javac', ['-encoding', 'UTF-8', '-d', tmp, path.join(__dirname, '../app/src/main/java/br/caixameninas/app/Sinal.java'), path.join(__dirname, 'SinalTeste.java')], { encoding: 'utf8' });
      if (jc.error) console.log('Sem Java: a leitura das respostas não foi conferida.'); else { ok(jc.status === 0, 'Sinal.java compila', jc.stderr); const j = spawnSync('java', ['-Dstdout.encoding=UTF-8', '-cp', tmp, 'br.caixameninas.app.SinalTeste', path.join(__dirname, '../../.github/workflows')], { encoding: 'utf8' }); ok(j.status === 0, 'leitura das respostas', j.stdout + j.stderr); console.log(j.stdout.trim()); } } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
    ok(!erros.length, 'sem erro na página', erros); console.log('Tela da Caixa das Meninas: ' + n + ' conferências, tudo certo.' + (axe ? '' : ' Sem axe-core: contraste não conferido.'));
  } finally { await nav.close(); srv.kill(); }
})().catch((e) => { console.log('FALHOU: ' + e.message); process.exit(1); });
