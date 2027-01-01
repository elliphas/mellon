// Voltar não pode deixar a tela de antes falando: node tarot-acessivel/ferramentas/testar_voltar.js
// Confere, em todas as telas, que os avisos ficam vazios, que o foco nunca fica sem dono e que vai direto para o título novo, com a tela velha ainda à mostra.
// Só o navegador: a fala do TalkBack se confere no aparelho.
'use strict';
const http = require('http'), fs = require('fs'), path = require('path'), assert = require('assert');
let chromium; try { ({ chromium } = require('playwright')); } catch (e) { ({ chromium } = require('/opt/node22/lib/node_modules/playwright')); }
const web = path.join(__dirname, '..', 'web'), T = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css' };
let n = 0; const ok = (c, t, v) => { assert(c, t + (v === undefined ? '' : ': ' + JSON.stringify(v))); n++; console.log('ok: ' + t); };
(async () => {
  const srv = http.createServer((q, r) => { const f = path.join(web, decodeURIComponent(q.url.split('?')[0])); if (!f.startsWith(web) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); r.end(); return; } r.writeHead(200, { 'Content-Type': T[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(r); });
  await new Promise((s) => srv.listen(0, '127.0.0.1', s));
  const nav = await chromium.launch(process.env.PW_CHROMIUM ? { executablePath: process.env.PW_CHROMIUM } : {});
  try {
    const p = await nav.newPage({ viewport: { width: 400, height: 900 } }), erros = []; p.on('pageerror', (e) => erros.push(String(e)));
    await p.goto('http://127.0.0.1:' + srv.address().port + '/index.html'); await p.waitForTimeout(1200);
    const r = await p.evaluate(async () => {
      const esp = (ms) => new Promise((s) => setTimeout(s, ms)), ruins = { fala: [], foco: [], solto: [], some: [] }; let telas = 0;
      const ids = [...document.querySelectorAll('.tela')].map((t) => t.id.slice(5)).filter((x) => x !== 'inicio');
      const regioes = () => ['fala', 'alerta', 'avisos'].map((i) => $(i).textContent).join('');
      for (const id of ids) {
        pilha.length = 0; ir('inicio', true); await esp(5);
        try { ir(id); } catch (e) { continue; } if (telaAtual !== id) continue; // telas que só abrem com algo escolhido
        await esp(120); if (telaAtual !== id) continue; telas++;
        const sec = $('tela-' + id), b = [...sec.querySelectorAll('button.voltar')].find((x) => x.offsetParent) || [...sec.querySelectorAll('button')].find((x) => x.offsetParent); if (b) b.focus();
        falar('Aviso da tela ' + id); falar('Urgente da tela ' + id, true); await esp(90);
        falar('Outro aviso da tela ' + id); // ainda a caminho quando a pessoa volta
        let caiu = false; const vigia = new MutationObserver(() => { if (!document.activeElement || document.activeElement === document.body) caiu = true; });
        sec.addEventListener('focusout', (e) => { if (!e.relatedTarget) caiu = true; }, { once: true });
        vigia.observe(sec, { attributes: true, attributeFilter: ['hidden'] });
        window.voltarAndroid();
        const d = telaAtual, h = document.querySelector('#tela-' + d + ' h1, #tela-' + d + ' h2');
        if (regioes()) ruins.fala.push(id + ': ' + regioes());
        if (document.activeElement !== h) ruins.foco.push(id + ' para ' + d);
        if (caiu) ruins.solto.push(id);
        if (!sec.hidden) ruins.some.push(id);
        await esp(100); if (/Outro aviso da tela|Urgente da tela/.test(regioes())) ruins.fala.push(id + ', depois'); vigia.disconnect();
      }
      return { ruins, telas };
    });
    ok(r.telas > 60, 'passei por ' + r.telas + ' telas');
    ok(!r.ruins.fala.length, 'ao voltar, nenhum aviso da tela de antes continua nem chega depois', r.ruins.fala);
    ok(!r.ruins.foco.length, 'o foco vai direto para o título da tela de volta', r.ruins.foco);
    ok(!r.ruins.solto.length, 'sem passar por um momento sem foco', r.ruins.solto); ok(!r.ruins.some.length, 'e a tela de antes some', r.ruins.some);
    const q = await p.evaluate(async () => {
      const esp = (ms) => new Promise((s) => setTimeout(s, ms));
      ir('config'); await esp(400); ir('cfg-ajuda'); await esp(400);
      falar('Apagada.'); voltar(); await esp(90); const fica = $('fala').textContent; // o app avisa e volta sozinho: esse aviso é da ação, e fica
      await esp(300); ir('cfg-ajuda'); falar('Aberta.'); await esp(90); const depois = $('fala').textContent;
      await esp(300); ir('config'); const limpo = $('fala').textContent;
      // um campo com texto marcado, na tela que sai
      ir('consulente-novo' in PREPARAR ? 'consulente-novo' : 'config'); await esp(100); const c = [...document.querySelectorAll('#tela-' + telaAtual + ' input[type=text], #tela-' + telaAtual + ' input:not([type])')].find((x) => x.offsetParent); let campo = null;
      if (c) { c.value = 'texto marcado'; c.focus(); c.select(); let quando = null; c.addEventListener('blur', () => { quando = !!c.offsetParent; }, { once: true }); window.voltarAndroid(); campo = quando; }
      return { fica, depois, limpo, campo };
    });
    ok(q.fica === 'Apagada.' && q.depois === 'Aberta.', 'o aviso da própria ação, dado junto com a troca, continua falado', q); ok(q.limpo === '', 'e o aviso velho sai também ao ir adiante');
    ok(q.campo !== false, 'o campo perde o foco antes de sumir', q.campo);
    ok(!erros.length, 'sem erro de página', erros);
    console.log(n + ' conferências, todas certas.');
  } finally { await nav.close(); srv.close(); }
})().catch((e) => { console.log('FALHOU: ' + (e.stack || e)); process.exit(1); });
