// Teste do Ânima na hora e de Desfazer mudanças da conversa: node tarot-acessivel/ferramentas/testar_anima_na_hora.js
// O conector roda no Node, com armazenamento de mentira, e o app no Chromium. O Android é de mentira: o Registro mora no sessionStorage, que sobrevive a recarregar.
// Não testa o serviço do Android, o WebSocket da Cloudflare, a bateria nem o HyperOS. Só dados inventados.
const fs = require('fs'), os = require('os'), path = require('path'), http = require('http'), assert = require('assert');
const { execFileSync } = require('child_process');
const { chromium } = require('playwright');
const { servir } = require('../../_padroes/a11y/auditar.js');
const CON = path.join(__dirname, '..', 'conector'), WEB = path.join(__dirname, '..', 'web');

class Guarda {
  constructor() { this.m = new Map(); this.alarme = null; }
  async get(k) { return structuredClone(this.m.get(k)); }
  async put(k, v) { for (const [a, b] of typeof k === 'string' ? [[k, v]] : Object.entries(k)) this.m.set(a, structuredClone(b)); }
  async delete(k) { const l = [].concat(k); assert(l.length <= 128, 'a Cloudflare só apaga 128 por vez'); for (const a of l) this.m.delete(a); }
  async deleteAll() { this.m.clear(); }
  async list({ prefix }) { return new Map([...this.m].filter(([k]) => k.startsWith(prefix)).sort().map(([k, v]) => [k, structuredClone(v)])); }
  async getAlarm() { return this.alarme; }
  async setAlarm(t) { this.alarme = t; }
  async deleteAlarm() { this.alarme = null; }
}

