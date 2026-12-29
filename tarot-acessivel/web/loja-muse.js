// Ânima: os pedidos, os rascunhos e as mudanças da loja da Muse. Carregado depois de loja.js. No servidor: loja/ponte.mjs e loja/ponte-loja.mjs.
//
// A ponte da loja não tem mais tela: a Muse usa a caixa dela, no conector (conector-muse.js). Quem tinha uma chave da ponte continua com ela valendo, com as permissões de antes, até tocar em Apagar a chave antiga da ponte, na Caixa da Muse. Não dá para criar outra nem mudar as permissões.
//
// Regras:
//   Só com a chave antiga ainda valendo, e com a permissão Pedidos. O app abre a pergunta aqui, monta o que pode ir e fecha para a chave da ponte (PN_PAR): o servidor guarda sem ler.
//   Vão: pergunta (ou a anotação, se veio por áudio) e as cartas que já saíram, com nome e posição. O nome, o serviço e o prazo a loja já tem.
//   Não vão: áudio, contexto, nascimento, cálculo de mapa ou numerologia, contato, créditos, pagamento, leituras, anotações, fichas nem consultas.
//   Fica de fora quem ainda não aceitou o texto que fala da Muse e quem está em Nunca mandar esta ficha. Marcou, a cópia sai do servidor na hora.
//   Áudio que ela manda para uma resposta: loja-audio.js.
//   Rascunho e mudança proposta ficam na loja até a pessoa decidir aqui. Nada disso entra sozinho.
'use strict';

// ---------------------------------------------------------------- a chave antiga da ponte
const PN_PAR = 'anima.lojaPontePar', PN_HA = 'anima.lojaPonte'; // o par que abre relatos e pedidos, usado também pela caixa; e só a marca de que há uma chave na loja, nunca a chave
let pnVisto = null; // o que a loja disse da chave antiga, na última vez
const pnPedir = (metodo, corpo) => ljPedir(metodo, '/ponte', corpo);
function pnSumiu() { pnVisto = null; localStorage.removeItem(PN_HA); }
/** Pergunta à loja se ainda há chave antiga. Loja sem ponte (404): não há. */
async function pnVer() {
  if (!ljEu() || window.__lojaParada) return;
  try { const d = await pnPedir('GET'); if (d.chave) { pnVisto = d; guardar(PN_HA, true); } else pnSumiu(); } catch (e) { if (e.status === 404) pnSumiu(); }
}
/** Apaga a chave antiga na loja, com as cópias, os rascunhos e as propostas que vieram por ela. O par fica se a caixa ainda abre relatos com ele. */
async function pnApagar() {
  try { await pnPedir('POST', { fazer: 'revogar' }); } catch (e) { if (e.status !== 404) throw e; }
  pnSumiu(); if (!muCfg().ler) localStorage.removeItem(PN_PAR);
}
/** Ao tirar a loja deste aparelho: sem ele, ninguém poderia apagar a chave antiga. Loja sem ponte (404) e loja que já é de outro aparelho (401, a chave caiu lá) não atrapalham; sem internet, só se há chave. */
async function pnLargar() { try { await pnPedir('POST', { fazer: 'revogar' }); } catch (e) { if (![401, 404].includes(e.status) && guardado(PN_HA, false)) throw e; } pnSumiu(); localStorage.removeItem(PN_PAR); }

const PM_MAX = 100, PM_LOTE = 250000;
const pmPonte = () => (lj.dados && lj.dados.ponte) || null; // loja antiga no ar não manda
const pmTem = (area) => { const d = pmPonte(); return !!(ljEu() && d && d.ligada && d.areas.includes(area)); };
const pmVai = () => pmTem('pedidos') && (guardado(PN_PAR, null) || {}).pub === pmPonte().pub;
/** Por que este pedido não vai para a Muse, ou vazio se vai. */
function pmMotivo(p) {
  const c = ljClienteDe(p.cid); if (!c) return 'a pessoa saiu da loja';
  if (!(c.privacidade >= LJ_PRIVACIDADE_MUSE)) return 'a pessoa ainda não aceitou o texto novo, que fala da Muse. A página dela pede isso ao abrir';
  return lcNunca(p.cid) ? 'a ficha está em Nunca mandar esta ficha' : '';
}
async function pmMontar(p) {
  const q = await ljAbrirSelo('p' + p.id + p.cif.slice(-12), p.cif), nota = p.nota && await ljAbrirSelo('n' + p.nota.slice(-20), p.nota);
  const so = lcSoNoApp(p, q, nota).concat(lpQual(p.servico) ? ['o cálculo, porque sai dos dados de nascimento'] : []);
  return { pergunta: (p.voz ? nota && nota.texto : q && q.pergunta) || '', voz: !!p.voz, so, jogo: lpTiragensDe(p).slice(0, 8).map(({ leitura: fora, ...t }) => t) };
}

