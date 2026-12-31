// A página do app (o nome dele está em nome.js). Fala com o Java por Caixa.pedir(id, ação, json) e recebe em caixaVolta(id, ok, json).
// A chave de quem é dono nunca chega aqui: é o Java que põe a chave no pedido e que pede a digital antes de aprovar ou recusar.
'use strict';

// ---------------------------------------------------------------- ponte
let seq = 0; const esperas = {};
function pedir(acao, args) { return new Promise((ok, nao) => { const id = 'p' + (++seq); esperas[id] = { ok, nao }; window.Caixa.pedir(id, acao, JSON.stringify(args || {})); }); }
window.caixaVolta = (id, ok, dado) => { const e = esperas[id]; if (!e) return; delete esperas[id]; if (!ok) return e.nao(new Error(dado || 'erro')); let v = null; try { v = JSON.parse(dado); } catch (x) { v = dado; } e.ok(v); };
const rede = (metodo, caminho, corpo) => pedir('rede', { metodo, caminho, corpo });

// ---------------------------------------------------------------- utilidades
const $ = (s) => document.querySelector(s), tela = $('#tela');
/** Quem e o que esta caixa tem: assistentes, apps, servidores e repositório. Vem do servidor (cadastro), com cópia no Java. Nada disto é fixo na página. */
let CAD = { assistentes: [], apps: [], servidores: [], outros_fluxos: [], repositorio: '', principal: 'main', trabalho: '', em: -2 };
const ELAS = [], SERVIDORES = [], NOMES = {}, CORES = ['claude', 'muse', 'cor3', 'cor4', 'cor5', 'cor6'], DE_COR = {}; // SERVIDORES: [apelido, nome]
/** O nome de quem fala. Assistente que saiu do cadastro continua nos recados antigos, pelo apelido. */
const NOME = new Proxy(NOMES, { get: (o, k) => (k in o ? o[k] : typeof k === 'string' && k ? k[0].toUpperCase() + k.slice(1) : undefined) });
function usarCadastro(c) {
  CAD = c; ELAS.splice(0, ELAS.length, ...c.assistentes.map((x) => x.id)); SERVIDORES.splice(0, SERVIDORES.length, ...c.servidores.map((x) => [x.id, x.nome]));
  for (const k of Object.keys(NOMES)) delete NOMES[k]; Object.assign(NOMES, { dono: 'Você', caixa: 'A caixa' }, Object.fromEntries(c.assistentes.map((x) => [x.id, x.nome])));
  for (const k of Object.keys(DE_COR)) delete DE_COR[k]; Object.assign(DE_COR, { dono: 'dono' }, Object.fromEntries(ELAS.map((q, n) => [q, CORES[n % CORES.length]])));
  mandarVozes(); // quem entra no cadastro ganha voz também nos avisos falados
}
const corDe = (q) => DE_COR[q] || 'caixa', ela = (q) => CAD.assistentes.find((x) => x.id === q) || { id: q, nome: NOME[q], artigo: '', jeito: 'mcp', sino: '', papel: '' };
const quemFaz = () => CAD.assistentes.find((x) => x.papel === 'executa'), quemPede = () => CAD.assistentes.find((x) => x.papel === 'pede'), aLoja = () => CAD.servidores.find((x) => x.loja);
const idFaz = () => { const x = quemFaz(); if (!x) throw new Error('Nenhuma assistente faz os pedidos. Escolha uma em Mais, Cadastro.'); return x.id; };
/** Os textos da página dizem Claude, para quem faz os pedidos, e Muse, para quem pede com a senha. Aqui entram os nomes de verdade, com o artigo que a pessoa escolheu; sem artigo, a frase não supõe nada. */
function nos(t) {
  const f = quemFaz(), p = quemPede(), n = p ? p.nome : 'assistente que pede', a = p ? p.artigo : 'a'; if (a !== 'a') t = t.replace(/ com ela\b/g, ' com \u0002').replace(/ a ela\b/g, ' a \u0002').replace(/\bEla (passa|usa|está)/g, '\u0002 $1');
  const de = { a: a ? a + ' ' : '', da: a ? 'd' + a + ' ' : 'de ', à: { a: 'à ', o: 'ao ' }[a] || 'a ', pela: a ? 'pel' + a + ' ' : 'por ' };
  return t.replace(/(?<!\p{L})(da|à|a|A|pela) Muse(?!\p{L})/gu, (x, y) => { const z = de[y.toLowerCase()]; return (y === 'A' ? z.toUpperCase() : z) + '\u0002'; }).replace(/(?<!\p{L})Muse(?!\p{L})/gu, '\u0002').replace(/(?<!\p{L})Claude(?!\p{L})/gu, '\u0001').replace(/\u0001/g, f ? f.nome : 'a assistente que faz os pedidos').replace(/\u0002/g, n);
}
const plural = (n, um, v) => n + ' ' + (n === 1 ? um : v);
/** Monta um elemento. Texto sempre como texto: nada do que veio da caixa vira código. */
function el(tag, at, ...filhos) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(at || {})) { if (v === undefined || v === null || v === false) continue; if (k === 'ao') e.addEventListener('click', v); else if (k === 'cls') e.className = v; else if (k in e && typeof v !== 'string') e[k] = v; else e.setAttribute(k, v === true ? '' : v); }
  e.append(...filhos.flat(Infinity).filter((x) => x !== null && x !== undefined && x !== false && x !== ''));
  return e;
}
const botao = (texto, ao, cls, falado) => el('button', { type: 'button', ao, cls, 'aria-label': falado }, texto);
const larga = (texto, valor, ao) => el('button', { type: 'button', cls: 'larga', ao }, el('span', {}, texto), valor && el('span', { cls: 'valor' }, el('span', { cls: 'so-leitor' }, ', '), valor));
let relogioFala, relogioAviso;
function falar(t, soVoz) {
  const s = $('#status'), a = $('#aviso'); s.textContent = '';
  setTimeout(() => { s.textContent = t; }, 60);   // a espera faz o leitor perceber até o texto repetido
  clearTimeout(relogioFala); relogioFala = setTimeout(() => { s.textContent = ''; }, 2500 + t.length * 60);
  clearTimeout(relogioAviso); a.classList.remove('visivel'); if (soVoz) return; // já está escrito na tela
  a.textContent = t; a.classList.add('visivel'); relogioAviso = setTimeout(() => a.classList.remove('visivel'), Math.min(9000, 3000 + t.length * 45));
}
async function tentar(f, feito) { try { const r = await f(); if (feito) falar(feito); return r === undefined ? true : r; } catch (e) { falar(e.message); return null; } }
function focar(e) { if (!e) return; if (!e.matches('button, input, textarea, select')) e.tabIndex = -1; e.focus(); }
function ha(t) { const m = Math.round((Date.now() - t) / 60000); if (m < 1) return 'agora'; if (m < 60) return 'há ' + plural(m, 'minuto', 'minutos'); const h = Math.round(m / 60); if (h < 24) return 'há ' + plural(h, 'hora', 'horas'); return dataHora(t); }
const dataHora = (t) => new Date(t).toLocaleString('pt-BR', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' });
const guardado = (k, padrao) => { try { const v = JSON.parse(localStorage.getItem('caixa.' + k)); return v === null ? padrao : v; } catch (e) { return padrao; } };
const guardar = (k, v) => localStorage.setItem('caixa.' + k, JSON.stringify(v));
const deQuem = (r) => (r.autor === 'dono' ? 'Você' : NOME[r.autor]) + ' para ' + r.para.map((q) => (q === 'dono' ? 'você' : NOME[q])).join(' e ');

// ---------------------------------------------------------------- diálogo (prompt e confirm não existem na WebView)
function perguntar({ titulo, texto, campo, sim, nao = 'Cancelar', perigo }) {
  return new Promise((ok) => {
    const d = $('#dialogo'), volta = document.activeElement; let c = null, r = null;
    $('#dlg-titulo').textContent = titulo; $('#dlg-texto').replaceChildren(...[].concat(texto || []).map((t) => (typeof t === 'string' ? el('p', { cls: 'quebra' }, t) : t)));
    if (campo) { c = el('textarea', { id: 'dlg-entrada', maxlength: '2000' }); $('#dlg-campo').replaceChildren(el('label', { for: 'dlg-entrada' }, campo), c); } else $('#dlg-campo').replaceChildren();
    const fim = () => { d.onclose = null; ok(r); if (volta && volta.isConnected) volta.focus(); };
    $('#dlg-botoes').replaceChildren(botao(sim, () => { r = c ? c.value.trim() : true; d.close(); }, perigo ? 'perigo' : 'principal'), ...(nao ? [botao(nao, () => d.close())] : []));
    d.onclose = fim; d.showModal(); $('#dlg-titulo').focus();
  });
}

// ---------------------------------------------------------------- aparência
const APARENCIA = { tema: 'auto', letra: 'normal', cores: 'sim' };
function aparencia() {
  const a = { ...APARENCIA, ...guardado('aparencia', {}) }; for (const k of Object.keys(APARENCIA)) document.documentElement.dataset[k] = a[k];
  const e = getComputedStyle(document.documentElement), fundo = e.getPropertyValue('--fundo').trim(), baixo = e.getPropertyValue('--fundo2').trim();
  $('meta[name=theme-color]').content = fundo;
  pedir('tema', { fundo, baixo, claro: a.tema === 'claro' || (a.tema === 'auto' && matchMedia('(prefers-color-scheme: light)').matches) }).catch(() => {});
  return a;
}
matchMedia('(prefers-color-scheme: light)').addEventListener('change', aparencia);

// ---------------------------------------------------------------- navegação
let atual = '', dados = {}, app = {}, est = null, ordem = 0; const pilha = [];
const ABAS = [['inicio', 'Início', 'M4 11 12 4l8 7v9h-5v-6H9v6H4z'], ['recados', 'Recados', 'M4 5h16v11H9l-5 4z'], ['esperando', 'Esperando', 'M5 12l5 5 9-10'], ['servidores', 'Servidores', 'M4 4h16v6H4zM4 14h16v6H4zM8 7h.01M8 17h.01'], ['mais', 'Mais', 'M5 12h.01M12 12h.01M19 12h.01']];
function desenharAbas() {
  const n = est ? est.esperando.length : 0, raiz = { assunto: 'recados', escrever: 'recados', rotina: 'mais', guia: 'mais', publicarapp: 'mais', caixapronta: 'mais', cadassistente: 'mais', cadapps: 'mais', cadapp: 'mais', cadservidores: 'mais', cadservidor: 'mais', cadgithub: 'mais', enderecos: 'servidores', pausarloja: 'servidores', voltar: 'mais', instalacao: 'mais', fila: 'mais', entrega: 'mais', senhas: 'mais', mestra: 'mais', chavecf: 'mais', nuvemchave: 'mais', nuvemdiag: 'servidores', nuvemdns: 'servidores', nuvemerros: 'servidores', nuvemversoes: 'servidores', nuvemcache: 'servidores', nuvemparar: 'servidores' };
  $('#abas').replaceChildren(...ABAS.map(([id, nome, d]) => {
    const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'), p = document.createElementNS('http://www.w3.org/2000/svg', 'path'); s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('aria-hidden', 'true'); p.setAttribute('d', d); s.append(p);
    const aqui = atual === id || raiz[atual] === id || (id === 'mais' && MAIS.some((m) => m[0] === atual));
    return el('button', { type: 'button', ao: () => { pilha.length = 0; ir(id); }, 'aria-current': aqui && 'page' }, s, el('span', {}, nome), id === 'esperando' && n ? el('span', { cls: 'so-leitor' }, ', ' + n) : null, id === 'esperando' && n ? el('span', { cls: 'conta', 'aria-hidden': 'true' }, String(n)) : null);
  }));
}
/** As telas de programador: só abrem com o modo deus (deus.js). */
const DO_DEUS = new Map([['apps', 'Central dos apps'], ['fila', 'Atualizar vários apps'], ['voltar', 'Voltar versão'], ['falhas', 'Compilações que falharam'], ['nuvemdiag', 'Diagnóstico geral'], ['nuvemdns', 'DNS e e-mail do domínio'], ['nuvemerros', 'Erros e uso'], ['nuvemversoes', 'Voltar versão de um servidor'], ['nuvemcache', 'Limpar o cache'], ['nuvemparar', 'Modo manutenção'], ['pesados', 'Pedidos grandes'], ['caderno', 'Caderno de ideias'], ['erro', 'Enviar erro'], ['semana', 'Retrato da semana']]);
async function ir(nome, o = {}) {
  if (typeof o !== 'object') o = {};
  const vez = ++ordem; if (atual && atual !== nome && !o.volta) pilha.push([atual, dados]);
  if (atual !== nome) { pararFala(); $('#aviso').classList.remove('visivel'); }
  atual = nome; dados = o; let partes;
  try { partes = DO_DEUS.has(nome) && !app.deus ? telaFechada(nome) : await TELAS[nome](o); } catch (e) { partes = [el('h2', {}, 'Não abriu'), el('p', { cls: 'cartao' }, e.message), botao('Tentar de novo', () => ir(nome, o), 'principal'), botao('Ver o servidor', () => ir('servidor'))]; }
  if (vez !== ordem) return; // abriu outra tela enquanto esta carregava
  tela.replaceChildren(...partes.flat(Infinity).filter(Boolean)); desenharAbas(); window.scrollTo(0, 0);
  focar((o.foco && tela.querySelector(o.foco)) || tela.querySelector('h2'));
}
const refazer = (foco) => ir(atual, { ...dados, volta: true, foco });
window.caixaVoltar = () => { if ($('#dialogo').open) { $('#dialogo').close(); return true; } if (pilha.length) { const [t, d] = pilha.pop(); ir(t, { ...d, volta: true }); return true; } if (atual !== 'inicio') { ir('inicio', { volta: true }); return true; } return false; };
/** O cadastro mudou, aqui ou em outro aparelho: busca o novo antes de mostrar. Servidor de antes do cadastro não diz nada, e valem os valores que eram fixos (em 0). */
async function atualizar() { const e = await rede('GET', '/estado'); if ((e.cadastro || 0) !== CAD.em) usarCadastro(await pedir('cadastroBuscar')); est = e; return est; }
const precisaServidor = () => !guardado('pronto', false);

// ---------------------------------------------------------------- fala em sequência
let falando = [];
async function ouvir(itens, marcas) {
  if (!itens.length) return falar('Nada para ouvir.');
  falando = marcas || []; const v = guardado('vozes', {});
  await tentar(() => pedir('falar', { itens: itens.map((i) => ({ quem: i.quem, texto: i.texto })), vozes: vozesDe(v), ritmo: guardado('ritmo', 1), motor: guardado('motor', '') }));
}
const TONS = [0.85, 1.25, 1, 0.7, 1.5, 1.1], vozesDe = (v) => { const r = Object.fromEntries([...ELAS, 'dono'].map((q, n) => [q, { tom: q === 'dono' ? 1 : TONS[n % TONS.length], voz: '', ...v[q] }])); r[AVISOS] = { ...r.dono, ...guardado('vozAvisos', {}) }; return r; };
/** A voz dos avisos do próprio app (Dito.java usa o mesmo nome). Sem escolha, é a mesma dos seus recados. */
const AVISOS = '_avisos', mandarVozes = () => pedir('falaVozes', { vozes: vozesDe(guardado('vozes', {})), ritmo: guardado('ritmo', 1), motor: guardado('motor', '') }).catch(() => {}); // cópia no Java, para falar com o app fechado
function pararFala() { if (falando.length) pedir('parar').catch(() => {}); falando.forEach((e) => e && e.classList.remove('lendo')); falando = []; }
const paraOuvir = (r, i, l) => ({ quem: r.autor, texto: (r.autor === 'dono' ? 'Você disse. ' : NOME[r.autor] + ' disse. ') + (!i || l[i - 1].assunto_id !== r.assunto_id ? 'Assunto, ' + r.titulo + '. ' : '') + r.texto });

// ---------------------------------------------------------------- telas
const TELAS = {}, OUVINTES = {}; // OUVINTES: o que a tela aberta faz com um aviso do Java
const daCaixa = (e) => e.novos - ELAS.reduce((s, q) => s + e.elas[q].novos, 0); // avisos da própria caixa
/** Sem campainha montada, quem não usa rotina confere a caixa por conta própria: não há o que tocar nem o que falhar. */
const tocaSino = (e, q) => ela(q).sino === 'rotina' || e.elas[q].campainha_pronta, SEM_SINO = (q) => NOME[q] + (ela(q).sino === 'email' ? ' não usa campainha, e isso é de propósito: um script ' + ({ a: 'dela ', o: 'dele ' }[ela(q).artigo] || '') + 'confere a caixa sozinho, mais ou menos de minuto em minuto.' : ' não usa campainha: só vê os recados quando conferir a caixa.');
function resumo(e) {
  const p = [], n = e.esperando.length;
  if (e.pausa.tudo) p.push('Tudo em pausa.'); else for (const q of ELAS) if (e.pausa[q]) p.push(NOME[q] + ' em pausa.');
  if (e.silencio) p.push('Silêncio até ' + dataHora(e.silencio) + '.');
  p.push(n ? plural(n, 'decisão espera', 'decisões esperam') + ' você.' : 'Nenhuma decisão espera você.');
  p.push(e.novos ? plural(e.novos, 'recado novo', 'recados novos') + ': ' + juntar(ELAS.filter((q) => e.elas[q].novos).map((q) => e.elas[q].novos + ' de ' + NOME[q]).concat(daCaixa(e) ? daCaixa(e) + ' da caixa' : [])) + '.' : 'Nenhum recado novo.');
  if (e.para_mim) p.push(plural(e.para_mim, 'é para você', 'são para você') + '.');
  for (const q of ELAS) { const u = e.elas[q].ultima_campainha; if (tocaSino(e, q) && u && u.ok === false) p.push('A última campainha de ' + NOME[q] + ' falhou.'); }
  return p.join(' ');
}
async function pausarTudo(liga) { const r = await tentar(() => rede('PUT', '/ajustes', { pausa: { tudo: liga } }), liga ? 'Tudo em pausa. Ninguém lê, escreve nem é chamado.' : 'Conversa ligada de novo.'); if (r) { est = r; refazer('#b-pausa'); } }

TELAS.inicio = async () => {
  if (precisaServidor()) return [el('h2', {}, 'Começar'), el('div', { cls: 'cartao' }, el('p', { cls: 'resumo' }, 'Falta ligar este app à caixa.'), el('p', {}, 'A caixa é um servidor pequeno e grátis, na sua conta da Cloudflare. É nela que as suas assistentes trocam recados. Escolha como começar.')), caminhos(), el('p', { cls: 'suave' }, 'Minhas senhas, em Mais, Cofre, funciona sem a caixa.')];
  const e = await atualizar(), r = resumo(e), novo = e.novos > 0;
  if (!dados.foco) { falar(r, true); if (guardado('falarAoAbrir', false) && !window.__jaFalou) { window.__jaFalou = true; ouvir([{ quem: 'dono', texto: r }]); } }
  const cartao = (q) => { const a = e.elas[q], u = a.ultima_campainha; return el('section', { cls: 'cartao recado ' + corDe(q) }, el('h3', {}, NOME[q]), el('p', {}, !a.ligada ? 'Sem chave: ainda não entra na caixa.' : a.pausada ? 'Em pausa.' : a.por_ler ? 'Ainda não leu ' + plural(a.por_ler, 'recado', 'recados') + '.' : 'Leu tudo.'), el('p', { cls: 'suave' }, 'Hoje: ' + plural(a.recados_hoje, 'recado', 'recados') + (tocaSino(e, q) ? ', ' + plural(a.campainhas_hoje, 'campainha', 'campainhas') : '') + '.' + (!tocaSino(e, q) ? ' Sem campainha: confere a caixa por conta própria.' : u && u.ok === false ? ' A última falhou: ' + u.motivo + '.' : ''))); };
  // quem já usava as funções de programador fica sabendo, uma vez, para onde foram
  const mudou = !app.deus && !guardado('deusVisto', false) && el('section', { cls: 'cartao', id: 'in-deus' }, el('h3', {}, 'Mudou de lugar'), el('p', {}, nos('Central dos apps, pedidos a Claude, publicação e o que mexe na Cloudflare agora ficam no modo deus, em Mais. Nada foi apagado.')), el('div', { cls: 'linha' }, botao('Ver o modo deus', () => ir('deus')), botao('Entendi', () => { guardar('deusVisto', true); refazer(); }, '', 'Entendi, esconder este aviso')));
  const juntou = !mudou && !guardado('cofreVisto', false) && el('section', { cls: 'cartao', id: 'in-cofre' }, el('h3', {}, 'Mudou de lugar'), el('p', {}, 'Minhas senhas, Senha mestra e Chave da Cloudflare agora ficam juntas em Mais, Cofre. Diagnóstico, DNS e versões foram para Servidores. Nada foi apagado.'), el('div', { cls: 'linha' }, botao('Ver o Cofre', () => ir('cofre')), botao('Entendi', () => { guardar('cofreVisto', true); refazer(); }, '', 'Entendi, esconder este aviso')));
  return [el('h2', {}, 'Início'), el('p', { cls: 'cartao resumo' }, r), mudou, juntou,
    botao('Meu dia', () => ir('meudia'), 'principal larga'), e.esperando.length && botao('Decidir agora', () => ir('esperando'), 'principal larga'),
    quemPede() && larga(nos('Liberação da Muse'), curtoTrava(e), () => ir('trava')),
    el('button', { type: 'button', id: 'b-pausa', cls: 'pausa' + (e.pausa.tudo ? ' principal' : ' perigo'), ao: () => pausarTudo(!e.pausa.tudo) }, e.pausa.tudo ? 'Ligar a conversa' : 'Pausar tudo'),
    el('div', { cls: 'linha' }, novo && botao('Ouvir os novos', ouvirNovos), botao('Escrever recado', () => ir('escrever')), botao('Rotinas', () => ir('rotinas')), botao('Ouvir o resumo', () => ouvir([{ quem: 'dono', texto: r }])), botao('Atualizar', () => ir('inicio', { volta: true }))),
    ELAS.map(cartao)];
};
async function ouvirNovos() {
  const l = await tentar(async () => (await rede('GET', '/recados?limite=100')).recados.filter((r) => r.autor !== 'dono').slice(0, est.novos).reverse());
  if (l) { await ouvir(l.map(paraOuvir)); await rede('POST', '/lido', { ate: est.ultimo }).catch(() => {}); }
}

const TIPOS = { recado: '', consenso: 'consenso', decisao: 'decisão', rotina: 'rotina', publicar: 'pedido de publicação' };
function cartaoRecado(r, comAssunto) {
  return el('article', { cls: 'cartao recado ' + corDe(r.autor) }, el('h3', {}, deQuem(r) + (TIPOS[r.tipo] ? ', ' + TIPOS[r.tipo] : '')), el('p', { cls: 'suave' }, (comAssunto ? r.titulo + ', ' : '') + ha(r.quando)), el('p', { cls: 'corpo' }, r.texto),
    comAssunto && botao('Abrir assunto', () => ir('assunto', { id: r.assunto_id, titulo: r.titulo }), '', 'Abrir assunto ' + r.titulo + ', recado ' + r.n));
}
function botoesOuvir(l, corpo) { return el('div', { cls: 'linha' }, botao('Ouvir em sequência', () => ouvir(l.map(paraOuvir), [...corpo.children]), 'principal'), botao('Parar', () => { pararFala(); pedir('parar').catch(() => {}); falar('Parado.'); }, '', 'Parar de ouvir')); }

let filtro = { autor: '', tipo: '', dias: '', texto: '' };
TELAS.recados = async () => {
  if (precisaServidor()) return TELAS.inicio();
  const query = (antes) => '/recados?limite=30' + Object.entries(filtro).filter(([, v]) => v).map(([k, v]) => '&' + k + '=' + encodeURIComponent(v)).join('') + (antes ? '&antes=' + antes : '');
  await atualizar(); let r = await rede('GET', query()), l = r.recados.slice().reverse();
  const corpo = el('div', {}, l.map((x) => cartaoRecado(x, true))), tem = Object.values(filtro).some(Boolean);
  if (est.novos) rede('POST', '/lido', { ate: est.ultimo }).catch(() => {});
  const sel = (id, nome, ops) => [el('label', { for: 'f-' + id }, nome), el('select', { id: 'f-' + id }, ops.map(([v, t]) => el('option', { value: v, selected: filtro[id] === v }, t)))];
  const caixa = el('div', { id: 'filtros', cls: 'cartao', hidden: !dados.filtros },
    sel('autor', 'De quem', [['', 'Qualquer pessoa'], ...ELAS.map((q) => [q, NOME[q]]), ['dono', 'Você'], ['caixa', 'A caixa']]), sel('tipo', 'Tipo', [['', 'Todos'], ['recado', 'Recado'], ['consenso', 'Consenso'], ['decisao', 'Decisão'], ['rotina', 'Rotina'], ['publicar', 'Pedido de publicação']]), sel('dias', 'Quando', [['', 'Sempre'], ['1', 'Último dia'], ['7', 'Última semana'], ['30', 'Último mês']]),
    el('label', { for: 'f-texto' }, 'Com as palavras'), el('input', { type: 'text', id: 'f-texto', value: filtro.texto }),
    el('div', { cls: 'linha' }, botao('Filtrar', async () => { for (const k of Object.keys(filtro)) filtro[k] = $('#f-' + k).value.trim(); await refazer(); falar(plural(tela.querySelectorAll('article').length, 'recado', 'recados') + ' na tela.'); }, 'principal'), botao('Tirar filtros', async () => { filtro = { autor: '', tipo: '', dias: '', texto: '' }; await refazer(); falar('Sem filtros.'); })));
  const abre = el('button', { type: 'button', 'aria-expanded': String(!!dados.filtros), 'aria-controls': 'filtros', ao: () => { dados.filtros = caixa.hidden; caixa.hidden = !caixa.hidden; abre.setAttribute('aria-expanded', String(!caixa.hidden)); } }, tem ? 'Filtros, em uso' : 'Filtros');
  const mais = botao('Mostrar mais antigos', async () => { const m = await tentar(() => rede('GET', query(l[0].n))); if (!m) return; r = m; const v = m.recados.slice().reverse(), c = v.map((x) => cartaoRecado(x, true)); corpo.prepend(...c); l.unshift(...v); mais.hidden = !m.tem_mais; focar(c[0]); falar(plural(v.length, 'recado mais antigo', 'recados mais antigos') + '.'); }); mais.hidden = !r.tem_mais;
  return [el('h2', {}, 'Recados'), el('div', { cls: 'linha' }, botao('Escrever recado', () => ir('escrever'), 'principal'), abre), caixa, l.length ? botoesOuvir(l, corpo) : el('p', { cls: 'cartao' }, tem ? 'Nada com esses filtros.' : 'Nenhum recado ainda.'), mais, corpo];
};
TELAS.assunto = async ({ id = 's1', titulo = 'Assunto' }) => {
  const l = (await rede('GET', '/recados?limite=100&assunto=' + id)).recados.reverse(), a = (await rede('GET', '/assuntos')).assuntos.find((x) => x.id === id), corpo = el('div', {}, l.map((r) => cartaoRecado(r)));
  const mudar = async (o, dito) => { if (await tentar(() => rede('POST', '/assunto/' + id + '/' + o, {}), dito)) refazer('#b-assunto'); };
  return [el('h2', {}, titulo), el('p', { cls: 'suave' }, a && a.fechado ? 'Assunto fechado.' : 'Assunto aberto.'), botoesOuvir(l, corpo), corpo,
    el('div', { cls: 'linha' }, botao('Responder', () => ir('escrever', { assunto: id, titulo, membros: a ? a.membros : [] }), 'principal'), a && a.fechado ? el('button', { type: 'button', id: 'b-assunto', ao: () => mudar('reabrir', 'Assunto reaberto, com uma rodada nova.') }, 'Reabrir') : [botao('Dar mais uma rodada', () => mudar('reabrir', 'Mais uma rodada: cada uma pode falar de novo.')), el('button', { type: 'button', id: 'b-assunto', ao: () => mudar('fechar', 'Assunto fechado.') }, 'Fechar assunto')])];
};

function opcoes(nome, legenda, lista, valor, ao) { return el('fieldset', {}, el('legend', {}, legenda), lista.map(([v, t]) => { const i = el('input', { type: 'radio', name: nome, value: String(v), checked: String(v) === String(valor) }); if (ao) i.addEventListener('change', () => ao(v, t)); return el('label', { cls: 'opcao' }, i, el('span', {}, t)); })); }
const todas = () => ELAS.join(','), PARA = () => [...(ELAS.length > 1 ? [[todas(), ELAS.length === 2 ? 'As duas' : 'Todas']] : []), ...ELAS.map((q) => [q, NOME[q]])];
/** Um pedido guardado pode citar quem já saiu do cadastro: fica quem ainda está, ou todas. */
const paraQuem = (p) => { const l = p.split(',').filter((q) => ELAS.includes(q)); return l.length ? l.join(',') : todas(); }, nomesDe = (p) => (paraQuem(p) === todas() && ELAS.length > 1 ? PARA()[0][1].toLowerCase() : juntar(paraQuem(p).split(',').map((q) => NOME[q])));
function comDitar(id, rotulo, valor, max) {
  const c = el('textarea', { id, maxlength: String(max || 4000) }); c.value = valor || '';
  return [el('label', { for: id }, rotulo), c, el('div', { cls: 'linha' }, botao('Ditar', async () => { const t = await tentar(() => pedir('ditar')); if (t && t !== true) { c.value = (c.value.trim() + ' ' + t).trim(); c.dispatchEvent(new Event('input')); c.focus(); falar('Escrito: ' + t); } }))];
}
TELAS.escrever = async ({ assunto, titulo, membros }) => {
  const r = assunto ? { texto: '' } : guardado('rascunho', { texto: '', titulo: '' }), para = membros && membros.length === 1 && ELAS.includes(membros[0]) ? membros[0] : todas();
  const campos = comDitar('e-texto', 'Recado', r.texto), t = el('input', { type: 'text', id: 'e-titulo', maxlength: '120', value: r.titulo || '' });
  const salvar = () => { if (!assunto) guardar('rascunho', { texto: campos[1].value, titulo: t.value }); }; campos[1].addEventListener('input', salvar); t.addEventListener('input', salvar);
  return [el('h2', {}, assunto ? 'Responder em ' + titulo : 'Escrever recado'), opcoes('para', 'Para quem', PARA(), para), !assunto && [el('label', { for: 'e-titulo' }, 'Assunto, se quiser'), t], campos, el('p', { cls: 'suave' }, 'Não escreva senha, chave nem dado de cliente.'),
    botao('Enviar', async (ev) => {
      const b = ev.currentTarget; b.disabled = true;
      const q = $('input[name=para]:checked').value.split(','), x = await tentar(() => rede('POST', '/recados', { para: q, texto: campos[1].value, ...(assunto ? { assunto_id: assunto } : { titulo: t.value }) }));
      b.disabled = false; if (!x) return; if (!assunto) guardar('rascunho', null);
      if (assunto) pilha.pop(); await ir('assunto', { id: x.assunto_id, titulo: assunto ? titulo : t.value.trim() || campos[1].value.trim().split('\n')[0].slice(0, 60), volta: true }); falar('Recado enviado.');
    }, 'principal larga')];
};

TELAS.esperando = async () => {
  if (precisaServidor()) return TELAS.inicio();
  const e = await atualizar(), l = e.esperando, faltaMestra = (c) => c.critico && !(e.mestra && e.mestra.criada);
  const decidir = async (c, acao) => {
    const critico = acao === 'aprovar' && !!c.critico;
    const quadro = [el('dl', {}, el('dt', {}, 'Proposta'), el('dd', {}, c.proposta), el('dt', {}, 'Vai ao ar'), el('dd', {}, c.vai_ao_ar), el('dt', {}, 'Não tem volta'), el('dd', {}, c.sem_volta))];
    let texto = '';
    if (acao === 'perguntar') { texto = await perguntar({ titulo: 'Perguntar mais', texto: 'Sobre ' + c.titulo + '. As assistentes do assunto podem responder.', campo: 'Sua pergunta', sim: 'Enviar pergunta' }); if (texto === null) return; if (!texto) return falar('Escreva a pergunta.'); }
    else if (!await perguntar({ titulo: (acao === 'aprovar' ? 'Aprovar ' : 'Recusar ') + c.titulo + '?', texto: acao === 'aprovar' ? quadro : 'Nada do que foi proposto fica autorizado.', sim: critico ? 'Aprovar com senha mestra e digital' : acao === 'aprovar' ? 'Aprovar com digital' : 'Recusar com digital', perigo: acao !== 'aprovar' })) return;
    if (await tentar(() => pedir('decidir', { id: c.id, acao, texto, titulo: c.titulo, critico }))) { await refazer(); falar({ aprovar: 'Aprovado' + (critico ? ' com a senha mestra' : '') + '. As assistentes vão saber. O app não executa nada.', recusar: 'Recusado.', perguntar: 'Pergunta enviada.' }[acao]); }
  };
  return [el('h2', {}, 'Esperando você'), !l.length && el('p', { cls: 'cartao resumo' }, 'Nada espera você.'), l.map((c) => el('article', { cls: 'cartao' }, el('h3', {}, c.titulo),
    el('p', { cls: 'suave' }, 'Trazido por ' + NOME[c.por] + ', ' + ha(c.quando) + '.' + (c.outra_falou || ELAS.length < 2 ? '' : ' A outra assistente não falou neste assunto.') + (c.estado === 'pergunta' ? (c.respondida ? ' Responderam a sua pergunta: abra a conversa.' : ' Você perguntou, e ainda não responderam.') : '')),
    el('dl', {}, el('dt', {}, 'Proposta'), el('dd', {}, c.proposta), el('dt', {}, 'Vai ao ar'), el('dd', {}, c.vai_ao_ar), el('dt', {}, 'Não tem volta'), el('dd', {}, c.sem_volta), c.discordancia && [el('dt', {}, 'Discordância'), el('dd', {}, c.discordancia)]),
    c.critico !== undefined && el('p', { cls: 'sv-estado' }, !c.critico ? 'Decisão comum: aprovar pede a digital.' : faltaMestra(c) ? 'Decisão crítica: só se aprova com a senha mestra, e você ainda não criou. Recusar e perguntar funcionam.' : 'Decisão crítica: aprovar pede a senha mestra e a digital.'),
    el('div', { cls: 'linha' }, faltaMestra(c) ? botao('Criar a senha mestra', () => ir('mestra'), 'principal') : botao('Aprovar', () => decidir(c, 'aprovar'), 'principal', 'Aprovar ' + c.titulo), botao('Recusar', () => decidir(c, 'recusar'), 'perigo', 'Recusar ' + c.titulo), botao('Perguntar mais', () => decidir(c, 'perguntar'), '', 'Perguntar mais sobre ' + c.titulo)),
    botao('Ver a conversa', () => ir('assunto', { id: c.assunto_id, titulo: c.titulo }), '', 'Ver a conversa de ' + c.titulo)))];
};

const PRONTAS = () => { const f = quemFaz() ? quemFaz().id : ELAS[0], t = todas(); return [
  { nome: 'Bugs novos', para: f, so: CAD.apps.length, texto: 'Quais bugs novos há nos apps? Diga o app, o defeito em uma frase e se já tem conserto. Não conserte nada ainda.' },
  { nome: 'Pedidos da loja', para: t, so: aLoja(), texto: 'Quantos pedidos da loja estão sem resposta e quais prazos vencem hoje? Só números, sem nome nem dado de cliente.' },
  { nome: 'Compilações', para: f, so: CAD.repositorio, texto: 'Como estão as últimas compilações? Diga o que falhou e o motivo. Não compile nada.' },
  { nome: 'Servidores', para: f, so: CAD.servidores.length > 1, texto: 'Os servidores estão respondendo? Diga só o que estiver fora do ar.' },
  { nome: 'Diagnóstico', para: t, so: true, texto: 'Façam um diagnóstico curto da caixa: o que está parado, o que falhou e o que precisa de mim.' }
].filter((x) => x.so).map(({ so, ...x }) => x); };
TELAS.rotinas = async () => {
  if (precisaServidor()) return TELAS.inicio();
  const l = guardado('rotinas', PRONTAS());
  return [el('h2', {}, 'Rotinas'), el('p', { cls: 'suave' }, 'Cada botão manda um pedido pronto como recado seu. O app não executa nada.'),
    l.map((r) => larga(r.nome, 'para ' + nomesDe(r.para), async () => { await tentar(() => rede('POST', '/recados', { para: paraQuem(r.para).split(','), titulo: r.nome, texto: r.texto, rotina: true }), 'Pedido enviado: ' + r.nome + '.'); })),
    el('h3', {}, 'Mudar os botões'), el('div', { cls: 'linha' }, botao('Nova rotina', () => ir('rotina', { i: -1 })), l.map((r, i) => botao('Editar ' + r.nome, () => ir('rotina', { i })))),
    botao('Voltar às rotinas prontas', async () => { if (await perguntar({ titulo: 'Voltar às rotinas prontas?', texto: 'As que você criou ou mudou somem.', sim: 'Voltar às prontas', perigo: true })) { guardar('rotinas', PRONTAS()); await refazer(); falar('Rotinas prontas de volta.'); } })];
};
TELAS.rotina = async ({ i = -1 }) => {
  const l = guardado('rotinas', PRONTAS()), r = l[i] || { nome: '', para: todas(), texto: '' }, campos = comDitar('r-texto', 'Texto do pedido', r.texto);
  const sair = async (dito) => { guardar('rotinas', l); pilha.pop(); await ir('rotinas', { volta: true }); falar(dito); };
  return [el('h2', {}, l[i] ? 'Editar rotina' : 'Nova rotina'), el('label', { for: 'r-nome' }, 'Nome do botão'), el('input', { type: 'text', id: 'r-nome', maxlength: '40', value: r.nome }), opcoes('para', 'Para quem', PARA(), PARA().some((x) => x[0] === paraQuem(r.para)) ? paraQuem(r.para) : todas()), campos,
    el('div', { cls: 'linha' }, botao('Guardar', () => { const n = { nome: $('#r-nome').value.trim(), para: $('input[name=para]:checked').value, texto: campos[1].value.trim() }; if (!n.nome || !n.texto) return falar('Falta o nome ou o texto.'); if (l[i]) l[i] = n; else l.push(n); sair('Rotina guardada.'); }, 'principal'),
      l[i] && botao('Apagar rotina', async () => { if (await perguntar({ titulo: 'Apagar ' + r.nome + '?', sim: 'Apagar', perigo: true })) { l.splice(i, 1); sair('Rotina apagada.'); } }, 'perigo'))];
};

const MAIS = [['meudia', 'Meu dia', 'só o que precisa de você'], ['cofre', 'Cofre', 'senhas, senha mestra e chave da Cloudflare'], ['apps', 'Central dos apps', 'versões e atualizações'], ['pesados', 'Pedidos grandes', 'compilar, testar e copiar'], ['trava', 'Liberação da Muse', 'ligar por um tempo, com senha'], ['deus', 'Modo deus'], ['falhas', 'Compilações que falharam'], ['caderno', 'Caderno de ideias'], ['erro', 'Enviar erro'], ['semana', 'Retrato da semana'], ['campainhas', 'Testar campainha', 'ver se elas recebem'], ['rotinas', 'Rotinas'], ['silencio', 'Silêncio e pausa'], ['limites', 'Limites e gasto'], ['assistentes', 'Assistentes e chaves'], ['cadastro', 'Cadastro', 'assistentes, apps, servidores e GitHub'], ['vozes', 'Vozes'], ['avisos', 'Avisos no celular'], ['aparencia', 'Aparência'], ['servidor', 'Servidor', 'ligar este app à caixa'], ['entregas', 'Resumo e histórico', 'gerados sozinhos'], ['historico', 'Exportar histórico'], ['ajuda', 'Ajuda']];
TELAS.mais = async () => [el('h2', {}, 'Mais'), MAIS.filter(([id]) => (app.deus || !DO_DEUS.has(id)) && (id !== 'trava' || quemPede())).map(([id, nome, valor]) => larga(nos(nome), id === 'deus' ? (app.deus ? 'aberto' : 'fechado: apps, pedidos, publicação e Cloudflare') : valor || '', () => ir(id))), el('p', { cls: 'suave' }, 'Versão ' + app.versao)];
TELAS.silencio = async () => {
  const e = await atualizar(), mudar = async (c, dito, foco) => { const r = await tentar(() => rede('PUT', '/ajustes', c), dito); if (r) { est = r; refazer(foco); } };
  const chave = (q, nome) => { const i = el('input', { type: 'checkbox', id: 'p-' + q, checked: e.pausa[q] }); i.addEventListener('change', () => mudar({ pausa: { [q]: i.checked } }, nome + (i.checked ? ' em pausa.' : ' de volta.'), '#p-' + q)); return el('label', { cls: 'opcao' }, i, el('span', {}, nome)); };
  return [el('h2', {}, 'Silêncio e pausa'), el('h3', {}, 'Pausa'), el('p', { cls: 'suave' }, 'Em pausa, a assistente não lê, não escreve e não é chamada.'), chave('tudo', 'Pausar tudo'), ELAS.map((q) => chave(q, 'Pausar ' + NOME[q])),
    el('h3', {}, 'Silêncio'), el('p', {}, e.silencio ? 'Em silêncio até ' + dataHora(e.silencio) + '.' : 'No silêncio, elas podem conversar, mas nenhuma campainha toca e o celular não avisa.'),
    el('div', { cls: 'linha' }, [[60, '1 hora'], [240, '4 horas'], [480, '8 horas'], [1440, '1 dia']].map(([m, t]) => botao('Silêncio por ' + t, () => mudar({ silencio_min: m }, 'Silêncio por ' + t + '.'))), e.silencio && botao('Acabar o silêncio', () => mudar({ silencio_min: 0 }, 'Silêncio desligado.'), 'principal'))];
};
TELAS.limites = async () => {
  const e = await atualizar(), campo = (id, nome, v, min, max) => [el('label', { for: 'l-' + id }, nome), el('input', { type: 'number', id: 'l-' + id, min: String(min), max: String(max), value: String(v), inputmode: 'numeric' })];
  return [el('h2', {}, 'Limites e gasto'), el('div', { cls: 'cartao' }, el('h3', {}, 'Hoje'), ELAS.map((q) => el('p', {}, NOME[q] + ': ' + e.elas[q].recados_hoje + ' de ' + e.limite_dia + ' recados' + (tocaSino(e, q) ? ', ' + e.elas[q].campainhas_hoje + ' de ' + e.campainhas_dia + ' campainhas.' : '. Sem campainha: confere a caixa por conta própria.'))), ELAS.filter((q) => ela(q).sino === 'rotina').map((q) => el('p', { cls: 'suave' }, 'Cada campainha de ' + NOME[q] + ' abre uma sessão e gasta do seu plano.'))),
    campo('dia', 'Recados por dia, para cada assistente', e.limite_dia, 1, 200), campo('teto', 'Recados por rodada em cada assunto', e.teto, 2, 20), campo('sinos', ELAS.filter((q) => tocaSino(e, q)).length === 1 && ELAS.length > 1 ? 'Campainhas de ' + NOME[ELAS.find((q) => tocaSino(e, q))] + ' por dia' : 'Campainhas por dia, para cada assistente', e.campainhas_dia, 0, 50),
    botao('Guardar limites', async () => { const v = (i) => parseInt($('#l-' + i).value, 10), r = await tentar(() => rede('PUT', '/ajustes', { limite_dia: v('dia'), teto: v('teto'), campainhas_dia: v('sinos') }), 'Limites guardados.'); if (r) est = r; }, 'principal larga')];
};
TELAS.assistentes = async () => {
  const e = await atualizar(), mostrada = el('div', { hidden: true });
  const criar = async (q) => {
    if (e.elas[q].ligada && !await perguntar({ titulo: 'Trocar a chave de ' + NOME[q] + '?', texto: 'A chave de agora para de valer na hora.', sim: 'Trocar', perigo: true })) return;
    const r = await tentar(() => pedir('novaChave', { quem: q })); if (!r) return;
    const c = el('input', { type: 'text', id: 'k-chave', readonly: true, value: r.texto });
    mostrada.hidden = false; mostrada.className = 'cartao'; mostrada.replaceChildren(el('h3', {}, ela(q).jeito === 'mcp' ? 'Endereço do conector' : q === (quemPede() || {}).id ? nos('Chave da Muse') : 'Chave de ' + NOME[q]), el('p', {}, ela(q).jeito === 'mcp' ? (q === 'claude' ? 'No claude.ai, em Conectores' : 'No programa dela, onde se põe um servidor MCP') + ', adicione um conector personalizado e cole este endereço. Ele vale como senha.' : 'Guarde em ' + NOME[q] + ' como segredo. A chave vai no cabeçalho Authorization, com a palavra Bearer antes, no endereço ' + app.servidor + (q === 'muse' ? '/muse' : '') + '/ferramentas'), el('label', { for: 'k-chave' }, 'Só aparece agora'), c, el('div', { cls: 'linha' }, botao('Copiar', () => tentar(() => pedir('copiar', { texto: r.texto, segredo: true }), 'Copiado.'), 'principal')));
    focar(mostrada.querySelector('h3')); falar('Chave criada. Copie antes de sair desta tela.'); e.elas[q].ligada = true;
  };
  const tirar = async (q) => { if (await perguntar({ titulo: 'Tirar a chave de ' + NOME[q] + '?', texto: 'Ela para de entrar na caixa na hora.', sim: 'Tirar', perigo: true }) && await tentar(() => rede('DELETE', '/chave/' + q))) { await refazer(); falar(NOME[q] + ' sem acesso.'); } };
  return [el('h2', {}, 'Assistentes e chaves'), mostrada, ELAS.map((q) => { const a = e.elas[q]; return el('section', { cls: 'cartao recado ' + corDe(q) }, el('h3', {}, NOME[q]), el('p', {}, a.ligada ? 'Com chave desde ' + dataHora(a.desde) + '.' : 'Sem chave.'), el('p', { cls: 'suave' }, a.campainha_pronta ? 'Campainha montada.' : ela(q).sino !== 'rotina' ? SEM_SINO(q) : 'Campainha não montada no servidor: ela só vê os recados quando olhar.'), el('div', { cls: 'linha' }, botao((a.ligada ? 'Trocar chave de ' : 'Criar chave de ') + NOME[q], () => criar(q), a.ligada ? '' : 'principal'), a.ligada && botao('Tirar chave de ' + NOME[q], () => tirar(q), 'perigo'))); })];
};
TELAS.vozes = async () => {
  const lista = [['', 'Voz padrão']].concat(((await pedir('vozes', { motor: guardado('motor', '') }).catch(() => [])) || []).map((v) => [v.nome, v.rotulo])), v = vozesDe(guardado('vozes', {}));
  const TOM = [[0.7, 'Bem grave'], [0.85, 'Grave'], [1, 'Normal'], [1.25, 'Agudo'], [1.5, 'Bem agudo']], RITMO = [[0.8, 'Devagar'], [1, 'Normal'], [1.4, 'Rápido'], [2, 'Bem rápido'], [2.8, 'Muito rápido']];
  const sel = (id, nome, ops, val, ao) => { const s = el('select', { id }, ops.map(([x, t]) => el('option', { value: String(x), selected: String(x) === String(val) }, t))); s.addEventListener('change', () => { ao(s.value); mandarVozes(); falar('Guardado.'); }); return [el('label', { for: id }, nome), s]; };
  const auto = el('input', { type: 'checkbox', checked: guardado('falarAoAbrir', false) }); auto.addEventListener('change', () => { guardar('falarAoAbrir', auto.checked); falar('Guardado.'); });
  const motores = [['', 'O do sistema']].concat(((await pedir('motores').catch(() => [])) || []).map((m) => [m.pacote, m.nome]));
  // as vozes mudam com o motor: guarda, esquece a voz escolhida de cada pessoa e redesenha a tela
  const escolha = sel('v-motor', 'Motor de voz', motores, guardado('motor', ''), (x) => { guardar('motor', x); [...ELAS, 'dono'].forEach((q) => { v[q].voz = ''; }); guardar('vozes', v); const { voz, ...resto } = guardado('vozAvisos', {}); guardar('vozAvisos', resto); ir('vozes'); });
  // campo vazio ou ausente: a mesma voz dos recados da pessoa
  const dosAvisos = guardado('vozAvisos', {}), mudaAviso = (k, x) => { if (x === '=') delete dosAvisos[k]; else dosAvisos[k] = k === 'tom' ? +x : x; guardar('vozAvisos', dosAvisos); };
  return [el('h2', {}, 'Vozes'), el('p', { cls: 'suave' }, 'Para usar o Kendra, escolha ele no motor de voz e depois a voz de cada pessoa.'), escolha, [...ELAS, 'dono'].map((q) => el('section', { cls: 'cartao recado ' + corDe(q) }, el('h3', {}, NOME[q]), sel('v-' + q, 'Voz de ' + NOME[q], lista, v[q].voz, (x) => { v[q].voz = x; guardar('vozes', v); }), sel('t-' + q, 'Tom de ' + NOME[q], TOM, v[q].tom, (x) => { v[q].tom = +x; guardar('vozes', v); }), el('div', { cls: 'linha' }, botao('Testar ' + NOME[q], () => ouvir([{ quem: q, texto: (q === 'dono' ? 'Você disse.' : NOME[q] + ' disse.') + ' Esta é a voz dos recados.' }]))))),
    el('section', { cls: 'cartao recado dono' }, el('h3', {}, 'Avisos do app'), el('p', { cls: 'suave' }, 'Diz as decisões que esperam você, os servidores e as compilações, se você ligar os avisos falados.'), sel('v-avisos', 'Voz dos avisos do app', [['=', 'A mesma dos seus recados'], ...lista], dosAvisos.voz === undefined ? '=' : dosAvisos.voz, (x) => mudaAviso('voz', x)), sel('t-avisos', 'Tom dos avisos do app', [['=', 'O mesmo dos seus recados'], ...TOM], dosAvisos.tom === undefined ? '=' : dosAvisos.tom, (x) => mudaAviso('tom', x)), el('div', { cls: 'linha' }, botao('Testar os avisos do app', () => ouvir([{ quem: AVISOS, texto: 'Uma decisão espera você. Esta é a voz dos avisos.' }])))),
    botao('Ligar ou desligar os avisos falados', () => ir('avisos'), 'larga'),
    sel('v-ritmo', 'Velocidade', RITMO, guardado('ritmo', 1), (x) => guardar('ritmo', +x)), el('label', { cls: 'opcao' }, auto, el('span', {}, 'Falar o resumo com esta voz ao abrir, para quem não usa leitor de tela'))];
};
function chaveAviso(k, nome) { const i = el('input', { type: 'checkbox', id: 'n-' + k, checked: app[k] }); i.addEventListener('change', async () => { const r = await tentar(() => pedir('vigia', { [k]: i.checked }), i.checked ? 'Ligado.' : 'Desligado.'); if (r) app = { ...app, ...r }; else i.checked = !i.checked; }); return el('label', { cls: 'opcao' }, i, el('span', {}, nome)); }
const horaDita = (h) => (h === 0 ? 'meia-noite' : h === 12 ? 'meio-dia' : plural(h, 'hora', 'horas'));
TELAS.avisos = async () => {
  app = await pedir('estadoApp'); const f = await pedir('falaEstado');
  const muda = async (o, dito, foco) => { const r = await tentar(() => pedir('falaAjustar', o)); await refazer(foco); if (r) falar(dito); };
  const chave = (k, nome, sim, nao) => { const i = el('input', { type: 'checkbox', id: 'fl-' + k, checked: f[k] }); i.addEventListener('change', async () => { if (k === 'liga') await mandarVozes(); await muda({ [k]: i.checked }, i.checked ? sim : nao, '#fl-' + k); }); return el('label', { cls: 'opcao' }, i, el('span', {}, nome)); };
  const horas = Array.from({ length: 24 }, (_, h) => [String(h), horaDita(h)]), quando = () => (f.de === f.ate ? 'Sem horário de silêncio.' : 'Não falo entre ' + horaDita(f.de) + ' e ' + horaDita(f.ate) + '.');
  const hora = (k, rotulo) => { const s = escolha('fl-' + k, rotulo, horas, String(f[k])); s[1].addEventListener('change', async () => { const r = await tentar(() => pedir('falaAjustar', { [k]: +s[1].value })); if (r) { Object.assign(f, r); escreveNaTela(frase, quando()); falar(quando()); } }); return s; }, frase = el('p', { cls: 'suave', id: 'fl-quando' }, quando());
  const nada = !app.vigia && !app.vigiaRecado && !app.vigiaServidor && !app.vigiaFalha;
  return [el('h2', {}, 'Avisos no celular'), chaveAviso('vigia', 'Avisar quando uma decisão espera você'), chaveAviso('vigiaRecado', 'Avisar também recado escrito para você'), chaveAviso('vigiaServidor', 'Avisar quando um servidor cair ou voltar'), chaveAviso('vigiaFalha', 'Avisar quando uma compilação falhar, com o motivo'), el('p', { cls: 'suave' }, 'O app olha a cada 15 minutos, mais ou menos. O Android decide a hora exata, e pode atrasar mais com o celular parado. A notificação não mostra o texto dos recados. No silêncio, nada avisa. Na pausa de tudo, só os avisos de servidor e de compilação continuam.'),
    el('h3', {}, 'Avisos falados'), el('p', {}, 'Em vez do som de notificação, o app diz quem é e o que é, com a voz escolhida em Vozes: cada assistente com a dela, e os avisos do app com a deles. Também com o app fechado, no mesmo ritmo de 15 minutos ou mais.'),
    chave('liga', 'Falar os avisos', 'Avisos falados ligados.' + (nada ? ' Falta ligar, no começo desta tela, o que você quer ouvir.' : ''), 'Avisos falados desligados. Voltam as notificações comuns.'),
    f.liga && [chave('fone', 'Falar só com fone de ouvido', 'Agora só falo com fone. Caixa de som Bluetooth conta como fone.', 'Falo também sem fone.'), chave('ler', 'Ler também o assunto e o começo do texto', 'Ligado. Quem estiver perto vai ouvir.', 'Agora digo só quem e o quê.'),
      hora('de', 'Horário de silêncio: parar de falar a partir de'), hora('ate', 'Voltar a falar às'), frase, el('p', { cls: 'suave' }, 'Duas horas iguais: sem silêncio.'),
      el('div', { cls: 'linha' }, botao('Testar agora', async (ev) => { const b = ev.currentTarget; b.disabled = true; await mandarVozes(); const r = await tentar(() => pedir('falaTestar')); b.disabled = false; b.focus(); if (r && r.motivo) falar('Agora viria a notificação comum, porque ' + r.motivo + '.'); }, 'principal'), botao('Escolher as vozes', () => ir('vozes'))),
      el('div', { cls: 'cartao' }, el('h3', {}, 'Quando não falo'), el('p', {}, 'No silencioso ou em vibrar, no Não Perturbe, em chamada, com o volume de mídia no zero e no horário de silêncio. Aí vem a notificação comum, e também se a voz falhar.'), el('p', {}, 'Nunca falo senha, nada do que está em Cofre nem avisos da trava. Texto que parece ter segredo eu não leio. Se a voz escolhida funciona pela internet, a frase passa pelo serviço dela.'))]];
};
TELAS.aparencia = async () => { const a = aparencia(), muda = (k) => (v, t) => { a[k] = v; guardar('aparencia', a); aparencia(); falar(t + '.'); }; return [el('h2', {}, 'Aparência'), opcoes('tema', 'Tema', [['auto', 'Igual ao celular'], ['escuro', 'Escuro'], ['claro', 'Claro'], ['contraste', 'Alto contraste']], a.tema, muda('tema')), opcoes('letra', 'Letra', [['normal', 'Normal'], ['grande', 'Grande'], ['enorme', 'Muito grande']], a.letra, muda('letra')), opcoes('cores', 'Cor para cada pessoa', [['sim', 'Com cores'], ['nao', 'Sem cores']], a.cores, muda('cores'))]; };
TELAS.servidor = async () => {
  app = await pedir('estadoApp'); const c = el('input', { type: 'url', id: 's-end', value: app.servidor, autocapitalize: 'none', spellcheck: 'false' });
  return [el('h2', {}, 'Servidor'), el('div', { cls: 'cartao' }, el('h3', {}, 'Seu código'), el('p', {}, 'A sua chave fica cifrada neste aparelho e não sai dele. O código abaixo é só o resumo dela, e vai no segredo CAIXA_RESUMO_DONO do GitHub.' + (CAD.repositorio ? '' : ' A instalação guiada leva até lá.')), botao('Copiar meu código', () => tentar(() => pedir('copiar', { texto: app.resumoDono }), 'Código copiado.'), 'principal'), CAD.repositorio && botao('Abrir segredos do GitHub', () => pedir('abrir', { qual: 'segredos' }).catch((e) => falar(e.message))), CAD.repositorio && botao('Abrir a publicação', () => pedir('abrir', { qual: 'publicar' }).catch((e) => falar(e.message)))),
    el('label', { for: 's-end' }, 'Endereço'), c, el('div', { cls: 'linha' }, botao('Guardar endereço', async () => { const r = await tentar(() => pedir('servidor', { endereco: c.value.trim() }), 'Endereço guardado.'); if (r) app.servidor = r.servidor; }), botao('Testar', async () => { const r = await tentar(atualizar); if (r) { guardar('pronto', true); desenharAbas(); falar('Funcionou. O app está ligado à caixa.'); } }, 'principal')),
    el('h3', {}, 'Caixa nova'), larga('Instalação guiada', 'pelo GitHub, passo a passo', () => ir('guia')), larga('Publicar pelo app', 'sem GitHub', () => ir('publicarapp')),
    el('h3', {}, 'Outra chave'), el('p', { cls: 'suave' }, 'Use se o aparelho antigo se perdeu. Celular novo já tem outra chave: basta copiar o código e trocar o segredo. O app só volta a entrar depois de trocar o segredo e publicar.'), botao('Criar outra chave minha', async () => { if (await perguntar({ titulo: 'Criar outra chave?', texto: 'Você perde o acesso até trocar o segredo CAIXA_RESUMO_DONO e publicar de novo.', sim: 'Criar outra', perigo: true }) && await tentar(() => pedir('chaveDonoNova'))) { await refazer(); falar('Chave nova criada. Copie o código e troque o segredo.'); } }, 'perigo')];
};
TELAS.historico = async () => [el('h2', {}, 'Exportar histórico'), el('p', {}, 'Guarda toda a conversa em um arquivo de texto na pasta Downloads. A caixa mantém os últimos 3000 recados.'), botao('Exportar agora', async () => {
  const h = await tentar(() => rede('GET', '/exportar')); if (!h) return;
  const linhas = ['Caixa das Meninas, histórico de ' + dataHora(h.feito), '', plural(h.recados.length, 'recado', 'recados') + ', ' + plural(h.consensos.length, 'consenso', 'consensos') + '.', '', 'RECADOS', ''].concat(h.recados.flatMap((r) => [dataHora(r.quando) + '. ' + deQuem(r) + '. Assunto: ' + r.titulo + '.', r.texto, '']), ['CONSENSOS', ''], h.consensos.flatMap((c) => [c.titulo + '. Estado: ' + c.estado + (c.decidido ? ', em ' + dataHora(c.decidido) : '') + '.', 'Proposta: ' + c.proposta, 'Vai ao ar: ' + c.vai_ao_ar, 'Não tem volta: ' + c.sem_volta, c.resposta ? 'Sua resposta: ' + c.resposta : '', '']));
  const nome = 'caixa-das-meninas-' + new Date(h.feito).toISOString().slice(0, 16).replace(/[:T]/g, '-') + '.txt'; await tentar(() => pedir('salvar', { nome, conteudo: linhas.join('\r\n') }), 'Guardado em Downloads: ' + nome);
}, 'principal larga'), botao('Receber sozinho, de tempos em tempos', () => ir('entregas'))];
/** Quem são as assistentes e o que cada papel faz, com os nomes do cadastro. */
const ajudaElas = () => { const f = quemFaz(), p = quemPede(); return [
  ['As assistentes', 'Hoje, nesta caixa: ' + juntar(ELAS.map((q) => NOME[q])) + '. Podem ser quaisquer assistentes que consigam se conectar, de qualquer empresa: por um conector MCP ou por pedidos com chave. O nome e a quantidade você muda em Mais, Cadastro. A ajuda usa os nomes que estão lá.'],
  ['Quem programa e quem leva o pedido', 'Quem programa recebe os pedidos e trabalha no repositório: compila, testa, conserta e anota. ' + (f ? 'Hoje é ' + f.nome + '.' : 'Hoje ninguém tem este papel.') + ' Quem leva o pedido conversa com você e repassa a quem programa, só enquanto a liberação estiver ligada e com a senha que você criou. ' + (p ? 'Hoje é ' + p.nome + '.' : 'Hoje ninguém tem este papel.') + ' As outras só conversam. Você muda os papéis em Mais, Cadastro, e só uma pode ter cada um.']]; };
const AJUDA = [['Modo deus', 'As funções de programador ficam fechadas até você abrir em Mais, Modo deus, com a senha mestra e a digital. Lá estão a Central dos apps, os pedidos a Claude, a publicação, o que mexe na Cloudflare e os alcances maiores da Muse. Ele fica aberto até você fechar, com um toque. ' + 'Trancar agora, decisões, recados e o que está em Cofre não dependem dele.'], ['Atualizar vários apps', 'Em Central dos apps, Atualizar vários de uma vez: marque os apps e comece. Eles são instalados um após o outro, e no fim o app diz o que instalou e o motivo de cada falha. Com o Shizuku ligado e autorizado, o Android não pergunta em cada um.'], ['Cofre', 'Em Mais, Cofre, fica tudo o que é secreto, em três partes: Minhas senhas, Senha mestra e Chave da Cloudflare.'], ['Minhas senhas', 'Guarda as suas senhas só neste celular, e só abre com a digital. Faça a cópia de segurança e anote o código de 8 palavras: se as digitais do celular mudarem, só a cópia traz as senhas de volta.'], ['Chave da Cloudflare', 'Você cria a chave no site da Cloudflare e cola uma vez. Ela abre com a digital, sem senha própria, e tranca sozinha. Com ela aberta, em Servidores, o app confere tudo, conserta o e-mail do domínio e volta versão de servidor, sempre com confirmação. Se ela ainda estava com senha, o app pede a antiga uma última vez. Se as digitais do celular mudarem, basta colar de novo.'], ['Pedidos grandes', 'Compilar, testar e copiar vão para Claude pela caixa. A tela só diz feito quando Claude responder.'], ['Liberação da Muse', 'Você escolhe o alcance e o tempo, cria uma senha e confirma com a digital. Aí diz à Muse, com a senha, o que quer, e ela repassa a Claude. Há três alcances. Só compilar: publicar um app com o que já está pronto. Consertar e compilar: também mudar o código de um app. Procuração completa: pedir em seu nome qualquer coisa no repositório; apagar dados e mexer em senhas, segredos, permissões, rotinas ou na trava ainda esperam a sua decisão em Esperando, com a senha mestra. Cada liberação começa em Só compilar. Trancar agora é um toque, sem senha: tranca e cancela os pedidos por procuração já feitos. Se Claude já começou um deles, a ordem é parar antes do próximo passo que publica ou apaga; o que já foi feito não volta. Quando o tempo acaba, a Muse não pede mais nada, mas o pedido por procuração já feito continua valendo, e a tela mostra como cancelar. Três senhas erradas trancam. A caixa avisa cada uso e cada erro em Recados.'], ['Senha mestra', 'Aprova as decisões críticas e abre o modo deus, sempre junto com a digital. Você cria em Mais, Cofre, Senha mestra, e só digita no app: nunca diga à Muse nem a Claude. Sem ela criada, decisão crítica não pode ser aprovada. Se esquecer, a tela dela diz como recomeçar.'], ['Meu dia', 'Fala só o que precisa de você: decisões, recados não lidos, servidor fora do ar e compilação que falhou. Se você cadastrou a loja, os pedidos dela o app não vê: um botão pede a contagem a Claude.'], ['Apps e versões', 'A Central mostra a versão de cada app e atualiza. Voltar para uma versão anterior exige desinstalar, e isso apaga os dados do app.'], ['Ideias e erros', 'Vão para Claude pela caixa. A tela só diz anotada ou registrado quando Claude responder isso. O repositório é público.'], ['Servidores', 'Mostra se cada servidor responde e quando foi publicado. O app não publica nem guarda chave de servidor: ele manda um pedido seu, com digital, para Claude. Pedido enviado não é publicação feita; a tela diz quando o GitHub mostrar uma.'], ['Avisos falados', 'Em Mais, Avisos no celular, ligue Falar os avisos. Cada assistente avisa com a voz que você escolheu para ela em Vozes, e o app usa a voz dos avisos: assim você sabe de quem é antes de abrir. A frase diz só quem e o quê. Funciona com o app fechado, mas pode atrasar 15 minutos ou mais. No silencioso, no Não Perturbe, em chamada ou no horário de silêncio, vem a notificação comum. Senhas, o que está em Cofre e avisos da trava nunca são falados.'], ['O que é a caixa', 'As suas assistentes trocam recados aqui. Você ouve tudo, escreve para uma ou para todas e decide.'], ['Instalação guiada', 'Leva da conta no GitHub à caixa no ar, um passo por tela, com o link de cada página. Dá para sair e continuar depois. O app confere o que é público: o seu nome, a cópia e a publicação. Conta, chave e segredos ele não vê.'], ['Publicar pelo app', 'O outro caminho, sem conta no GitHub: o app leva o código da caixa e publica na sua conta da Cloudflare, com a chave guardada em Cofre, depois da sua confirmação e da digital. Serve também para atualizar, sem apagar recados. Ele não troca uma caixa que veio do GitHub. Por ele não há campainha.'], ['Cadastro', 'Em Mais, Cadastro: as assistentes, com nome e quantidade, os apps, os servidores e o repositório do GitHub. Fica guardado na sua caixa e vale em todos os seus aparelhos.'], ['O que elas podem', 'Ler, escrever, propor um consenso e ver o que você decidiu. Nenhuma delas pode aprovar, mudar limite ou ligar a caixa. Quem pode pedir só pede se você liberar.'], ['O que é aprovar', 'É um recado seu, confirmado com digital, dizendo que aquele texto está autorizado. O app não executa nada. Se elas trocarem o texto, a aprovação antiga não vale para o novo.'], ['Resumo e histórico', 'O app pode gerar sozinho um resumo da conversa e o histórico, guardar no celular e avisar. Você escolhe o intervalo, o dia e a hora. O resumo só conta o que está nos recados: nenhuma assistente é chamada.'], ['Rodada', 'Em cada assunto, uma propõe e a outra responde. Depois elas só voltam a falar se você escrever, perguntar ou der mais uma rodada.'], ['Campainha', 'É o jeito de acordar cada uma. A rotina do Claude Code abre uma sessão, e o e-mail só avisa: nenhum leva o texto do recado. Quem não usa campainha confere a caixa por conta própria. Em Testar campainha, dá para mandar um recado de teste e saber se e quando ela leu.'], ['Quando um app não instala', 'O app diz o motivo, ou avisa se o Android não respondeu, e mostra outros caminhos: tentar de novo, abrir o arquivo na tela de instalação do Android ou baixar pelo navegador.'], ['Pausar rápido', 'Ponha o bloco ' + NOME_DO_APP + ' nos ajustes rápidos do celular, ou o widget na tela inicial.'], ['O que não entra', 'Senha, chave, CPF, telefone e e-mail são recusados. O filtro pode errar: não conte só com ele.']];
TELAS.ajuda = async () => [el('h2', {}, 'Ajuda'), [...ajudaElas(), ...AJUDA.map((l) => l.map(nos))].map(([t, x]) => el('section', { cls: 'cartao' }, el('h3', {}, t), el('p', {}, x)))];

// ---------------------------------------------------------------- o que o Java avisa
window.caixaEvento = (tipo, d) => {
  if (tipo === 'fala') { falando.forEach((e, i) => e && e.classList.toggle('lendo', i === d.i)); const e = falando[d.i]; if (e) e.scrollIntoView({ block: 'center' }); }
  else if (tipo === 'falaFim') { falando.forEach((e) => e && e.classList.remove('lendo')); falando = []; }
  else if (tipo === 'abrir') { pilha.length = 0; ir(TELAS[d.tela] ? d.tela : 'inicio'); }
  else if (tipo === 'instalacao') instalacao(d);
  else if (OUVINTES[tipo]) OUVINTES[tipo](d);
  else if (tipo === 'atualizacao') { if (d.erro) falar('A atualização não foi: ' + d.erro); else if (d.versao && !$('#dialogo').open && atual !== 'instalacao') perguntar({ titulo: 'Versão ' + d.versao, texto: d.novidades || '', sim: 'Atualizar agora', nao: 'Depois' }).then((r) => { if (r) { falar('Baixando a atualização.'); pedir('atualizar').catch((e) => falar(e.message)); } }); else if (d.progresso % 50 === 0) falar(d.progresso + ' por cento.'); }
};
document.addEventListener('visibilitychange', () => { if (!document.hidden && atual === 'inicio' && !$('#dialogo').open) ir('inicio', { volta: true }); });
// com o app aberto, só avisa decisão nova; não mexe na tela de quem está lendo
setInterval(async () => { if (document.hidden || precisaServidor() || !est) return; const antes = new Set(est.esperando.map((c) => c.id)); try { await atualizar(); } catch (e) { return; } if (est.esperando.some((c) => !antes.has(c.id))) falar('Chegou uma decisão para você.'); const foco = document.activeElement; if (!foco || !foco.closest('#abas')) desenharAbas(); }, 60000);
async function iniciar() { aparencia(); app = await pedir('estadoApp').catch(() => ({})); if (app.cadastro) usarCadastro(app.cadastro); if (app.resumoDono === 'demonstracao') guardar('pronto', true); if (precisaServidor()) guardar('cofreVisto', true); // instalação nova não ouve que algo mudou de lugar
  await ir(app.abrir && TELAS[app.abrir] ? app.abrir : 'inicio'); const u = app.atualizou; if (u && u.foi) falar('Atualização instalada. Agora é a versão ' + u.versao + '.'); else if (u) instalacao({ fase: 'falhou', id: 'caixa-meninas', nome: NOME_DO_APP, meu: true, motivo: u.motivo, versao: u.versao }); } // quem chama é servidores.js, o último a carregar
