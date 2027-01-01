// Teste da cópia da loja: node tarot-acessivel/ferramentas/testar_loja_copia.js
// O app no Chromium, com dois servidores de mentira: faz a cópia num e restaura no outro. Não substitui o aparelho nem a Cloudflare.
const assert = require('assert'), { chromium } = require('playwright');
const { montar, WEB } = require('./loja_de_teste.js'), { servir, auditar } = require('../../_padroes/a11y/auditar.js');
let feitos = 0; const ok = (c, nome, extra) => { assert(c, nome + (extra === undefined ? '' : ': ' + JSON.stringify(extra))); feitos++; console.log('ok: ' + nome); };
(async () => {
  const t = await montar(), t2 = await montar(), srv = await servir(WEB), nav = await chromium.launch();
  try {
    const erros = [], abrir = async (base, mais) => {
      const c = await nav.newContext({ viewport: { width: 400, height: 900 }, locale: 'pt-BR' }), p = await c.newPage(); p.on('pageerror', (e) => erros.push(String(e)));
      await p.addInitScript(([s, m]) => { window.__servidorLoja = s; if (localStorage.getItem('teste.semeado')) return; localStorage.setItem('teste.semeado', '1'); localStorage.setItem('anima.mudouDeLugar', '1'); localStorage.setItem('tarot.cfg', JSON.stringify({ pixChave: 'teste@exemplo.com', pixTipo: 'email', pixNome: 'Pessoa Teste', pixCidade: 'Olinda' })); Object.entries(m || {}).forEach(([k, v]) => localStorage.setItem(k, v)); }, [base, mais]);
      await p.goto('http://127.0.0.1:' + srv.address().port + '/index.html'); await p.waitForTimeout(900); await p.evaluate(() => { window.__falas = []; const f = falar; falar = (x, u) => { window.__falas.push(x); f(x, u); }; }); return p;
    };
    const fala = async (p, re, fazer) => { await p.evaluate(() => { window.__falas = []; }); await fazer(); await p.waitForFunction((s) => window.__falas.some((x) => new RegExp(s).test(x)), re.source, { timeout: 20000 }).catch(async () => { throw new Error('não falou ' + re + '; falou: ' + JSON.stringify(await p.evaluate(() => window.__falas))); }); };
    const sim = async (p, v) => { await p.waitForSelector('#dialogo[open]'); if (v !== undefined) await p.fill('#dlg-campo', v); await p.click('#dlg-sim'); await p.waitForTimeout(80); };
    const ligar = async (p, x) => { await p.evaluate(() => { pilha.length = 0; pilha.push('inicio'); ir('loja', true); }); await p.fill('#lj-token', x.TOKEN); await fala(p, /Loja ligada/, async () => { await p.click('#lj-ligar'); await sim(p); }); };
    const p = await abrir(t.base); await ligar(p, t);
    // uma pessoa com créditos, um pedido aberto e um respondido com arquivo de 1,5 MB
    const par = await p.evaluate(() => ({ pub: ljEu().pub, chave: ljEu().chave })), dono = (o) => t.chamar('POST', '/api/dono/acao', o, par.chave);
    const novo = await t.selo.seloCliente('Lia Inventada', 'contato', par.pub), { auth } = await t.selo.seloLink(novo.segredo); await dono({ acao: 'criarCliente', corpo: novo.corpo }); await t.chamar('POST', '/api/aceite', { versao: 5 }, auth);
    const cid = (await t.chamar('GET', '/api/dono', null, par.chave)).clientes[0].id; await dono({ acao: 'ajuste', cliente: cid, creditos: 500, motivo: 'teste', ref: 'aaaaaaaa1' });
    const loja = await t.chamar('GET', '/api/loja'), serv = loja.servicos.find((s) => s.tipo === 'pergunta'), ids = ['a'.repeat(12), 'b'.repeat(12)];
    for (const id of ids) { const r = await t.chamar('PUT', '/api/pedido/' + id, { servico: serv.id, preco: serv.preco, dono: par.pub, cif: await t.selo.seloFechar(par.pub, { pergunta: 'pergunta secreta ' + id }), copia: await t.selo.seloFechar(novo.corpo.pub, { pergunta: 'x' }) }, auth); assert(r.status === 200, JSON.stringify(r)); }
    const item = 'c'.repeat(12), bytes = new Uint8Array(1500000).map((_, i) => (i * 7) % 251), s = await t.selo.seloFechar(novo.corpo.pub, { nome: 'a.pdf' });
    await t.chamar('PUT', '/api/dono/arquivo/' + ids[1] + '/' + item + '?selo=' + encodeURIComponent(s), bytes, par.chave); const it = await dono({ acao: 'publicar', id: ids[1] }); assert(it.status === 200, JSON.stringify(it));
    const eu1 = await t.chamar('GET', '/api/eu', null, auth);
    // ---- a cópia
    await p.evaluate(() => ljAtualizar()); await p.click('#lj-ir-copia'); await p.waitForTimeout(300);
    const x = await p.evaluate('(() => {' + auditar.toString() + ';return auditar("tela-loja-copia"); })()'); ok(!x.falhas.length, 'acessível: cópia da loja', x.falhas);
    await fala(p, /pelo menos 8/, async () => { await p.click('#lcp-senha'); await sim(p, 'curta'); }); ok(!(await p.evaluate(() => lcpCfg().pub)), 'senha curta não serve');
    await fala(p, /Cópia da loja feita e conferida: 1 consulente e 2 pedidos\. Guardei/, async () => { await p.click('#lcp-guardar'); await sim(p, 'lua cheia 1234'); await sim(p, 'Lua Cheia, 1234'); }); ok(true, 'cópia feita, lida de volta e conferida');
    const arq = Buffer.from(await p.evaluate(() => cofreB64(__teste.lojaCopia.tudo)), 'base64'), txt = arq.toString('latin1');
    ok(arq.length > 1500000 && !txt.includes('Lia') && !txt.includes(t.TOKEN) && !txt.includes(par.chave) && !(await p.evaluate(() => JSON.stringify(localStorage))).includes('lua cheia'), 'o arquivo não mostra nome, token nem chave, e a senha não fica no aparelho');
    ok(!(await p.evaluate(() => ajustesParaCopia())).includes('lojaCopia'), 'a chave da cópia não vai na cópia de segurança do Ânima');
    // mudança no meio: começa de novo, e a cópia sai igual
    let vezes = 0; await p.route('**/api/dono/copia', async (r) => { vezes++; const resp = await r.fetch(); const j = await resp.json(); if (vezes === 1) j.proximo = '0|'; await r.fulfill({ response: resp, json: j }); });
    await p.route('**/api/dono/copia?de=0%7C', async (r) => { await dono({ acao: 'ajuste', cliente: cid, creditos: 1, motivo: 'no meio', ref: 'bbbbbbbb1' }); await r.continue(); });
    await p.evaluate(() => lcpFazer('guardar')); ok(vezes === 2, 'mudou no meio: a cópia recomeça', vezes); await p.unrouteAll();
    // ---- semanal
    await p.click('#lcp-auto'); await p.evaluate(() => lcpPor({ ultima: Date.now() - 8 * 864e5 })); await fala(p, /Cópia semanal da loja feita e conferida/, () => p.evaluate(() => lcpSemanal())); ok(await p.evaluate(() => /semanal/.test(__teste.lojaCopia.nome)), 'cópia semanal'); await p.evaluate(() => { window.__falas = []; return lcpSemanal(); }); ok(!(await p.evaluate(() => __falas.length)), 'dentro da semana, não repete');
    // ---- restaurar noutro servidor, com outro aparelho
    const p2 = await abrir(t2.base), por = (b) => p2.setInputFiles('#lcp-arquivo', { name: 'loja.anima', mimeType: 'application/octet-stream', buffer: b });
    await ligar(p2, t2); await p2.click('#lj-ir-copia');
    const ruim = Buffer.from(arq); ruim[900000] ^= 1;
    await fala(p2, /cortado/, async () => { await por(arq.subarray(0, arq.length - 50)); await sim(p2, 'errada123'); await p2.waitForFunction(() => /não é a senha/.test(document.querySelector('#dlg-texto').textContent)); await sim(p2, 'lua cheia 1234'); });
    await fala(p2, /estragado/, async () => { await por(ruim); await sim(p2, 'lua cheia 1234'); }); ok(![...t2.guarda.m.keys()].some((k) => /^(c:|restauro)/.test(k)), 'arquivo cortado ou mexido: nada entra no servidor');
    await fala(p2, /Loja restaurada, com 1 consulente/, async () => { await por(arq); await sim(p2, 'lua cheia 1234'); await sim(p2); });
    const eu2 = await t2.chamar('GET', '/api/eu', null, auth); ok(JSON.stringify([eu2.saldo, eu2.extrato, eu2.pedidos, eu2.nome]) === JSON.stringify([eu1.saldo, eu1.extrato, eu1.pedidos, eu1.nome]), 'o link, o saldo, o extrato e os pedidos do cliente são os mesmos');
    const r = await fetch(t2.base + '/api/arquivo/' + ids[1] + '/' + item, { headers: { Authorization: 'Bearer ' + auth } }); ok(Buffer.from(await r.arrayBuffer()).equals(Buffer.from(bytes)), 'o arquivo volta inteiro');
    await p2.evaluate((id) => ljAbrirPedido(id), ids[0]); await p2.waitForFunction((id) => document.querySelector('#lq-corpo').textContent.includes('pergunta secreta ' + id), ids[0]); ok(true, 'o aparelho novo abre a pergunta');
    ok(t2.guarda.m.get('cota') === bytes.length && !t2.guarda.m.has('restauro'), 'espaço contado de novo');
    await p2.evaluate(() => { pilha.length = 0; pilha.push('inicio'); ir('loja-copia', true); }); await fala(p2, /já tem consulentes/, async () => { await por(arq); await sim(p2, 'lua cheia 1234'); await sim(p2); }); ok(true, 'loja com consulentes não é trocada');
    // ---- parada no meio
    await t2.chamar('DELETE', '/api/dono', null, await p2.evaluate(() => ljEu().chave)); await p2.evaluate(() => ljEsquecer()); await ligar(p2, t2); const ch2 = await p2.evaluate(() => ljEu().chave);
    ok((await t2.chamar('PUT', '/api/dono/copia/itens', { itens: [['cfg', {}]] }, ch2)).status === 409, 'sem começar, nada entra'); await t2.chamar('POST', '/api/dono/copia/comecar', { pub: par.pub }, ch2);
    ok((await t2.chamar('GET', '/api/loja')).status === 503 && (await t2.chamar('GET', '/api/dono', null, ch2)).status === 409, 'no meio, a loja fica fora do ar'); ok((await t2.chamar('PUT', '/api/dono/copia/itens', { itens: [['dono', { chave: 'x' }]] }, ch2)).status === 400, 'não aceita trocar quem é dono');
    ok((await t2.chamar('POST', '/api/dono/copia/terminar', { total: { c: 3 } }, ch2)).status === 409, 'faltando algo, não abre'); await p2.evaluate(() => { pilha.length = 0; pilha.push('inicio'); ir('loja-copia', true); }); await fala(p2, /Restauração desfeita/, async () => { await p2.click('#lcp-desistir'); await sim(p2); }); ok((await t2.chamar('GET', '/api/loja')).aberta, 'desistir devolve a loja vazia, com os ajustes dela');
    ok(!erros.length && !t.falhas.length && t2.falhas.every((f) => f === 'GET /api/loja 503'), 'nenhum erro', [erros, t.falhas, t2.falhas]); console.log('\n' + feitos + ' conferências, todas certas.');
  } finally { await nav.close(); srv.close(); t.fechar(); t2.fechar(); }
})().catch((e) => { console.log('FALHOU: ' + (e.stack || e)); process.exit(1); });
