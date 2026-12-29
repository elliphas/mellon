// Experimento (Ajustes, Experimentos): áudio da leitura com uma voz do Kendra, para ouvir e mandar junto com o PDF.
// Só no Android. Carrega depois de laboratorio.js, sinastria.js e arquivo.js. Para tirar: apague este arquivo,
// a linha em index.html, a chave vozKendra em laboratorio.js e Voz.java com as linhas voz* da Ponte.
(() => {
  const CAIXAS = [];
  let atual = null; // a caixa que pediu o áudio
  let vozes = [];

  /** Junta linhas em trechos curtos, sem cortar frase, para o motor falar um de cada vez. */
  function pedacos(linhas, max = 900) {
    const r = [];
    let t = '';
    linhas.filter((l) => l && l.trim()).forEach((l) => {
      (l.trim().replace(/([^.!?:])$/, '$1.').match(/[^.!?]+[.!?]*\s*/g) || []).forEach((f) => {
        if (t && t.length + f.length > max) { r.push(t.trim()); t = ''; }
        t += f;
      });
      t += ' ';
    });
    if (t.trim()) r.push(t.trim());
    return r;
  }
  window.audioPedacos = pedacos;
  const linhasDe = (blocos) => blocos.filter((b) => ['h1', 'h2', 'p'].includes(b.t) && b.s).map((b) => b.s);

  /** fonte: { nome(), blocos(), pdf(blocos) }. Opcionais: ligado() no lugar da chave do Experimento; titulo e ajuda; abre: id do botão recolhível que mostra a caixa. Sem pdf, só o áudio. */
  function criar(tela, depoisDe, fonte) {
    const caixa = document.createElement('div');
    caixa.hidden = true;
    caixa.innerHTML = '<h3>' + (fonte.titulo || 'Áudio da leitura (experimental)') + '</h3><p class="ajuda">' + (fonte.ajuda || 'Uma voz do Kendra lê a leitura, para a pessoa ouvir junto com o PDF.') + ' Deixe o Ânima aberto enquanto gera.</p>'
      + '<label>Voz do Kendra <select class="ak-voz"></select></label><button class="ak-gerar">Gerar o áudio</button><button class="ak-cancelar" hidden>Cancelar o áudio</button>'
      + '<p class="ajuda ak-estado" aria-live="polite"></p><div class="ak-pronto" hidden><button class="ak-ouvir">Ouvir o áudio</button><button class="ak-parar">Parar</button>'
      + '<button class="ak-junto principal">Mandar o PDF com o áudio</button><button class="ak-mandar">Mandar só o áudio</button></div>';
    const alvo = $(depoisDe);
    alvo.parentNode.insertBefore(caixa, alvo.nextSibling);
    const q = (c) => caixa.querySelector(c);
    const c = { caixa, q, fonte };
    CAIXAS.push(c);
    q('.ak-voz').onchange = () => { CFG.vozKendra = q('.ak-voz').value; salvarCfg(); };
    q('.ak-gerar').onclick = () => {
      let blocos;
      atual = c;
      Promise.resolve(fonte.blocos()).then((b) => {
        blocos = b;
        const partes = b ? pedacos(linhasDe(b)) : [];
        if (!partes.length) { falar(fonte.vazio || 'Ainda não há leitura para gerar o áudio.', true); return; }
        c.blocos = blocos;
        q('.ak-pronto').hidden = true; q('.ak-gerar').hidden = true; q('.ak-cancelar').hidden = false;
        q('.ak-estado').textContent = 'Gerando o áudio, ' + partes.length + (partes.length === 1 ? ' trecho.' : ' trechos.');
        A.vozGerar(JSON.stringify(partes), q('.ak-voz').value, fonte.nome());
      }).catch((e) => falar('Não consegui montar o texto: ' + e.message, true));
    };
    q('.ak-cancelar').onclick = () => { A.vozCancelar(); q('.ak-cancelar').hidden = true; q('.ak-gerar').hidden = false; q('.ak-estado').textContent = 'Cancelado.'; q('.ak-gerar').focus(); };
    q('.ak-ouvir').onclick = () => A.vozOuvir();
    q('.ak-parar').onclick = () => A.vozParar();
    q('.ak-mandar').onclick = () => A.vozMandar(false);
    if (!fonte.pdf) { q('.ak-junto').remove(); q('.ak-mandar').textContent = 'Mandar o áudio'; } else q('.ak-junto').onclick = async () => {
      window.__pdfInfo = null;
      await fonte.pdf(c.blocos);
      if (window.__pdfInfo) A.vozMandar(true);
    };
    const sec = $(tela);
    // áudio pronto de outra leitura não pode ser mandado por engano
    const zerar = () => { q('.ak-pronto').hidden = true; q('.ak-cancelar').hidden = true; q('.ak-gerar').hidden = false; q('.ak-estado').textContent = ''; };
    new MutationObserver(() => {
      if (sec.hidden) return;
      caixa.hidden = !((fonte.ligado ? fonte.ligado() : labAtivo('vozKendra')) && A.vozPreparar);
      zerar();
      if (!caixa.hidden && (!fonte.abre || detalhesAberto(fonte.abre))) A.vozPreparar();
    }).observe(sec, { attributes: true, attributeFilter: ['hidden'] });
    if (fonte.abre) $(fonte.abre).addEventListener('click', () => { if (!caixa.hidden && detalhesAberto(fonte.abre)) A.vozPreparar(); });
    if (fonte.muda) {
      new MutationObserver(zerar).observe($(fonte.muda), { childList: true });
      $(fonte.muda).addEventListener('change', zerar);
    }
  }

  window.vozLista = (nomes, erro) => {
    vozes = nomes;
    CAIXAS.forEach(({ q }) => {
      const sel = q('.ak-voz'); sel.innerHTML = '';
      vozes.forEach((n) => { const o = document.createElement('option'); o.value = o.textContent = n; sel.appendChild(o); });
      if (vozes.includes(CFG.vozKendra)) sel.value = CFG.vozKendra;
      q('.ak-gerar').disabled = !vozes.length;
      q('.ak-estado').textContent = erro;
    });
  };
  window.vozAndamento = (feitos, total) => { if (atual) atual.q('.ak-estado').textContent = 'Gerando o áudio: ' + feitos + ' de ' + total + '.'; };
  window.vozPronta = (erro) => {
    if (!atual) return;
    atual.q('.ak-cancelar').hidden = true; atual.q('.ak-gerar').hidden = false;
    atual.q('.ak-pronto').hidden = !!erro;
    atual.q('.ak-estado').textContent = erro ? 'Não consegui gerar o áudio: ' + erro : 'Áudio pronto.';
    falar(atual.q('.ak-estado').textContent);
  };

  criar('tela-sinastria', 'sn-pdf-mandar', {
    muda: 'sn-res-texto',
    nome: () => 'Ânima - ' + sntUltimo.titulo,
    // sem a lista de contatos: no áudio ela só alonga
    blocos: () => (sntUltimo ? sntBlocosPdf() : null),
    pdf: (blocos) => maisFazerPdf('Ânima - ' + sntUltimo.titulo, blocos, 'manter')
  });

  // recado pronto da consulta (função Recado em áudio, em Perfil e ajustes, Assistentes, Claude, O que o Claude pode fazer)
  criar('tela-consulta', 'cc-mensagem-copiar', {
    ligado: () => fnLigada('audio'), abre: 'cc-mensagem-det', muda: 'cc-mensagem',
    titulo: 'Recado em áudio', ajuda: 'Uma voz do Kendra lê o recado, para mandar no lugar do texto.', vazio: 'Escreva o recado antes.',
    nome: () => 'Recado para ' + (csNomeDe(consultas.find((x) => x.id === csVendoQ)) || 'você'),
    blocos: () => ($('cc-mensagem').value.trim() ? $('cc-mensagem').value.split('\n').map((s) => ({ t: 'p', s })) : null)
  });

  const nomeArquivo = () => arqNomeSeguro('Consultas de ' + csArqCtx.c.nome + ', ' + new Date().toISOString().slice(0, 10));
  criar('tela-arquivo', 'ar-guardar', {
    muda: 'ar-escopo',
    nome: nomeArquivo,
    blocos: () => {
      if (!csArqCtx || !csArqCtx.c) return null;
      csGravarCamposConsulta();
      const m = csMontarArquivo(csArqCtx.c, csArqCtx.q, $('ar-escopo').value);
      return m.sec.length || m.unicos.length ? csBlocosArquivo(csArqCtx.c, m) : null;
    },
    pdf: (blocos) => maisFazerPdf(nomeArquivo(), blocos, 'manter')
  });
})();
