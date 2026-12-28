// Loja do Ânima: o canal de relato de problemas ("Algo deu errado?", na página de quem é cliente).
//
// Como o texto anda, sem o servidor guardar nada legível:
//   A página fecha o texto três vezes: para quem atende (cif), para quem escreveu (copia) e, só com a triagem ligada, para a ponte com a Muse (paraIa).
//   A chave particular da ponte fica aqui trancada com a chave que só a Muse tem (o app manda assim). O servidor abre paraIa na hora do pedido dela e esquece.
//   Vazando os dados guardados, não há relato legível. E a ponte só abre relatos: pergunta, resposta e cadastro são fechados para outras chaves.
// Regras:
//   A página avisa antes de enviar que a Muse vai ler. Relato mandado sem esse aviso (triagem desligada) nunca vai para ela, nem depois.
//   Para a Muse saem número, data, área, tipo de tela e texto. O que parece contato, link, código, data, valor ou o nome de quem escreveu sai tapado (tapar). Ajuda, mas não garante.
//   Triado, encerrado ou com a chave revogada, paraIa é apagado. Relato urgente avisa quem atende pelo bot, sem nome e sem texto.
import { seloAbrir, cofreDecifrar, cofreB64, seloResumo, LJ_RELATO } from './dados-gerados.mjs';
import { DIA, Problema, selo, semAcento } from './contas.mjs';

const POR_DIA = 5, TODOS_DIA = 200, MAX_SELO = 20000, POR_VEZ = 20;
const urgente = (v) => !!LJ_RELATO.areas[v.area].urgente;
const tem = (o, k) => typeof k === 'string' && Object.prototype.hasOwnProperty.call(o, k);

/** A chave pública para onde a página fecha o texto da triagem, ou vazio com ela desligada. */
export async function triagem(loja) { const p = await loja.st.get('ponte'); return p && p.h && p.ligada && p.pub && p.areas.includes('relatos') ? p.pub : ''; }

// ---------------------------------------------------------------- quem é cliente
const paraCliente = (v) => ({ id: v.id, numero: v.numero, area: v.area, pedido: v.pedido, quando: v.quando, estado: v.estado, copia: v.copia });
export const relatosDoCliente = async (loja, cid) => (await loja.lista('r:' + cid + ':')).sort((a, b) => b.numero - a.numero);
export const relatosNaPagina = (l) => l.slice(0, 50).map(paraCliente);
/** Mandar de novo o mesmo código não cria outro nem conta no limite. */
export async function mandarRelato(loja, c, id, corpo) {
  const k = 'r:' + c.id + ':' + id, ja = await loja.st.get(k); if (ja) return paraCliente(ja);
  const d = await loja.dono();
  if (!d || corpo.dono !== d.pub) throw new Problema('A loja mudou agora há pouco. O seu texto continua aqui: toque em enviar de novo.', 409);
  if (!tem(LJ_RELATO.areas, corpo.area)) throw new Problema('Escolha onde foi o problema.');
  if (corpo.pedido !== undefined && !(/^[a-f0-9]{12}$/.test(corpo.pedido) && await loja.st.get('p:' + c.id + ':' + corpo.pedido))) throw new Problema('Não achei esse pedido.', 404);
  const v = { id, cid: c.id, area: corpo.area, tela: corpo.pedido ? 'pedido' : 'pagina', quando: loja.agora(), estado: 'novo', dono: d.pub, cif: selo(corpo.cif, MAX_SELO, 'O relato'), copia: selo(corpo.copia, MAX_SELO, 'O relato') };
  if (corpo.pedido) v.pedido = corpo.pedido;
  const pub = await triagem(loja);
  if (pub && corpo.triagem === pub && corpo.paraIa) { v.paraIa = selo(corpo.paraIa, MAX_SELO, 'O relato'); v.ia = true; }
  await loja.frearGuardado('rel:' + c.id, POR_DIA, DIA, 'Você já mandou ' + POR_DIA + ' relatos em 24 horas, que é o limite. O seu texto continua aqui: mande amanhã ou fale com quem atende.');
  await loja.frearGuardado('rel:todos', TODOS_DIA, DIA, 'A loja recebeu relatos demais hoje. O seu texto continua aqui: mande amanhã ou fale com quem atende.');
  v.numero = ((await loja.st.get('rn')) || 0) + 1;
  await loja.por({ [k]: v, rn: v.numero });
  if (urgente(v)) await loja.avisar('dono', 'Relato urgente, número ' + v.numero + '. Área: ' + LJ_RELATO.areas[v.area].nome + '.\nLeia no Ânima, em Loja, Relatos de problemas.');
  return paraCliente(v);
}

