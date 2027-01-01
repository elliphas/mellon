// Ânima na hora: o que foi confirmado na conversa com o Claude, a Muse ou o ChatGPT entra sozinho, com o app aberto ou fechado. Carregado por último.
// Quem espera a novidade é o Android (NaHora.java e NaHoraServico.java). Quem aplica é sempre uma página, esta, e só uma por vez:
//   app aberto ou escondido: a página dele; app fechado: uma página sem tela, com ?fundo=1, que aplica, avisa e sai.
// Regras:
//   Nasce desligado e só se liga aqui no app, com uma pergunta. Vale igual para as três caixas.
//   O que foi mostrado e confirmado na conversa, com código, entra sem nova pergunta. O que não foi, espera: veja GaEspera.
//   Perfil com senha: com o app fechado, ou ainda na senha, nada entra. Senha, cifra e tempo destravado não mudam.
'use strict';

const NH = (window.Android && window.Android.naHoraEstado ? window.Android : null) || window.__naHoraDeTeste || null;
const NH_ESPERA = 'anima.conectorEspera'; // {quando, itens: [{de, frase, motivo}], feitas, hora}: fora da cópia
const nhEstado = () => { try { return NH ? JSON.parse(NH.naHoraEstado()) : {}; } catch (e) { return {}; } };
const nhLigada = () => nhEstado().ligada === true;
const nhTrancado = () => (NH_FUNDO ? !!(perfilAtual() && perfilAtual().senha) : !!window.nhNaSenha);
/** As caixas em uso neste aparelho: {nome, de, ler aviso, buscar}. */
function nhCaixas() {
  if (cnCel()) return [];
  const l = [], aviso = (nome) => SERVIDOR_CONECTOR + '/api' + nome + '/aviso';
  if (fcCofre()) l.push({ nome: 'claude', de: 'do Claude', url: aviso(''), chave: cnMinhaChave(), pedir: cnPedir, buscar: nhDoClaude });
  if (muCofre()) l.push({ nome: 'muse', de: 'da Muse', url: aviso('/muse'), chave: muCfg().dona, pedir: muPedir, buscar: async (a) => { await muBuscar(a); await muSincronizar(); } });
  if (gpCofre()) l.push({ nome: 'gpt', de: 'do ChatGPT', url: aviso('/gpt'), chave: gpCfg().dona, pedir: gpPedir, buscar: async (a) => { await gpBuscar(a); await gpSincronizar(); } });
  return l;
}
let nhMandadas = null;
/** Diz ao Android que caixas esperar. Só o endereço e a chave de cada uma, guardados fora da cópia. */
function nhContar() {
  if (!NH) return;
  const j = JSON.stringify(nhCaixas().map(({ nome, url, chave }) => ({ nome, url, chave })));
  if (j !== nhMandadas) { nhMandadas = j; NH.naHoraCaixas(j); }
}

