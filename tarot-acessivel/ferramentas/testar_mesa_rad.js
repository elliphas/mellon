// Teste da mesa radiônica (experimental): node tarot-acessivel/ferramentas/testar_mesa_rad.js [captura.jpg]
// Parte 1, contas: calibração, filtro, classificação e teste comparativo, com as gravações SINTÉTICAS de mesa-rad-gravacoes.
// Parte 2, tela: Chromium sem janela, com a ponte do sensor imitada, dez vezes mais rápida que o tempo real.
// NÃO cobre: sensor e dedo de verdade, MesaRadionica.java, AreaDedo.java, vibração, TalkBack no aparelho.
const fs = require('fs'), path = require('path'), assert = require('assert');
const M = require('../web/mesa-rad-sensor.js');
const { TODAS, gravar, PASTA, DEDOS } = require('./gerar_mesa_rad.js');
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
  await ok('caminhos A e D feitos; B e C previstos e desligados', () => assert.deepStrictEqual(Object.values(M.FABRICA.caminhos).map((c) => c.feito), [true, false, false, true]));

  // ---- caminho D, o dedo na tela
  const cd = M.noCaminho(mudar((c) => { c.caminho = 'D'; })), doDedo = (pontos) => { const d = new M.Dedo(cd); return pontos.flatMap((p) => d.entrar(p)); };
  const bd = calibrar(doDedo(DEDOS.parada()), cd), lerD = (n) => ler(doDedo(Array.isArray(n) ? n : DEDOS[n]()), { cfg: cd, base: bd.base });
  await ok('dedo: os limiares mudam só no caminho D, e a fábrica fica como era', () => { assert(cd.classificar.piso < 0.02 && M.FABRICA.classificar.piso === 0.05); assert.strictEqual(M.noCaminho(M.FABRICA), M.FABRICA); });
  await ok('dedo parado calibra o tremor; mexendo ou saindo da tela, recusa e diz por quê', () => {
    assert(bd.ok && !bd.solto && bd.base.mov < 0.01, JSON.stringify(bd)); assert(/dedo se mexeu/.test(calibrar(doDedo(DEDOS.frente()), cd).motivo)); assert(/saiu da área/.test(calibrar(doDedo(DEDOS.solta()), cd).motivo));
  });
  await ok('dedo parado não responde; cada direção responde só ela, também com atrito e círculo cortado na borda', () => {
    assert.deepStrictEqual(lerD('parada').respostas, []); M.RESPONDEM.forEach((n) => assert.deepStrictEqual(lerD(n).respostas, [n], n));
    assert.deepStrictEqual(lerD('atrito').respostas, ['frente']); assert.deepStrictEqual(lerD('borda').respostas, ['horario']);
  });
  await ok('dedo: a velocidade sai em centímetros por segundo', () => { const v = lerD('frente').s.find((r) => r.resposta).resposta.velocidade * 180 / Math.PI; assert(v > 4 && v < 9, v); }); // 1,5 cm a 1 Hz: 6,7 na média quadrática
  await ok('tirar o dedo, ou tocar aos poucos, não vira resposta', () => { ['solta', 'toques'].forEach((n) => { const r = lerD(n); assert.deepStrictEqual(r.respostas, [], n); assert(r.quais.has('semdedo'), n); }); });
  await ok('dedo: ponto atrasado, repetido ou quebrado não muda nada, e buraco vira leitura irregular', () => {
    const p = DEDOS.frente(), sujo = p.flatMap((q, i) => (i % 5 ? [q] : [q, [q[0] - 3, 99, 99, 1], q, [NaN, 0, 0, 1], null]));
    assert.deepStrictEqual(doDedo(sujo), doDedo(p)); assert(lerD(p.filter((q) => q[0] < 3000 || q[0] > 3900)).quais.has('irregular'));
  });
  await ok('mesmas leituras, mesma resposta: não há sorteio', () => { assert.deepStrictEqual(lerD('lado').s, lerD('lado').s); ['mesa-rad.js', 'mesa-rad-sensor.js'].forEach((f) => assert(!/Math\.random|getRandomValues/.test(fs.readFileSync(path.join(WEB, f), 'utf8')), f)); });
  await ok('comparação: só com os dois caminhos, com o último de cada um', () => {
    const r = (certas) => ({ certas, total: 4, tempoMs: 2000, clareza: 90, estabilidade: 100, falsas: 0 }), t = M.textoDaComparacao([{ caminho: 'A', resumo: r(1) }, { caminho: 'D', resumo: r(4) }, { caminho: 'A', resumo: r(3) }, { caminho: 'A', texto: 'antigo, sem resumo' }], M.FABRICA);
    assert.strictEqual(M.textoDaComparacao([{ caminho: 'A', resumo: r(1) }], M.FABRICA), ''); assert(/mão leve: 3 de 4/.test(t) && /Dedo na tela: 4 de 4/.test(t) && !/undefined|NaN|null/.test(t), t);
    assert(!/undefined|NaN|null/.test(M.textoDaComparacao([{ caminho: 'A', resumo: M.resumoDoTeste([]) }, { caminho: 'D', resumo: M.resumoDoTeste([{ pede: 'lado', leu: '', certo: false }]) }], M.FABRICA)));
  });
}

