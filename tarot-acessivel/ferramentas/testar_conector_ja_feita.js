// Teste de duas coisas das caixas: node tarot-acessivel/ferramentas/testar_conector_ja_feita.js
//   Consulta já feita (ja_feita, em criar_consulta): entra como foi, nada é sorteado nem completado, e vira consulta de verdade na ficha.
//   Todas as fichas autorizadas, nas caixas da Muse e do ChatGPT: desligada de fábrica, vale para as novas, e uma ficha pode ficar de fora.
// App no Chromium e conector no Node, só com dados inventados. Não substitui o teste na Cloudflare, na Muse, no ChatGPT nem no aparelho.
const assert = require('assert'), { chromium } = require('playwright');
const { montar, montarConector, WEB } = require('./loja_de_teste.js'), { servir, auditar } = require('../../_padroes/a11y/auditar.js');
let feitos = 0; const ok = (c, nome, extra) => { assert(c, nome + (extra === undefined ? '' : ': ' + JSON.stringify(extra))); feitos++; console.log('ok: ' + nome); };
(async () => {
  const t = await montar(), con = await montarConector(t.guarda.constructor, t.atender), srv = await servir(WEB), nav = await chromium.launch();
  try {
    const p = await nav.newPage({ viewport: { width: 400, height: 900 }, locale: 'pt-BR' }), erros = []; p.on('pageerror', (e) => erros.push(String(e)));
    await p.addInitScript(([l, c]) => {
      window.__servidorLoja = l; window.__servidorConector = c; if (localStorage.getItem('teste.semeado')) return; localStorage.setItem('teste.semeado', '1');
      const f = (id, nome, mais) => Object.assign({ id, nome, nasc: '1990-03-25', hora: '', lugar: '', notas: 'Veio com Noa Inventade.', criado: 1 }, mais);
      localStorage.setItem('tarot.cfg', JSON.stringify({ oraculista: 'Lia Leitora' }));
      localStorage.setItem('tarot.consulentes', JSON.stringify([f('c1', 'Íris Inventada'), f('c2', 'Noa Inventade'), f('c3', 'Cliente Fictício'), f('c9', 'Rui Fulano', { semClaude: true })]));
      localStorage.setItem('anima.lojaFichas', JSON.stringify({ k1: { perfil: 'p1', ficha: 'c3' } }));
    }, [t.base, con.base]);
    await p.goto('http://127.0.0.1:' + srv.address().port + '/index.html'); await p.waitForTimeout(1200); await p.evaluate(() => { window.__falas = []; const f = falar; falar = (x, u) => { window.__falas.push(x); f(x, u); }; A.copiarTexto = (x) => { window.__copiado = x; return true; }; });
    const em = (f, a) => p.evaluate(f, a), fala = async (re, fazer) => { await em(() => { window.__falas = []; }); await fazer(); await p.waitForFunction((s) => window.__falas.some((x) => new RegExp(s).test(x)), re.source, { timeout: 15000 }).catch(async () => { throw new Error('não falou ' + re + ': ' + JSON.stringify(await em(() => window.__falas))); }); };
    const tela = async (id) => { await em((x) => { pilha.length = 0; pilha.push('inicio'); ir(x, true); }, id); await p.waitForTimeout(400); }, sim = async (v) => { await p.waitForSelector('#dialogo[open]'); const d = await p.innerText('#dlg-texto'); if (v !== undefined) await p.fill('#dlg-campo', v); await p.click('#dlg-sim'); return d; };
    const nao = async () => { await p.waitForSelector('#dialogo[open]'); await p.click('#dlg-nao'); await p.waitForTimeout(200); };
    const a11y = async (n) => { const x = await em('(() => {' + auditar.toString() + ';return auditar("tela-" + telaAtual); })()'); ok(!x.falhas.length, 'acessível: ' + n, x.falhas); };
    const ficha = async (id) => { await em((x) => { csVendoC = x; }, id); await tela('consulente'); await em(() => { document.getElementById('cn-mais-det-corpo').hidden = false; }); };
    const rpc = async (u, chave, name, args) => { const j = await (await fetch(u, { method: 'POST', headers: chave ? { Authorization: 'Bearer ' + chave } : {}, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name, arguments: args || {} } }) })).json(), c = j.result.content[0].text; if (j.result.isError) return { erro: c }; try { return JSON.parse(c); } catch (e) { return c; } };

    // ================= Todas as fichas autorizadas, na Muse e no ChatGPT
    const caixas = {};
    for (const [px, telaDela, marca, nome, empresa, api, senha] of [['mu', 'muse', '#cn-muse', 'a Muse', 'Meta', 'mu', 'mar vento e folha'], ['gp', 'gpt', '#cn-gpt', 'o ChatGPT', 'OpenAI', 'gp', 'sal areia e concha']]) {
      const cfg = () => em((a) => (a === 'mu' ? muCfg() : gpCfg()), api), foram = async () => Object.keys((await cfg()).fichas).sort().join(), troca = () => em((a) => (a === 'mu' ? muSincronizar() : gpSincronizar()).then(() => 1), api);
      await tela(telaDela); await fala(/Caixa criada/, async () => { await p.click('#' + px + '-criar'); await sim(); });
      ok(!(await p.isChecked('#' + px + '-todas')) && !(await cfg()).todas, nome + ': desligada de fábrica');
      await fala(/Senha .* criada/, async () => { await p.click('#' + px + '-senha'); await sim(senha); });
      await fala(/0 fichas autorizadas/, async () => { await p.click('#' + px + '-mandar'); await sim(); }); ok(await foram() === '', nome + ': sem ela nem marca, nenhuma ficha vai');
      await p.click('#' + px + '-todas'); await nao(); ok(!(await p.isChecked('#' + px + '-todas')) && !(await cfg()).todas, nome + ': o não deixa desligada');
      let d; await fala(/Todas autorizadas: \d fichas neste perfil\. Já foram/, async () => { await p.click('#' + px + '-todas'); d = await sim(); }); ok(/Os nomes e os dados dos consulentes/.test(d) && new RegExp('vão para a ' + empresa + ', a empresa dona').test(d) && /consulentes da loja/.test(d), nome + ': a confirmação diz para onde vão os dados', d);
      ok(await foram() === (px === 'mu' ? 'c1,c2' : 'c1,c2,nmu'), nome + ': vão todas, menos Nunca mandar e o cliente da loja sem aceite', await foram()); ok(/De fora neste perfil: Cliente Fictício, Rui Fulano\./.test(await p.innerText('#' + px + '-todas-fora')), nome + ': a tela diz quem ficou de fora'); await a11y(nome + ', com todas ligada');
      await em((x) => { consulentes.push({ id: x, nome: 'Nova Pessoa ' + x, nasc: '', hora: '', lugar: '', notas: '', criado: 2 }); csSalvarC(); }, 'n' + px); await troca(); ok((await foram()).includes('n' + px), nome + ': a ficha nova vai sozinha'); await ficha('n' + px); ok(await p.isChecked(marca), nome + ': e aparece marcada');
      await ficha('c2'); await fala(/Autorização tirada.*mesmo com Todas/, () => p.click(marca)); await troca(); await tela('inicio'); ok(!(await foram()).includes('c2'), nome + ': a desmarcada sai e não volta');
      await ficha('c2'); await fala(/Autorizada\. A ficha já está/, () => p.click(marca)); ok((await foram()).includes('c2') && !(await p.isVisible('#dialogo[open]')), nome + ': marcar de novo não pergunta outra vez'); await fala(/Autorização tirada/, () => p.click(marca));
      await ficha('c9'); await fala(/Nunca mandar esta ficha/, () => p.click(marca)); ok(!(await foram()).includes('c9'), nome + ': Nunca mandar vale mais');
      // Nunca mandar tira; desfazer devolve, sem ficar presa
      await em(async () => { csConsulente('c1').semClaude = true; csSalvarC(); }); await troca(); ok(!(await foram()).includes('c1'), nome + ': posta em Nunca mandar por outro caminho, sai'); await em(async () => { delete csConsulente('c1').semClaude; csSalvarC(); }); await troca(); ok((await foram()).includes('c1'), nome + ': tirada de Nunca mandar, volta');
      // a loja saiu do aparelho: quem não aceitou continua de fora
      const lig = await em(() => { const v = localStorage.getItem('anima.lojaFichas'); localStorage.removeItem('anima.lojaFichas'); return v; }); await troca(); ok(!(await foram()).includes('c3'), nome + ': sem a loja no aparelho, o cliente sem aceite segue de fora'); await em((v) => localStorage.setItem('anima.lojaFichas', v), lig);
      if (px === 'mu') {
        const aceite = async (n) => { await em((v) => { lj.dados = Object.assign({ pedidos: [], config: {} }, lj.dados, { clientes: [{ id: 'k1', privacidade: v }] }); }, n); await em(() => muAnotarAceite()); return em(() => muAutorizada(csConsulente('c3'))); };
        ok(!(await aceite(4)) && await aceite(5), 'a Muse: o cliente da loja entra quando aceita o texto que fala dela'); await em(() => { lj.dados = null; }); ok(await em(() => muAutorizada(csConsulente('c3'))), 'e o aceite vale sem internet');
      } else ok(!(await em(() => { lj.dados = { clientes: [{ id: 'k1', privacidade: 9 }] }; const r = gpAutorizada(csConsulente('c3')); lj.dados = null; return r; })), 'o ChatGPT: cliente da loja nunca vai por Todas');
      // juntar: se uma das duas estava de fora, a que fica fica de fora
      const j = await em((a) => { const c = (id) => ({ id, nome: id }), M = a === 'mu' ? muMudar : gpMudar, J = a === 'mu' ? muJuntou : gpJuntou, C = a === 'mu' ? muCfg : gpCfg, antes = C(); M((x) => { x.fora.y1 = true; }); J(c('y2'), c('y1')); const r = !!C().fora.y2 && !C().fora.y1; J(c('z2'), c('z1')); const s = !C().fora.z2; M((x) => { Object.assign(x, antes); }); return [r, s]; }, api); ok(j[0] && j[1], nome + ': juntar respeita quem estava de fora', j);
      if (px === 'mu') { caixas.muse = await em(() => muChaveDela()); ok(!(await em(() => gpCfg().todas)), 'ligar na Muse não liga no ChatGPT'); } else { caixas.gpt = con.base + '/gpt/mcp/' + await em(() => gpChaveDela()); }
      // desligar volta às marcadas uma a uma
      if (px === 'gp') { await em(() => { gpMudar((x) => { x.aut.c1 = 1; }); }); await tela('gpt'); await fala(/Desligado\. 1 ficha continua autorizada/, async () => { await p.click('#gp-todas'); await sim(); }); ok(await foram() === 'c1', 'o ChatGPT: desligada, ficam só as marcadas uma a uma', await foram()); }
    }
    ok(!/"todas"/.test(await em(() => ajustesParaCopia())), 'nada disso entra na cópia de segurança');

    // ================= consulta já feita
    await tela('muse-funcoes'); await fala(/Liguei todas/, () => p.click('#mf-ligar')); await tela('muse'); await fala(/Destravado/, () => p.click('#mu-destravar'));
    const muse = (n, a) => rpc(con.base + '/muse/mcp', caixas.muse, n, a), caixaM = Object.values(con.caixas).find((c) => c.chave === caixas.muse), esperam = () => [...caixaM.st.m.keys()].filter((k) => k.startsWith('n:')).length;
    const feita = (mais) => Object.assign({ ja_feita: true, consulente_id: 'c1', data_hora: '2025-02-03 19:30', pergunta: 'Como foi?', recado: 'A leitura entregue.', tiragens: [{ baralho: 'rws', titulo: 'Três tempos', papeis: ['Passado', 'Presente', 'Futuro'], recado: 'Desta tiragem.', cartas: [{ id: 'm00' }, { id: 'm13', invertida: true }, { id: 'c02' }] }] }, mais), so = (x) => feita({ tiragens: [Object.assign({ baralho: 'rws', cartas: [{ id: 'm00' }] }, x)] });
    const recusas = [
      ['sem data', feita({ data_hora: undefined }), /precisa da data/], ['data que não chegou', feita({ data_hora: '2090-01-01' }), /ainda não chegou/], ['sem tiragens', feita({ tiragens: [] }), /precisa de tiragens/],
      ['sem cartas', so({ cartas: undefined, quantidade: 3 }), /faltam as cartas/], ['cartas vazias', so({ cartas: [], quantidade: 3 }), /./], ['cartas a menos', so({ quantidade: 3 }), /quantidade é 3, mas vieram 1/], ['sem baralho', so({ baralho: undefined }), /falta o baralho/],
      ['tiragem que não bate', so({ tiragem: 'celta' }), /não tem 1 cartas/], ['carta que não existe', so({ cartas: [{ id: 'A Carta Inventada' }] }), /Carta desconhecida: A Carta Inventada/], ['carta de outro baralho', so({ baralho: 'lenormand', cartas: [{ id: 'm00' }] }), /Carta desconhecida/],
      ['carta repetida', so({ cartas: [{ id: 'm00' }, { id: 'O Louco' }] }), /repetida.*O Louco/], ['papéis a menos', so({ papeis: ['a', 'b'] }), /papeis precisa ter 1/], ['método europeu trocado', so({ tiragem: 'europeu', cartas: [{ id: 'c02' }, { id: 'm00' }] }), /método europeu/],
      ['oráculo sorteado', feita({ oraculos: [{ oraculo: 'iching' }] }), /sorteados aqui/], ['modelo', feita({ modelo: 'x' }), /não vai modelo/], ['pessoa sem ficha', feita({ consulente_id: undefined, consulente: 'Ninguém Daqui' }), /Todas as fichas autorizadas na tela da Muse/], ['quem está de fora', feita({ consulente_id: 'c2' }), /Não achei essa ficha/]
    ];
    for (const [nome, a, re] of recusas) { const r = await muse('criar_consulta', a); ok(r.erro && re.test(r.erro), 'recusa: ' + nome, r.erro || r); } ok(!esperam(), 'e nada do que foi recusado ficou guardado');
    const semInv = await muse('criar_consulta', so({ baralho: 'runas', cartas: [{ id: await em(() => RUNAS_ELDER.find((x) => x[3])[0]), invertida: true }] })); ok(/não inverte/.test(semInv.erro || ''), 'recusa: runa que não inverte', semInv);
    let r = await muse('criar_consulta', feita()); ok(r.ja_feita && r.data === '2025-02-03 19:30' && /sem sortear nada/.test(r.proximo_passo) && /Buscar da Muse/.test(r.proximo_passo) && !/Falta a leitura/.test(r.proximo_passo), 'registra', r);
    ok(JSON.stringify(r.resultados[0].cartas.map((c) => [c.id, c.papel, c.invertida])) === '[["m00","Passado",false],["m13","Presente",true],["c02","Futuro",false]]', 'as cartas voltam iguais, por posição'); ok(/já está registrada/.test((await muse('criar_consulta', feita())).erro) && esperam() === 1, 'mandada duas vezes, a segunda é recusada');
    // nove em sequência: duas à parte e sete na fila, uma delas errada
    const caso = (i) => feita({ data_hora: '2025-03-' + String(10 + i), pergunta: 'Caso ' + i, tiragens: [{ baralho: 'rws', tiragem: 'celta', cartas: Array.from({ length: 10 }, (_, x) => ({ id: 'm' + String((x + i) % 22).padStart(2, '0') })) }, { baralho: 'lenormand', apoio: true, cartas: [{ id: 'l0' + i }] }] });
    r = await muse('criar_consulta', caso(1)); assert(!r.erro, r.erro); r = await muse('criar_consulta', caso(2)); assert(!r.erro, r.erro); const errada = caso(5); errada.tiragens[0].cartas.pop();
    r = await muse('criar_fila', { atendimentos: [3, 4, 5, 6, 7, 8, 9].map((i) => (i === 5 ? errada : caso(i))) }); ok(r.criadas.length === 6 && r.falharam.length === 1 && r.falharam[0].ordem === 3 && /não tem 9 cartas/.test(r.falharam[0].motivo), 'na fila, a errada é dita e o resto entra', r.falharam); r = await muse('criar_fila', { atendimentos: [caso(5)] }); ok(r.criadas.length === 1 && esperam() === 10, 'e só ela é mandada de novo');
    await tela('muse'); await fala(/10 consultas novas/, async () => { await p.click('#mu-buscar'); await sim(); });
    const q = await em(() => consultas.filter((x) => x.consulenteId === 'c1').map((x) => ({ pergunta: x.pergunta, recado: x.recado, dia: new Date(x.data).toLocaleDateString('pt-BR'), h: historico.filter((y) => y.consultaId === x.id).map((y) => ({ b: y.baralhoId, r: y.recado, c: y.cartas.map((z) => [z.id, z.nome, !!z.inv]), papeis: y.tiragem.pos.map((z) => z.papel) })) })));
    ok(q.length === 10 && q.filter((x) => /^Caso/.test(x.pergunta)).every((x) => x.h.length === 2 && x.recado === 'A leitura entregue.'), 'as dez entram na ficha, com as duas tiragens e a leitura'); const u = q.find((x) => x.pergunta === 'Como foi?');
    ok(u.dia === '03/02/2025' && u.h[0].r === 'Desta tiragem.' && JSON.stringify(u.h[0].c.map((c) => [c[0], c[2]])) === '[["m00",false],["m13",true],["c02",false]]' && u.h[0].papeis.join() === 'Passado,Presente,Futuro', 'com a data, as cartas, as posições e a invertida certas', u);
    const c5 = q.find((x) => x.pergunta === 'Caso 5'); ok(c5.dia === '15/03/2025' && JSON.stringify(c5.h.find((x) => x.b === 'rws').c.map((c) => c[0])) === JSON.stringify(caso(5).tiragens[0].cartas.map((c) => c.id)), 'e cada caso com as cartas dele');
    await ficha('c1'); { const l = await p.innerText('#cn-consultas'); ok(l.includes('15 de março de 2025') || l.includes('15/03/2025'), 'aparecem na ficha', l.slice(0, 400)); }
    await tela('gpt-funcoes'); await fala(/Liguei todas/, () => p.click('#gf-ligar')); await tela('gpt'); await fala(/Destravado/, () => p.click('#gp-destravar')); r = await rpc(caixas.gpt, '', 'criar_consulta', feita()); ok(r.ja_feita && /Buscar do ChatGPT/.test(r.proximo_passo), 'o ChatGPT usa o mesmo caminho', r);
    r = await muse('criar_consulta', feita({ ja_feita: undefined, data_hora: undefined, tiragens: [{ baralho: 'rws', quantidade: 3 }] })); ok(!r.erro && !r.ja_feita && r.resultados[0].cartas.length === 3, 'sem ja_feita, segue sorteando');
    ok(!erros.length, 'nenhum erro', erros); console.log('\n' + feitos + ' conferências, todas certas.');
  } finally { await nav.close(); srv.close(); srv.closeAllConnections(); con.fechar(); t.fechar(); }
})().catch((e) => { console.log('FALHOU: ' + (e.stack || e)); process.exit(1); });
