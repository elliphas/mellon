// Ânima: ligar e desligar as funções do conector, e o que elas trazem para o app: agenda e datas, diário pessoal,
// significados de quem atende, modelos de leitura, recado pronto e livro de leituras.
// Carregado depois de conector-fichas.js (usa cnPedir, fcCofre, fcGarantir, pjMostrar) e de funcoes-dados.js.
//
// Regras:
//   Tudo nasce ligado, menos o que é da loja e Importar baralhos e mesas. Desligar aqui vale na hora no app e, com internet, no conector.
//   Agenda, diário, significados e modelos moram no aparelho. Só vão para o conector se a pessoa marcar isso em
//   Fichas e consultas no Claude; o que o Claude criou vem sempre, e a mudança feita aqui volta para lá.
//   Vale o que mudou por último. Agenda e diário vão cifrados. Quem está em "Nunca mandar esta ficha" fica de fora.
'use strict';

const criarEl = (tag, texto, classe) => { const e = document.createElement(tag); if (texto) e.textContent = texto; if (classe) e.className = classe; return e; };
const botaoEl = (texto, fazer, classe) => { const b = criarEl('button', texto, classe); b.type = 'button'; b.onclick = fazer; return b; };
const isoFala = (iso) => { const [y, m, d] = iso.split('-').map(Number); return clFala({ y, m, d }); };

// ---------------------------------------------------------------- o que está ligado
const FN_CHAVE = 'tarot.funcoesConector'; // {ligadas: {id: false}, quando (versão do servidor), sujo}; vai na cópia
const fnLer = () => guardado(FN_CHAVE, null) || { ligadas: {}, quando: 0 };
const fnLigada = (id) => cfLigada(fnLer().ligadas, id);
const fnAlguma = (l) => CF_FUNCOES.some((f) => cfLigada(l, f.id) !== cfLigada({}, f.id)); // algo mudou do que veio de fábrica
let fnFila = Promise.resolve();
/** Um pedido por vez, na ordem dos toques. Devolve 'veio' se mudou na conversa. */
function fnSincronizar() { const r = fnFila.then(fnTrocar); fnFila = r.catch(() => {}); return r; }
async function fnTrocar() {
  if (cnCel()) return ''; // o que está ligado no conector é o celular que diz
  const p = fnLer(), mandar = async () => {
    const f = (await cnPedir('PUT', '/api/funcoes', { ligadas: p.ligadas })).funcoes, agora = fnLer();
    // se mudou de novo enquanto mandava, continua por mandar
    guardar(FN_CHAVE, { ligadas: agora.ligadas, quando: f.quando, sujo: JSON.stringify(agora.ligadas) !== JSON.stringify(p.ligadas) || undefined });
    return 'foi';
  };
  if (p.sujo) return mandar();
  const la = (await cnPedir('GET', '/api/funcoes')).funcoes;
  if (!la) return fnAlguma(p.ligadas) ? mandar() : ''; // servidor novo: o que está desligado aqui vale lá
  if (la.quando === p.quando || fnLer().sujo) return '';
  guardar(FN_CHAVE, la);
  return 'veio';
}
/** Endereço novo do conector: o que está desligado tem de chegar lá. */
function fnReenviar() { const p = fnLer(); if (!fnAlguma(p.ligadas)) return; guardar(FN_CHAVE, { ligadas: p.ligadas, quando: 0, sujo: true }); fnSincronizar().catch(() => {}); }
/** O que é da loja para de ir, calado: a loja saiu daqui, o conector foi zerado ou entrou uma cópia. fica: os ids que continuam. todas: vale para tudo o que só se liga no aparelho, e não só para a loja. */
function fnLojaDesligar(fica, todas) {
  const p = fnLer(), fora = CF_FUNCOES.filter((f) => f.soAqui && (todas || cfDaLoja(f.id)) && cfLigada(p.ligadas, f.id) && !(fica || []).includes(f.id));
  if (fora.length) guardar(FN_CHAVE, { ligadas: Object.assign({}, p.ligadas, Object.fromEntries(fora.map((f) => [f.id, false]))), quando: p.quando, sujo: true });
}