// Roda na página antes do app: a ponte do sensor, imitada. `__fita` diz qual gravação toca.
function ponteDeMentira({ fitas, dedos }) {
  let t = 0, i = 0, qual = '', r = 0, rd = 0; const guardado = window.__guardado || '';
  window.__mr = { guardado, falta: '', fita: 'parada', ligado: false, mudo: false, copiado: '', area: 0, dedo: '', naArea: [] };
  window.AndroidMesaRad = {
    falta: () => __mr.falta, ler: () => __mr.guardado, guardar: (j) => { __mr.guardado = j; return true; },
    ligar: () => { __mr.ligado = true; t = 0; clearInterval(r); r = setInterval(() => {
      if (__mr.mudo) return;
      if (qual !== __mr.fita) { qual = __mr.fita; i = 0; }
      const f = fitas[qual], lote = [];
      for (let k = 0; k < 10; k++) { lote.push([t].concat(f[i].slice(1))); t += 20; i++; if (i >= f.length) i = 60; }
      if (window.mesaRadLeituras) window.mesaRadLeituras(lote);
    }, 20); return ''; },
    desligar: () => { __mr.ligado = false; clearInterval(r); },
    // a área do dedo, imitada: pontos dez vezes mais rápidos. `dedo` diz o movimento, '' é sem dedo na tela
    dedoAbrir: (ms) => { __mr.area = ms; let td = 0, j = 0, q = ''; clearInterval(rd); rd = setInterval(() => {
      const lote = [], ate = td + 200; if (q !== __mr.dedo) { q = __mr.dedo; j = 0; }
      if (!q) for (; td < ate; td += 20) lote.push([td, 0, 0, 0]);
      else { const f = dedos[q]; while (td < ate) { const a = f[j], b = f[j + 1]; lote.push([td, a[1], a[2], a[3]]); if (b) { td += b[0] - a[0]; j++; } else { j = f.findIndex((x) => x[0] >= 2000); td += 8; } } }
      if (window.mesaRadDedo) window.mesaRadDedo(lote);
    }, 20); return ''; },
    dedoFechar: () => { __mr.area = 0; clearInterval(rd); },
    dedoDizer: (x) => { __mr.naArea.push(x); },
    sairDaArea: (motivo) => { __mr.area = 0; clearInterval(rd); window.mesaRadDedoSaiu(motivo); }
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
    await p.evaluate(() => { const f = MesaRad.FABRICA; f.espera.letraMs = 0; f.espera.antesMs = 300; f.vibraMs = 50; window.__ditos = []; const a = window.falar; window.falar = (t, u) => { __ditos.push(t); return a(t, u); }; });
    await p.addScriptTag({ content: auditar.toString() + '\n' + auditarDocumento.toString() });
    return p;
  };
  const texto = (p, id) => p.textContent('#' + id);
  const ate = (p, fn, arg) => p.waitForFunction(fn, arg, { timeout: 15000 });
  const auditoria = async (p, rotulo, t) => { const r = await p.evaluate((x) => { const a = auditar(x); return a.falhas.concat(a.avisos, auditarDocumento()); }, t); assert.deepStrictEqual(r, [], rotulo); };

  const p = await abrir((x) => x.addInitScript(ponteDeMentira, { fitas, dedos: Object.fromEntries(Object.keys(DEDOS).map((k) => [k, DEDOS[k](20)])) }));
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
  await ok('escolher o dedo: explica o TalkBack e as saídas, e pede calibração própria', async () => {
    await p.selectOption('#mr-caminho', 'D'); const t = await p.innerText('#tela-mesa-rad'); assert(/só então mexa/.test(t) && /segure no segundo toque/.test(t) && /Para sair: Voltar/.test(t) && !/Segure o celular baixo/.test(t), t);
    assert.strictEqual(await texto(p, 'mr-calibrar'), 'Calibrar'); assert(/Área do dedo pronta/.test(await texto(p, 'mr-estado'))); assert.strictEqual(await p.evaluate(() => JSON.parse(__mr.guardado).caminho), 'D'); await auditoria(p, 'mesa, caminho do dedo', 'tela-mesa-rad');
  });
  await ok('dedo: sem dedo na área não calibra e chama; com o dedo, calibra e fecha a área', async () => {
    await p.evaluate(() => { MesaRad.FABRICA.dedo.chamaMs = 400; }); await p.click('#mr-calibrar'); await ate(p, () => __mr.naArea.some((x) => /Ainda não sinto o dedo/.test(x))); assert.strictEqual(await p.evaluate(() => __mr.area), 180000);
    await p.evaluate(() => { __mr.dedo = 'parada'; }); await ate(p, () => /Calibração pronta. Tremor do dedo/.test(document.getElementById('mr-estado').textContent)); assert.strictEqual(await p.evaluate(() => __mr.area), 0);
    assert(await p.evaluate(() => __mr.naArea.some((x) => /Dedo parado/.test(x)) && !__ditos.some((x) => /Dedo parado/.test(x)))); // com a área aberta, a fala sai por ela
    await ate(p, () => __ditos.some((x) => /Tremor do dedo/.test(x)));
  });
  await ok('dedo: lê direção com velocidade; Voltar, Parar e tempo limite saem com aviso e soltam tudo', async () => {
    await p.click('#mr-ler'); await p.waitForTimeout(400); await p.evaluate(() => { __mr.dedo = 'lado'; }); await ate(p, () => /Não, de um lado para o outro.*centímetros por segundo/.test(document.getElementById('mr-resposta').textContent)); assert(await p.evaluate(() => __mr.naArea.some((x) => /^Não, de um lado/.test(x))));
    for (const [m, re] of [['voltar', /fechada pelo Voltar/], ['botao', /Área do dedo fechada\./], ['tempo', /pelo tempo limite/], ['erro', /Use o outro caminho/]]) { if (m !== 'voltar') await p.click('#mr-ler'); await p.evaluate((x) => AndroidMesaRad.sairDaArea(x), m); assert(re.test(await texto(p, 'mr-estado')), m); assert.strictEqual(await texto(p, 'mr-ler'), 'Começar a leitura'); assert.strictEqual(await p.evaluate(() => typeof window.mesaRadDedo), 'object'); }
  });
  await ok('dedo: o teste comparativo inteiro, e os dois caminhos lado a lado', async () => {
    await p.evaluate(() => { __mr.dedo = 'parada'; const e = document.getElementById('mr-estado'), F = { 'Deslize para cima': 'frente', 'Deslize de um lado': 'lado', 'no sentido do relógio': 'horario', 'contra o relógio': 'antihorario' };
      new MutationObserver(() => { if (JSON.parse(__mr.guardado).caminho !== 'D') return; const t = e.textContent; __mr.dedo = 'parada'; if (/^Já/.test(t)) Object.keys(F).forEach((k) => { if (t.includes(k)) __mr.dedo = F[k]; }); }).observe(e, { childList: true, characterData: true, subtree: true }); });
    await p.click('#mr-testar'); await ate(p, () => /Caminho: D|Dedo na tela/.test(document.getElementById('mr-texto').textContent)); const t = await p.innerText('#mr-texto'), l = await p.innerText('#mr-lado');
    assert(/4 de 4 direções certas/.test(t) && /Dedo parado: estabilidade de 100/.test(t) && /cm por segundo/.test(t) && !/rad\/s/.test(t), t); assert(/mão leve: 4 de 4/.test(l) && /Dedo na tela: 4 de 4/.test(l), l);
    await auditoria(p, 'mesa com os dois resultados', 'tela-mesa-rad'); if (process.argv[2]) await p.screenshot({ path: process.argv[2].replace(/(\.\w+)$/, '-dedo$1'), type: 'jpeg', quality: 70, fullPage: true });
    await p.click('#mr-testar'); await p.waitForTimeout(300); await p.evaluate(() => AndroidMesaRad.sairDaArea('voltar')); assert(/teste foi cancelado, e nada foi guardado/.test(await texto(p, 'mr-estado'))); assert.strictEqual(await p.evaluate(() => JSON.parse(__mr.guardado).testes.length), 2);
    await p.selectOption('#mr-caminho', 'A'); await p.evaluate(() => { __mr.fita = 'parada'; });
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
    await s.evaluate(() => ir('aj-lab')); await s.click('#mr-liga'); await s.click('#mr-abrir'); assert(/Não achei sensor/.test(await texto(s, 'mr-estado'))); assert(!(await s.isVisible('#mr-ler'))); await s.selectOption('#mr-caminho', 'D'); assert(/só existe no aplicativo/.test(await texto(s, 'mr-estado'))); assert(!(await s.isVisible('#mr-ler'))); await auditoria(s, 'sem sensor', 'tela-mesa-rad');
  });
  const c = await abrir(async (x) => { await x.route('**/app.js', async (r) => { const f = await r.fetch(); await r.fulfill({ response: f, body: (await f.text()) + '\nA.pc = true;' }); }); });
  await ok('no computador não existe', async () => assert(!(await c.$('#mr-liga'))));
  await b.close(); srv.close();
}

(async () => { await contas(); await tela(); console.log(feitos + ' verificações passaram.' + (process.exitCode ? ' Houve falha.' : '')); })().catch((e) => { console.log('O teste quebrou: ' + e.stack); process.exit(2); });
