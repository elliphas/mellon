// Ânima: a tela Meus serviços (editar os endereços e conferir se estão no ar) e o que sai das telas quando falta um endereço. O mesmo no Android, no computador e no iPhone.
// Trocar um endereço não apaga nada: as chaves da loja e dos assistentes ficam no aparelho, e o endereço antigo volta se for escrito de novo.
'use strict';

const SV_NOMES = { mesa: 'Link da mesa', loja: 'Loja', conector: 'Conector dos assistentes', turn: 'Reserva da chamada' };
// ---------------------------------------------------------------- tirar das telas o que não existe aqui (continua na página, fora delas, porque os scripts mexem nele)
const svFora = document.createElement('div'); svFora.id = 'sv-fora'; svFora.hidden = true; document.body.append(svFora);
/** Tira o elemento e o que é dele: o rótulo, a explicação ligada a ele e a caixa de marcar inteira. */
function svTirar(...ids) {
  ids.forEach((id) => {
    const e = document.getElementById(id) || document.querySelector('[data-ir="' + id + '"]'); if (!e || svFora.contains(e)) return;
    const r = e.closest('label.marca') || e; document.querySelectorAll('label[for="' + id + '"]').forEach((l) => svFora.append(l));
    (e.getAttribute('aria-describedby') || '').split(' ').forEach((d) => { const x = d && document.getElementById(d); if (x) svFora.append(x); });
    svFora.append(r);
  });
}
const svTituloFora = (tela, re) => document.querySelectorAll('#tela-' + tela + ' h3').forEach((h) => { if (re.test(h.textContent)) svFora.append(h); });
const svTopico = (re) => document.querySelectorAll('#tela-como > h3').forEach((h) => { if (!re.test(h.textContent)) return; const c = h.nextElementSibling; h.hidden = true; if (c && c.classList.contains('topico-corpo')) svFora.append(c); svFora.append(h); });
const svSemTela = (re) => { for (let i = BA_TELAS.length; i--;) if (re.test(BA_TELAS[i])) BA_TELAS.splice(i, 1); }; // a busca também não acha

if (!SERVIDOR_CONECTOR) {
  svTirar('cfg-b-assistentes', 'b-claude', 'b-muse', 'b-gpt', 'fc-buscar', 'cs-claude-buscar', 'cc-claude-buscar', 'cc-muse-buscar', 'cc-gpt-buscar', 'cc-claude-tirar', 'cc-muse-tirar', 'cc-gpt-tirar', 'cn-sem-claude-caixa', 'cc-ajuda', 'bd-claude', 'bd-claude-tirar', 'bd-muse-caixa', 'bd-gpt-caixa'); svTituloFora('baralho', /^Claude$/); svTopico(/Claude|Muse|ChatGPT/); svSemTela(/^(claude|muse|gpt|aj-conector|cfg-assistentes)/);
  // nas explicações, sai a frase que fala dos assistentes; o que a pessoa escreveu não é mexido
  $('pj-ajuda').textContent = 'O baralho, a tiragem e o tom que você mais usa.';
  const limpar = (r) => r.querySelectorAll('p.ajuda, #tela-como p, #tela-consultar p').forEach((p) => { if (p.children.length || !/Claude|Muse|ChatGPT/.test(p.textContent) || p.closest('#tela-servicos, #tela-instalar')) return; p.textContent = p.textContent.split(/(?<=[.!?])\s+/).filter((f) => !/Claude|Muse|ChatGPT/.test(f)).join(' '); });
  limpar(document); const irAntes = ir; ir = function (...a) { const r = irAntes.apply(this, a); limpar($('tela-' + telaAtual)); return r; };
}
if (!SERVIDOR_MESA) {
  svTirar('m-link-caixa', 'am-som-chamada', 'am-som-entrou'); svTopico(/link|Chamada|Conversa por escrito/i);
  const p = document.createElement('p'); p.className = 'ajuda'; p.textContent = 'Para o consulente ver a mesa pelo navegador dele, é preciso um servidor seu, em Perfil e ajustes, Meus serviços.'; $('painel-consulente').append(p);
}