// ---------------------------------------------------------------- quem atende
const encerrado = (v) => !!LJ_RELATO.estados[v.estado].fim;
export async function relatosDoDono(loja, pub) {
  const l = (await loja.lista('r:')).sort((a, b) => b.numero - a.numero);
  return l.filter((v) => !encerrado(v)).concat(l.filter(encerrado).slice(0, 100)).map((v) => ({ numero: v.numero, cid: v.cid, area: v.area, pedido: v.pedido, quando: v.quando, estado: v.estado, cif: v.cif, minha: v.dono === pub, ia: v.triado ? 'triou' : v.paraIa ? 'vai' : v.ia ? 'tirado' : '' }));
}
const achar = async (loja, numero) => { const v = (await loja.lista('r:')).find((x) => x.numero === numero); if (!v) throw new Problema('Este relato não está mais na loja.', 404); return v; };
export async function mudarRelato(loja, { numero, estado }) {
  const v = await achar(loja, numero);
  if (!tem(LJ_RELATO.estados, estado) || estado === 'triado') throw new Problema('Situação desconhecida.');
  if (v.estado === estado) return 'O relato ' + numero + ' já estava assim. Nada mudou.';
  v.estado = estado; if (estado !== 'novo') delete v.paraIa;
  await loja.st.put('r:' + v.cid + ':' + v.id, v);
  return 'Relato ' + numero + ': ' + LJ_RELATO.estados[estado].nome + '.';
}
export async function apagarRelato(loja, { numero }) { const v = await achar(loja, numero); await loja.st.delete('r:' + v.cid + ':' + v.id); return 'Relato ' + numero + ' apagado.'; }

// ---------------------------------------------------------------- a Muse, pela ponte (ponte.mjs confere a chave, a permissão e os limites)
const MESES = 'janeiro|fevereiro|março|marco|abril|maio|junho|julho|agosto|setembro|outubro|novembro|dezembro';
const TAPAR = [
  [/\b[a-z][a-z0-9+.-]*:\/\/\S+/gi, '[link]'], [/[^\s@]+@[^\s@]+\.[^\s@]+/g, '[contato]'], [/\b(?:www\.|t\.me\/|wa\.me\/)\S+/gi, '[link]'],
  [/\b[\w-]+(?:\.[\w-]+)*\.(?:com|br|net|org|dev|app)\b\S*/gi, '[link]'], [/(^|\s)@\w{3,}/g, '$1[contato]'], [/\S{25,}/g, '[código]'],
  [/R\$\s*\d[\d.,]*/gi, '[valor]'], [/\b\d[\d.,]*\s*(?:reais|real)\b/gi, '[valor]'],
  [new RegExp('\\b\\d{1,2}[º°]?\\s+de\\s+(?:' + MESES + ')(?:\\s+(?:de\\s+)?\\d{2,4})?', 'gi'), '[data]'], [/\b\d{1,4}\s?[/.-]\s?\d{1,2}\s?[/.-]\s?\d{2,4}\b/g, '[data]'], [/\b\d{1,2}\/\d{1,2}\b/g, '[data]'],
  [/\+?\(?\d[\d\s().-]{5,}\d/g, '[número]'], [/\b(?:loja)?(?=[a-f0-9]*\d)[a-f0-9]{6,}\b/gi, '[código]'], [/\d{5,}/g, '[número]']
];
/** Tapa o que tem cara de dado pessoal. Nome de outra pessoa e assunto íntimo não dá para reconhecer: por isso PONTE.md manda a Muse não copiar o texto. */
export function tapar(t, nome, max = LJ_RELATO.max) {
  const meu = new Set(semAcento(nome).split(/[^a-z]+/).filter((x) => x.length > 2 && !['dos', 'das'].includes(x)));
  return TAPAR.reduce((s, [de, por]) => s.replace(de, por), String(t || '').slice(0, max)).replace(/[\p{L}\p{M}]+/gu, (w) => (meu.has(semAcento(w)) ? '[nome]' : w));
}
const daMuse = async (loja) => (await loja.lista('r:')).filter((v) => v.estado === 'novo' && v.paraIa).sort((a, b) => a.numero - b.numero);
export async function lerNovos(loja, { p, chave }) {
  const l = await daMuse(loja); let priv = '';
  if (l.length) { try { priv = await cofreDecifrar(cofreB64(await seloResumo('loja-ponte-selo:' + chave)), p.priv); } catch (e) { priv = ''; } }
  const relatos = [];
  for (const v of l.slice(0, POR_VEZ)) {
    let texto = null; try { texto = tapar((await seloAbrir(priv, v.paraIa)).texto, await loja.nomeDe(v.cid)); } catch (e) { /* não abriu: vai sem o texto */ }
    relatos.push({ numero: v.numero, data: new Date(v.quando).toISOString(), area: v.area, tela: v.tela, urgente: urgente(v), texto });
  }
  return { area: 'relatos', gerado_em: new Date(loja.agora()).toISOString(), relatos, restam: l.length - relatos.length };
}
export async function triarRelatos(loja, { corpo }) {
  const ns = corpo && corpo.numeros;
  if (!Array.isArray(ns) || !ns.length || ns.length > POR_VEZ || ns.some((n) => !Number.isInteger(n) || n < 1)) throw new Problema('Mande {"numeros": [1, 2]}, com até ' + POR_VEZ + ' números.');
  const l = (await daMuse(loja)).filter((v) => ns.includes(v.numero)), m = {};
  l.forEach((v) => { v.estado = 'triado'; v.triado = loja.agora(); delete v.paraIa; m['r:' + v.cid + ':' + v.id] = v; });
  await loja.por(m);
  const triados = l.map((v) => v.numero); return { area: 'relatos', triados, sem_mudanca: [...new Set(ns)].filter((n) => !triados.includes(n)) };
}
/** A chave da ponte caiu ou trocou de par: o que estava fechado para ela sai daqui. Quem atende continua lendo o seu. */
export async function largarRelatos(loja) {
  const m = {}; (await loja.lista('r:')).filter((v) => v.paraIa).forEach((v) => { delete v.paraIa; m['r:' + v.cid + ':' + v.id] = v; });
  await loja.por(m);
}