function fnEstado() {
  const p = fnLer(), n = CF_FUNCOES.filter((f) => !cfLigada(p.ligadas, f.id)).length;
  if (cnCel()) { $('fn-estado').textContent = 'Este computador usa o conector do celular. No Claude, vale o que está ligado no celular; o que você mudar aqui vale só para as telas daqui.'; return; }
  $('fn-estado').textContent = (n ? csPlural(CF_FUNCOES.length - n, 'ligada', 'ligadas') + ' e ' + csPlural(n, 'desligada', 'desligadas') + '.' : 'Todas as ' + CF_FUNCOES.length + ' estão ligadas.') + (p.sujo ? ' A última mudança ainda não chegou ao conector.' : '');
}
function fnDesenhar() {
  const caixa = $('fn-lista'), l = fnLer().ligadas;
  caixa.innerHTML = '';
  CF_GRUPOS.forEach(([grupo, funcoes]) => {
    caixa.appendChild(criarEl('h3', grupo));
    funcoes.forEach(([id, nome, ajuda]) => {
      const r = criarEl('label', '', 'marca'), c = document.createElement('input'), p = criarEl('p', ajuda, 'ajuda');
      c.type = 'checkbox'; c.id = 'fn-' + id; c.checked = cfLigada(l, id); p.id = 'fn-' + id + '-d';
      c.setAttribute('aria-describedby', p.id);
      c.onchange = async () => {
        const sim = c.checked;
        if (cfFuncao(id).soAqui && sim && !(await (cfDaLoja(id) ? lcPermitir(id) : impPermitir('claude')))) { c.checked = false; c.focus(); return; }
        const cai = CF_CAI[id], junto = cai && !sim && fnLigada(cai) ? { [cai]: false } : {}; if (cai in junto) $('fn-' + cai).checked = false; // sem os pedidos, não há o que publicar; sem editar, não há o que valer na hora
        await fnMudar(Object.assign({ [id]: sim }, junto), nome + (sim ? ', ligada.' : ', desligada.'));
        if (cfDaLoja(id)) await lcMudou(id, sim);
      };
      r.append(c, ' ' + nome); caixa.append(r, p);
    });
  });
  fnEstado();
}
async function fnMudar(muda, fala) {
  const p = fnLer();
  guardar(FN_CHAVE, { ligadas: Object.assign({}, p.ligadas, muda), quando: p.quando, sujo: true });
  fnEstado(); falar(fala);
  try { await fnSincronizar(); fnEstado(); } catch (e) { falar(fala + ' Vale aqui, mas não consegui avisar o conector: ' + fcErro(e) + '. Vou tentar de novo quando o app abrir.', true); }
}
PREPARAR['aj-conector'] = async () => {
  fnDesenhar();
  try { if (await fnSincronizar() === 'veio' && telaAtual === 'aj-conector') { fnDesenhar(); falar('As funções mudaram na conversa com o Claude. A lista já está certa.'); } else fnEstado(); } catch (e) { /* sem internet: fica o daqui */ }
};
/** Ligar todas não liga o que é da loja nem Importar: isso tem pergunta própria. */
const fnTodas = async (sim) => {
  const o = {}, daLoja = CF_FUNCOES.filter((f) => f.soAqui), faltam = daLoja.filter((f) => !fnLigada(f.id)), loja = faltam.length < daLoja.length; CF_FUNCOES.forEach((f) => { if (!sim || !f.soAqui) o[f.id] = sim; });
  const vai = fnMudar(o, !sim ? 'Desliguei todas.' : !faltam.length ? 'Liguei todas.' : 'Liguei todas, menos ' + muLista(faltam.map((f) => f.nome)) + ', que você liga na própria caixa.');
  fnDesenhar(); await vai;
  if (!sim && loja) lcQuieto();
};
$('fn-ligar').onclick = () => fnTodas(true);
$('fn-desligar').onclick = () => fnTodas(false);

