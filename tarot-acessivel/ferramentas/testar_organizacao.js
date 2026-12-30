// Teste da organização das telas: node tarot-acessivel/ferramentas/testar_organizacao.js
// Confere a ordem da tela inicial, os nomes antigos de tela, a busca de ajustes, o aviso de uma vez só e que nenhum texto diz jogar ou jogo.
const path = require('path'), assert = require('assert');
const { chromium } = require('playwright'), { servir } = require('../../_padroes/a11y/auditar.js');
let falhas = 0; const ok = async (nome, fn) => { try { await fn(); console.log('ok: ' + nome); } catch (e) { falhas++; console.log('FALHOU: ' + nome + '\n  ' + String(e.message).split('\n').slice(0, 12).join('\n  ')); } };
(async () => {
  const srv = await servir(path.join(__dirname, '../web')), url = 'http://127.0.0.1:' + srv.address().port + '/index.html', b = await chromium.launch(), ctx = await b.newContext({ viewport: { width: 412, height: 915 }, locale: 'pt-BR' }), p = await ctx.newPage(), erros = [];
  p.setDefaultTimeout(5000); p.on('pageerror', (e) => erros.push(String(e))); await p.goto(url); await p.waitForTimeout(600);
  const em = (f, a) => p.evaluate(f, a), botoes = (t) => em((x) => { ir(x, true); return Array.from(document.querySelectorAll('#tela-' + x + ' button')).filter((e) => e.offsetParent && !e.matches('.voltar')).map((e) => (e.getAttribute('aria-label') || e.textContent).trim().split(':')[0]); }, t);
  await ok('tela inicial: só o que se usa, nesta ordem', async () => { assert.deepStrictEqual(await botoes('inicio'), ['Consultar', 'Consulentes', 'Baralhos', 'Loja', 'Perfil e ajustes']); });
  await ok('Consultar e Perfil e ajustes', async () => {
    assert.deepStrictEqual(await botoes('consultar'), ['Consulta rápida', 'Consulta com ficha', 'Mesas radiônicas', 'Consultas prontas']);
    assert.deepStrictEqual(await botoes('config'), ['Perfil e assinatura', 'Assistentes', 'Aparência e sons', 'Mesa de cartas e gestos', 'Pagamentos e arquivo', 'Segurança e cópias', 'Meus serviços', 'Computador, atualização e ajuda']);
  });
  await ok('nomes antigos de tela continuam abrindo', async () => { assert.deepStrictEqual(await em(() => ['ajustes', 'claude-fichas', 'padrao-jogo', 'modelos-jogo'].map((t) => { ir(t, true); return telaAtual; })), ['config', 'claude', 'padrao-jogo', 'modelos-jogo']); });
  await ok('todo botão de grupo abre uma tela, e Voltar retorna', async () => {
    const r = await em(() => { const mal = []; document.querySelectorAll('button[data-ir]').forEach((e) => { const de = e.closest('.tela').id.slice(5); pilha.length = 0; ir(de, true); e.click(); if (telaAtual !== e.dataset.ir || $('tela-' + telaAtual).hidden) mal.push(e.textContent); voltar(); if (telaAtual !== de) mal.push('volta de ' + e.textContent); }); return mal; }); assert.deepStrictEqual(r, []);
  });
  await ok('dois ajustes não têm o mesmo nome', async () => { const l = await em(() => Array.from(document.querySelectorAll('#cfg-grupos button, [id^=tela-cfg-] button:not(.voltar)')).map((e) => e.textContent.split(':')[0].trim())); assert.strictEqual(new Set(l).size, l.length, l.join(' | ')); });
  await ok('busca: acha sem acento, diz quantos e abre no ajuste', async () => {
    await em(() => { pilha.length = 0; ir('config', true); }); const acha = async (t) => { await p.fill('#ba-texto', t); await p.waitForTimeout(500); return p.$$eval('#ba-lista button', (l) => l.map((x) => x.textContent)); };
    assert((await acha('boas vindas')).some((t) => /Bem-vindo|boas-vindas/i.test(t)) || (await acha('bem vindo')).some((t) => /em Abertura e tela inicial/.test(t))); assert(await p.isHidden('#cfg-grupos'));
    for (const [t, re] of [['marca d agua', /^Marca d'água, em Perfil e assinatura/], ['pix', /em Pagamentos/], ['vibracao', /em Sons e vibração/], ['experimentos', /^Experimentos/], ['claude', /Claude/]]) assert((await acha(t)).some((x) => re.test(x)), t);
    assert.deepStrictEqual(await acha('xyzxyz'), []); assert(/Nenhum ajuste/.test(await p.textContent('#ba-conta')));
    await acha('marca d agua'); assert(/^1 ajuste achado|ajustes achados/.test(await p.textContent('#ba-conta'))); await p.keyboard.press('Enter'); await p.keyboard.press('Enter'); await p.waitForTimeout(400);
    assert.deepStrictEqual(await em(() => [telaAtual, document.activeElement.id]), ['aj-perfil', 'cf-marca']); await em(() => voltar()); assert.deepStrictEqual(await em(() => [telaAtual, $('ba-texto').value, $('ba-lista').children.length > 0]), ['config', 'marca d agua', true]);
    await em(() => { voltar(); ir('config'); }); assert.deepStrictEqual(await em(() => [$('ba-texto').value, $('cfg-grupos').hidden]), ['', false]);
  });
  await ok('a assinatura do arquivo se edita em Perfil e assinatura', async () => { await em(() => ir('aj-perfil', true)); await p.fill('#arq-nome', 'Nome Inventado'); await em(() => { ir('inicio', true); ir('aj-perfil', true); }); assert.strictEqual(await p.inputValue('#arq-nome'), 'Nome Inventado'); });
  await ok('nenhuma tela diz jogar nem jogo', async () => {
    const l = await em(() => { const r = [], re = /[^.]{0,40}\bjog(o|os|a|ar|ue|uei|ou|ada|adas|ado|ando)\b[^.]{0,30}/gi; document.querySelectorAll('.tela').forEach((t) => { if (t.id === 'tela-diagnostico') return; try { ir(t.id.slice(5), true); } catch (e) { /* tela que só abre com estado: vale o texto dela */ } const x = t.textContent + ' ' + Array.from(t.querySelectorAll('[aria-label],[placeholder]')).map((e) => (e.getAttribute('aria-label') || '') + ' ' + (e.placeholder || '')).join('. '); (x.match(re) || []).forEach((m) => r.push(t.id + ': ' + m)); }); return r; }); assert.deepStrictEqual(l, []);
  });
  await ok('o aviso do que mudou: quem é de agora não ouve; quem já usava ouve uma vez', async () => {
    assert.strictEqual(await em(() => localStorage.getItem('anima.mudouDeLugar') + !!window.mudouDeLugar), '1false');
    await em(() => { localStorage.removeItem('anima.mudouDeLugar'); csSalvarC && consulentes.push({ id: 'c1', nome: 'Pessoa Teste' }); csSalvarC(); }); await p.reload(); await p.waitForTimeout(300); assert.strictEqual(await em(() => window.mudouDeLugar), true);
    await em(() => { window.__d = []; const a = falar; falar = (t, u) => { __d.push(t); return a(t, u); }; }); await p.waitForFunction(() => __d.some((t) => /organizado de outro jeito/.test(t)), null, { timeout: 9000 }); await p.reload(); await p.waitForTimeout(300); assert(!(await em(() => window.mudouDeLugar)));
  });
  await ok('sem erro de JavaScript', async () => assert.deepStrictEqual(erros, []));
  await b.close(); srv.close(); console.log(falhas ? falhas + ' falha(s)' : 'Organização: tudo certo'); process.exit(falhas ? 1 : 0);
})().catch((e) => { console.log('O teste quebrou: ' + e.message); process.exit(2); });