// ---------------------------------------------------------------- aplicar
/** Um pedido sobre o que está aberto para editar nesta tela espera sair dela. */
function nhAberto(p) {
  const t = telaAtual, sim = (/^material\./.test(p.op) && matAberto && matAberto === p.alvo && /material|pagina/.test(t)) || (/^baralho\./.test(p.op) && ['baralho', 'carta'].includes(t) && baralhoAberto === p.alvo)
    || (/^guardada\./.test(p.op) && t === 'mesa' && leituraNaMesa && leituraNaMesa.id === p.alvo);
  if (sim) { nhAoSair = true; throw new GaEspera('está aberto na tela. Entra quando você sair dela'); }
}
let nhAoSair = false, nhRodando = null, nhOutra = false;
const nhEspere = (ms) => new Promise((ok) => setTimeout(ok, ms));
/** Com a tela à vista, nada muda debaixo do dedo: espera fechar a janela ou sair do campo. */
const nhEscrevendo = () => { const e = document.activeElement; return !!e && (/^(TEXTAREA|SELECT)$/.test(e.tagName) || (e.tagName === 'INPUT' && !/^(checkbox|radio|range|button|file)$/.test(e.type))); };
const nhOcupada = () => !document.hidden && !NH_FUNDO && !!(dialogoAberto || document.querySelector('dialog[open]') || nhEscrevendo());
/** O Claude: o que Buscar traz e, a mais, as revisões prontas das consultas mandadas, que no app entram ao abrir cada uma. */
async function nhDoClaude(a) {
  await fcBuscar('', a); if (a.erro) return;
  for (const id of Object.keys(cnEnviadas())) {
    const q = consultas.find((x) => x.id === id); if (!q) continue;
    const r = (await cnChamar('GET', id)).revisao, e = cnEnviadas()[id]; if (!r || !e || r.quando === e.vista) continue;
    try { const n = await cnAplicar(q, await fcAbrirSelo(r), e, cnGuardarEnvio, a); if (n) a.feitas.push('A revisão entrou: ' + csPlural(n, 'campo mudado', 'campos mudados')); } catch (x) { if (!(x instanceof GaEspera)) throw x; a.espera.push({ id: 'r' + id + r.quando, frase: 'Pôr a revisão na consulta de ' + csNomeDe(q) + ', ' + csData(q.data) + '.', motivo: x.message }); }
  }
  await pjSincronizar().catch(() => {});
}
/** Busca e aplica em todas as caixas. Uma vez de cada vez; se pedirem no meio, roda de novo no fim. */
function nhRodar() {
  if (nhRodando) { nhOutra = true; return nhRodando; }
  nhRodando = (async () => { let r; do { nhOutra = false; r = await nhUmaVez(); } while (nhOutra); return r; })().finally(() => { nhRodando = null; });
  return nhRodando;
}
async function nhUmaVez() {
  const r = { vistos: {}, feitas: [], itens: [], tentar: false };
  nhContar();
  if (!nhLigada()) return r;
  if (nhTrancado()) return Object.assign(r, { trancado: true });
  for (let i = 0; (fcOcupado || nhOcupada()) && i < 600; i++) await nhEspere(500);
  if (fcOcupado || nhOcupada()) return Object.assign(r, { tentar: true });
  const foco = document.activeElement && document.activeElement.id;
  for (const c of nhCaixas()) {
    const a = { espera: [], feitas: [], tentar: false };
    try {
      let n = null; try { n = (await c.pedir('GET', '/api/aviso')).n; } catch (e) { if (!e.status) throw e; } // conector antigo não sabe avisar: busca assim mesmo
      await c.buscar(a); if (a.erro) throw a.erro;
      if (n !== null && !a.tentar) r.vistos[c.nome] = n;
    } catch (e) { r.tentar = true; }
    if (a.tentar) r.tentar = true;
    r.feitas.push(...a.feitas.map((f) => ({ de: c.de, f }))); r.itens.push(...a.espera.map((x) => Object.assign({ de: c.de }, x)));
  }
  await nhAssentar();
  const antes = guardado(NH_ESPERA, {}), sinal = r.itens.map((x) => x.id).sort().join();
  guardar(NH_ESPERA, { quando: Date.now(), itens: r.itens, sinal, feitas: r.feitas.length ? r.feitas.map((x) => x.de.replace(/^d/, 'D') + ', ' + x.f.charAt(0).toLowerCase() + x.f.slice(1).replace(/\.$/, '')) : antes.feitas || [], hora: r.feitas.length ? Date.now() : antes.hora || 0 });
  r.novaEspera = sinal !== antes.sinal && r.itens.some((x) => !x.motivo.startsWith('está aberto'));
  rgPodar();
  if (r.feitas.length) nhMostrar(r, foco); else if (telaAtual === 'na-hora') nhDesenhar();
  return r;
}
/** O link da mesa de uma cobrança mudada vai sozinho logo depois: a página só pode sair quando ele terminar. */
async function nhAssentar() { await nhEspere(NH_FUNDO ? 600 : 0); for (let i = 0; NH_FUNDO && enviando && i < 60; i++) await nhEspere(500); }
/** Refaz a tela aberta sem perder o lugar, e fala uma vez só. */
function nhMostrar(r, foco) {
  if (NH_FUNDO) return;
  const some = (telaAtual === 'consulente' && !csConsulente(csVendoC)) || (telaAtual === 'consulta' && !consultas.some((q) => q.id === csVendoQ));
  if (some) { const fica = telaAtual === 'consulente' && gaFicha(csVendoC); if (fica && csConsulente(fica)) { csVendoC = fica; PREPARAR.consulente(); } else voltar(); } else if (['inicio', 'consulentes', 'consulente', 'consulta', 'na-hora', 'desfazer', 'baralhos', 'agenda', 'loja-pedido'].includes(telaAtual) && PREPARAR[telaAtual]) PREPARAR[telaAtual]();
  if (foco && $(foco) && !document.hidden && document.activeElement === document.body) $(foco).focus();
  if (document.hidden) return;
  const l = r.feitas.slice(0, 3).map((x) => x.f).join('. ');
  falar('Na hora, ' + [...new Set(r.feitas.map((x) => x.de))].join(' e ') + '. ' + l + '.' + (r.feitas.length > 3 ? ' E mais ' + (r.feitas.length - 3) + '.' : ''));
}
/** O Android chama quando chega novidade, e de 15 em 15 minutos. A resposta não leva nome, pergunta nem frase de ninguém. */
window.naHoraAgora = async () => {
  let r; try { r = await nhRodar(); } catch (e) { console.error(e); r = { vistos: {}, feitas: [], itens: [], tentar: true }; }
  if (NH) NH.naHoraFim(JSON.stringify({ vistos: r.vistos, feitas: r.feitas.length, espera: r.itens.length, nova: !!r.novaEspera, trancado: !!r.trancado, tentar: !!r.tentar }));
};
const irAntesNaHora = ir;
ir = function (nome, semPilha) { irAntesNaHora(nome, semPilha); if (nhAoSair) { nhAoSair = false; setTimeout(window.naHoraAgora, 1000); } nhContar(); };

