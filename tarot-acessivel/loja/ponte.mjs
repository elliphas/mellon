// Loja do Ânima: a ponte com a Muse, outra assistente de IA. A porta de entrada: confere chave, permissão e limites, e registra. Documentação para ela: PONTE.md.
// Permissões: gestao (números, aqui), relatos (relatos.mjs), apresentacao, pedidos, rascunhos e publicar (ponte-loja.mjs). Cada uma liga e desliga à parte.
//
// Regras:
//   Desligada de fábrica. A chave nasce no app; aqui fica só o resumo dela, com nome próprio: não serve no lugar da chave do app nem da credencial do Claude, e nenhuma das duas serve aqui.
//   Em gestao, só números somados. Nunca sai nome, código de consulente, de pedido ou de compra, pergunta, contato, nascimento, resposta nem o valor de uma venda à parte.
//   De texto livre, só o nome dos serviços que estão à venda na página, que já é público. Os outros vão somados num item só.
//   Ponte desligada, chave errada ou revogada e loja sem dono recusam igual. O motivo só aparece para quem atende, no registro.
//   O registro leva data, ação e resultado, com nomes fixos daqui: nada do que veio no pedido é copiado, nem o endereço chamado. Ao publicar, leva também o código curto do pedido, lido do que está guardado.
//   Em relatos, só o que relatos.mjs deixa sair, e só dos relatos cuja página avisou que a Muse leria. A única mudança possível é marcar como triado.
//   A chave particular dos relatos (priv) chega do app trancada com a chave da ponte: sem ela, nem o servidor abre.
//   Rascunhos e publicar só valem com pedidos ligada. Publicar exige também o bot do Telegram ligado, que avisa de cada publicação.
//   A caixa da Muse no conector (caixaMuse) lê os mesmos números e relatos, com permissão própria: ver o fim do arquivo. Uma não depende da outra, e as duas podem ficar ligadas.
//   Área nova: uma linha em AREAS, com as rotas dela. Chave que já existe não ganha área nova sozinha.
import { seloPubServe } from './dados-gerados.mjs';
import { DIA, HORA, Problema, selo, hoje } from './contas.mjs';
import { lerAjustes, proporAjustes, listarPedidos, lerPedido, verBaralhos, sortearCartas, guardarRascunho, publicarResposta, largarAreas, PUBLICAR_DIA, mandarAudio, audioDaCaixa } from './ponte-loja.mjs';
import { largarAudios, CORPO_AUDIO } from './audio.mjs';
import { flyerDaCaixa, largarFlyers, CORPO_FLYER } from './flyer.mjs';
import { lerNaHora, mudarNaHora, CORPO_NAHORA } from './nahora.mjs';
import { lerNovos, triarRelatos, largarRelatos, caixaLe } from './relatos.mjs';
import { fecho } from './mais.mjs';

export const PONTE_MINUTO = 30, PONTE_DIA = 500;
const REG_MAX = 200, REG_DIAS = 90, REG_CONTA = 100; // linhas, dias e até quanto uma linha conta
const ESTADOS_PEDIDO = ['novo', 'aceito', 'publicado', 'recusado', 'cancelado', 'desfeito'];
const AREAS = {
  gestao: { '/api/ponte/gestao/resumo': { nome: 'ler os números da loja', fazer: numeros } },
  relatos: { '/api/ponte/relatos/novos': { nome: 'ler os relatos novos', fazer: lerNovos }, '/api/ponte/relatos/triar': { nome: 'marcar relatos como triados', metodo: 'POST', fazer: triarRelatos } },
  apresentacao: { '/api/ponte/apresentacao/ajustes': { nome: 'ler os ajustes da loja', fazer: lerAjustes }, '/api/ponte/apresentacao/propor': { nome: 'propor mudança na loja', metodo: 'POST', fazer: proporAjustes } },
  pedidos: { '/api/ponte/pedidos/abertos': { nome: 'listar os pedidos sem resposta', fazer: listarPedidos }, '/api/ponte/pedidos/{pedido}': { nome: 'ler um pedido', fazer: lerPedido } },
  rascunhos: { '/api/ponte/rascunhos/baralhos': { nome: 'ver os baralhos', fazer: verBaralhos }, '/api/ponte/rascunhos/sortear': { nome: 'sortear cartas para um pedido', metodo: 'POST', fazer: sortearCartas }, '/api/ponte/rascunhos/guardar': { nome: 'guardar rascunho num pedido', metodo: 'POST', fazer: guardarRascunho }, '/api/ponte/rascunhos/audio': { nome: 'mandar o áudio de uma resposta', metodo: 'POST', fazer: mandarAudio, caixa: audioDaCaixa } },
  publicar: { '/api/ponte/publicar/resposta': { nome: 'publicar uma resposta', metodo: 'POST', fazer: publicarResposta } }
};
const AUDIO = /^\/api\/(ponte|caixa)\/rascunhos\/audio$/, FLYER = '/api/caixa/apresentacao/flyer', NAHORA = '/api/caixa/nahora/mudar';
const PEDEM_PEDIDOS = ['rascunhos', 'publicar'], PEDEM_PAR = ['relatos', 'pedidos']; // as que dependem de outra permissão; as que precisam da chave que abre textos
/** O endereço com o código do pedido vira a rota dele. */
const rotaDe = (caminho) => { const m = /^\/api\/ponte\/pedidos\/([a-f0-9]{6})$/.exec(caminho); return m ? ['/api/ponte/pedidos/{pedido}', m[1]] : [caminho.includes('{') ? '' : caminho, '']; };
const SEM_CHAVE = { h: '', ligada: false, areas: [], pub: '', priv: '' };
const RECUSA = 'Acesso recusado.';

