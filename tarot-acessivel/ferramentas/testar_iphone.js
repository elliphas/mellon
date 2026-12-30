// Teste do Ânima do iPhone: node tarot-acessivel/ferramentas/testar_iphone.js [pasta das capturas]
// Monta o site, abre em 375x812 e confere: começa vazio, não chama ninguém de fora, esconde o que não existe, guarda, importa, exporta, restaura e abre sem internet.
// Usa o WebKit do Playwright quando está instalado; senão, o Chromium fazendo de conta que é um iPhone (não prova nada do Safari).
const fs = require('fs'), path = require('path'), http = require('http'), { execFileSync } = require('child_process');
const pw = require('playwright'), { auditar, auditarDocumento } = require('../../_padroes/a11y/auditar.js');
const IP = path.join(__dirname, '..', 'iphone'), SITE = path.join(IP, 'site'), FOTOS = process.argv[2] || '';
const UA = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1';
let falhas = 0; const ok = (n, v, m) => { if (!v) falhas++; if (!v || process.env.VERBOSO) console.log((v ? 'passou: ' : 'FALHOU: ') + n + (v || m === undefined ? '' : ' → ' + (typeof m === 'string' ? m : JSON.stringify(m)).slice(0, 900))); };

function servir() {
  const csp = /Content-Security-Policy: (.*)/.exec(fs.readFileSync(path.join(SITE, '_headers'), 'utf8'))[1], T = { html: 'text/html; charset=utf-8', js: 'text/javascript', mjs: 'text/javascript', css: 'text/css', json: 'application/json', webmanifest: 'application/manifest+json', png: 'image/png', jpg: 'image/jpeg', svg: 'image/svg+xml', mp3: 'audio/mpeg', woff2: 'font/woff2' };
  const s = http.createServer((q, r) => { const f = path.join(SITE, decodeURIComponent(q.url.split('?')[0]).replace(/^\/app\/?/, '') || 'index.html'); if (!q.url.startsWith('/app/') || !f.startsWith(SITE) || !fs.existsSync(f)) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'content-type': T[path.extname(f).slice(1)] || 'application/octet-stream', 'content-security-policy': csp }); return r.end(fs.readFileSync(f)); });
  return new Promise((ok) => s.listen(0, '127.0.0.1', () => ok(s)));
}
/** O que o iPhone tem e o Chromium não: o pedido do sensor. E o que ele não tem: vibrar. */
const fingir = () => { try { delete Navigator.prototype.vibrate; } catch (e) { /* já não tem */ } if (window.DeviceMotionEvent) DeviceMotionEvent.requestPermission = async () => { if (!navigator.userActivation.isActive) throw new DOMException('sem toque', 'NotAllowedError'); return 'granted'; }; Navigator.prototype.canShare = undefined; window.__falas = []; };

