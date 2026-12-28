// Teste da mesa radiônica (experimental): node tarot-acessivel/ferramentas/testar_mesa_rad.js [captura.jpg]
// Parte 1, contas: calibração, filtro, classificação e teste comparativo, com as gravações SINTÉTICAS de mesa-rad-gravacoes.
// Parte 2, tela: Chromium sem janela, com a ponte do sensor imitada, dez vezes mais rápida que o tempo real.
// NÃO cobre: sensor de verdade, MesaRadionica.java, vibração, TalkBack no aparelho.
const fs = require('fs'), path = require('path'), assert = require('assert');
const M = require('../web/mesa-rad-sensor.js');
const { TODAS, gravar, PASTA } = require('./gerar_mesa_rad.js');
const WEB = path.join(__dirname, '..', 'web');
let feitos = 0;
const ok = async (nome, fn) => { try { await fn(); feitos++; } catch (e) { console.log('FALHOU: ' + nome + '\n  ' + (e && e.message)); process.exitCode = 1; } };
const fita = (n) => JSON.parse(fs.readFileSync(path.join(PASTA, n + '.json'), 'utf8')).leituras;
const calibrar = (n, cfg) => { const c = new M.Calibrador(cfg || M.FABRICA); (Array.isArray(n) ? n : fita(n)).forEach((l) => c.entrar(l)); return c.resultado; };
function ler(n, op) {
  op = op || {}; const cfg = op.cfg || M.FABRICA, L = new M.Leitor(cfg, op.base || calibrar(op.em || 'repouso').base);
  const s = (Array.isArray(n) ? n : fita(n)).map((l) => L.entrar(l)).filter(Boolean);
  return { L, s, respostas: s.filter((r) => r.resposta).map((r) => r.resposta.direcao), quais: new Set(s.map((r) => r.qualidade)) };
}
const mudar = (fn) => { const c = M.copia(M.FABRICA); fn(c); return c; };

