// O que é só do iPhone, depois que a página inteira carregou: esconder o que não existe aqui, instalar, voz, sensor, cópia e serviços.
// Os textos já vêm trocados por montar.mjs (TalkBack por VoiceOver, galeria por Fotos).
(() => {
  'use strict';
  const J = JANELA, M = MOVIMENTO, ap = (k) => APARELHO.ler(k), el = J.el, daMaca = M.IOS || /Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1;
  const instalado = () => navigator.standalone === true || matchMedia('(display-mode: standalone)').matches;

  // ------------------------------------------------------------ o que não existe aqui sai das telas (continua na página, fora delas, porque os scripts mexem nele)
  const fora = el('div', { id: 'ip-fora', hidden: true }); document.body.append(fora);
  /** Tira o elemento e o que é dele: o rótulo, a explicação ligada a ele e a caixa de marcar inteira. */
  function tirar(...ids) {
    ids.forEach((id) => {
      const e = document.getElementById(id) || document.querySelector('[data-ir="' + id + '"]'); if (!e || fora.contains(e)) return;
      const r = e.closest('label.marca') || e; document.querySelectorAll('label[for="' + id + '"]').forEach((l) => fora.append(l));
      (e.getAttribute('aria-describedby') || '').split(' ').forEach((d) => { const x = d && document.getElementById(d); if (x) fora.append(x); });
      fora.append(r);
    });
  }
  const tituloFora = (tela, re) => document.querySelectorAll('#tela-' + tela + ' h3').forEach((h) => { if (re.test(h.textContent)) fora.append(h); });
  const topico = (re) => document.querySelectorAll('#tela-como > h3').forEach((h) => { if (!re.test(h.textContent)) return; const c = h.nextElementSibling; h.hidden = true; if (c && c.classList.contains('topico-corpo')) fora.append(c); fora.append(h); });

  tirar('b-remoto', 'b-diagnostico', 'bar-sincronizar', 'sp-titulo', 'sp-explica', 'sp-sincronizar', 'sp-copiar', 'sp-estado', 'bd-sozinha', 'bd-visivel', 'cf-mp-token', 'cf-mp-testar', 'cf-mp-obter', 'cf-cobranca-jeito', 'dbl-digital-caixa', 'cs-mandar');
  topico(/^O que mudou de lugar|^Fotografar sem ajuda/);
  document.querySelectorAll('option[value="mp"]').forEach((o) => o.remove()); if (CFG.cobrancaJeito === 'mp') { CFG.cobrancaJeito = 'pix'; salvarCfg(); }
  if (!navigator.vibrate) { tirar('cf-vibrar', 'cf-vibracao'); document.querySelectorAll('[data-ir="aj-sons"], #aj-sons-titulo').forEach((e) => { e.lastChild.textContent = 'Sons'; }); }
  const labAntes = PREPARAR['aj-lab']; PREPARAR['aj-lab'] = () => { labAntes(); ['vozKendra', 'atualiza'].concat(navigator.vibrate ? [] : 'vibraBotao').forEach((k) => { const c = document.getElementById('lab-' + k), d = document.getElementById('lab-' + k + '-d'); if (c) c.closest('label').remove(); if (d) d.remove(); }); };
  if (!ANIMA_SITE.pdf) { tirar('bd-pdf'); topico(/^Baralho em PDF/); $('ip-fora').append(...document.querySelectorAll('.ip-so-pdf')); }
  // sem endereço em Meus serviços, nada de loja, assistentes ou link
  if (!SERVIDOR_LOJA) { tirar('b-inicio-loja'); topico(/loja/i); }
  if (!SERVIDOR_CONECTOR) { tirar('cfg-b-assistentes', 'b-claude', 'b-muse', 'fc-buscar', 'cs-claude-buscar', 'cc-claude-buscar', 'cc-muse-buscar', 'cc-claude-tirar', 'cc-muse-tirar', 'cn-sem-claude-caixa', 'cc-ajuda', 'bd-claude', 'bd-claude-tirar', 'bd-muse-caixa'); tituloFora('baralho', /^Claude$/); topico(/Claude|Muse/); }
  if (!SERVIDOR_MESA) {
    tirar('m-link-caixa'); topico(/link|Chamada|Conversa por escrito/i);
    const p = el('p', { class: 'ajuda', texto: 'Para o consulente ver a mesa pelo navegador dele, é preciso um servidor seu, em Perfil e ajustes, Meus serviços.' }); document.getElementById('painel-consulente').append(p);
  }
  const semTela = (re) => { for (let i = BA_TELAS.length; i--;) if (re.test(BA_TELAS[i])) BA_TELAS.splice(i, 1); }; if (!SERVIDOR_LOJA) semTela(/^loja/); if (!SERVIDOR_CONECTOR) semTela(/^(claude|muse|aj-conector|cfg-assistentes)/); // a busca também não acha
  if (!SERVIDOR_CONECTOR) {
    // nas explicações, sai a frase que fala dos assistentes; o que a pessoa escreveu não é mexido
    $('pj-ajuda').textContent = 'O baralho, a tiragem e o tom que você mais usa.';
    const limpar = (r) => r.querySelectorAll('p.ajuda, #tela-como p, #tela-consultar p').forEach((p) => { if (p.children.length || !/Claude|Muse/.test(p.textContent)) return; p.textContent = p.textContent.split(/(?<=[.!?])\s+/).filter((f) => !/Claude|Muse/.test(f)).join(' '); });
    limpar(document); const irAntes = ir; ir = function (...a) { const r = irAntes.apply(this, a); limpar($('tela-' + telaAtual)); return r; };
  }
  if (!SERVIDOR_MESA) { tirar('am-som-chamada', 'am-som-entrou'); }

  // ------------------------------------------------------------ voz do Ânima (a do iPhone), para quem não usa o VoiceOver
  const vozes = () => speechSynthesis.getVoices().filter((v) => /^pt/i.test(v.lang)).sort((a, b) => (/BR/i.test(b.lang) ? 1 : 0) - (/BR/i.test(a.lang) ? 1 : 0) || a.name.localeCompare(b.name));
  function dizer(t, ja) {
    if (!window.speechSynthesis) return; if (ja) speechSynthesis.cancel();
    const f = new SpeechSynthesisUtterance(t), v = vozes().find((x) => x.name === ap('vozNome')) || vozes()[0]; f.lang = 'pt-BR'; if (v) f.voice = v; f.rate = (ap('vozVel') || 100) / 100; speechSynthesis.speak(f);
  }
  const falarAntes = window.falar; window.falar = (t, u) => { falarAntes(t, u); if (ap('voz')) dizer(String(t), u); };
  // o iPhone só deixa falar depois de um toque: o primeiro toque destrava
  document.addEventListener('click', () => { if (ap('voz') && window.speechSynthesis) speechSynthesis.speak(new SpeechSynthesisUtterance('')); }, { once: true, capture: true });
  document.addEventListener('visibilitychange', () => { if (document.hidden && window.speechSynthesis) speechSynthesis.cancel(); });

  // ------------------------------------------------------------ sensor de movimento: o pedido precisa de um toque
  let bSensor = null;
  window.SENSOR_SAIU = () => { if (bSensor) { bSensor.remove(); bSensor = null; } };
  window.SENSOR_PEDIR = async (falando) => {
    if (M.permissao() === 'sim') { SENSOR_SAIU(); return; }
    const r = await M.pedir();
    if (r === 'sim') { SENSOR_SAIU(); if (falando) falar('Sensor de movimento ligado.', true); if (telaAtual === 'embaralhar' && baralhoDoMonte && monte) $('emb-instrucao').textContent = instrucaoEmbaralhar(monte.ordem.length + ' cartas de ' + baralhoDoMonte.nome); return; }
    if (r === 'toque') { const h = document.querySelector('#tela-' + telaAtual + ' h2'); if (bSensor || !h) return; bSensor = el('button', { type: 'button', texto: 'Ligar o sensor de movimento', onclick: () => SENSOR_PEDIR(true) }); h.after(bSensor); return; }
    SENSOR_SAIU(); falar('O sensor de movimento não foi permitido. Dá para usar tudo pelos botões. Para o iPhone perguntar de novo, feche o Ânima por completo e abra outra vez.', true);
    if (telaAtual === 'embaralhar') $('emb-instrucao').textContent = 'Sem o sensor de movimento. Toque em Embaralhar sem mexer quantas vezes quiser e depois em Travar o monte.';
  };

  // ------------------------------------------------------------ pôr na tela de início
  let convite = null; window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); convite = e; mostrarInicio(); });
  async function instalar(primeira) {
    if (convite) { convite.prompt(); convite = null; return ''; }
    const passos = el('ol', {}, ...['Toque em Compartilhar, o quadrado com uma seta para cima, na barra do Safari. Se não aparecer, toque antes nos três pontos.', 'Role e toque em Adicionar à Tela de Início.', 'Toque em Adicionar. Depois, abra o Ânima pelo ícone novo.'].map((t) => el('li', { texto: t })));
    return J.janela('Pôr o Ânima na tela de início', 'Assim ele abre em tela cheia, sem internet, e o iPhone não apaga os seus dados por falta de uso. Faça isto antes de criar baralhos e fichas: o que é criado aqui no navegador não passa para o ícone.', primeira ? [{ t: 'Continuar no navegador', f: () => {} }] : [], passos);
  }

  // ------------------------------------------------------------ primeira vez
  const usar = (jeito, voz) => { APARELHO.por('jeito', jeito); APARELHO.por('voz', !!voz); window.leitorMudou(jeito !== 'vendo'); if (voz) dizer('Esta é a voz do Ânima.', true); };
  async function primeira() {
    if (daMaca && !instalado() && !ap('viuInstalar')) { APARELHO.por('viuInstalar', true); await instalar(true); }
    if (ap('jeito')) return;
    await J.janela('Como você vai usar o Ânima?', 'Dá para mudar depois, em Perfil e ajustes, Este iPhone.', [{ t: 'Vendo a tela', principal: true, f: () => usar('vendo') }, { t: 'Vendo a tela, com o Ânima falando', f: () => usar('vendo', true) }, { t: 'Com o VoiceOver', f: () => usar('leitor') }]);
    if (!ap('jeito')) usar('leitor');
    if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
  }

  // ------------------------------------------------------------ na tela inicial: instalar e cópia de segurança
  const bCopia = el('button', { type: 'button', id: 'ip-copia', 'data-icone': 'engrenagem', onclick: () => ir('aj-copia') }), bInst = el('button', { type: 'button', id: 'ip-instalar', 'data-icone': 'mais', texto: 'Pôr na tela de início', onclick: () => instalar() });
  $('b-config').after(bCopia, bInst);
  function mostrarInicio() {
    const t = Number(localStorage.getItem('anima.ultimaCopia')) || 0, dias = Math.floor((Date.now() - t) / 864e5), tem = historico.length > 0 || consulentes.length > 0 || BARALHOS.some((b) => !b.embutido);
    bCopia.hidden = !(tem && lembrarCopiaLigado() && (!t || dias >= 14)); bCopia.textContent = t ? 'Fazer cópia de segurança: a última foi há ' + dias + ' dias' : 'Fazer cópia de segurança: ainda não há nenhuma';
    bInst.hidden = instalado() || !(daMaca || convite); $('ip-instalar-2').hidden = bInst.hidden;
  }
  const inicioAntes = PREPARAR.inicio; PREPARAR.inicio = () => { inicioAntes(); mostrarInicio(); }; mostrarInicio();
  document.querySelector('#tela-aj-copia h2').after(el('p', { texto: 'Os dados ficam só neste aparelho. Se ele se perder ou o ícone do Ânima for apagado, só a cópia traz tudo de volta. Guarde em Arquivos, no iCloud, ou mande para você.' }));

  // ------------------------------------------------------------ telas próprias
  $('cfg-grupos').append(el('button', { type: 'button', 'data-icone': 'engrenagem', texto: 'Este iPhone: jeito de usar, voz e sensor de movimento', onclick: () => ir('ip-aparelho') }), el('button', { type: 'button', 'data-icone': 'link', texto: 'Meus serviços: link da mesa, loja e assistentes', onclick: () => ir('ip-servicos') }));
  BA_TELAS.push('ip-aparelho', 'ip-servicos');
  let cartas = null; window.addEventListener('ip-cartas', (e) => { cartas = e.detail; if (telaAtual === 'ip-aparelho') espaco(); });
  async function espaco() {
    const e = navigator.storage && navigator.storage.estimate ? await navigator.storage.estimate().catch(() => null) : null, sem = !navigator.serviceWorker || !navigator.serviceWorker.controller;
    $('ip-espaco').textContent = (sem ? 'Este navegador ainda não guardou o aplicativo: feche e abra de novo.' : !cartas ? 'O aplicativo já abre sem internet.' : cartas.cartas < 100 ? 'Baixando as cartas dos baralhos: ' + cartas.cartas + ' por cento.' : cartas.falhas ? 'Faltaram ' + cartas.falhas + ' arquivos das cartas. Eles vêm na próxima vez que abrir com internet.' : 'Tudo baixado: funciona sem internet.') + (e && e.usage ? ' Ocupa cerca de ' + Math.max(1, Math.round(e.usage / 1048576)) + ' megabytes.' : '');
  }
  const pcVel = () => valorFalado('ip-voz-vel', porCento);
  PREPARAR['ip-aparelho'] = () => {
    $('ip-jeito').value = ap('jeito') || 'leitor'; $('ip-voz').checked = !!ap('voz'); $('ip-voz-caixa').hidden = !ap('voz'); $('ip-voz-vel').value = ap('vozVel') || 100; pcVel();
    const s = $('ip-voz-nome'); s.replaceChildren(...(window.speechSynthesis ? vozes() : []).map((v) => el('option', { value: v.name, texto: v.name }))); if (!s.options.length) s.append(el('option', { value: '', texto: 'A do iPhone' })); if (ap('vozNome')) s.value = ap('vozNome');
    $('ip-sensor-estado').textContent = !M.existe() ? 'Não está disponível agora. Tudo funciona pelos botões.' : M.permissao() === 'sim' ? 'Ligado.' : 'O iPhone pergunta uma vez a cada abertura do Ânima.'; $('ip-sensor').hidden = !M.existe() || M.permissao() === 'sim'; espaco();
  };
  if (window.speechSynthesis && speechSynthesis.addEventListener) speechSynthesis.addEventListener('voiceschanged', () => { if (telaAtual === 'ip-aparelho') PREPARAR['ip-aparelho'](); });
  $('ip-jeito').onchange = () => { APARELHO.por('jeito', $('ip-jeito').value); window.leitorMudou(ap('jeito') !== 'vendo'); };
  $('ip-voz').onchange = () => { APARELHO.por('voz', $('ip-voz').checked); $('ip-voz-caixa').hidden = !ap('voz'); if (ap('voz')) dizer('Voz ligada.', true); else speechSynthesis.cancel(); };
  $('ip-voz-nome').onchange = () => { APARELHO.por('vozNome', $('ip-voz-nome').value); dizer('Esta é a voz do Ânima.', true); };
  $('ip-voz-vel').oninput = pcVel; $('ip-voz-vel').onchange = () => { APARELHO.por('vozVel', Number($('ip-voz-vel').value)); dizer('Nesta velocidade.', true); };
  $('ip-voz-ouvir').onclick = () => dizer('A carta é O Sol.', true);
  $('ip-sensor').onclick = async () => { await SENSOR_PEDIR(true); PREPARAR['ip-aparelho'](); if ($('ip-sensor').hidden) document.querySelector('#tela-ip-aparelho h2').focus(); };
  $('ip-instalar-2').onclick = () => instalar();

  const SERVICOS = ['mesa', 'loja', 'conector', 'turn'];
  PREPARAR['ip-servicos'] = () => { const s = ap('servicos') || window.SERVICOS_PADRAO; SERVICOS.forEach((k) => { $('ip-s-' + k).value = s[k] || ''; }); };
  $('ip-s-guardar').onclick = async () => {
    const s = {};
    for (const k of SERVICOS) { const c = $('ip-s-' + k), v = c.value.trim(); if (!v) continue; let u = null; try { u = new URL(v); } catch (e) { /* abaixo */ } if (!u || u.protocol !== 'https:' || u.search || u.hash || u.username) { falar('Este endereço não serve: ' + v + '. Ele precisa começar com https e não ter nada depois do caminho.', true); c.focus(); return; } s[k] = u.href.replace(/\/+$/, ''); }
    await APARELHO.por('servicos', s); falar('Guardado. Abrindo de novo.', true); setTimeout(() => A.recarregar(), 1200);
  };

  // ------------------------------------------------------------ onde o jeito do iPhone é outro
  $('cs-guardar').textContent = 'Fazer cópia de segurança';
  $('cf-colar').onclick = async () => { let t = ''; try { t = (await navigator.clipboard.readText()).trim(); } catch (e) { falar('O iPhone não deixou colar. Toque no campo da chave e cole por lá.', true); return; } if (!t) { falar('Não há nada copiado.', true); return; } CFG.chave = t; salvarCfg(); $('cf-chave').value = t; falar('Chave colada, com ' + t.length + ' letras.'); };
  $('cf-obter-chave').onclick = () => A.abrirNavegador('https://aistudio.google.com/apikey');
  const baixadaAntes = window.atualizacaoBaixada; window.atualizacaoBaixada = (ok, erro) => { if (!ok) { baixadaAntes(ok, erro); return; } $('at-estado').textContent = 'Baixado. O Ânima vai abrir de novo sozinho.'; falar('Baixado. O Ânima vai abrir de novo sozinho. Os seus dados continuam.', true); };
  // com uma janela aberta, os avisos escritos ficariam atrás dela
  if (daMaca) document.documentElement.classList.add('ip-maca');
  if (navigator.locks) setTimeout(() => navigator.locks.request('anima-aberto', { ifAvailable: true }, (l) => (l ? new Promise(() => {}) : falar('O Ânima já está aberto em outra aba. Feche uma das duas para não perder mudanças.', true))), 2500);
  setTimeout(primeira, instalado() || !daMaca ? 4600 : 600); // depois da abertura
})();
