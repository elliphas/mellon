// Loja do Ânima: o que quem atende escreve para o bot. Com barra ou sem barra, com acento ou sem.
// O que dá, tira, muda preço ou apaga mostra antes o que vai acontecer e só vale depois do botão Confirmar, uma vez.
import { seloSorte } from './dados-gerados.mjs';
import { HORA, Problema, semAcento, texto, inteiro, reais, creditos, plural, dia, saldoDe, lotes, pacoteCerto, servicoCerto, cupomCerto, hoje } from './contas.mjs';
import { fecho, falarFecho, falarCupom, codigoCupom, avisoDaPausa } from './mais.mjs';
import { dizer, avisoCompra, avisoPedido } from './bot.mjs';

const AJUDA = `O que eu faço:
pendentes: compras para conferir e pedidos sem resposta
saldo de nome: saldo e dados da pessoa
extrato de nome: os últimos lançamentos
consulentes: a lista
fecho: quanto entrou no mês, pedidos respondidos e créditos por entregar. Outro mês: fecho 03/2027
cortesia nome 10 motivo: dá créditos
ajuste nome -5 motivo: tira créditos
pacotes: os pacotes à venda
pacote Nome | 100 | 90,00: cria ou muda, com créditos e valor em reais
apagar pacote Nome
serviços: a lista com preços
preço sinastria 80: muda o preço em créditos. Zero é brinde
serviço Nome | 30 | descrição: cria um serviço
ligar serviço ou desligar serviço, e o nome
pausar, com um recado se quiser, e abrir
férias 20/01/2027 recado: pausa e abre sozinha nesse dia
limite 5: pedidos por dia. Zero tira o limite
boas-vindas 10 créditos, boas-vindas 50% na primeira pergunta, ou boas-vindas não
depoimentos: os que esperam você. Com ligar ou desligar, muda
cupom LUA20 | 20% | 30 usos | 31/01/2027: desconto na compra. Com 10 créditos no lugar de 20%, dá créditos a mais
cupons, e apagar cupom LUA20
indicação 10 5 20: créditos para quem indica, para quem chega e limite de indicações. Ou indicação não
prazo 48, lembrete 12, validade 180: horas, horas e dias
texto apresentação, texto regras, texto reembolso ou texto nome, e o texto novo
bloquear nome e liberar nome
apagar consulente nome: a pedido da pessoa
loja: o link para divulgar
Para responder a um pedido, use o botão Responder por aqui no aviso dele, ou mande o áudio, o PDF ou a foto e escolha o pedido.
Chave Pix, link novo de consulente e a leitura das perguntas escritas ficam só no Ânima.`;
const MENU = [[['Pendentes', 'cmd:pendentes'], ['Fecho do mês', 'cmd:fecho']], [['Consulentes', 'cmd:clientes'], ['Pacotes', 'cmd:pacotes']], [['Serviços', 'cmd:servicos'], ['Link da loja', 'cmd:loja']], [['Ajuda', 'cmd:ajuda']]];
const NO_MENU = [['menu', 'Botões do que mais se usa'], ['pendentes', 'Compras e pedidos esperando'], ['saldo', 'Saldo de uma pessoa: /saldo nome'], ['consulentes', 'Lista de consulentes'], ['fecho', 'Fecho do mês'], ['ferias', 'Pausar até uma data: /ferias 20/01/2027 recado'], ['limite', 'Pedidos por dia: /limite 5'], ['depoimentos', 'Depoimentos que esperam você'], ['cupons', 'Cupons'], ['indicacao', 'Créditos por indicação'], ['cortesia', 'Dar créditos: /cortesia nome 10 motivo'], ['pacotes', 'Pacotes à venda'], ['servicos', 'Serviços e preços'], ['preco', 'Mudar preço: /preco sinastria 80'], ['pausar', 'Parar de receber compras e pedidos'], ['abrir', 'Voltar a receber'], ['loja', 'Link para divulgar'], ['ajuda', 'Tudo o que eu faço']];

