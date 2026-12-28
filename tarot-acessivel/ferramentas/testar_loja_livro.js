// Teste do Livro de leituras da loja: node tarot-acessivel/ferramentas/testar_loja_livro.js [pasta para o PDF e as fotos]
// A loja no Node, a página e o app no Chromium. Só dados inventados. Precisa do pacote pdfjs-dist, para ler o PDF que saiu.
const fs = require('fs'), path = require('path'), assert = require('assert');
const { pathToFileURL } = require('url');
const { chromium } = require('playwright');
const { montar, WEB } = require('./loja_de_teste.js');
const { servir, auditar } = require('../../_padroes/a11y/auditar.js');
let feitos = 0;
const ok = (c, nome, extra) => { assert(c, nome + (extra === undefined ? '' : ': ' + JSON.stringify(extra))); feitos++; console.log('ok: ' + nome); };
async function lerPdf(bytes) {
  const pdfjs = await import(pathToFileURL(require.resolve('pdfjs-dist/legacy/build/pdf.mjs', { paths: [__dirname, '/opt/node-tools', ...(process.env.NODE_PATH || '').split(':')] })).href), d = await pdfjs.getDocument({ data: new Uint8Array(bytes), verbosity: 0 }).promise, r = { folhas: d.numPages, texto: '', titulos: [], marcas: ((await d.getOutline()) || []).map((x) => x.title), info: (await d.getMetadata()).info, marcado: await d.getMarkInfo() };
  for (let n = 1; n <= d.numPages; n++) {
    const p = await d.getPage(n); r.texto += (await p.getTextContent()).items.map((i) => i.str).join('').replace(/ +/g, ' ') + '\n';
    const anda = (x) => { if (!x) return; if (/^H\d$/.test(x.role)) r.titulos.push(x.role); (x.children || []).forEach(anda); }; anda(await p.getStructTree());
  }
  return r;
}
(async () => {
  const t = await montar(), { selo, chamar, guarda } = t, srv = await servir(WEB), nav = await chromium.launch();
  try {
    const DONO = 777, par = await selo.seloPar(), chave = selo.seloSorte(32), dono = (m, c, b) => chamar(m, '/api/dono' + c, b, chave), agir = (o) => dono('POST', '/acao', o);
    await dono('POST', '/ativar', { prova: t.sha('anima-loja:' + t.TOKEN), pub: par.pub }); await dono('PUT', '/config', { pix: { chave: 'teste@exemplo.com', tipo: 'email' } }); await t.escrever(DONO, (await dono('POST', '/codigo')).comando);
    const servicos = async () => (await dono('GET', '')).config.servicos, livroS = async () => (await servicos()).find((s) => s.tipo === 'livro');

    // ---- a loja que já estava configurada
    const cfg = guarda.m.get('cfg'), velha = (precoPdf) => { const c = structuredClone(cfg); delete c.catalogo; c.servicos = c.servicos.map((s) => (s.tipo === 'livro' ? { id: 'pdf', nome: 'PDF completo', desc: 'x', tipo: 'pdf', preco: precoPdf, ativo: true, oraculo: '' } : s.id === 'sinastria' ? Object.assign({}, s, { preco: 150 }) : s)); guarda.m.set('cfg', c); };
    velha(30); let s = await servicos(); ok(!s.some((x) => x.tipo === 'pdf') && s.find((x) => x.id === 'livro').preco === 50 && s.find((x) => x.id === 'livro').volta === 10 && s.find((x) => x.id === 'sinastria').preco === 150 && s.length === cfg.servicos.length, 'loja já configurada: o livro entra no lugar do PDF, e os outros preços ficam');
    velha(45); ok((await livroS()).preco === 45, 'quem tinha mudado o preço do PDF fica com o preço que pôs'); velha(30);
    await agir({ acao: 'servico', servico: { id: 'livro' }, apagar: true }); ok(!(await livroS()) && guarda.m.get('cfg').catalogo === 2, 'apagado por quem atende, não volta sozinho'); velha(30); await dono('PUT', '/config', { prazo: 48 });
    ok((await agir({ acao: 'servico', servico: { id: 'livro', volta: 60 } })).status === 400 && (await agir({ acao: 'servico', servico: { id: 'sx', nome: 'Outro', tipo: 'livro', preco: 1 } })).status === 400 && (await agir({ acao: 'servico', servico: { id: 'sy', nome: 'PDF', tipo: 'pdf', preco: 1 } })).status === 400, 'não devolve mais que o preço, não há dois livros nem PDF avulso');
    await agir({ acao: 'servico', servico: { id: 'livro', tipo: 'pergunta', preco: 50 } }); ok((await livroS()).tipo === 'livro', 'o app antigo não estraga o tipo');

    // ---- cliente com respostas de antes
    const a = await selo.seloCliente('Noa Inventade', 'contato-secreto', par.pub); await agir({ acao: 'criarCliente', corpo: a.corpo }); const auth = a.corpo.auth, cid = (await dono('GET', '')).clientes[0].id, eu = () => chamar('GET', '/api/eu', null, auth);
    await chamar('POST', '/api/aceite', { versao: 5 }, auth); await agir({ acao: 'ajuste', cliente: cid, creditos: 40, motivo: 'teste', ref: 'ref-um-1' });
    const pede = async (servico, o, mais) => { const id = selo.seloSorte(6), sv = (await servicos()).find((x) => x.id === servico); return Object.assign(await chamar('PUT', '/api/pedido/' + id, Object.assign({ servico, preco: sv.preco, dono: par.pub, cif: await selo.seloFechar(par.pub, o), copia: await selo.seloFechar(a.corpo.pub, o) }, mais), auth), { pid: id }); };
    const responde = async (id, texto, de) => { const item = selo.seloSorte(6); await agir({ acao: 'responder', id, item, de, selo: await selo.seloFechar(a.corpo.pub, { texto }) }); return item; };
    const p1 = await pede('pergunta', { pergunta: 'Mudo de casa? 🌙', detalhes: 'contexto-secreto' }); await responde(p1.pid, 'Sim, e “com calma” — em março.\n\n' + 'Uma frase comprida para dobrar a folha do livro. '.repeat(120) + '\nᚠ Fim da primeira.'); await agir({ acao: 'publicar', id: p1.pid });
    ok((await pede('livro', {})).status === 402, 'sem saldo, não compra'); await agir({ acao: 'ajuste', cliente: cid, creditos: 280, motivo: 'teste', ref: 'ref-dois-2' });
    const p2 = await pede('mapa', { pergunta: '', nascimento: { nome: 'x', data: '1990-01-01', lugar: 'nascimento-secreto' } }), fid = selo.seloSorte(6), arq = selo.seloFecharBytes(a.corpo.pub, Buffer.from('%PDF-1.4 imagem'));
    await responde(p2.pid, 'Sol em Áries, escrito.', fid); await dono('PUT', '/arquivo/' + p2.pid + '/' + fid + '?selo=' + encodeURIComponent(await selo.seloFechar(a.corpo.pub, { nome: 'Mapa.pdf', mime: 'application/pdf' })), await arq); await agir({ acao: 'publicar', id: p2.pid });
    const p3 = await pede('pergunta', { pergunta: 'Ainda sem resposta' }); await responde(p3.pid, 'rascunho-secreto');

    // ---- a página
    const ctx = await nav.newContext({ viewport: { width: 390, height: 844 }, locale: 'pt-BR', acceptDownloads: true }), p = await ctx.newPage(), erros = []; p.on('pageerror', (e) => erros.push(String(e)));
    const falou = (re) => p.waitForFunction((x) => new RegExp(x).test(document.getElementById('fala').textContent + document.getElementById('alerta').textContent), re.source, { timeout: 8000 });
    const a11y = async (n) => { const x = await p.evaluate('(() => { document.querySelector("main").id = "principal";' + auditar.toString() + ';return auditar("principal"); })()'); ok(!x.falhas.length, 'acessível: ' + n, x.falhas); };
    const foto = async (n) => { if (process.argv[2]) await (await p.$('#s-livro')).screenshot({ path: path.join(process.argv[2], n + '.jpg'), type: 'jpeg', quality: 70 }); };
    const foco = () => p.evaluate(() => document.activeElement.id), baixa = async () => { const [d] = await Promise.all([p.waitForEvent('download'), p.click('#lv-baixar')]); await falou(/Livro pronto/); return { nome: d.suggestedFilename(), bytes: fs.readFileSync(await d.path()) }; };
    await p.goto(t.base + '/'); await p.waitForSelector('#corpo:not([hidden])'); ok(/Livro de leituras\s+50 créditos.*10 créditos de volta/s.test(await p.innerText('#servicos')), 'a página da loja mostra o livro, o preço e o que volta');
    await p.goto(t.base + '/c#' + a.segredo); await p.waitForSelector('#corpo:not([hidden])'); await p.waitForTimeout(300); await a11y('página antes da compra');
    ok(/Hoje ele teria 2 respostas/.test(await p.innerText('#s-livro')) && await p.isHidden('#lv-baixar') && !(await p.locator('#f-servico option[value=livro]').count()), 'antes da compra, diz quantas respostas o livro teria');
    const ler = p.getByRole('button', { name: 'Ler o texto de Mapa.pdf' }); ok(!/Sol em Áries/.test(await p.innerText('#pedidos')), 'a versão escrita do PDF vem recolhida'); await ler.click(); ok(/Sol em Áries, escrito/.test(await p.innerText('#pedidos')), 'e abre no botão');
    const saldo = (await eu()).saldo.disponivel; await p.click('#lv-comprar'); ok(await foco() === 'lv-sim' && (await eu()).saldo.disponivel === saldo, 'o primeiro toque só pergunta'); await a11y('confirmar a compra'); await foto('livro-1-confirmar'); await p.click('#lv-nao'); ok(await foco() === 'lv-comprar', 'desistir volta ao botão');
    const av = await t.novas(async () => { await p.click('#lv-comprar'); await p.click('#lv-sim'); await falou(/O livro é seu\. Voltaram 10 créditos/); await t.quieto(); });
    let e = await eu(); ok(e.saldo.disponivel === saldo - 40 && e.extrato.some((x) => x.tipo === 'volta' && x.d === 10) && e.extrato.some((x) => x.tipo === 'gasto' && x.d === -50), 'custa 50 e devolve 10 na hora', e.saldo); ok(await foco() === 'lv-baixar' && /comprou: Livro de leituras, 50 créditos, com 10 créditos de volta/.test(t.falas(av, DONO)), 'o foco vai para baixar, e quem atende é avisado');
    ok((await pede('livro', {})).status === 409 && (await eu()).saldo.disponivel === saldo - 40, 'comprar de novo não cobra nem devolve outra vez'); await a11y('com o livro'); await foto('livro-2-comprado');
    const lid = e.pedidos.find((x) => x.servico.tipo === 'livro').id, copia = e.pedidos.find((x) => x.id === lid).copia, rep = await chamar('PUT', '/api/pedido/' + lid, { servico: 'livro', preco: 50, dono: par.pub, cif: copia, copia }, auth); ok(rep.status === 200 && (await eu()).saldo.disponivel === saldo - 40, 'a mesma compra mandada de novo não repete');
    ok((await agir({ acao: 'responder', id: lid, item: selo.seloSorte(6), selo: copia })).status === 409, 'não se responde ao livro');

    // ---- o PDF
    let d = await baixa(), l = await lerPdf(d.bytes); if (process.argv[2]) fs.writeFileSync(path.join(process.argv[2], 'livro.pdf'), d.bytes);
    ok(d.nome === 'Livro de leituras de Noa Inventade.pdf' && /Mudo de casa\?/.test(l.texto) && /Sim, e “com calma” — em março/.test(l.texto) && /Fim da primeira/.test(l.texto) && /Sol em Áries, escrito/.test(l.texto) && l.folhas > 2, 'leva a pergunta e as respostas de antes da compra', l.folhas);
    ok(!/secreto|Ainda sem resposta|contexto|1990/.test(l.texto) && !/secreto/.test(d.bytes.toString('latin1')), 'sem rascunho, contexto, nascimento nem contato');
    ok(l.marcado.Marked && /\/Lang \(pt-BR\)/.test(d.bytes.toString('latin1')) && l.titulos.filter((x) => x === 'H1').length === 1 && l.titulos.filter((x) => x === 'H2').length === 2 && l.marcas.length === 2 && l.info.Title === 'Livro de leituras de Noa Inventade', 'marcado para leitor de tela: idioma, título, níveis e marcadores', [l.titulos, l.marcas]);
    ok(d.bytes.toString('latin1').includes('16A0'), 'o que a letra não tem fica no texto do leitor de tela');
    // cresce, e o arquivo que venceu continua escrito
    await agir({ acao: 'publicar', id: p3.pid }); const antes = (await eu()).saldo.disponivel; t.passar(200 * 864e5); await t.alarme(); ok((await eu()).pedidos.find((x) => x.id === p2.pid).itens.find((x) => x.id === fid).foi, 'o PDF da resposta venceu');
    const agora = (await eu()).saldo.disponivel; d = await baixa(); l = await lerPdf(d.bytes); ok(/rascunho-secreto/.test(l.texto) && /Sol em Áries, escrito/.test(l.texto) && l.marcas.length === 3 && (await eu()).saldo.disponivel === agora && antes >= agora, 'publicada outra resposta, o livro cresce sem cobrar, e o PDF vencido continua escrito');
    await agir({ acao: 'tirarItem', id: p2.pid, item: fid }); ok(!(await eu()).pedidos.find((x) => x.id === p2.pid).itens.length, 'tirar o PDF tira a versão escrita junto');
    ok(!(await agir({ acao: 'servico', servico: { id: 'livro', ativo: false } })).erro, 'desligar o serviço'); await p.reload(); await p.waitForSelector('#corpo:not([hidden])'); await p.waitForTimeout(300); ok(await p.isVisible('#lv-baixar'), 'quem comprou continua com o livro'); await agir({ acao: 'servico', servico: { id: 'livro', ativo: true, volta: 0, preco: 20 } });

    // ---- pelo app: ver a compra, desfazer, preço
    await agir({ acao: 'ajuste', cliente: cid, creditos: 5 - (await eu()).saldo.disponivel, ref: 'ref-tres-3' }); // quem já gastou o crédito de volta
    const q = await nav.newPage({ viewport: { width: 400, height: 900 }, locale: 'pt-BR' }); q.on('pageerror', (x) => erros.push(String(x)));
    await q.addInitScript(([b, c]) => { window.__servidorLoja = b; localStorage.setItem('anima.loja', JSON.stringify(c)); }, [t.base, { chave, pub: par.pub, priv: par.priv, ligada: true }]);
    await q.goto('http://127.0.0.1:' + srv.address().port + '/index.html'); await q.waitForTimeout(1200); await q.evaluate(() => { window.__falas = []; const f = falar; falar = (x, u) => { window.__falas.push(x); f(x, u); }; });
    const tela = async (id) => { await q.evaluate((x) => { pilha.length = 0; pilha.push('inicio'); ir(x, true); }, id); await q.waitForTimeout(500); }, b = (n) => q.locator('section.tela:not([hidden])').getByRole('button', { name: n }).first(), corpo = () => q.innerText('section.tela:not([hidden])');
    const appA11y = async (n) => { const x = await q.evaluate('(() => {' + auditar.toString() + ';return auditar("tela-" + telaAtual); })()'); ok(!x.falhas.length, 'acessível: ' + n, x.falhas); }, disse = (re) => q.waitForFunction((x) => window.__falas.some((y) => new RegExp(x).test(y)), re.source, { timeout: 8000 });
    await tela('loja-precos'); await b(/^Livro de leituras: 20 créditos/).click(); await q.waitForTimeout(200); ok(await q.isVisible('#li-volta') && await q.locator('#li-tipo option').count() === 1, 'no app, o livro tem preço e crédito de volta'); await appA11y('serviço do livro');
    await q.fill('#li-volta', '30'); await q.click('#li-guardar'); await disse(/mais do que o preço/); await q.fill('#li-preco', '50'); await q.fill('#li-volta', '10'); await q.click('#li-guardar'); await disse(/50 créditos, devolve 10/); ok((await livroS()).volta === 10 && (await livroS()).preco === 50, 'e os dois se mudam');
    await b(/^Runas/).click(); await q.waitForTimeout(200); ok(await q.isHidden('#li-volta') && !(await q.locator('#li-tipo option[value=livro], #li-tipo option[value=pdf]').count()), 'nos outros serviços, nada disso aparece');
    await tela('loja-pedidos'); await b(/Livro de leituras, comprado/).click(); await q.waitForTimeout(500); ok(/com 10 créditos de volta/.test(await corpo()) && await q.isHidden('#lq-responder'), 'a compra do livro não pede resposta'); await appA11y('compra do livro');
    await b('Desfazer a compra do livro').click(); await q.waitForSelector('#dialogo[open]'); await q.click('#dlg-sim'); await disse(/Compra do livro desfeita/); e = await eu(); ok(e.saldo.disponivel === 45 && !guarda.m.has('g:' + lid), 'desfazer devolve 50 e tira os 10, uma vez', e.saldo);
    ok(/já estava desfeita/.test((await agir({ acao: 'desfazerLivro', id: lid })).texto) && (await eu()).saldo.disponivel === 45 && e.extrato.every((x) => x.r === 0 || x.d !== undefined), 'desfazer de novo não muda nada');
    await p.bringToFront(); await p.reload(); await p.waitForSelector('#corpo:not([hidden])'); await p.waitForTimeout(300); ok(await p.isHidden('#lv-baixar') && await p.isVisible('#lv-comprar') && /Mudo de casa|Respondido/.test(await p.innerText('#pedidos')), 'o livro sai da página, e as respostas ficam');
    await p.click('#lv-comprar'); await falou(/Faltam 5 créditos/); ok(true, 'sem saldo, a página diz quanto falta');
    await agir({ acao: 'ajuste', cliente: cid, creditos: 5, ref: 'ref-quatro-4' }); ok((await pede('livro', {})).status === 200 && (await eu()).saldo.disponivel === 10, 'dá para comprar de novo depois de desfeita');
    ok(!erros.length && !t.falhas.length, 'nenhum erro', [erros, t.falhas]);
    console.log('\n' + feitos + ' conferências, todas certas.');
  } finally { await nav.close(); srv.close(); srv.closeAllConnections(); t.fechar(); }
})().catch((e) => { console.log('FALHOU: ' + (e.stack || e)); process.exit(1); });
