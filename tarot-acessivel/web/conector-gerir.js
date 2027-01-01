// Ânima: gerir o app pela conversa com o Claude. Aplica as mudanças pedidas lá, manda o retrato do app e junta fichas repetidas.
// Carregado depois de conector-mais.js (usa cnPedir, fcCofre, fcOpc, fnLigada, mmGravar) e de ajustes-dados.js.
//
// Regras:
//   Os pedidos são aplicados em Buscar do Claude, na ordem em que foram feitos, e uma vez só. Com Ânima na hora ligado (na-hora.js), entram sozinhos.
//   Se o que está aqui não é o que o Claude conhecia, o app pergunta; na hora, o pedido espera. O que apaga, junta ou mexe em cobrança pergunta em Buscar; na hora não, porque já foi confirmado na conversa.
//   Antes de cada pedido, a cópia que desfaz é guardada (desfazer.js).
//   Função desligada ou de outro perfil: o pedido fica no servidor, sem mudar nada.
//   O retrato (ajustes, baralhos, minhas tiragens, combos, materiais, tiragens guardadas e cobranças) nasce desligado e vai cifrado.
//   Nunca vão: chave Pix, código de pagamento, token do Mercado Pago, chave da IA, senhas, fotos, nem nada de quem está em "Nunca mandar esta ficha".
'use strict';

const GA_FEITOS = 'tarot.conectorPedidos'; // {pedido: quando}: vai na cópia, para não aplicar de novo
const GA_JUNTADAS = 'tarot.fichasJuntadas'; // {id da repetida: id da que ficou}
const GA_MANDAR = 'anima.conectorRetrato', GA_FORAM = 'anima.conectorRetratoFoi'; // {perfil: true}; {perfil: resumo do que foi}
const GA_MAX = 900000;

/** A ficha que vale hoje para um id que pode ter sido juntado a outro. */
const gaFicha = (id) => { const t = guardado(GA_JUNTADAS, {}); let n = 0; while (t[id] && n++ < 20) id = t[id]; return id; };

// ---------------------------------------------------------------- ajustes
function gaLer(id) {
  const [g, k] = id.includes('.') ? id.split('.') : ['', id];
  const v = g === 'arq' ? arq()[k] : g === 'mesa' ? !(CFG.mesaEsconde || []).includes(k) : g === 'lab' ? !!(CFG.lab && CFG.lab[k]) : CFG[k];
  if (v === undefined || v === null) return undefined;
  const t = cfAjuste(id).tipo;
  return t === CF_SN ? !!v : Array.isArray(t) ? Number(v) : String(v);
}
function gaPor(id, v) {
  const [g, k] = id.includes('.') ? id.split('.') : ['', id];
  if (g === 'arq') arq()[k] = v;
  else if (g === 'mesa') { CFG.mesaEsconde = (CFG.mesaEsconde || []).filter((x) => x !== k); if (!v) CFG.mesaEsconde.push(k); } else if (g === 'lab') CFG.lab = Object.assign({}, CFG.lab, { [k]: v });
  else CFG[k] = v;
}

// ---------------------------------------------------------------- o retrato do app
const gaVai = () => !!(!cnCel() && fcCofre() && guardado(GA_MANDAR, {})[perfilId]);
/** Se algo fala de quem não pode ir para o Claude, pelo vínculo ou pelo nome escrito. */
function gaOculto() {
  const fora = consulentes.filter((c) => c.semClaude), ids = new Set(fora.map((c) => c.id)), nomes = fora.map((c) => csSemAcento(c.nome)).filter((n) => n.length > 1);
  return (o, id) => ids.has(id) || (nomes.length > 0 && ((t) => nomes.some((n) => t.includes(n)))(csSemAcento(JSON.stringify(o))));
}
const gaCobrancaVer = (l, c) => ({ id: c.id, tiragem_id: l.id, tiragem: l.tiragem.nome, cliente: l.cliente || '', criada: fcDataHora(c.criada), tipo: c.tipo, valor: c.valor, jeito: c.jeito, situacao: c.status, paga_em: c.paga ? fcDataHora(c.paga) : undefined, descricao: c.desc || undefined });
function gaRetrato(oculto = gaOculto(), notas = fcOpc().notas) {
  const ajustes = {}, vistas = new Set();
  CF_AJUSTES.forEach((a) => { const v = gaLer(a.id); if (v !== undefined) ajustes[a.id] = v; });
  const tiragens = [leitura].concat(historico).filter((h) => h && h.id && h.tiragem && (h.cartas || []).some(Boolean) && !vistas.has(h.id) && vistas.add(h.id) && !oculto(h, h.consulenteId));
  const pagina = (p, i) => Object.assign({ pagina: i + 1, tipo: p.tipo, titulo: p.titulo || '' }, p.tipo === 'capa' ? { subtitulo: p.subtitulo || '', cliente: p.cliente || '' } : { texto: p.texto || '' }, p.tipo === 'carta' ? { carta: p.carta.nome + (p.carta.inv ? ' (invertida)' : '') } : p.tipo === 'tiragem' && p.leitura ? { tiragem: p.leitura.tiragem.nome } : {});
  const r = {
    nome_perfil: nomeDoPerfil(perfilAtual()), ajustes,
    baralhos: BARALHOS.map((b) => (b.embutido ? { id: b.id, nome: b.nome, embutido: true, nomes: nomesEmbutidos[b.id] || {} } : { id: b.id, nome: b.nome, com_foto: b.cartas.filter((c) => temFoto(b, c)).length, cartas: b.cartas.map((c) => ({ id: c.id, nome: c.nome, descricao: c.descricao || '' })) })),
    tiragens_minhas: minhasTiragens.map((t) => ({ id: t.id, nome: t.nome, quantidade: t.qtd, por_linha: t.porLinha, papeis: t.papeis || [] })),
    combos: Combo.modelos().map((m) => ({ id: m.id, nome: m.nome, fixo: !!m.fixo, modos: m.modos })),
    materiais: materiais.filter((m) => !oculto(m)).map((m) => ({ id: m.id, nome: m.nome, aparencia: m.estilo, paginas: m.paginas.map(pagina) })),
    cobrancas: tiragens.flatMap((h) => (h.cobrancas || []).map((c) => gaCobrancaVer(h, c))),
    guardadas: tiragens.map((h) => ({ id: h.id, data: fcDataHora(h.data), nome: h.tiragem.nome, baralho: h.baralhoNome || '', cliente: h.cliente || '', pergunta: h.pergunta || '', recado: h.recado || '', anotacao: notas ? h.notas || '' : undefined, consulta_id: h.consultaId, cartas: csTextoCartas(h) }))
  };
  // cabe no servidor: saem as tiragens mais antigas, depois os materiais mais antigos
  while (JSON.stringify(r).length > GA_MAX && (r.guardadas.length || r.materiais.length)) { if (r.guardadas.length) r.guardadas.length = Math.floor(r.guardadas.length * 0.8); else r.materiais.pop(); r.cortado = 'O mais antigo ficou de fora, por tamanho.'; }
  return r;
}
let gaFila = Promise.resolve();
/** Manda o retrato se mudou; com o envio desligado, tira o que estiver lá. */
function gaSincronizar() { const r = gaFila.then(gaTrocar); gaFila = r.catch(() => {}); return r; }
async function gaTrocar() {
  if (cnCel()) return false;
  const anotar = (p, v) => { const t = guardado(GA_FORAM, {}); if (v) t[p] = v; else delete t[p]; guardar(GA_FORAM, t); };
  const sobram = Object.keys(guardado(GA_FORAM, {})).filter((p) => (p === perfilId ? !gaVai() : !perfis.some((x) => x.id === p)));
  if (!sobram.length && !gaVai()) return false;
  if (!(await fcGarantir())) return false;
  for (const p of sobram) { await cnPedir('DELETE', '/api/retrato/' + p); anotar(p); }
  if (!gaVai()) return false;
  const k = fcCofre().k, r = gaRetrato(), h = await fcResumo(k + JSON.stringify(r));
  if (guardado(GA_FORAM, {})[perfilId] === h) return false;
  await cnPedir('PUT', '/api/retrato/' + perfilId, { cif: await cofreCifrar(k, r) });
  anotar(perfilId, h);
  return true;
}

