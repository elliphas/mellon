// Loja do Ânima: o áudio da resposta que a Muse ou o Claude manda e espera a pessoa (ma:<pedido>). Um por pedido: outro de quem mandou troca o anterior. Um assistente não vê, não usa e não troca o do outro (de).
//   Entra por POST rascunhos/audio, pela ponte (ponte.mjs) ou pela caixa de cada um. Sozinho não vai a ninguém: sai com um rascunho que a pessoa publica no app, ou com uma publicação de quem o mandou, se essa permissão estiver ligada.
//   O arquivo é conferido pelo conteúdo e fechado para a página de consulente, como as fotos. Quem atende abre com a chave que já tem daquela página. Depois de fechado, nem o servidor abre.
//   Todo áudio que entra por aqui sai marcado como voz gerada por IA. Quem marca é o servidor: quem manda não escolhe.
//   As partes ficam junto com as outras do pedido (f:) e contam na cota. Somem quando o pedido deixa de esperar resposta, quando outro áudio chega e quando a permissão cai.
import { seloFechar, seloFecharBytes, seloSorte, cofreDeB64, LJ_MAX, AD_FORMATOS, adLer, adFala } from './dados-gerados.mjs';
import { Problema } from './contas.mjs';

const MB = LJ_MAX.audio / 1048576, ACEITA = ['audio/mpeg', 'audio/mp4', 'audio/ogg', 'audio/wav'];
export const CORPO_AUDIO = Math.ceil(LJ_MAX.audio / 3) * 4 + 4096; // o JSON com o áudio em base64
export const verAudio = (a) => ({ id: a.id, duracao: adFala(a.dur), segundos: Math.round(a.dur), formato: AD_FORMATOS[a.mime][0], tamanho_kb: Math.ceil(a.tam / 1024), voz_gerada: true });
export const esperaAudio = (loja, p) => loja.st.get('ma:' + p.id);
export const deQuem = (a) => a.de || 'muse'; // guardado antes de o Claude mandar áudio
/** O áudio que espera, conferido pelo código: trocado depois da prévia, o código não vale mais. de: só o de quem publica. */
export async function audioCerto(loja, p, id, de) {
  if (id === undefined) return null;
  const a = typeof id === 'string' && await esperaAudio(loja, p);
  if (!a || a.id !== id || (de && deQuem(a) !== de)) throw new Problema('Não achei este áudio no pedido. Pode ter sido trocado ou apagado: mande de novo.', 409);
  return a;
}
/** O item da resposta feito com o áudio que esperava. As partes são as mesmas: o que foi ouvido é o que sai. */
export const itemDoAudio = (a, quando) => ({ id: a.id, tipo: 'arquivo', som: true, ia: true, selo: a.selo, tam: a.tam, partes: a.partes, quando, pub: false, via: deQuem(a) });
export async function largarAudio(loja, p) { const a = await esperaAudio(loja, p); if (!a) return false; await loja.st.delete('ma:' + p.id); await loja.tirarPartes(p, a); return true; }
/** Os que esperam, de quem perdeu a permissão. */
export async function largarAudios(loja, de) { for (const k of [...await loja.st.list({ prefix: 'ma:' })].filter(([, v]) => deQuem(v) === de).map(([k]) => k)) { const p = await loja.achar('p', k.slice(3)).catch(() => null); if (p) await largarAudio(loja, p); else await loja.st.delete(k); } }
export const audiosPainel = async (loja) => (await loja.lista('ma:')).map(({ pedido, id, quando, dur, tam, mime, selo, de }) => ({ de: de || 'muse', pedido, id, quando, dur, tam, mime, selo }));

/** p e c: o pedido sem resposta e a pessoa, já conferidos. Com audio, guarda; com audio vazio, apaga; sem o campo, só diz o que há. */
export async function receberAudio(loja, corpo, p, c, de = 'muse') {
  const r = { area: 'rascunhos', pedido: p.id.slice(0, 6) }, ha = await esperaAudio(loja, p), deOutro = ha && deQuem(ha) !== de;
  if (corpo.audio === undefined) return Object.assign(r, { audio: ha && !deOutro ? verAudio(ha) : null });
  if (deOutro) throw new Problema('Já há neste pedido um áudio de outro assistente. A pessoa usa ou apaga aquele no Ânima, dentro do pedido, e aí o seu pode ir. Nada mudou.', 409);
  if (corpo.audio === '') return Object.assign(r, { audio: null, apagado: await largarAudio(loja, p) });
  let b = null; try { b = typeof corpo.audio === 'string' && /^[A-Za-z0-9+/]+={0,2}$/.test(corpo.audio) && cofreDeB64(corpo.audio); } catch (e) { /* não é base64 */ }
  if (!b) throw new Problema('Em audio, mande o arquivo em base64, sem quebra de linha e sem o começo data:.');
  if (b.length > LJ_MAX.audio) throw new Problema('O áudio passou de ' + MB + ' megabytes.', 413);
  const a = adLer(b); if (!a || !ACEITA.includes(a.mime)) throw new Problema('Este arquivo não é um áudio que a loja aceite. Mande MP3, M4A, OGG ou WAV.');
  if (!a.dur) throw new Problema('O arquivo não diz quanto tempo tem. Grave de novo em MP3.');
  if (a.dur < 1) throw new Problema('O áudio tem menos de 1 segundo.');
  if (a.dur > LJ_MAX.audioDur + 1) throw new Problema('O áudio tem ' + adFala(a.dur) + '. O limite é de ' + adFala(LJ_MAX.audioDur) + '.');
  const id = seloSorte(6), cif = await seloFecharBytes(c.pub, b), v = { id, de, pedido: p.id, tipo: 'arquivo', quando: loja.agora(), mime: a.mime, dur: a.dur, tam: cif.length, selo: await seloFechar(c.pub, { nome: 'Áudio da resposta', mime: a.mime, dur: Math.round(a.dur) }) };
  await largarAudio(loja, p); const g = await loja.partir(p, id, cif); v.partes = g.partes; await loja.por({ cota: g.cota, ['ma:' + p.id]: v });
  return Object.assign(r, { audio: verAudio(v), no_app: 'Só guardei. Para ir com a resposta, mande audio = ' + id + ' no rascunho ou na publicação. A pessoa ouve no Ânima, dentro do pedido.' });
}