const ler = async (loja) => Object.assign({ ligada: false, h: '', areas: [], criada: 0 }, await loja.st.get('ponte'));
/** As linhas do registro com mais esta. A repetição da mesma hora soma numa linha só, para ninguém encher o registro nem gastar gravação sem fim. */
async function comLinha(loja, acao, resultado) {
  const t = loja.agora(), l = ((await loja.st.get('ponteReg')) || []).filter((x) => x.quando > t - REG_DIAS * DIA), i = l.findIndex((x) => x.acao === acao && x.resultado === resultado && t - x.desde < HORA);
  if (i < 0) return [{ desde: t, quando: t, acao, resultado, n: 1 }, ...l].slice(0, REG_MAX);
  if (l[i].n >= REG_CONTA) return null;
  const [x] = l.splice(i, 1); return [Object.assign(x, { quando: t, n: x.n + 1 }), ...l];
}
async function registrar(loja, acao, resultado, mais) {
  const r = await comLinha(loja, acao, resultado), m = Object.assign({}, mais, r ? { ponteReg: r } : {});
  if (Object.keys(m).length) await loja.por(m);
}

/** Quanto o corpo pode ter. O grande, do áudio e do flyer, só para quem já mostrou a chave certa: ninguém de fora enche a memória. */
export async function limiteDoCorpo(loja, caminho, chave, resumoDe, igual) {
  const m = AUDIO.exec(caminho);
  if (caminho === FLYER) { const v = await loja.st.get('caixaMuse'); if (v && v.h && igual(v.h, await resumoDe('loja-caixa:' + chave)) && v.areas.includes('apresentacao')) return CORPO_FLYER; }
  if (m) { const v = await loja.st.get(m[1] === 'ponte' ? 'ponte' : 'caixaMuse'); if (v && v.h && igual(v.h, await resumoDe('loja-' + m[1] + ':' + chave))) return CORPO_AUDIO; if (m[1] === 'caixa' && ((await caixaDoClaude(loja, chave, resumoDe, igual)) || { areas: [] }).areas.includes('rascunhos')) return CORPO_AUDIO; }
  if (caminho === NAHORA) { const v = await loja.st.get('caixaMuse'), cl = await caixaDoClaude(loja, chave, resumoDe, igual); if ((cl && cl.areas.includes('nahora')) || (v && v.h && v.areas.includes('nahora') && igual(v.h, await resumoDe('loja-caixa:' + chave)))) return CORPO_NAHORA; }
  return /^ponte_[a-f0-9]{64}$/.test(chave) ? 160000 : 4000;
}
/** Sem ponte nem caixa que ainda possa mandar áudio, o que esperava sai. O flyer sugerido, sem a caixa que o mandou, também. */
async function acertarEsperas(loja) { const x = await loja.st.get('caixaClaude'); if (!(x && x.areas.includes('rascunhos'))) await largarAudios(loja, 'claude'); const p = await ler(loja), c = await loja.st.get('caixaMuse'); if (!(p.h && p.areas.includes('rascunhos')) && !(c && c.areas.includes('rascunhos'))) await largarAudios(loja, 'muse'); if (!(c && c.areas.includes('apresentacao'))) await largarFlyers(loja); }