// ---------------------------------------------------------------- agenda, diário, significados e modelos: guardar e trocar
const MM_CHAVE = 'tarot.memoria'; // {coleção: {id: {quando, v} ou {quando, apagado}}}, um só para o aparelho; vai na cópia
const MM_MANDAR = 'anima.conectorMemoria';
const MM_COLECOES = { agenda: true, diario: true, significados: false, modelos: false }; // true: vai cifrada
const mmTudo = () => { const t = guardado(MM_CHAVE, {}); Object.keys(MM_COLECOES).forEach((c) => { t[c] = t[c] || {}; }); return t; };
const mmVai = () => !!(!cnCel() && fcCofre() && guardado(MM_MANDAR, false));
const mmVaiOuPadrao = (feito) => feito.startsWith(PJ_SEMPRE) || mmVai();
/** Agenda e diário são do perfil que os escreveu; os que vieram do Claude sem dono aparecem em todos. */
const mmDaqui = (r) => !r.v || !r.v.perfil || r.v.perfil === perfilId;
const mmLista = (col) => Object.entries(mmTudo()[col]).filter(([, r]) => !r.apagado && mmDaqui(r)).map(([id, r]) => Object.assign({}, r.v, { id }));
const mmPegar = (col, id) => { const r = mmTudo()[col][id]; return r && !r.apagado ? r.v : null; };
/** v null apaga. Manda em seguida, em silêncio; sem internet, vai na próxima troca. */
function mmGravar(col, id, v) {
  const t = mmTudo(), antes = t[col][id], quando = Math.max(Date.now(), ((antes && antes.quando) || 0) + 1);
  t[col][id] = v ? { quando, v } : { quando, apagado: true };
  guardar(MM_CHAVE, t);
  if (fcCofre()) mmSincronizar().catch(() => {});
}
function mmApagarDoPerfil(id) {
  const t = mmTudo(); let n = 0;
  ['agenda', 'diario'].forEach((col) => Object.entries(t[col]).forEach(([k, r]) => { if (!r.apagado && (r.v.perfil === id || (!r.v.perfil && id === perfilId))) { t[col][k] = { quando: Math.max(Date.now(), r.quando + 1), apagado: true }; n++; } }));
  if (n) guardar(MM_CHAVE, t);
}
/** O que entra na cópia cifrada, e a volta dela: não apaga nada, e fica o mais novo. */
function mmParaCopia() { const t = mmTudo(), o = {}; Object.keys(MM_COLECOES).forEach((c) => { o[c] = Object.fromEntries(Object.entries(t[c]).filter(([, r]) => !r.apagado && mmDaqui(r))); }); return o; }
function mmDaCopia(o) {
  if (!o || typeof o !== 'object') return;
  const t = mmTudo();
  Object.keys(MM_COLECOES).forEach((c) => Object.entries(o[c] || {}).forEach(([id, r]) => {
    if (!r || !r.v || !(r.quando > 0) || (t[c][id] && !t[c][id].apagado && t[c][id].quando >= r.quando)) return;
    if (r.v.perfil && !perfis.some((p) => p.id === r.v.perfil)) r.v.perfil = perfilId;
    t[c][id] = { quando: Math.max(r.quando, ((t[c][id] && t[c][id].quando) || 0) + 1), v: r.v };
  }));
  guardar(MM_CHAVE, t);
}

let mmFila = Promise.resolve();
/** Troca com o conector. Devolve quantos registros mudaram aqui. */
function mmSincronizar() { const r = mmFila.then(mmTrocar); mmFila = r.catch(() => {}); return r; }
async function mmTrocar() {
  if (cnCel()) return 0;
  if (fcCofre() && !(await fcGarantir())) return 0;
  const k = fcCofre() && fcCofre().k, la = new Map(), novos = [], antes = mmTudo();
  for (const x of (await cnPedir('GET', '/api/memoria')).itens) {
    if (!(x.col in MM_COLECOES)) continue;
    la.set(x.col + '/' + x.id, x);
    const meu = antes[x.col][x.id];
    if (meu ? meu.quando >= x.quando : x.apagado) continue;
    if (!x.apagado && x.cif) { if (!k) continue; try { x.v = await cofreDecifrar(k, x.cif); } catch (e) { continue; } }
    novos.push(x);
  }
  // a pessoa pode ter mexido enquanto chegava: confere de novo antes de gravar
  const t = mmTudo(); let n = 0;
  novos.forEach((x) => { const meu = t[x.col][x.id]; if (meu && meu.quando >= x.quando) return; t[x.col][x.id] = x.apagado ? { quando: x.quando, apagado: true } : { quando: x.quando, v: x.v }; n++; });
  if (n) rgCom({ frase: 'Agenda, diário, significados ou modelos: ' + csPlural(n, 'mudança', 'mudanças') + '.', op: 'memoria', de: 'o Claude' }, () => guardar(MM_CHAVE, t));
  const vao = [];
  for (const col of Object.keys(MM_COLECOES)) for (const [id, r] of Object.entries(t[col])) {
    const l = la.get(col + '/' + id), c = r.v && r.v.consulente_id && csConsulente(r.v.consulente_id);
    if (!mmDaqui(r)) continue;
    if (c && c.semClaude) { if (l && !l.apagado) await cnPedir('DELETE', '/api/memoria/' + col + '/' + id); continue; }
    if (l ? l.quando >= r.quando : (r.apagado || !mmVai())) continue;
    if (!fnLigada(col) || (MM_COLECOES[col] && !k)) continue;
    vao.push(Object.assign({ col, id, quando: r.quando }, r.apagado ? { apagado: true } : MM_COLECOES[col] ? { cif: await cofreCifrar(k, r.v) } : { v: r.v }));
  }
  for (let i = 0; i < vao.length; i += 100) await cnPedir('PUT', '/api/memoria', { itens: vao.slice(i, i + 100) });
  return n;
}
/** Desenha com o que há aqui, troca com o conector e desenha de novo se algo mudou. */
async function mmAbrir(tela, desenhar) {
  desenhar();
  if (!fcCofre()) return;
  try { if (await mmSincronizar() && telaAtual === tela && !mmEscrevendo()) { desenhar(); falar('Chegaram mudanças da conversa com o Claude.'); } } catch (e) { /* sem internet: fica o daqui */ }
}
const mmEscrevendo = () => { const e = document.activeElement; return !!(e && /^(INPUT|TEXTAREA|SELECT)$/.test(e.tagName)); };
const mmOnde = () => (cnCel() ? 'Fica só neste computador. Ele usa o conector do celular, e no Claude vale o que está no celular.' : mmVai() ? 'O Claude também vê, quando estiver destravado.' : 'Fica só neste aparelho. Para o Claude ver, marque o envio em Perfil e ajustes, Assistentes, Claude.');

