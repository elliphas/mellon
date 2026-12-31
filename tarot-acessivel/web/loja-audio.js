// Ânima: o áudio da resposta, na tela de um pedido da loja. Carregado depois de loja-pedido.js. As contas e o tocador estão em audio-loja.js.
//
// Regras:
//   Um áudio por resposta, e só junto do texto: nunca no lugar dele.
//   Vem de três lugares: gravado aqui, escolhido de um arquivo, ou mandado pela Muse ou pelo Claude, que fica na loja esperando (loja/audio.mjs).
//   Só entra na resposta depois de tocar aqui. O que tocou é o que vai: o daqui sai da memória, e o deles é pedido pelo código, que muda se trocarem.
//   O daqui fica na memória do app até publicar ou pôr no rascunho. Nada é gravado em arquivo.
//   Voz gerada por IA vai marcada: a da Muse e a do Claude sempre, a de um arquivo quando a pessoa marca. A página diz isso a quem ouve.
'use strict';

const LS_TIPOS = ['audio/mp4;codecs=mp4a.40.2', 'audio/mp4', 'audio/webm;codecs=opus', 'audio/ogg;codecs=opus'];
const ls = { grava: null, vez: 0 }; // a gravação em curso: {pid, rec, partes, faixa, desde, fim}
Object.assign(lj, { sons: new Map(), semSom: {}, tocs: new Map() }); // {pedido: o áudio que vai}; {pedido: áudio de um assistente que a pessoa não quis}; os tocadores já feitos
/** O que um assistente mandou e espera. muse: true, no áudio que vai, quer dizer que ele está na loja. */
const lsNome = (a) => (a && a.de === 'claude' ? 'do Claude' : 'da Muse');
const lsDaMuse = (p) => (lcAberto(p) && pmPonte() && (pmPonte().audios || []).find((a) => a.pedido === p.id)) || null;
const lsNoRascunho = (p) => p.itens.find((i) => i.som && !i.pub) || null;
/** O áudio que está fechado na loja, aberto aqui. */
async function lsAbrir(p, id, mime) {
  const sg = await ljSegredoDe(ljClienteDe(p.cid)); if (!sg) throw new Error('Este áudio não abre neste aparelho.');
  return new Blob([await seloAbrirBytes(sg.priv, await ljPedir('GET', '/resposta/' + p.id + '/' + id))], { type: mime });
}
/** Um tocador por áudio, guardado: redesenhar a tela não para o som. */
function lsTocador(id, nome, dur, pegar, aoTocar) {
  if (!lj.tocs.has(id)) lj.tocs.set(id, adTocador({ el: ljEl, id: 'som-' + id, nome, dur, pegar, dizer: falar, aoTocar }));
  return lj.tocs.get(id);
}
/** Para um item que já está na loja, na lista do pedido. */
function lsDoItem(p, i, o) { return i.som && !i.foi && o ? lsTocador(i.id, i.pub ? 'o áudio publicado' : 'o áudio do rascunho', o.dur || 0, () => lsAbrir(p, i.id, o.mime)) : null; }
const lsFala = (s) => 'de ' + adFala(s.dur) + (s.ia ? ', com voz gerada por inteligência artificial' : '');
/** O áudio que vai com a resposta que está na tela, ou nulo. */
const lsVai = (p) => lj.sons.get(p.id) || null;
function lsTirar(p) { const s = lsVai(p); if (!s) return; adParar(); lj.sons.delete(p.id); lj.tocs.delete(s.id); }
function lsPor(p, s) { lsTirar(p); lj.sons.set(p.id, s); }
function lsPorMuse(p, a, ouvido) { const s = { id: a.id, muse: true, ia: true, dur: a.dur, mime: a.mime, ouvido: !!ouvido, nome: lsNome(a), de: a.de === 'claude' ? 'mandado pelo Claude' : 'mandado pela Muse' }; lsPor(p, s); return s; }
/** O rascunho que entrou no campo traz o áudio dele, se ainda for o mesmo e não houver outro escolhido. */
function lsDoRascunho(p, id) { const a = id && lsDaMuse(p); if (a && a.id === id && !lsVai(p) && !ls.grava && lj.semSom[p.id] !== id) lsPorMuse(p, a); }

