// Loja do Ânima: o flyer que a Muse sugere para um serviço e espera a pessoa. Um por serviço: outro troca o anterior.
//   Entra só por POST /api/caixa/apresentacao/flyer, a caixa da Muse (ponte.mjs), com a função Editar a loja ligada no app.
//   Flyer é só para serviço que quem atende criou, para uma ocasião. Os que já vêm na loja não têm (LJ_REGRAS.deFabrica).
//   Enquanto espera, é só sugestão. Fica à parte das imagens da loja (fl:<serviço> os dados, fb:<serviço>:<n> os bytes, em pedaços, porque um valor guardado só vai até 2 MB): nenhuma rota de fora entrega, só quem atende abre, em /api/dono/flyer/<serviço>/<código>.
//   Usar é do app: ele diminui a imagem, manda como qualquer outra e guarda o serviço. Aí a sugestão sai. Descartar também tira.
//   Ou a pessoa revê o flyer na conversa e a Muse publica, com publicar, em duas etapas: a primeira chamada só mostra e devolve um código; com confirmar, a imagem guardada vai para a página como veio, sem diminuir.
//     O código sai da sugestão, do serviço e do que está na página: se algo disso mudar, ou se já foi usado, não vale.
//   Some quando o serviço sai da loja e quando a permissão cai. Não vai na cópia da loja.
import { seloSorte, seloHex, seloResumo, cofreDeB64, LJ_MAX, LJ_REGRAS } from './dados-gerados.mjs';
import { Problema } from './contas.mjs';

export const CORPO_FLYER = Math.ceil(LJ_MAX.flyer / 3) * 4 + 8192; // o JSON com a imagem em base64
export const tipoDaImagem = (b) => { const c = (i, t) => [...t].every((x, k) => b[i + k] === x.charCodeAt(0)); return b.length < 24 ? '' : b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff ? 'image/jpeg' : b[0] === 0x89 && c(1, 'PNG') ? 'image/png' : c(0, 'RIFF') && c(8, 'WEBP') ? 'image/webp' : ''; };
const TAM = LJ_MAX.flyer / 1048576 + ' megabytes', PESADO = 1048576;
export const PEDACO = 1000000;
const chaves = (x) => ['fl:' + x.servico, ...Array.from({ length: Math.ceil(x.tam / PEDACO) }, (_, n) => 'fb:' + x.servico + ':' + n)];
const espera = (loja, id) => loja.st.get('fl:' + id);
const ver = (x) => ({ id: x.id, texto_alternativo: x.alt, formato: x.mime.slice(6).toUpperCase(), tamanho_kb: Math.ceil(x.tam / 1024) });

/** O que o painel diz ao app. Serviço que saiu da loja não aparece. */
export async function flyersPainel(loja) { const ha = new Set((await loja.cfg()).servicos.map((s) => s.id)); return (await loja.lista('fl:')).filter((x) => ha.has(x.servico)).map(({ servico, id, alt, quando, tam }) => ({ servico, id, alt, quando, tam })); }
export async function flyerBytes(loja, servico, id) {
  const x = /^[a-z0-9]{1,24}$/.test(servico || '') && await espera(loja, servico);
  if (!x || x.id !== id) throw new Problema('Este flyer não está mais aqui. Pode ter sido trocado por outro: volte e abra o serviço de novo.', 404);
  const b = new Uint8Array(x.tam); let n = 0; for (const k of chaves(x).slice(1)) { const p = new Uint8Array(await loja.st.get(k)); b.set(p, n); n += p.length; }
  return b;
}
/** Com id, só tira se ainda for aquele: o que chegou depois fica. */
export async function tirarFlyer(loja, servico, id) {
  const x = await espera(loja, String(servico)); if (!x || (id && x.id !== id)) return false;
  await loja.st.delete(chaves(x)); return true;
}
/** Todos, ou só os de serviço que não existe mais. */
export async function largarFlyers(loja, soSemServico) {
  const ha = soSemServico ? new Set((await loja.cfg()).servicos.map((s) => s.id)) : new Set();
  for (const x of await loja.lista('fl:')) if (!ha.has(x.servico)) await loja.st.delete(chaves(x));
}

/** Põe na página a sugestão que espera, sem receber a imagem de novo. Sem o código certo, só mostra. */
async function publicarFlyer(loja, permissao, s, confirmar, dizer) {
  const x = await espera(loja, s.id), veio = String(confirmar || '').trim().toLowerCase();
  if (!x) throw new Problema('Não há flyer sugerido esperando para ' + s.nome + '. Pode já ter sido usado, descartado ou apagado: confira com ver. Se for o caso, mande de novo.', 409);
  const codigo = seloHex(await seloResumo('loja-flyer:' + JSON.stringify([permissao.h, x.id, x.alt, s.id, s.nome, s.desc, s.preco, s.ativo, s.img ? [s.img.v, s.img.alt] : 0]))).slice(0, 6);
  if (veio !== codigo) {
    const atencao = [s.ativo ? '' : 'O serviço está desligado: o flyer só aparece quando a pessoa ligar o serviço.', x.tam > PESADO ? 'A imagem é pesada e vai para a página como está: em internet lenta, demora a abrir.' : ''].filter(Boolean).join(' ');
    return Object.assign({ nada_foi_publicado_ainda: true, area: 'apresentacao', servico: s.id, nome: s.nome, preco: s.preco, sugestao: ver(x), na_pagina: s.img ? { texto_alternativo: s.img.alt } : null }, atencao ? { atencao } : {}, { codigo, aviso: (veio ? 'O código não vale: algo mudou. ' : '') + 'Mostre à pessoa o flyer e o texto alternativo inteiro' + (s.img ? ', e diga que ele troca o que está na página' : '') + '. Só com o sim dela ao flyer e ao texto, chame de novo com confirmar = ' + codigo + '.' });
  }
  const { v } = await loja.guardarImagem(await flyerBytes(loja, s.id, x.id));
  await loja.ajustar({ servicos: (await loja.cfg()).servicos.map((y) => (y.id === s.id ? Object.assign({}, y, { img: { v, alt: x.alt } }) : y)) }); await tirarFlyer(loja, s.id, x.id);
  return Object.assign({ publicado: true, area: 'apresentacao' }, await dizer((await loja.cfg()).servicos.find((y) => y.id === s.id)), s.ativo ? {} : { atencao: 'O serviço está desligado: o flyer só aparece quando a pessoa ligar o serviço.' });
}

