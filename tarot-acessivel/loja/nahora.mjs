// Loja do Ânima: Loja na hora. O Claude ou a Muse muda os ajustes da loja pela conversa, sem esperar a pessoa abrir o app.
//   Entra só por /api/caixa/nahora/..., a caixa de cada assistente (ponte.mjs), com a função Loja na hora ligada no app. Desligar revoga a área.
//   Só os caminhos de LJ_REGRAS (serviços, pacotes, cupons, perguntas, textos, prazos, cores, pausa), conferidos aqui com as mesmas regras das telas. Chave Pix, imagens, boas-vindas em créditos, indicação, saldo, pagamento e devolução são recusados aqui, e não só no conector.
//   Duas etapas: a primeira chamada só mostra e devolve um código; com confirmar, vale. O código sai da permissão, da mudança, dos ajustes de agora e de quantas já foram feitas: se algo mudar, ou se já foi usado, não vale.
//   Fica guardado o que mudou e quem mudou (nahora: {n, l}), para o app dizer, e o bot avisa quem atende.
import { LJ_REGRAS, seloHex, seloResumo } from './dados-gerados.mjs';
import { Problema, hoje } from './contas.mjs';
import { avisoDaPausa } from './mais.mjs';

export const CORPO_NAHORA = 200000;
const GUARDA = 40, CAMINHOS = 200, LETRAS = 400;
const estado = async (loja) => (await loja.st.get('nahora')) || { n: 0, l: [] };
const curta = (t) => (t.length > LETRAS ? t.slice(0, LETRAS) + '...' : t);

export async function naHoraPainel(loja) { return (await estado(loja)).l; }
export async function lerNaHora(loja) { return { area: 'nahora', ajustes: LJ_REGRAS.paraClaude(await loja.cfg()) }; }

/** A mudança conferida sobre os ajustes de agora: o que guardar e o que dizer. */
function preparar(c, valores, dia) {
  const caminhos = valores && typeof valores === 'object' && !Array.isArray(valores) ? Object.keys(valores) : [];
  if (!caminhos.length) throw new Problema('Em valores, mande o que muda.');
  if (caminhos.length > CAMINHOS) throw new Problema('É mudança demais de uma vez. Divida.');
  caminhos.forEach(LJ_REGRAS.podeMudar);
  const nova = structuredClone(c); let r;
  try { caminhos.forEach((x) => LJ_REGRAS.por(nova, x, valores[x])); r = LJ_REGRAS.fechar(c, nova, dia); } catch (e) { if (e instanceof Problema) throw e; throw new Problema('Não entendi a mudança: há um valor mal formado.'); }
  const itens = caminhos.map((x) => {
    const antes = LJ_REGRAS.ler(c, x), depois = LJ_REGRAS.ler(r.inteira, x), some = depois === undefined && x.split('/').length === 2;
    return { x, igual: JSON.stringify(antes) === JSON.stringify(depois), some, campo: (some ? 'apagar ' : '') + LJ_REGRAS.falarCaminho(some ? c : r.inteira, x), de: LJ_REGRAS.falarValor(c, x, antes), para: LJ_REGRAS.falarValor(r.inteira, x, some ? null : depois) };
  }).filter((i) => !i.igual);
  if (!itens.length || !Object.keys(r.muda).length) throw new Problema('A loja já está assim. Nada a mudar.', 409);
  return { muda: r.muda, inteira: r.inteira, itens };
}

export async function mudarNaHora(loja, { p: permissao, corpo }) {
  if (!corpo) throw new Problema('O corpo não é JSON, ou é grande demais.', 413);
  const mais = Object.keys(corpo).find((k) => !['valores', 'confirmar'].includes(k)); if (mais) throw new Problema('Aqui só entram valores e confirmar.');
  const c = await loja.cfg(), e = await estado(loja), { muda, inteira, itens } = preparar(c, corpo.valores, hoje(loja.agora())), veio = String(corpo.confirmar || '').trim().toLowerCase();
  const codigo = seloHex(await seloResumo('loja-nahora:' + JSON.stringify([permissao.h, e.n, c, corpo.valores]))).slice(0, 6);
  const mudancas = itens.map(({ campo, de, para }) => ({ campo, de, para }));
  const pausa = itens.some((i) => ['pausada', 'volta', 'avisoPausa'].includes(i.x)) && inteira.pausada ? 'Com a loja em pausa, ninguém compra nem pede. A página diz a consulentes: A loja está em pausa e não recebe compras nem pedidos novos.' + (avisoDaPausa(inteira) ? ' ' + avisoDaPausa(inteira) : ' Não há recado: dá para pôr um em pausa, recado.') : '';
  if (veio !== codigo) return Object.assign({ nada_mudou_ainda: true, na_hora: true, mudancas }, pausa ? { o_que_o_cliente_le: pausa } : {}, { codigo, aviso: (veio ? 'O código não vale: algo mudou. ' : '') + 'Mostre à pessoa. Só com o sim dela, chame de novo com os mesmos dados e confirmar = ' + codigo + '. Aí vale na loja na hora.' });
  const de = permissao.de === 'claude' ? 'claude' : 'muse', n = e.n + 1;
  await loja.ajustar(muda);
  await loja.st.put('nahora', { n, l: [{ n, de, quando: loja.agora(), itens: itens.slice(0, 30).map((i) => ({ campo: i.campo, de: curta(i.de), para: curta(i.para) })), mais: Math.max(0, itens.length - 30) }, ...e.l].slice(0, GUARDA) });
  const d = await loja.dono(); if (d && d.tg) await loja.avisar('dono', (de === 'claude' ? 'O Claude' : 'A Muse') + ' mudou a loja na hora, com o seu sim na conversa:\n' + itens.slice(0, 15).map((i) => (i.some ? i.campo : i.campo + ': de ' + curta(i.de) + ' para ' + curta(i.para)) + '.').join('\n') + (itens.length > 15 ? '\nE mais ' + (itens.length - 15) + '.' : '') + '\nSe não foi você, desligue Loja na hora no Ânima, em Perfil e ajustes, Assistentes.');
  return Object.assign({ mudou: true, na_hora: true, mudancas }, pausa ? { o_que_o_cliente_le: pausa } : {}, { no_app: 'Já vale na loja. Na tela Loja do Ânima fica escrito o que mudou e quem mudou.' });
}

const PARTES = { servicos: 'os serviços', pacotes: 'os pacotes', cupons: 'os cupons', faq: 'as perguntas frequentes', avulso: 'a quantidade à escolha' };
/** O app manda junto o que ele tinha na tela (de). Se aquilo já mudou aqui, recusa com 412 em vez de pôr a cópia velha por cima. */
export function conferirVelha(agora, de) {
  if (!de || typeof de !== 'object') return;
  const mudou = Object.keys(de).filter((k) => JSON.stringify(agora[k]) !== JSON.stringify(de[k]));
  if (mudou.length) throw new Problema('A loja mudou enquanto você editava: ' + mudou.map((k) => PARTES[k] || (LJ_REGRAS.CHAVES.includes(k) ? LJ_REGRAS.falarCaminho(agora, k) : k)).join(', ') + '. Atualize e confira antes de guardar.', 412);
}