// ---------------------------------------------------------------- gravar e escolher
function lsParar() { const g = ls.grava; if (g && !g.fim) { g.fim = true; clearTimeout(g.relogio); if (g.rec && g.rec.state !== 'inactive') g.rec.stop(); else { g.faixa.getTracks().forEach((t) => t.stop()); ls.grava = null; } } }
async function lsGravar(p) {
  if (ls.grava) { lsParar(); return; }
  if (!window.MediaRecorder || !navigator.mediaDevices) throw new Error('Este aparelho não grava por aqui. Grave em outro aplicativo e escolha o arquivo.');
  if (lsVai(p) && !(await perguntar('Gravar de novo? O áudio que está aqui sai.', { sim: 'Gravar' }))) return;
  adParar(); let faixa; try { faixa = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: true, autoGainControl: true } }); } catch (e) { throw new Error('Não consegui usar o microfone. Veja se o Ânima tem permissão para ele.'); }
  if (telaAtual !== 'loja-pedido' || lj.pedido !== p.id || ls.grava) { faixa.getTracks().forEach((t) => t.stop()); return; }
  const tipo = LS_TIPOS.find((t) => MediaRecorder.isTypeSupported(t)), rec = new MediaRecorder(faixa, Object.assign({ audioBitsPerSecond: 48000 }, tipo ? { mimeType: tipo } : {})), g = ls.grava = { pid: p.id, rec, faixa, partes: [], desde: 0, fim: false };
  rec.ondataavailable = (e) => { if (e.data.size) g.partes.push(e.data); };
  rec.onstop = async () => {
    const dur = (performance.now() - g.desde) / 1000; faixa.getTracks().forEach((t) => t.stop()); ls.grava = null;
    const b = new Uint8Array(await new Blob(g.partes).arrayBuffer()), q = b.length ? adLer(b) : null; let dito = 'A gravação veio vazia. Tente de novo.';
    if (q && dur < 1) dito = 'Ficou curto demais. Grave de novo.';
    else if (q && b.length > LJ_MAX.audio) dito = 'A gravação ficou grande demais. Grave uma menor.';
    else if (q) { lsPor(p, { id: seloSorte(6), bytes: b, mime: q.mime, dur: q.dur || dur, ouvido: false, de: 'gravado aqui' }); dito = 'Gravei ' + adFala(dur) + (dur >= LJ_MAX.audioDur ? ', que é o limite' : '') + '. Ouça antes de publicar.'; }
    if (telaAtual === 'loja-pedido' && lj.pedido === p.id) lsDesenhar(p); falar(dito, !q);
  };
  falar('Pode falar.', true); // a fala termina antes de gravar, para não entrar no áudio
  g.relogio = setTimeout(() => { if (g.fim) return; g.desde = performance.now(); rec.start(); A.vibrar(60); g.relogio = setTimeout(lsParar, LJ_MAX.audioDur * 1000); }, 1100);
  lsDesenhar(p);
}
/** A duração de um arquivo que não a diz: o próprio navegador mede. */
const lsMedir = (blob) => new Promise((ok) => {
  const a = new Audio(), fim = (n) => { clearTimeout(r); URL.revokeObjectURL(a.src); ok(n); }, r = setTimeout(() => fim(0), 8000);
  a.preload = 'metadata'; a.onerror = () => fim(0); a.onloadedmetadata = a.ondurationchange = () => { if (Number.isFinite(a.duration)) fim(a.duration); else if (!a.currentTime) a.currentTime = 1e7; }; a.src = URL.createObjectURL(blob);
});
async function lsEscolher(p, f) {
  const outro = ' Se for isso mesmo, mande por Mais opções deste pedido, em Áudio, PDF ou imagem.';
  if (f.size > LJ_MAX.audio) throw new Error('O áudio tem ' + (f.size / 1048576).toFixed(1).replace('.', ',') + ' megabytes. O limite aqui é ' + LJ_MAX.audio / 1048576 + '.' + outro);
  const b = new Uint8Array(await f.arrayBuffer()), q = adLer(b); if (!q) throw new Error('Este arquivo não é um áudio que a página toque. Servem MP3, M4A, OGG, WAV e WebM.' + outro);
  const dur = q.dur || await lsMedir(new Blob([b], { type: q.mime })); if (!dur) throw new Error('Não consegui saber quanto tempo tem este áudio. Escolha outro formato, como MP3.');
  if (dur > LJ_MAX.audioDur + 1) throw new Error('O áudio tem ' + adFala(dur) + '. O limite é de ' + adFala(LJ_MAX.audioDur) + '.' + outro);
  lsPor(p, { id: seloSorte(6), bytes: b, mime: q.mime, dur, ouvido: false, arquivo: true, de: 'do arquivo ' + f.name.slice(0, 80) }); lsDesenhar(p); $('lq-som-e').focus(); falar('Áudio ' + lsFala(lsVai(p)) + '. Ouça antes de publicar.');
}