const mostrarFichasAntesMais = PREPARAR.claude;
PREPARAR.claude = () => { mostrarFichasAntesMais(); $('fc-memoria').checked = mmVai(); };
$('fc-memoria').onchange = async () => {
  const quer = $('fc-memoria').checked, desfazer = (t) => { $('fc-memoria').checked = !quer; falar(t, true); };
  if (quer && !fcCofre()) { desfazer('Crie a senha primeiro.'); return; }
  if (quer && !(await perguntar('Mandar a agenda, o diário pessoal, os significados e os modelos deste perfil? A agenda e o diário vão cifrados. O que o Claude ler fica no histórico da conversa.', { sim: 'Mandar' }))) { $('fc-memoria').checked = false; $('fc-memoria').focus(); return; }
  try {
    if (quer) guardar(MM_MANDAR, true);
    await mmSincronizar(); // ao desligar, antes traz o que só está lá
    if (!quer) { await cnPedir('DELETE', '/api/memoria'); guardar(MM_MANDAR, false); }
    falar(quer ? 'Ligado. Já foi para o conector, e as mudanças vão sozinhas.' : 'Desligado. Saiu do servidor, e aqui continua.', true);
  } catch (e) {
    if (quer) falar('Liguei, mas não consegui mandar agora: ' + fcErro(e) + '. Vou tentar de novo quando a tela inicial abrir.', true);
    else desfazer('Não consegui tirar do servidor: ' + fcErro(e) + '. Continua ligado; tente de novo.');
  }
};

