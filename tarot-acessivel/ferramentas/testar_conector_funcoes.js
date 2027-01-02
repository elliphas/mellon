// Teste das funções ligadas e desligadas do conector e do que elas trazem (agenda, diário, significados, modelos, caixa): node tarot-acessivel/ferramentas/testar_conector_funcoes.js
// Roda conector/conector.js no Node, com um armazenamento de mentira, e o app no Chromium pelos botões da tela.
// Não substitui o teste na Cloudflare nem no aparelho.
const fs = require('fs'), os = require('os'), path = require('path'), http = require('http'), assert = require('assert');
const { execFileSync, execFile } = require('child_process');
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
  fs.copyFileSync(path.join(CON, 'conferir.mjs'), path.join(tmp, 'conferir.mjs'));
  const { default: worker, Caixa } = await import(path.join(tmp, 'conector.mjs'));
  const mesasApagadas = [];
  const env = { MESA_SVC: { fetch: async (r) => {
    const p = new URL(r.url).pathname;
    if (p.startsWith('/carta/')) return new Response(fs.readFileSync(path.join(WEB, p.slice(7))), { headers: { 'Content-Type': 'image/jpeg' } });
    if (r.method === 'DELETE') mesasApagadas.push(p);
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
    await new Promise((bom, ruim) => execFile('node', [path.join(tmp, 'conferir.mjs'), base], (e, s, err) => (e ? ruim(new Error(err)) : bom())));
    ok(true, 'conferir.mjs, o mesmo que o fluxo roda depois de publicar');
    const p = await nav.newPage({ viewport: { width: 400, height: 900 } }), erros = [];
    p.on('pageerror', (e) => erros.push(String(e)));
    await p.addInitScript((s) => {
      window.__servidorConector = s;
      if (localStorage.getItem('teste.semeado')) return;
      localStorage.setItem('teste.semeado', '1');
      const cartas = ['O Um', 'A Dama', 'O Rei', 'O Anel', 'A Torre', 'O Mago', 'A Ponte', 'O Rio', 'A Lua', 'O Sol', 'A Porta'].map((nome, i) => ({ id: 'k' + (i + 1), nome, descricao: '' }));
      const fotos = {}; cartas.forEach((c) => { fotos[c.id] = { v: 1, w: 350, h: 600 }; });
      localStorage.setItem('teste.baralhos', JSON.stringify({ bmeu: { nome: 'Baralho Inventado', criado: 1, prox: 12, cartas, fotos } }));
      localStorage.setItem('tarot.consulentes', JSON.stringify([
        { id: 'c1', nome: 'Íris Inventada', nasc: '1990-03-25', hora: '14:30', lugar: 'Olinda', notas: 'segredo da ficha', criado: 1 },
        { id: 'c2', nome: 'Noa Inventade', nasc: '', hora: '', lugar: '', notas: '', criado: 1 }]));
      localStorage.setItem('tarot.consultas', JSON.stringify([{ id: 'q1', consulenteId: 'c1', data: 1700000000000, tema: '', pergunta: 'Mudo de casa?', oraculos: ['iching'], nota: 'nota da consulta', recado: 'recado antigo', proxima: '', v2: 1, encerrada: 1700000000000,
        itens: [{ id: 'i1', tipo: 'iching', titulo: 'Hexagrama 1', pergunta: '', texto: 'O Criativo', data: 1700000000000, nota: '', recado: '' }] }]));
    }, base);
    await p.route('**/meus/**', (r) => r.fulfill({ path: path.join(WEB, 'rws', 'm00.jpg'), contentType: 'image/jpeg' }));
    await p.goto('http://127.0.0.1:' + srvW.address().port + '/index.html');
    await p.waitForTimeout(1200);
    await p.evaluate(() => { window.__falas = []; const f = falar; falar = (t, u) => { window.__falas.push(t); f(t, u); }; });
    const chave = await p.evaluate(() => cnChave());
    const mcp = async (name, args, k) => {
      const r = await (await fetch(base + '/mcp/' + (k || chave), { method: 'POST', body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name, arguments: args || {} } }) })).json();
      const t = r.result.content[0].text;
      return r.result.isError ? { erro: t } : (() => { try { return JSON.parse(t); } catch (e) { return t; } })();
    };
    const fala = async (re, fazer) => {
      await p.evaluate(() => { window.__falas = []; });
      await fazer();
      await p.waitForFunction((s) => window.__falas.some((t) => new RegExp(s).test(t)), re.source, { timeout: 15000 }).catch(async () => { throw new Error('não falou ' + re + '; falou: ' + JSON.stringify(await p.evaluate(() => window.__falas))); });
      return p.evaluate(() => window.__falas.join(' | '));
    };
    const tela = async (id) => { await p.evaluate((t) => { pilha.length = 0; pilha.push('inicio'); ir(t, true); }, id); await p.waitForTimeout(250); };
    const criarSenha = async (s) => { await p.click('#fc-senha'); await p.fill('#dlg-campo', s); await p.click('#dlg-sim'); };
    const caixa = () => Object.values(caixas).find((c) => c.chave === chave).st;
    const guardadoNoServidor = () => JSON.stringify([...caixa().m]);

    const senha = 'lua pedra e rio';
    // ---- ligar e desligar
    let f = await mcp('listar_funcoes');
    ok(f.desligadas.map((x) => x.id).join() === 'importar,loja,loja_ajustes,loja_na_hora,loja_publicar,loja_numeros' && f.ligadas.length === 48 && f.ligadas.every((x) => x.nome && x.o_que_faz), 'de fábrica, tudo ligado, menos o que é da loja e Importar');
    const semSenha = await mcp('mudar_funcoes', { desligar: ['sorteio'], senha });
    ok(semSenha.erro && (await mcp('listar_funcoes')).desligadas.length === 6, 'sem senha criada, o chat não muda nada');
    await tela('aj-conector');
    ok(await p.evaluate(() => document.querySelectorAll('#fn-lista input').length === CF_FUNCOES.length && [...document.querySelectorAll('#fn-lista input')].every((c) => c.checked === !/^fn-(loja|importar)/.test(c.id) && $(c.getAttribute('aria-describedby')).textContent.length > 10)), 'Ajustes mostra uma caixa explicada por função');
    await fala(/Sortear|sorte|desligada/i, () => p.click('#fn-sorteio'));
    await p.waitForTimeout(300);
    const recusa = (await mcp('sortear_cartas', { quantidade: 1 })).erro;
    ok(/está desligada/.test(recusa) && /Perfil e ajustes, Assistentes, Claude, O que o Claude pode fazer/.test(recusa) && /mudar_funcoes/.test(recusa), 'desligada no app, o conector recusa e diz como ligar');
    await tela('claude'); await p.waitForTimeout(300);
    await fala(/Senha criada/, () => criarSenha(senha));
    await p.click('#fc-mandar'); await fala(/2 fichas mandadas/, () => p.click('#dlg-sim'));
    ok(/Destrancado/.test(await mcp('destrancar', { senha })), 'destrancado');
    ok((await mcp('mudar_funcoes', { ligar: ['sorteio'] })).erro && /Senha errada/.test((await mcp('mudar_funcoes', { ligar: ['sorteio'], senha: 'outra coisa' })).erro) && (await mcp('listar_funcoes')).desligadas.length === 7, 'mesmo destrancado, mudar pelo chat pede a senha certa');
    ok(/Ligado/.test(await mcp('mudar_funcoes', { ligar: ['sorteio'], desligar: ['luas', 'consultas', 'recado'], senha })) && (await caixa().get('cofre')).erros === 0, 'com a senha, muda');
    ok(!(await mcp('sortear_cartas', { quantidade: 1 })).erro && /desligada/.test((await mcp('calcular', { calculo: 'luas' })).erro), 'vale na hora, também dentro dos cálculos');
    const filaSem = await mcp('criar_fila', { atendimentos: [{ consulente_id: 'c1', tiragens: [{ quantidade: 1 }] }] });
    ok(/desligada/.test(filaSem.erro), 'criar consulta desligada vale também para a fila');
    await fala(/mudaram na conversa/, () => tela('aj-conector'));
    ok(await p.evaluate(() => $('fn-sorteio').checked && !$('fn-luas').checked && !$('fn-recado').checked), 'o app mostra o que mudou na conversa');
    await fala(/Liguei todas/, () => p.click('#fn-ligar')); await p.waitForTimeout(300);
    ok((await mcp('listar_funcoes')).desligadas.map((x) => x.id).join() === 'importar,loja,loja_ajustes,loja_na_hora,loja_publicar,loja_numeros' && !(await p.isChecked('#fn-loja')) && !(await p.isChecked('#fn-loja_ajustes')), 'ligar todas não liga os pedidos da loja');
    ok(/só se liga no Ânima/i.test((await mcp('mudar_funcoes', { ligar: ['loja'], senha })).erro), 'a conversa não liga os pedidos da loja, nem com a senha');

    // ---- cada ferramenta recusa quando a sua função está desligada
    const args = { criar_fila: { atendimentos: [] }, significados: { acao: 'ler' }, modelos: { acao: 'listar' }, agenda: { acao: 'listar' }, diario: { acao: 'ler' }, calcular: { calculo: 'numerologia' } };
    await p.click('#fn-desligar'); await p.waitForTimeout(400);
    const lista = (await (await fetch(base + '/mcp/' + chave, { method: 'POST', body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/list' }) })).json()).result.tools.map((t) => t.name);
    const abertas = [];
    for (const n of lista) if (!['listar_funcoes', 'mudar_funcoes', 'listar_baralhos', 'trancar', 'apagar_mesa', 'pedidos'].includes(n)) { const r = await mcp(n, args[n]); if (!r.erro || !/está desligada/.test(r.erro)) abertas.push(n); }
    ok(!abertas.length, 'com tudo desligado, nenhuma ferramenta passa' + (abertas.length ? ': ' + abertas : ''));
    await p.click('#fn-ligar'); await p.waitForTimeout(400);

    // ---- significados e modelos
    ok(/Guardado/.test(await mcp('significados', { acao: 'gravar', carta: 'o louco', sentido: 'Começo sem mapa', invertida: 'Freio' })), 'grava significado pelo nome da carta');
    const louco = (await mcp('significados', { acao: 'ler' }))[0];
    ok(louco.sentido === 'Começo sem mapa' && (await mcp('significados', { acao: 'gravar', carta: 'carta que não há', sentido: 'x' })).erro, 'lê de volta; carta que não existe é recusada');
    const comSig = await mcp('criar_consulta', { consulente_id: 'c1', data_hora: '2026-01-10 10:00', pergunta: 'Fico neste trabalho?', mensagem: 'Oi, segue a leitura.', tiragens: [{ cartas: [{ id: louco.carta, invertida: true }, { id: 'm01' }, { id: 'm02' }] }] });
    ok(comSig.resultados[0].cartas[0].seu_significado === 'Freio' && comSig.resultados[0].cartas[0].id === louco.carta, 'a leitura traz o significado de quem atende');
    ok((await mcp('modelos', { acao: 'salvar', nome: 'Amor', principal: { baralho: 'lenormand', quantidade: 2 }, estilo: 'com calma' })).salvo && (await mcp('modelos', { acao: 'salvar', nome: 'Ruim', principal: { baralho: 'nãohá' } })).erro, 'salva modelo; baralho que não existe é recusado');
    const pelo = await mcp('criar_consulta', { consulente_id: 'c1', data_hora: '2026-01-20 10:00', modelo: 'amor', pergunta: 'E o amor?' });
    ok(pelo.tom === 'com calma' && pelo.resultados[0].cartas.length === 2 && pelo.resultados[0].nome_baralho.includes('Lenormand'), 'o modelo define baralho, quantidade e tom');
    ok(/Há: Amor/.test((await mcp('criar_consulta', { consulente_id: 'c1', modelo: 'dinheiro' })).erro), 'modelo que não existe diz quais há');

    // ---- comparar, irmãs, estatística, preparar, fecho
    const terceira = await mcp('criar_consulta', { consulente_id: 'c1', data_hora: '2026-02-10 10:00', pergunta: 'Fico neste trabalho ou saio?', proxima: 'perguntar do chefe', tiragens: [{ cartas: [{ id: 'm02' }, { id: louco.carta }] }] });
    ok(terceira.cartas_irmas && terceira.cartas_irmas.length === 1, 'par que já saiu é avisado como cartas irmãs: ' + JSON.stringify(terceira.cartas_irmas));
    const cmp = await mcp('comparar_consultas', { consulente_id: 'c1', com: comSig.consulta_id });
    ok(cmp.agora.consulta_id === terceira.consulta_id && cmp.cartas_que_se_repetem.length === 2 && (await mcp('comparar_consultas', { consulente_id: 'c1' })).antes.consulta_id === pelo.consulta_id, 'compara com a anterior ou com a que for dita');
    const est = await mcp('estatistica_ficha', { consulente: 'iris inventada' });
    ok(est.consultas === 4 && est.cartas_que_voltam.some((c) => /Louco/.test(JSON.stringify(c))) && /trabalho/.test(JSON.stringify(est.palavras_que_voltam_nas_perguntas)), 'conta cartas e assuntos que voltam');
    const prep = await mcp('preparar_atendimento', { consulente_id: 'c1' });
    ok(prep.ficou_para_a_proxima[0].texto === 'perguntar do chefe' && prep.ultimas.length === 2, 'prepara o atendimento');
    ok((await mcp('preparar_atendimento', { consulente: 'Ninguém Daqui' })).erro, 'pessoa que não existe é recusada');
    const mes = await mcp('fecho_do_mes', { mes: '2026-01' });
    ok(mes.consultas === 2 && mes.pessoas.length === 1 && mes.sem_leitura.length === 2, 'fecha o mês');
    ok((await mcp('datas_importantes', { dias: 366 })).datas.some((d) => d.o_que === 'retorno solar') && /Lua|lua/.test(JSON.stringify(await mcp('calcular', { calculo: 'luas' }))) && !(await mcp('calcular', { calculo: 'transitos', pessoa: { consulente_id: 'c1' } })).erro, 'datas, luas e céu do dia');

    // ---- fila
    const fila = await mcp('criar_fila', { atendimentos: [{ consulente_id: 'c2', pergunta: 'Um?', tiragens: [{ quantidade: 1 }] }, { consulente_id: 'nenhum', tiragens: [{ quantidade: 1 }] }] });
    ok(fila.criadas.length === 1 && fila.falharam.length === 1 && fila.falharam[0].ordem === 2, 'na fila, o que falha é dito e o resto entra');

    // ---- esclarecedora na consulta criada aqui
    const escA = await mcp('tirar_esclarecedora', { consulta_id: comSig.consulta_id, resultado_id: comSig.resultados[0].id, posicao: 1 });
    ok(![louco.carta, 'm01', 'm02'].includes(escA.resultado.carta.id) && /Esclarece/.test(escA.resultado.carta.papel) && (await mcp('ler_consulta', { consulta_id: comSig.consulta_id })).itens.length === 2, 'a esclarecedora não repete carta e entra na mesma consulta');
    ok(/vai da carta 1 à 3/.test((await mcp('tirar_esclarecedora', { consulta_id: comSig.consulta_id, resultado_id: comSig.resultados[0].id, posicao: 9 })).erro), 'posição que não existe é recusada');

    // ---- agenda e diário, cifrados
    const lemb = await mcp('agenda', { acao: 'marcar', texto: 'volta da pessoa', em_dias: 15, consulente_id: 'c1' });
    await mcp('agenda', { acao: 'marcar', texto: 'ligar cedo', em_dias: 0 });
    await mcp('diario', { acao: 'escrever', texto: 'dia de palavra secreta' });
    ok(lemb.em_dias === 15 && (await mcp('agenda', { acao: 'listar' })).lembretes.length === 2 && (await mcp('agenda', { acao: 'listar', ate_dias: 1 })).lembretes.length === 1, 'marca e lista lembretes');
    ok(!/volta da pessoa|palavra secreta|segue a leitura|neste trabalho/.test(guardadoNoServidor()), 'agenda, diário e consultas estão cifrados no servidor');
    await mcp('trancar');
    ok((await mcp('agenda', { acao: 'listar' })).erro && (await mcp('diario', { acao: 'ler' })).erro, 'trancado, não lê agenda nem diário');
    await mcp('destrancar', { senha });

    // ---- o app busca
    await tela('claude-fichas');
    await fala(/consulta/, () => p.click('#fc-buscar'));
    await p.waitForTimeout(500);
    const no = await p.evaluate((id) => { const q = consultas.find((x) => x.id === id); return q && { msg: q.mensagem, itens: csItensDe(q).map((i) => i.titulo), ag: mmLista('agenda').length, di: mmLista('diario').length, sg: mmLista('significados').length, md: mmLista('modelos').length }; }, comSig.consulta_id);
    ok(no && no.msg === 'Oi, segue a leitura.' && no.itens.length === 2 && no.ag === 2 && no.di === 1 && no.sg === 1 && no.md === 1, 'o app recebeu consulta, recado, esclarecedora, agenda, diário, significado e modelo: ' + JSON.stringify(no));

    // ---- ditado e esclarecedora numa consulta que já está no app
    await tela('claude-fichas'); await p.click('#fc-agora'); await p.waitForTimeout(800);
    const dit = await mcp('anotar', { consulta_id: 'q1', texto: 'veio ditado' });
    ok(dit.guardada && /consulta/.test(dit.onde), 'guarda a anotação ditada');
    await mcp('anotar', { consulente_id: 'c2', na_ficha: true, texto: 'nota de ficha' });
    const h1 = await mcp('ler_ficha', { consulente_id: 'c1' }), alvo = h1.consultas.find((c) => c.id === comSig.consulta_id);
    const escB = await mcp('tirar_esclarecedora', { consulta_id: comSig.consulta_id, resultado_id: alvo.resultados[0].id, posicao: 2 });
    ok(!escB.erro && escB.resultado.carta.id !== 'm01', 'tira esclarecedora de consulta que já está no app');
    ok(/Gravado/.test(await mcp('revisar_consulta', { consulta_id: comSig.consulta_id, itens: [{ id: escB.resultado.id, recado: 'leitura da carta a mais' }] })), 'a leitura da esclarecedora vai antes de o app buscar');
    await fala(/anotaç/, () => p.click('#fc-buscar')); await p.waitForTimeout(400);
    const fim = await p.evaluate(([id, e]) => ({ nota: consultas.find((x) => x.id === 'q1').nota, ficha: consulentes.find((c) => c.id === 'c2').notas, it: csItensDe(consultas.find((x) => x.id === id)).find((i) => i.id === e), lig: (historico.find((l) => l.id === e) || {}).ligada }), [comSig.consulta_id, escB.resultado.id]);
    ok(fim.nota === 'nota da consulta\n\nveio ditado' && fim.ficha === 'nota de ficha' && fim.it && fim.it.recado === 'leitura da carta a mais' && fim.lig && fim.lig.posicao === 2, 'entram no lugar certo, sem apagar o que havia');
    ok(![...caixa().m.keys()].some((k) => k.startsWith('x:')), 'a caixa do servidor esvaziou');
    await p.click('#fc-buscar'); await p.waitForTimeout(600);
    ok(await p.evaluate(() => consultas.find((x) => x.id === 'q1').nota) === fim.nota, 'buscar de novo não repete');

    // ---- telas novas pelos botões
    await p.evaluate(() => { pilha.length = 0; ir('inicio', true); }); await p.waitForTimeout(200);
    ok(await p.evaluate(() => !$('b-agenda-hoje').hidden && /1 lembrete/.test($('b-agenda-hoje').textContent)), 'a tela inicial mostra o lembrete de hoje');
    await p.click('#b-agenda-hoje'); await p.waitForTimeout(400);
    ok(await p.evaluate(() => $('ag-lista').children.length === 2 && $('ag-luas').children.length > 5), 'a agenda abre com lembretes e luas');
    await fala(/Feito/, () => p.click('#ag-lista button[aria-label="Feito: ligar cedo"]')); await p.waitForTimeout(500);
    ok((await mcp('agenda', { acao: 'listar' })).lembretes.length === 1, 'feito no app, some dos pendentes no Claude');
    await p.fill('#ag-texto', 'só daqui'); await p.fill('#ag-dias', '3');
    await fala(/Lembrete marcado/, () => p.click('#ag-salvar')); await p.waitForTimeout(500);
    ok((await mcp('agenda', { acao: 'listar' })).lembretes.length === 1, 'sem marcar o envio, o que nasce no app fica no app');
    await tela('claude-fichas'); await p.click('#fc-memoria'); await fala(/Ligado/, () => p.click('#dlg-sim'));
    ok((await mcp('agenda', { acao: 'listar' })).lembretes.length === 2, 'com o envio marcado, vai');
    ok(!/só daqui/.test(guardadoNoServidor()), 'e vai cifrado');
    await tela('diario-pessoal'); await p.fill('#dp-texto', 'escrevi aqui'); await fala(/Guardado no diário/, () => p.click('#dp-salvar'));
    ok(await p.evaluate(() => $('dp-lista').children.length === 2 && document.activeElement.id === 'dp-lista-titulo'), 'o diário guarda e o foco vai para as entradas');
    await tela('significados'); await p.selectOption('#sg-carta', 'm01'); await p.fill('#sg-sentido', 'Mão na massa'); await fala(/Guardado/, () => p.click('#sg-salvar')); await p.waitForTimeout(500);
    ok((await mcp('significados', { acao: 'ler', carta: 'm01' })).sentido === 'Mão na massa', 'significado escrito no app chega ao Claude');
    await tela('modelos-jogo'); await p.click('#md-novo'); await p.waitForTimeout(200); await p.fill('#pj-nome', 'Trabalho'); await fala(/Consulta pronta salva/, () => p.click('#pj-salvar')); await p.waitForTimeout(500);
    ok((await mcp('modelos', { acao: 'listar' })).length === 2, 'modelo criado no app chega ao Claude');
    ok(await p.evaluate(() => !JSON.stringify(guardado(PJ_CHAVE, null) || {}).includes('Trabalho')), 'e a consulta de sempre não mudou');
    // uma lista só, com uma marcada como a de sempre
    await tela('modelos-jogo'); ok(await p.evaluate(() => $('md-lista').children.length === 3 && /^A de sempre: /.test($('md-lista').textContent)), 'consultas prontas: a de sempre vem primeiro, junto das outras');
    await p.evaluate(() => { guardar(PJ_CHAVE, Object.assign(pjLer(), { estilo: 'só minha' })); }); await p.locator('#md-lista button', { hasText: 'Trabalho' }).click(); await fala(/Trabalho agora é a consulta de sempre\. A que valia antes ficou na lista, como De sempre anterior/, () => p.click('#pj-sempre'));
    ok(await p.evaluate(() => pjIgual(mmPegar('modelos', 'trabalho')) && mmPegar('modelos', 'de-sempre-anterior').estilo === 'só minha' && $('pj-sempre').hidden), 'usar como a de sempre não perde a anterior');
    await p.fill('#pj-estilo', 'curta'); await fala(/Consulta de sempre salva/, () => p.click('#pj-salvar')); await p.waitForTimeout(300); ok((await mcp('ler_padrao')).estilo === 'curta' && await p.evaluate(() => pjLer().estilo === 'curta'), 'mudar a marcada muda a de sempre, aqui e no conector');
    await tela('modelos-jogo'); ok(await p.evaluate(() => /^Trabalho, a de sempre: /.test($('md-lista').firstChild.textContent)), 'a marcada aparece com o nome dela');
    await p.click('#md-lista button'); await p.click('#pj-apagar'); await p.click('#dlg-sim'); await p.waitForTimeout(200); ok(await p.evaluate(() => pjLer().estilo === 'curta' && /^A de sempre: /.test($('md-lista').firstChild.textContent)), 'apagar a marcada mantém a de sempre');

    // ---- recado pronto e livro
    await p.evaluate((id) => { csVendoQ = id; }, comSig.consulta_id); await tela('consulta');
    ok(await p.evaluate(() => !$('cc-mensagem-det').hidden && $('cc-mensagem').value === 'Oi, segue a leitura.'), 'o recado pronto aparece na consulta');
    const livro = await p.evaluate(() => { const c = csConsulente('c1'), m = csMontarArquivo(c, null, 'livro'); return m.sec.map((s) => s.data).filter(Boolean); });
    ok(livro.length >= 4 && livro.every((d, i) => !i || livro[i - 1] <= d), 'o livro traz tudo em ordem de data');

    // ---- cópia cifrada
    const cop = await p.evaluate(async (s) => {
      const c = await cifrarDiario(s), t = JSON.stringify(c), pergunta = perguntar; let n = 0;
      perguntar = async () => (n++ ? s : 'senha que não é');
      const aberto = JSON.parse(await abrirCifrado(t)); perguntar = pergunta;
      return { limpo: !/Inventad|ditado|escrevi aqui/.test(t), tentativas: n, c: aberto.consulentes.length, ag: Object.keys(aberto.memoria.agenda).length };
    }, 'uma senha bem comprida').catch((e) => ({ erro: String(e) }));
    ok(cop.limpo && cop.tentativas === 2 && cop.c === 2 && cop.ag >= 2, 'a cópia cifrada não mostra nada, avisa a senha errada e abre com a certa: ' + JSON.stringify(cop));

    // ---- nunca mandar, zerar
    await p.evaluate(() => { const c = csConsulente('c1'); c.semClaude = true; csSalvarC(); });
    await p.evaluate(() => mmSincronizar());
    ok((await mcp('agenda', { acao: 'listar' })).lembretes.every((l) => l.consulente_id !== 'c1'), 'lembrete de quem não vai ao Claude sai do servidor');
    await tela('aj-conector'); await p.click('#fn-diario'); await p.waitForTimeout(400);
    await tela('claude-fichas'); await p.click('#fc-memoria'); await p.waitForTimeout(700);
    ok(![...caixa().m.keys()].some((k) => /^[ev]:/.test(k)) && await p.evaluate(() => agPendentes().length === 2 && mmLista('modelos').length === 2), 'desmarcar o envio tira do servidor e deixa no app');
    const z = await mcp('zerar_tudo', {});
    ok(JSON.stringify(z).length > 10 && (await mcp('listar_funcoes')).desligadas.length === 7, 'antes de zerar, conta o que há');
    await fetch(base + '/api/cofre', { method: 'DELETE', headers: { Authorization: 'Bearer ' + chave } });
    ok((await mcp('listar_funcoes')).desligadas[0].id === 'diario', 'zerar não religa o que foi desligado');
    ok(!erros.length, 'nenhum erro de página' + (erros.length ? ': ' + erros : ''));
    console.log(feitos + ' conferências, todas passaram.');
  } finally { await nav.close(); srvC.close(); srvW.close(); fs.rmSync(tmp, { recursive: true, force: true }); }
})().catch((e) => { console.error('FALHOU: ' + (e && e.message || e)); process.exit(1); });