/** O que chega por /api/ponte. Roda dentro da fila da loja. resumoDe e igual vêm de loja.js. */
export async function atenderPonte(loja, { caminho: endereco, metodo, chave, corpo, busca, ip }, { resumoDe, igual }) {
  const p = await ler(loja), dono = await loja.dono(), h = await resumoDe('loja-ponte:' + chave), certa = igual(p.h || '0'.repeat(64), h);
  if (!certa || !p.h || !p.ligada || !dono) {
    loja.frear('ponte:' + ip, PONTE_MINUTO, 60000);
    if (p.criada) await registrar(loja, 'tentativa de entrar', !p.h ? 'recusada: não há chave' : !certa ? 'recusada: chave errada' : 'recusada: ponte desligada');
    throw new Problema(RECUSA, 401);
  }
  const [caminho, codigo] = rotaDe(endereco), area = Object.keys(AREAS).find((a) => Object.prototype.hasOwnProperty.call(AREAS[a], caminho)), rota = area && AREAS[area][caminho], raiz = caminho === '/api/ponte'; let acao = raiz ? 'ver as permissões' : rota ? rota.nome : 'pedir algo que não existe';
  const negar = async (motivo, texto, status) => { await registrar(loja, acao, motivo); throw new Problema(texto, status); };
  try { loja.frear('ponte:chave', PONTE_MINUTO, 60000); } catch (e) { return negar('recusada: muitas por minuto', e.message, 429); }
  const dia = hoje(loja.agora()), uso = p.uso && p.uso.dia === dia ? p.uso : { dia, n: 0 };
  if (uso.n >= PONTE_DIA) return negar('recusada: limite do dia', 'O limite de chamadas de hoje acabou. Volte amanhã.', 429);
  uso.n++; const gasto = { ponte: Object.assign(p, { uso }) };
  const recusar = async (motivo, texto, status) => { await registrar(loja, acao, motivo, gasto); throw new Problema(texto, status); };
  if (!raiz && !rota) return recusar('recusada: não existe', 'Esta rota não existe.', 404);
  const pede = (rota && rota.metodo) || 'GET'; if (metodo !== pede) return recusar(pede === 'GET' ? 'recusada: só leitura' : 'recusada: método errado', 'Esta rota só aceita ' + pede + '.', 405);
  if (busca) return recusar('recusada: endereço com dados', 'Esta rota não recebe nada no endereço. Se a chave foi escrita nele, peça para trocar a chave no Ânima.', 400);
  if (rota && !p.areas.includes(area)) return recusar('recusada: área desligada', 'Esta área não está liberada.', 403);
  const r = raiz ? { versao: 1, areas: p.areas, rotas: p.areas.flatMap((a) => Object.keys(AREAS[a] || {})), limites: { por_minuto: PONTE_MINUTO, por_dia: PONTE_DIA, publicacoes_por_dia: PUBLICAR_DIA } } : await rota.fazer(loja, { p, chave, corpo, codigo, nota: (t) => { acao = t; } }).catch((e) => (e instanceof Problema ? recusar(e.status === 400 ? 'recusada: pedido mal formado' : e.status === 404 ? 'recusada: não achei o pedido' : e.status === 429 ? 'recusada: limite de publicações do dia' : 'recusada: não podia agora', e.message, e.status) : Promise.reject(e)));
  await registrar(loja, acao, 'atendida', gasto);
  return r;
}