// ---------------------------------------------------------------- agenda e datas
const agHoje = () => isoDoDia(Date.now());
const agDias = (iso) => Math.round((Date.parse(iso) - Date.parse(agHoje())) / 864e5);
const agPendentes = () => mmLista('agenda').filter((l) => !l.feito).sort((a, b) => (a.data + (a.hora || '')).localeCompare(b.data + (b.hora || '')));
const agQuando = (n) => (n === 0 ? 'hoje' : n === 1 ? 'amanhã' : n > 0 ? 'daqui a ' + n + ' dias' : n === -1 ? 'atrasado, era ontem' : 'atrasado ' + -n + ' dias');
const agTexto = (l) => l.texto + (l.consulente ? ', ' + l.consulente : '') + '. ' + agQuando(agDias(l.data)).replace(/^./, (x) => x.toUpperCase()) + ', ' + isoFala(l.data) + (l.hora ? ', às ' + l.hora : '') + '.';
function agDesenhar() {
  const com = fnLigada('agenda'), l = com ? agPendentes() : [], ul = $('ag-lista');
  $('ag-bloco').hidden = !com;
  $('ag-onde').textContent = mmOnde();
  $('ag-vazio').hidden = l.length > 0; ul.innerHTML = '';
  l.forEach((x) => {
    const li = criarEl('li', '', 'lembrete'), sair = (feito) => {
      const { id, ...v } = x;
      mmGravar('agenda', id, feito ? Object.assign(v, { feito: true }) : null);
      agDesenhar(); $('ag-lista-titulo').focus(); falar(feito ? 'Feito.' : 'Lembrete apagado.');
    };
    li.append(criarEl('p', agTexto(x)));
    const f = botaoEl('Feito', () => sair(true)), a = botaoEl('Apagar', () => sair(false));
    f.setAttribute('aria-label', 'Feito: ' + x.texto); a.setAttribute('aria-label', 'Apagar: ' + x.texto);
    li.append(f, a); ul.appendChild(li);
  });
  const sel = $('ag-quem'), era = sel.value;
  sel.innerHTML = ''; sel.appendChild(new Option('Ninguém em especial', ''));
  consulentes.slice().sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR')).forEach((c) => sel.appendChild(new Option(c.nome, c.id)));
  sel.value = consulentes.some((c) => c.id === era) ? era : '';
  if (!$('ag-data').value) $('ag-data').value = agHoje();
  // datas dos próximos 45 dias
  $('ag-datas-bloco').hidden = !fnLigada('datas');
  if (fnLigada('datas')) {
    const d = [], agora = new Date();
    consulentes.filter((c) => /^\d{4}-\d{2}-\d{2}$/.test(c.nasc || '')).forEach((c) => {
      const a = ceuAniversario(c.nasc, clHoje());
      if (!a || (a.dias > 47 && a.dias < 363)) return;
      if (a.dias <= 45) d.push([a.data, 'Aniversário de ' + c.nome + ', ' + csPlural(a.anos, 'ano', 'anos') + '. ' + agQuando(a.dias).replace(/^./, (x) => x.toUpperCase()) + ', ' + isoFala(a.data) + '.']);
      const [y, m, dia] = c.nasc.split('-').map(Number), h = /^(\d{1,2})[:h](\d{2})?/.exec(c.hora || '');
      const r = ceuRetorno(new Date(Date.UTC(y, m - 1, dia, h ? Number(h[1]) + 3 : 15, h ? Number(h[2] || 0) : 0)), agora);
      if (r && r - agora <= 45 * 864e5) d.push([ceuIso(r), 'Retorno solar de ' + c.nome + ', por volta de ' + isoFala(ceuIso(r)) + '.']);
    });
    const u = $('ag-datas'); u.innerHTML = '';
    d.sort((a, b) => a[0].localeCompare(b[0])).forEach((x) => u.appendChild(criarEl('li', x[1])));
    $('ag-datas-vazio').hidden = d.length > 0;
  }
  $('ag-luas-bloco').hidden = !fnLigada('luas');
  if (fnLigada('luas')) { const u = $('ag-luas'); u.innerHTML = ''; ceuLuas(new Date(), 60).forEach((x) => u.appendChild(criarEl('li', ceuLuaTexto(x)))); }
}
PREPARAR.agenda = () => mmAbrir('agenda', agDesenhar);
$('ag-dias').addEventListener('input', () => { const n = Number($('ag-dias').value); if ($('ag-dias').value !== '' && n >= 0 && n <= 3650) { const d = new Date(); d.setDate(d.getDate() + Math.round(n)); $('ag-data').value = isoDoDia(d); } });
$('ag-data').addEventListener('change', () => { $('ag-dias').value = ''; });
$('ag-salvar').onclick = () => {
  const texto = $('ag-texto').value.trim(), data = $('ag-data').value, c = csConsulente($('ag-quem').value);
  if (!texto) { falar('Escreva o que lembrar.', true); $('ag-texto').focus(); return; }
  if (!data) { falar('Escolha o dia.', true); $('ag-data').focus(); return; }
  mmGravar('agenda', csId('ag'), { texto, data, hora: $('ag-hora').value || '', consulente_id: c ? c.id : '', consulente: c ? c.nome : '', perfil: perfilId, feito: false });
  $('ag-texto').value = ''; $('ag-hora').value = ''; $('ag-dias').value = ''; $('ag-data').value = ''; $('ag-quem').value = '';
  agDesenhar(); $('ag-lista-titulo').focus(); falar('Lembrete marcado para ' + isoFala(data) + '.', true);
};
/** Na tela inicial, só quando há algo para hoje ou atrasado. */
function agNoInicio() {
  const n = fnLigada('agenda') ? agPendentes().filter((l) => agDias(l.data) <= 0).length : 0;
  $('b-agenda-hoje').hidden = !n;
  $('b-agenda-hoje').textContent = 'Agenda: ' + csPlural(n, 'lembrete', 'lembretes') + ' para hoje';
}
$('b-agenda-hoje').onclick = () => ir('agenda');
$('cs-agenda').onclick = () => ir('agenda');

