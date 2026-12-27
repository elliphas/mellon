// Loja do Ânima: férias e limite do dia, fecho do mês, boas-vindas, depoimentos, cupons e indicação. Cada um se liga e desliga sozinho.
//
// Regras:
//   Boas-vindas: uma vez por cadastro, e uma por lugar a cada 30 dias, para ninguém criar páginas só para ganhar.
//   Cupom: uma vez por pessoa e até o limite de usos. A compra desfeita devolve o uso.
//   Indicação: os dois ganham só quando a primeira compra de quem chegou for aprovada, e até o limite de quem indica.
//   Depoimento: vai para a página da loja só com a autorização de quem escreveu e a aprovação de quem atende. Pode ser tirado a qualquer hora.
import { LJ_TIPOS } from './dados-gerados.mjs';
import { Problema, creditos, reais, plural, texto, semAcento, saldoDe, lotes, hoje, mesNome } from './contas.mjs';

// ---------------------------------------------------------------- férias e limite do dia
export const emPausa = (c, t) => !!c.pausada && !(c.volta && hoje(t) >= c.volta);
export const avisoDaPausa = (c) => [c.avisoPausa, c.volta ? 'Volta em ' + c.volta.split('-').reverse().join('/') + '.' : ''].filter(Boolean).join(' ');
const contaHoje = async (loja) => { const h = await loja.st.get('hoje'), d = hoje(loja.agora()); return h && h.dia === d ? h : { dia: d, n: 0 }; };
export const cheia = async (loja, c) => !!c.limiteDia && (await contaHoje(loja)).n >= c.limiteDia;
/** O que gravar junto do pedido novo. Esclarecimento e livro não contam. */
export async function contarPedido(loja, cfg, p) {
  if (LJ_TIPOS[p.servico.tipo].sobre) return {};
  if (await cheia(loja, cfg)) throw new Problema('Os pedidos de hoje já se esgotaram. Amanhã abre de novo. Nada foi gasto.', 409);
  const h = await contaHoje(loja); h.n++; p.dia = h.dia;
  return { hoje: h };
}
/** Quem desiste no mesmo dia devolve a vaga. */
export async function devolverVaga(loja, p) { const h = await contaHoje(loja); return p.dia === h.dia && h.n > 0 ? { hoje: { dia: h.dia, n: h.n - 1 } } : {}; }

// ---------------------------------------------------------------- fecho do mês
/** mes: 'AAAA-MM'. O que ainda falta entregar é sempre o de agora. */
export async function fecho(loja, mes) {
  const t = loja.agora(), m = /^\d{4}-\d{2}$/.test(mes || '') ? mes : hoje(t).slice(0, 7), doMes = (x) => hoje(x.quando).slice(0, 7) === m;
  const v = (await loja.lista('v:')).filter((x) => !x.devolvida), vm = v.filter(doMes), g = (await loja.lista('g:')).filter(doMes), livros = new Map();
  (await loja.st.list({ prefix: 'l:' })).forEach((x, k) => { const c = k.split(':')[1]; if (!livros.has(c)) livros.set(c, []); livros.get(c).push(x); });
  let livres = 0, reservados = 0;
  livros.forEach((l) => { const s = saldoDe(l); livres += s.disponivel - lotes(l).filter((x) => x.vence && x.vence <= t).reduce((n, x) => n + x.resta, 0); reservados += s.reservado; });
  const soma = (l, k) => l.reduce((s, x) => s + x[k], 0);
  return { mes: m, valorMes: soma(vm, 'valor'), vendasMes: vm.length, entregues: g.length, creditosEntregues: soma(g, 'creditos'), total: soma(v, 'valor'), vendas: v.length, livres, reservados, abertos: (await loja.abertos()).filter(([k]) => k === 'p').length };
}
export const falarFecho = (f) => 'Fecho de ' + mesNome(f.mes) + '.\nEntraram ' + reais(f.valorMes) + ' em ' + plural(f.vendasMes, 'venda', 'vendas') + '.\n' + plural(f.entregues, 'pedido respondido', 'pedidos respondidos') + ', que somam ' + creditos(f.creditosEntregues) + '.\nAinda por entregar, hoje: ' + creditos(f.livres + f.reservados) + '. São ' + f.livres + ' livres nas contas e ' + f.reservados + ' reservados em ' + plural(f.abertos, 'pedido aberto', 'pedidos abertos') + '.';

// ---------------------------------------------------------------- boas-vindas
/** Os créditos de boas-vindas, prontos para gravar. */
export async function boasVindas(loja, c, cfg) {
  const b = cfg.boasVindas;
  if (b.tipo !== 'credito' || !b.valor || c.semBrinde || !c.aceite) return {};
  return loja.lancar(await loja.livro(c.id), c.id, 'boasvindas', { tipo: 'cortesia', d: b.valor, texto: 'Boas-vindas', vence: loja.vencimento(cfg) });
}
/** O preço para esta pessoa: a primeira pergunta pode ter desconto. */
export function precoPara(c, s, cfg) {
  const b = cfg.boasVindas;
  return b.tipo === 'desconto' && b.valor && s.tipo === 'pergunta' && s.preco && !c.semBrinde && !c.primeira ? Math.ceil(s.preco * (100 - b.valor) / 100) : s.preco;
}