async function contas() {
  await ok('as gravações guardadas são as do gerador', () => TODAS.forEach(([n, s, sem, o]) => assert.deepStrictEqual(fita(n), gravar(n, s, sem, o).leituras.map((l) => l.map((v) => v + 0)), n)));
  await ok('nenhum sorteio no código da mesa', () => ['mesa-rad.js', 'mesa-rad-sensor.js'].forEach((f) => assert(!/Math\.random|getRandomValues|aleatorio\(|moeda\(/.test(fs.readFileSync(path.join(WEB, f), 'utf8')), f)));
  await ok('calibração em repouso: base, gravidade e limite', () => {
    const r = calibrar('repouso'); assert(r.ok && !r.solto); assert(r.base.mov > 0.005 && r.base.mov < 0.03, r.base.mov);
    assert(Math.abs(r.base.grav[2] - 9.81) < 0.05); assert(calibrar('repouso-em-pe').base.grav[1] > 9.5);
  });
  await ok('calibração com a mão mexendo é recusada, com motivo', () => { const r = calibrar('mexeu-na-calibracao'); assert(!r.ok && /mexeu/.test(r.motivo)); });
  await ok('calibração com poucas leituras é recusada', () => { const r = calibrar([0, 3000, 7000].map((t) => [t, 0, 0, 0, 0, 0, 9.8])); assert(!r.ok && /poucas/.test(r.motivo)); });
  await ok('celular largado na mesa é percebido', () => assert(calibrar(fita('repouso').map((l) => [l[0], 0.01, 0.01, 0.01, 0, 0, 9.81])).solto));
  await ok('filtro: tremor de 9 Hz cai para menos de 15 por cento, 1 Hz passa em mais de 80', () => {
    const ganho = (hz) => { const f = new M.Filtro(M.FABRICA); let e = 0, s = 0; for (let i = 0; i < 2000; i++) { const v = Math.sin(2 * Math.PI * hz * i / 100), x = f.passar([i * 10, v, 0, 0, 0, 0, 9.8]); if (i > 1000) { e += v * v; s += x.mov[0] * x.mov[0]; } } return Math.sqrt(s / e); };
    assert(ganho(9) < 0.15, ganho(9)); assert(ganho(1) > 0.8, ganho(1));
  });
  await ok('filtro: desvio fixo do giroscópio some; leitura repetida ou quebrada é desprezada', () => {
    const f = new M.Filtro(M.FABRICA); let x; for (let i = 0; i < 1000; i++) x = f.passar([i * 10, 0.05, 0, 0, 0, 0, 9.8]);
    assert(Math.abs(x.mov[0]) < 0.001); assert.strictEqual(f.passar([9990, 1, 1, 1, 0, 0, 9.8]), null); assert.strictEqual(f.passar([10010, NaN, 1, 1, 0, 0, 9.8]), null);
  });
  await ok('mão parada não muda a leitura', () => { const r = ler('parada'); assert.deepStrictEqual(r.respostas, []); assert(r.s.every((x) => x.direcao === 'parada')); });
  await ok('mão parada com tremor maior, calibrada nele, também não', () => { const f = fita('parada-tremor-forte'); const r = ler(f, { base: calibrar(f).base }); assert(r.s.every((x) => x.direcao === 'parada')); });
  for (const d of M.RESPONDEM) await ok('direção: ' + d, () => { const r = ler(d); assert.deepStrictEqual(r.respostas, [d]); assert(r.quais.has('bom')); assert(r.s.find((x) => x.resposta).resposta.clareza >= 90); });
  await ok('com o celular em pé, a frente continua sendo a frente', () => assert.deepStrictEqual(ler('frente-em-pe', { em: 'repouso-em-pe' }).respostas, ['frente']));
  await ok('diagonal, torção, solavanco e empurrão não viram resposta', () => ['diagonal', 'torcao', 'solavanco', 'empurrao'].forEach((n) => assert.deepStrictEqual(ler(n).respostas, [], n)));
  await ok('qualidade: confuso, solavanco, mão cansada, posição', () => { assert(ler('diagonal').quais.has('confuso')); assert(ler('solavanco').quais.has('solavanco')); assert(ler('cansada').quais.has('cansada')); assert(!ler('parada').quais.has('cansada')); assert(ler('mudou-posicao').quais.has('posicao')); });
  await ok('qualidade: buraco nas leituras é irregular', () => assert(ler(fita('parada').filter((l) => l[0] < 5000 || l[0] > 6000)).quais.has('irregular')));
  await ok('toda qualidade tem texto', () => TODAS.forEach(([n]) => ler(n).quais.forEach((q) => assert(M.QUALIDADE[q], q))));
  await ok('mesma gravação, mesma saída', () => assert.deepStrictEqual(ler('lado').s, ler('lado').s));
  await ok('limiares mudam o resultado: piso alto cala, firmeza maior demora mais', () => {
    assert.deepStrictEqual(ler('frente', { cfg: mudar((c) => { c.classificar.piso = 0.5; }) }).respostas, []);
    assert(ler('frente', { cfg: mudar((c) => { c.classificar.firmeMs = 1800; }) }).s.find((x) => x.resposta).t > ler('frente').s.find((x) => x.resposta).t);
  });
  await ok('leituras logo depois da vibração não contam', () => { const L = new M.Leitor(M.FABRICA, calibrar('repouso').base); L.ignorar(20000); assert(fita('frente').map((l) => L.entrar(l)).filter(Boolean).every((r) => r.direcao === 'parada' && !r.resposta)); });
  await ok('medidor: estabilidade, tempo, clareza e resposta errada', () => {
    const med = (pede, n) => { const m = new M.Medidor(M.FABRICA, { pede }); ler(n).s.forEach((r) => m.entrar(r)); return m; };
    const p = med('parada', 'parada'); assert(p.pronto); assert.strictEqual(p.resultado().estabilidade, 100); assert.strictEqual(p.resultado().falsas, 0);
    const f = med('frente', 'frente').resultado(); assert(f.certo && f.tempoMs > 1000 && f.tempoMs < 4000 && f.clareza > 90);
    const e = med('lado', 'frente').resultado(); assert(!e.certo && e.leu === 'frente');
    const t = M.textoDoTeste({ quando: 'hoje', caminho: 'A', base: calibrar('repouso').base, limite: 0.05, passos: [p.resultado(), f, e] }, M.FABRICA);
    assert(/estabilidade de 100 por cento/.test(t) && /1 de 2 direções certas/.test(t) && !/undefined|NaN|[*#|]/.test(t), t);
  });
  await ok('caminhos B e C previstos e desligados', () => assert(M.FABRICA.caminhos.A.feito && !M.FABRICA.caminhos.B.feito && !M.FABRICA.caminhos.C.feito));
}

// Roda na página antes do app: a ponte do sensor, imitada. `__fita` diz qual gravação toca.
function ponteDeMentira(fitas) {
  let t = 0, i = 0, qual = '', r = 0; const guardado = window.__guardado || '';
  window.__mr = { guardado, falta: '', fita: 'parada', ligado: false, mudo: false, copiado: '' };
  window.AndroidMesaRad = {
    falta: () => __mr.falta, ler: () => __mr.guardado, guardar: (j) => { __mr.guardado = j; return true; },
    ligar: () => { __mr.ligado = true; t = 0; clearInterval(r); r = setInterval(() => {
      if (__mr.mudo) return;
      if (qual !== __mr.fita) { qual = __mr.fita; i = 0; }
      const f = fitas[qual], lote = [];
      for (let k = 0; k < 10; k++) { lote.push([t].concat(f[i].slice(1))); t += 20; i++; if (i >= f.length) i = 60; }
      if (window.mesaRadLeituras) window.mesaRadLeituras(lote);
    }, 20); return ''; },
    desligar: () => { __mr.ligado = false; clearInterval(r); }
  };
}

async function tela() {
  const { chromium } = require('playwright');
  const { servir, auditar, auditarDocumento } = require('../../_padroes/a11y/auditar.js');
  const srv = await servir(WEB), url = 'http://127.0.0.1:' + srv.address().port + '/index.html', b = await chromium.launch();
  const fitas = {}; ['parada'].concat(M.RESPONDEM).forEach((n) => { fitas[n] = fita(n); });
  const abrir = async (antes) => {
    const ctx = await b.newContext({ viewport: { width: 412, height: 915 }, deviceScaleFactor: 1, locale: 'pt-BR' }), p = await ctx.newPage();
    p.erros = []; p.on('pageerror', (e) => p.erros.push(String(e).split('\n')[0]));
    if (antes) await antes(p);
    await p.goto(url); await p.waitForTimeout(1000);
    await p.evaluate(() => { const f = MesaRad.FABRICA; f.falaMs = 0; f.vibraMs = 50; f.calibrar.esperaMs = 50; f.teste.esperaMs = 300; window.__ditos = []; const a = window.falar; window.falar = (t, u) => { __ditos.push(t); return a(t, u); }; });
    await p.addScriptTag({ content: auditar.toString() + '\n' + auditarDocumento.toString() });
    return p;
  };
  const texto = (p, id) => p.textContent('#' + id);
  const ate = (p, fn, arg) => p.waitForFunction(fn, arg, { timeout: 15000 });
  const auditoria = async (p, rotulo, t) => { const r = await p.evaluate((x) => { const a = auditar(x); return a.falhas.concat(a.avisos, auditarDocumento()); }, t); assert.deepStrictEqual(r, [], rotulo); };

  const p = await abrir((x) => x.addInitScript(ponteDeMentira, fitas));
  await ok('desligada de fábrica: sem tela, só a chave em Experimentos', async () => {
    assert(!(await p.$('#tela-mesa-rad'))); await p.evaluate(() => ir('aj-lab')); assert(!(await p.isVisible('#mr-abrir'))); await auditoria(p, 'experimentos', 'tela-aj-lab');
  });
  await ok('ligar mostra o botão, e a tela abre com o foco no título', async () => {
    await p.click('#mr-liga'); await p.click('#mr-abrir'); await p.waitForTimeout(200);
    assert.strictEqual(await p.evaluate(() => document.activeElement.textContent), 'Mesa do Arcanjo Miguel');
    assert(/prontos/.test(await texto(p, 'mr-estado'))); assert(!(await p.evaluate(() => __mr.ligado))); await auditoria(p, 'mesa', 'tela-mesa-rad');
  });
  await ok('calibrar com a mão parada: diz que ficou pronta e solta o sensor', async () => {
    await p.click('#mr-calibrar'); await ate(p, () => /Calibração pronta/.test(document.getElementById('mr-estado').textContent));
    assert(!(await p.evaluate(() => __mr.ligado))); assert.strictEqual(await texto(p, 'mr-calibrar'), 'Recalibrar');
  });
  await ok('leitura: parada não responde; cada direção responde certo', async () => {
    await p.click('#mr-ler'); await p.waitForTimeout(1500); assert(/Nenhuma/.test(await texto(p, 'mr-resposta')));
    for (const [d, re] of [['frente', 'Sim, para a frente'], ['parada'], ['lado', 'Não, de um lado'], ['parada'], ['horario', 'Giro no sentido']]) {
      await p.evaluate((x) => { __mr.fita = x; }, d);
      if (re) { await ate(p, (r) => document.getElementById('mr-resposta').textContent.includes(r), re); assert(await p.evaluate((r) => __ditos.some((t) => t.startsWith(r)), re)); } else await p.waitForTimeout(500);
    }
  });
  await ok('recalibrar no meio da leitura volta a ler', async () => {
    await p.evaluate(() => { __mr.fita = 'parada'; }); await p.click('#mr-calibrar'); await ate(p, () => /Lendo/.test(document.getElementById('mr-estado').textContent));
    await p.click('#mr-ler'); assert(!(await p.evaluate(() => __mr.ligado)));
  });
  await ok('recalibrar mexendo é recusado e mantém a anterior', async () => {
    await p.evaluate(() => { __mr.fita = 'frente'; }); await p.click('#mr-calibrar');
    await ate(p, () => /anterior continua valendo/.test(document.getElementById('mr-estado').textContent)); await p.evaluate(() => { __mr.fita = 'parada'; });
  });
  await ok('teste comparativo inteiro, recalibrando no meio: resultado com foco e em texto simples', async () => {
    await p.evaluate(() => { const e = document.getElementById('mr-estado'), F = { 'Mão parada.': 'parada', 'Balance para a frente': 'frente', 'Balance de um lado': 'lado', 'no sentido do relógio': 'horario', 'contra o relógio': 'antihorario' }; let foi = false;
      new MutationObserver(() => { const t = e.textContent; __mr.fita = 'parada'; if (/^Já/.test(t)) Object.keys(F).forEach((k) => { if (t.includes(k)) __mr.fita = F[k]; });
        if (!foi && /^Movimento 3/.test(t)) { foi = true; setTimeout(() => document.getElementById('mr-calibrar').click(), 20); } }).observe(e, { childList: true, characterData: true, subtree: true }); });
    await p.click('#mr-testar'); await ate(p, () => !document.getElementById('mr-res').hidden);
    const t = await p.evaluate(() => { document.getElementById('mr-copiar').click(); return window.__teste.copiado; });
    assert(/4 de 4 direções certas/.test(t) && /estabilidade de 100/.test(t), t); assert.strictEqual(await p.evaluate(() => document.activeElement.id), 'mr-res-titulo');
    await auditoria(p, 'mesa com resultado', 'tela-mesa-rad');
    if (process.argv[2]) await p.screenshot({ path: process.argv[2], type: 'jpeg', quality: 70, fullPage: true });
  });
  await ok('ajuste fora do limite volta; dentro, guarda; fábrica desfaz', async () => {
    await p.fill('#mr-c0', '99'); await p.dispatchEvent('#mr-c0', 'change'); assert.strictEqual(await p.inputValue('#mr-c0'), '3');
    await p.fill('#mr-c0', '5'); await p.dispatchEvent('#mr-c0', 'change'); assert.strictEqual(await p.evaluate(() => JSON.parse(__mr.guardado).ajustes['classificar.vezesTremor']), 5);
    await p.click('#mr-fabrica'); assert.strictEqual(await p.inputValue('#mr-c0'), '3');
  });
  await ok('sensor mudo: avisa em vez de travar', async () => { await p.click('#mr-ler'); await p.evaluate(() => { __mr.mudo = true; }); await ate(p, () => /parou de mandar/.test(document.getElementById('mr-estado').textContent)); await p.evaluate(() => { __mr.mudo = false; }); });
  await ok('app fora da frente: avisa; sair da tela solta o sensor', async () => {
    await p.click('#mr-ler'); await p.evaluate(() => window.mesaRadParou()); assert(/saiu da frente/.test(await texto(p, 'mr-estado')));
    await p.click('#mr-ler'); await p.click('#tela-mesa-rad .voltar'); await p.waitForTimeout(50); assert(!(await p.evaluate(() => __mr.ligado))); assert.strictEqual(await p.evaluate(() => telaAtual), 'aj-lab');
  });
  await ok('nada no localStorage, em CFG nem na cópia de segurança', async () => assert(!/mesa-?rad|mr-|Arcanjo/i.test(await p.evaluate(() => JSON.stringify(localStorage) + JSON.stringify(CFG) + ajustesParaCopia()))));
  await ok('desligar tira a tela', async () => { await p.click('#mr-liga'); assert(!(await p.$('#tela-mesa-rad'))); assert(!(await p.evaluate(() => 'mesa-rad' in PREPARAR))); });
  await ok('sem erro de JavaScript', () => assert.deepStrictEqual(p.erros, []));

  const s = await abrir();
  await ok('sem sensor: aviso claro, sem botões de leitura', async () => {
    await s.evaluate(() => ir('aj-lab')); await s.click('#mr-liga'); await s.click('#mr-abrir'); assert(/Não achei sensor/.test(await texto(s, 'mr-estado'))); assert(!(await s.isVisible('#mr-ler'))); await auditoria(s, 'sem sensor', 'tela-mesa-rad');
  });
  const c = await abrir(async (x) => { await x.route('**/app.js', async (r) => { const f = await r.fetch(); await r.fulfill({ response: f, body: (await f.text()) + '\nA.pc = true;' }); }); });
  await ok('no computador não existe', async () => assert(!(await c.$('#mr-liga'))));
  await b.close(); srv.close();
}

(async () => { await contas(); await tela(); console.log(feitos + ' verificações passaram.' + (process.exitCode ? ' Houve falha.' : '')); })().catch((e) => { console.log('O teste quebrou: ' + e.stack); process.exit(2); });