// ---------------------------------------------------------------- juntar fichas
/** Passa tudo de uma ficha para outra e tira a repetida. O que for diferente vai para as anotações: nada se perde. */
function gaJuntar(fica, some) {
  const difere = [];
  [['nasc', 'nascimento', (v) => dataBR(v)], ['hora', 'hora'], ['lugar', 'lugar']].forEach(([c, nome, ver]) => { const a = (fica[c] || '').trim(), b = (some[c] || '').trim(); if (!b || a === b) return; if (!a) fica[c] = some[c]; else difere.push(nome + ' ' + (ver ? ver(b) : b)); });
  if (csSemAcento(fica.nome) !== csSemAcento(some.nome)) difere.unshift('nome ' + some.nome);
  const partes = [(fica.notas || '').trim()];
  if ((some.notas || '').trim() && (some.notas || '').trim() !== partes[0]) partes.push(some.notas.trim());
  if (difere.length) partes.push('Na ficha juntada: ' + difere.join(', ') + '.');
  fica.notas = partes.filter(Boolean).join('\n\n');
  if (some.semClaude) fica.semClaude = true; // quem não podia ir continua sem ir
  gpJuntou(fica, some); muJuntou(fica, some); // autorizada para a Muse, só se as duas estavam
  fica.criado = Math.min(fica.criado || Date.now(), some.criado || Date.now());
  consultas.forEach((q) => { if (q.consulenteId === some.id) q.consulenteId = fica.id; });
  const passar = (h) => { if (h && h.consulenteId === some.id) { h.consulenteId = fica.id; if (h.cliente === some.nome) h.cliente = fica.nome; if (h.nomeCompleto === some.nome) h.nomeCompleto = fica.nome; } };
  historico.forEach(passar); passar(leitura);
  consulentes = consulentes.filter((c) => c.id !== some.id);
  const t = guardado(GA_JUNTADAS, {}); t[some.id] = fica.id; guardar(GA_JUNTADAS, t);
  csSalvarQ(); csSalvarC(); guardar('tarot.historico', historico); if (leitura) guardar('tarot.leitura', leitura);
  mmLista('agenda').filter((l) => l.consulente_id === some.id).forEach(({ id, ...v }) => mmGravar('agenda', id, Object.assign(v, { consulente_id: fica.id, consulente: fica.nome })));
}
$('cn-juntar').onclick = () => { csGravarFicha(false); ir('juntar'); };
PREPARAR.juntar = () => {
  const c = csConsulente(csVendoC), s = $('jn-outra');
  if (!c) return;
  const n = csSemAcento(c.nome), perto = (x) => { const m = csSemAcento(x.nome); return m === n ? 0 : m.startsWith(n) || n.startsWith(m) ? 1 : 2; };
  $('jn-fica').textContent = 'Fica a ficha de ' + c.nome + (c.nasc ? ', ' + dataBR(c.nasc) : '') + ', com ' + csPlural(csConsultasDe(c.id).length, 'consulta', 'consultas') + '.';
  s.innerHTML = '';
  const outras = consulentes.filter((x) => x.id !== c.id).sort((a, b) => perto(a) - perto(b) || a.nome.localeCompare(b.nome, 'pt-BR'));
  outras.forEach((x) => { const o = document.createElement('option'); o.value = x.id; o.textContent = x.nome + (x.nasc ? ', ' + dataBR(x.nasc) : '') + ', ' + csPlural(csConsultasDe(x.id).length, 'consulta', 'consultas'); s.appendChild(o); });
  $('jn-caixa').hidden = !outras.length; $('jn-vazio').hidden = outras.length > 0;
};
$('jn-juntar').onclick = async () => {
  const c = csConsulente(csVendoC), x = csConsulente($('jn-outra').value);
  if (!c || !x || !(await perguntar('Juntar ' + x.nome + ' com ' + c.nome + '? Tudo passa para ' + c.nome + ', e a outra ficha some. Não dá para desfazer.', { sim: 'Juntar' }))) return;
  gaJuntar(c, x);
  voltar(); falar('Fichas juntadas. Agora é uma só, de ' + c.nome + '.', true);
};