// ---------------------------------------------------------------- cupons
export const codigoCupom = (t) => semAcento(t).toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 20);
export async function cupomPara(loja, c, codigo, cfg) {
  const cod = codigoCupom(codigo), k = cod && cfg.cupons.find((x) => x.id === cod), usos = k ? await loja.st.list({ prefix: 'u:' + cod + ':' }) : null;
  if (!k || !k.ativo || (k.ate && hoje(loja.agora()) > k.ate)) throw new Problema('Este cupom não vale ou já venceu.', 404);
  if (usos.has('u:' + cod + ':' + c.id)) throw new Problema('Você já usou este cupom.', 409);
  if (usos.size >= k.limite) throw new Problema('Este cupom já se esgotou.', 409);
  return k;
}
export function comCupom(p, k) {
  if (!k) return { nome: p.nome, creditos: p.creditos, valor: p.valor };
  return k.tipo === 'desconto' ? { nome: p.nome, creditos: p.creditos, valor: Math.max(100, Math.min(p.valor, Math.round(p.valor * (100 - k.valor) / 100))), cupom: k.id } : { nome: p.nome, creditos: p.creditos + k.valor, valor: p.valor, cupom: k.id };
}
export const falarCupom = (k) => k.id + ': ' + (k.tipo === 'desconto' ? k.valor + ' por cento de desconto' : 'mais ' + creditos(k.valor) + ' na compra') + ', até ' + plural(k.limite, 'uso', 'usos') + (k.ate ? ', vale até ' + k.ate.split('-').reverse().join('/') : '') + (k.ativo ? '' : ', desligado');
/** Compra desfeita: a pessoa pode usar o cupom de novo. */
export async function devolverCupom(loja, o) { const k = o.pacote.cupom && 'u:' + o.pacote.cupom + ':' + o.cid; if (k && await loja.st.get(k) === o.id) await loja.st.delete(k); }

// ---------------------------------------------------------------- indicação
/** Na primeira compra aprovada de quem foi indicado. Devolve o que gravar e os avisos a dar. */
export async function premiar(loja, c, livroDele, cfg, sorte) {
  const i = cfg.indicacao, r = { m: {}, avisos: [] };
  if (!i.ativa || !c.indicadoPor || c.premiada) return r;
  c.premiada = true; r.m['c:' + c.id] = c;
  const q = await loja.st.get('c:' + c.indicadoPor), vence = loja.vencimento(cfg);
  if (!q || q.id === c.id) return r;
  if (i.indicado) { Object.assign(r.m, loja.lancar(livroDele, c.id, 'indicado', { tipo: 'cortesia', d: i.indicado, texto: 'Você veio por indicação', vence })); r.avisos.push([c, 'Você ganhou ' + creditos(i.indicado) + ' por ter vindo por indicação.']); }
  const l = await loja.emDia(q.id);
  if (i.quemIndica && l.filter((x) => x.id.startsWith('indicacao-')).length < i.limite) { Object.assign(r.m, loja.lancar(l, q.id, 'indicacao-' + sorte, { tipo: 'cortesia', d: i.quemIndica, texto: 'Indicação', vence })); r.avisos.push([q, 'Alguém que você indicou comprou créditos. Você ganhou ' + creditos(i.quemIndica) + '.']); }
  return r;
}

// ---------------------------------------------------------------- depoimentos
export async function escreverDepoimento(loja, c, pid, corpo) {
  const cfg = await loja.cfg(), p = await loja.achar('p', pid), k = 'd:' + c.id + ':' + pid;
  if (!cfg.depoimentos) throw new Problema('A loja não está recebendo depoimentos.', 409);
  if (p.cid !== c.id || p.estado !== 'publicado') throw new Problema('Só dá para comentar uma resposta que você recebeu.', 404);
  const t = texto(corpo.texto, 600), antes = await loja.st.get(k);
  if (t.length < 3) throw new Problema('Escreva o depoimento.');
  if (antes && antes.texto === t && antes.autoriza === (corpo.autoriza === true) && antes.assina === (corpo.assina === true)) return antes;
  loja.frear('dep:' + c.id, 5, 600000);
  const v = { id: pid, cid: c.id, texto: t, autoriza: corpo.autoriza === true, assina: corpo.assina === true, estado: 'novo', quando: loja.agora() };
  await loja.st.put(k, v);
  await loja.avisar('dono', v.autoriza ? 'Depoimento de ' + c.nome + ', com autorização para publicar ' + (v.assina ? 'com o primeiro nome' : 'sem o nome') + ':\n' + t : c.nome + ' deixou um comentário só para você. Leia no Ânima, em Loja.', v.autoriza ? [[['Publicar na loja', 'depsim:' + pid], ['Não publicar', 'depnao:' + pid]]] : undefined);
  return v;
}
export async function decidirDepoimento(loja, pid, sim) {
  const v = (await loja.lista('d:')).find((x) => x.id === pid);
  if (!v) throw new Problema('Esse depoimento foi tirado por quem escreveu.', 404);
  if (sim && !v.autoriza) throw new Problema('A pessoa não autorizou publicar.', 403);
  v.estado = sim ? 'publicado' : 'guardado'; await loja.st.put('d:' + v.cid + ':' + v.id, v);
  return sim ? 'Depoimento publicado na página da loja.' : 'Depoimento fora da página da loja.';
}
export async function depoimentosPublicos(loja, cfg) {
  if (!cfg.depoimentos) return [];
  const l = (await loja.lista('d:')).filter((x) => x.estado === 'publicado' && x.autoriza).sort((a, b) => b.quando - a.quando).slice(0, 20), r = [];
  for (const x of l) r.push({ texto: x.texto, nome: x.assina ? (await loja.nomeDe(x.cid)).split(' ')[0] : '', quando: x.quando });
  return r;
}
