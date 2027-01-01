// Ânima: o áudio da resposta da loja. O mesmo código roda no app, na página de consulente e no servidor (loja/preparar.js).
//   adLer diz o formato e a duração pelo conteúdo do arquivo, nunca pelo nome.
//   adTocador é o tocador das duas telas: botões comuns, que o TalkBack e o NVDA leem. Nunca toca sozinho.
'use strict';

const AD_FORMATOS = { 'audio/mpeg': ['MP3', 'mp3'], 'audio/mp4': ['M4A', 'm4a'], 'audio/ogg': ['OGG', 'ogg'], 'audio/wav': ['WAV', 'wav'], 'audio/webm': ['WebM', 'webm'] };
/** b: Uint8Array. Devolve {mime, dur} ou nulo, se não for áudio de um dos formatos. dur em segundos; 0 quando o arquivo não diz. */
function adLer(b) {
  const v = new DataView(b.buffer, b.byteOffset, b.length), eh = (i, t) => i + t.length <= b.length && [...t].every((x, k) => b[i + k] === x.charCodeAt(0)), acha = (t, de, ate) => { for (let i = de; i < Math.min(ate, b.length - t.length + 1); i++) if (b[i] === t.charCodeAt(0) && eh(i, t)) return i; return -1; };
  try {
    if (eh(0, 'RIFF') && eh(8, 'WAVE')) {
      let taxa = 0; for (let i = 12; i + 8 <= b.length;) { const n = v.getUint32(i + 4, true); if (eh(i, 'fmt ')) taxa = v.getUint32(i + 16, true); if (eh(i, 'data')) return { mime: 'audio/wav', dur: taxa ? Math.min(n, b.length - i - 8) / taxa : 0 }; i += 8 + n + (n % 2); }
      return null;
    }
    if (eh(0, 'OggS')) {
      const opus = acha('OpusHead', 0, 200), vorbis = acha('\x01vorbis', 0, 200); if (opus < 0 && vorbis < 0) return null;
      const taxa = opus >= 0 ? 48000 : v.getUint32(vorbis + 12, true), pula = opus >= 0 ? v.getUint16(opus + 10, true) : 0;
      for (let i = b.length - 14; i >= 0; i--) if (b[i] === 79 && eh(i, 'OggS')) { const n = v.getUint32(i + 6, true) + v.getUint32(i + 10, true) * 4294967296; if (n < 1e15) return { mime: 'audio/ogg', dur: taxa ? Math.max(0, n - pula) / taxa : 0 }; }
      return { mime: 'audio/ogg', dur: 0 };
    }
    if (eh(4, 'ftyp')) {
      const caixa = (nome, de, ate) => { for (let i = de; i + 8 <= ate;) { let n = v.getUint32(i), c = 8; if (n === 1) { n = v.getUint32(i + 8) * 4294967296 + v.getUint32(i + 12); c = 16; } else if (!n) n = ate - i; if (eh(i + 4, nome)) return [i + c, Math.min(ate, i + n)]; if (n < 8) return null; i += n; } return null; };
      const moov = caixa('moov', 0, b.length); if (!moov || acha('vide', moov[0], moov[1]) >= 0 || acha('soun', moov[0], moov[1]) < 0) return null; // vídeo não entra
      const m = caixa('mvhd', moov[0], moov[1]); if (!m) return null; const longo = b[m[0]] === 1, taxa = v.getUint32(m[0] + (longo ? 20 : 12)), n = longo ? v.getUint32(m[0] + 24) * 4294967296 + v.getUint32(m[0] + 28) : v.getUint32(m[0] + 16);
      return { mime: 'audio/mp4', dur: taxa && n < 4294967295 ? n / taxa : 0 };
    }
    if (b.length > 40 && v.getUint32(0) === 0x1a45dfa3) return acha('webm', 0, 64) < 0 || acha('V_', 0, 4000) >= 0 || acha('A_', 0, 4000) < 0 ? null : { mime: 'audio/webm', dur: 0 };
    // MP3: soma os quadros, um a um
    let i = eh(0, 'ID3') ? 10 + ((b[6] & 127) << 21 | (b[7] & 127) << 14 | (b[8] & 127) << 7 | (b[9] & 127)) : 0, dur = 0, quadros = 0; const fim = i + 4096;
    while (i + 4 <= b.length) {
      const ver = b[i + 1] >> 3 & 3, kb = b[i + 2] >> 4, tx = b[i + 2] >> 2 & 3;
      if (b[i] !== 255 || (b[i + 1] & 224) !== 224 || ver === 1 || (b[i + 1] >> 1 & 3) !== 1 || !kb || kb === 15 || tx === 3) { if (quadros > 2) break; if (i > fim) return null; quadros = 0; dur = 0; i++; continue; }
      const um = ver === 3, taxa = [44100, 48000, 32000][tx] / (um ? 1 : ver === 2 ? 2 : 4), bits = (um ? [0, 32, 40, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320] : [0, 8, 16, 24, 32, 40, 48, 56, 64, 80, 96, 112, 128, 144, 160])[kb] * 1000;
      dur += (um ? 1152 : 576) / taxa; quadros++; i += Math.floor((um ? 144 : 72) * bits / taxa) + (b[i + 2] >> 1 & 1);
    }
    return quadros > 2 ? { mime: 'audio/mpeg', dur } : null;
  } catch (e) { return null; }
}
/** "1 minuto e 20 segundos". */
function adFala(s) {
  const t = Math.max(0, Math.round(s)), m = Math.floor(t / 60), r = t % 60, um = (n, x) => n + ' ' + x + (n === 1 ? '' : 's');
  return m && r ? um(m, 'minuto') + ' e ' + um(r, 'segundo') : m ? um(m, 'minuto') : um(r, 'segundo');
}
let adTocando = null;
const adParar = () => { if (adTocando) adTocando.pause(); };
/** nome: como o áudio se chama nos botões; pegar: devolve o Blob, só na primeira vez que for preciso; arquivo: com ele, há o botão de baixar; aoTocar: na primeira vez que o som sai. */
function adTocador({ el, id, nome, dur, pegar, dizer, aoTocar, arquivo }) {
  const a = new Audio(); let vem = null, ouviu = false, pulo = 0;
  const pronto = () => (vem = vem || Promise.resolve().then(pegar).then((b) => { a.src = URL.createObjectURL(b); }).catch((e) => { vem = null; throw e; }));
  const total = () => (Number.isFinite(a.duration) && a.duration ? a.duration : dur);
  const linha = el('progress', { max: 1000, value: 0, 'aria-hidden': 'true' });
  const botao = (chave, t, f, classe, dizQual) => { // dizQual: com dois áudios na tela, o nome falado diz de qual é
    const b = el('button', { type: 'button', 'data-chave': id + chave, 'data-lj': id + chave, classe, 'aria-label': dizQual ? t + ', ' + nome : undefined }, t);
    b.onclick = async () => { if (b.getAttribute('aria-disabled') === 'true') return; b.setAttribute('aria-disabled', 'true'); try { await f(b); } catch (e) { dizer(e.message || 'O áudio não abriu. Tente de novo.', true); } finally { b.removeAttribute('aria-disabled'); } };
    return b;
  };
  const tocar = botao('-tocar', 'Tocar ' + nome, async () => {
    if (!a.paused) { a.pause(); return; }
    if (!vem) dizer('Abrindo.'); await pronto(); if (adTocando !== a) adParar(); adTocando = a;
    try { await a.play(); } catch (e) { if (e.name === 'NotAllowedError') throw new Error('Pronto. Toque de novo para ouvir.'); if (e.name !== 'AbortError') throw new Error('Este aparelho não toca este formato.' + (arquivo ? ' Baixe o áudio para ouvir em outro lugar.' : ' Escolha outro arquivo.')); }
  }, 'principal');
  const andar = (n) => async () => { await pronto(); pulo = Math.max(0, Math.min(total(), a.currentTime + n)); a.currentTime = pulo; andou(); dizer(adFala(pulo) + ' de ' + adFala(total()) + '.'); };
  const andou = () => { linha.value = total() ? Math.min(1000, Math.round(a.currentTime / total() * 1000)) : 0; };
  const rotulo = () => { tocar.textContent = (a.paused ? 'Tocar ' : 'Pausar ') + nome; };
  a.preload = 'auto'; a.ontimeupdate = andou; a.onplay = a.onpause = rotulo; a.onplaying = () => { if (!ouviu) { ouviu = true; if (aoTocar) aoTocar(); } }; a.onended = () => { a.currentTime = 0; rotulo(); };
  return el('div', { role: 'group', 'aria-label': nome[0].toUpperCase() + nome.slice(1), classe: 'tocador' }, tocar, linha, botao('-volta', 'Voltar 10 segundos', andar(-10), '', true), botao('-anda', 'Avançar 10 segundos', andar(10), '', true),
    arquivo ? botao('-baixar', 'Baixar ' + nome, async () => { if (!vem) dizer('Abrindo.'); await pronto(); const l = el('a', { href: a.src, download: arquivo, hidden: true }); document.body.append(l); l.click(); l.remove(); dizer('O áudio foi para os seus downloads.'); }) : '');
}