let pmFila = Promise.resolve();
/** Manda o que mudou e tira o que não pode mais estar lá. */
function pmSincronizar() { const r = pmFila.then(pmTrocar); pmFila = r.catch(() => {}); return r; }
async function pmTrocar() {
  if (!pmVai()) return;
  const par = guardado(PN_PAR, null), d = pmPonte(), vao = lj.dados.pedidos.filter((p) => lcAberto(p) && !pmMotivo(p)).sort((a, b) => a.prazo - b.prazo).slice(0, PM_MAX), ficam = vao.map((p) => p.id), lotes = [{}]; let tam = 0;
  for (const p of vao) {
    const o = await pmMontar(p), h = seloHex(await seloResumo(par.priv + JSON.stringify(o))).slice(0, 32); if (d.foram[p.id] === h) continue; // com a chave particular no meio, o servidor não adivinha a pergunta pelo resumo
    const cif = await seloFechar(par.pub, o); if (tam && tam + cif.length > PM_LOTE) { lotes.push({}); tam = 0; } tam += cif.length; lotes[lotes.length - 1][p.id] = { h, cif };
  }
  if (!Object.keys(lotes[0]).length && Object.keys(d.foram).every((id) => ficam.includes(id))) return;
  for (const novos of lotes) d.foram = (await ljPedir('PUT', '/ponte/pedidos', { pub: par.pub, ficam, novos })).foram;
}
/** Depois de cada busca na loja, em silêncio. */
function pmQuieto() { if (lj.dados) pmSincronizar().catch(() => {}); }
/** Marcou ou desmarcou Nunca mandar esta ficha: acerta a loja na hora. Devolve o que dizer, se falhar. */
async function pmFichaMudou() {
  if (!ljEu() || !guardado(PN_HA, false)) return '';
  try { if (!lj.dados) lj.dados = await ljPedir('GET', ''); await pmSincronizar(); return ''; } catch (e) { return ' Não consegui tirar os pedidos dela da chave antiga da ponte agora: ' + e.message + ' Abra a Loja quando houver internet.'; }
}