// ---------------------------------------------------------------- está no ar?
const SV_ROTA = { mesa: ['/', /anima-mesa/], conector: ['/', /anima-conector/], loja: ['/no-ar', /"anima-loja"/], turn: ['', /iceServers/] };
/** { bom, texto }. Servidor antigo ou de outra coisa não deixa ler a resposta: aí só dá para saber que algo respondeu. */
async function svConferir(tipo, base) {
  const [rota, marca] = SV_ROTA[tipo], prazo = () => AbortSignal.timeout(12000);
  try {
    const r = await fetch(base + rota, { cache: 'no-store', credentials: 'omit', signal: prazo() }), t = await r.text();
    if (r.ok && marca.test(t)) return /"restaurando":true/.test(t) ? { bom: false, texto: 'no ar, mas no meio de uma restauração' } : { bom: true, texto: 'no ar' };
    if (r.status >= 500) return { bom: false, texto: 'responde com erro ' + r.status };
    return { bom: false, texto: 'há algo neste endereço, mas não é o servidor do Ânima, ou é uma versão antiga dele' };
  } catch (e) { /* abaixo */ }
  if (!navigator.onLine) return { bom: false, texto: 'este aparelho está sem internet' };
  try { await fetch(base + '/', { mode: 'no-cors', cache: 'no-store', credentials: 'omit', signal: prazo() }); return { bom: true, texto: 'responde, mas é uma versão antiga, que não dá para conferir melhor' }; } catch (e) { return { bom: false, texto: 'não responde' }; }
}
/** O endereço limpo, '' se vazio, ou null se não serve. */
function svEndereco(v) { v = v.trim(); if (!v) return ''; let u; try { u = new URL(v); } catch (e) { return null; } return u.protocol !== 'https:' || u.search || u.hash || u.username ? null : u.href.replace(/\/+$/, ''); }
const svCampo = (k) => $('sv-' + k);
PREPARAR.servicos = () => {
  const s = SERVICOS.ler(); Object.keys(SV_NOMES).forEach((k) => { svCampo(k).value = s[k] || ''; }); $('sv-estados').replaceChildren(); $('sv-resumo').textContent = '';
};
$('sv-conferir').onclick = async (ev) => {
  const b = ev.currentTarget; if (b.getAttribute('aria-disabled') === 'true') return; b.setAttribute('aria-disabled', 'true'); falar('Conferindo.');
  try {
    const l = Object.keys(SV_NOMES).map((k) => [k, svEndereco(svCampo(k).value)]).filter(([, u]) => u !== ''), r = await Promise.all(l.map(async ([k, u]) => [k, u === null ? { bom: false, texto: 'o endereço está mal escrito' } : await svConferir(k, u)]));
    $('sv-estados').replaceChildren(...r.map(([k, x]) => { const li = document.createElement('li'); li.textContent = SV_NOMES[k] + ': ' + x.texto + '.'; return li; }));
    const mal = r.filter(([, x]) => !x.bom), t = !r.length ? 'Nenhum endereço para conferir.' : !mal.length ? (r.length === 1 ? 'No ar: ' + SV_NOMES[r[0][0]] + '.' : 'Todos no ar.') : mal.map(([k, x]) => SV_NOMES[k] + ': ' + x.texto).join('. ') + '.';
    $('sv-resumo').textContent = t; falar(t, true);
  } finally { b.removeAttribute('aria-disabled'); }
};
$('sv-guardar').onclick = async () => {
  const s = {}; for (const k of Object.keys(SV_NOMES)) { const u = svEndereco(svCampo(k).value); if (u === null) { falar('Este endereço não serve, em ' + SV_NOMES[k] + '. Ele precisa começar com https e não ter nada depois do caminho.', true); svCampo(k).focus(); return; } s[k] = u; }
  const antes = SERVICOS.ler(), eu = ljEu();
  if (eu && s.loja !== antes.loja && !(await perguntar('Trocar o endereço da loja? Os clientes e pedidos ficam no servidor antigo. Para levar tudo, guarde antes a Cópia da loja e restaure no novo. No novo, a loja precisa ser ligada com o token do bot.', { sim: 'Trocar' }))) return;
  if (eu && s.loja !== antes.loja) guardar(LJ_CHAVE, Object.assign({}, guardado(LJ_CHAVE, {}), { ligada: false }));
  await SERVICOS.por(s); falar('Guardado. Abrindo de novo.', true); setTimeout(() => (A.recarregar ? A.recarregar() : location.reload()), 1200);
};
if (SERVICOS.texto) $('sv-texto').textContent = SERVICOS.texto;
if (!BA_TELAS.includes('servicos')) BA_TELAS.push('servicos');