const partido = (t) => t.split('|').map((x) => x.trim());
function centavos(t) {
  const s = String(t || '').replace(/r\$|reais|\s/gi, '');
  if (!/^\d{1,3}(\.\d{3})+(,\d{1,2})?$|^\d+([.,]\d{1,2})?$/.test(s)) throw new Problema('Escreva o valor em reais, por exemplo 90,00.');
  return Math.round(Number(/^\d{1,3}(\.\d{3})+/.test(s) ? s.replace(/\./g, '').replace(',', '.') : s.replace(',', '.')) * 100);
}
/** Acha um só, pelo nome ou pelo código. Sem achar ou achando vários, explica. */
function acharItem(l, nome, oque) {
  const n = semAcento(nome); if (!n) throw new Problema('Diga o nome do ' + oque + '.');
  const exato = l.filter((x) => semAcento(x.nome) === n || x.id === n), r = exato.length ? exato : l.filter((x) => semAcento(x.nome).includes(n));
  if (!r.length) throw new Problema('Não achei o ' + oque + ' ' + texto(nome, 40) + '.');
  if (r.length > 1) throw new Problema('Há mais de um: ' + r.map((x) => x.nome).join(', ') + '. Escreva o nome inteiro.');
  return r[0];
}
/** dd/mm ou dd/mm/aaaa; sem o ano, o próximo que vier. */
function dataDe(t, agora) {
  const m = String(t).match(/^(\d{1,2})\/(\d{1,2})(?:\/(\d{4}))?$/); if (!m) throw new Problema('Escreva a data com dia, mês e ano, por exemplo 20/01/2027.');
  const monta = (a) => a + '-' + m[2].padStart(2, '0') + '-' + m[1].padStart(2, '0'), h = hoje(agora);
  return m[3] ? monta(m[3]) : monta(h.slice(0, 4)) > h ? monta(h.slice(0, 4)) : monta(Number(h.slice(0, 4)) + 1);
}
const linhaAvulso = (a) => 'Quantidade à escolha: ' + (a.ativo ? 'de ' + a.min + ' a ' + creditos(a.max) + ', ' + reais(a.preco) + ' cada' + a.faixas.map((f) => '; a partir de ' + f.de + ', mais ' + f.bonus).join('') : 'desligada') + '. Muda no Ânima.';
const linhaPacote = (p) => p.nome + ': ' + creditos(p.creditos) + ' por ' + reais(p.valor) + (p.ativo ? '' : ', desligado');
const linhaServico = (s) => s.nome + ': ' + (s.preco ? creditos(s.preco) : 'sem custo') + (s.volta ? ', devolve ' + s.volta : '') + (s.ativo ? '' : ', desligado');

