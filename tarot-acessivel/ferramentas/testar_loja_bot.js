// Teste do bot e dos extras da loja (comandos, pergunta em áudio, férias, limite, fecho, boas-vindas, depoimento, cupom, indicação): node tarot-acessivel/ferramentas/testar_loja_bot.js [pasta para as fotos]
// Servidor e Telegram de mentira, página no Chromium, dados inventados. Não substitui a Cloudflare, o Telegram nem o aparelho.
const assert = require('assert'), path = require('path');
const { chromium } = require('playwright');
const { montar } = require('./loja_de_teste.js');
const { auditar } = require('../../_padroes/a11y/auditar.js');
let feitos = 0;
const ok = (c, nome, extra) => { assert(c, nome + (extra === undefined ? '' : ': ' + JSON.stringify(extra))); feitos++; console.log('ok: ' + nome); };
const DONO = 501, DIA = 864e5, ANA = 888, FORA = 666;

(async () => {
  const t = await montar(), { selo, chamar, tg, guarda } = t, nav = await chromium.launch();
  const chave = selo.seloSorte(32), par = await selo.seloPar(), dono = (m, c, b) => chamar(m, '/api/dono' + c, b, chave), agir = (o) => dono('POST', '/acao', o);
  const diz = async (x, quem) => t.falas(await t.escrever(quem || DONO, x), quem || DONO), botao = (l, re) => { const b = t.botoes(l).find((x) => re.test(x.text)); assert(b, 'falta o botão ' + re + ' em ' + JSON.stringify(t.botoes(l))); return b.callback_data; };
  const confirma = async (x) => { const l = await t.escrever(DONO, x); return t.tocar(DONO, botao(l, /^Confirmar$/), 'pergunta'); };
  try {
    await dono('POST', '/ativar', { prova: t.sha('anima-loja:' + t.TOKEN), pub: par.pub });
    await dono('PUT', '/config', { pix: { chave: 'teste@exemplo.com', tipo: 'email' } });
    let av = await t.escrever(DONO, (await dono('POST', '/codigo')).comando);
    ok(av.some((c) => c.metodo === 'setMyCommands' && c.scope.chat_id === DONO && c.commands.length <= 100 && c.commands.every((x) => /^[a-z0-9_]{1,32}$/.test(x.command) && x.description.length <= 256)), 'o menu do bot fica só na conversa de quem atende');
    const cfg = async () => (await dono('GET', '')).config, cad = async (nome, mais, ip) => { const c = await selo.seloCliente(nome, '', par.pub), r = await chamar('POST', '/api/cadastro', Object.assign({ aceite: 5 }, c.corpo, mais), null, ip ? { 'cf-connecting-ip': ip } : {}); assert(r.status === 200, JSON.stringify(r)); const id = (await dono('GET', '')).clientes.find((x) => x.nome === nome).id; return Object.assign(c, { id, auth: c.corpo.auth, eu: () => chamar('GET', '/api/eu', null, c.corpo.auth) }); };
    const a = await cad('Ana Inventada', null, '10.0.0.1'), b = await cad('Ana Exemplo', null, '10.0.0.2');
    const saldo = async (c) => (await c.eu()).saldo;

    // ---- comandos
    ok(/pendentes/.test(await diz('ajuda')) && /pendentes/.test(await diz('/ajuda@bot_inventado')) && (await diz('ajuda')).length < 4096, 'ajuda, com e sem barra');
    ok(/Não entendi/.test(await diz('constructor')) && /Não entendi/.test(await diz('blablá')), 'o que não existe é explicado');
    av = await t.escrever(DONO, 'cortesia Ana Inventada 100 de presente'); ok(/Dar 100 créditos a Ana Inventada/.test(t.falas(av)) && (await saldo(a)).disponivel === 0, 'cortesia só depois de confirmar');
    const sim = botao(av, /^Confirmar$/); await t.tocar(DONO, sim); av = await t.tocar(DONO, sim); await t.tocar(FORA, sim);
    ok((await saldo(a)).disponivel === 100 && /já foi usada/.test(JSON.stringify(av)), 'confirmar duas vezes não dá em dobro');
    av = await t.escrever(DONO, 'cortesia Ana Inventada 7'); const nao = botao(av, /^Cancelar$/); await t.tocar(DONO, nao); await t.tocar(DONO, nao.replace('nao', 'sim')); ok((await saldo(a)).disponivel === 100, 'cancelar vale mesmo se tocar em confirmar depois');
    av = await t.escrever(DONO, 'saldo de Ana'); ok(t.botoes(av).filter((x) => x.callback_data.startsWith('esc:')).length === 2, 'duas pessoas com o mesmo nome: pergunta qual');
    av = await t.tocar(DONO, 'esc:' + a.id); ok(/Ana Inventada: 100 créditos/.test(t.falas(av)), 'e mostra a escolhida');
    ok(/Não achei ninguém/.test(await diz('saldo Zuleica')) && /mais 100, de presente/.test(await diz('extrato ana inventada')), 'extrato e nome que não existe');
    await confirma('ajuste ana inventada -10 engano'); ok((await saldo(a)).disponivel === 90, 'ajuste tira');
    av = await confirma('ajuste ana inventada -500'); ok(/negativo|só tem|menos/.test(t.falas(av) + JSON.stringify(av)) && (await saldo(a)).disponivel === 90, 'ajuste não deixa negativo');
    await confirma('pacote Pacote da lua | 60 | R$ 1.055,50'); ok((await cfg()).pacotes.some((p) => p.nome === 'Pacote da lua' && p.creditos === 60 && p.valor === 105550), 'criar pacote');
    await confirma('pacote pacote da lua | 60 | 55'); ok((await cfg()).pacotes.filter((p) => /lua/.test(p.nome)).length === 1 && (await cfg()).pacotes.find((p) => /lua/.test(p.nome)).valor === 5500, 'mudar pacote não cria outro');
    ok(/reais/.test(await diz('pacote Lua | 10 | dez')) && /Escreva assim/.test(await diz('pacote lua')), 'pacote mal escrito é explicado');
    await confirma('apagar pacote lua'); ok(!(await cfg()).pacotes.some((p) => /lua/.test(p.nome)), 'apagar pacote');
    await confirma('preço da sinastria para 85 créditos'); ok((await cfg()).servicos.find((s) => s.id === 'sinastria').preco === 85, 'mudar preço');
    await diz('desligar serviço sinastria'); ok(!(await cfg()).servicos.find((s) => s.id === 'sinastria').ativo, 'desligar serviço'); await diz('ligar sinastria');
    await confirma('serviço Mesa de teste | 0 | Um brinde'); ok((await cfg()).servicos.some((s) => s.nome === 'Mesa de teste' && s.preco === 0 && s.desc === 'Um brinde'), 'criar serviço');
    await confirma('texto regras Só perguntas\nsuas.'); await diz('prazo 48'); ok((await cfg()).regras === 'Só perguntas\nsuas.' && (await cfg()).prazo === 48, 'textos e prazo');
    ok(/2 consulentes/.test(await diz('clientes')) && /http.*\/$/m.test(await diz('loja')) && /Nada pendente/.test(await diz('pendentes')), 'clientes, link e pendentes');
    await diz('bloquear ana exemplo'); av = await confirma('bloquear ana exemplo'); ok((await b.eu()).bloqueado, 'bloquear'); await diz('liberar ana exemplo'); ok(!(await b.eu()).bloqueado, 'liberar');
    const cfAntes = [...guarda.m.keys()].filter((k) => k.startsWith('cf:')).length; await diz('cortesia ana inventada 999', FORA); ok([...guarda.m.keys()].filter((k) => k.startsWith('cf:')).length === cfAntes && !t.falas(await t.escrever(FORA, 'clientes')).includes('Ana'), 'conta de fora não comanda nada');

    // ---- férias e limite do dia
    const emUma = new Date(t.loja.agora() + 7 * DIA), dd = new Intl.DateTimeFormat('pt-BR', { timeZone: 'America/Sao_Paulo', day: '2-digit', month: '2-digit', year: 'numeric' }).format(emUma);
    ok(/abre sozinha/.test(await diz('férias ' + dd + ' Descanso.')) && /depois de hoje/.test(await diz('férias 01/01/2020')) && /data/.test(await diz('férias amanhã')), 'férias com data de volta');
    let pub = await chamar('GET', '/api/loja'); ok(pub.pausada && pub.avisoPausa === 'Descanso. Volta em ' + dd + '.', 'a página diz quando volta', pub.avisoPausa);
    const pedir = async (c, servico, mais) => { const id = selo.seloSorte(6), eu = await c.eu(), s = eu.loja.servicos.find((x) => x.id === servico); return Object.assign(await chamar('PUT', '/api/pedido/' + id, Object.assign({ servico, preco: servico in eu.precos ? eu.precos[servico] : s.preco, dono: par.pub, cif: await selo.seloFechar(par.pub, { pergunta: 'x' }), copia: await selo.seloFechar(c.corpo.pub, { pergunta: 'x' }) }, mais), c.auth), { pid: id }); };
    ok((await pedir(a, 'pergunta')).status === 409, 'em férias não entra pedido');
    t.passar(7 * DIA); await t.novas(() => t.alarme()); pub = await chamar('GET', '/api/loja'); ok(pub.aberta && !(await cfg()).pausada && !(await cfg()).volta, 'no dia da volta abre sozinha');
    await diz('limite 2'); await t.novas(() => agir({ acao: 'ajuste', cliente: b.id, creditos: 100, ref: 'para-teste-1' }));
    const q1 = await pedir(a, 'pergunta'), q2 = await pedir(b, 'pergunta'), q3 = await pedir(a, 'pergunta');
    ok(q1.status === 200 && q2.status === 200 && q3.status === 409 && /Amanhã/.test(q3.erro) && (await chamar('GET', '/api/loja')).cheia, 'limite de pedidos por dia');
    await chamar('POST', '/api/pedido/' + q1.pid + '/cancelar', {}, a.auth); ok((await pedir(a, 'pergunta')).status === 200, 'quem desiste devolve a vaga'); await diz('limite 0');
    av = await t.escrever(DONO, 'pendentes'); ok(/2 pedidos sem resposta/.test(t.falas(av)) && t.botoes(av).filter((x) => x.text === 'Aceitar').length === 2 && (await saldo(a)).reservado === 20, 'pendentes mostra os pedidos', t.falas(av));
    for (const p of (await dono('GET', '')).pedidos) await agir({ acao: 'recusar', id: p.id });

    // ---- pergunta em áudio
    const som = Buffer.alloc(9000, 7); tg.arquivos['voz-1'] = som; tg.arquivos['voz-2'] = som;
    const voz = (quem, dur, arq) => t.escrever(quem, undefined, { voice: { file_id: arq || 'voz-1', duration: dur, file_size: som.length, mime_type: 'audio/ogg' } });
    ok(!t.falas(await voz(FORA, 20)).includes('Enviar'), 'quem não ligou a conta à página não manda áudio');
    await t.escrever(ANA, '/start ' + (await chamar('POST', '/api/telegram', {}, a.auth)).link.split('start=')[1]);
    av = await voz(ANA, 121); ok(/2 minutos e 1 segundo/.test(t.falas(av, ANA)) && /limite é 2 minutos/.test(t.falas(av, ANA)) && !t.botoes(av).length, 'acima de 2 minutos é recusado e explicado', t.falas(av));
    av = await voz(ANA, 120); ok(/tem 2 minutos\. Você tem 90 créditos\. Enviar como 1 pergunta, por 20/.test(t.falas(av, ANA)) && !t.falas(av, DONO), 'diz a duração e o saldo e pergunta, sem avisar o dono', t.falas(av));
    ok((await saldo(a)).disponivel === 90 && (await a.eu()).pedidos.every((p) => p.estado !== 'novo'), 'nada é gasto antes');
    let env = botao(av, /^Enviar$/); await t.tocar(ANA, botao(av, /^Apagar$/)); av = await t.tocar(ANA, env); ok(/não está mais/.test(t.falas(av, ANA)) && (await saldo(a)).disponivel === 90, 'apagar descarta de vez');
    env = botao(await voz(ANA, 75), /^Enviar$/); ok(!t.falas(await t.tocar(FORA, env)) && (await saldo(a)).disponivel === 90, 'só a própria pessoa envia');
    av = await t.tocar(ANA, env); const av2 = await t.tocar(ANA, env); const aviso = av.find((c) => c.metodo === 'sendVoice');
    ok(aviso && aviso.chat_id === DONO && aviso.voice === 'voz-1' && ['Aceitar', 'Recusar', 'São duas perguntas', 'Anotar a pergunta'].every((x) => t.botoes([aviso]).some((y) => y.text === x)), 'o dono recebe o áudio com os botões', aviso);
    ok((await saldo(a)).disponivel === 70 && (await saldo(a)).reservado === 20 && /já foi enviada/.test(t.falas(av2, ANA)) && !av2.some((c) => c.metodo === 'sendVoice'), 'enviar duas vezes reserva uma vez');
    const vid = botao([aviso], /^Aceitar$/).split(':')[1];
    const rA = await fetch(t.base + '/api/dono/audio/' + vid, { headers: { Authorization: 'Bearer ' + chave } }); ok(Buffer.from(await selo.seloAbrirBytes(par.priv, new Uint8Array(await rA.arrayBuffer()))).equals(som) && (await chamar('GET', '/api/dono/audio/' + vid, null, a.auth)).status === 401, 'o áudio abre no app do dono, e só nele');
    av = await t.tocar(DONO, 'duas:' + vid); const autoriza = botao(av.filter((c) => c.chat_id === ANA), /^Autorizar$/);
    ok(/mais 20 créditos/.test(t.falas(av, ANA)) && (await saldo(a)).disponivel === 70, 'duas perguntas: pede autorização e não mexe no saldo');
    await t.tocar(FORA, autoriza); await t.tocar(DONO, autoriza); ok((await saldo(a)).disponivel === 70, 'nem o dono autoriza pela pessoa');
    av = await t.tocar(ANA, autoriza); await t.tocar(ANA, autoriza); ok((await saldo(a)).disponivel === 50 && (await saldo(a)).reservado === 40 && /autorizou/.test(t.falas(av, DONO)), 'autorizar duas vezes reserva uma vez');
    await t.tocar(DONO, 'nota:' + vid); await t.escrever(DONO, 'Vai dar certo\no trabalho?');
    const pA = (await a.eu()).pedidos.find((p) => p.id === vid), privA = await selo.cofreDecifrar((await selo.seloLink(a.segredo)).k, (await a.eu()).priv);
    ok((await selo.seloAbrir(privA, pA.nota)).texto === 'Vai dar certo o trabalho?' && !JSON.stringify([...guarda.m]).includes('Vai dar certo'), 'a anotação vai para o histórico, em uma linha e fechada');
    // resposta do dono por voz
    av = await t.escrever(DONO, undefined, { voice: { file_id: 'voz-2', duration: 40, file_size: som.length, mime_type: 'audio/ogg' } }); ok(/qual pedido/.test(t.falas(av)), 'voz do dono sem pedido escolhido: pergunta de quem é');
    av = await t.tocar(DONO, 'pra:' + vid); ok(/Publicar para Ana Inventada/.test(t.falas(av, DONO)) && (await a.eu()).pedidos.find((p) => p.id === vid).itens.length === 0, 'pergunta se publica, e nada sai antes', t.falas(av));
    await t.tocar(DONO, botao(av, /resumo/)); await t.escrever(DONO, 'Um resumo escrito.'); av = await t.tocar(DONO, 'publicar:' + vid);
    ok((await a.eu()).pedidos.find((p) => p.id === vid).itens.length === 2 && (await saldo(a)).disponivel === 50 && (await saldo(a)).reservado === 0 && !/resumo escrito/.test(t.falas(av, ANA)), 'publica o áudio com o resumo e gasta as duas');
    // só uma, saldo curto, recusar
    env = botao(await voz(ANA, 10), /^Enviar$/); av = await t.tocar(ANA, env); const v2 = botao(av, /^Aceitar$/).split(':')[1];
    await agir({ acao: 'ajuste', cliente: a.id, creditos: -25, ref: 'para-teste-2' }); av = await t.tocar(DONO, 'duas:' + v2); av = await t.tocar(ANA, 'd2s:' + v2); ok(/Faltam 15/.test(t.falas(av, ANA)) && (await saldo(a)).reservado === 20, 'sem saldo para a segunda, explica');
    av = await t.tocar(ANA, 'd2n:' + v2); ok(/só uma/.test(t.falas(av, DONO)), 'só uma também avisa o dono');
    await agir({ acao: 'recusar', id: v2 }); ok((await saldo(a)).disponivel === 25 && (await dono('GET', '/audio/' + v2)).status === 404, 'recusar devolve e apaga o áudio');
    await agir({ acao: 'ajuste', cliente: a.id, creditos: -20, ref: 'para-teste-3' }); av = await voz(ANA, 10); ok(/custa 20/.test(t.falas(av, ANA)) && !t.botoes(av).length, 'sem saldo nem oferece enviar');

    // ---- fecho do mês
    let f = await dono('GET', '/fecho'); ok(f.entregues === 1 && f.creditosEntregues === 40 && f.livres === (await saldo(a)).disponivel + (await saldo(b)).disponivel && f.reservados === 0, 'fecho: pedidos e créditos por entregar', f);
    // ---- cupom
    await confirma('cupom lua20 | 20% | 1 uso | 31/12/2099'); await confirma('cupom MAIS5 | 5 créditos | 10');
    const cup = await chamar('POST', '/api/cupom', { codigo: ' Lua 20 ' }, a.auth); ok(cup.pacotes.p20 && cup.pacotes.p20.valor === 1600, 'cupom de desconto', cup);
    const comprar = async (c, o) => { const id = selo.seloSorte(6); return Object.assign(await chamar('PUT', '/api/compra/' + id, Object.assign({ pacote: 'p20', valor: 2000, creditos: 20 }, o), c.auth), { cid: id }); };
    ok((await comprar(a, { valor: 1600 })).status === 409, 'desconto sem cupom é recusado');
    const c1 = await comprar(a, { valor: 1600, cupom: 'lua20' }); ok(c1.status === 200 && c1.valor === 1600 && /540516\.00/.test(c1.pix), 'o Pix sai com o desconto', c1.pix);
    ok((await chamar('POST', '/api/cupom', { codigo: 'LUA20' }, a.auth)).status === 409 && /esgotou/.test((await comprar(b, { valor: 1600, cupom: 'LUA20' })).erro), 'uma vez por pessoa e até o limite');
    await chamar('POST', '/api/compra/' + c1.cid + '/cancelar', {}, a.auth); ok((await comprar(b, { valor: 1600, cupom: 'LUA20' })).status === 200, 'desistir devolve o uso');
    const c2 = await comprar(a, { creditos: 25, cupom: 'MAIS5' }); av = await t.novas(() => agir({ acao: 'aprovar', id: c2.cid })); ok((await saldo(a)).disponivel === 30, 'cupom de créditos a mais');
    ok(/2 por cento|20 por cento.*1 usado/.test(await diz('cupons')), 'lista de cupons'); f = await dono('GET', '/fecho'); ok(f.valorMes === 2000 && /R\$ 20,00 em 1 venda/.test(await diz('fecho')), 'fecho: quanto entrou');
    // ---- boas-vindas
    await confirma('boas-vindas 10 créditos'); const n1 = await cad('Bia Teste', null, '10.0.0.3'), n2 = await cad('Bia Outra', null, '10.0.0.3');
    ok((await saldo(n1)).disponivel === 10 && (await saldo(n2)).disponivel === 0, 'boas-vindas uma vez por lugar');
    await confirma('boas-vindas 50%'); const n3 = await cad('Caio Teste', null, '10.0.0.4'); await agir({ acao: 'ajuste', cliente: n3.id, creditos: 50, ref: 'para-teste-4' });
    ok((await n3.eu()).precos.pergunta === 10, 'primeira pergunta com desconto'); const d1 = await pedir(n3, 'pergunta'); ok(d1.status === 200 && (await saldo(n3)).reservado === 10 && !('pergunta' in (await n3.eu()).precos), 'e só a primeira');
    await chamar('POST', '/api/pedido/' + d1.pid + '/cancelar', {}, n3.auth); ok((await n3.eu()).precos.pergunta === 10, 'se desistir, o desconto continua');
    // ---- indicação
    await confirma('indicação 10 5 1'); const ind = (await a.eu()).ind; ok(/^[a-f0-9]{10}$/.test(ind), 'cada pessoa tem um link para indicar, que não é o dela');
    const i1 = await cad('Dora Teste', { indicou: ind }, '10.0.0.5'), i2 = await cad('Edu Teste', { indicou: ind }, '10.0.0.6'), antes = (await saldo(a)).disponivel;
    ok((await saldo(a)).disponivel === antes && (await saldo(i1)).disponivel === 0, 'cadastro sozinho não rende nada');
    const k1 = await comprar(i1); av = await t.novas(() => agir({ acao: 'aprovar', id: k1.cid })); await agir({ acao: 'aprovar', id: k1.cid }); ok((await saldo(a)).disponivel === antes + 10 && (await saldo(i1)).disponivel === 25 && /indicou/.test(t.falas(av, ANA)) && !/Dora/.test(t.falas(av, ANA)), 'na primeira compra, os dois ganham, sem dizer o nome');
    await agir({ acao: 'aprovar', id: (await comprar(i1)).cid }); await agir({ acao: 'aprovar', id: (await comprar(i2)).cid }); ok((await saldo(a)).disponivel === antes + 10 && (await saldo(i2)).disponivel === 25, 'uma vez por pessoa, e até o limite de quem indica');

    // ---- depoimento, na página
    const ctx = await nav.newContext({ viewport: { width: 390, height: 844 }, locale: 'pt-BR' }), p = await ctx.newPage(), erros = []; p.on('pageerror', (e) => erros.push(String(e)));
    const a11y = async (onde) => { const x = await p.evaluate('(() => { document.querySelector("main").id = "principal";' + auditar.toString() + ';return auditar("principal"); })()'); ok(!x.falhas.length, 'acessível: ' + onde, x.falhas); };
    const foto = async (n) => { if (process.argv[2]) await p.screenshot({ path: path.join(process.argv[2], n + '.jpg'), type: 'jpeg', quality: 70, fullPage: true }); };
    await p.goto(t.base + '/c#' + a.segredo); await p.click('text=Deixar um depoimento'); await p.fill('textarea[id^=dep-]', 'Gostei muito <b>mesmo</b>.'); await p.click('text=Pode mostrar o meu primeiro nome');
    av = await t.novas(async () => { await p.click('text=Mandar o depoimento'); await p.waitForSelector('text=Seu depoimento'); await t.quieto(); }); ok(/só para você/.test(t.falas(av, DONO)) && !t.botoes(av).length && (await agir({ acao: 'depoimento', id: vid, sim: true })).status === 403, 'sem autorização, nem o dono publica');
    await p.click('text=Autorizo publicar'); av = await t.novas(async () => { await p.click('text=Mandar de novo'); await p.waitForSelector('text=se quem atende aprovar'); await t.quieto(); });
    ok(!(await chamar('GET', '/api/loja')).depoimentos.length, 'autorizado ainda espera a aprovação'); await t.tocar(DONO, botao(av, /Publicar na loja/));
    await a11y('página de consulente com tudo ligado'); await foto('cliente-tudo');
    await p.goto(t.base + '/?i=' + ind); await p.waitForSelector('#s-depoimentos:not([hidden])'); ok((await p.innerText('#depoimentos')).includes('<b>mesmo</b>') && /Ana,/.test(await p.innerText('#depoimentos')) && !/Inventada/.test(await p.innerText('#depoimentos')), 'publicado como texto, só com o primeiro nome');
    ok(/por indicação/.test(await p.innerText('#indicada')) && /primeira pergunta/.test(await p.innerText('#brinde')), 'a loja mostra indicação e boas-vindas'); await a11y('loja com tudo ligado'); await foto('loja-tudo');
    await p.goto(t.base + '/c#' + b.segredo); await p.fill('#cp-campo', 'mais5'); await p.click('#cp-usar'); await p.waitForSelector('text=com o cupom'); await p.click('text=Comprar Pacote de 20'); await p.waitForSelector('#compras article >> nth=1'); ok((await b.eu()).compras.some((c) => c.creditos === 25 && c.valor === 2000), 'comprar com cupom pela página');
    await chamar('DELETE', '/api/depoimento/' + vid, null, a.auth); ok(!(await chamar('GET', '/api/loja')).depoimentos.length, 'tirar o depoimento tira da loja');

    // ---- desligar tudo, virar o mês e apagar
    await confirma('boas-vindas não'); await diz('indicação não'); await diz('depoimentos desligar'); await confirma('apagar cupom mais5'); await confirma('apagar cupom lua20');
    pub = await chamar('GET', '/api/loja'); ok(!pub.brinde && !pub.indicacao && !pub.depoe && !pub.temCupom, 'cada um se desliga');
    await t.alarme(); t.passar(32 * DIA); av = await t.novas(() => t.alarme()); ok(/Fecho de/.test(t.falas(av, DONO)), 'na virada do mês o fecho chega sozinho');
    av = await confirma('apagar cliente ana inventada'); ok((await a.eu()).status === 401 && ![...guarda.m].some(([k, v]) => k.includes(a.id) || JSON.stringify(v).includes('Ana Inventada')), 'apagar cliente não deixa nada', [...guarda.m].filter(([k, v]) => k.includes(a.id) || JSON.stringify(v).includes('Ana Inventada')).map(([k]) => k));
    ok(!erros.length && !t.falhas.length, 'nenhum erro', [erros, t.falhas]);
    console.log('\n' + feitos + ' conferências, todas certas.');
  } finally { await nav.close(); t.fechar(); }
})().catch((e) => { console.log('FALHOU: ' + (e.stack || e)); process.exit(1); });
