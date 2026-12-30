// Teste da demonstração: node tarot-acessivel/ferramentas/testar_demonstracao.js
// Com uma ponte de mentira no lugar da do aparelho: o que é de verdade não pode ser lido nem mudar, e nada pode sair para a internet.
const assert = require('assert'), { chromium } = require('playwright');
const { servir, auditar } = require('../../_padroes/a11y/auditar.js'), WEB = require('path').join(__dirname, '../web');
let feitos = 0; const ok = (c, nome, extra) => { assert(c, nome + (extra === undefined ? '' : ': ' + JSON.stringify(extra))); feitos++; console.log('ok: ' + nome); };
(async () => {
  const srv = await servir(WEB), nav = await chromium.launch(), url = 'http://127.0.0.1:' + srv.address().port + '/index.html', erros = [], fora = [];
  try {
    const c = await nav.newContext({ viewport: { width: 400, height: 900 }, locale: 'pt-BR' }), p = await c.newPage(); p.on('pageerror', (e) => erros.push(String(e))); p.on('request', (r) => { if (!r.url().startsWith('http://127.0.0.1') && !/^(blob|data):/.test(r.url())) fora.push(r.url()); });
    await p.addInitScript(() => {
      if (!localStorage.getItem('tarot.cfg')) { localStorage.setItem('tarot.cfg', JSON.stringify({ abertura: 'nenhuma' })); localStorage.setItem('tarot.consulentes', JSON.stringify([{ id: 'v1', nome: 'Pessoa Verdadeira', criado: 1 }])); }
      if (sessionStorage.getItem('anima.demo') === '1') { window.__chamou = []; window.Android = new Proxy({ versao: () => '9', vibrar: () => {}, recarregar: () => location.reload() }, { get: (o, k) => (k === 'then' ? undefined : (...a) => { window.__chamou.push(k); return o[k] ? o[k](...a) : ''; }) }); }
    });
    await p.goto(url); await p.waitForTimeout(900); const antes = await p.evaluate(() => JSON.stringify(Object.entries(localStorage).sort())); await p.evaluate(() => ir('cfg-ajuda', true)); await p.waitForTimeout(200);
    const abrir = async (b) => { const l = p.waitForEvent('load'); await b(); await l; await p.waitForTimeout(1500); }; await abrir(async () => { await p.click('#b-demo'); await p.waitForSelector('#dialogo[open]'); await p.click('#dlg-sim'); });
    ok(await p.isVisible('#demo-sair') && await p.evaluate(() => consulentes.length === 2 && !JSON.stringify(consulentes).includes('Verdadeira')), 'abre com fichas inventadas, sem as de verdade');
    await p.waitForFunction(() => /1 pedido e 1 outra coisa esperam/.test($('b-inicio-loja').textContent), null, { timeout: 15000 }).catch(async () => { throw new Error('a loja não abriu: ' + await p.innerText('#demo-faixa') + await p.innerText('#b-inicio-loja')); }); await p.click('#b-inicio-loja'); await p.waitForTimeout(500); const a = await p.evaluate('(() => {' + auditar.toString() + ';return auditar("tela-loja"); })()'); ok(!a.falhas.length, 'a loja inventada abre, acessível', a.falhas);
    await p.evaluate(() => { window.__falas = []; const f = falar; falar = (x, u) => { window.__falas.push(x); f(x, u); }; }); const fala = async (re) => p.waitForFunction((s) => window.__falas.some((x) => new RegExp(s).test(x)), re.source, { timeout: 8000 }).catch(async () => { throw new Error('não falou ' + re + ': ' + JSON.stringify(await p.evaluate(() => window.__falas))); });
    await p.locator('#lj-esperando button', { hasText: /^Recebi/ }).click(); await fala(/Aprovado/); ok(true, 'dá para aprovar uma compra inventada'); await p.locator('#lj-esperando ul button').first().click(); await p.waitForFunction(() => /meu mapa diz sobre trabalho/.test(document.body.innerText)); ok(true, 'e abrir o pedido, com a pergunta');
    await p.evaluate(() => { A.fotografar('x', 'y'); A.mandarTexto('x'); A.mandarImagem('', '', ''); }); await fala(/Na demonstração isto não funciona/); await p.evaluate(() => { consulentes.push({ id: 'x', nome: 'Outra', criado: 1 }); csSalvarC(); guardar('tarot.cfg', { tema: 'x' }); }); await p.evaluate(() => fetch('https://exemplo.com/').catch(() => {}));
    const usou = await p.evaluate(() => [...new Set(window.__chamou)].filter((k) => !/^(vibra|tem|sacudir|leitor|falarLeitor|tela|barras|versao|recarregar)/.test(String(k)))); ok(!usou.length, 'da ponte do aparelho, só gesto, vibração, fala e tela', usou); ok(!fora.length, 'nada foi para a internet', fora);
    await abrir(() => p.click('#demo-sair')); ok(await p.isHidden('#demo-faixa') && await p.evaluate(() => consulentes.length === 1 && consulentes[0].nome === 'Pessoa Verdadeira'), 'sair volta ao que é de verdade'); const depois = await p.evaluate(() => JSON.stringify(Object.entries(localStorage).sort())); ok(depois === antes, 'nada mudou no que estava guardado', depois === antes ? undefined : [antes.length, depois.length]);
    ok(!erros.length, 'nenhum erro', erros); console.log('\n' + feitos + ' conferências, todas certas.');
  } finally { await nav.close(); srv.close(); }
})().catch((e) => { console.log('FALHOU: ' + (e.stack || e)); process.exit(1); });
