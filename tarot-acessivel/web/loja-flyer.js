// Ânima: o flyer de cada serviço da loja, na edição do serviço (tela-loja-item). Carregado depois de loja.js. No servidor: loja/flyer.mjs e guardarImagem (loja/loja.js).
//   Só em serviço que a pessoa criou, para uma ocasião, e sempre opcional. Nos que já vêm na loja, a parte do flyer não aparece (LJ_REGRAS.deFabrica).
//   Escolher, escrever o texto alternativo e tirar, como a foto e a capa (Aparência). A página só muda em Guardar.
//   O que a Muse sugere espera na loja, à parte. Usar traz para o formulário, com o texto dela para conferir; Descartar apaga. Ela também publica o que espera, quando a pessoa diz sim na conversa (loja/flyer.mjs).
'use strict';

const FL_TAM = [1080, 1920]; // cabe um flyer em pé, no formato de status
let flImg = null, flDe = '', flIndo = false, flSug = null, flUrl = ''; // o flyer no formulário; a sugestão de onde ele veio; a sugestão na tela, {servico, id, alt, blob}
const flSugestao = (id) => ((lj.dados && lj.dados.flyers) || []).find((x) => x.servico === id) || null;
const flSugeridos = () => (lj.dados ? lj.dados.config.servicos.filter((s) => flSugestao(s.id)) : []);
/** Na primeira tela da loja. */
const flAviso = () => flSugeridos().length && [ljEl('h3', {}, 'Flyers sugeridos pela Muse'), ljLista(flSugeridos().map((s) => ljBotao('Ver o flyer para ' + s.nome, () => ljAbrirItem('servicos', s))))];

function flMostrar(dito) {
  const e = $('li-flyer-img'); $('li-flyer-caixa').hidden = !flImg; e.hidden = !flImg; if (flImg) e.src = SERVIDOR_LOJA + '/api/imagem/' + flImg.v; else e.removeAttribute('src');
  $('li-flyer-diz').textContent = dito || (flImg ? 'Este serviço tem flyer.' : 'Este serviço não tem flyer.');
}
/** Preenche a parte do flyer ao abrir um serviço. Loja antiga no ar não conhece flyer: a parte não aparece. */
function flAbrir() {
  const { lista, x } = lj.item, vale = lista === 'servicos' && !!lj.dados.flyers && !(x && LJ_REGRAS.deFabrica(x.id)); $('li-flyer-cx').hidden = !vale; flDe = '';
  flImg = vale && x && x.img ? x.img : null; $('li-flyer-alt').value = flImg ? flImg.alt : ''; flMostrar(); flSugerir();
}
/** Mostra a sugestão que espera, ou esconde. Só troca quando ela é outra, para não tirar o foco de quem está nela. */
async function flSugerir() {
  const { lista, x } = lj.item, s = lista === 'servicos' && x && flSugestao(x.id), id = s ? s.id : '', cx = $('li-flyer-sug');
  if (!s || id === flDe) { cx.hidden = true; if (!s) flSug = null; return; }
  cx.hidden = false; if (flSug && flSug.id === id) return;
  const eu = flSug = Object.assign({ blob: null }, s), im = $('li-flyer-sug-img'); im.hidden = true;
  $('li-flyer-sug-diz').textContent = 'Chegou em ' + ljQuando(s.quando) + '. Só você vê: a página não mudou.'; $('li-flyer-sug-alt').textContent = 'Texto alternativo: ' + s.alt;
  try {
    const b = new Blob([await ljPedir('GET', '/flyer/' + s.servico + '/' + id)]); if (flSug !== eu) return;
    eu.blob = b; if (flUrl) URL.revokeObjectURL(flUrl); flUrl = URL.createObjectURL(b); im.src = flUrl; im.hidden = false;
  } catch (e) { if (flSug === eu) { $('li-flyer-sug-diz').textContent += ' A imagem não veio: ' + e.message; flSug = Object.assign({}, eu, { id: '' }); } } // na próxima vez, tenta de novo
}
/** Diminui, manda e põe no formulário. alt: o texto que já veio com a imagem. */
async function flPor(f, alt, de) {
  if (flIndo) return; flIndo = true; falar('Preparando a imagem.');
  const item = lj.item;
  try {
    const r = await lxReduzir(f, ...FL_TAM), { v } = await ljPedir('POST', '/imagem', r.bytes); if (lj.item !== item) return; // já é outro serviço
    flImg = { v }; flDe = de || ''; $('li-flyer-alt').value = alt || ''; flSugerir();
    flMostrar('Flyer pronto: ' + r.w + ' por ' + r.h + ' pontos, ' + Math.max(1, Math.round(r.bytes.length / 1024)) + ' quilobytes. Falta guardar.'); $('li-flyer-alt').focus();
    falar(alt ? 'Flyer no serviço. Confira o texto alternativo e toque em Guardar. A página ainda não mudou.' : 'Imagem pronta. Escreva o texto alternativo, que é o que o leitor de tela diz.');
  } finally { flIndo = false; }
}
$('li-flyer').onchange = async () => { const f = $('li-flyer').files[0]; if (!f) return; try { await flPor(f); } catch (e) { falar(e.message, true); } finally { $('li-flyer').value = ''; } };
$('li-flyer-tirar').onclick = () => { flImg = null; flDe = ''; flMostrar('Sem flyer. Falta guardar.'); flSugerir(); $('li-flyer').focus(); falar('Tirei o flyer. Falta guardar.'); };
ljTravar('li-flyer-usar', async () => { const s = flSug; if (!s || !s.blob) throw new Error('A imagem ainda não chegou. Espere um pouco e tente de novo. Se não vier, volte e abra o serviço de novo.'); await flPor(s.blob, s.alt, s.id); });
ljTravar('li-flyer-descartar', async () => {
  const s = flSugestao(lj.item.x.id); if (!s || !(await perguntar('Descartar o flyer que a Muse sugeriu? A página não muda.', { sim: 'Descartar' }))) return;
  const r = await ljAgir({ acao: 'tirarFlyer', servico: s.servico, id: s.id }); await ljAtualizar(); $('li-flyer').focus(); falar(r.texto);
});
/** Põe o flyer no serviço que vai ser guardado. Devolve o que mais vai no pedido: a sugestão usada, para ela sair. */
function flJuntar(o) {
  if ($('li-flyer-cx').hidden) return {};
  const alt = $('li-flyer-alt').value.trim(); if (flImg && !alt) { $('li-flyer-alt').focus(); throw new Error('Escreva o texto alternativo do flyer.'); }
  const ja = lj.item.x && lj.item.x.img; if (flImg ? !(ja && ja.v === flImg.v && ja.alt === alt) : ja) o.img = flImg && { v: flImg.v, alt }; // só vai se mudou aqui: a Muse pode ter publicado outro com esta tela aberta
  return flDe ? { flyer: flDe } : {};
}