// ---------------------------------------------------------------- o que se apaga aqui também sai do conector
/** Sem internet, fica para o prazo de 30 dias do servidor. */
function gaApagarLa(ids) {
  // no conector do celular, sai só o que este computador mandou: a consulta de lá continua
  if (cnCel()) { ids.filter((i) => cnEnviadas()[i]).forEach((i) => cnChamar('DELETE', i).then(() => cnGuardarEnvio(i, null)).catch(() => {})); return; }
  if (fcCofre()) ids.filter((i) => i !== CS_EU).forEach((i) => cnPedir('DELETE', '/api/consulta/' + i).catch(() => {}));
}
const apagarConsulenteAntesGerir = csApagarConsulente;
csApagarConsulente = function (c) { const ids = csConsultasDe(c.id).map((q) => q.id); apagarConsulenteAntesGerir(c); gaApagarLa(ids); muSaiu(c.id, ids); gpSaiu(c.id, ids); };
const apagarConsultaAntesGerir = csApagarConsulta;
csApagarConsulta = function (q) { apagarConsultaAntesGerir(q); gaApagarLa([q.id]); muSaiu('', [q.id]); gpSaiu('', [q.id]); };

// ---------------------------------------------------------------- aplicar os pedidos
const gaMesmo = (a, b) => JSON.stringify(a === undefined || a === null ? '' : a) === JSON.stringify(b === undefined || b === null ? '' : b);
const gaVazio = (v) => v === undefined || v === null || v === '' || (Array.isArray(v) && !v.length);
const gaDizer = (v) => { const t = gaVazio(v) ? 'vazio' : v === true ? 'sim' : v === false ? 'não' : Array.isArray(v) ? v.join(', ') : typeof v === 'object' ? 'outra lista' : String(v); return t.length > 160 ? t.slice(0, 160) + '…' : t; };
class GaErro extends Error {}
/** Ânima na hora: o pedido não entra sozinho. Fica no conector, e a pessoa decide em Buscar. */
class GaEspera extends Error {}
/** Depois de um pedido da conversa, neste aparelho. */
const gaVolta = () => (RG ? 'Dá para voltar atrás por ' + RG_DIAS + ' dias, em Desfazer mudanças da conversa.' : 'Não dá para desfazer.');
/** O servidor da loja não respondeu: a mudança continua no conector para a próxima busca. */
class GaDepois extends Error {}
const gaFalta = (oque) => { throw new GaErro(oque); };
/**
 * Troca campos sem passar por cima do que foi escrito aqui. ler(campo) e por(campo, valor) dizem onde ficam.
 * antes: o que o Claude conhecia. Campo que ele não conhecia só entra direto se estiver vazio aqui.
 */
async function gaCampos(p, oque, ler, por, nome, dizer) {
  const [ele, dele] = p.deGpt ? ['o ChatGPT', 'do ChatGPT'] : p.deMuse ? ['a Muse', 'da Muse'] : ['o Claude', 'do Claude'], antes = p.antes || {}, muda = [], briga = [], livre = !p.antes, ver = dizer || ((c, v) => gaDizer(v)); // sem antes: é novo, nada a comparar
  Object.entries(p.valores).forEach(([c, v]) => { const a = ler(c); if (gaMesmo(a, v)) return; muda.push(c); if (!livre && !(c in antes ? gaMesmo(a, antes[c]) : gaVazio(a))) briga.push(c); });
  if (!muda.length) return 'nada';
  let troca = true;
  if (briga.length && p.auto) throw new GaEspera('aqui está diferente do que ' + ele + ' conhecia');
  if (briga.length) {
    const lista = briga.slice(0, 4).map((c) => (nome ? nome(c) : c) + ': aqui, ' + ver(c, ler(c)) + '; ' + dele + ', ' + ver(c, p.valores[c]));
    troca = !!(await perguntar('Em ' + oque + ', aqui está diferente do que ' + ele + ' conhecia. ' + lista.join('. ') + '.' + (briga.length > 4 ? ' E mais ' + (briga.length - 4) + '.' : '') + ' Trocar pelo ' + dele + '?', { sim: 'Trocar', nao: 'Deixar o meu' }));
  }
  const vao = muda.filter((c) => troca || !briga.includes(c));
  vao.forEach((c) => por(c, p.valores[c]));
  return vao.length ? 'feito' : 'recusado';
}
const GA_NOMES = { nome: 'nome', nasc: 'nascimento', hora: 'hora', lugar: 'lugar', notas: 'anotações', nota: 'anotação', pergunta: 'pergunta', tema: 'tema', data: 'data', recado: 'recado', proxima: 'próxima consulta', mensagem: 'recado pronto', encerrada: 'encerrada', consulenteId: 'de quem é', cliente: 'nome', qtd: 'quantidade', porLinha: 'cartas por linha', papeis: 'papéis', titulo: 'título', subtitulo: 'subtítulo', texto: 'texto', modos: 'oráculos' };
const gaNome = (c) => GA_NOMES[c] || c.replace('estilo.', 'aparência, ');
const gaConsulta = (id) => consultas.find((q) => q.id === id) || gaFalta('essa consulta não está mais aqui');
const gaTiragem = (id) => historico.find((h) => h.id === id) || (leitura && leitura.id === id ? leitura : gaFalta('essa tiragem não está mais aqui'));
const gaMaterial = (id) => materiais.find((m) => m.id === id) || gaFalta('esse material não está mais aqui');
const gaBaralho = (id) => acharBaralho(id) || gaFalta('esse baralho não está mais aqui');
/** O que o app vai comparar da próxima vez que a mesma consulta vier: já é o valor novo. */
function gaAnotarVinda(qid, campos) { const t = guardado(FC_VINDAS, {}); if (!t[qid]) return; Object.assign(t[qid].campos, campos); guardar(FC_VINDAS, t); }
const gaTempo = (v) => { const [a, m, d, h, min] = v.split(/[- :]/).map(Number); return new Date(a, m - 1, d, h || 0, min || 0).getTime(); };
function gaPaginas(l) {
  return l.flatMap((p) => {
    if (p.tipo === 'capa') return [{ tipo: 'capa', titulo: p.titulo || 'Leitura de Tarot', subtitulo: p.subtitulo || '', cliente: p.cliente || '', data: true }];
    if (p.tipo === 'texto') return [{ tipo: 'texto', titulo: p.titulo || '', texto: p.texto || '' }];
    const h = gaTiragem(p.tiragem);
    if (p.tipo === 'tiragem') return [Object.assign(paginaDaTiragem(h), { texto: p.texto || '' }, p.titulo ? { titulo: p.titulo } : {})];
    return paginasDasCartas(h).map((x, i) => Object.assign(x, { texto: (p.textos && p.textos[i]) || '' }));
  });
}
function gaEstilo(m, e) {
  const t = e.tema && TEMAS.find((x) => x.id === e.tema);
  Object.assign(m.estilo, e, t ? { fundo: t.fundo, texto: t.texto, destaque: t.destaque } : {});
}
/** Baralho que o Claude já usa: vai de novo, com os nomes certos. */
async function gaReenviar(id) { await muReenviar(id); await gpReenviar(id); const b = acharBaralho(id); if (!b || !cnBaralhos()[id] || cnMandandoBaralho) return; cnMandandoBaralho = true; try { await cnMandarBaralho(b); } catch (e) { /* o botão Atualizar no Claude continua lá */ } finally { cnMandandoBaralho = false; } }
/** O pedido já foi mostrado e confirmado na conversa, com código: no Ânima na hora, não se pergunta outra vez. */
const gaPerguntar = (p, sim, extra) => (p.auto ? Promise.resolve(true) : perguntar((p.deGpt ? 'O ChatGPT pediu: ' : p.deMuse ? 'A Muse propôs: ' : 'O Claude pediu: ') + p.frase + (extra ? ' ' + extra : ''), { sim, nao: 'Não fazer' }));
function gaCobranca(p) {
  const l = [leituraNaMesa, leitura].concat(historico).find((h) => h && (h.cobrancas || []).some((c) => c.id === p.alvo));
  return l ? { l, c: l.cobrancas.find((c) => c.id === p.alvo) } : gaFalta('essa cobrança não está mais aqui');
}
function gaCobrancaGravar(l) { csGravarLeitura(l.id, { cobrancas: l.cobrancas }); agendarEnvio(l); if (telaAtual === 'mesa' && leituraNaMesa && leituraNaMesa.id === l.id) mostrarCobrancas(); liberarDepoisDaEntrada(l); }
const gaTirarTiragem = (id) => { historico = historico.filter((h) => h.id !== id); guardar('tarot.historico', historico); };