// ---------------------------------------------------------------- a tela
function lsDesenhar(p) {
  const s = lsVai(p), g = ls.grava, a = lsDaMuse(p), espera = a && !(s && s.id === a.id) ? a : null, r = lcRascunho(p), foi = r && r.audio && (!a || a.id !== r.audio) && !(s && s.id === r.audio) && !p.itens.some((i) => i.id === r.audio), noRasc = lsNoRascunho(p);
  const gravar = ljBotao(g ? 'Parar a gravação' : s ? 'Gravar de novo' : 'Gravar um áudio', () => lsGravar(p), g ? 'principal' : ''); gravar.dataset.lj = 'som-gravar';
  let marca = null; if (s && s.arquivo) { marca = ljEl('input', { type: 'checkbox', id: 'lq-som-ia', checked: !!s.ia }); marca.dataset.lj = 'som-ia'; marca.onchange = () => { s.ia = marca.checked; falar(s.ia ? 'A página vai dizer que a voz foi gerada.' : 'Sem aviso de voz gerada.'); }; }
  const arq = ljEl('input', { type: 'file', id: 'lq-som-arquivo', accept: 'audio/*,.mp3,.m4a,.ogg,.opus,.wav,.webm' }); arq.dataset.lj = 'som-arquivo'; arq.onchange = async () => { const f = arq.files[0]; if (!f) return; try { await lsEscolher(p, f); } catch (e) { arq.value = ''; falar(e.message, true); } };
  const estado = ljEl('p', { id: 'lq-som-e', tabIndex: -1 }, g ? 'Gravando. Para terminar, toque em Parar a gravação.' : s ? 'Vai com a resposta um áudio ' + s.de + ', ' + lsFala(s) + '.' : noRasc ? 'Já há um áudio no rascunho deste pedido, na lista de cima. Outro toma o lugar dele.' : 'Se quiser, mande também um áudio. Ele vai junto do texto, com até ' + adFala(LJ_MAX.audioDur) + ' e ' + LJ_MAX.audio / 1048576 + ' megabytes.');
  ljPor('lq-som', [ljEl('h3', {}, 'Áudio da resposta'), estado,
    s && !g && lsTocador(s.id, 'o áudio da resposta', s.dur, () => (s.muse ? lsAbrir(p, s.id, s.mime) : new Blob([s.bytes], { type: s.mime })), () => { s.ouvido = true; }),
    marca && !g && ljEl('label', { classe: 'marca' }, marca, ' A voz deste áudio foi gerada por inteligência artificial'),
    s && !s.muse && !g && ljP('Está só neste aparelho e some se o app fechar. Para guardar, use Pôr no rascunho, em Mais opções.', 'ajuda'),
    s && !g && ljBotao(s.muse ? 'Não levar este áudio' : 'Apagar este áudio', async () => { if (!s.muse && !(await perguntar('Apagar este áudio?', { sim: 'Apagar' }))) return; if (s.muse) lj.semSom[p.id] = s.id; lsTirar(p); lsDesenhar(p); $('lq-som-e').focus(); falar(s.muse ? 'Não vai com a resposta.' : 'Apagado.'); }),
    gravar, !g && ljEl('label', { for: 'lq-som-arquivo' }, s ? 'Trocar por um áudio do aparelho' : 'Escolher um áudio do aparelho'), !g && arq,
    foi && ljP('O áudio que veio com o rascunho ' + lcDe({ de: r.de }) + ' foi trocado ou apagado.' + (espera ? ' O que está na loja agora é outro.' : '')),
    espera && !g && ljEl('div', { classe: 'barra-consulta' }, ljEl('h4', {}, 'Áudio que ' + (espera.de === 'claude' ? 'o Claude' : 'a Muse') + ' mandou'), ljP('Tem ' + adFala(espera.dur) + ', com voz gerada por inteligência artificial. Chegou em ' + ljQuando(espera.quando) + '. Só você ouve, até publicar.'),
      lsTocador(espera.id + 'm', 'o áudio ' + lsNome(espera), espera.dur, () => lsAbrir(p, espera.id, espera.mime), () => { espera.ouvido = true; }),
      ljBotao('Levar o áudio ' + lsNome(espera) + ' na resposta', async () => { if (s && !s.muse && !(await perguntar('Trocar o seu áudio pelo ' + lsNome(espera) + '?', { sim: 'Trocar' }))) return; adParar(); lsPorMuse(p, espera, espera.ouvido); lsDesenhar(p); $('lq-som-e').focus(); falar('Vai com a resposta.' + (espera.ouvido ? '' : ' Ouça antes de publicar.')); }),
      ljBotao('Apagar o áudio ' + lsNome(espera), async () => { if (!(await perguntar('Apagar o áudio ' + lsNome(espera) + '?', { sim: 'Apagar' }))) return; adParar(); await ljFazer({ acao: 'tirarAudioMuse', id: p.id }); }))]);
}
/** Saiu do pedido: a gravação para e fica guardada, e o som para. */
function lsSair() { lsParar(); adParar(); }
/** Antes de conferir. Devolve o áudio que vai, ou diz o que falta. */
function lsPronto(o) {
  if (ls.grava) throw new Error('A gravação ainda está em curso. Pare antes.');
  const s = lsVai(o.p); if (!s && !lsNoRascunho(o.p)) return null;
  if (!o.t && !o.p.itens.some((i) => i.tipo === 'texto' && !i.de)) { $('lq-texto').focus(); throw new Error('O áudio vai junto do texto, nunca no lugar dele. Escreva a resposta também.'); }
  if (s && s.muse && (lsDaMuse(o.p) || {}).id !== s.id && !o.p.itens.some((i) => i.id === s.id)) { lsTirar(o.p); lsDesenhar(o.p); $('lq-som-e').focus(); throw new Error('O áudio ' + s.nome + ' foi trocado ou apagado. Confira de novo.'); }
  if (s && !s.ouvido) { const b = document.querySelector('[data-lj="som-' + s.id + '-tocar"]'); if (b) b.focus(); throw new Error('Antes, ouça o áudio que vai com a resposta.'); }
  return s;
}
/** Para o rascunho da loja. Repetir não manda duas vezes. */
async function lsMandar(p, s) {
  if (s.muse) { try { await ljAgir({ acao: 'usarAudioMuse', id: p.id, audio: s.id }); } catch (e) { if (e.status === 409) { lsTirar(p); await ljAtualizar(); } throw e; } return; }
  const pub = ljClienteDe(p.cid).pub; falar('Mandando o áudio.');
  await ljPedir('PUT', '/arquivo/' + p.id + '/' + s.id + '?som=1' + (s.ia ? '&ia=1' : '') + '&selo=' + encodeURIComponent(await seloFechar(pub, { nome: 'Áudio da resposta', mime: s.mime, dur: Math.round(s.dur) })), await seloFecharBytes(pub, s.bytes));
}