// ---------------------------------------------------------------- diário pessoal
const dpMesNome = (m) => CL_MESES[Number(m.slice(5)) - 1] + ' de ' + m.slice(0, 4);
function dpDesenhar() {
  const tudo = mmLista('diario'), sel = $('dp-mes'), era = sel.value || agHoje().slice(0, 7);
  $('dp-onde').textContent = mmOnde();
  if (!$('dp-data').value) $('dp-data').value = agHoje();
  const meses = Array.from(new Set(tudo.map((d) => d.data.slice(0, 7)).concat(agHoje().slice(0, 7), era))).sort().reverse();
  sel.innerHTML = ''; meses.forEach((m) => sel.appendChild(new Option(dpMesNome(m), m))); sel.value = era;
  const l = tudo.filter((d) => d.data.startsWith(era)).sort((a, b) => b.data.localeCompare(a.data)), r = l.find((d) => d.tipo === 'mes'), dias = l.filter((d) => d.tipo !== 'mes');
  const nq = consultas.filter((q) => !q.eu && isoDoDia(q.data).startsWith(era)).length;
  $('dp-conta').textContent = csPlural(new Set(dias.map((d) => d.data)).size, 'dia escrito', 'dias escritos') + ' e ' + csPlural(nq, 'consulta', 'consultas') + ' neste mês.';
  $('dp-resumo-bloco').hidden = !r; $('dp-resumo').textContent = r ? r.texto : '';
  $('dp-vazio').hidden = dias.length > 0;
  const ul = $('dp-lista'); ul.innerHTML = '';
  dias.forEach((d) => {
    const li = criarEl('li', '', 'lembrete'), dia = isoFala(d.data), { id, ...v } = d;
    const m = botaoEl('Mudar', async () => {
      const t = await perguntar('Mudar a entrada de ' + dia, { campo: true, longo: true, rotulo: 'Texto', valor: d.texto, sim: 'Guardar' });
      if (!t) return;
      mmGravar('diario', id, Object.assign(v, { texto: t })); dpDesenhar(); $('dp-lista-titulo').focus(); falar('Guardado.');
    }), a = botaoEl('Apagar', async () => {
      if (!(await perguntar('Apagar a entrada de ' + dia + '?', { sim: 'Apagar' }))) return;
      mmGravar('diario', id, null); dpDesenhar(); $('dp-lista-titulo').focus(); falar('Apagada.');
    });
    m.setAttribute('aria-label', 'Mudar a entrada de ' + dia); a.setAttribute('aria-label', 'Apagar a entrada de ' + dia);
    li.append(criarEl('h4', dia), criarEl('p', d.texto, 'texto-livre'), m, a); ul.appendChild(li);
  });
}
PREPARAR['diario-pessoal'] = () => mmAbrir('diario-pessoal', dpDesenhar);
$('dp-mes').onchange = dpDesenhar;
$('dp-salvar').onclick = () => {
  const texto = $('dp-texto').value.trim(), data = $('dp-data').value;
  if (!texto) { falar('Escreva algo antes.', true); $('dp-texto').focus(); return; }
  if (!data) { falar('Escolha o dia.', true); $('dp-data').focus(); return; }
  mmGravar('diario', csId('di'), { texto, data, tipo: 'dia', perfil: perfilId });
  $('dp-texto').value = ''; $('dp-data').value = ''; $('dp-mes').appendChild(new Option('', data.slice(0, 7))); $('dp-mes').value = data.slice(0, 7);
  dpDesenhar(); $('dp-lista-titulo').focus(); falar('Guardado no diário.', true);
};
$('cs-diario').onclick = () => ir('diario-pessoal');

// ---------------------------------------------------------------- significados de quem atende
let sgBaralho = 'rws', sgCarta = '';
const sgId = () => sgBaralho + '.' + sgCarta;
function sgDesenhar() {
  const sb = $('sg-baralho'), sc = $('sg-carta');
  if (!acharBaralho(sgBaralho)) sgBaralho = 'rws';
  const cartas = cartasDoMonte(acharBaralho(sgBaralho));
  sb.innerHTML = ''; BARALHOS.forEach((b) => sb.appendChild(new Option(b.nome, b.id))); sb.value = sgBaralho;
  sc.innerHTML = ''; cartas.forEach((c) => sc.appendChild(new Option(c.nome, c.id)));
  if (!cartas.some((c) => c.id === sgCarta)) sgCarta = cartas.length ? cartas[0].id : '';
  sc.value = sgCarta;
  sgCampos();
  $('sg-onde').textContent = mmOnde();
  const l = mmLista('significados').filter((s) => s.baralho === sgBaralho), ul = $('sg-lista');
  $('sg-conta').textContent = l.length ? csPlural(l.length, 'carta com significado seu', 'cartas com significado seu') + ' neste baralho. Toque para abrir.' : 'Nenhuma carta com significado seu neste baralho.';
  ul.innerHTML = '';
  cartas.map((c) => l.find((s) => s.carta === c.id)).filter(Boolean).forEach((s) => { const li = document.createElement('li'); li.appendChild(botaoEl(s.nome + ': ' + (s.sentido || s.invertida), () => { sgCarta = s.carta; sc.value = sgCarta; sgCampos(); $('sg-sentido').focus(); })); ul.appendChild(li); });
}
function sgCampos() {
  const s = sgCarta && mmPegar('significados', sgId());
  $('sg-sentido').value = (s && s.sentido) || ''; $('sg-invertida').value = (s && s.invertida) || ''; $('sg-apagar').hidden = !s;
}
PREPARAR.significados = () => mmAbrir('significados', sgDesenhar);
$('sg-baralho').onchange = () => { sgBaralho = $('sg-baralho').value; sgCarta = ''; sgDesenhar(); };
$('sg-carta').onchange = () => { sgCarta = $('sg-carta').value; sgCampos(); };
$('sg-salvar').onclick = () => {
  const c = acharCarta(acharBaralho(sgBaralho), sgCarta), sentido = $('sg-sentido').value.trim(), invertida = $('sg-invertida').value.trim();
  if (!c) return;
  if (!sentido && !invertida) { falar('Escreva o significado, ou toque em Apagar.', true); $('sg-sentido').focus(); return; }
  mmGravar('significados', sgId(), { baralho: sgBaralho, carta: sgCarta, nome: c.nome, sentido, invertida });
  sgDesenhar(); falar('Guardado: ' + c.nome + '.', true);
};
$('sg-apagar').onclick = () => { mmGravar('significados', sgId(), null); sgDesenhar(); $('sg-sentido').focus(); falar('Significado apagado.', true); };
$('bar-significados').onclick = () => ir('significados');
$('bd-significados').onclick = () => { sgBaralho = baralhoAberto; sgCarta = ''; ir('significados'); };