// ---------------------------------------------------------------- a tela
const NH_MUDA = 'Ligar o Ânima na hora? O que muda: o que você confirmar na conversa com o Claude, a Muse ou o ChatGPT entra aqui em segundos, mesmo com o app fechado. Isso inclui juntar fichas, apagar e corrigir, e também cobrança: o sim da conversa passa a bastar, sem tocar no celular. '
  + 'Quem estiver na sua conversa com a caixa destravada consegue o mesmo. Antes de juntar, apagar ou trocar, guardo uma cópia, e dá para voltar atrás por ' + RG_DIAS + ' dias. '
  + 'Para isso, um aviso fixo fica nas notificações, e o gasto de bateria aumenta um pouco. O sistema do celular precisa deixar: os botões para liberar estão nesta tela.';
function nhDesenhar() {
  if (!NH) return;
  const e = nhEstado(), g = guardado(NH_ESPERA, {}), caixas = nhCaixas().length, x = e.inicio === 'xiaomi';
  $('nh-ligar').checked = e.ligada === true;
  $('nh-estado').textContent = !e.ligada ? 'Desligado. O que você pede na conversa espera você tocar em Buscar.'
    : !caixas ? 'Ligado, mas nenhum assistente tem senha criada neste aparelho. Abra Claude, Muse ou ChatGPT e crie a senha.'
      : e.esperando ? 'Ligado e esperando novidade agora.' : 'Ligado, mas sem contato com o conector neste momento. Tento de novo sozinho, e de 15 em 15 minutos eu confiro.';
  $('nh-ultima').textContent = g.hora ? 'Última mudança que entrou sozinha: ' + csData(g.hora) + ', ' + fcHora(g.hora) + '. ' + (g.feitas || []).slice(0, 3).join('. ') + '.' : '';
  const l = g.itens || []; $('nh-espera-caixa').hidden = !l.length;
  $('nh-espera').replaceChildren(...l.map((i) => { const li = document.createElement('li'); li.textContent = 'Pedido ' + i.de + ': ' + i.frase.replace(/\.$/, '') + '. Motivo: ' + i.motivo + '.'; return li; }));
  $('nh-liberar').hidden = !e.ligada;
  $('nh-bateria-d').textContent = e.bateria ? 'A bateria já está liberada para o Ânima.' : 'Falta liberar. Sem isso, com a tela apagada o sistema corta a internet do Ânima, e a mudança só entra de tempos em tempos.';
  $('nh-bateria').hidden = !!e.bateria;
  $('nh-avisos-d').textContent = e.avisos ? 'As notificações do Ânima estão permitidas.' : 'As notificações do Ânima estão desligadas. As mudanças entram assim mesmo, mas você não recebe aviso do que ficou esperando.'; $('nh-avisos').hidden = !!e.avisos;
  $('nh-inicio-caixa').hidden = !x;
}
PREPARAR['na-hora'] = () => { nhContar(); nhDesenhar(); };
$('nh-ligar').onchange = async () => {
  const quer = $('nh-ligar').checked;
  if (quer && nhTrancado()) { $('nh-ligar').checked = false; return; }
  if (quer && !(await perguntar(NH_MUDA, { sim: 'Ligar' }))) { $('nh-ligar').checked = false; $('nh-ligar').focus(); falar('Continua desligado.'); return; }
  nhContar(); NH.naHoraLigar(quer); nhDesenhar(); $('nh-ligar').focus();
  const e = nhEstado();
  falar(quer ? (e.ligada ? 'Ligado.' + (e.bateria ? '' : ' Agora libere a bateria, no botão mais abaixo.') : 'Não consegui ligar neste aparelho.') : 'Desligado. O que você pedir na conversa volta a esperar Buscar.', true);
  if (quer) setTimeout(window.naHoraAgora, 500);
};
$('nh-bateria').onclick = () => NH.naHoraAbrir('bateria');
$('nh-avisos').onclick = () => NH.naHoraAbrir('avisos');
$('nh-inicio').onclick = () => NH.naHoraAbrir('inicio');
/** Tocar no aviso de espera traz até aqui, sem passar por cima da senha nem de uma janela. */
window.naHoraVer = () => { if (!window.nhNaSenha && !dialogoAberto && telaAtual !== 'na-hora') setTimeout(() => ir('na-hora'), 800); };
window.naHoraMudou = () => { if (telaAtual === 'na-hora') nhDesenhar(); };
document.addEventListener('visibilitychange', () => { if (!document.hidden && telaAtual === 'na-hora') setTimeout(nhDesenhar, 400); });