export function ligarComandos(loja) {
  const confirmar = async (chat, pergunta, a) => {
    const id = seloSorte(6);
    await loja.st.put('cf:' + id, { a, ate: loja.agora() + HORA });
    await dizer(loja, chat, pergunta, [[['Confirmar', 'sim:' + id], ['Cancelar', 'nao:' + id]]]);
  };
  const saldoTexto = async (c) => { const s = saldoDe(await loja.emDia(c.id)); return creditos(s.disponivel) + (s.reservado ? ' livres e ' + s.reservado + ' reservados' : ''); };

  // ---- comandos que falam de uma pessoa: o que fazer com ela
  const COM_PESSOA = {
    async saldo(chat, c) {
      const l = await loja.emDia(c.id), v = lotes(l).filter((x) => x.vence).sort((a, b) => a.vence - b.vence)[0], ab = (await loja.lista('p:' + c.id + ':')).filter((p) => loja.aberta(p, 'p')).length;
      await dizer(loja, chat, c.nome + ': ' + (await saldoTexto(c)) + '.' + (v ? '\n' + creditos(v.resta) + ' até ' + dia(v.vence) + '.' : '') + '\n' + plural(ab, 'pedido aberto', 'pedidos abertos') + '. Na loja desde ' + dia(c.criado) + '.' + (c.bloqueado ? '\nCompras e pedidos bloqueados.' : '') + (c.a ? '' : '\nO link está desligado.'), [[['Extrato', 'ext:' + c.id], ['Dar créditos', 'dar:' + c.id]], [[c.bloqueado ? 'Liberar' : 'Bloquear', (c.bloqueado ? 'lib:' : 'blo:') + c.id], ['Apagar consulente', 'apc:' + c.id]]]);
    },
    async extrato(chat, c) {
      const NOMES = { compra: 'Compra', reserva: 'Reserva', devolucao: 'Devolução', gasto: 'Entregue', cortesia: 'Cortesia', ajuste: 'Ajuste', estorno: 'Compra devolvida', venceu: 'Venceu' };
      const l = (await loja.emDia(c.id)).slice(-15).reverse();
      await dizer(loja, chat, 'Extrato de ' + c.nome + '. Saldo: ' + (await saldoTexto(c)) + '.\n' + (l.map((x) => dia(x.quando) + ', ' + (NOMES[x.tipo] || x.tipo) + ': ' + (x.d > 0 ? 'mais ' + x.d : x.d < 0 ? 'menos ' + -x.d : x.r < 0 ? -x.r + ' gastos' : 'zero') + (x.texto ? ', ' + x.texto : '')).join('\n') || 'Nada ainda.'));
    },
    async cortesia(chat, c, r) { await confirmar(chat, (r.n > 0 ? 'Dar ' + creditos(r.n) + ' a ' : 'Tirar ' + creditos(-r.n) + ' de ') + c.nome + '? Hoje tem ' + (await saldoTexto(c)) + '.' + (r.motivo ? '\nMotivo: ' + r.motivo + '. A pessoa vê no extrato.' : ''), { acao: 'ajuste', cliente: c.id, creditos: r.n, motivo: r.motivo }); },
    async bloquear(chat, c) { await confirmar(chat, 'Bloquear ' + c.nome + '? Não compra nem pede, mas a página continua abrindo.', { acao: 'bloquear', cliente: c.id, sim: true }); },
    async liberar(chat, c) { await dizer(loja, chat, (await loja.agir({ acao: 'bloquear', cliente: c.id, sim: false })).texto); },
    async apagar(chat, c) { await confirmar(chat, 'Apagar ' + c.nome + ' da loja? Somem a página, os pedidos, as respostas e o saldo de ' + (await saldoTexto(c)) + '. Não dá para desfazer.', { acao: 'apagarCliente', cliente: c.id }); }
  };
  /** Acha a pessoa pelo nome. Se houver várias, pergunta com botões e guarda o que ia ser feito. */
  const comPessoa = async (chat, oque, nome, resto) => {
    if (!nome.trim()) throw new Problema('Diga o nome da pessoa.');
    const todos = await loja.lista('c:'), busca = (t) => { const n = semAcento(t); if (!n) return []; const e = todos.filter((c) => semAcento(c.nome) === n || (n.length >= 6 && c.id.startsWith(n))); return e.length ? e : todos.filter((c) => (' ' + semAcento(c.nome)).includes(' ' + n)); };
    let r = busca(nome); if (!r.length) r = busca(nome.replace(/^(de|do|da)\s+/i, ''));
    if (!r.length) throw new Problema('Não achei ninguém com o nome ' + texto(nome, 60) + '.');
    if (r.length === 1) return COM_PESSOA[oque](chat, r[0], resto);
    if (r.length > 8) throw new Problema('Há ' + r.length + ' pessoas com esse nome. Escreva mais.');
    await loja.st.put('escolha', { oque, resto: resto || null, ate: loja.agora() + HORA });
    await dizer(loja, chat, 'Há mais de uma pessoa. Qual?', r.map((c) => [[c.nome + ', desde ' + dia(c.criado) + ', código ' + c.id.slice(0, 4), 'esc:' + c.id]]));
  };
  const daria = (t) => { const m = t.match(/^(.+?)\s+([+-]?\d+)(?:\s+([\s\S]*))?$/); if (!m) throw new Problema('Escreva o nome, a quantidade e o motivo. Por exemplo: cortesia William 10 presente.'); return { nome: m[1], n: inteiro(m[2], -100000, 100000, 'Créditos'), motivo: texto(m[3], 120) }; };
  const numero = (campo, nome, min, unidade) => async (chat, t) => { const n = inteiro(t, min, 3650, nome); await loja.ajustar({ [campo]: n }); await dizer(loja, chat, nome + ': ' + n + ' ' + unidade + '. Vale daqui para a frente.'); };
  const ligar = (sim) => async (chat, t) => { const s = acharItem((await loja.cfg()).servicos, t.replace(/^servi[cç]o\s+/i, ''), 'serviço'); await loja.agir({ acao: 'servico', servico: { id: s.id, ativo: sim } }); await dizer(loja, chat, s.nome + (sim ? ' ligado: aparece na loja.' : ' desligado: saiu da loja. Pedidos já feitos continuam.')); };

  const CMD = {
    menu: (chat) => dizer(loja, chat, 'O que você quer ver?', MENU),
    ajuda: (chat) => dizer(loja, chat, AJUDA),
    async pendentes(chat) {
      const ab = await loja.abertos(), o = ab.filter(([t, v]) => t === 'o' && v.estado === 'avisou').map((x) => x[1]), p = ab.filter(([t]) => t === 'p').map((x) => x[1]).sort((a, b) => a.prazo - b.prazo);
      await dizer(loja, chat, o.length + p.length ? plural(o.length, 'compra', 'compras') + ' para conferir e ' + plural(p.length, 'pedido', 'pedidos') + ' sem resposta.' + (o.length + p.length > 10 ? ' Mostro os 10 primeiros.' : '') : 'Nada pendente.');
      for (const [f, v] of o.map((x) => [avisoCompra, x]).concat(p.map((x) => [avisoPedido, x])).slice(0, 10)) { const x = f(v, await loja.cliente(v.cid)); await dizer(loja, chat, x.texto, x.botoes); }
    },
    async clientes(chat) {
      const c = (await loja.lista('c:')).sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR')), l = [];
      for (const x of c.slice(0, 50)) l.push(x.nome + ': ' + saldoDe(await loja.emDia(x.id)).disponivel);
      await dizer(loja, chat, c.length ? plural(c.length, 'consulente', 'consulentes') + ', com os créditos livres:\n' + l.join('\n') + (c.length > 50 ? '\nMostrei 50. Veja o resto no Ânima.' : '') : 'Ainda não há consulentes.');
    },
    async fecho(chat, t) {
      const m = t.match(/^(\d{1,2})\/(\d{4})$/); if (t && !m) throw new Problema('Escreva fecho, ou fecho e o mês, por exemplo fecho 03/2027.');
      const f = await fecho(loja, m ? m[2] + '-' + m[1].padStart(2, '0') : ''), c = await loja.cfg();
      await dizer(loja, chat, falarFecho(f) + (c.pausada ? '\nA loja está em pausa. ' + avisoDaPausa(c) : ''));
    },
    async ferias(chat, t) {
      const m = t.match(/^(\S+)(?:\s+([\s\S]*))?$/); if (!m) throw new Problema('Escreva o dia da volta. Por exemplo: férias 20/01/2027 Descanso merecido.');
      const volta = dataDe(m[1], loja.agora()); if (volta <= hoje(loja.agora())) throw new Problema('O dia da volta precisa ser depois de hoje.');
      const c = await loja.ajustar({ pausada: true, volta, avisoPausa: texto(m[2], 500) });
      await dizer(loja, chat, 'Férias. Ninguém compra nem pede até lá, e as páginas de consulentes abrem.\nAparece na loja: ' + avisoDaPausa(c) + '\nNesse dia ela abre sozinha. Para voltar antes, escreva abrir.', [[['Abrir a loja', 'cmd:abrir']]]);
    },
    async limite(chat, t) { const c = await loja.ajustar({ limiteDia: inteiro(t, 0, 1000, 'Limite de pedidos por dia') }); await dizer(loja, chat, c.limiteDia ? 'Limite: ' + plural(c.limiteDia, 'pedido', 'pedidos') + ' por dia. Esclarecimento e livro não contam.' : 'Sem limite de pedidos por dia.'); },
    async boasvindas(chat, t) {
      const n = Number((t.match(/\d+/) || [])[0]), b = !n ? { tipo: 'nada' } : /%|por\s*cento|desconto/i.test(t) ? { tipo: 'desconto', valor: n } : { tipo: 'credito', valor: n };
      if (!n && !/^(n[aã]o|nada|desligar)$/i.test(t)) throw new Problema('Escreva boas-vindas 10 créditos, boas-vindas 50% ou boas-vindas não.');
      await confirmar(chat, b.tipo === 'nada' ? 'Desligar as boas-vindas?' : b.tipo === 'credito' ? 'Dar ' + creditos(n) + ' a cada cadastro novo, uma vez?' : 'Dar ' + n + ' por cento de desconto na primeira pergunta de cada pessoa?', { acao: 'config', mudancas: { boasVindas: b } });
    },
    async depoimentos(chat, t) {
      if (/^(ligar|desligar)$/i.test(t)) { const c = await loja.ajustar({ depoimentos: /^ligar$/i.test(t) }); await dizer(loja, chat, c.depoimentos ? 'Depoimentos ligados.' : 'Depoimentos desligados: a página não pede nem mostra.'); return; }
      const l = (await loja.lista('d:')).filter((x) => x.estado === 'novo' && x.autoriza).slice(0, 10);
      await dizer(loja, chat, l.length ? plural(l.length, 'depoimento espera', 'depoimentos esperam') + ' você.' : 'Nenhum depoimento esperando.');
      for (const x of l) await dizer(loja, chat, (await loja.nomeDe(x.cid)) + ', para publicar ' + (x.assina ? 'com o primeiro nome' : 'sem o nome') + ':\n' + x.texto, [[['Publicar na loja', 'depsim:' + x.id], ['Não publicar', 'depnao:' + x.id]]]);
    },
    async cupons(chat) { const l = []; for (const k of (await loja.cfg()).cupons) l.push(falarCupom(k) + ', ' + plural((await loja.st.list({ prefix: 'u:' + k.id + ':' })).size, 'usado', 'usados')); await dizer(loja, chat, l.join('\n') || 'Nenhum cupom.'); },
    async cupom(chat, t) {
      const [cod, quanto, usos, ate] = partido(t); if (!usos) throw new Problema('Escreva assim: cupom LUA20 | 20% | 30 usos | 31/01/2027. A data é opcional.');
      const num = (x) => Number((String(x).match(/\d+/) || [])[0]), k = cupomCerto({ id: codigoCupom(cod), tipo: /%|por\s*cento/i.test(quanto) ? 'desconto' : 'bonus', valor: num(quanto), limite: num(usos), ate: ate ? dataDe(ate, loja.agora()) : '', ativo: true });
      await confirmar(chat, 'Pôr na loja o cupom ' + falarCupom(k) + ', um por pessoa?', { acao: 'cupom', cupom: k });
    },
    async indicacao(chat, t) {
      if (/^(n[aã]o|desligar)$/i.test(t)) { await loja.ajustar({ indicacao: { ativa: false } }); await dizer(loja, chat, 'Indicação desligada. O que já foi dado continua.'); return; }
      const n = (t.match(/\d+/g) || []).map(Number); if (n.length < 2) { const i = (await loja.cfg()).indicacao; await dizer(loja, chat, (i.ativa ? 'Indicação ligada: ' + i.quemIndica + ' para quem indica, ' + i.indicado + ' para quem chega, até ' + i.limite + ' por pessoa.' : 'Indicação desligada.') + '\nPara mudar: indicação 10 5 20. Para desligar: indicação não.'); return; }
      await confirmar(chat, 'Indicação: ' + creditos(n[0]) + ' para quem indica e ' + creditos(n[1]) + ' para quem chega, na primeira compra aprovada, até ' + plural(n[2] || 10, 'indicação', 'indicações') + ' por pessoa?', { acao: 'config', mudancas: { indicacao: { ativa: true, quemIndica: n[0], indicado: n[1], limite: n[2] || 10 } } });
    },
    saldo: (chat, t) => comPessoa(chat, 'saldo', t),
    extrato: (chat, t) => comPessoa(chat, 'extrato', t),
    cortesia: (chat, t) => { const r = daria(t); if (r.n < 1) throw new Problema('Cortesia é de 1 para cima. Para tirar, use ajuste.'); return comPessoa(chat, 'cortesia', r.nome, r); },
    ajuste: (chat, t) => { const r = daria(t); if (!r.n) throw new Problema('Diga quantos créditos.'); return comPessoa(chat, 'cortesia', r.nome, r); },
    bloquear: (chat, t) => comPessoa(chat, 'bloquear', t),
    liberar: (chat, t) => comPessoa(chat, 'liberar', t),
    async apagar(chat, t) {
      if (/^pacote\s/i.test(t)) { const p = acharItem((await loja.cfg()).pacotes, t.replace(/^pacote\s+/i, ''), 'pacote'); return confirmar(chat, 'Apagar o pacote ' + linhaPacote(p) + '? Compras já feitas continuam.', { acao: 'pacote', pacote: { id: p.id }, apagar: true }); }
      if (/^cupom\s/i.test(t)) { const k = (await loja.cfg()).cupons.find((x) => x.id === codigoCupom(t.slice(6))); if (!k) throw new Problema('Não achei esse cupom.'); return confirmar(chat, 'Apagar o cupom ' + falarCupom(k) + '?', { acao: 'cupom', cupom: { id: k.id }, apagar: true }); }
      if (!/^(consulente|cliente)\s/i.test(t)) throw new Problema('Escreva apagar consulente, apagar pacote ou apagar cupom, e o nome.');
      return comPessoa(chat, 'apagar', t.replace(/^(consulente|cliente)\s+/i, ''));
    },
    async pacotes(chat) { const { pacotes: p, avulso: a } = await loja.cfg(); await dizer(loja, chat, (p.length ? p.map(linhaPacote).join('\n') : 'Nenhum pacote.') + '\n' + linhaAvulso(a)); },
    async pacote(chat, t) {
      const [nome, n, v] = partido(t); if (!v) throw new Problema('Escreva assim: pacote Pacote de 100 | 100 | 90,00');
      const ja = (await loja.cfg()).pacotes.find((x) => semAcento(x.nome) === semAcento(nome)), p = pacoteCerto({ id: ja ? ja.id : 'p' + seloSorte(4), nome: ja ? ja.nome : nome, creditos: inteiro(n, 1, 100000, 'Créditos do pacote'), valor: centavos(v), ativo: true });
      await confirmar(chat, (ja ? 'Mudar de ' + linhaPacote(ja) + ', para ' : 'Criar ') + linhaPacote(p) + '?', { acao: 'pacote', pacote: p });
    },
    async servicos(chat) { await dizer(loja, chat, (await loja.cfg()).servicos.map(linhaServico).join('\n') || 'Nenhum serviço.'); },
    async servico(chat, t) {
      const [nome, preco, desc] = partido(t); if (preco === undefined) throw new Problema('Escreva assim: serviço Nome | 30 | descrição');
      const ja = (await loja.cfg()).servicos.find((x) => semAcento(x.nome) === semAcento(nome));
      const s = servicoCerto(Object.assign({ id: 's' + seloSorte(4), nome, tipo: 'jogo', oraculo: '' }, ja, { preco: inteiro(preco, 0, 100000, 'Preço em créditos'), desc: desc === undefined ? (ja || {}).desc : desc, ativo: true }));
      await confirmar(chat, (ja ? 'Mudar de ' + linhaServico(ja) + ', para ' : 'Criar ') + linhaServico(s) + '?' + (s.desc ? '\n' + s.desc : ''), { acao: 'servico', servico: s });
    },
    async preco(chat, t) {
      const m = t.match(/^(.+?)\s+(?:para\s+)?(\d+)(\s+cr[ée]ditos?)?$/i); if (!m) throw new Problema('Escreva o serviço e o preço em créditos. Por exemplo: preço sinastria 80.');
      const s = acharItem((await loja.cfg()).servicos, m[1].replace(/^(de|do|da)\s+/i, ''), 'serviço'), n = inteiro(m[2], 0, 100000, 'Preço em créditos');
      await confirmar(chat, 'Mudar o preço de ' + s.nome + ' de ' + s.preco + ' para ' + (n ? creditos(n) : 'zero, sem custo') + '?', { acao: 'servico', servico: { id: s.id, preco: n } });
    },
    ligar: ligar(true), desligar: ligar(false),
    async pausar(chat, t) { await loja.ajustar({ pausada: true, volta: '', avisoPausa: texto(t, 500) }); await dizer(loja, chat, 'Loja em pausa. Ninguém compra nem pede, mas as páginas de consulentes abrem.' + (t ? '\nRecado: ' + texto(t, 500) : '') + '\nPara voltar, escreva abrir.', [[['Abrir a loja', 'cmd:abrir']]]); },
    async abrir(chat) { const c = await loja.ajustar({ pausada: false, volta: '' }); await dizer(loja, chat, c.pix ? 'Loja aberta.' : 'Tirei a pausa, mas falta a chave Pix. Ponha no Ânima, em Loja.'); },
    prazo: numero('prazo', 'Prazo de resposta', 1, 'horas'), lembrete: numero('lembrete', 'Lembrete antes do prazo', 0, 'horas'), validade: numero('validade', 'Validade dos créditos', 0, 'dias'),
    async texto(chat, t) {
      const m = t.match(/^(\S+)\s+([\s\S]+)$/), k = m && { apresentacao: 'apresentacao', regras: 'regras', reembolso: 'reembolso', devolucao: 'reembolso', nome: 'nome' }[semAcento(m[1])];
      if (!k) throw new Problema('Escreva texto, depois apresentação, regras, reembolso ou nome, e o texto novo.');
      await confirmar(chat, 'Trocar ' + { apresentacao: 'a apresentação', regras: 'as regras', reembolso: 'o texto de devolução', nome: 'o nome da loja' }[k] + ' por:\n' + texto(m[2], 3500), { acao: 'config', mudancas: { [k]: texto(m[2], 4000) } });
    },
    async loja(chat) { const o = (await loja.dono()).url; await dizer(loja, chat, o ? 'Link para divulgar:\n' + o + '/' : 'Ainda não sei o endereço. No Ânima, toque em Ligar o bot de novo.'); },
    async parar(chat) { await loja.st.delete('conversa'); await dizer(loja, chat, 'Certo.'); }
  };
  const OUTROS = { start: 'menu', inicio: 'menu', help: 'ajuda', pendente: 'pendentes', pedidos: 'pendentes', compras: 'pendentes', consulentes: 'clientes', consulente: 'saldo', cliente: 'saldo', vendas: 'fecho', resumo: 'fecho', limites: 'limite', bemvindas: 'boasvindas', 'boas-vindas': 'boasvindas', depoimento: 'depoimentos', indicacoes: 'indicacao', bonus: 'cortesia', despausar: 'abrir', cancelar: 'parar', desbloquear: 'liberar', link: 'loja' };

  loja.comando = async (chat, t) => {
    const m = t.match(/^\/?(\S+?)(?:@\w+)?(?:\s+([\s\S]*))?$/), p = semAcento((m && m[1]) || '').replace(/[.,!?:]$/, ''), n = Object.hasOwn(OUTROS, p) ? OUTROS[p] : p;
    if (!Object.hasOwn(CMD, n)) { await dizer(loja, chat, 'Não entendi. Escreva ajuda para ouvir o que eu faço.', MENU); return; }
    await CMD[n](chat, ((m && m[2]) || '').trim());
  };
  loja.botaoExtra = async (chat, acao, id, resto, ok, fechar) => {
    if (acao === 'cmd' && ['pendentes', 'fecho', 'clientes', 'pacotes', 'servicos', 'loja', 'ajuda', 'abrir'].includes(id)) { await ok(); await CMD[id](chat, ''); return true; }
    if (acao === 'sim' || acao === 'nao') {
      const v = await loja.st.get('cf:' + id); await loja.st.delete('cf:' + id);
      if (acao === 'nao') { await fechar('Cancelado. Nada mudou.'); return true; }
      if (!v || v.ate < loja.agora()) { await fechar('Essa confirmação já foi usada ou venceu. Nada mudou agora.'); return true; }
      await fechar((await loja.agir(Object.assign({}, v.a, { ref: 'bot-' + id }))).texto); return true;
    }
    if (acao === 'esc') {
      const e = await loja.st.get('escolha'); await loja.st.delete('escolha'); await ok();
      if (!e || e.ate < loja.agora()) throw new Problema('Essa escolha venceu. Escreva de novo.');
      await COM_PESSOA[e.oque](chat, await loja.cliente(id), e.resto); return true;
    }
    const pessoa = { ext: 'extrato', blo: 'bloquear', lib: 'liberar', apc: 'apagar' }[acao];
    if (pessoa) { await ok(); await COM_PESSOA[pessoa](chat, await loja.cliente(id)); return true; }
    if (acao === 'dar') { const c = await loja.cliente(id); await ok(); await dizer(loja, chat, 'Quantos créditos para ' + c.nome + '?', [[5, 10, 20, 50].map((x) => [String(x), 'qto:' + id + ':' + x])]); return true; }
    if (acao === 'qto' && /^\d{1,3}$/.test(resto || '')) { await ok(); await COM_PESSOA.cortesia(chat, await loja.cliente(id), { n: Number(resto), motivo: '' }); return true; }
    return false;
  };
  loja.aoVincular = (chat) => loja.saida('chat', 'setMyCommands', { commands: NO_MENU.map(([command, description]) => ({ command, description })), scope: { type: 'chat', chat_id: chat } }, chat);
}
