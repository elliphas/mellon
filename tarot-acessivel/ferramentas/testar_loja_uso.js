// Teste do uso do servidor: node tarot-acessivel/ferramentas/testar_loja_uso.js
// Servidor, Telegram e Cloudflare de mentira. A Cloudflare de verdade não é consultada: os nomes das medidas só ela confirma.
const assert = require('assert'), http = require('http'), { chromium } = require('playwright');
const { montar, WEB } = require('./loja_de_teste.js'), { servir, auditar } = require('../../_padroes/a11y/auditar.js');
let feitos = 0; const ok = (c, nome, extra) => { assert(c, nome + (extra === undefined ? '' : ': ' + JSON.stringify(extra))); feitos++; console.log('ok: ' + nome); };
(async () => {
  const t = await montar(), srv = await servir(WEB), nav = await chromium.launch(), TOKEN = 'k'.repeat(40), cf = { pedidos: 1200, gravadas: 81000, vence: new Date(Date.now() + 10 * 864e5).toISOString(), contas: 1, chamadas: 0 };
  const api = http.createServer(async (q, r) => { const l = []; for await (const x of q) l.push(x); const manda = (s, o) => { r.writeHead(s, { 'Content-Type': 'application/json' }); r.end(JSON.stringify(o)); }; cf.chamadas++;
    if (q.headers.authorization !== 'Bearer ' + TOKEN) return manda(403, { success: false }); if (q.url === '/user/tokens/verify') return manda(200, { result: { status: 'active', expires_on: cf.vence } });
    if (q.url.startsWith('/accounts')) return manda(200, { result: Array.from({ length: cf.contas }, (_, i) => ({ id: String(i).repeat(32) })) });
    const { query, variables } = JSON.parse(Buffer.concat(l)); assert(/^[a-f0-9]{32}$/.test(variables.conta)); if (/rowsRead/.test(query)) return manda(200, { errors: [{ message: 'unknown field' }], data: null });
    return manda(200, { data: { viewer: { accounts: [{ x: [{ sum: /rowsWritten/.test(query) ? { rowsWritten: cf.gravadas } : { requests: cf.pedidos } }] }] } } }); });
  await new Promise((f) => api.listen(0, '127.0.0.1', f)); t.env.CLOUDFLARE_API = 'http://127.0.0.1:' + api.address().port;
  try {
    const erros = [], p = await (await nav.newContext({ viewport: { width: 400, height: 900 }, locale: 'pt-BR' })).newPage(); p.on('pageerror', (e) => erros.push(String(e)));
    await p.addInitScript((s) => { window.__servidorLoja = s; localStorage.setItem('tarot.cfg', JSON.stringify({ pixChave: 'teste@exemplo.com', pixTipo: 'email', pixNome: 'Pessoa Teste', pixCidade: 'Olinda' })); }, t.base);
    await p.goto('http://127.0.0.1:' + srv.address().port + '/index.html'); await p.waitForTimeout(900); await p.evaluate(() => { window.__falas = []; const f = falar; falar = (x, u) => { window.__falas.push(x); f(x, u); }; });
    const fala = async (re, fazer) => { await p.evaluate(() => { window.__falas = []; }); await fazer(); await p.waitForFunction((s) => window.__falas.some((x) => new RegExp(s).test(x)), re.source, { timeout: 15000 }).catch(async () => { throw new Error('não falou ' + re + '; falou: ' + JSON.stringify(await p.evaluate(() => window.__falas))); }); };
    await p.evaluate(() => ir('loja', true)); await p.fill('#lj-token', t.TOKEN); await fala(/Loja ligada/, async () => { await p.click('#lj-ligar'); await p.waitForSelector('#dialogo[open]'); await p.click('#dlg-sim'); });
    const chave = await p.evaluate(() => ljEu().chave), uso = () => t.chamar('GET', '/api/dono/uso', null, chave);
    await t.escrever(501, (await t.chamar('POST', '/api/dono/codigo', {}, chave)).comando);
    for (let i = 0; i < 60; i++) await t.chamar('GET', '/api/loja'); const u = await uso(); ok(u.hoje >= 60 && u.hoje < 90 && t.guarda.m.get('uso').n % 25 === 0, 'conta os pedidos do dia, gravando de 25 em 25', u.hoje);
    await p.click('#lj-ir-uso'); await p.waitForFunction(() => /folgado/.test($('us-resumo').textContent)); const a = await p.evaluate('(() => {' + auditar.toString() + ';return auditar("tela-loja-uso"); })()'); ok(!a.falhas.length, 'acessível: uso do servidor', a.falhas);
    await p.fill('#us-token', 'z'.repeat(40)); await fala(/recusou o token/, () => p.click('#us-guardar')); ok(!t.guarda.m.has('cfToken'), 'token errado não fica');
    cf.contas = 2; await p.fill('#us-token', TOKEN); await fala(/mais de uma conta/, () => p.click('#us-guardar')); cf.contas = 1; await fala(/Token guardado no servidor\. Perto do limite: 81/, () => p.click('#us-guardar'));
    ok(/Leituras hoje: a Cloudflare não informou/.test(await p.innerText('#us-cf')) && /81\.000, 81 por cento/.test(await p.innerText('#us-cf')), 'uma medida que falta não derruba as outras');
    ok(!JSON.stringify(await uso()).includes(TOKEN) && !(await p.evaluate(() => JSON.stringify(localStorage))).includes(TOKEN) && !(await t.chamar('GET', '/api/dono/copia', null, chave)).itens.some(([k]) => k === 'cfToken'), 'o token não volta, não fica no aparelho e não vai na cópia');
    // ---- os avisos
    let f = t.falas(await t.novas(() => t.alarme()), 501); ok(/81 por cento do limite grátis: gravações/.test(f) && /vence em 10 dias/.test(f), 'o bot avisa do limite e do prazo do token', f); f = t.falas(await t.novas(() => t.alarme()), 501); ok(!f, 'não repete no mesmo dia');
    cf.gravadas = 96000; t.passar(31 * 60000); f = t.falas(await t.novas(() => t.alarme()), 501); ok(/9[56] por cento/.test(f), 'avisa de novo aos 95', f); t.guarda.m.set('uso', { dia: new Date(t.loja.agora()).toISOString().slice(0, 10), n: 79990 }); f = t.falas(await t.novas(async () => { for (let i = 0; i < 50; i++) await t.chamar('GET', '/api/loja'); }), 501); ok(/80 por cento.*pedidos do dia/.test(f), 'pedidos do dia: avisa na hora, sem esperar a limpeza', f);
    ok(/Perto do limite/.test((await t.chamar('GET', '/api/dono', null, chave)).avisoUso), 'a tela Loja também diz'); await p.evaluate(() => ir('loja-uso', true)); await p.waitForTimeout(300); await fala(/Token apagado/, async () => { await p.click('#us-tirar'); await p.waitForSelector('#dialogo[open]'); await p.click('#dlg-sim'); }); ok(!t.guarda.m.has('cfToken'), 'apagar tira do servidor');
    ok(!erros.length && !t.falhas.length, 'nenhum erro', [erros, t.falhas]); console.log('\n' + feitos + ' conferências, todas certas.');
  } finally { await nav.close(); srv.close(); api.close(); api.closeAllConnections(); t.fechar(); }
})().catch((e) => { console.log('FALHOU: ' + (e.stack || e)); process.exit(1); });
