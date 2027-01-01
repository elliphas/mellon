// Teste da aparência da loja, das perguntas frequentes e da quantidade à escolha: node tarot-acessivel/ferramentas/testar_loja_aparencia.js [pasta para as fotos]
// Servidor e Telegram de mentira, dados inventados. Não substitui o aparelho, a Cloudflare nem o leitor de tela.
const assert = require('assert'), path = require('path'), fs = require('fs');
const { chromium } = require('playwright');
const { montar, WEB } = require('./loja_de_teste.js');
const { servir, auditar, auditarDocumento } = require('../../_padroes/a11y/auditar.js');
let feitos = 0;
const ok = (c, nome, extra) => { assert(c, nome + (extra === undefined ? '' : ': ' + JSON.stringify(extra))); feitos++; console.log('ok: ' + nome); };
const DONO = 501, FOTOS = process.argv[2];

(async () => {
  const t = await montar(), { selo, chamar, guarda } = t, srv = await servir(WEB), nav = await chromium.launch();
  try {
    // ---- contraste: todo par de cores do app e os quatro temas do estilo
    const D = new Function(fs.readFileSync(path.join(WEB, 'loja-dados.js'), 'utf8').replace("'use strict';", '') + ';return { LJ_FUNDOS, LJ_DESTAQUES, LJ_TEMAS, LJ_PADRAO, LJ_FAQ, LJ_ICONES, LJ_SERVICOS, LJ_MAX, ljIcone, ljPaleta, ljPaletaDe, ljMenorContraste, ljPreencher, ljAvulso };')();
    let menor = 99; for (const f of Object.values(D.LJ_FUNDOS)) for (const d of Object.values(D.LJ_DESTAQUES)) menor = Math.min(menor, D.ljPaleta(f[1], d[1]).contraste);
    ok(menor >= 4.5, 'todo par de cores passa de 4,5 para 1', menor);
    const css = fs.readFileSync(path.join(__dirname, '../loja/paginas/estilo.css'), 'utf8'), cores = (s) => Object.fromEntries([...css.match(new RegExp('^' + s + ' \\{([^}]*)\\}', 'm'))[1].matchAll(/--(\w+): (#\w+)/g)].map((x) => [x[1], x[2].length === 4 ? '#' + [...x[2].slice(1)].map((y) => y + y).join('') : x[2]])), base = cores(':root');
    for (const n of ['noite', 'vinho', 'mata', 'claro']) { const c = D.ljMenorContraste(Object.assign({}, base, n === 'noite' ? {} : cores(':root\\[data-tema=' + n + '\\]'))); ok(c >= 4.5, 'tema ' + n + ' passa de 4,5 para 1', c); }
    ok(D.LJ_SERVICOS.every((s) => D.LJ_ICONES[D.ljIcone(s)]) && /3 dias/.test(D.ljPreencher('{prazo}', { prazo: 72 })) && /1 hora$/.test(D.ljPreencher('{prazo}', { prazo: 1 })), 'todo serviço tem ícone, e a resposta leva o prazo dos ajustes');

    // ---- abrir a loja, já configurada antes desta versão
    const chave = selo.seloSorte(32), par = await selo.seloPar(), dono = (m, c, b) => chamar(m, '/api/dono' + c, b, chave), conf = (o) => dono('PUT', '/config', o);
    await dono('POST', '/ativar', { prova: t.sha('anima-loja:' + t.TOKEN), pub: par.pub }); await t.escrever(DONO, (await dono('POST', '/codigo')).comando);
    await conf({ pix: { chave: 'teste@exemplo.com', tipo: 'email', nome: 'Pessoa Teste', cidade: 'Olinda' } });
    const velha = await guarda.get('cfg'); ['cores', 'imagens', 'faq', 'saudacao', 'avulso'].forEach((k) => { delete velha[k]; }); velha.apresentacao = 'Texto meu'; velha.pacotes[0].valor = 1999; await guarda.put('cfg', velha);
    const pub = () => chamar('GET', '/api/loja'); let l = await pub();
    ok(l.faq.length === D.LJ_FAQ.length && /Que bom/.test(l.saudacao) && l.apresentacao === 'Texto meu' && l.pacotes[0].valor === 1999 && l.avulso.min === 20 && l.avulso.preco === 100 && !l.avulso.faixas.length, 'a loja já configurada ganha o novo e guarda textos e preços');

    // ---- quantidade à escolha: ajustes
    const av = (o) => conf({ avulso: Object.assign({ ativo: true, min: 20, max: 5000, preco: 100, faixas: [] }, o) });
    for (const [o, re] of [[{ min: 0 }, /Mínimo/], [{ max: 10 }, /máximo/], [{ preco: 0 }, /Preço/], [{ max: 100000, preco: 1000 }, /passaria de/], [{ faixas: [{ de: 10, bonus: 1 }] }, /faixa/], [{ faixas: [{ de: 50, bonus: 1 }, { de: 50, bonus: 2 }] }, /mesmo começo/]]) { const r = await av(o); ok(r.status === 400 && re.test(r.erro), 'ajuste errado não entra: ' + r.erro); }
    ok((await av({ faixas: [{ de: 1000, bonus: 120 }, { de: 500, bonus: 50 }] })).config.avulso.faixas[0].de === 500, 'faixas de bônus em ordem');
    await conf({ cupons: [{ id: 'LUA10', tipo: 'desconto', valor: 10, limite: 5, ativo: true }], validade: 180 });

    // ---- a página de consulente
    const c0 = await selo.seloCliente('Íris Inventada', '', l.dono); ok((await chamar('POST', '/api/cadastro', Object.assign({ aceite: 5 }, c0.corpo))).status === 200, 'cadastro');
    const auth = (await selo.seloLink(c0.segredo)).auth, eu = () => chamar('GET', '/api/eu', null, auth), compra = (o) => chamar('PUT', '/api/compra/' + selo.seloSorte(6), o, auth);
    for (const [o, nome] of [[{ quantidade: 1000, valor: 1, creditos: 1120 }, 'valor trocado'], [{ quantidade: 1000, valor: 100000, creditos: 9999 }, 'créditos trocados'], [{ quantidade: 19, valor: 1900, creditos: 19 }, 'abaixo do mínimo'], [{ quantidade: 5001, valor: 500100, creditos: 5121 }, 'acima do máximo'], [{ quantidade: 20.5, valor: 2050, creditos: 20.5 }, 'quebrado'], [{ quantidade: '100', valor: 10000, creditos: 100 }, 'texto no lugar do número'], [{ quantidade: -50, valor: -5000, creditos: -50 }, 'negativo'], [{ quantidade: null, valor: 0, creditos: 0 }, 'vazio']]) ok((await compra(o)).status >= 400, 'o servidor recusa: ' + nome);
    ok(!(await eu()).compras.length, 'nada disso abriu compra');
    const ctx = await nav.newContext({ viewport: { width: 390, height: 844 }, locale: 'pt-BR' }), p = await ctx.newPage(), erros = [], foraDaqui = [];
    const vigiar = (x) => { x.on('pageerror', (e) => erros.push(String(e))); x.on('console', (m) => { if (m.type() === 'error' && !/status of (4|5)/.test(m.text())) erros.push(m.text()); }); x.on('request', (r) => { if (!r.url().startsWith(t.base) && !/^(data|blob):/.test(r.url())) foraDaqui.push(r.url()); }); };
    vigiar(p);
    const foto = async (n, x) => { if (FOTOS) await (x || p).screenshot({ path: path.join(FOTOS, n + '.jpg'), type: 'jpeg', quality: 70, fullPage: true }); };
    const a11y = async (rotulo, x) => { await (x || p).evaluate(() => { document.querySelector('main').id = 'principal'; }); const a = await (x || p).evaluate('(() => {' + auditar.toString() + '\n' + auditarDocumento.toString() + ';return { t: auditar("principal"), d: auditarDocumento() }; })()'); ok(!a.t.falhas.length && !a.d.length, 'acessibilidade: ' + rotulo, [a.t.falhas, a.d]); };
    const falou = (re) => p.waitForFunction((s) => new RegExp(s).test(document.getElementById('fala').textContent + document.getElementById('alerta').textContent), re.source, { timeout: 8000 });
    const foco = (x) => (x || p).evaluate(() => document.activeElement.id);
    await p.goto(t.base + '/c#' + c0.segredo); await p.waitForSelector('#corpo:not([hidden])');
    ok(/Que bom ter você/.test(await p.innerText('#saudacao')), 'a página recebe com as boas-vindas');
    ok(/De 20 a 5000 créditos\. Cada crédito custa R\$ 1,00/.test(await p.innerText('#avulso')) && /A partir de 500 créditos, mais 50/.test(await p.innerText('#av-faixas')), 'a página diz de quanto a quanto, o preço e o bônus');
    await p.fill('#av-n', '10'); await p.click('#av-ver'); await falou(/de 20 a 5000/); ok(await foco() === 'av-n' && await p.isHidden('#av-caixa'), 'fora do limite: diz e volta ao campo');
    await p.fill('#av-n', '1.000'); await p.click('#av-ver'); await falou(/Total: R\$ 1\.000,00/);
    ok(await foco() === 'av-sim' && /Você recebe 1120 créditos: 1000 da compra, mais 120 de bônus\. Eles valem por 180 dias/.test(await p.innerText('#av-conta')) && !(await eu()).compras.length, 'total, bônus e validade antes de confirmar, e nada aberto ainda', await p.innerText('#av-conta')); await a11y('quantidade com o total'); await foto('cliente-quantidade');
    await p.click('#av-nao'); ok(await foco() === 'av-n' && await p.isHidden('#av-caixa'), 'mudar a quantidade');
    await p.click('#av-ver'); await p.click('#av-sim'); await falou(/Compra aberta/); let o = (await eu()).compras[0];
    ok(o.valor === 100000 && o.creditos === 1120 && /5407?1000\.00|54071000\.00/.test(o.pix), 'a compra sai com o valor do servidor no Pix', o);
    const avisos = await t.novas(async () => { await p.click('text=Já paguei'); await falou(/processamento/); await t.quieto(); }), dito = t.falas(avisos, DONO);
    ok(/R\$ 1\.000,00 por 1120 créditos/.test(dito) && /escolheu a quantidade: 1000 créditos, mais 120 de bônus/.test(dito) && t.botoes(avisos).length === 3, 'o bot diz valor, créditos, quantidade e bônus', dito);
    ok((await eu()).saldo.disponivel === 0, 'nada entra antes da aprovação'); await t.tocar(DONO, 'aprovar:' + o.id); await t.tocar(DONO, 'aprovar:' + o.id);
    const e = await eu(), dias = (e.extrato[0].vence - Date.now()) / 864e5; ok(e.saldo.disponivel === 1120 && dias > 179 && dias < 181, 'aprovada: entra uma vez, com a validade dos ajustes', e.extrato[0]);
    await p.reload(); await p.waitForSelector('#corpo:not([hidden])'); await p.fill('#cp-campo', 'lua10'); await p.click('#cp-usar'); await falou(/10 por cento/); await p.fill('#av-n', '500'); await p.click('#av-ver'); await falou(/R\$ 450,00/); await p.click('#av-sim'); await falou(/Compra aberta/);
    o = (await eu()).compras[0]; ok(o.valor === 45000 && o.creditos === 550, 'cupom e bônus juntos, com a conta do servidor', o);
    ok(/a partir de 1000, mais 120/.test(t.falas(await t.escrever(DONO, 'pacotes'))), 'o bot diz a quantidade à escolha em pacotes');
    await av({ ativo: false }); ok(!(await pub()).avulso && (await compra({ quantidade: 100, valor: 10000, creditos: 100 })).status === 409, 'desligada: some da página, e o servidor recusa'); await p.reload(); await p.waitForSelector('#corpo:not([hidden])'); ok(await p.isHidden('#avulso'), 'desligada, a página só tem os pacotes'); await av({});

    // ---- perguntas frequentes na página
    const q1 = p.getByRole('button', { name: 'Os créditos vencem?' }); ok(await q1.getAttribute('aria-expanded') === 'false' && await p.isHidden('#fq-f4'), 'as respostas vêm fechadas'); await q1.click();
    ok(await q1.getAttribute('aria-expanded') === 'true' && /valem por 180 dias/.test(await p.innerText('#fq-f4')) && !/\{/.test(await p.evaluate(() => document.getElementById('faq').textContent)), 'abre com o que está nos ajustes'); await a11y('perguntas frequentes'); await p.click('button[aria-controls=regras-caixa]'); ok(/Anthropic/.test(await p.innerText('#privacidade2')), 'o texto completo da privacidade continua em Regras');

    // ---- entrada da loja
    const v = await ctx.newPage(); vigiar(v); await v.goto(t.base + '/'); await v.waitForSelector('#corpo:not([hidden])');
    ok(await v.isHidden('#privacidade') && /Claude/.test(await v.innerText('#priv-curta')) && /cada crédito/.test(await v.innerText('#pacotes')), 'a entrada tem o aviso curto junto do cadastro, e o preço por crédito'); await v.click('button[aria-controls=privacidade]'); ok(await v.isVisible('#privacidade'), 'o texto completo abre antes de concordar');
    ok(await v.evaluate(() => [...document.querySelectorAll('svg')].every((s) => s.getAttribute('aria-hidden') === 'true') && document.querySelectorAll('#servicos svg').length === document.querySelectorAll('#servicos li').length), 'ícone em todo serviço, escondido do leitor'); await a11y('entrada', v); await v.click('button[aria-controls=privacidade]'); await foto('entrada-noite', v); await v.close();

    // ---- imagens: o servidor não confia no app
    const manda = (b) => dono('POST', '/imagem', b); ok((await manda(new Uint8Array(300 * 1024 + 1))).status === 413 && (await manda(new TextEncoder().encode('<svg xmlns="http://www.w3.org/2000/svg"></svg>'))).status === 415 && (await chamar('POST', '/api/dono/imagem', new Uint8Array(50), selo.seloSorte(32))).status === 401, 'imagem grande, SVG e chave errada não entram');
    ok((await conf({ imagens: { logo: { v: 'a'.repeat(12), alt: 'x' } } })).status === 409 && (await conf({ imagens: { logo: { v: 'https://exemplo.com/x.png', alt: 'x' } } })).status === 400 && (await conf({ imagens: { logo: { v: 'a'.repeat(12), alt: ' ' } } })).status === 400 && (await conf({ cores: { fundo: 'constructor', destaque: 'dourado' } })).status === 400, 'imagem de fora, sem texto alternativo ou cor inventada não entram');

    // ---- o app
    const ctxA = await nav.newContext({ viewport: { width: 400, height: 900 }, locale: 'pt-BR' }), q = await ctxA.newPage(); q.on('pageerror', (x) => erros.push(String(x)));
    await q.addInitScript(([s, c, pb, pv]) => { window.__servidorLoja = s; localStorage.setItem('anima.loja', JSON.stringify({ ligada: true, chave: c, pub: pb, priv: pv })); }, [t.base, chave, par.pub, par.priv]);
    await q.goto('http://127.0.0.1:' + srv.address().port + '/index.html'); await q.waitForTimeout(1200); await q.evaluate(() => { window.__falas = []; const f = falar; falar = (x, u) => { window.__falas.push(x); f(x, u); }; });
    const tela = async (id) => { await q.evaluate((x) => { pilha.length = 0; pilha.push('inicio'); ir('loja', true); ir(x); }, id); await q.waitForTimeout(600); }, bt = (n) => q.locator('section.tela:not([hidden])').getByRole('button', { name: n }).first();
    const fala = async (re, fazer) => { await q.evaluate(() => { window.__falas = []; }); await fazer(); await q.waitForFunction((s) => window.__falas.some((x) => new RegExp(s).test(x)), re.source, { timeout: 15000 }).catch(async () => { throw new Error('não falou ' + re + '; falou: ' + JSON.stringify(await q.evaluate(() => window.__falas))); }); };
    const appA11y = async (n) => { const x = await q.evaluate('(() => {' + auditar.toString() + ';return auditar("tela-" + telaAtual); })()'); ok(!x.falhas.length, 'acessível no app: ' + n, x.falhas); }, sim = async () => { await q.waitForSelector('#dialogo[open]'); await q.click('#dlg-sim'); };
    await tela('loja-precos'); await bt(/^Ligada: de 20 a 5000/).click(); await q.waitForTimeout(200); ok(/valem por 180 dias.*ano todo/s.test(await q.innerText('#lu-validade')), 'o app avisa que a validade é menor que um ano');
    await q.fill('#lu-preco', '0,90'); await q.click('#lu-nova'); await q.waitForTimeout(100); await q.keyboard.type('500'); await fala(/Créditos a mais/, () => q.click('#lu-guardar')); await q.keyboard.type('60'); await appA11y('quantidade'); await foto('app-quantidade', q); await fala(/Guardado\. Ligada.*R\$ 0,90.*500, mais 60/, () => q.click('#lu-guardar'));
    ok(JSON.stringify((await pub()).avulso) === JSON.stringify({ ativo: true, min: 20, max: 5000, preco: 90, faixas: [{ de: 500, bonus: 60 }] }), 'o app muda preço e bônus'); await fala(/Faixa tirada/, () => bt('Tirar esta faixa').click()); await fala(/Guardado/, () => q.click('#lu-guardar')); ok(!(await pub()).avulso.faixas.length, 'o app tira a faixa');
    // perguntas
    await tela('loja-faq'); await appA11y('perguntas'); await foto('app-perguntas', q); await bt('Nova pergunta').click(); await q.waitForTimeout(200); await q.fill('#li-p', 'Você lê <b>mão</b>?'); await q.fill('#li-r', 'Ainda não.'); await q.fill('#li-pos', '1'); await fala(/Pergunta guardada/, () => q.click('#li-guardar'));
    l = await pub(); ok(l.faq[0].p === 'Você lê <b>mão</b>?' && l.faq.length === 13 && await q.evaluate(() => telaAtual) === 'loja-faq', 'pergunta nova em primeiro'); await bt(/^Como funciona/).click(); await q.waitForTimeout(200); ok(await q.inputValue('#li-pos') === '2', 'mostra o lugar'); await q.fill('#li-pos', '4'); await q.click('#li-ativo'); await fala(/guardada/, () => q.click('#li-guardar')); l = await pub(); ok(l.faq.length === 12 && !l.faq.some((x) => x.id === 'f1') && (await dono('GET', '')).config.faq[3].id === 'f1', 'desligar e mudar de lugar');
    await bt(/^Você lê/).click(); await q.waitForTimeout(200); await fala(/apagada/, async () => { await q.click('#li-apagar'); await sim(); }); await fala(/prontas voltaram/, async () => { await q.click('#lz-padrao'); await sim(); }); ok((await pub()).faq.length === 12, 'apagar e voltar às prontas');
    // ícone
    await tela('loja-precos'); await bt(/^Runas/).click(); await q.waitForTimeout(200); ok(/Automático: Runa/.test(await q.innerText('#li-icone')), 'o app diz o ícone automático'); await q.selectOption('#li-icone', 'lua'); await fala(/Runas/, () => q.click('#li-guardar')); ok((await pub()).servicos.find((s) => s.id === 'runas').icone === 'lua', 'ícone trocado');
    // aparência
    await tela('loja-aparencia'); await q.selectOption('#lx-tema', 'proprio'); await q.selectOption('#lx-fundo', 'creme'); await fala(/Escureci/, () => q.selectOption('#lx-destaque', 'dourado')); await q.fill('#lx-saudacao', 'Oi. Entre sem pressa.');
    const imagem = (w, h, tipo) => q.evaluate(async ([a, b, m]) => { const c = document.createElement('canvas'); c.width = a; c.height = b; const g = c.getContext('2d'), d = g.createLinearGradient(0, 0, a, b); d.addColorStop(0, '#2b1055'); d.addColorStop(0.5, '#a45fa0'); d.addColorStop(1, '#f3c77a'); g.fillStyle = d; g.fillRect(0, 0, a, b); g.fillStyle = '#fff6d8'; for (let i = 0; i < 400; i++) g.fillRect((i * 7919) % a, (i * 104729) % b, 1 + i % 5, 1 + i % 5); g.beginPath(); g.arc(a / 2, b / 2, Math.min(a, b) / 4, 0, 7); g.fill(); const f = await new Promise((o) => c.toBlob(o, m)); return [...new Uint8Array(await f.arrayBuffer())]; }, [w, h, tipo]);
    await fala(/Não consegui abrir/, () => q.setInputFiles('#lx-logo', { name: 'x.png', mimeType: 'image/png', buffer: Buffer.from('nada') }));
    await fala(/Imagem pronta/, async () => q.setInputFiles('#lx-logo', { name: 'l.png', mimeType: 'image/png', buffer: Buffer.from(await imagem(1200, 1200, 'image/png')) })); ok(await foco(q) === 'lx-logo-alt', 'a imagem pronta leva ao texto alternativo');
    await fala(/Escreva o texto alternativo/, () => q.click('#lx-guardar')); await q.fill('#lx-logo-alt', 'Lua cheia sobre um céu roxo'); await fala(/Imagem pronta/, async () => q.setInputFiles('#lx-capa', { name: 'c.jpg', mimeType: 'image/jpeg', buffer: Buffer.from(await imagem(4000, 3000, 'image/jpeg')) })); await q.fill('#lx-capa-alt', 'Céu estrelado');
    ok(/por 900 pontos/.test(await q.innerText('#lx-capa-diz')) && [...guarda.m].filter(([k]) => k.startsWith('img:')).every(([, x]) => x.length <= D.LJ_MAX.imagem), 'a foto grande chega reduzida', await q.innerText('#lx-capa-diz')); await appA11y('aparência'); await foto('app-aparencia', q);
    // prévia
    await fala(/Abrindo a prévia/, () => q.click('#lx-previa')); const pr = await ctxA.newPage(); vigiar(pr); await pr.goto(await q.evaluate(() => window.__teste.navegador)); await pr.waitForSelector('#corpo:not([hidden])'); await pr.waitForTimeout(500);
    ok(/Entre sem pressa/.test(await pr.innerText('#saudacao')) && await pr.evaluate(() => document.getElementById('capa').naturalWidth > 0 && document.getElementById('logo').alt === 'Lua cheia sobre um céu roxo') && /Pessoa de Exemplo/.test(await pr.innerText('#nome')), 'a prévia mostra o rascunho'); await a11y('prévia', pr); await foto('previa-cliente-minhas-cores', pr);
    l = await pub(); ok(l.tema === 'noite' && !l.imagens.logo && /Que bom/.test(l.saudacao), 'a loja não mudou com a prévia');
    const n0 = guarda.m.size; await pr.click('#f-mandar'); await pr.fill('#f-pergunta', 'Teste?'); await pr.click('#f-mandar'); await pr.waitForTimeout(400); ok(guarda.m.size === n0, 'na prévia nada é mandado');
    await pr.click('#previa-outra'); await pr.waitForSelector('#corpo:not([hidden])'); await pr.waitForTimeout(500); ok(/previa-loja/.test(pr.url()) && await pr.isVisible('#capa'), 'e leva à prévia da entrada'); await foto('previa-entrada-minhas-cores', pr);
    ok((await chamar('GET', '/api/previa', null, 'errado')).status === 404 && (await fetch(t.base + '/previa')).headers.get('x-robots-tag') === 'noindex', 'sem o código, não há prévia'); const cod = pr.url().split('#')[1]; t.passar(61 * 60000); ok((await chamar('GET', '/api/previa', null, cod)).status === 404, 'a prévia vence em uma hora'); await pr.close();
    // guardar
    await q.bringToFront(); await fala(/Aparência guardada/, () => q.click('#lx-guardar')); l = await pub(); ok(l.tema === 'proprio' && l.imagens.capa.alt === 'Céu estrelado', 'guardar muda a loja'); await p.bringToFront(); await p.reload(); await p.waitForSelector('#corpo:not([hidden])'); await p.waitForTimeout(400); ok(await p.isVisible('#logo') && await p.evaluate(() => document.getElementById('enfeite').hasAttribute('hidden')), 'a foto fica no lugar do desenho');
    const r = await fetch(t.base + '/api/imagem/' + l.imagens.logo.v); ok(r.headers.get('content-type') === 'image/webp' && r.headers.get('x-content-type-options') === 'nosniff' && (await fetch(t.base + '/api/imagem/x')).status === 404, 'a imagem sai do servidor da loja');
    // cada tema, na página de consulente e na entrada, com a paleta de verdade aplicada
    for (const tema of Object.keys(D.LJ_TEMAS).filter((x) => x !== 'proprio')) {
      await conf({ tema, imagens: tema === 'aurora' || tema === 'mar' ? l.imagens : {} }); await p.reload(); await p.waitForSelector('#corpo:not([hidden])'); await p.waitForTimeout(350);
      const pal = D.ljPaletaDe(tema), tem = await p.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--borda').trim()); ok(!pal || tem === pal.cores.borda, 'tema ' + tema + ' na página'); await foto('cliente-' + tema);
      if (tema !== 'noite') { const w = await ctx.newPage(); await w.goto(t.base + '/'); await w.waitForSelector('#corpo:not([hidden])'); await w.waitForTimeout(350); await foto('entrada-' + tema, w); await w.close(); }
    }
    await conf({ imagens: {} }); t.passar(3 * 864e5); await guarda.delete('limpo'); await t.alarme(); ok(![...guarda.m.keys()].some((k) => /^im[gq]/.test(k)), 'imagem que ninguém usa sai do servidor');
    ok(!erros.length && !t.falhas.length && !foraDaqui.length, 'nenhum erro e nada de fora', [erros, t.falhas, foraDaqui]);
    console.log('\n' + feitos + ' conferências, todas certas.');
  } finally { await nav.close(); srv.close(); srv.closeAllConnections(); t.fechar(); }
})().catch((e) => { console.log('FALHOU: ' + (e.stack || e)); process.exit(1); });
