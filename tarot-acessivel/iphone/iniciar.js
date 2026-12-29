// Abre o Ânima no navegador: primeiro os arquivos deste aparelho e a ponte, depois os scripts da página, na ordem de web/index.html.
(async () => {
  'use strict';
  const raiz = document.documentElement, aviso = document.getElementById('ip-abrindo'), SITE = window.ANIMA_SITE;
  const parar = (t) => { aviso.textContent = t; const b = document.createElement('button'); b.textContent = 'Tentar de novo'; b.onclick = () => location.reload(); aviso.append(b); };
  const script = (src) => new Promise((ok, nao) => { const s = document.createElement('script'); s.src = src; s.async = false; s.onload = ok; s.onerror = () => nao(new Error(src)); document.head.append(s); });

  // ------------------------------------------------------------ o que faz abrir sem internet
  let reg = null, falar = () => {};
  const sw = navigator.serviceWorker;
  if (sw) {
    sw.register('sw.js', { updateViaCache: 'none' }).then((r) => { reg = r; }, () => {});
    sw.addEventListener('message', (e) => { if (e.data && e.data.progresso) falar('atualizacaoProgresso', e.data.progresso); if (e.data && e.data.cartas) window.dispatchEvent(new CustomEvent('ip-cartas', { detail: e.data })); });
    sw.ready.then((r) => { reg = r; setTimeout(() => { if (r.active) r.active.postMessage('tudo'); }, 5000); });
  }
  /** Baixa a versão nova, confere e troca. As falas são as de atualizar.js. */
  window.BAIXAR_VERSAO = async (chamar) => {
    falar = chamar;
    try {
      if (!reg) throw new Error('este navegador não guarda o aplicativo'); await reg.update();
      const novo = reg.installing || reg.waiting; if (!novo) throw new Error('a versão nova ainda está chegando ao endereço. Tente daqui a alguns minutos');
      if (novo.state === 'installing') await new Promise((ok) => novo.addEventListener('statechange', ok, { once: true }));
      if (novo.state === 'redundant') throw new Error('a internet caiu no meio. Tente de novo');
      chamar('atualizacaoBaixada', true, ''); sw.addEventListener('controllerchange', () => location.reload(), { once: true }); setTimeout(() => novo.postMessage('assumir'), 3500);
    } catch (e) { chamar('atualizacaoBaixada', false, e.message || 'sem internet'); }
  };

  try {
    if (!window.indexedDB || !window.HTMLDialogElement || !window.DecompressionStream || !crypto.subtle) throw new Error('antigo');
    await GUARDA.abrir();
  } catch (e) { parar(e.message === 'antigo' ? 'Este aparelho precisa de um sistema mais novo. No iPhone, a partir do iOS 16.4.' : 'Não consegui abrir os seus dados. Se for uma aba privada, use uma aba comum.'); return; }
  try {
    await script('ip/android.js');
    // Fase de teste: o link da mesa e o conector vêm no servidor de quem convidou; a loja não (cada servidor aceita uma só).
    // Tirar antes de o endereço ser passado a mais gente. O que a pessoa guardar em Meus serviços vale no lugar, mesmo vazio.
    window.SERVICOS_PADRAO = { mesa: 'https://anima-mesa.valfenda-sam.workers.dev', conector: 'https://anima-conector.valfenda-sam.workers.dev' };
    const s = window.APARELHO.ler('servicos') || window.SERVICOS_PADRAO, limpo = (u) => (/^https:\/\/[^\s]+$/.test(u || '') ? u.replace(/\/+$/, '') : '');
    window.__servidorMesa = limpo(s.mesa); window.__servidorLoja = limpo(s.loja); window.__servidorConector = limpo(s.conector); window.__turnChamada = limpo(s.turn);
    window.SERVICOS = { ler: () => window.APARELHO.ler('servicos') || window.SERVICOS_PADRAO, por: (o) => window.APARELHO.por('servicos', o), texto: 'Baralhos, tiragens, oráculos e fichas funcionam sem nada daqui. Nesta fase de teste, o link da mesa e os assistentes vêm ligados ao servidor de quem convidou você: o que você mandar por eles passa por lá. Dá para trocar pelos seus servidores, ou apagar o endereço para desligar. Para criar um servidor seu, use o Ânima do Android ou do computador, em Meus serviços, e escreva os endereços aqui. Cada endereço começa com https.' };
    window.MesaRadProntas = { LISTA: [], imagem: () => '' }; // nada pronto de outra pessoa
    // as fotos de quem usa passam pelo sw.js: espera ele assumir, se já houver fotos
    if (sw && !sw.controller && (GUARDA.listar('baralhos/').length || GUARDA.listar('perfis/').length)) await Promise.race([new Promise((ok) => sw.addEventListener('controllerchange', ok, { once: true })), new Promise((ok) => setTimeout(ok, 4000))]);
    await Promise.all(SITE.scripts.map(script));
  } catch (e) { parar('Um pedaço do aplicativo não veio. Confira a internet.'); return; }
  aviso.remove(); raiz.classList.remove('ip-abrindo');
})();