// ---------------------------------------------------------------- modelos de leitura (a tela de edição é a do padrão de jogo)
function mdDesenhar() {
  const l = mmLista('modelos').sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR')), ul = $('md-lista');
  const marcada = l.find((m) => m.id === pjMarcada()), resumo = (m) => jogo(m.principal) + (m.apoio ? '; apoio: ' + jogo(m.apoio) : ''), por = (t, id) => { const li = document.createElement('li'); li.appendChild(botaoEl(t, () => { pjModelo = id; ir('padrao-jogo'); })); ul.appendChild(li); };
  $('md-vazio').hidden = l.length > 0; $('md-onde').textContent = mmOnde(); ul.innerHTML = '';
  const jogo = (j) => { const b = acharBaralho(j.baralho), t = TIRAGENS.find((x) => x.id === j.tiragem); return (b ? b.nome : 'baralho que não está aqui') + ', ' + (t ? t.nome : csPlural(j.quantidade, 'carta', 'cartas')); };
  // a de sempre vem primeiro: é uma das prontas, ou uma só dela
  if (marcada) por(marcada.nome + ', a de sempre: ' + resumo(marcada), marcada.id); else por('A de sempre: ' + resumo(pjLer()), null);
  l.filter((m) => m !== marcada).forEach((m) => por(m.nome + ': ' + resumo(m), m.id));
}
PREPARAR['modelos-jogo'] = async () => {
  mmAbrir('modelos-jogo', mdDesenhar);
  try { if (await pjSincronizar() === 'veio' && telaAtual === 'modelos-jogo') { mdDesenhar(); falar('A consulta de sempre mudou na conversa. Já está aqui.'); } } catch (e) { /* sem internet: fica a daqui */ }
};
$('b-modelos').onclick = () => ir('modelos-jogo');
$('md-novo').onclick = () => { pjModelo = ''; ir('padrao-jogo'); };
async function mdSalvar(principal, apoio, estilo) {
  const nome = $('pj-nome').value.trim(), id = cofreNormal(nome).replace(/ /g, '-').slice(0, 60);
  if (!id) { falar('Escreva o nome da consulta.', true); $('pj-nome').focus(); return false; }
  if (id !== pjModelo && mmPegar('modelos', id) && !(await perguntar('Já existe uma consulta pronta com esse nome. Trocar por esta?', { sim: 'Trocar' }))) return false;
  if (pjModelo && pjModelo !== id) mmGravar('modelos', pjModelo, null);
  mmGravar('modelos', id, { nome, principal, apoio, estilo });
  pjModelo = id; pjMostrar();
  return true;
}
$('pj-apagar').onclick = async () => {
  const m = pjModelo && mmPegar('modelos', pjModelo);
  if (!m || !(await perguntar('Apagar ' + m.nome + '?' + (pjMarcada() === pjModelo ? ' A consulta de sempre continua valendo, sem nome.' : ''), { sim: 'Apagar' }))) return;
  mmGravar('modelos', pjModelo, null); falar('Consulta pronta apagada.'); voltar();
};