// ---------------------------------------------------------------- Desfazer mudanças da conversa
/** As cópias vencidas saem, com as imagens que esperavam por elas. */
function rgPodar() {
  if (!RG || rgTx) return;
  const todos = rgTodos(), limite = Date.now() - RG_DIAS * 86400000;
  todos.filter((r, i) => r.est === 'feito' && (r.provado || r.quando < Date.now() - RG_PROVA) && (i >= RG_MAX || r.quando < limite || !r.mostra)).forEach((r) => rgApagar(r));
}
function rgApagar(r) { if (r.imgs && r.imgs.length) csImgTirar(r.imgs); RG.regApagar(r.id); }
/** Lê de novo o que está guardado, depois de mudar por fora das telas. */
function rgReler(difs) {
  consulentes = guardado(CS_C, []); consultas = guardado(CS_Q, []); consultaAtivaId = guardado(CS_ATIVA, null);
  historico = guardado('tarot.historico', []); leitura = guardado('tarot.leitura', null);
  materiais = guardado('tarot.materiais', []); matAberto = null; minhasTiragens = guardado('tarot.minhasTiragens', []);
  nomesEmbutidos = guardado('tarot.nomesEmbutidos', null) || { rws: {} };
  const c = guardado('tarot.cfg', null), d = difs[chaveReal('tarot.cfg')]; if (c && d) { Object.keys(d.o || {}).forEach((k) => { if (!(k in c)) delete CFG[k]; }); Object.assign(CFG, c); }
  carregarBaralhos(); aplicarAparencia(); aplicarExplicacoes(); aplicarEconomia(); aplicarMesaEsconde();
}
/** Volta uma mudança. Devolve quantas partes ficaram como estão, porque foram mudadas depois. */
async function rgDesfazer(r) {
  const c = { ficou: 0 };
  if (r.loja) { // primeiro a loja: sem ela, nada volta
    const R = LJ_REGRAS, agora = (await lcNaLoja(() => ljPedir('GET', ''))).config, nova = Object.assign(structuredClone(agora), rgLevar(ljSo(agora, Object.keys(r.loja.o || {})), r.loja, 'a', c));
    const { muda } = R.fechar(agora, nova, isoDoDia(Date.now()));
    if (Object.keys(muda).length) await lcNaLoja(() => ljPedir('PUT', '/config', Object.assign({ de: ljSo(agora, Object.keys(muda)) }, muda)));
    await ljAtualizar().catch(() => {});
  }
  const b = r.baralho;
  if (b) {
    const agora = acharBaralho(b.id), era = rgLevar(agora ? JSON.parse(JSON.stringify(dadosDoBaralho(agora))) : undefined, b.dif, 'a', c);
    if (b.pasta && !RG.regBaralhoVolta(r.id, b.id)) throw new Error('não consegui devolver as fotos');
    if (era && !A.salvarBaralho(b.id, JSON.stringify(era))) throw new Error('não consegui guardar o baralho');
  }
  rgLevarTudo(r.difs, 'a', c, RG_DADOS);
  rgReler(r.difs); RG.regApagar(r.id); // as imagens que esperavam a cópia continuam: voltaram a ter dono
  if (/^cobranca\./.test(r.op)) { const l = [leitura].concat(historico).find((h) => h && (h.id === r.alvo || (h.cobrancas || []).some((x) => x.id === r.alvo))); if (l) agendarEnvio(l); }
  if (b && acharBaralho(b.id)) gaReenviar(b.id).catch(() => {});
  if (fcCofre()) { if (fcOpc().mandar) fcMandar(true); gaSincronizar().catch(() => {}); mmSincronizar().catch(() => {}); }
  muQuieto(true); gpQuieto(true);
  return c.ficou;
}
PREPARAR.desfazer = () => {
  const l = RG ? rgTodos().filter((r) => r.est === 'feito' && r.mostra) : [], ul = $('ds-lista');
  $('ds-vazio').hidden = l.length > 0; $('ds-tudo').hidden = !l.length;
  ul.replaceChildren(...l.map((r, i) => {
    const li = document.createElement('li'), p = document.createElement('p'), b = document.createElement('button');
    p.id = 'ds-p-' + i; p.textContent = csData(r.quando) + ', ' + fcHora(r.quando) + ', ' + (r.de || 'o Claude') + ': ' + r.frase;
    b.textContent = 'Desfazer'; b.setAttribute('aria-describedby', p.id); b.onclick = () => dsUm(r, i); li.append(p, b); return li;
  }));
};
async function dsUm(r, i) {
  if (fcOcupado || nhRodando) { falar('Há uma busca em andamento. Espere terminar.', true); return; }
  if (!(await perguntar('Desfazer: ' + r.frase + ' O que você mudou depois nas mesmas partes fica como está.' + (r.loja ? ' A loja volta ao que era, na página.' : '') + (/^cobranca\./.test(r.op) ? ' O que a pessoa já viu no link da mesa não se apaga.' : ''), { sim: 'Desfazer' }))) return;
  fcOcupado = true;
  let t; try { const n = await rgDesfazer(r); t = 'Desfeito.' + (n ? ' ' + csPlural(n, 'parte ficou', 'partes ficaram') + ' como está agora, porque mudou depois.' : ''); } catch (e) { t = 'Não consegui desfazer: ' + String(e.message).replace(/\.$/, '') + '.'; } finally { fcOcupado = false; }
  PREPARAR.desfazer(); const bs = $('ds-lista').querySelectorAll('button'); (bs[Math.min(i, bs.length - 1)] || $('ds-vazio')).focus(); falar(t, true);
}
$('ds-tudo').onclick = async () => {
  if (!(await perguntar('Apagar todas as cópias? Nada muda nas suas fichas, mas essas mudanças não poderão mais ser desfeitas.', { sim: 'Apagar as cópias' }))) return;
  rgTodos().filter((r) => r.est === 'feito').forEach((r) => { if (r.provado || r.quando < Date.now() - RG_PROVA) rgApagar(r); else { if (r.imgs) csImgTirar(r.imgs); ['baralho', 'loja', 'imgs', 'frase'].forEach((k) => delete r[k]); r.mostra = false; rgGravar(r); } });
  PREPARAR.desfazer(); $('ds-vazio').focus(); falar('Cópias apagadas.', true);
};

// ---------------------------------------------------------------- começo
['b-na-hora', 'b-na-hora-d'].forEach((i) => { $(i).hidden = !NH; }); ['b-desfazer'].forEach((i) => { if ($(i)) $(i).hidden = !RG; });
if (NH && !DM) {
  if (NH_FUNDO) setTimeout(window.naHoraAgora, 300);
  else { setTimeout(() => { nhContar(); rgPodar(); }, 1500); setTimeout(() => { if (nhLigada()) window.naHoraAgora(); }, 3500); }
}
