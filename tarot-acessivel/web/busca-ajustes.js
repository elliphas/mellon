// Perfil e ajustes (1.82): o campo que acha um ajuste pelo nome, e o aviso, uma vez só, do que mudou de lugar.
// A lista sai das próprias telas: botão, caixa ou campo novo entra na busca sozinho. Escolher um resultado abre a tela dele com o foco nele.
'use strict';

const BA_TELAS = ['cfg-assistentes', 'cfg-aparencia', 'cfg-mesa', 'cfg-pagamentos', 'cfg-seguranca', 'cfg-ajuda', 'aj-perfil', 'aparencia', 'aj-aparencia', 'aj-imagem', 'aj-sons', 'aj-sons-oraculos', 'ajustes-mesa', 'aj-gestos', 'aj-ia', 'aj-pagamentos', 'aj-arquivo', 'aj-copia', 'aj-diario', 'aj-sistema', 'aj-lab', 'claude', 'muse', 'gpt', 'na-hora', 'desfazer', 'aj-conector'];
const BA_MONTAR = ['aj-perfil', 'aparencia', 'aj-arquivo', 'ajustes-mesa', 'aj-gestos', 'aj-lab']; // telas com campos que só aparecem depois de preparadas
const baNormal = (t) => String(t).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
const baEscondido = (e, secao) => { for (let x = e; x && x !== secao; x = x.parentElement) if (x.hidden) return true; return false; };
/** O nome de um controle, como o leitor de tela diz. */
function baNome(e) {
  if (e.tagName === 'BUTTON' || e.tagName === 'SUMMARY') return (e.getAttribute('aria-label') || e.textContent).trim();
  const l = e.closest('label') || (e.id && document.querySelector('label[for="' + e.id + '"]')); if (!l) return e.getAttribute('aria-label') || '';
  return Array.from(l.childNodes).filter((n) => !(n.matches && n.matches('input, select, textarea'))).map((n) => n.textContent).join('').trim();
}
let baIndice = null;
function baMontar() {
  BA_MONTAR.forEach((t) => { try { if (PREPARAR[t]) PREPARAR[t](); } catch (e) { /* esta tela fica só com o que já mostra */ } });
  baIndice = [];
  BA_TELAS.forEach((t) => {
    const s = $('tela-' + t); if (!s) return;
    const titulo = s.querySelector('h2').textContent.trim();
    s.querySelectorAll('button:not(.voltar), summary, input:not([type=file]), select, textarea').forEach((e) => {
      const nome = baNome(e).replace(/\s+/g, ' '); if (!nome || baEscondido(e, s)) return;
      baIndice.push({ nome, titulo, tela: t, e, porta: t.startsWith('cfg-'), n: baNormal(nome), tudo: baNormal(nome + ' ' + titulo) });
    });
  });
}
function baBuscar() {
  const q = baNormal($('ba-texto').value), ul = $('ba-lista'); ul.innerHTML = '';
  $('cfg-grupos').hidden = q.length > 1; if (q.length < 2) { $('ba-conta').textContent = ''; return; }
  if (!baIndice) baMontar();
  const ps = q.split(' '), nota = (x) => (x.n.startsWith(q) ? 0 : ps.every((p) => x.n.includes(p)) ? 1 : 2) + (x.porta ? 0 : 0.5), l = baIndice.filter((x) => ps.every((p) => x.tudo.includes(p))).sort((a, b) => nota(a) - nota(b)), so = l.slice(0, 20);
  so.forEach((x) => { const li = document.createElement('li'), b = document.createElement('button'); b.textContent = x.nome + (x.porta && x.titulo === x.nome ? '' : ', em ' + x.titulo); b.onclick = () => baAbrir(x); li.appendChild(b); ul.appendChild(li); });
  $('ba-conta').textContent = !l.length ? 'Nenhum ajuste com esse nome. Tente uma palavra só.' : l.length > so.length ? 'Muitos achados. Estes são os 20 primeiros. Escreva mais uma palavra.' : l.length === 1 ? '1 ajuste achado, logo abaixo.' : l.length + ' ajustes achados, logo abaixo.';
}
let baFica = false; // voltando de um resultado, a busca continua como estava
function baAbrir(x) {
  baFica = true;
  if (x.porta) { x.e.click(); return; }
  ir(x.tela);
  setTimeout(() => {
    const e = document.contains(x.e) ? x.e : x.e.id && $(x.e.id), s = $('tela-' + x.tela); if (telaAtual !== x.tela || !e || baEscondido(e, s)) return;
    for (let d = e.closest('details'); d; d = d.parentElement.closest('details')) d.open = true;
    e.focus(); e.scrollIntoView({ block: 'center' });
  }, 180); // depois do foco no título (ir)
}
let baRelogio = 0;
$('ba-texto').addEventListener('input', () => { clearTimeout(baRelogio); baRelogio = setTimeout(baBuscar, 350); });
$('ba-texto').addEventListener('keydown', (e) => { if (e.key !== 'Enter') return; e.preventDefault(); clearTimeout(baRelogio); baBuscar(); const b = $('ba-lista').querySelector('button'); if (b) b.focus(); });
const baPrepararAntes = PREPARAR.config;
PREPARAR.config = () => { baPrepararAntes(); baIndice = null; if (!baFica) $('ba-texto').value = ''; baFica = false; baBuscar(); };

// ---------------------------------------------------------------- o que mudou de lugar: uma vez, para quem já usava o Ânima
const BA_AVISO = 'anima.mudouDeLugar';
const BA_FALA = 'O Ânima está organizado de outro jeito. Em Consultar ficam a consulta rápida, a consulta com ficha e as consultas prontas. O Claude e a Muse estão em Perfil e ajustes, Assistentes. Os ajustes agora têm grupos e um campo de busca. Nada seu se perdeu. A lista do que mudou está em Como usar, também em Perfil e ajustes.';
if (!localStorage.getItem(BA_AVISO)) {
  if (historico.length || consulentes.length || consultas.length || BARALHOS.some((b) => !b.embutido) || ljEu()) {
    window.mudouDeLugar = true; // o lembrete da cópia espera (anotacoes.js)
    setTimeout(() => { localStorage.setItem(BA_AVISO, '1'); falar(BA_FALA); }, 5500);
  } else localStorage.setItem(BA_AVISO, '1');
}