// ---------------------------------------------------------------- recado pronto, na consulta
const consultaVendo = () => consultas.find((q) => q.id === csVendoQ);
const gravarMensagem = () => { const q = consultaVendo(); if (!q || telaAtual !== 'consulta' || csEhEu(q)) return; q.mensagem = $('cc-mensagem').value; csSalvarQ(); };
const gravarConsultaAntesMais = csGravarCamposConsulta;
csGravarCamposConsulta = function () { gravarMensagem(); gravarConsultaAntesMais(); };
$('cc-mensagem').addEventListener('input', csDebounce(gravarMensagem));
$('cc-mensagem').addEventListener('change', gravarMensagem);
const prepararConsultaAntesMais = PREPARAR.consulta;
PREPARAR.consulta = () => {
  prepararConsultaAntesMais();
  const q = consultaVendo(), some = !q || csEhEu(q) || !fnLigada('recado');
  $('cc-mensagem-det').hidden = some; $('cc-mensagem-det-corpo').hidden = true; $('cc-mensagem-det').setAttribute('aria-expanded', 'false');
  if (!q) return;
  $('cc-mensagem').value = q.mensagem || '';
  detalhesAbrir('cc-mensagem-det', !some && !!(q.mensagem || '').trim());
};
const mensagemPronta = () => { gravarMensagem(); const t = $('cc-mensagem').value.trim(); if (!t) { falar('Escreva o recado antes.', true); $('cc-mensagem').focus(); } return t; };
$('cc-mensagem-mandar').onclick = () => { const t = mensagemPronta(); if (t) A.mandarTexto(t); };
$('cc-mensagem-copiar').onclick = () => { const t = mensagemPronta(); if (t) falar(A.copiarTexto(t) ? 'Recado copiado.' : 'Não consegui copiar.', true); };

// ---------------------------------------------------------------- nas outras telas
const prepararConsulenteAntesMais = PREPARAR.consulente;
PREPARAR.consulente = () => { prepararConsulenteAntesMais(); $('cn-livro').hidden = !fnLigada('livro'); };
$('cn-livro').onclick = () => { csGravarFicha(false); csLivroFazer(csConsulente(csVendoC), 'mandar'); };
const prepararConsulentesAntesMais = PREPARAR.consulentes;
PREPARAR.consulentes = () => {
  prepararConsulentesAntesMais();
  $('cs-agenda').hidden = !['agenda', 'datas', 'luas'].some(fnLigada); $('cs-diario').hidden = !fnLigada('diario');
};
const prepararBaralhosAntesMais = PREPARAR.baralhos, prepararBaralhoAntesMais = PREPARAR.baralho;
PREPARAR.baralhos = () => { prepararBaralhosAntesMais(); $('bar-significados').hidden = !fnLigada('significados'); };
PREPARAR.baralho = () => { prepararBaralhoAntesMais(); $('bd-significados').hidden = !fnLigada('significados'); };
/** Se já há algo do Claude ligado neste aparelho: senha, consulta ou baralho lá, ou o conector do celular. */
const clLigado = () => !!(cnCel() || fcCofre() || Object.keys(cnEnviadas()).length || Object.keys(cnBaralhos()).length);
const prepararClaudeAntesMais = PREPARAR.claude;
PREPARAR.claude = () => { prepararClaudeAntesMais(); $('cl-estado').textContent = clLigado() ? 'Ligado.' + (cnCel() ? ' Usa o conector do celular.' : '') : 'Desligado: nada foi para o Claude ainda. Para começar, crie a senha e copie o endereço em Ligação.'; };
const prepararConfigAntesMais = PREPARAR.config;
PREPARAR.config = PREPARAR['cfg-assistentes'] = () => {
  if (telaAtual === 'config' && prepararConfigAntesMais) prepararConfigAntesMais();
  const c = 'Claude: ' + (clLigado() ? 'ligado' : 'desligado'), m = 'Muse: ' + (muAtiva() ? 'ligada' : 'desligada'), g = 'ChatGPT: ' + (gpAtiva() ? 'ligado' : 'desligado');
  $('b-claude').textContent = c; $('b-muse').textContent = m; $('b-gpt').textContent = g; $('cfg-b-assistentes').textContent = 'Assistentes: ' + (c + ', ' + m + ', ' + g).replace(/: /g, ' ');
};
$('b-claude').onclick = () => ir('claude'); $('b-claude-funcoes').onclick = () => ir('aj-conector');
$('cl-abrir').onclick = () => lpAbrirClaude();

// a tela inicial troca em silêncio, no máximo a cada 5 minutos, com quem já criou a senha; o que foi desligado sem internet vai antes
let maisVez = 0;
function maisQuieto() {
  agNoInicio();
  if (cnCel()) return;
  if (fnLer().sujo) fnSincronizar().catch(() => {});
  if (!fcCofre() || Date.now() - maisVez < 300000) return;
  maisVez = Date.now();
  setTimeout(() => mmSincronizar().then((n) => { if (n) agNoInicio(); }).catch(() => {}), 2500);
}
const prepararInicioAntesMais = PREPARAR.inicio;
PREPARAR.inicio = () => { prepararInicioAntesMais(); maisQuieto(); };
maisQuieto();