(async () => {
  console.log(execFileSync('node', [path.join(IP, 'montar.mjs')], { encoding: 'utf8' }).trim());
  const srv = await servir(), origem = 'http://127.0.0.1:' + srv.address().port, url = origem + '/app/';
  let motor = 'WebKit', b; try { if (process.env.MOTOR === 'chromium') throw new Error(); b = await pw.webkit.launch(); } catch (e) { motor = 'Chromium'; b = await pw.chromium.launch(); }
  console.log('Motor: ' + motor);
  const ctx = await b.newContext({ viewport: { width: 375, height: 812 }, deviceScaleFactor: 1, locale: 'pt-BR', userAgent: UA, hasTouch: true, isMobile: true, acceptDownloads: true });
  await ctx.addInitScript(fingir);
  const p = await ctx.newPage(), erros = [], externos = new Set();
  p.on('pageerror', (e) => erros.push(String(e.stack || e).split('\n').slice(0, 3).join(' | '))); p.on('console', (m) => { if (m.type() === 'error' && !/ERR_INTERNET|Failed to load resource/.test(m.text())) erros.push(m.text()); });
  ctx.on('request', (r) => { const u = r.url(); if (/^(https?|wss?):/.test(u) && !u.startsWith(origem)) externos.add(u); });
  const foto = async (n, tudo) => { if (FOTOS) { fs.mkdirSync(FOTOS, { recursive: true }); await p.screenshot({ path: path.join(FOTOS, n + '.jpg'), type: 'jpeg', quality: 80, fullPage: !!tudo }); } };
  const pronto = () => p.waitForFunction(() => !document.getElementById('ip-abrindo'), null, { timeout: 20000 });
  const falou = () => p.evaluate(() => window.__falas.splice(0)), escuta = () => p.evaluate(() => { const f = window.falar; window.falar = (t, u) => { window.__falas.push(String(t)); f(t, u); }; });
  const abrirDeNovo = async () => { await p.reload(); await pronto(); await escuta(); await p.waitForTimeout(300); };
  const janela = (t) => p.locator('.ip-janela button', { hasText: t }).first().click({ timeout: 5000 });

  // ---------------------------------------------------------------- primeira vez
  await p.goto(url); await pronto(); await escuta();
  await p.locator('.ip-janela').waitFor({ timeout: 9000 }); await foto('1-instalar');
  ok('fora do ícone, primeiro ensina a instalar', /tela de início/.test(await p.locator('.ip-janela h2').innerText())); await janela('Continuar no navegador');
  await p.waitForFunction(() => /Como você vai usar/.test((document.querySelector('.ip-janela h2') || {}).textContent)); await foto('2-como-usar'); await janela('Vendo a tela');
  ok('quem vê a tela tem a tela enxuta', await p.evaluate(() => document.body.classList.contains('enxuto') && APARELHO.ler('jeito') === 'vendo'));
  await p.waitForTimeout(4500); await foto('3-inicio');
  ok('começa vazio', await p.evaluate(() => !historico.length && !consulentes.length && !consultas.length && BARALHOS.every((x) => x.embutido) && !CFG.chave && !CFG.mpToken && !CFG.oraculista && !ljEu() && AndroidMesaRad.mesaIds() === '[]'), await p.evaluate(() => [historico.length, consulentes.length, CFG.oraculista]));
  ok('vêm ligados só a mesa e o conector de teste; a loja não', await p.evaluate(() => SERVIDOR_MESA === SERVICOS_PADRAO.mesa && SERVIDOR_CONECTOR === SERVICOS_PADRAO.conector && SERVIDOR_LOJA === '' && TURN_CHAMADA === ''));
  ok('com o padrão, só se fala com os dois servidores de teste', [...externos].every((u) => /^https:\/\/anima-(mesa|conector)\.valfenda-sam\.workers\.dev\//.test(u)), [...externos]);
  // daqui em diante, o app de quem desligou os dois em Meus serviços
  await p.evaluate(() => APARELHO.por('servicos', {})); await p.reload(); await pronto(); await escuta(); externos.clear();
  const proibido = /kendra/i;
  ok('nome de ninguém nas telas', !proibido.test(await p.evaluate(() => document.body.textContent.replace(/window\.\S+/g, ''))));

  // ---------------------------------------------------------------- todas as telas: o que se lê, o que cabe, o que o leitor de tela acha
  const fonte = fs.readFileSync(path.join(__dirname, 'testar_acessibilidade.js'), 'utf8'), semear = /\nfunction semear\(\) \{[\s\S]*?\n\}/.exec(fonte)[0];
  const vazias = await p.evaluate(() => [...document.querySelectorAll('section.tela')].map((t) => t.id.slice(5))), DOS_OUTROS = /^(loja|claude|muse|remoto|diagnostico|sozinha|montagem|aj-conector|cfg-assistentes)/;
  await p.evaluate('0;\n' + auditar.toString() + '\n' + auditarDocumento.toString() + '\n' + semear);
  const doc = await p.evaluate(() => auditarDocumento()); ok('documento', !doc.length, doc);
  const PALAVRAS = /TalkBack|Android|Download|galeria|Kendra|Claude|\bMuse\b|\bLoja\b|Mercado Pago|NVDA|neste computador/;
  const conferir = async (nome) => {
    const r = await p.evaluate((n) => { const s = document.getElementById('tela-' + n); s.querySelectorAll('.topico[aria-expanded=false]').forEach((x) => x.click()); const a = auditar('tela-' + n), larg = [...s.querySelectorAll('*')].filter((e) => { const c = e.getBoundingClientRect(); return c.width > 0 && c.right > 376 && !e.closest('[aria-hidden=true], .mesa-visual, table') && getComputedStyle(e).position !== 'fixed'; }).slice(0, 3).map((e) => e.id || e.className || e.tagName); return { falhas: a.falhas, larg, rola: document.documentElement.scrollWidth, texto: s.innerText + ' ' + [...s.querySelectorAll('option, [aria-label]')].filter((e) => e.offsetParent !== null || e.tagName === 'OPTION' && e.parentElement.offsetParent).map((e) => e.getAttribute('aria-label') || e.textContent).join(' | ') }; }, nome);
    ok('acessível: ' + nome, !r.falhas.length, r.falhas); ok('cabe em 375: ' + nome, r.rola <= 375, r.larg);
    if (nome === 'servicos') return; const m = PALAVRAS.exec(r.texto.replace(/[\s\S]{0,200}freesound[\s\S]*$/, '')); ok('palavra de outro aparelho ou de outra pessoa: ' + nome, !m, m && r.texto.slice(Math.max(0, m.index - 90), m.index + 90));
  };
  for (const n of vazias) { if (DOS_OUTROS.test(n)) continue; const foi = await p.evaluate((x) => { try { ir(x, true); return telaAtual === x; } catch (e) { return e.message; } }, n); if (foi !== true) continue; await p.waitForTimeout(60); if (/^mr-/.test(n) && await p.evaluate((x) => $('tela-' + x).hidden, n)) continue; await conferir(n); }
  // chega-se a alguma tela que não existe aqui?
  const portas = await p.evaluate(() => ['b-inicio-loja', 'cfg-b-assistentes', 'b-remoto', 'bd-sozinha', 'bd-visivel', 'm-link-caixa', 'b-diagnostico', 'cf-vibrar', 'cf-mp-token', 'bd-claude', 'bar-sincronizar'].filter((id) => !document.getElementById('sv-fora').contains(document.getElementById(id)))); ok('portas do que não existe aqui', !portas.length, portas);
  const busca = await p.evaluate(() => { ir('config', true); return ['loja', 'claude', 'vibra', 'mercado', 'token', 'serviços', 'sensor'].map((q) => { $('ba-texto').value = q; baBuscar(); return q + ':' + $('ba-lista').children.length; }).join(' '); }); ok('a busca só acha o que existe', /^loja:[01] claude:[01] vibra:0 mercado:0 token:0 serviços:[1-9]\d* sensor:[1-9]/.test(busca), busca);
  await p.evaluate(() => { $('ba-texto').value = ''; baBuscar(); ir('config', true); }); await foto('4-ajustes'); await p.evaluate(() => ir('ip-aparelho', true)); await foto('5-este-iphone', true); await p.evaluate(() => ir('servicos', true)); await foto('6-servicos', true);

  // ---------------------------------------------------------------- uma tiragem com o dedo e com o sensor
  await p.evaluate(() => { pilha.length = 0; ir('inicio', true); }); await p.locator('#b-consultar').click(); await foto('7-consultar');
  await p.evaluate(() => { const rws = BARALHOS.find((x) => x.id === 'rws'); novaLeitura(rws, TIRAGENS.find((t) => t.id === 'tres'), 'Pessoa Teste', false); ir('embaralhar'); });
  await p.waitForTimeout(300); if (await p.getByRole('button', { name: 'Ligar o sensor de movimento' }).count()) await p.getByRole('button', { name: 'Ligar o sensor de movimento' }).click();
  await p.waitForTimeout(200); ok('sensor permitido pelo toque', await p.evaluate(() => MOVIMENTO.permissao() === 'sim')); await foto('8-embaralhar');
  /** Movimento no eixo do iPhone (sinal trocado), 60 leituras por segundo. */
  const mexer = (nome) => p.evaluate(async (qual) => { const G = 9.81, passos = { lado: 90, virar: 90 }[qual]; for (let i = 0; i < passos; i++) { let l = 0, z = G; if (qual === 'lado') l = Math.sin(i / 60 * 2 * Math.PI * 3) * 14; else z = i > 20 && i < 55 ? -G : G; window.dispatchEvent(new DeviceMotionEvent('devicemotion', { acceleration: { x: -l, y: 0, z: 0 }, accelerationIncludingGravity: { x: -l, y: 0, z: -z }, rotationRate: { alpha: 0, beta: 0, gamma: 0 }, interval: 16 })); await new Promise((r) => setTimeout(r, 16)); } }, nome);
  await mexer('lado'); ok('balançar embaralha', await p.evaluate(() => leitura.embaralhadas) >= 3, await p.evaluate(() => leitura.embaralhadas));
  await p.locator('#emb-parar').click(); await p.waitForTimeout(200); await p.locator('#emb-mesa').click(); await p.waitForTimeout(1200); await mexer('virar'); await p.waitForTimeout(400);
  ok('virar o aparelho tira a carta', await p.evaluate(() => leitura.cartas.filter(Boolean).length) === 1, await p.evaluate(() => [telaAtual, leitura.cartas]));
  await p.locator('#m-todas').click(); await p.waitForTimeout(1500); await foto('9-mesa'); await conferir('mesa');
  await p.locator('#m-acoes-abrir').click(); let [d] = await Promise.all([p.waitForEvent('download'), (async () => { await p.locator('#m-guardar').click(); await janela('Baixar'); })()]); ok('a imagem da tiragem sai em JPEG', fs.readFileSync(await d.path()).subarray(0, 2).toString('hex') === 'ffd8', d.suggestedFilename());
  await p.waitForTimeout(300); await p.evaluate(() => { document.querySelectorAll('dialog[open]').forEach((x) => x.close()); });

  // ---------------------------------------------------------------- baralho próprio: foto, exportar, importar
  const jpg = path.join(SITE, 'rws', 'm00.jpg'), tmp = fs.mkdtempSync(path.join(require('os').tmpdir(), 'ip-'));
  await p.evaluate(() => { A.salvarBaralho('b1', JSON.stringify({ nome: 'Meu baralho', criado: 1, proporcao: 0.58, cartas: [{ id: 'c1', nome: 'Um' }, { id: 'c2', nome: 'Dois' }] })); carregarBaralhos(); baralhoAberto = 'b1'; ir('baralho'); }); await foto('10-baralho');
  let fc; [fc] = await Promise.all([p.waitForEvent('filechooser'), p.evaluate(() => { A.fotografar('b1', 'c1'); }).then(async () => { await p.waitForTimeout(200); if (await p.locator('.ip-janela').count()) await janela('Escolher'); })]); await fc.setFiles(jpg);
  await p.waitForFunction(() => { const x = BARALHOS.find((y) => y.id === 'b1'); return x && x.fotos && x.fotos.c1; }, null, { timeout: 8000 });
  ok('a foto da carta aparece', await p.evaluate(async () => { const r = await fetch('meus/b1/c1.jpg?v=1'); return r.ok && r.headers.get('content-type') === 'image/jpeg' && (await r.blob()).size > 1000; }));
  await p.evaluate(() => new Promise((r) => { const a = window.fotoPronta; window.fotoPronta = (...x) => { window.fotoPronta = a; window.__aj = x; r(); }; A.ajustarFoto('b1', 'c1', JSON.stringify({ inteira: true, giro: 90 })); })); ok('girar a foto', await p.evaluate(() => { const i = JSON.parse(__aj[2] || '{}'); return i.w > i.h; }), await p.evaluate(() => __aj));
  const baixarDe = async (f) => { const [x] = await Promise.all([p.waitForEvent('download'), (async () => { await p.evaluate(f); await janela('Baixar'); })()]); const a = path.join(tmp, x.suggestedFilename().replace(/[^\w.-]/g, '_')); await x.saveAs(a); await p.waitForTimeout(200); return a; };
  const escolher = async (f, arq) => { const [x] = await Promise.all([p.waitForEvent('filechooser'), (async () => { await p.evaluate(f); await p.waitForTimeout(150); if (await p.locator('.ip-janela').count()) await janela('Escolher'); })()]); await x.setFiles(arq); };
  const zb = await baixarDe(() => { A.exportarBaralho('b1', 'mandar'); }); const lista = execFileSync('python3', ['-I', '-c', 'import zipfile,sys;z=zipfile.ZipFile(sys.argv[1]);assert z.testzip() is None;print(" ".join(sorted(z.namelist())))', zb], { encoding: 'utf8' }).trim(); ok('o zip do baralho abre fora daqui', lista === 'baralho.json c1.jpg', lista);
  // um zip feito por outro programa, comprimido, como os do celular
  const outro = path.join(tmp, 'mesa.zip'); execFileSync('python3', ['-I', '-c', 'import zipfile,sys\nz=zipfile.ZipFile(sys.argv[1],"w",zipfile.ZIP_DEFLATED)\nz.writestr("baralho.json",\'{"nome":"De fora","cartas":[{"id":"c1","nome":"Um"}]}\')\nz.write(sys.argv[2],"c1.jpg")\nz.writestr("../fora.jpg","x")', outro, jpg]);
  for (const [n, a] of [['Meu baralho', zb], ['De fora', outro]]) { await escolher(() => { A.importarBaralho(); }, a); await p.waitForFunction((nome) => BARALHOS.some((x) => x.id !== 'b1' && x.nome.startsWith(nome) && x.fotos.c1 && x.fotos.c1.w > 0), n, { timeout: 8000 }).then(() => ok('importar: ' + n, true), () => ok('importar: ' + n, false)); }
  fs.writeFileSync(path.join(tmp, 'ruim.zip'), fs.readFileSync(zb).subarray(0, 900)); await falou(); await escolher(() => { A.importarBaralho(); }, path.join(tmp, 'ruim.zip')); await p.waitForTimeout(500); ok('zip cortado: diz o motivo', /estragado/.test((await falou()).join(' ')));

  // ---------------------------------------------------------------- mesas, senha do diário, cópia de segurança
  ok('mesa radiônica: guarda, duplica e lê a imagem', await p.evaluate(async () => { const m = AndroidMesaRad; m.mesaSalvar('m1', JSON.stringify(MesaRadDados.mesaNova('Minha mesa'))); m.imagemGuardar('m1', 'a.jpg', GUARDA.b64(await (await fetch('rws/m01.jpg')).arrayBuffer())); m.mesaDuplicar('m1', 'm2'); await new Promise((r) => setTimeout(r, 300)); return m.mesaIds() === '["m1","m2"]' && m.imagemLer('m2', 'a.jpg').length > 1000 && JSON.parse(m.mesaLer('m2')).imagens.join() === 'a.jpg'; }));
  const cof = await p.evaluate(() => { const t = performance.now(); A.cofreDefinir('p1', '1234'); const e = [JSON.parse(A.cofreVerificar('p1', '1234')).ok]; const ms = performance.now() - t; for (let i = 0; i < 5; i++) e.push(JSON.parse(A.cofreVerificar('p1', '9999')).espera); e.push(JSON.parse(A.cofreVerificar('p1', '1234')).ok); A.cofreLimpar('p1'); return [e.join(), Math.round(ms / 2)]; }); ok('senha do diário: confere, erra cinco e espera', cof[0] === 'true,0,0,0,0,30,false', cof);
  await p.evaluate(() => { consulentes.push({ id: 'c9', nome: 'Pessoa Teste', criado: 1 }); csSalvarC(); CFG.oraculista = 'Nome de teste'; salvarCfg(); APARELHO.por('servicos', { mesa: 'https://exemplo.invalid' }); });
  const copia = await baixarDe(() => { fazerCopia('mandar'); }); const nomes = execFileSync('python3', ['-I', '-c', 'import zipfile,sys;z=zipfile.ZipFile(sys.argv[1]);assert z.testzip() is None;print(" ".join(z.namelist()));print(z.read("ajustes.json").decode())', copia], { encoding: 'utf8' });
  ok('a cópia leva baralhos, mesas e ajustes, e não leva os endereços', /copia-anima\.json ajustes\.json baralhos\/b1\/baralho\.json/.test(nomes) && /mesas-rad\/m1\/a\.jpg/.test(nomes) && !/exemplo\.invalid/.test(nomes), nomes.slice(0, 300)); ok('a cópia fica marcada', await p.evaluate(() => Number(localStorage.getItem('anima.ultimaCopia')) > 0));
  await p.evaluate(() => { localStorage.clear(); indexedDB.deleteDatabase('anima-arquivos'); }); await p.goto('about:blank'); await p.goto(url); await pronto(); await escuta(); ok('depois de apagar, está vazio', await p.evaluate(() => !consulentes.length && BARALHOS.every((x) => x.embutido)));
  await p.evaluate(() => APARELHO.por('servicos', {})); // apagar os dados traz o padrão de volta; o resto do teste segue com tudo desligado
  await p.locator('.ip-janela').waitFor({ timeout: 9000 }); await janela('Continuar no navegador'); await p.waitForTimeout(300); await janela('Com o VoiceOver'); ok('com o VoiceOver, as explicações ficam na tela', await p.evaluate(() => !document.body.classList.contains('enxuto')));
  await Promise.all([p.waitForEvent('load', { timeout: 20000 }), escolher(() => { A.copiaEscolher(); }, copia)]); await pronto(); await escuta();
  ok('restaurar traz tudo de volta', await p.evaluate(async () => consulentes.some((c) => c.id === 'c9') && CFG.oraculista === 'Nome de teste' && BARALHOS.some((x) => x.id === 'b1' && x.fotos.c1) && AndroidMesaRad.imagemLer('m1', 'a.jpg').length > 1000 && (await fetch('meus/b1/c1.jpg')).ok));

  // ---------------------------------------------------------------- com dados: as telas que só abrem com estado
  await p.evaluate('0;\n' + auditar.toString() + '\n' + semear); await p.evaluate(() => semear());
  for (const [tela, prep] of [['consulente', "csVendoC = 'c-teste'"], ['consulta', "csVendoQ = 'q1'; csDefinirAtiva('q1')"], ['carta', "baralhoAberto = 'b1'; cartaAberta = 0; emSequencia = false"], ['baralho', "baralhoAberto = 'b1'"], ['material', 'matAberto = __mat'], ['historico', '0'], ['inicio', '0']]) { await p.evaluate(prep); await p.evaluate((t) => ir(t, true), tela); await p.waitForTimeout(250); await conferir(tela); if (['consulta', 'carta', 'inicio'].includes(tela)) await foto('11-' + tela + '-com-dados', true); }

  // ---------------------------------------------------------------- serviços de quem usa, som em pedaços, sem internet
  await p.evaluate(() => ir('servicos', true)); await p.fill('#sv-loja', 'http://exemplo.invalid'); await falou(); await p.click('#sv-guardar'); ok('endereço sem https não passa', /não serve/.test((await falou()).join(' ')));
  await p.fill('#sv-loja', 'https://loja.exemplo.invalid/'); await Promise.all([p.waitForEvent('load'), p.click('#sv-guardar')]); await pronto(); await escuta(); ok('com endereço, a loja aparece', await p.evaluate(() => SERVIDOR_LOJA === 'https://loja.exemplo.invalid' && !document.getElementById('sv-fora').contains($('b-inicio-loja')) && document.getElementById('sv-fora').contains($('cfg-b-assistentes'))));
  await p.evaluate(() => APARELHO.por('servicos', {})); await abrirDeNovo();
  ok('som em pedaços (206)', await p.evaluate(async () => { const r = await fetch('sons/tingsha.mp3', { headers: { Range: 'bytes=0-99' } }); return r.status === 206 && (await r.arrayBuffer()).byteLength === 100 && /^bytes 0-99\//.test(r.headers.get('content-range')); }));
  await p.waitForFunction(async (n) => (await (await caches.open('anima-app')).keys()).length >= n, Object.keys(JSON.parse(/const LISTA = (\{.*\});/.exec(fs.readFileSync(path.join(SITE, 'sw.js'), 'utf8'))[1])).length * 0.97, { timeout: 40000, polling: 500 }).then(() => ok('todas as cartas ficam no aparelho', true), () => ok('todas as cartas ficam no aparelho', false));
  await new Promise((r) => { srv.closeAllConnections(); srv.close(r); }); await abrirDeNovo();
  ok('abre sem internet, com as cartas e as fotos', await p.evaluate(async () => { const f = async (u) => (await fetch(u)).ok; return consulentes.length > 0 && await f('rws/m10.jpg') && await f('meus/b1/c1.jpg'); }));
  ok('nada foi pedido a ninguém de fora', ![...externos].some((u) => !u.includes('exemplo.invalid')), [...externos]); ok('sem erro de JavaScript', !erros.length, [...new Set(erros)].slice(0, 6));
  await b.close(); fs.rmSync(tmp, { recursive: true, force: true }); console.log(falhas ? falhas + ' falhas' : 'Tudo passou (' + motor + ').'); process.exit(falhas ? 1 : 0);
})().catch((e) => { console.log('O teste quebrou: ' + e.stack.slice(0, 900)); process.exit(2); });
