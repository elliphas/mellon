// O que no Android abre uma tela do sistema: escolher arquivo, mandar, guardar, abrir um endereço.
// O iPhone só deixa isso logo depois de um toque. Se o toque já ficou para trás (o arquivo demorou para ficar pronto), aparece uma janela com o botão.
(() => {
  'use strict';
  const comToque = () => !navigator.userActivation || navigator.userActivation.isActive;
  const el = (tag, p, ...f) => { const e = document.createElement(tag); Object.entries(p || {}).forEach(([k, v]) => { if (k === 'texto') e.textContent = v; else if (k.startsWith('on')) e[k] = v; else if (v !== false && v !== undefined) e.setAttribute(k, v === true ? '' : v); }); e.append(...f.filter(Boolean)); return e; };
  let n = 0;
  /** botoes: [{ t, principal, f }]. f roda dentro do toque; se devolver uma promessa com false, a janela continua. Resolve com o t do botão, ou '' se fechou. */
  function janela(titulo, texto, botoes, corpo) {
    return new Promise((ok) => {
      const id = 'ip-j' + n++, antes = document.activeElement; let saiu = '';
      const d = el('dialog', { class: 'ip-janela', 'aria-labelledby': id }, el('h2', { id, tabindex: '-1', texto: titulo }), texto && el('p', { texto }), corpo);
      botoes.concat({ t: 'Fechar' }).forEach((b) => d.append(el('button', { type: 'button', class: b.principal ? 'principal' : false, texto: b.t, onclick: async () => { if (b.f && (await b.f()) === false) return; saiu = b.f || b.principal ? b.t : ''; d.close(); } })));
      d.onclose = () => { d.remove(); if (antes && document.contains(antes)) antes.focus(); ok(saiu); };
      document.body.append(d); d.showModal(); d.querySelector('h2').focus();
    });
  }

  let ficou = null; // a escolha anterior, se o sistema não avisou que ela foi cancelada
  /** → [File]. aceita: o accept do campo de arquivo. */
  function escolher({ titulo, aceita, varios }) {
    if (ficou) ficou([]);
    return new Promise((ok) => {
      const i = el('input', { type: 'file', accept: aceita, multiple: !!varios, 'aria-hidden': 'true', tabindex: '-1', style: 'position:fixed;left:-99px;width:1px;opacity:0' });
      const fim = (l) => { i.remove(); if (ficou === fim) ficou = null; ok(l); }; ficou = fim;
      i.onchange = () => fim(Array.from(i.files)); i.oncancel = () => fim([]);
      document.body.append(i);
      if (comToque()) i.click(); else janela(titulo, '', [{ t: 'Escolher', principal: true, f: () => i.click() }]).then((r) => { if (!r) fim([]); });
    });
  }

  function baixar(arquivo) { const u = URL.createObjectURL(arquivo), a = el('a', { href: u, download: arquivo.name }); document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 120000); }
  /** Manda ou guarda arquivos pela janela de compartilhar do sistema. → true se foi. */
  async function entregar(titulo, arquivos, texto) {
    const o = { files: arquivos }; if (texto) o.text = texto;
    const pode = !!(navigator.canShare && navigator.canShare({ files: arquivos })), mandar = async () => { try { await navigator.share(o); return true; } catch (e) { return false; } };
    if (pode && comToque()) { try { await navigator.share(o); return true; } catch (e) { if (e.name === 'AbortError') return false; } }
    let foi = false;
    await janela(titulo, (arquivos.length > 1 ? arquivos.length + ' arquivos prontos.' : arquivos[0].name + ' está pronto.') + (pode ? ' Em Mandar ou guardar, escolha uma conversa, Salvar em Arquivos ou, se for imagem, Salvar imagem.' : ''), [
      pode && { t: 'Mandar ou guardar', principal: true, f: async () => (foi = await mandar()) },
      { t: 'Baixar', principal: !pode, f: () => { arquivos.forEach(baixar); foi = true; } }
    ].filter(Boolean));
    return foi;
  }
  async function entregarTexto(t) {
    const copiar = () => navigator.clipboard.writeText(t).then(() => window.falar('Copiei. Cole na conversa.', true), () => window.falar('Não consegui copiar.', true));
    if (!navigator.share) return copiar();
    const mandar = () => navigator.share({ text: t }).then(() => true, (e) => e.name === 'AbortError');
    if (comToque() && (await mandar())) return;
    return janela('Texto pronto', '', [{ t: 'Mandar', principal: true, f: mandar }, { t: 'Copiar', f: copiar }]);
  }
  function abrirEndereco(u) {
    let url; try { url = new URL(u); } catch (e) { return; }
    if (!/^(https?|mailto|tel):$/.test(url.protocol)) return;
    const abrir = () => { const a = el('a', { href: url.href, target: '_blank', rel: 'noopener' }); document.body.append(a); a.click(); a.remove(); };
    if (comToque()) abrir(); else janela('Abrir no navegador', url.hostname, [{ t: 'Abrir', principal: true, f: abrir }]);
  }
  window.JANELA = { janela, escolher, entregar, entregarTexto, abrirEndereco, comToque, el };
})();