(async () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'conector-'));
  const gerado = path.join(CON, 'dados-gerados.mjs'), jaHavia = fs.existsSync(gerado);
  execFileSync('node', [path.join(CON, 'preparar.js')]);
  fs.copyFileSync(gerado, path.join(tmp, 'dados-gerados.mjs'));
  if (!jaHavia) fs.unlinkSync(gerado);
  ['gerir.mjs', 'importar.mjs', 'pix.mjs', 'muse.mjs'].forEach((f) => fs.copyFileSync(path.join(CON, f), path.join(tmp, f)));
  fs.copyFileSync(path.join(CON, 'conector.js'), path.join(tmp, 'conector.mjs'));
  const { default: worker, Caixa } = await import(path.join(tmp, 'conector.mjs'));
  const env = { MESA_SVC: { fetch: async (r) => {
    const p = new URL(r.url).pathname;
    if (p.startsWith('/carta/')) { const f = path.join(WEB, p.slice(7)); return fs.existsSync(f) ? new Response(fs.readFileSync(f), { headers: { 'Content-Type': 'image/jpeg' } }) : new Response('não há', { status: 404 }); }
    return p === '/api/mesa' ? Response.json({ id: 'mesa1', segredo: 's', expira: Date.now() + 864e5 }) : Response.json({ ok: true });
  } } };
  const caixas = {};
  env.CAIXA = { idFromName: (n) => n, get: (n) => (caixas[n] = caixas[n] || new Caixa({ storage: new Guarda() }, env)) };
  const srvC = http.createServer(async (q, r) => {
    const partes = []; for await (const x of q) partes.push(x);
    const res = await worker.fetch(new Request('http://x' + q.url, { method: q.method, headers: q.headers, body: ['GET', 'HEAD', 'OPTIONS'].includes(q.method) ? undefined : Buffer.concat(partes) }), env);
    r.writeHead(res.status, Object.fromEntries(res.headers)); r.end(Buffer.from(await res.arrayBuffer()));
  });
  await new Promise((ok) => srvC.listen(0, '127.0.0.1', ok));
  const base = 'http://127.0.0.1:' + srvC.address().port;
  const srvW = await servir(WEB), nav = await chromium.launch();
  let feitos = 0;
  const ok = (cond, nome) => { assert(cond, nome); feitos++; console.log('ok: ' + nome); };
  try {
    const p = await (await nav.newContext({ viewport: { width: 400, height: 900 } })).newPage(), erros = [];
    p.on('pageerror', (e) => erros.push(String(e)));
    await p.addInitScript((s) => {
      window.__servidorConector = s;
      const arq = 'reg.', g = sessionStorage, fot = () => JSON.parse(g.getItem('fotos') || '{}');
      window.__registroDeTeste = {
        regListar: () => JSON.stringify(Object.keys(g).filter((k) => k.startsWith(arq)).map((k) => k.slice(4))), regLer: (id) => g.getItem(arq + id) || '', regGravar: (id, j) => { if (window.__semEspaco) return false; g.setItem(arq + id, j); return true; }, regApagar: (id) => { g.removeItem(arq + id); return true; },
        regBaralho: (id, b) => { const o = JSON.parse(localStorage.getItem('teste.baralhos'))[b], f = fot(); f[id] = o; g.setItem('fotos', JSON.stringify(f)); return !!o; },
        regBaralhoVolta: (id, b) => { const o = JSON.parse(localStorage.getItem('teste.baralhos')), v = fot()[id]; if (!v) return false; if (!o[b]) o[b] = v; else o[b].fotos = Object.assign({}, v.fotos, o[b].fotos); localStorage.setItem('teste.baralhos', JSON.stringify(o)); return true; }
      };
      const est = () => JSON.parse(g.getItem('nh') || '{"ligada":false,"bateria":false,"avisos":true,"inicio":"xiaomi","esperando":true}');
      window.__fins = []; window.__caixas = '';
      window.__naHoraDeTeste = { naHoraEstado: () => JSON.stringify(est()), naHoraLigar: (v) => g.setItem('nh', JSON.stringify(Object.assign(est(), { ligada: v }))), naHoraCaixas: (j) => { window.__caixas = j; }, naHoraAbrir: (q) => { window.__abriu = q; }, naHoraFim: (j) => window.__fins.push(JSON.parse(j)) };
      if (localStorage.getItem('teste.semeado')) return;
      localStorage.setItem('teste.semeado', '1');
      const cartas = ['O Um', 'A Dama', 'O Rei', 'O Anel', 'A Torre', 'O Mago', 'A Ponte'].map((nome, i) => ({ id: 'k' + (i + 1), nome, descricao: '' }));
      const fotos = {}; cartas.slice(0, 6).forEach((c) => { fotos[c.id] = { v: 1, w: 350, h: 600 }; });
      localStorage.setItem('teste.baralhos', JSON.stringify({ bmeu: { nome: 'Baralho Inventado', criado: 1, prox: 8, cartas, fotos } }));
      const c = (id, nome, mais) => Object.assign({ id, nome, nasc: '', hora: '', lugar: '', notas: '', criado: 1 }, mais);
      localStorage.setItem('tarot.consulentes', JSON.stringify([
        c('c1', 'Íris Inventada', { nasc: '1990-03-25', notas: 'nota um' }), c('c1b', 'Iris Inventada', { hora: '14:30', nasc: '1991-03-25', notas: 'nota dois' }),
        c('c2', 'Noa Inventade'), c('c3', 'Pessoa Reservada', { semClaude: true })]));
      const q = (id, consulenteId, itens) => ({ id, consulenteId, data: 1700000000000, tema: '', pergunta: 'Pergunta de ' + id, oraculos: ['iching'], nota: 'nota ' + id, recado: 'recado ' + id, proxima: '', v2: 1, encerrada: 0, itens });
      const it = (id) => ({ id, tipo: 'iching', titulo: 'Hexagrama 1', pergunta: '', texto: 'O Criativo', data: 1700000000000, nota: '', recado: '' });
      localStorage.setItem('tarot.consultas', JSON.stringify([q('q1', 'c1', [it('i1'), it('i2')]), q('q1b', 'c1b', [it('i3')]), q('q2', 'c2', []), q('q9', 'c1', [it('i9')])]));
      const l = (id, mais) => Object.assign({ id, data: 1700000000000, baralhoId: 'rws', baralhoNome: 'Rider', tiragem: { id: 'livre', nome: 'Uma carta', pos: [{ papel: '', x: 0, y: 0 }] }, cartas: [{ id: 'm00', nome: 'O Louco', inv: false }], pergunta: '', notas: 'segredo da tiragem', cliente: '' }, mais);
      localStorage.setItem('tarot.historico', JSON.stringify([l('t1', { cliente: 'Noa Inventade', consulenteId: 'c2', cobrancas: [{ id: 'cb1', tipo: 'extra', valor: 20, jeito: 'pix', status: 'aguardando', criada: 1700000000000, desc: '', pix: 'CODIGOPIXSECRETO' }] }), l('t2', { cliente: 'Pessoa Reservada' }), l('t3', { tiragem: { id: 'x', nome: 'Nome, apoio, apoio', pos: [{ papel: '', x: 0, y: 0 }] } })]));
    }, base);
    await p.route('**/meus/**', (r) => r.fulfill({ path: path.join(WEB, 'rws', 'm00.jpg'), contentType: 'image/jpeg' }));
    await p.goto('http://127.0.0.1:' + srvW.address().port + '/index.html');
    await p.waitForTimeout(1200);
    await p.evaluate(() => { window.__falas = []; const f = falar; falar = (t, u) => { window.__falas.push(t); f(t, u); }; window.__pix = CFG.pixChave; });
    const chave = await p.evaluate(() => cnChave());
    const cru = async (name, args) => (await (await fetch(base + '/mcp/' + chave, { method: 'POST', body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name, arguments: args || {} } }) })).json()).result;
    const mcp = async (name, args) => { const r = await cru(name, args), t = r.content[0].text; return r.isError ? { erro: t } : (() => { try { return JSON.parse(t); } catch (e) { return t; } })(); };
    // as duas etapas: a primeira não muda nada
    const pedir = async (name, args) => {
      const n = () => [...caixa().m.keys()].filter((k) => k.startsWith('p:')).length, antes = n(), r = await mcp(name, args);
      assert(r.nada_mudou_ainda && r.codigo, name + ' não pediu confirmação: ' + JSON.stringify(r)); assert(n() === antes, name + ' mudou sem confirmar');
      const errado = await mcp(name, Object.assign({}, args, { confirmar: 'abc123' })); assert(errado.nada_mudou_ainda && n() === antes, name + ' aceitou código errado');
      const f = await mcp(name, Object.assign({}, args, { confirmar: r.codigo })); assert(!f.erro && !f.nada_mudou_ainda, name + ': ' + JSON.stringify(f)); assert(n() > antes, name + ' não guardou o pedido');
      return { previa: r, feito: f };
    };
    const fala = async (re, fazer) => {
      await p.evaluate(() => { window.__falas = []; });
      await fazer();
      await p.waitForFunction((s) => window.__falas.some((t) => new RegExp(s).test(t)), re.source, { timeout: 15000 }).catch(async () => { throw new Error('não falou ' + re + '; falou: ' + JSON.stringify(await p.evaluate(() => [window.__falas, document.getElementById('dlg-texto') && document.getElementById('dlg-texto').textContent]))); });
      return p.evaluate(() => window.__falas.join(' | '));
    };
    const tela = async (id) => { await p.evaluate((t) => { pilha.length = 0; pilha.push('inicio'); ir(t, true); }, id); await p.waitForTimeout(250); };
    const caixa = () => Object.values(caixas).find((c) => c.chave === chave).st;
    const noServidor = () => JSON.stringify([...caixa().m]);
    /** Busca no app respondendo às perguntas com a lista de respostas; devolve o que foi dito e perguntado. */
    const buscar = async (...respostas) => {
      const r = await p.evaluate(async (resp) => {
        const antes = perguntar, perguntas = []; perguntar = async (t) => { perguntas.push(t); return resp.length ? resp.shift() : false; };
        window.__falas = [];
        try { await fcBuscar(); } finally { perguntar = antes; }
        return { perguntas, falas: window.__falas.join(' | ') };
      }, respostas);
      return r;
    };
    const app = (f, a) => p.evaluate(f, a);

    const senha = 'lua pedra e rio', fim = () => app(async () => { window.__fins = []; await window.naHoraAgora(); return window.__fins.pop(); });
    const perguntou = () => app(() => window.__perg), vigiar = () => app(() => { window.__perg = []; const a = perguntar; perguntar = (t, o) => { window.__perg.push(t); return a(t, o); }; });
    const desfazer = async (re) => { await tela('desfazer'); await fala(/Desfeito/, async () => { await p.locator('#ds-lista li', { hasText: re }).first().locator('button').click(); await p.click('#dlg-sim'); }); return p.evaluate(() => window.__falas.join(' | ')); };
    const foto = (f) => process.env.CAPTURAS ? p.screenshot({ path: path.join(process.env.CAPTURAS, f + '.jpg'), type: 'jpeg', quality: 70, fullPage: true }) : null;
    await tela('claude'); await p.waitForTimeout(300);
    await fala(/Senha criada/, async () => { await p.click('#fc-senha'); await p.fill('#dlg-campo', senha); await p.click('#dlg-sim'); });
    await p.click('#fc-mandar'); await fala(/fichas mandadas/, () => p.click('#dlg-sim'));
    await p.click('#fc-retrato'); await fala(/Já foi para o conector/, () => p.click('#dlg-sim'));
    await mcp('destrancar', { senha }); await vigiar();

    // ---- desligado de fábrica
    await pedir('editar_ficha', { consulente_id: 'c2', lugar: 'Olinda PE' });
    let r = await fim(); ok(!r.feitas && await app(() => csConsulente('c2').lugar === ''), 'desligado, nada entra sozinho');
    const av = async () => (await (await fetch(base + '/api/aviso', { headers: { Authorization: 'Bearer ' + chave } })).json()).n;
    ok(await av() > 0 && (await fetch(base + '/api/aviso')).status === 401, 'o conector conta a novidade, e só para quem tem a chave');
    const n0 = await av(); await mcp('listar_fichas'); ok(await av() === n0, 'só ler não avisa');
    const mandou = []; caixa(); const cx = Object.values(caixas).find((c) => c.chave === chave); cx.ctx.getWebSockets = () => [{ send: (t) => mandou.push(t) }];
    await mcp('editar_ficha', { consulente_id: 'c1', lugar: 'X' }); ok(!mandou.length, 'a primeira etapa não avisa');
    await tela('na-hora'); ok(/Desligado/.test(await p.innerText('#nh-estado')) && !(await p.isVisible('#nh-liberar')), 'a tela diz que está desligado'); await foto('na-hora-desligado');
    await p.click('#nh-ligar'); const t = await p.innerText('#dlg-texto'); ok(/juntar fichas, apagar e corrigir, e também cobrança/.test(t) && /bateria/.test(t) && /guardo uma cópia/.test(t), 'ligar pergunta e diz o que muda');
    await p.click('#dlg-nao'); await p.waitForTimeout(200); ok(!(await app(() => nhLigada())) && !(await p.isChecked('#nh-ligar')), 'com não, continua desligado');
    await fala(/Ligado\. Agora libere a bateria/, async () => { await p.click('#nh-ligar'); await p.click('#dlg-sim'); });
    await p.waitForFunction(() => csConsulente('c2').lugar === 'Olinda PE'); ok(true, 'ligado, o que já esperava entra'); await p.waitForFunction(() => !nhRodando);
    const cxs = JSON.parse(await app(() => window.__caixas)); ok(cxs.length === 1 && cxs[0].nome === 'claude' && cxs[0].url === base + '/api/aviso' && cxs[0].chave === chave, 'o Android recebe a caixa em uso, e só ela');
    await tela('na-hora'); await foto('na-hora-ligado'); await p.click('#nh-bateria'); await p.click('#nh-inicio'); ok(await app(() => window.__abriu) === 'inicio', 'os botões de liberar abrem o sistema');

    // ---- juntar sem tocar no celular, e desfazer
    const antes = await app(() => JSON.stringify([consulentes, consultas, historico]));
    await pedir('juntar_fichas', { fica_id: 'c1', repetida_id: 'c1b' }); ok(mandou.length > 0 && !/Inventad|ficha/.test(mandou.join()), 'confirmado, o app é avisado, sem dizer o quê');
    await tela('inicio'); await app(() => { window.__perg = []; }); r = await fim();
    ok(r.feitas === 1 && !r.espera && await app(() => !csConsulente('c1b') && consultas.find((q) => q.id === 'q1b').consulenteId === 'c1') && !(await perguntou()).length, 'juntar fichas entra sozinho, sem pergunta');
    ok(!/Inventad|Íris/.test(JSON.stringify(r)), 'o que volta para o Android não leva nome');
    ok((await fim()).feitas === 0 && !/"p:/.test(noServidor()), 'não repete, e saiu do conector');
    await app(() => { csConsulente('c1').lugar = 'Depois'; consulentes.push({ id: 'cnova', nome: 'Depois Inventada', nasc: '', hora: '', lugar: '', notas: '', criado: 2 }); csSalvarC(); });
    let d = await desfazer('Juntar'); await foto('desfazer');
    const volta = await app(() => [consulentes, consultas, historico]), era = JSON.parse(antes);
    ok(volta[0].find((c) => c.id === 'c1b') && volta[0].find((c) => c.id === 'c1').lugar === 'Depois' && volta[0].some((c) => c.id === 'cnova') && volta[1].find((q) => q.id === 'q1b').consulenteId === 'c1b' && volta[0].find((c) => c.id === 'c1').notas === era[0].find((c) => c.id === 'c1').notas, 'desfazer separa as duas, e o que mudou depois fica: ' + d);
    ok(await app(() => !guardado(GA_JUNTADAS, {}).c1b), 'e o que vier da conversa volta a achar a ficha certa');

    // ---- apagar
    await app(async () => { await fcMandar(true); await csImgPut('i1', ['data:x']); });
    await pedir('apagar_consulta', { consulta_id: 'q1' }); r = await fim(); ok(await app(() => !consultas.some((q) => q.id === 'q1')) && (await app(() => csImgGet('i1'))).length === 1, 'apagar consulta entra, e a imagem espera a cópia');
    await desfazer('Apagar'); ok(JSON.stringify(await app(() => consultas.find((q) => q.id === 'q1'))) === JSON.stringify(era[1].find((q) => q.id === 'q1')), 'e volta igual, no desfazer');
    await pedir('gerir_baralhos', { acao: 'apagar', baralho: 'bmeu' }); r = await fim(); ok(await app(() => !acharBaralho('bmeu')), 'baralho apagado na hora'); await desfazer('Baralho Inventado');
    ok(await app(() => { const b = acharBaralho('bmeu'); return b && b.cartas.length === 7 && Object.keys(b.fotos).length === 6; }), 'volta com as cartas e as fotos');

    // ---- o que espera
    await pedir('editar_ficha', { consulente_id: 'c2', hora: '10:00' }); await app(() => { csConsulente('c2').hora = '11:11'; csSalvarC(); }); await tela('inicio');
    r = await fim(); ok(!r.feitas && r.espera === 1 && r.nova && await app(() => csConsulente('c2').hora === '11:11') && /"p:/.test(noServidor()), 'o que você escreveu aqui não é trocado: o pedido espera, no conector');
    r = await fim(); ok(r.espera === 1 && !r.nova, 'e o aviso do que espera sai uma vez só');
    await tela('na-hora'); ok(/Noa Inventade|ficha/.test(await p.innerText('#nh-espera')) && /diferente do que o Claude conhecia/.test(await p.innerText('#nh-espera')), 'a tela diz o que espera e por quê: ' + await p.innerText('#nh-espera')); await foto('na-hora-espera');
    let b = await buscar(false); ok(b.perguntas.length === 1, 'Buscar continua perguntando'); await app(() => fcBuscar());
    await pedir('editar_ficha', { novo: true, nome: 'Noa Inventade' }); r = await fim(); ok(r.espera === 1 && await app(() => consulentes.filter((c) => c.nome === 'Noa Inventade').length === 1), 'ficha de mesmo nome espera'); await buscar(false);
    await app(() => { GA_OPS.importar({ auto: true, valores: {} }).catch((e) => { window.__imp = e instanceof GaEspera; }); }); await p.waitForTimeout(50); ok(await app(() => window.__imp), 'arquivo de fora espera');
    // com a tela à vista e um campo em edição, espera sair dele
    await pedir('editar_ficha', { consulente_id: 'c2', lugar: 'Natal RN' }); await app(() => { csVendoC = 'c1'; }); await tela('consulente'); await p.focus('#tela-consulente input:visible'); await app(() => { window.naHoraAgora(); }); await p.waitForTimeout(900);
    ok(await app(() => csConsulente('c2').lugar !== 'Natal RN'), 'com um campo em edição, espera'); await app(() => document.activeElement.blur()); await p.waitForFunction(() => csConsulente('c2').lugar === 'Natal RN'); await p.waitForFunction(() => !nhRodando); ok(true, 'e entra ao sair dele');

    // ---- cobrança confirmada na conversa
    await pedir('cobrancas', { acao: 'cancelar', id: 'cb1' }); r = await fim(); ok(r.feitas === 1 && await app(() => historico.find((h) => h.id === 't1').cobrancas[0].status) === 'cancelada', 'cobrança confirmada entra'); await desfazer('obrança'); ok(await app(() => historico.find((h) => h.id === 't1').cobrancas[0].status) === 'aguardando', 'e volta');

    // ---- queda no meio, e logo depois
    const recarregar = async () => { await p.reload(); await p.waitForTimeout(900); await app(() => { window.__falas = []; const f = falar; falar = (t, u) => { window.__falas.push(t); f(t, u); }; }); };
    await pedir('editar_ficha', { consulente_id: 'c2', anotacoes: 'Anotação nova' });
    await app(async () => { const f = GA_OPS['ficha.editar']; GA_OPS['ficha.editar'] = async (x) => { csConsulente('c2').notas = 'PELA METADE'; csSalvarC(); await new Promise(() => {}); }; window.naHoraAgora(); });
    await p.waitForFunction(() => /PELA METADE/.test(localStorage.getItem('tarot.consulentes')));
    await recarregar(); ok(await app(() => csConsulente('c2').notas !== 'PELA METADE'), 'fechado no meio: ao abrir, volta ao que era');
    await p.waitForFunction(() => csConsulente('c2').notas === 'Anotação nova', null, { timeout: 15000 }); await p.waitForFunction(() => !nhRodando); ok(!/"p:/.test(noServidor()), 'e o pedido entra de novo, inteiro');
    const disco = await app(() => JSON.stringify(Object.assign({}, localStorage)));
    await pedir('editar_ficha', { consulente_id: 'c2', anotacoes: 'Anotação dois' }); await pedir('editar_ficha', { novo: true, nome: 'Queda Inventada' }); await fim(); ok(!/"p:/.test(noServidor()), 'duas mudanças entraram e saíram do conector');
    await app((j) => { localStorage.clear(); Object.entries(JSON.parse(j)).forEach(([k, v]) => localStorage.setItem(k, v)); }, disco); await recarregar();
    ok(await app(() => csConsulente('c2').notas === 'Anotação dois' && consulentes.filter((c) => c.nome === 'Queda Inventada').length === 1), 'fechado antes de gravar no disco: as duas são refeitas daqui, sem repetir');
    await recarregar(); ok(await app(() => consulentes.filter((c) => c.nome === 'Queda Inventada').length === 1), 'e abrir de novo não repete');

    // ---- uma por vez
    await pedir('editar_ficha', { novo: true, nome: 'Dupla Inventada' });
    await app(() => Promise.all([window.naHoraAgora(), window.naHoraAgora(), window.naHoraAgora()])); await app(() => fcBuscar()); ok(await app(() => consulentes.filter((c) => c.nome === 'Dupla Inventada').length === 1), 'serviço, trabalho de 15 minutos e Buscar juntos aplicam uma vez');

    // ---- perfil com senha
    await pedir('editar_ficha', { consulente_id: 'c2', lugar: 'Com senha' }); await app(() => { window.nhNaSenha = true; }); r = await fim(); ok(r.trancado && await app(() => csConsulente('c2').lugar !== 'Com senha'), 'na tela da senha, nada entra'); await app(() => { window.nhNaSenha = false; });

    // ---- app fechado: a página sem tela
    const ctx = p.context(); await p.close(); const fundo = await ctx.newPage(); const errosF = []; fundo.on('pageerror', (e) => errosF.push(String(e)));
    await fundo.addInitScript((s) => {
      window.__servidorConector = s; window.__fins = []; window.__sons = 0;
      const AC = window.AudioContext; window.AudioContext = class extends AC { constructor(...a) { super(...a); window.__sons++; } };
      const bar = () => JSON.parse(localStorage.getItem('teste.baralhos') || '{}'), M = {};
      window.Android = { versao: () => 'teste', listarBaralhos: () => JSON.stringify(Object.entries(bar()).map(([id, b]) => Object.assign({}, b, { id }))), salvarBaralho: () => true, apagarBaralho: () => true, apagarFoto: () => true, regListar: () => JSON.stringify(Object.keys(M)), regLer: (i) => M[i] || '', regGravar: (i, j) => { M[i] = j; return true; }, regApagar: (i) => { delete M[i]; return true; }, regBaralho: () => true, regBaralhoVolta: () => true,
        naHoraEstado: () => '{"ligada":true}', naHoraCaixas: () => {}, naHoraFim: (j) => window.__fins.push(JSON.parse(j)) };
    }, base);
    await fundo.goto('http://127.0.0.1:' + srvW.address().port + '/index.html?fundo=1'); await fundo.waitForFunction(() => window.__fins.length, null, { timeout: 20000 });
    r = await fundo.evaluate(() => window.__fins[0]); ok(r.feitas === 1 && await fundo.evaluate(() => csConsulente('c2').lugar === 'Com senha'), 'com o app fechado, a página sem tela aplica');
    ok(r.vistos.claude === await av() && !(await fundo.evaluate(() => window.__sons)) && await fundo.evaluate(() => document.getElementById('abertura').hidden !== false || !aberturaFeita), 'sem som nem abertura, e diz até onde viu'); ok(!errosF.length, 'sem erro na página sem tela: ' + errosF.join(' | '));
    await pedir('editar_ficha', { consulente_id: 'c2', lugar: 'Trancada' }); await fundo.evaluate(() => { perfis[0].senha = '1234'; salvarPerfis(); }); await fundo.reload(); await fundo.waitForFunction(() => window.__fins.length, null, { timeout: 20000 });
    r = await fundo.evaluate(() => window.__fins[0]); ok(r.trancado && !r.feitas && await fundo.evaluate(() => csConsulente('c2').lugar === 'Com senha') && /"p:/.test(noServidor()), 'perfil com senha e app fechado: fica esperando no conector');
    ok(!erros.length, 'sem erro na página: ' + erros.join(' | '));
    console.log(feitos + ' verificações ok');
  } finally { await nav.close(); srvC.close(); srvW.close(); fs.rmSync(tmp, { recursive: true, force: true }); }
})().catch((e) => { console.error('FALHOU: ' + (e.stack || e).slice(0, 1500)); process.exit(1); });