/** Os números da loja. Tudo aqui é contagem ou soma. */
async function numeros(loja) {
  const t = loja.agora(), cfg = await loja.cfg(), pedidos = await loja.lista('p:'), compras = await loja.lista('o:'), f = await fecho(loja);
  const abertos = pedidos.filter((p) => loja.aberta(p, 'p')), conta = (l, c) => l.filter(c).length, ate = (h) => conta(abertos, (p) => p.prazo > t && p.prazo <= t + h * HORA);
  const venda = cfg.servicos.filter((s) => s.ativo), linha = (servico, l) => ({ servico, sem_resposta: conta(l, (p) => loja.aberta(p, 'p')), total: l.length });
  const fora = pedidos.filter((p) => !venda.some((s) => s.id === p.servico.id)), conferir = compras.filter((o) => o.estado === 'avisou');
  return {
    area: 'gestao', gerado_em: new Date(t).toISOString(), fuso: 'America/Sao_Paulo',
    loja: { situacao: !cfg.pix ? 'incompleta' : cfg.pausada ? 'pausada' : 'aberta', volta_em: (cfg.pausada && cfg.volta) || null },
    pedidos: {
      sem_resposta: abertos.length, prazos: { vencidos: conta(abertos, (p) => p.prazo <= t), vencem_em_24h: ate(24), vencem_em_72h: ate(72) },
      por_estado: Object.fromEntries(ESTADOS_PEDIDO.map((e) => [e, conta(pedidos, (p) => p.estado === e)])),
      por_servico: venda.map((s) => linha(s.nome, pedidos.filter((p) => p.servico.id === s.id))).concat(fora.length ? [linha('Serviços que não estão à venda', fora)] : [])
    },
    mes: { mes: f.mes, vendas: f.vendasMes, entrou_em_centavos: f.valorMes, creditos_vendidos: f.creditosVendidos, pedidos_respondidos: f.entregues, creditos_entregues: f.creditosEntregues },
    creditos_por_entregar: { livres: f.livres, reservados: f.reservados },
    alertas: { pagamentos_para_conferir: conferir.length, pagamentos_para_conferir_ha_mais_de_24h: conta(conferir, (o) => (o.avisou || o.criado) <= t - DIA) }
  };
}

// ---------------------------------------------------------------- quem atende, pelo app
/** O que a tela mostra. O resumo da chave não sai daqui. */
export async function verPonte(loja) {
  const p = await ler(loja), t = loja.agora();
  return { ligada: p.ligada, chave: !!p.h, criada: p.h ? p.criada : 0, areas: p.areas, relatos: !!p.pub, registro: ((await loja.st.get('ponteReg')) || []).filter((x) => x.quando > t - REG_DIAS * DIA).map(({ quando, acao, resultado, n }) => ({ quando, acao, resultado, n })) };
}
export async function mudarPonte(loja, { fazer, resumo, areas, pub, priv, id, foi }) {
  const p = await ler(loja), semChave = () => { if (!p.h) throw new Problema('Ainda não há chave. Crie uma.', 409); };
  let feito;
  if (fazer === 'chave') {
    if (!/^[a-f0-9]{64}$/.test(resumo || '')) throw new Problema('Chave mal formada.');
    feito = p.h ? 'trocar a chave' : 'criar a chave e ligar';
    if (!p.h) Object.assign(p, { ligada: true, areas: ['gestao'] }); // chave nova começa só com os números
    const par = (await seloPubServe(pub)) && !!selo(priv, 2000, 'A chave dos relatos'), daCaixa = await caixaLe(loja);
    if (par && daCaixa && daCaixa !== pub) throw new Problema('A caixa da Muse lê os relatos com outra chave. No Ânima, desligue Relatos de problemas na caixa, crie a chave da ponte e ligue de novo.', 409);
    if (p.pub && (!par || pub !== p.pub)) { if (!daCaixa) await largarRelatos(loja); await largarAreas(loja, p.areas.filter((a) => a !== 'pedidos')); }
    if (!par) p.areas = p.areas.filter((a) => !PEDEM_PAR.concat(PEDEM_PEDIDOS).includes(a)); // app antigo: não sabe fazer a chave que abre textos
    Object.assign(p, { h: resumo, criada: loja.agora(), pub: par ? pub : '', priv: par ? priv : '' });
  } else if (fazer === 'ligar') { semChave(); p.ligada = true; feito = 'ligar a ponte'; } else if (fazer === 'desligar') { p.ligada = false; feito = 'desligar a ponte'; await largarAreas(loja, p.areas.filter((a) => a !== 'pedidos')); } else if (fazer === 'areas') {
    semChave(); if (!Array.isArray(areas) || areas.some((a) => !Object.prototype.hasOwnProperty.call(AREAS, a))) throw new Problema('Área desconhecida.');
    if (!p.pub && areas.some((a) => PEDEM_PAR.includes(a))) throw new Problema('Esta chave é antiga e não abre textos. Troque a chave da ponte e tente de novo.', 409);
    const novas = areas.filter((a) => !p.areas.includes(a)), quer = areas.includes('pedidos') ? areas : areas.filter((a) => !PEDEM_PEDIDOS.includes(a)); // sem pedidos, caem as que dependem dela
    if (novas.some((a) => PEDEM_PEDIDOS.includes(a)) && !areas.includes('pedidos')) throw new Problema('Ligue antes a permissão Pedidos.', 409);
    if (novas.includes('publicar') && !((await loja.dono()) || {}).tg) throw new Problema('Ligue antes o seu Telegram ao bot, em Ajustes da loja: ele avisa você de cada publicação.', 409);
    p.areas = Object.keys(AREAS).filter((a) => quer.includes(a)); feito = 'mudar as permissões: ' + (p.areas.join(', ') || 'nenhuma'); await largarAreas(loja, p.areas);
  } else if (fazer === 'revogar') { if (!p.h) return verPonte(loja); Object.assign(p, SEM_CHAVE); if (!(await caixaLe(loja))) await largarRelatos(loja); await largarAreas(loja, []); feito = 'revogar a chave'; } else if (fazer === 'tirarMudanca' || fazer === 'tirarRascunho') { // a pessoa decidiu no app
    if (!/^[a-f0-9]{12}$/.test(id || '')) throw new Problema('Código mal formado.');
    await loja.st.delete((fazer === 'tirarMudanca' ? 'mm:' : 'mr:') + id); feito = fazer === 'tirarRascunho' ? 'tirar um rascunho da Muse' : foi ? 'publicar uma mudança proposta' : 'recusar uma mudança proposta'; } else throw new Problema('Ação desconhecida.', 404);
  await registrar(loja, feito, 'feito no Ânima', { ponte: p }); await acertarEsperas(loja);
  return verPonte(loja);
}
/** A loja mudou de aparelho: as chaves dadas no antigo param de valer, a da ponte e a da caixa. */
export async function largarPonte(loja) {
  if (await loja.st.get('caixaClaude')) { await loja.st.delete('caixaClaude'); await acertarEsperas(loja); }
  if (await loja.st.get('caixaMuse')) { await loja.st.delete('caixaMuse'); await largarRelatos(loja); await acertarEsperas(loja); }
  const p = await ler(loja); if (!p.h) return;
  await largarRelatos(loja); await largarAreas(loja, []); await registrar(loja, 'revogar a chave', 'loja ligada em outro aparelho', { ponte: Object.assign(p, SEM_CHAVE) }); await acertarEsperas(loja);
}