// cada operação devolve 'feito', 'recusado' ou 'nada'
const GA_OPS = {
  'ficha.criar': async (p) => {
    const v = p.valores;
    if (csPorNome(v.nome) && p.auto) throw new GaEspera('já há aqui uma ficha com esse nome');
    if (csPorNome(v.nome) && !(await gaPerguntar(p, 'Criar outra', 'Aqui já há uma ficha com esse nome.'))) return 'recusado';
    consulentes.push(Object.assign({ id: gaNovo(p, 'c'), criado: Date.now() }, v)); csSalvarC(); return 'feito';
  },
  'ficha.editar': async (p) => { const c = csConsulente(gaFicha(p.alvo)) || gaFalta('essa ficha não está mais aqui'); const r = await gaCampos(p, 'a ficha de ' + c.nome, (k) => c[k], (k, v) => { c[k] = v; }, gaNome); csSalvarC(); return r; },
  'ficha.juntar': async (p) => {
    const fica = csConsulente(gaFicha(p.alvo)), some = csConsulente(gaFicha(p.valores.de));
    if (!fica || !some) gaFalta('uma das fichas não está mais aqui');
    if (fica === some) return 'nada';
    if (!(await gaPerguntar(p, 'Juntar', gaVolta()))) return 'recusado';
    gaJuntar(fica, some); return 'feito';
  },
  'ficha.apagar': async (p) => {
    const c = csConsulente(p.alvo); // só a ficha pedida: se foi juntada a outra, a outra fica
    if (!c) return 'nada';
    if (!(await gaPerguntar(p, 'Apagar', 'Aqui são ' + csPlural(csConsultasDe(c.id).length, 'consulta', 'consultas') + '. As tiragens de cartas continuam em Tiragens guardadas. ' + gaVolta()))) return 'recusado';
    csApagarConsulente(c); return 'feito';
  },
  'consulta.editar': async (p) => {
    const q = gaConsulta(p.alvo), passar = p.valores.consulenteId && gaFicha(p.valores.consulenteId);
    if (passar && !csConsulente(passar)) gaFalta('a ficha de destino não está mais aqui');
    const v = Object.assign({}, p.valores, passar ? { consulenteId: passar } : {}), antes = Object.assign({}, p.antes);
    if (v.data) v.data = gaTempo(v.data);
    if (antes.data) { const t = gaTempo(antes.data); antes.data = Math.floor(t / 60000) === Math.floor(q.data / 60000) ? q.data : t; } // o Claude conhece até o minuto
    antes.consulenteId = antes.consulenteId ? gaFicha(antes.consulenteId) : q.consulenteId;
    antes.encerrada = !!q.encerrada;
    const r = await gaCampos({ valores: v, antes, auto: p.auto, deMuse: p.deMuse, deGpt: p.deGpt }, 'a consulta de ' + csNomeDe(q) + ', ' + csData(q.data), (k) => (k === 'encerrada' ? !!q.encerrada : q[k]), (k, x) => {
      if (k === 'encerrada') { q.encerrada = x ? Date.now() : 0; if (x && consultaAtivaId === q.id) csDefinirAtiva(null); return; }
      if (k === 'data') { const d = x - q.data; historico.forEach((h) => { if (h.consultaId === q.id) h.data += d; }); q.itens.forEach((i) => { i.data += d; }); }
      if (k === 'consulenteId') { const de = csConsulente(q.consulenteId), para = csConsulente(x); historico.forEach((h) => { if (h.consultaId !== q.id) return; h.consulenteId = x; if (!h.cliente || (de && h.cliente === de.nome)) h.cliente = para.nome; if (!h.nomeCompleto || (de && h.nomeCompleto === de.nome)) h.nomeCompleto = para.nome; }); }
      q[k] = x;
      if (k === 'proxima') q.proximaFeita = false;
      if (['recado', 'nota', 'proxima', 'mensagem'].includes(k)) gaAnotarVinda(q.id, { [k]: x });
    }, gaNome, (k, x) => (k === 'data' ? fcDataHora(x) : k === 'consulenteId' ? (csConsulente(x) || { nome: 'ninguém' }).nome : gaDizer(x)));
    csSalvarQ(); guardar('tarot.historico', historico); return r;
  },
  'item.editar': async (p) => {
    const q = gaConsulta(p.consulta), x = csItensDe(q).find((i) => i.id === p.alvo) || gaFalta('esse resultado não está mais aqui');
    const r = await gaCampos(p, x.titulo, (k) => x[k], (k, v) => { fcGravarCampo(q, x.id + '|' + k, v); gaAnotarVinda(q.id, { [x.id + '|' + k]: v }); }, gaNome);
    csSalvarQ(); return r;
  },
  'item.apagar': async (p) => {
    const q = gaConsulta(p.consulta), x = csItensDe(q).find((i) => i.id === p.alvo);
    if (!x) return 'nada';
    if (!(await gaPerguntar(p, 'Apagar', (x.k === 'leitura' ? 'A tiragem some também de Tiragens guardadas. ' : '') + gaVolta()))) return 'recusado';
    if (x.k === 'leitura') gaTirarTiragem(x.id); else { q.itens = q.itens.filter((i) => i.id !== x.id); csImgApagar([x.id]); }
    csSalvarQ(); return 'feito';
  },
  'consulta.apagar': async (p) => {
    const q = consultas.find((x) => x.id === p.alvo);
    if (!q) return 'nada';
    if (!(await gaPerguntar(p, 'Apagar', 'Aqui são ' + csPlural(csItensDe(q).length, 'resultado', 'resultados') + '. As tiragens de cartas continuam em Tiragens guardadas. ' + gaVolta()))) return 'recusado';
    csApagarConsulta(q); return 'feito';
  },
  'guardada.editar': async (p) => { const h = gaTiragem(p.alvo); return gaCampos(p, 'a tiragem ' + h.tiragem.nome, (k) => h[k], (k, v) => csGravarLeitura(h.id, { [k]: v }), gaNome); },
  'guardada.apagar': async (p) => {
    if (!historico.some((h) => h.id === p.alvo)) return 'nada';
    if (!(await gaPerguntar(p, 'Apagar', gaVolta()))) return 'recusado';
    gaTirarTiragem(p.alvo); return 'feito';
  },
  'baralho.criar': async (p) => {
    const v = p.valores, b = { id: gaNovo(p, 'b').slice(0, 40), nome: v.nome, criado: Date.now(), prox: v.cartas.length + 1, cartas: v.cartas.map((c, i) => ({ id: 'k' + (i + 1), nome: c.nome, descricao: c.descricao })), fotos: {} };
    if (!salvarBaralho(b)) gaFalta('não consegui guardar o baralho');
    carregarBaralhos(); return 'feito';
  },
  'baralho.nome': async (p) => { const b = gaBaralho(p.alvo), r = await gaCampos(p, 'o baralho ' + b.nome, (k) => b[k], (k, v) => { b[k] = v; }, gaNome); salvarBaralho(b); carregarBaralhos(); await gaReenviar(p.alvo); return r; },
  'baralho.cartas': async (p) => {
    const b = gaBaralho(p.alvo), carta = (ch) => acharCarta(b, ch.split('|')[0]), v = Object.fromEntries(Object.entries(p.valores).filter(([ch]) => carta(ch)));
    if (!Object.keys(v).length) gaFalta('essas cartas não estão mais no baralho');
    const r = await gaCampos({ valores: v, antes: p.antes, auto: p.auto, deMuse: p.deMuse, deGpt: p.deGpt }, b.nome, (ch) => carta(ch)[ch.split('|')[1]], (ch, x) => { const [id, campo] = ch.split('|'); carta(ch)[campo] = x; if (b.embutido) (nomesEmbutidos[b.id] = nomesEmbutidos[b.id] || {})[id] = x; }, (ch) => carta(ch).nome + ', ' + (ch.endsWith('|nome') ? 'nome' : 'descrição'));
    if (b.embutido) guardar('tarot.nomesEmbutidos', nomesEmbutidos); else salvarBaralho(b);
    carregarBaralhos(); if (!b.embutido) await gaReenviar(p.alvo); return r;
  },
  'baralho.mais': async (p) => {
    const b = gaBaralho(p.alvo);
    let n = Math.max(b.prox || 1, ...b.cartas.map((c) => Number(String(c.id).replace(/\D/g, '')) + 1 || 1));
    p.valores.cartas.forEach((c) => b.cartas.push({ id: 'k' + n++, nome: c.nome, descricao: c.descricao }));
    b.prox = n;
    if (!salvarBaralho(b)) gaFalta('não consegui guardar o baralho');
    carregarBaralhos(); await gaReenviar(p.alvo); return 'feito';
  },
  'baralho.tirar': async (p) => {
    const b = gaBaralho(p.alvo), i = b.cartas.findIndex((c) => c.id === p.valores.carta);
    if (i < 0) return 'nada';
    if (!(await gaPerguntar(p, 'Tirar', gaVolta()))) return 'recusado';
    A.apagarFoto(b.id, b.cartas[i].id); b.cartas.splice(i, 1); salvarBaralho(b); carregarBaralhos(); if (b.cartas.length) await gaReenviar(p.alvo); return 'feito';
  },
  'baralho.apagar': async (p) => {
    const b = acharBaralho(p.alvo);
    if (!b || b.embutido) return 'nada';
    if (!(await gaPerguntar(p, 'Apagar', gaVolta()))) return 'recusado';
    apagarBaralhoDaqui(b); await cnLimparBaralhos(); return 'feito';
  },
  'tiragem.salvar': async (p) => {
    const t = p.alvo ? minhasTiragens.find((x) => x.id === p.alvo) || gaFalta('essa tiragem não está mais aqui') : { id: 'minha-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 4) };
    const r = await gaCampos(p, 'a tiragem ' + (t.nome || p.valores.nome), (k) => t[k], (k, v) => { t[k] = v; }, gaNome);
    if ((t.papeis || []).length !== t.qtd) t.papeis = [];
    if (!p.alvo) minhasTiragens.push(t);
    guardar('tarot.minhasTiragens', minhasTiragens); return r;
  },
  'tiragem.apagar': async (p) => {
    if (!minhasTiragens.some((t) => t.id === p.alvo)) return 'nada';
    if (!(await gaPerguntar(p, 'Apagar'))) return 'recusado';
    minhasTiragens = minhasTiragens.filter((t) => t.id !== p.alvo); guardar('tarot.minhasTiragens', minhasTiragens);
    if (CFG.tiragem === p.alvo) { CFG.tiragem = 'livre'; salvarCfg(); }
    return 'feito';
  },
  'combo.salvar': async (p) => {
    const c = CFG.combo = CFG.combo || {}; c.modelos = c.modelos || [];
    cfCombo(p.valores.modos);
    const m = p.alvo ? c.modelos.find((x) => x.id === p.alvo) || gaFalta('esse combo não está mais aqui') : { id: 'm' + Date.now().toString(36) + Math.random().toString(36).slice(2, 4) };
    const r = await gaCampos(p, 'o combo ' + (m.nome || p.valores.nome), (k) => (k === 'modos' && m.modos ? cfCombo(m.modos) : m[k]), (k, v) => { m[k] = v; }, gaNome);
    if (!p.alvo) c.modelos.push(m);
    salvarCfg(); return r;
  },
  'combo.apagar': async (p) => {
    const c = CFG.combo || {};
    if (!(c.modelos || []).some((m) => m.id === p.alvo)) return 'nada';
    if (!(await gaPerguntar(p, 'Apagar', 'As consultas já feitas com ele continuam.'))) return 'recusado';
    c.modelos = c.modelos.filter((m) => m.id !== p.alvo); if (c.modeloId === p.alvo) c.modeloId = 'padrao';
    salvarCfg(); return 'feito';
  },
  'material.criar': async (p) => {
    const estilo = cfEstilo(p.valores.estilo), paginas = gaPaginas(p.valores.paginas), m = novoMaterial(p.valores.nome);
    m.id += Math.random().toString(36).slice(2, 4);
    if (paginas.length) m.paginas = (paginas.some((x) => x.tipo === 'capa') ? [] : m.paginas).concat(paginas);
    gaEstilo(m, estilo); salvarMateriais(); return 'feito';
  },
  'material.editar': async (p) => {
    const m = gaMaterial(p.alvo), e = {}; Object.entries(p.valores).forEach(([k, v]) => { if (k.startsWith('estilo.')) e[k.slice(7)] = v; }); cfEstilo(e);
    const r = await gaCampos(p, 'o material ' + m.nome, (k) => (k.startsWith('estilo.') ? m.estilo[k.slice(7)] : m[k]), (k, v) => { if (k.startsWith('estilo.')) gaEstilo(m, { [k.slice(7)]: v }); else m[k] = v; }, gaNome);
    m.mudado = Date.now(); salvarMateriais(); return r;
  },
  'material.mais': async (p) => { const m = gaMaterial(p.alvo); m.paginas.push(...gaPaginas(p.valores.paginas)); m.mudado = Date.now(); salvarMateriais(); return 'feito'; },
  'material.pagina': async (p) => {
    const m = gaMaterial(p.alvo), x = m.paginas[p.era.n];
    if (!x || x.tipo !== p.era.tipo) gaFalta('as páginas mudaram de ordem aqui');
    const r = await gaCampos(p, 'a página ' + (p.era.n + 1) + ' de ' + m.nome, (k) => x[k], (k, v) => { x[k] = v; }, gaNome); m.mudado = Date.now(); salvarMateriais(); return r;
  },
  'material.tirar': async (p) => {
    const m = gaMaterial(p.alvo), v = p.valores, e = (x) => x && x.tipo === v.tipo && (x.titulo || '') === v.titulo, iguais = m.paginas.map((x, i) => (e(x) ? i : -1)).filter((i) => i >= 0);
    const n = e(m.paginas[v.n]) ? v.n : iguais.length === 1 ? iguais[0] : gaFalta('não sei mais qual é a página: a ordem mudou aqui');
    if (!(await gaPerguntar(p, 'Apagar', 'Aqui: ' + descreverPagina(m.paginas[n], n) + '.'))) return 'recusado';
    m.paginas.splice(n, 1); m.mudado = Date.now(); salvarMateriais(); return 'feito';
  },
  'material.apagar': async (p) => {
    if (!materiais.some((m) => m.id === p.alvo)) return 'nada';
    if (!(await gaPerguntar(p, 'Apagar', 'Os PDFs já mandados não somem. ' + gaVolta()))) return 'recusado';
    materiais = materiais.filter((m) => m.id !== p.alvo); salvarMateriais(); if (matAberto === p.alvo) matAberto = null;
    return 'feito';
  },
  'cobranca.criar': async (p) => {
    const l = gaTiragem(p.alvo), v = p.valores;
    if (!(v.valor >= 1)) gaFalta('o valor está errado');
    if (!chavePixNormal()) gaFalta('falta a sua chave Pix, em Perfil e ajustes, Pagamentos e arquivo');
    if (v.tipo === 'entrada' && entradaPendente(l)) gaFalta('já há uma entrada esperando pagamento');
    if (!(await gaPerguntar(p, 'Criar a cobrança', linkValido(l) ? 'Ela aparece no link da mesa, que está valendo.' : ''))) return 'recusado';
    const c = { id: 'c' + Date.now().toString(36), tipo: v.tipo === 'entrada' ? 'entrada' : 'extra', valor: v.valor, jeito: 'pix', status: 'aguardando', criada: Date.now(), desc: v.desc || '' };
    c.ref = 'anima-' + l.id + '-' + c.id; c.pix = pixCopiaECola(c.valor, c.id.toUpperCase());
    l.cobrancas = (l.cobrancas || []).concat([c]); gaCobrancaGravar(l); return 'feito';
  },
  'cobranca.pago': async (p) => {
    const { l, c } = gaCobranca(p);
    if (c.status !== 'aguardando') return 'nada';
    if (c.jeito !== 'pix') gaFalta('cobrança do Mercado Pago se confere na mesa');
    if (!(await gaPerguntar(p, 'Conferi no banco: recebida', c.tipo === 'entrada' ? 'O link da mesa passa a mostrar as cartas.' : ''))) return 'recusado';
    c.status = 'pago'; c.paga = Date.now(); gaCobrancaGravar(l); return 'feito';
  },
  'cobranca.cancelar': async (p) => {
    const { l, c } = gaCobranca(p);
    if (c.status !== 'aguardando') return 'nada';
    if (!(await gaPerguntar(p, 'Cancelar a cobrança', c.tipo === 'entrada' ? 'O link da mesa passa a mostrar as cartas.' : ''))) return 'recusado';
    c.status = 'cancelada'; gaCobrancaGravar(l); return 'feito';
  },
  'ajustes.mudar': async (p) => {
    Object.entries(p.valores).forEach(([id, v]) => { try { cfAjusteValor(id, v); } catch (e) { gaFalta(e.message.replace(/\.$/, '')); } if (v === 'meu' && !CFG.somMeu) gaFalta('não há som seu escolhido neste aparelho'); });
    const r = await gaCampos(p, 'os ajustes', gaLer, gaPor, (id) => cfAjuste(id).nome, (id, v) => (v === undefined ? 'padrão' : cfAjusteFala(id, v)));
    salvarCfg(); aplicarAparencia(); aplicarExplicacoes(); aplicarEconomia(); aplicarMesaEsconde(); return r;
  }
};
/** O id do que um pedido cria sai do pedido: se ele entrar de novo depois de uma queda, é o mesmo. */
const gaNovo = (p, letra) => letra + String(p.pid || Date.now().toString(36) + Math.random().toString(36).slice(2, 5)).toLowerCase().replace(/[^a-z0-9]/g, '');
/** A cópia de antes: do que está guardado, sozinha (desfazer.js); do baralho, aqui. */
function gaCopiar(p) {
  if (!RG || p.op === 'importar') return;
  if (!rgAbrir({ id: p.pid, frase: p.frase, op: p.op, de: p.deGpt ? 'o ChatGPT' : p.deMuse ? 'a Muse' : 'o Claude' })) { if (p.auto || /apagar|juntar|tirar/.test(p.op)) throw new GaEspera('falta espaço para guardar a cópia que desfaz'); return; }
  rgTx.alvo = p.alvo;
  const b = /^baralho\./.test(p.op) && acharBaralho(p.alvo); if (!b || b.embutido) return;
  const pasta = /apagar|tirar/.test(p.op);
  if (pasta && !RG.regBaralho(rgTx.id, b.id)) { rgDesistir(); throw new GaEspera('falta espaço para guardar a cópia das fotos'); }
  rgTx.baralho = { id: b.id, pasta, antes: structuredClone(dadosDoBaralho(b)) }; rgGravar(rgTx);
}
function gaCopiado(p) {
  if (!rgTx || !rgTx.baralho) return;
  const b = acharBaralho(p.alvo), x = rgTx.baralho; x.dif = rgDif(JSON.parse(JSON.stringify(x.antes)), b ? JSON.parse(JSON.stringify(dadosDoBaralho(b))) : undefined); delete x.antes;
}
/** De que consulta fala um pedido, ou vazio se não é de consulta. */
const gaDaConsulta = (p) => (/^consulta\./.test(p.op) ? p.alvo : /^item\./.test(p.op) ? p.consulta : '');
/** De onde vêm os pedidos. A caixa da Muse tem a sua (conector-muse.js): pode(p) devolve o motivo se o pedido não pode entrar. */
const GA_CLAUDE = { k: () => fcCofre().k, ligada: (id) => fnLigada(id), pedir: (...a) => cnPedir(...a), sincronizar: () => fnSincronizar(), pode: () => '', onde: 'Perfil e ajustes, Assistentes, Claude, O que o Claude pode fazer' };
/** Aplica os pedidos, um a um. Devolve as frases do que aconteceu. */
async function gaReceberPedidos(l, caixa = GA_CLAUDE, auto = null) {
  if (l.length) await caixa.sincronizar().catch(() => {}); // a função pode ter sido ligada ou desligada na conversa
  const f = [], fizemos = [], conta = { recusado: 0, outro: 0, desligada: 0, ruim: 0, deLa: 0 }, parados = new Set(), cel = !!cnCel(), espera = (p, motivo) => { if (auto) auto.espera.push({ id: auto.x, frase: p.frase, motivo }); };
  for (const x of l.sort((a, b) => a.quando - b.quando)) {
    let p; try { p = await cofreDecifrar(caixa.k(), x.cif); } catch (e) { conta.ruim++; continue; }
    if (auto) { p.auto = true; auto.x = x.id; } else delete p.auto;
    p.pid = x.id;
    if (caixa.muse) p.deMuse = true; else delete p.deMuse; if (caixa.gpt) p.deGpt = true; else delete p.deGpt;
    // no conector do celular, este computador só aplica o que é das consultas que ele mandou; e o celular deixa essas para cá
    const de = gaDaConsulta(p), minha = cel && cnMinha(de);
    if (cel ? !minha : cnDeComputador(de)) { conta.deLa++; continue; }
    if (minha) { if (p.op.startsWith('consulta.')) p.alvo = minha; else p.consulta = minha; cnCelMeus.add('/api/pedido/' + x.id); }
    if (p.perfil && p.perfil !== perfilId && perfis.some((y) => y.id === p.perfil)) { conta.outro++; espera(p, 'é de outro perfil'); continue; }
    if (!GA_OPS[p.op]) { f.push('Um pedido precisa de uma versão mais nova do Ânima: ' + p.frase); continue; }
    if (!caixa.ligada(p.funcao)) { conta.desligada++; espera(p, 'a função está desligada em ' + caixa.onde); continue; }
    const alvos = [p.alvo, p.consulta, (p.valores || {}).de, (p.valores || {}).consulenteId].filter(Boolean);
    if (parados.has(p.op) || alvos.some((a) => parados.has(a))) { espera(p, 'espera o pedido anterior'); continue; } // na ordem: o seguinte espera o que não entrou
    const feitos = guardado(GA_FEITOS, {});
    if (!feitos[x.id]) {
      let r;
      try { const nao = caixa.pode(p); if (nao) gaFalta(nao); if (auto) nhAberto(p); gaCopiar(p); r = await GA_OPS[p.op](p, caixa); } catch (e) {
        if (e instanceof GaEspera || e instanceof GaDepois) rgDesistir();
        if (e instanceof GaEspera) { alvos.forEach((a) => parados.add(a)); espera(p, e.message); continue; }
        if (e instanceof GaDepois) { parados.add(p.op); if (auto) auto.tentar = true; f.push('Ainda não entrou: ' + p.frase + ' ' + e.message + ' Continua esperando. Busque de novo depois.'); continue; } r = 'erro'; f.push('Não fiz: ' + p.frase + ' Motivo: ' + (e instanceof GaErro ? '' : 'erro do app, ') + e.message + '.'); }
      if (r === 'feito') fizemos.push(p.frase); else if (r === 'recusado') conta.recusado++;
      feitos[x.id] = Date.now();
      guardar(GA_FEITOS, Object.fromEntries(Object.entries(feitos).sort((a, b) => b[1] - a[1]).slice(0, 300)));
      gaCopiado(p); rgFechar(r === 'recusado');
    }
    await caixa.pedir('DELETE', '/api/pedido/' + x.id);
  }
  if (fizemos.length) f.unshift(csPlural(fizemos.length, 'mudança feita', 'mudanças feitas') + ': ' + fizemos.slice(0, 3).join(' ') + (fizemos.length > 3 ? ' E mais ' + (fizemos.length - 3) + '.' : ''));
  if (conta.recusado) f.push(csPlural(conta.recusado, 'mudança não feita', 'mudanças não feitas') + ', como você escolheu');
  if (conta.outro) f.push(csPlural(conta.outro, 'mudança é', 'mudanças são') + ' de outro perfil. Abra o outro perfil e busque lá');
  if (conta.deLa) f.push(csPlural(conta.deLa, 'mudança pedida espera', 'mudanças pedidas esperam') + (cel ? ' o celular. Busque lá' : ' o computador que mandou a consulta. Busque lá'));
  if (conta.desligada) f.push(csPlural(conta.desligada, 'mudança espera', 'mudanças esperam') + ' uma função desligada em ' + caixa.onde);
  if (conta.ruim) f.push(csPlural(conta.ruim, 'mudança não abriu', 'mudanças não abriram') + ' com a sua senha');
  return f.map((t) => t.replace(/\.$/, ''));
}

// ---------------------------------------------------------------- a caixa do envio e a tela inicial
const mostrarFichasAntesGerir = PREPARAR.claude;
PREPARAR.claude = () => { mostrarFichasAntesGerir(); $('fc-retrato').checked = gaVai(); };
$('fc-retrato').onchange = async () => {
  const quer = $('fc-retrato').checked, por = (v) => { const t = guardado(GA_MANDAR, {}); if (v) t[perfilId] = true; else delete t[perfilId]; guardar(GA_MANDAR, t); }, desfazer = (t) => { $('fc-retrato').checked = !quer; falar(t, true); };
  if (quer && !fcCofre()) { desfazer('Crie a senha primeiro.'); return; }
  if (quer && !(await perguntar('Mandar os ajustes, os baralhos, as suas tiragens, os combos, os materiais, as tiragens guardadas e as cobranças deste perfil? Vai cifrado. Tiragens e materiais têm dados de outras pessoas, e o que o Claude ler fica no histórico da conversa.', { sim: 'Mandar' }))) { $('fc-retrato').checked = false; $('fc-retrato').focus(); return; }
  por(quer);
  try { await gaSincronizar(); falar(quer ? 'Ligado. Já foi para o conector, e as mudanças vão sozinhas.' : 'Desligado. Saiu do servidor, e aqui continua.', true); } catch (e) {
    if (quer) { por(false); desfazer('Não consegui mandar: ' + fcErro(e) + '. Continua desligado.'); } else falar('Desligado, mas não consegui tirar do servidor agora. Vou tentar de novo quando a tela inicial abrir.', true);
  }
};
let gaVez = 0;
function gaQuieto() {
  if (cnCel() || !fcCofre() || Date.now() - gaVez < 120000 || (!gaVai() && !Object.keys(guardado(GA_FORAM, {})).length)) return;
  gaVez = Date.now();
  setTimeout(() => gaSincronizar().catch(() => {}), 3500);
}
const prepararInicioAntesGerir = PREPARAR.inicio;
PREPARAR.inicio = () => { prepararInicioAntesGerir(); gaQuieto(); };
gaQuieto();

// até a 1.63, a tiragem de apoio podia vir com o título repetido
(() => { let n = 0; historico.forEach((h) => { const t = h && h.tiragem && h.tiragem.nome; if (t && fcSemRepetir(t) !== t) { h.tiragem.nome = fcSemRepetir(t); n++; } }); if (n) guardar('tarot.historico', historico); })();
