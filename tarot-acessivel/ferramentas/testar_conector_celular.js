// Teste do computador usando o conector do celular: node tarot-acessivel/ferramentas/testar_conector_celular.js [pasta para as fotos]
// Dois aparelhos no Chromium (celular e computador), o vínculo entre eles por uma linha de mentira e o conector rodando no Node. Só dados inventados.
// Não substitui o teste na Cloudflare, no claude.ai, no aparelho nem no Ânima para Windows.
const path = require('path'), assert = require('assert');
const { chromium } = require('playwright');
const { montarConector, WEB } = require('./loja_de_teste.js');
const { servir, auditar } = require('../../_padroes/a11y/auditar.js');
let feitos = 0;
const ok = (c, nome, extra) => { assert(c, nome + (extra === undefined ? '' : ': ' + JSON.stringify(extra))); feitos++; console.log('ok: ' + nome); };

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
  const con = await montarConector(Guarda), srv = await servir(WEB), nav = await chromium.launch(), erros = [], linhas = [];
  const url = 'http://127.0.0.1:' + srv.address().port + '/index.html';
  try {
    /** Um aparelho: página própria, com o seu localStorage. */
    const aparelho = async (pc) => {
      const ctx = await nav.newContext({ viewport: { width: pc ? 900 : 400, height: 900 }, locale: 'pt-BR' }), p = await ctx.newPage();
      p.on('pageerror', (e) => erros.push((pc ? 'computador: ' : 'celular: ') + e));
      await p.route('**/meus/**', (r) => r.fulfill({ path: path.join(WEB, 'rws', 'm00.jpg'), contentType: 'image/jpeg' }));
      if (pc) await p.route('**/app.js', async (r) => { const x = await r.fetch(); await r.fulfill({ response: x, body: (await x.text()) + '\n;A.pc = true;' }); });
      await p.addInitScript(([c, noPc]) => {
        window.__servidorConector = c; window.__servidorMesa = 'http://127.0.0.1:9';
        if (localStorage.getItem('teste.semeado')) return;
        localStorage.setItem('teste.semeado', '1');
        const item = (id) => ({ id, tipo: 'iching', titulo: 'Hexagrama 1', pergunta: '', texto: 'O Criativo', data: 1700000000000, nota: '', recado: '' });
        const q = (id, pergunta) => ({ id, consulenteId: 'c1', data: 1700000000000, tema: '', pergunta, oraculos: ['iching'], nota: '', recado: '', proxima: '', v2: 1, encerrada: 1700000000000, itens: [item('i' + id)] });
        const carta = (n) => ({ id: 'k' + n, nome: 'Carta ' + n, descricao: '' });
        localStorage.setItem('teste.baralhos', JSON.stringify({ bmeu: { nome: noPc ? 'Versão do computador' : 'Baralho Inventado', criado: 1, prox: 4, cartas: [1, 2, 3].map(carta), fotos: { k1: { v: 1, w: 350, h: 600 } } } }));
        localStorage.setItem('tarot.consulentes', JSON.stringify([{ id: 'c1', nome: 'Íris Inventada', nasc: '', hora: '', lugar: '', notas: noPc ? 'nota do computador' : 'nota do celular', criado: 1 }].concat(noPc ? [] : [{ id: 'c2', nome: 'Noa Inventade', nasc: '', hora: '', lugar: '', notas: '', criado: 1 }])));
        localStorage.setItem('tarot.consultas', JSON.stringify([q('q1', 'Mudo de casa?')].concat(noPc ? [q('q2', 'Só no computador')] : [])));
      }, [con.base, pc]);
      await p.goto(url); await p.waitForTimeout(1200);
      await p.evaluate(() => { window.__falas = []; window.__tudo = []; const f = falar; falar = (t, u) => { window.__falas.push(t); window.__tudo.push(t); f(t, u); }; });
      const x = { p, em: (f, a) => p.evaluate(f, a) };
      x.tela = async (id) => { await p.evaluate((t) => { pilha.length = 0; pilha.push('inicio'); ir(t, true); }, id); await p.waitForTimeout(350); };
      x.fala = async (re, fazer) => {
        await p.evaluate(() => { window.__falas = []; }); await fazer();
        await p.waitForFunction((s) => window.__falas.some((t) => new RegExp(s).test(t)), re.source, { timeout: 15000 }).catch(async () => { throw new Error((pc ? 'computador' : 'celular') + ' não falou ' + re + '; falou: ' + JSON.stringify(await p.evaluate(() => window.__falas))); });
        return p.evaluate(() => window.__falas.join(' | '));
      };
      x.consulta = async (id) => { await p.evaluate((q) => { csVendoQ = q; }, id); await x.tela('consulta'); };
      x.senha = async (s) => { await p.click('#fc-senha'); await p.fill('#dlg-campo', s); await p.click('#dlg-sim'); };
      return x;
    };
    const cel = await aparelho(false), pc = await aparelho(true);
    const chave = await cel.em(() => cnChave()), chavePc = await pc.em(() => cnChave());
    const caixaDe = (k) => Object.values(con.caixas).find((c) => c.chave === k).st;
    const mcp = async (name, args) => {
      const r = (await (await fetch(con.base + '/mcp/' + chave, { method: 'POST', body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name, arguments: args || {} } }) })).json()).result, t = r.content[0].text;
      return r.isError ? { erro: t } : (() => { try { return JSON.parse(t); } catch (e) { return t; } })();
    };
    const pedir = async (name, args) => { const a = await mcp(name, args), codigo = a.codigo || (JSON.stringify(a).match(/"codigo":"([^"]+)"/) || [])[1]; return codigo ? mcp(name, Object.assign({}, args, { confirmar: codigo })) : a; };
    /** Tudo o que é do celular no servidor, menos a hora do último uso e o destravar. */
    const doCelular = () => JSON.stringify([...caixaDe(chave).m].filter(([k]) => !['uso', 'aberto'].includes(k) && !/^[crx]:pc[a-f0-9]{4}-/.test(k)).sort());
    const chaves = (re) => [...caixaDe(chave).m.keys()].filter((k) => re.test(k));

    // ---- cada um com o seu conector, já em uso
    const senha = 'lua pedra e rio', senhaPc = 'outra senha do computador';
    await cel.tela('claude-fichas');
    await cel.fala(/Senha criada/, () => cel.senha(senha));
    await cel.p.click('#fc-mandar'); await cel.fala(/2 fichas mandadas/, () => cel.p.click('#dlg-sim'));
    await cel.p.click('#fc-memoria'); await cel.fala(/Ligado/, () => cel.p.click('#dlg-sim'));
    await cel.p.click('#fc-retrato'); await cel.fala(/Ligado/, () => cel.p.click('#dlg-sim'));
    await cel.em(async () => {
      mmGravar('agenda', 'ag1', { texto: 'Lembrete do celular', data: '2030-01-01', hora: '', consulente_id: '', consulente: '', perfil: perfilId, feito: false });
      mmGravar('significados', 'rws.m00', { baralho: 'rws', carta: 'm00', nome: 'O Louco', sentido: 'do celular', invertida: '' });
      await mmSincronizar(); await cnMandarBaralho(acharBaralho('bmeu')); await fnMudar({ sorteio: false }, 'x'); await fnMudar({ sorteio: true }, 'x');
      guardar(PJ_CHAVE, { principal: { baralho: 'rws', tiragem: 'tres', quantidade: 0, invertidas: false }, apoio: null, estilo: 'do celular', sujo: true }); await pjSincronizar();
    });
    await cel.consulta('q1'); await cel.fala(/Consulta enviada/, () => cel.p.click('#cc-claude'));
    await pc.tela('claude-fichas'); await pc.fala(/Senha criada/, () => pc.senha(senhaPc));
    await pc.p.click('#fc-mandar'); await pc.fala(/1 ficha mandada/, () => pc.p.click('#dlg-sim'));
    ok(chaves(/^[khcbievo]:/).length >= 9 && caixaDe(chavePc).m.has('k:c1'), 'cada aparelho começa com o seu conector em uso');
    const donoPc = JSON.stringify([...caixaDe(chavePc).m].filter(([k]) => k !== 'uso'));

    // ---- o celular não tem a tela; o computador tem
    await cel.tela('claude'); await pc.tela('claude');
    ok(!(await cel.p.isVisible('#b-claude-celular')) && await pc.p.isVisible('#b-claude-celular'), 'a opção só aparece no computador');
    await pc.p.click('#b-claude-celular'); await pc.p.waitForTimeout(200);
    await pc.fala(/Primeiro ligue o celular/, () => pc.p.click('#cx-pedir'));

    // ---- o vínculo: as linhas passam sem cifra, como no Wi-Fi, e ficam guardadas para conferir
    for (const [de, para, nome] of [[cel, pc, 'cel'], [pc, cel, 'pc']]) {
      await de.p.exposeFunction('__linha', (l) => { linhas.push(nome + ' ' + l); return para.em((x) => { window.remotoChegou(x); }, l).catch(() => {}); });
      await de.em(() => { let fila = Promise.resolve(); A.remotoMandar = (l) => { fila = fila.then(() => window.__linha(l)); }; });
    }
    await cel.em(() => remotoEstado('ligou')); await pc.em(() => remotoEstado('ligou')); await pc.p.waitForFunction(() => PAR.ligado()); await cel.p.waitForFunction(() => PAR.ligado());
    await pc.tela('claude-celular');
    const numero = async () => {
      await pc.fala(/Confira no celular o número/, () => pc.p.click('#cx-pedir')); await cel.p.waitForSelector('#dialogo[open]');
      return [await pc.p.innerText('#cx-numero'), await cel.p.innerText('#dlg-texto')].map((t) => (t.match(/\d{3} \d{3}/) || [])[0]);
    };
    let n = await numero();
    ok(n[0] && n[0] === n[1], 'o mesmo número aparece no computador e na pergunta do celular');
    await pc.fala(/não permitiu/, () => cel.p.click('#dlg-nao'));
    ok(await pc.em(() => !cnCel()) && !linhas.some((l) => l.includes('entrega')), 'sem o sim no celular, nada é entregue');
    // alguém no meio que troque a chave do computador: o celular nota e nem pergunta
    const antesDoMeio = linhas.length;
    await cel.em(async () => { const falsa = await cxPublica(await cxPar()); await cxChegou({ passo: 'pede', id: 'x1', promessa: '0'.repeat(64) }); await cxChegou({ passo: 'abre', id: 'x1', pub: falsa }); });
    await cel.p.waitForTimeout(300);
    ok(!(await cel.p.isVisible('#dialogo')) && linhas.slice(antesDoMeio).some((l) => /"passo":"nao"/.test(l)), 'chave trocada no caminho é recusada');
    const antes = doCelular();
    n = await numero(); ok(n[0] === n[1], 'cada pedido confere outra vez');
    await pc.fala(/Pronto\. Este computador usa o conector do celular/, () => cel.p.click('#dlg-sim'));
    const k = await cel.em(() => fcCofre().k);
    ok(await pc.em((c) => cnChave() === c && !!fcCofre(), chave) && doCelular() === antes, 'ligado, e nada mudou no conector do celular');
    ok(!linhas.some((l) => l.includes(chave) || l.includes(k)), 'nem o endereço nem a chave das fichas passam às claras no vínculo');
    ok(await pc.em(() => document.activeElement.textContent) === 'Usar o conector do celular', 'o foco fica no título');

    // ---- segredo
    const vazou = async (x) => x.em(([c, kk]) => { const o = document.documentElement.outerHTML + [...document.querySelectorAll('input,textarea')].map((e) => e.value).join() + JSON.stringify(window.__tudo) + ajustesParaCopia() + [...document.querySelectorAll('.tela')].map((e) => e.textContent).join(); return o.includes(c) || o.includes(kk); }, [chave, k]);
    ok(!(await vazou(pc)) && !(await vazou(cel)), 'a chave não está na tela, na fala nem na cópia de segurança');
    await pc.tela('claude');
    ok(!(await pc.p.isVisible('#cf-claude-det')) && /conector do celular/.test(await pc.p.innerText('#tela-claude')), 'copiar e trocar o endereço somem, e a tela diz por quê');
    await pc.tela('claude-fichas');
    ok(!(await Promise.all(['#fc-senha', '#fc-mandar', '#fc-memoria', '#fc-retrato', '#fc-zerar', '#fc-tempo'].map((s) => pc.p.isVisible(s)))).some(Boolean) && await pc.p.isVisible('#fc-buscar') && await pc.p.isVisible('#fc-destravar'), 'em Fichas e consultas sobram destravar e buscar');
    await pc.em(() => { baralhoAberto = 'bmeu'; }); await pc.tela('baralho');
    ok(!(await pc.p.isVisible('#bd-claude')) && /só o celular manda baralhos/.test(await pc.em(() => $('bd-claude-exp').textContent)), 'baralho: sem botão, com o motivo');

    // ---- o que estragaria o celular é recusado
    const tentou = await pc.em(async () => {
      const r = {}, tenta = async (n, f) => { try { await f(); r[n] = 'passou'; } catch (e) { r[n] = e.message; } };
      for (const [m, c, corpo] of [['PUT', '/api/cofre', {}], ['DELETE', '/api/cofre'], ['POST', '/api/cofre/tempo', { k: fcCofre().k, minutos: 1440 }], ['PUT', '/api/ficha/c1', {}], ['DELETE', '/api/ficha/c1'], ['PUT', '/api/baralho/bmeu', {}], ['DELETE', '/api/baralho/bmeu'],
        ['DELETE', '/api/memoria'], ['PUT', '/api/memoria', {}], ['PUT', '/api/padrao', {}], ['PUT', '/api/funcoes', {}], ['PUT', '/api/retrato/p1', {}], ['DELETE', '/api/retrato'], ['PUT', '/api/loja', {}], ['DELETE', '/api/loja'], ['DELETE', '/api/consulta/q1'], ['PUT', '/api/consulta/q1', {}], ['DELETE', '/api/caixa/x'], ['DELETE', '/api/pedido/x']]) await tenta(m + ' ' + c, () => cnPedir(m, c, corpo));
      return Object.entries(r).filter(([, v]) => !v.includes('só se faz no celular')).map(([n]) => n);
    });
    ok(!tentou.length, 'a trava recusa tudo o que não é deste computador', tentou);
    await pc.em(async () => {
      fcGuardarOpc({ mandar: true }); await fcMandar(true); fcVez = gaVez = maisVez = 0;
      mmGravar('agenda', 'ag1', { texto: 'do computador', data: '2030-01-01', perfil: perfilId }); mmGravar('significados', 'rws.m00', { baralho: 'rws', carta: 'm00', nome: 'O Louco', sentido: 'do computador', invertida: '' }); mmGravar('significados', 'rws.m00', null);
      await mmSincronizar(); await gaSincronizar(); await lcSincronizar(); await cnLimparBaralhos();
      guardar(PJ_CHAVE, { principal: { baralho: 'rws', tiragem: '', quantidade: 1 }, apoio: null, estilo: 'do computador', sujo: true }); await pjSincronizar(); await fnMudar({ calcular: false }, 'x');
    });
    await pc.tela('inicio'); await pc.p.waitForTimeout(4500);
    ok(doCelular() === antes, 'mexer em fichas, agenda, significados, padrão e funções no computador não toca no celular');

    // ---- revisão: a mesma consulta nos dois, sem um atrapalhar o outro
    await pc.consulta('q1'); await pc.fala(/Consulta enviada/, () => pc.p.click('#cc-claude'));
    const la = chaves(/^c:pc/)[0], idPc = la.slice(2);
    ok(/^pc[a-f0-9]{4}-q1$/.test(idPc) && caixaDe(chave).m.has('c:q1') && caixaDe(chave).m.get(la).cif && doCelular() === antes, 'a consulta do computador vai à parte, cifrada, e a do celular fica');
    ok(/Destrancado/.test(await mcp('destrancar', { senha })), 'a senha do celular destranca');
    const lista = await mcp('listar_consultas');
    ok(lista.length === 2 && lista.find((x) => x.consulta_id === idPc).mandada_de === 'computador' && !lista.find((x) => x.consulta_id === 'q1').mandada_de, 'o Claude vê qual veio do computador');
    await mcp('revisar_consulta', { consulta_id: 'q1', recado: 'revisão do celular', pronta: true });
    await mcp('revisar_consulta', { consulta_id: idPc, recado: 'revisão do computador', itens: [{ id: 'iq1', recado: 'recado do resultado' }], pronta: true });
    await pc.fala(/Ainda|revisão do Claude entrou/, () => pc.p.click('#cc-claude-buscar'));
    ok(await pc.em(() => { const q = consultas.find((x) => x.id === 'q1'); return q.recado === 'revisão do computador' && q.itens[0].recado === 'recado do resultado'; }), 'a revisão pedida no computador entra no computador');
    ok(caixaDe(chave).m.has('r:q1'), 'a do celular continua esperando o celular');
    await cel.consulta('q1'); await cel.p.waitForTimeout(900);
    ok(await cel.em(() => consultas.find((x) => x.id === 'q1').recado) === 'revisão do celular', 'e entra no celular');

    // ---- consulta criada pelo Claude entra nos dois
    const nova = await mcp('criar_consulta', { consulente_id: 'c2', pergunta: 'Consulta da conversa', tiragens: [{ cartas: [{ id: 'm01' }, { id: 'm02' }] }] });
    const semFicha = await mcp('criar_consulta', { consulente: 'Lis Inventada', pergunta: 'Gente nova', tiragens: [{ quantidade: 1 }] });
    ok(nova.consulta_id && semFicha.consulta_id, 'o Claude cria duas consultas', [nova.erro, semFicha.erro]);
    const naCaixa = doCelular();
    await pc.tela('claude'); const f1 = await pc.fala(/2 consultas novas/, () => pc.p.click('#cl-buscar'));
    ok(/No celular, elas também entram/.test(f1) && doCelular() === naCaixa, 'o computador recebe, avisa, e não tira do celular');
    await pc.fala(/Nada novo/, () => pc.p.click('#cl-buscar'));
    await cel.tela('claude'); await cel.fala(/2 consultas novas/, () => cel.p.click('#cl-buscar'));
    const fichas = () => Promise.all([cel, pc].map((x) => x.em((ids) => ids.map((i) => { const q = consultas.filter((y) => y.id === i); return q.length + ' ' + q[0].consulenteId + ' ' + csNomeDe(q[0]) + ' ' + csItensDe(q[0]).length; }).join('; '), [nova.consulta_id, semFicha.consulta_id])));
    const iguais = await fichas();
    ok(iguais[0] === iguais[1] && /^1 c2 /.test(iguais[0]), 'a mesma consulta e a mesma ficha nos dois, uma vez em cada: a sincronia dos perfis não repete', iguais);

    // ---- fila: anotação, carta e mudança pedida, cada uma para o aparelho certo
    const encher = async (marca) => {
      for (const id of ['q1', idPc]) {
        const quem = id === 'q1' ? 'celular' : 'computador';
        assert(!(await mcp('anotar', { consulta_id: id, texto: 'anotação ' + marca + ' do ' + quem })).erro);
        const antesP = chaves(/^p:/).length, r = await pedir('editar_consulta', { consulta_id: id, recado: 'recado ' + marca + ' do ' + quem });
        assert(chaves(/^p:/).length === antesP + 1, JSON.stringify(r));
      }
    };
    const como = (x) => x.em(() => { const q = consultas.find((y) => y.id === 'q1'); return q.nota + ' / ' + q.recado; });
    const buscar = async (x, re) => { await x.tela('claude'); const f = x.fala(re, () => x.p.click('#cl-buscar')); const sim = (async () => { while (true) { await x.p.waitForTimeout(100); if (await x.p.isVisible('#dlg-sim').catch(() => false)) await x.p.click('#dlg-sim').catch(() => {}); if (await x.em(() => !fcOcupado)) return; } })(); const t = await f; await sim; return t; };
    await encher('um');
    ok(/esperam? o celular\. Busque lá/.test(await buscar(pc, /mudança feita/)), 'o computador diz o que espera o celular');
    ok(/um do computador.*um do computador/s.test(await como(pc)) && !/celular/.test((await como(pc)).split(' / ')[0]), 'aplica só o que é das consultas dele', await como(pc));
    ok(chaves(/^x:/).length === 1 && chaves(/^p:/).length === 1, 'e deixa o do celular na fila');
    await buscar(cel, /mudança feita/);
    ok(/um do celular.*um do celular/s.test(await como(cel)) && !chaves(/^[xp]:/).length, 'o celular recebe o que é dele', await como(cel));
    await encher('dois');
    ok(/computador que mandou a consulta/.test(await buscar(cel, /mudança feita/)) && chaves(/^x:/).length === 1 && chaves(/^p:/).length === 1, 'buscando antes, o celular não come o que é do computador');
    await buscar(pc, /mudança feita/);
    ok(/dois do computador/.test(await como(pc)) && !chaves(/^[xp]:/).length, 'e o computador recebe depois', await como(pc));

    // ---- apagar no computador
    const antesApagar = doCelular();
    await pc.em((id) => { csApagarConsulta(consultas.find((q) => q.id === id)); csApagarConsulta(consultas.find((q) => q.id === 'q1')); }, nova.consulta_id); await pc.p.waitForTimeout(500);
    ok(doCelular() === antesApagar && !chaves(/^c:pc/).length, 'apagar no computador tira só o que ele mandou; a consulta do Claude continua para o celular');

    // ---- senha trocada no celular
    await pc.consulta('q2'); await pc.fala(/Consulta enviada/, () => pc.p.click('#cc-claude'));
    await cel.tela('claude-fichas'); const senha2 = 'sol pedra e vento'; await cel.fala(/Senha trocada/, () => cel.senha(senha2));
    await mcp('destrancar', { senha: senha2 }); const id2 = chaves(/^c:pc/)[0].slice(2);
    ok(!(await mcp('revisar_consulta', { consulta_id: id2, recado: 'com a senha nova', pronta: true })).erro, 'trocar a senha no celular guarda também a consulta do computador');
    await pc.tela('claude'); await pc.fala(/a senha das fichas mudou no celular/, () => pc.p.click('#cl-buscar'));
    await pc.consulta('q2'); await pc.fala(/falta a senha das fichas/, () => pc.p.click('#cc-claude'));
    await pc.tela('claude-celular'); ok(await pc.p.isVisible('#cx-senha2'), 'a tela pede a senha nova');
    await pc.p.fill('#cx-senha2', 'uma errada'); await pc.fala(/A senha não é essa/, () => pc.p.click('#cx-guardar'));
    const antesSenha = doCelular(); await pc.p.fill('#cx-senha2', senha2); await pc.fala(/Senha conferida/, () => pc.p.click('#cx-guardar'));
    ok(doCelular() === antesSenha && (await caixaDe(chave).get('cofre')).erros === 0, 'conferir a senha não muda nem bloqueia o cofre');
    await pc.consulta('q2'); await pc.p.waitForTimeout(900);
    ok(await pc.em(() => consultas.find((x) => x.id === 'q2').recado) === 'com a senha nova', 'com a senha nova, a revisão entra');
    const tempo = (await caixaDe(chave).get('cofre')).tempo;
    await pc.tela('claude-fichas'); await pc.fala(/Destravado até/, () => pc.p.click('#fc-destravar')); await pc.p.waitForTimeout(300); await pc.fala(/Trancado/, () => pc.p.click('#fc-trancar'));
    ok((await caixaDe(chave).get('cofre')).tempo === tempo, 'destravar pelo computador usa o tempo do celular, sem trocar');

    // ---- telas
    for (const [t, x] of [['claude-celular', pc], ['claude', pc], ['claude-fichas', pc], ['aj-conector', pc]]) {
      await x.tela(t);
      const a = await x.p.evaluate('(() => {' + auditar.toString() + ';return auditar("tela-" + telaAtual); })()'); ok(!a.falhas.length, 'acessível, ligado: ' + t, a.falhas);
      if (process.argv[2]) await x.p.screenshot({ path: path.join(process.argv[2], 'ligado-' + t + '.jpg'), type: 'jpeg', quality: 70, fullPage: true });
    }

    // ---- voltar ao conector próprio
    await pc.tela('claude-celular'); await pc.p.click('#cx-voltar'); await pc.fala(/Voltei ao conector deste computador/, () => pc.p.click('#dlg-sim'));
    ok(!chaves(/^[cr]:pc/).length && doCelular() === antesSenha, 'ao voltar, sai do celular só o que era do computador');
    ok(await pc.em((c) => cnChave() === c && !!fcCofre() && !!guardado(FC_FORAM, {}).c1 && !localStorage.getItem('anima.conectorCelular'), chavePc), 'o conector do computador volta como estava');
    ok(JSON.stringify([...caixaDe(chavePc).m].filter(([x]) => !['uso', 'funcoes'].includes(x))) === donoPc, 'e nada do que ele tinha no servidor mudou');
    await pc.tela('claude-fichas'); ok(await pc.p.isVisible('#fc-zerar') && await pc.p.isVisible('#fc-senha'), 'as opções dele voltam à tela');

    // ---- colando o endereço
    await pc.tela('claude-celular');
    const colar = async (e, s, re) => { await pc.p.fill('#cx-endereco', e); await pc.p.fill('#cx-senha', s); return pc.fala(re, () => pc.p.click('#cx-ligar')); };
    await colar('https://exemplo.com/mcp/' + chave, '', /não é o endereço de um conector/);
    ok(await pc.p.inputValue('#cx-endereco') === '', 'endereço de outro lugar é recusado, e o campo se esvazia');
    await colar(con.base + '/mcp/' + chavePc, '', /conector deste computador/);
    await colar(con.base + '/mcp/' + chave, '', /Escreva a senha aqui também/);
    await colar(con.base + '/mcp/' + chave, 'errada demais', /A senha não é essa/);
    ok(await pc.em(() => !cnCel()), 'sem a senha certa, não liga');
    const a = await pc.p.evaluate('(() => {' + auditar.toString() + ';return auditar("tela-" + telaAtual); })()'); ok(!a.falhas.length, 'acessível, sem ligar', a.falhas);
    if (process.argv[2]) await pc.p.screenshot({ path: path.join(process.argv[2], 'sem-ligar.jpg'), type: 'jpeg', quality: 70, fullPage: true });
    await colar(con.base + '/mcp/' + chave, senha2, /Pronto\. Este computador usa/);
    ok(await pc.p.inputValue('#cx-endereco') === '' && await pc.p.inputValue('#cx-senha') === '' && !(await vazou(pc)), 'ligado pelo endereço, e os campos se esvaziam');
    await pc.consulta('q2'); await pc.fala(/Consulta enviada/, () => pc.p.click('#cc-claude'));

    // ---- zerado pelo celular
    await cel.tela('claude-fichas'); await cel.p.click('#fc-zerar'); await cel.fala(/Zerado/, () => cel.p.click('#dlg-sim'));
    await pc.tela('claude'); await pc.fala(/está sem senha/, () => pc.p.click('#cl-buscar'));
    ok(await pc.em(() => !fcCofre() && !Object.keys(cnEnviadas()).length && !!cnCel() && !!guardado(FC_COFRE, null)), 'zerado pelo celular, o computador esquece o que tinha lá, e o conector próprio fica inteiro');
    await pc.p.reload(); await pc.p.waitForTimeout(1200);
    ok(await pc.em((c) => cnChave() === c && fcOpc().mandar && $('fc-zerar').closest('[data-cel-sem]').hidden, chave), 'ao abrir de novo, continua ligado e travado');
    ok(!erros.length, 'nenhum erro de página', erros);
    console.log(feitos + ' conferências, todas passaram.');
  } finally { await nav.close(); srv.close(); con.fechar(); }
})().catch((e) => { console.error('FALHOU: ' + (e && e.stack || e)); process.exit(1); });