// ---------------------------------------------------------------- a caixa da Muse no conector
// O mesmo que a ponte dá em gestao e relatos, só o áudio de rascunhos, e de apresentacao só o flyer (sugerir e, com o sim da pessoa, publicar), que a ponte não tem, para a Muse usar uma chave só, a da caixa dela (conector/muse.mjs).
//   Quem chama é o conector, com uma permissão que o app cria e a caixa guarda cifrada com a senha dela. Aqui fica só o resumo, com nome próprio: não serve na ponte, nem para publicar, nem no lugar da chave do app.
//   As respostas saem das mesmas funções da ponte, com o mesmo tapado. O registro de uso fica na caixa, no conector.
//   A chave particular dos relatos é a mesma da ponte, trancada à parte com esta permissão. A página fecha uma cópia só, e a triagem de uma vale para a outra.
//   O rascunho e a publicação da caixa não passam por aqui: ficam no conector e em doClaude (loja.js). Por aqui só entra o áudio que vai com eles. As mudanças da loja também ficam no conector; daqui, só o flyer (flyer.mjs) e, com Loja na hora ligada, a mudança que vale já (nahora.mjs).
const CAIXA_AREAS = ['gestao', 'relatos', 'rascunhos', 'apresentacao', 'nahora'], CAIXA_NOMES = { gestao: 'ler números', relatos: 'ler relatos', rascunhos: 'mandar áudio de resposta', apresentacao: 'sugerir e publicar flyer de serviço', nahora: 'mudar os ajustes na hora' }, CAIXA_MINUTO = 60;
const CAIXA_ROTAS = { gestao: AREAS.gestao, relatos: AREAS.relatos, rascunhos: { '/api/ponte/rascunhos/audio': AREAS.rascunhos['/api/ponte/rascunhos/audio'] }, apresentacao: { '/api/ponte/apresentacao/flyer': { metodo: 'POST', caixa: flyerDaCaixa } }, nahora: { '/api/ponte/nahora/ajustes': { caixa: lerNaHora }, '/api/ponte/nahora/mudar': { metodo: 'POST', caixa: mudarNaHora } } }; // só isto se chama pela caixa
// A caixa do Claude (caixaClaude) usa as mesmas rotas com outra permissão, e só em três áreas: gestao, rascunhos (o áudio) e nahora. Relatos e flyer são só da Muse, por decisão de quem é dono do app.
const CLAUDE_AREAS = ['gestao', 'rascunhos', 'nahora'];
async function caixaDoClaude(loja, chave, resumoDe, igual) { const v = await loja.st.get('caixaClaude'); return igual((v && v.h) || '0'.repeat(64), await resumoDe('loja-caixa-claude:' + chave)) && v ? { areas: v.areas.filter((a) => CLAUDE_AREAS.includes(a)), h: v.h, de: 'claude' } : null; }
/** Pelo app: as áreas que valem agora para o Claude. Sem resumo ou sem área, revoga. */
export async function mudarCaixaClaude(loja, { resumo, areas }) {
  const quer = CLAUDE_AREAS.filter((a) => Array.isArray(areas) && areas.includes(a));
  if (!resumo || !quer.length) await loja.st.delete('caixaClaude');
  else { if (!/^[a-f0-9]{64}$/.test(resumo)) throw new Problema('Permissão mal formada.'); await loja.st.put('caixaClaude', { h: resumo, areas: quer, desde: loja.agora() }); }
  await acertarEsperas(loja);
  return 'A caixa do Claude ' + (quer.length && resumo ? 'pode, na loja: ' + quer.map((a) => CAIXA_NOMES[a]).join(', ') + '.' : 'não tem mais permissão direta na loja.');
}
/** O que chega por /api/caixa. Roda dentro da fila da loja. */
export async function atenderCaixa(loja, { caminho, metodo, chave, corpo, ip }, { resumoDe, igual }) {
  const claude = await caixaDoClaude(loja, chave, resumoDe, igual), c = claude || await loja.st.get('caixaMuse');
  if ((!claude && !igual((c && c.h) || '0'.repeat(64), await resumoDe('loja-caixa:' + chave))) || !c || !(await loja.dono())) { loja.frear('caixa:' + ip, PONTE_MINUTO, 60000); throw new Problema(RECUSA, 401); }
  loja.frear(claude ? 'caixa:claude' : 'caixa:chave', CAIXA_MINUTO, 60000);
  const na = caminho.replace(/^\/api\/caixa\//, '/api/ponte/'), area = CAIXA_AREAS.find((a) => Object.prototype.hasOwnProperty.call(CAIXA_ROTAS[a], na)); if (!area) throw new Problema('Esta rota não existe.', 404);
  const rota = CAIXA_ROTAS[area][na]; if (metodo !== (rota.metodo || 'GET')) throw new Problema('Método errado.', 405);
  if (!c.areas.includes(area)) throw new Problema('Esta área não está liberada.', 403);
  return (rota.caixa || rota.fazer)(loja, { p: c, chave, corpo, tranca: 'loja-caixa-selo:' });
}
/** Pelo app: a permissão da caixa, com as áreas que valem agora. Sem resumo ou sem área, revoga. */
export async function mudarCaixa(loja, { resumo, areas, pub, priv }) {
  const lia = await caixaLe(loja), quer = CAIXA_AREAS.filter((a) => Array.isArray(areas) && areas.includes(a)), p = await ler(loja);
  if (!resumo || !quer.length) await loja.st.delete('caixaMuse');
  else {
    if (!/^[a-f0-9]{64}$/.test(resumo)) throw new Problema('Permissão mal formada.');
    const c = { h: resumo, areas: quer, desde: loja.agora(), pub: '', priv: '' };
    if (quer.includes('relatos')) {
      if (!(await seloPubServe(pub))) throw new Problema('Falta a chave dos relatos.');
      if (p.pub && p.pub !== pub) throw new Problema('A ponte da loja lê os relatos com outra chave. Apague a chave antiga da ponte, no Ânima, em Perfil e ajustes, Assistentes, Muse, e tente de novo.', 409);
      Object.assign(c, { pub, priv: selo(priv, 2000, 'A chave dos relatos') });
    }
    await loja.st.put('caixaMuse', c);
  }
  await acertarEsperas(loja);
  const le = await caixaLe(loja); if (lia && lia !== le && !(p.pub && p.areas.includes('relatos'))) await largarRelatos(loja);
  return 'A caixa da Muse ' + (quer.length && resumo ? 'pode, na loja: ' + quer.map((a) => CAIXA_NOMES[a]).join(', ') + '.' : 'não tem mais permissão direta na loja.');
}