/** Com imagem, guarda a sugestão; com imagem vazia, apaga; com publicar, põe na página em duas etapas; sem nada disso, só diz o que há. Sem servico, diz de todos. */
export async function flyerDaCaixa(loja, { p: permissao, corpo }) {
  if (!corpo) throw new Problema('A imagem passou de ' + TAM + ', ou o corpo não é JSON.', 413);
  const mais = Object.keys(corpo).find((k) => !['servico', 'imagem', 'alt', 'publicar', 'confirmar'].includes(k)); if (mais) throw new Problema('Aqui só entram servico, imagem, alt, publicar e confirmar.');
  const publicar = corpo.publicar === true; if (publicar ? corpo.imagem !== undefined || corpo.alt !== undefined : corpo.publicar !== undefined || corpo.confirmar !== undefined) throw new Problema(publicar ? 'Ao publicar, vai só servico e confirmar: a imagem e o texto são os da sugestão guardada. Para trocar, mande outra sugestão antes.' : 'confirmar só vale com publicar: true.');
  const servicos = (await loja.cfg()).servicos, dizer = async (s) => { const x = await espera(loja, s.id); return { servico: s.id, nome: s.nome, na_pagina: s.img ? { texto_alternativo: s.img.alt } : null, sugestao: x ? ver(x) : null }; };
  if (corpo.servico === undefined && corpo.imagem === undefined && !publicar) return { area: 'apresentacao', flyers: await Promise.all(servicos.filter((s) => !LJ_REGRAS.deFabrica(s.id)).map(dizer)), so_ocasionais: 'Aqui só aparecem os serviços criados por quem atende. Os que já vêm na loja não têm flyer.' };
  const s = servicos.find((x) => x.id === corpo.servico); if (!s) throw new Problema('Não achei este serviço na loja. Os ids estão em editar_loja, acao ler. Serviço que você acabou de propor só existe depois que a pessoa publicar.', 404);
  if (LJ_REGRAS.deFabrica(s.id)) throw new Problema('O serviço ' + s.nome + ' já vem na loja e não tem flyer. O flyer é só para serviços ocasionais, criados por quem atende para uma ocasião.');
  if (publicar) return publicarFlyer(loja, permissao, s, corpo.confirmar, dizer);
  if (corpo.imagem === undefined) return Object.assign({ area: 'apresentacao' }, await dizer(s));
  if (corpo.imagem === '') { const apagado = await tirarFlyer(loja, s.id); return Object.assign({ area: 'apresentacao', apagado }, await dizer(s)); }
  const alt = LJ_REGRAS.texto(corpo.alt, 1e5).replace(/\s+/g, ' ');
  if (typeof corpo.alt !== 'string' || !alt) throw new Problema('Falta o texto alternativo, em alt: é o que o leitor de tela diz. Escreva nele tudo o que está escrito na imagem.');
  if (alt.length > LJ_MAX.flyerAlt) throw new Problema('O texto alternativo tem ' + alt.length + ' letras. O limite é ' + LJ_MAX.flyerAlt + '.');
  let b = null; try { b = typeof corpo.imagem === 'string' && /^[A-Za-z0-9+/]+={0,2}$/.test(corpo.imagem) && cofreDeB64(corpo.imagem); } catch (e) { /* não é base64 */ }
  if (!b) throw new Problema('Em imagem, mande o arquivo em base64, sem quebra de linha e sem o começo data:.');
  if (b.length > LJ_MAX.flyer) throw new Problema('A imagem passou de ' + TAM + '.', 413);
  const mime = tipoDaImagem(b); if (!mime) throw new Problema('A imagem precisa ser JPEG, PNG ou WebP.', 415);
  await tirarFlyer(loja, s.id);
  const x = { servico: s.id, id: seloSorte(6), alt, mime, tam: b.length, quando: loja.agora() };
  await loja.por(Object.fromEntries(chaves(x).map((k, n) => [k, n ? b.slice((n - 1) * PEDACO, n * PEDACO) : x])));
  return Object.assign({ area: 'apresentacao' }, await dizer(s), { no_app: 'É só uma sugestão: a página não mudou. A pessoa vê no Ânima, em Loja, no serviço ' + s.nome + ', e escolhe Usar este flyer ou Descartar. Ou diz a você que pode publicar: aí é acao publicar, em duas etapas.' });
}