// ---------------------------------------------------------------- o rascunho, na tela do pedido
const pmRascunho = (p) => (pmPonte() && lcAberto(p) && pmPonte().rascunhos.find((r) => r.id === p.id)) || null;
const pmTirar = async (fazer, id, foi) => { await ljPedir('POST', '/ponte', { fazer, id, foi }); const d = pmPonte(), k = fazer === 'tirarMudanca' ? 'mudancas' : 'rascunhos'; if (d) d[k] = d[k].filter((x) => x.id !== id); };
async function pmNoPedido(p) {
  if (!lcAberto(p) || !pmPonte()) return [];
  const s = pmRascunho(p), r = s && await ljAbrirSelo('m' + s.id + s.cif.slice(-12), s.cif), motivo = pmTem('pedidos') && pmMotivo(p), nome = ljNome(p.cid);
  if (!s && !pmTem('pedidos')) return [];
  return [ljEl('h3', {}, 'Muse'),
    pmTem('pedidos') && ljP(motivo ? 'Este pedido não vai para a Muse: ' + motivo + '.' : pmPonte().foram[p.id] ? 'A Muse pode ler este pedido: o nome, a pergunta, o serviço, o prazo e as cartas que saíram.' : 'Este pedido ainda não chegou à Muse. Vai quando a loja atualizar.'),
    s && ljP(r ? 'A Muse deixou um rascunho em ' + ljQuando(s.quando) + (r.tiragens.length ? ', com ' + csPlural(r.tiragens.length, 'tiragem', 'tiragens') : '') + (r.audio ? ', e um áudio' : '') + '. Só você vê. Nada vai para ' + nome + ' antes de você publicar.' : 'Há um rascunho da Muse que não abre neste aparelho.'), r && ljP(r.texto, 'texto-loja'),
    r && ljBotao('Revisar o rascunho da Muse', async () => {
      const c = $('lq-texto'); if ((c.value.trim() || lcRascunho(p)) && !(await perguntar('O campo de resposta já tem um texto. Trocar pelo rascunho da Muse?', { sim: 'Trocar' }))) return;
      guardar(LC_RASC, Object.assign(guardado(LC_RASC, {}), { [lcCurto(p.id)]: { texto: String(r.texto || ''), tiragens: r.tiragens, quando: Date.now(), de: 'muse', audio: r.audio } })); c.value = r.texto; lj.tirDe = ''; lpPorRascunho(p);
      let falha = ''; try { await pmTirar('tirarRascunho', p.id); } catch (e) { falha = ' A cópia que está na loja não saiu: ' + e.message; }
      await LJ_TELAS['loja-pedido'](); const n = lj.tir.length; (n ? $('lq-tiragens-d') : c).focus(); falar('O rascunho está no campo de resposta' + (n ? ', com ' + csPlural(n, 'tiragem', 'tiragens') : '') + '. Leia, mude o que quiser e publique.' + falha);
    }, 'principal'),
    s && ljBotao('Apagar o rascunho da Muse', async () => { if (!(await perguntar('Apagar o rascunho da Muse?', { sim: 'Apagar' }))) return; await pmTirar('tirarRascunho', p.id); await LJ_TELAS['loja-pedido'](); falar('Apagado.'); })];
}

// ---------------------------------------------------------------- as mudanças propostas, na primeira tela da loja
const pmMudancas = () => (pmPonte() ? pmPonte().mudancas : []);
/** A mudança em palavras, com o que está na loja agora. Vem de fora: o caminho que o app não conhece aparece como está. */
function pmFalar(m) {
  const c = lj.dados.config, R = LJ_REGRAS, nova = structuredClone(c), dizer = (f, x) => { try { return f(); } catch (e) { return x; } };
  return Object.entries(m.valores).map(([k, v]) => { const velho = dizer(() => R.falarValor(c, k, R.ler(c, k)), 'não está na loja'); dizer(() => R.por(nova, k, v)); return dizer(() => R.falarCaminho(v === null ? c : nova, k), k) + ': de ' + velho + ', para ' + dizer(() => R.falarValor(nova, k, v), String(v)) + '.'; });
}
async function pmDecidir(m, sim) {
  if (!sim) { await pmTirar('tirarMudanca', m.id, false); await ljAtualizar(); falar('Recusada. A loja não mudou.'); return; }
  const r = await GA_OPS['loja.mudar']({ frase: m.frase, valores: m.valores, antes: m.antes, deMuse: true }).catch((e) => { throw new Error('Não publiquei: ' + e.message.replace(/\.$/, '') + '.' + (e instanceof GaErro ? ' Se não servir mais, recuse.' : '')); });
  if (r === 'recusado') { falar('Não publiquei. A proposta continua aqui.'); return; }
  await pmTirar('tirarMudanca', m.id, true); await ljAtualizar(); falar(r === 'nada' ? 'A loja já estava assim. Tirei a proposta.' : 'Publicada na loja.');
}
const pmAviso = () => pmMudancas().length && [ljEl('h3', {}, 'Mudanças propostas pela Muse'), ...pmMudancas().map((m, i, l) => {
  const rot = l.length > 1 ? ' ' + (i + 1) : '';
  return ljEl('div', { classe: 'barra-consulta' }, ljEl('h4', {}, 'Proposta' + rot + ', de ' + ljQuando(m.quando)), ljLista(pmFalar(m)), ljP('Nada mudou ainda. Publicar vale na hora, para todo mundo que abrir a loja.', 'ajuda'),
    ljBotao('Publicar a proposta' + rot, () => pmDecidir(m, true), 'principal'), ljBotao('Recusar a proposta' + rot, () => pmDecidir(m, false)));
})];

pmQuieto();
