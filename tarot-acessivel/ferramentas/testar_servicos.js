// Teste dos endereços dos servidores: node tarot-acessivel/ferramentas/testar_servicos.js
// Instalação nova no Android (ponte de mentira) começa vazia; quem já usava mantém os seus; editar, conferir se está no ar.
const assert = require('assert'), http = require('http'), { chromium } = require('playwright');
const { montar, montarConector, WEB } = require('./loja_de_teste.js'), { servir, auditar } = require('../../_padroes/a11y/auditar.js');
let feitos = 0; const ok = (c, nome, extra) => { assert(c, nome + (extra === undefined ? '' : ': ' + JSON.stringify(extra))); feitos++; console.log('ok: ' + nome); };
(async () => {
  const t = await montar(), con = await montarConector(t.guarda.constructor), srv = await servir(WEB), nav = await chromium.launch(), url = 'http://127.0.0.1:' + srv.address().port + '/index.html', erros = [];
  try {
    // o Android de mentira é o do navegador, mais a marca de que há uma ponte na hora em que servicos.js roda
    const abrir = async (antes, android) => {
      const c = await nav.newContext({ viewport: { width: 400, height: 900 }, locale: 'pt-BR' }), p = await c.newPage(); p.on('pageerror', (e) => erros.push(String(e)));
      await p.addInitScript(([a, d]) => { if (!localStorage.getItem('teste')) { localStorage.setItem('teste', '1'); Object.entries(a).forEach(([k, v]) => localStorage.setItem(k, v)); } if (d) { let vezes = 0; Object.defineProperty(window, 'Android', { configurable: true, get: () => (++vezes > 3 ? undefined : { pc: d === 'pc' }) }); } }, [antes, android]);
      await p.route('**/servicos.js', async (r) => { const x = await r.fetch(); await r.fulfill({ response: x, body: (await x.text()) + '\n;delete window.Android;' }); });
      await p.goto(url); await p.waitForTimeout(900); await p.evaluate(() => { window.__falas = []; const f = falar; falar = (x, u) => { window.__falas.push(x); f(x, u); }; }); return p;
    };
    const eram = (p) => p.evaluate(() => SERVICOS.ler());
    const n = await abrir({}, 'cel'), v = await eram(n); ok(Object.values(v).every((x) => x === ''), 'instalação nova no Android: nenhum endereço', v);
    const x = () => n.evaluate(() => ['cfg-b-assistentes', 'm-link-caixa', 'b-inicio-loja'].map((i) => !!$(i).closest('#sv-fora'))); ok(JSON.stringify(await x()) === '[true,true,false]', 'assistentes e link saem; a loja fica para começar uma', await x());
    await n.click('#b-inicio-loja'); await n.waitForTimeout(250); ok(await n.isVisible('#lj-sem-servidor') && await n.isHidden('#lj-token'), 'loja sem endereço: não pede token'); let a = await n.evaluate('(() => {' + auditar.toString() + ';return auditar("tela-loja"); })()'); ok(!a.falhas.length, 'acessível: loja sem servidor', a.falhas);
    await n.reload(); await n.waitForTimeout(700); ok(Object.values(await eram(n)).every((y) => y === ''), 'na segunda abertura continua vazia'); await n.evaluate(() => { window.__falas = []; const f = falar; falar = (z, u) => { window.__falas.push(z); f(z, u); }; });
    const j = await abrir({ 'tarot.cfg': '{}', 'anima.loja': JSON.stringify({ ligada: true, chave: 'a'.repeat(64), pub: 'x', priv: 'y' }) }, 'cel'), va = await eram(j); ok(/^https:/.test(va.mesa) && /^https:/.test(va.loja) && /^https:/.test(va.conector) && /^https:/.test(va.turn) && await j.evaluate(() => !!ljEu()), 'quem já usava mantém os quatro, e a loja ligada');
    ok(/^https:/.test((await eram(await abrir({}, 'pc'))).mesa), 'no computador, nada muda');
    ok(!(await j.evaluate(() => ajustesParaCopia())).includes('anima.servicos'), 'os endereços não vão na cópia de segurança');
    // ---- editar e conferir
    await n.evaluate(() => ir('servicos', true)); await n.waitForTimeout(250); a = await n.evaluate('(() => {' + auditar.toString() + ';return auditar("tela-servicos"); })()'); ok(!a.falhas.length, 'acessível: Meus serviços', a.falhas);
    await n.fill('#sv-loja', 'http://x.invalid'); await n.click('#sv-guardar'); ok(await n.evaluate(() => /não serve, em Loja/.test(__falas.join()) && document.activeElement.id === 'sv-loja'), 'sem https não guarda, e o foco vai ao campo');
    const antigo = http.createServer((q, r) => r.end('outra coisa')); await new Promise((f) => antigo.listen(0, '127.0.0.1', f)); const bAnt = 'http://127.0.0.1:' + antigo.address().port, c = (k, u) => n.evaluate(([k2, u2]) => svConferir(k2, u2), [k, u]);
    ok((await c('loja', t.base)).texto === 'no ar' && (await c('conector', con.base)).texto === 'no ar', 'servidores no ar'); ok(/não é o servidor/.test((await c('loja', con.base)).texto), 'endereço trocado: diz que não é o servidor certo'); ok(/versão antiga/.test((await c('loja', bAnt)).texto), 'servidor que não deixa ler: diz só que responde'); ok((await c('mesa', 'http://127.0.0.1:9')).texto === 'não responde', 'fora do ar'); antigo.close();
    await n.fill('#sv-loja', 'https://loja.exemplo.invalid/'); await n.click('#sv-conferir'); await n.waitForFunction(() => __falas.some((f) => /Loja: não responde/.test(f)), null, { timeout: 15000 }); ok(await n.locator('#sv-estados li').count() === 1, 'botão conferir: um por endereço');
    await Promise.all([n.waitForEvent('load'), n.click('#sv-guardar')]); await n.waitForTimeout(700); ok((await eram(n)).loja === 'https://loja.exemplo.invalid', 'guardar vale na próxima abertura');
    await j.evaluate(() => ir('servicos', true)); await j.waitForTimeout(200); await j.fill('#sv-loja', ''); await j.click('#sv-guardar'); await j.waitForSelector('#dialogo[open]'); await Promise.all([j.waitForEvent('load'), j.click('#dlg-sim')]); await j.waitForTimeout(700); ok(await j.evaluate(() => !ljEu() && guardado('anima.loja').chave.length === 64), 'trocar a loja avisa, e a chave antiga fica guardada');
    ok(!erros.length, 'nenhum erro', erros); console.log('\n' + feitos + ' conferências, todas certas.');
  } finally { await nav.close(); srv.close(); con.fechar(); t.fechar(); }
})().catch((e) => { console.log('FALHOU: ' + (e.stack || e)); process.exit(1); });
