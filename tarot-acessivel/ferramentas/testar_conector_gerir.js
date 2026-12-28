// Teste de gerir o Ânima pela conversa (pedidos, juntar, apagar, baralhos, tiragens, combos, materiais, cobranças, ajustes, fotos): node tarot-acessivel/ferramentas/testar_conector_gerir.js
// Roda conector/conector.js no Node, com um armazenamento de mentira, e o app no Chromium. Só dados inventados.
// Não substitui o teste na Cloudflare, no claude.ai nem no aparelho.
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
  ['gerir.mjs', 'muse.mjs'].forEach((f) => fs.copyFileSync(path.join(CON, f), path.join(tmp, f)));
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
    const p = await nav.newPage({ viewport: { width: 400, height: 900 } }), erros = [];
    p.on('pageerror', (e) => erros.push(String(e)));
    await p.addInitScript((s) => {
      window.__servidorConector = s;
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

    const senha = 'lua pedra e rio';
    ok(await app(() => historico.find((h) => h.id === 't3').tiragem.nome === 'Nome, apoio'), 'o título repetido que já estava guardado foi limpo');
    ok((await mcp('editar_ficha', { consulente_id: 'c1', nome: 'X' })).erro && (await mcp('ajustes', { acao: 'ler' })).erro, 'trancado, não gere nada');
    await tela('claude'); await p.click('#b-claude-fichas'); await p.waitForTimeout(300);
    await fala(/Senha criada/, async () => { await p.click('#fc-senha'); await p.fill('#dlg-campo', senha); await p.click('#dlg-sim'); });
    await p.click('#fc-mandar'); await fala(/fichas mandadas/, () => p.click('#dlg-sim'));
    await mcp('destrancar', { senha });
    ok(/não mandou/.test((await mcp('tiragens_guardadas', { acao: 'listar' })).erro), 'sem o envio ligado, diz como ligar');

    // ---- retrato
    await p.click('#fc-retrato'); await fala(/Já foi para o conector/, () => p.click('#dlg-sim'));
    const abrir = () => app(async () => { const r = gaRetrato(); return JSON.stringify(r); });
    const ret = await abrir();
    ok(!/CODIGOPIX|Reservada|pixChave|mpToken|semClaude/.test(ret) && !/segredo da tiragem|Noa|tema/.test(noServidor()), 'o retrato vai cifrado, sem código Pix e sem quem está em Nunca mandar');
    const g = await mcp('tiragens_guardadas', { acao: 'listar' });
    ok(g.tiragens.length === 2 && g.tiragens.some((t) => t.id === 't1'), 'lista as tiragens guardadas');
    const aj = await mcp('ajustes', { acao: 'ler' });
    ok(aj.ajustes.length === 84 && aj.ajustes.find((x) => x.id === 'tema').agora !== undefined, 'lê os ajustes');
    // os valores que o conector aceita são os que as telas do app têm
    const fora = await app(() => {
      const ruins = [];
      CF_AJUSTES.forEach((a) => { const v = gaLer(a.id); if (v !== undefined) try { cfAjusteValor(a.id, v); } catch (e) { ruins.push(a.id + '=' + v + ': ' + e.message); } });
      Combo.modelos().forEach((m) => { try { cfCombo(m.modos); } catch (e) { ruins.push('combo ' + m.nome + ': ' + e.message); } });
      const temas = TEMAS.map((t) => t.id); if (JSON.stringify(CF_ESTILO.tema) !== JSON.stringify(temas)) ruins.push('temas do material: ' + temas);
      const e = novoMaterial('x').estilo; materiais.length = 0; salvarMateriais(); Object.keys(CF_ESTILO).forEach((k) => { if (!CF_ESTILO[k].includes(e[k])) ruins.push('estilo ' + k + '=' + e[k]); });
      return ruins;
    });
    ok(!fora.length, 'os valores de fábrica do app são aceitos pelo conector' + (fora.length ? ': ' + fora.join('; ') : ''));

    // ---- fichas
    ok((await mcp('listar_fichas', { busca: 'iris' })).some((f) => f.talvez_repetida), 'aponta a ficha repetida');
    await pedir('editar_ficha', { consulente_id: 'c2', nascimento: '1985-01-02', lugar: 'Olinda PE' });
    let r = await app(() => csConsulente('c2').nasc);
    ok(r === '' && (await mcp('ler_ficha', { consulente_id: 'c2' })).mudancas_a_entrar_no_app.length === 1, 'antes de buscar, o aparelho não muda, e a conversa vê o que espera');
    let b = await buscar();
    ok(await app(() => csConsulente('c2').nasc === '1985-01-02' && csConsulente('c2').lugar === 'Olinda PE') && !b.perguntas.length && /1 mudança feita/.test(b.falas), 'buscar aplica a correção: ' + b.falas);
    ok((await mcp('pedidos', { acao: 'listar' })) === 'Nenhuma mudança à espera do Ânima.' && (await mcp('ler_ficha', { consulente_id: 'c2' })).nascimento === '1985-01-02', 'o pedido saiu do servidor e a ficha nova voltou para lá');
    await pedir('editar_ficha', { consulente_id: 'c2', hora: '10:00' });
    await app(() => { csConsulente('c2').hora = '11:11'; csSalvarC(); });
    b = await buscar(false);
    ok(b.perguntas.length === 1 && /11:11/.test(b.perguntas[0]) && await app(() => csConsulente('c2').hora === '11:11'), 'o que foi escrito no aparelho não é trocado sem perguntar');
    await pedir('editar_ficha', { consulente_id: 'c2', lugar: 'Recife PE' }); // desistir
    const pd = await mcp('pedidos', { acao: 'listar' });
    ok(/Cancelado/.test(await mcp('pedidos', { acao: 'cancelar', id: pd[0].id })) && !/mudança feita/.test((await buscar()).falas) && await app(() => csConsulente('c2').lugar === 'Olinda PE'), 'dá para desistir antes de buscar');
    await pedir('editar_ficha', { novo: true, nome: 'Ficha Nova Inventada', nascimento: '2000-05-05' });
    await buscar();
    ok(await app(() => consulentes.some((c) => c.nome === 'Ficha Nova Inventada' && c.nasc === '2000-05-05')), 'cria ficha');
    // consulta criada para a repetida e ainda não buscada: tem de cair na que fica
    const orfa = await mcp('criar_consulta', { consulente_id: 'c1b', pergunta: 'chega depois', tiragens: [{ quantidade: 1 }] });
    await mcp('agenda', { acao: 'marcar', texto: 'ligar', em_dias: 3, consulente_id: 'c1b' });
    await buscar();
    await pedir('juntar_fichas', { fica_id: 'c1', repetida_id: 'c1b' });
    const orfa2 = await mcp('criar_consulta', { consulente_id: 'c1b', pergunta: 'chega junto', tiragens: [{ quantidade: 1 }] });
    b = await buscar(false);
    ok(b.perguntas.length === 1 && /Juntar/.test(b.perguntas[0]) && await app(() => !!csConsulente('c1b')) && /como você escolheu/.test(b.falas), 'juntar pergunta no app, e dizer não deixa como está');
    await pedir('juntar_fichas', { fica_id: 'c1', repetida_id: 'c1b' }); await buscar(true);
    const jun = await app(() => ({ c: csConsulente('c1'), b: csConsulente('c1b'), q: csConsultasDe('c1').map((q) => q.id), h: historico.filter((h) => h.consulenteId === 'c1b').length, ag: mmLista('agenda').map((l) => l.consulente_id) }));
    ok(!jun.b && jun.c.nasc === '1990-03-25' && jun.c.hora === '14:30' && /nota um/.test(jun.c.notas) && /nota dois/.test(jun.c.notas) && /25\/03\/1991/.test(jun.c.notas), 'juntar completa o que faltava e guarda o diferente nas anotações');
    ok(['q1', 'q1b', orfa.consulta_id, orfa2.consulta_id].every((i) => jun.q.includes(i)) && !jun.h && jun.ag[0] === 'c1', 'consultas, tiragens e lembretes passam para a ficha que fica');
    const tarde = await mcp('criar_consulta', { consulente_id: 'c1', pergunta: 'depois', tiragens: [{ quantidade: 1 }] }); await buscar();
    ok(await app((id) => consultas.find((q) => q.id === id).consulenteId === 'c1' && gaFicha('c1b') === 'c1', tarde.consulta_id), 'o id antigo continua levando à ficha certa');

    // ---- consultas
    await pedir('editar_consulta', { consulta_id: 'q1', pergunta: 'Mudou?', data_hora: '2026-02-03 10:20', resultados: [{ id: 'i1', recado: 'recado do hexagrama' }] });
    b = await buscar();
    ok(await app(() => { const q = consultas.find((x) => x.id === 'q1'); return q.pergunta === 'Mudou?' && fcDataHora(q.data) === '2026-02-03 10:20' && q.itens[0].recado === 'recado do hexagrama'; }) && !b.perguntas.length, 'corrige consulta e resultado');
    await pedir('editar_consulta', { consulta_id: 'q1b', passar_para: 'c2' }); await buscar();
    ok(await app(() => consultas.find((x) => x.id === 'q1b').consulenteId === 'c2'), 'passa a consulta para a ficha certa');
    await pedir('editar_consulta', { consulta_id: orfa.consulta_id, recado: 'recado corrigido' });
    ok((await mcp('ler_consulta', { consulta_id: orfa.consulta_id })).recado === 'recado corrigido', 'a conversa já lê o corrigido na consulta feita aqui');
    b = await buscar();
    ok(await app((id) => consultas.find((x) => x.id === id).recado === 'recado corrigido', orfa.consulta_id) && !b.perguntas.length, 'e o app recebe sem perguntar');
    await pedir('apagar_consulta', { consulta_id: 'q1', resultado_id: 'i2' });
    b = await buscar(true);
    ok(b.perguntas.length === 1 && await app(() => consultas.find((x) => x.id === 'q1').itens.length === 1), 'apaga só um resultado');
    await pedir('apagar_consulta', { consulta_id: 'q1' }); await buscar(false);
    ok(await app(() => consultas.some((x) => x.id === 'q1')), 'apagar consulta: dizer não no app mantém');
    await pedir('apagar_consulta', { consulta_id: 'q1' }); await buscar(true);
    ok(await app(() => !consultas.some((x) => x.id === 'q1')) && /Não achei/.test((await mcp('ler_consulta', { consulta_id: 'q1' })).erro), 'apagar consulta: some do app e do conector');
    await buscar(); ok(await app(() => !consultas.some((x) => x.id === 'q1')), 'e não volta na próxima busca');
    await pedir('apagar_ficha', { consulente_id: 'c2' }); b = await buscar(true);
    ok(/Noa Inventade/.test(b.perguntas[0]) && await app(() => !csConsulente('c2') && historico.some((h) => h.id === 't1')) && !JSON.stringify(await mcp('listar_fichas', {})).includes('c2'), 'apagar ficha: some do app e do conector, a tiragem fica');
    // nada se repete se o servidor não apagou o pedido
    await pedir('editar_ficha', { novo: true, nome: 'Uma Vez Só' });
    const guarda = [...caixa().m].filter(([k]) => k.startsWith('p:')); await buscar(); await caixa().put(...guarda[0]); await buscar();
    ok(await app(() => consulentes.filter((c) => c.nome === 'Uma Vez Só').length === 1), 'o mesmo pedido não entra duas vezes');

    // ---- oráculos, Para mim e tiragem de apoio
    const mista = await mcp('criar_consulta', { consulente_id: 'c1', pergunta: 'tudo junto', oraculos: [{ oraculo: 'iching' }, { oraculo: 'ogham' }], tiragens: [{ quantidade: 3, titulo: 'Conselho, apoio', apoio: true }, { quantidade: 1, apoio: true }] });
    ok(mista.resultados.filter((x) => x.texto).length === 2 && mista.resultados.every((x) => !/apoio.*apoio/i.test(x.titulo || '')), 'oráculos na consulta; apoio uma vez só no título: ' + mista.resultados.map((x) => x.titulo).join(' / '));
    await buscar();
    ok(await app((id) => { const l = csItensDe(consultas.find((q) => q.id === id)); return l.length === 4 && l.every((x) => !/apoio.*apoio/i.test(x.titulo)); }, mista.consulta_id), 'no app também');
    const mais = await mcp('acrescentar_resultado', { consulta_id: 'q9', oraculos: [{ oraculo: 'sim_nao' }], tiragens: [{ quantidade: 1 }] });
    const mim = await mcp('acrescentar_resultado', { para_mim: true, oraculos: [{ oraculo: 'pendulo' }] });
    ok(!mais.erro && !mim.erro, 'acrescenta a consulta que já existe e a Para mim' + (mais.erro || mim.erro || ''));
    await buscar();
    ok(await app(() => csItensDe(consultas.find((q) => q.id === 'q9')).length === 3 && csItensDe(consultas.find((q) => q.id === CS_EU)).some((x) => /^Pêndulo/.test(x.titulo))), 'os acréscimos entram no lugar certo');

    // ---- baralhos, tiragens, combos
    await pedir('gerir_baralhos', { acao: 'criar', nome: 'Feito na Conversa', cartas: [{ nome: 'Alfa', descricao: 'começo' }, { nome: 'Beta' }] }); await buscar();
    const bid = await app(() => BARALHOS.find((x) => x.nome === 'Feito na Conversa').id);
    await pedir('gerir_baralhos', { acao: 'acrescentar_cartas', baralho: bid, cartas: [{ nome: 'Gama' }] });
    await pedir('gerir_baralhos', { acao: 'editar_cartas', baralho: bid, cartas: [{ carta: 'Alfa', nome: 'Alfa Nova' }] });
    await pedir('gerir_baralhos', { acao: 'renomear', baralho: bid, nome: 'Outro Nome' }); await buscar();
    ok(await app((id) => { const x = acharBaralho(id); return x.nome === 'Outro Nome' && x.cartas.map((c) => c.nome).join() === 'Alfa Nova,Beta,Gama' && new Set(x.cartas.map((c) => c.id)).size === 3; }, bid), 'cria, renomeia, edita e acrescenta cartas');
    await pedir('gerir_baralhos', { acao: 'apagar_carta', baralho: bid, carta: 'Beta' }); await buscar(true);
    ok(await app((id) => acharBaralho(id).cartas.length === 2, bid), 'tira uma carta');
    await pedir('gerir_baralhos', { acao: 'apagar', baralho: bid }); await buscar(true);
    ok(await app((id) => !acharBaralho(id), bid) && /vem com o app/.test((await mcp('gerir_baralhos', { acao: 'apagar', baralho: 'rws' })).erro), 'apaga o baralho; o do app não se apaga');
    await pedir('minhas_tiragens', { acao: 'salvar', nome: 'Quatro Ventos', papeis: ['Norte', 'Sul', 'Leste', 'Oeste'], por_linha: 2 }); await buscar();
    const tid = (await mcp('minhas_tiragens', { acao: 'listar' })).minhas[0].id;
    const ventos = await mcp('criar_consulta', { consulente_id: 'c1', pergunta: 'ventos', tiragens: [{ tiragem: tid }] }); await buscar();
    ok(await app((id) => { const h = historico.find((x) => x.consultaId === id); return h.tiragem.nome === 'Quatro Ventos' && h.tiragem.pos.length === 4 && h.tiragem.pos[2].papel === 'Leste' && todasTiragens().some((t) => t.titulo === 'Quatro Ventos' && t.pos[0].papel === 'Norte'); }, ventos.consulta_id), 'cria tiragem própria e joga com ela, com os papéis');
    await pedir('minhas_tiragens', { acao: 'apagar', id: tid }); await buscar(true);
    ok(await app(() => !minhasTiragens.length), 'apaga a tiragem própria');
    await pedir('combos', { acao: 'salvar', nome: 'Combo da Conversa', modos: { iching: 'auto' } }); await buscar();
    const cb = (await mcp('combos', { acao: 'listar' })).combos.find((m) => m.nome === 'Combo da Conversa');
    ok(cb && cb.como_jogar.oraculos.length === 1 && await app(() => Combo.modelos().some((m) => m.nome === 'Combo da Conversa')), 'cria combo');
    await pedir('combos', { acao: 'apagar', id: cb.id }); await buscar(true);
    ok(await app(() => !Combo.modelos().some((m) => m.nome === 'Combo da Conversa')), 'apaga combo');

    // ---- guardadas, materiais, cobranças, ajustes
    await pedir('tiragens_guardadas', { acao: 'editar', id: 't1', recado: 'um recado' }); await buscar();
    ok(await app(() => historico.find((h) => h.id === 't1').recado === 'um recado'), 'corrige tiragem guardada');
    await pedir('materiais', { acao: 'criar', nome: 'Material Inventado', paginas: [{ tipo: 'texto', titulo: 'Abertura', texto: 'Olá' }, { tipo: 'cartas', tiragem_id: 't1', textos: ['sobre o Louco'] }, { tipo: 'tiragem', tiragem_id: 't1' }] }); await buscar();
    let m = (await mcp('materiais', { acao: 'listar' })).materiais[0];
    ok(m && m.paginas === 4, 'cria material com capa, texto, carta e tiragem');
    await pedir('materiais', { acao: 'editar_pagina', id: m.id, pagina: 2, texto: 'Olá de novo' });
    await pedir('materiais', { acao: 'editar', id: m.id, nome: 'Material Mudado', aparencia: { tema: await app(() => TEMAS[1].id) } });
    await pedir('materiais', { acao: 'apagar_pagina', id: m.id, pagina: 4 }); await buscar(true);
    ok(await app(() => { const x = materiais[0]; return x.nome === 'Material Mudado' && x.paginas.length === 3 && x.paginas[1].texto === 'Olá de novo' && x.estilo.fundo === TEMAS[1].fundo; }), 'edita página e aparência, e apaga página');
    await app((id) => { matAberto = id; }, m.id); await tela('material'); await p.waitForTimeout(300);
    await pedir('materiais', { acao: 'apagar', id: m.id }); await buscar(true);
    ok(await app(() => !materiais.length), 'apaga material');
    await pedir('cobrancas', { acao: 'criar', tiragem_id: 't1', valor: 35.5, tipo: 'extra', descricao: 'pergunta' });
    b = await buscar(true);
    ok(/falta a sua chave Pix/.test(b.falas), 'cobrança sem chave Pix explica o motivo');
    await app(() => { CFG.pixChave = 'chave-inventada@exemplo.com'; CFG.pixNome = 'Pessoa'; CFG.pixCidade = 'Olinda'; salvarCfg(); });
    await pedir('cobrancas', { acao: 'criar', tiragem_id: 't1', valor: 35.5, tipo: 'extra', descricao: 'pergunta' }); b = await buscar(true);
    ok(await app(() => { const l = historico.find((h) => h.id === 't1').cobrancas; return l.length === 2 && l[1].valor === 35.5 && l[1].pix.length > 40; }), 'cria cobrança Pix no aparelho: ' + b.falas);
    ok(!(await abrir()).includes('chave-inventada') && !JSON.stringify(await mcp('cobrancas', { acao: 'listar' })).includes('0002'), 'a chave Pix e o código não saem');
    await pedir('cobrancas', { acao: 'marcar_recebida', id: 'cb1' }); b = await buscar(true);
    ok(b.perguntas.length === 1 && await app(() => historico.find((h) => h.id === 't1').cobrancas[0].status === 'pago'), 'marca recebida, depois de perguntar');
    ok((await mcp('ajustes', { acao: 'mudar', mudar: { pixChave: 'x' } })).erro && (await mcp('ajustes', { acao: 'mudar', mudar: { tema: 'nãohá' } })).erro, 'ajuste de pagamento ou valor que não existe é recusado');
    const mesaK = aj.ajustes.find((x) => x.id.startsWith('mesa.')).id;
    await pedir('ajustes', { acao: 'mudar', mudar: { tema: aj.ajustes.find((x) => x.id === 'tema').agora === 'contraste' ? 'noite' : 'contraste', [mesaK]: false } }); b = await buscar();
    ok(await app((k) => CFG.tema !== undefined && CFG.mesaEsconde.includes(k.slice(5)), mesaK) && (await mcp('ajustes', { acao: 'ler', busca: 'tema' })).ajustes.find((x) => x.id === 'tema').agora === await app(() => CFG.tema), 'muda ajustes e o valor novo volta: ' + b.falas);
    // função desligada: espera
    await pedir('ajustes', { acao: 'mudar', mudar: { [mesaK]: true } });
    await mcp('mudar_funcoes', { desligar: ['ajustes'], senha });
    b = await buscar();
    ok(/função desligada/.test(b.falas) && await app((k) => CFG.mesaEsconde.includes(k.slice(5)), mesaK), 'função desligada: o pedido espera');
    await mcp('mudar_funcoes', { ligar: ['ajustes'], senha }); await buscar();
    ok(await app((k) => !CFG.mesaEsconde.includes(k.slice(5)), mesaK), 'ligada de novo, entra');
    ok((await mcp('como_usar', { busca: 'gerir pelo claude' }))[0].texto.length > 100, 'como_usar acha o tópico');

    // ---- fotos das cartas
    const baralhoInventado = await app(async () => { await cnMandarBaralho(acharBaralho('bmeu')); return true; });
    let f = await cru('ver_cartas', { baralho: 'bmeu', cartas: ['O Um', 'k2', 'A Ponte'] });
    const imgs = (x) => x.content.filter((c) => c.type === 'image');
    ok(baralhoInventado && !f.isError && imgs(f).length === 2 && imgs(f).every((c) => c.mimeType === 'image/jpeg' && Buffer.from(c.data, 'base64')[0] === 0xff) && /O Um/.test(f.content[1].text) && /A Ponte\. Sem foto/.test(f.content.map((c) => c.text).join(' ')), 'fotos do baralho próprio, cada uma com o nome; sem foto, diz');
    f = await cru('ver_cartas', { consulta_id: ventos.consulta_id });
    ok(imgs(f).length === 4 && /Norte: /.test(f.content[1].text) && JSON.stringify(f).length < 1000000, 'fotos de uma tiragem, com papel e nome; ' + Math.round(JSON.stringify(f).length / 1024) + ' KB');
    f = await cru('ver_cartas', { cartas: ['m00', 'm01', 'm02', 'm03', 'm04', 'm05'] });
    ok(imgs(f).length === 4 && /a_partir_de = 5/.test(f.content[0].text) && imgs(await cru('ver_cartas', { cartas: ['m00', 'm01', 'm02', 'm03', 'm04', 'm05'], a_partir_de: 5 })).length === 2, 'até 4 por vez, e continua de onde parou');
    ok((await cru('ver_cartas', { cartas: ['carta que não há'] })).isError, 'carta que não existe é recusada');
    await mcp('trancar'); ok((await cru('ver_cartas', { consulta_id: ventos.consulta_id })).isError && !(await cru('ver_cartas', { cartas: ['m00'] })).isError, 'trancado: tiragem de consulta não, baralho sim');

    // ---- juntar pela tela, com o leitor
    await app(() => { consulentes.push({ id: 'z1', nome: 'Zoe Um', nasc: '', hora: '', lugar: '', notas: '', criado: 1 }, { id: 'z2', nome: 'Zoe', nasc: '', hora: '09:00', lugar: '', notas: '', criado: 1 }); csSalvarC(); csVendoC = 'z1'; });
    await tela('consulente'); await app(() => detalhesAbrir('cn-mais-det', true)); await p.click('#cn-juntar'); await p.waitForTimeout(300);
    ok(await app(() => telaAtual === 'juntar' && $('jn-outra').value === 'z2' && !!document.activeElement.closest('#tela-juntar')), 'a tela Juntar já oferece a parecida, com o foco nela');
    await p.click('#jn-juntar'); await fala(/Fichas juntadas/, () => p.click('#dlg-sim'));
    ok(await app(() => !csConsulente('z2') && csConsulente('z1').hora === '09:00' && telaAtual === 'consulente'), 'junta e volta para a ficha');
    // ---- desligar e zerar
    await tela('claude-fichas'); await fala(/Saiu do servidor/, () => p.click('#fc-retrato'));
    ok(![...caixa().m.keys()].some((k) => k.startsWith('o:')), 'desligar o envio tira o retrato do servidor');
    ok(!erros.length, 'nenhum erro de JavaScript: ' + erros.join(' | '));
    console.log(feitos + ' conferências, todas passaram.');
  } finally { await nav.close(); srvC.close(); srvW.close(); fs.rmSync(tmp, { recursive: true, force: true }); }
})().catch((e) => { console.error('FALHOU: ' + (e.stack || e).slice(0, 1500)); process.exit(1); });
