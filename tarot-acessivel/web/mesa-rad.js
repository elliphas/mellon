// Mesa radiônica do Arcanjo Miguel, EXPERIMENTAL. Etapa 1: só o sensor (caminho A) e o teste comparativo.
// Desligada de fábrica: liga em Ajustes, Experimentos. No computador não existe. Não usa o pêndulo sorteado de oraculos.js.
//
// PARA TIRAR TUDO:
//   1. Apague web/mesa-rad.js, web/mesa-rad-sensor.js, app/src/main/java/br/tarotacessivel/app/MesaRadionica.java,
//      ferramentas/testar_mesa_rad.js, ferramentas/gerar_mesa_rad.js e a pasta ferramentas/mesa-rad-gravacoes.
//   2. Procure MESA-RAD: são três pontos de ligação, e cada um sai inteiro: o bloco no fim de web/index.html, uma linha em
//      MainActivity.java e a área em web/diagnostico.js.
//   Nos aparelhos sobra só o arquivo mesa-rad.json, fora da cópia de segurança. Nada é gravado no localStorage nem em CFG,
//   por isso a cópia, a loja, o conector, a ponte e a ligação com o computador não veem a mesa.
//
// Usa de app.js: $, A, CFG, falar, ir, voltar, perguntar, PREPARAR, telaAtual. As contas ficam em mesa-rad-sensor.js.
(() => {
  if (A.pc) return;
  const M = MesaRad, copia = M.copia;
  // sem o aparelho por trás (navegador), nada de sensor inventado
  let memoria = '';
  const N = window.AndroidMesaRad || { falta: () => 'nenhum', ligar: () => 'nenhum', desligar: () => {}, ler: () => memoria, guardar: (j) => { memoria = j; return true; } };

  // ------------------------------------------------------------ guardado: { ligada, ajustes: { 'classificar.piso': 0.05 }, testes: [{ caminho, texto }] }
  const g = { ligada: false, ajustes: {}, testes: [] };
  try { const v = JSON.parse(N.ler() || '{}'); g.ligada = v.ligada === true; if (v.ajustes && typeof v.ajustes === 'object') g.ajustes = v.ajustes; if (Array.isArray(v.testes)) g.testes = v.testes; } catch (e) { /* arquivo ruim: começa do zero */ }
  const gravar = () => { let foi = false; try { foi = N.guardar(JSON.stringify(g)); } catch (e) { /* cai no aviso */ } if (!foi) falar('Não consegui guardar. Pode faltar espaço no celular.', true); return foi; };

  // ------------------------------------------------------------ o que se ajusta na tela (o resto está em FABRICA)
  const CAMPOS = [
    { k: 'classificar.vezesTremor', nome: 'Quantas vezes o movimento precisa passar do tremor', de: 1.5, ate: 10 },
    { k: 'classificar.piso', nome: 'Menor movimento que conta, em graus por segundo', de: 1, ate: 30, fator: 180 / Math.PI },
    { k: 'classificar.clareza', nome: 'Clareza mínima para responder, em por cento', de: 30, ate: 95 },
    { k: 'classificar.graus', nome: 'Folga da direção, em graus', de: 10, ate: 44 },
    { k: 'classificar.firmeMs', nome: 'Tempo mantendo a direção antes de responder, em segundos', de: 0.2, ate: 4, fator: 0.001 },
    { k: 'calibrar.duracaoMs', nome: 'Duração da calibração, em segundos', de: 4, ate: 20, fator: 0.001 },
    { k: 'teste.passoMs', nome: 'Tempo máximo de cada movimento do teste, em segundos', de: 5, ate: 30, fator: 0.001 },
    { k: 'vibracao.duracao', nome: 'Duração da vibração, em por cento', de: 30, ate: 200, fator: 100 },
    { k: 'espera.antesMs', nome: 'Espera depois da instrução, antes de vibrar, em segundos', de: 0, ate: 8, fator: 0.001 },
    { k: 'espera.letraMs', nome: 'Tempo para o leitor de tela falar, por letra, em milissegundos', de: 0, ate: 90 },
    { k: 'classificar.circuloHorario', nome: 'Quanto o giro no sentido do relógio precisa ser redondo, em por cento', de: 35, ate: 95, fator: 100 },
    { k: 'classificar.circuloAnti', nome: 'Quanto o giro contra o relógio precisa ser redondo, em por cento', de: 35, ate: 95, fator: 100 },
    { k: 'classificar.janelaMs', nome: 'Tempo de movimento que entra na leitura, em segundos', de: 2, ate: 8, fator: 0.001 }
  ];
  const SIGNIFICADOS = ['', 'sim', 'não', 'talvez'];
  const ler = (o, k) => k.split('.').reduce((a, p) => a[p], o);
  const por = (o, k, v) => { const [a, b] = k.split('.'); o[a][b] = v; };
  const naTela = (c, v) => Math.round(v * (c.fator || 1) * 10) / 10;
  function config() {
    const cfg = copia(M.FABRICA);
    CAMPOS.forEach((c) => { const v = g.ajustes[c.k]; if (Number.isFinite(v) && naTela(c, v) >= c.de && naTela(c, v) <= c.ate) por(cfg, c.k, v); });
    M.RESPONDEM.forEach((d) => { const v = g.ajustes['respostas.' + d]; if (SIGNIFICADOS.includes(v)) cfg.respostas[d] = v; });
    return cfg;
  }

  // ------------------------------------------------------------ fontes: uma por caminho, todas com a mesma interface
  // { falta(), ligar(aoLer) -> '' ou motivo, desligar() }. B e C entram aqui quando existirem.
  const FONTES = {
    A: {
      falta: () => N.falta(),
      ligar: (aoLer) => { window.mesaRadLeituras = (lista) => lista.forEach(aoLer); const e = N.ligar(); if (e) window.mesaRadLeituras = null; return e; },
      desligar: () => { window.mesaRadLeituras = null; N.desligar(); }
    }
  };
  const SEM = {
    giroscopio: 'Este celular não tem giroscópio, e o caminho A precisa dele.',
    acelerometro: 'Este celular não tem acelerômetro, e o caminho A precisa dele.',
    nenhum: 'Não achei sensor de movimento neste aparelho.',
    recusado: 'O Android não liberou o sensor de movimento. Pode ser a economia de bateria ou o bloqueio de sensores nas configurações rápidas.'
  };
  const SAIDA_SEM = ' Sem ele, use um celular que tenha o sensor, ou um pêndulo físico fora do aplicativo. A leitura por sensor separado está prevista, mas ainda não existe. O resto do Ânima funciona igual.';

  // ------------------------------------------------------------ estado
  let cfg = config(), fonte = null, modo = 'nada'; // nada | calibrando | lendo | testando
  let base = null, leitor = null, tratar = null, retomar = null, teste = null, ultimaLeitura = 0, relogio = 0, vigia = 0;
  let quali = '', qualiDesde = 0, qualiDita = '', ditaEm = 0;

  const dizer = (id, t) => { const e = $(id); if (e && e.textContent !== t) e.textContent = t; };
  const mudarEstado = (t, urgente) => { dizer('mr-estado', t); falar(t, urgente); };
  // cada vibração sai junto de um texto falado, e as leituras logo depois dela não contam
  const RITMO = { comeco: '0,60', fim: '0,60,120,60', resposta: '0,120', erro: '0,40,80,40,80,40' };
  function vibrar(qual) { if (CFG.vibrar) { try { if (A.vibrarRitmo) A.vibrarRitmo(RITMO[qual].split(',').map((n) => Math.round(n * cfg.vibracao.duracao)).join(',')); else A.vibrar(Math.round(80 * cfg.vibracao.duracao)); } catch (e) { /* sem vibrador */ } } if (leitor) leitor.ignorar(cfg.vibraMs); }
  const depois = (ms, fn) => { clearTimeout(relogio); relogio = setTimeout(fn, ms); };
  const tempoDaFala = (t, ms) => ms + t.length * cfg.espera.letraMs;

  function ligarFonte() {
    if (fonte) return true;
    const f = FONTES[cfg.caminho], erro = f ? f.ligar((l) => { ultimaLeitura = Date.now(); if (tratar) tratar(l); }) : 'nenhum';
    if (erro) { mudarEstado((SEM[erro] || SEM.recusado) + (erro === 'recusado' ? ' Libere e tente de novo.' : SAIDA_SEM), true); return false; }
    fonte = f; ultimaLeitura = Date.now();
    clearInterval(vigia);
    vigia = setInterval(() => { if (fonte && Date.now() - ultimaLeitura > 2500) { parar(); vibrar('erro'); mudarEstado('O sensor parou de mandar leituras. Toque de novo para tentar.', true); } }, 1000);
    return true;
  }
  /** Para o que estiver acontecendo e solta o sensor. A calibração e os testes guardados ficam. */
  function parar() {
    clearTimeout(relogio); clearInterval(vigia);
    if (fonte) { fonte.desligar(); fonte = null; }
    modo = 'nada'; tratar = null; retomar = null; teste = null; leitor = null; quali = ''; qualiDita = '';
    dizer('mr-quali', 'Leitura parada.');
    botoes();
  }
  function botoes() {
    if (!$('mr-ler')) return;
    dizer('mr-calibrar', modo === 'calibrando' ? 'Cancelar a calibração' : base ? 'Recalibrar' : 'Calibrar');
    dizer('mr-ler', modo === 'lendo' ? 'Parar a leitura' : 'Começar a leitura');
    dizer('mr-testar', teste ? 'Cancelar o teste' : 'Começar o teste comparativo');
  }

  // ------------------------------------------------------------ calibração. Falhar ou recalibrar não apaga nada.
  function calibrar(seguir) {
    if (!ligarFonte()) { parar(); return; }
    modo = 'calibrando'; tratar = null; leitor = null; retomar = seguir || null; botoes();
    dizer('mr-quali', 'Calibrando.');
    const t = 'Apoie o cotovelo e o antebraço, deixe o celular baixo e a mão solta e parada. A calibração começa com uma vibração e leva ' + naTela(CAMPOS[6], cfg.calibrar.duracaoMs) + ' segundos.';
    mudarEstado(t);
    depois(tempoDaFala(t, cfg.espera.antesMs), () => {
      vibrar('comeco'); mudarEstado('Calibrando. Mão parada.');
      depois(cfg.vibraMs, () => {
        const c = new M.Calibrador(cfg);
        tratar = (l) => { const r = c.entrar(l); if (r) { tratar = null; calibrou(r); } };
      });
    });
  }
  function calibrou(r) {
    const seguir = retomar; retomar = null;
    if (r.ok) base = r.base;
    vibrar(r.ok ? 'fim' : 'erro');
    let t = r.ok
      ? 'Calibração pronta. Tremor da mão: ' + (r.base.tremor * 180 / Math.PI).toFixed(1).replace('.', ',') + ' graus por segundo.' + (r.solto ? ' Quase não há tremor: se o celular estiver largado na mesa, segure e recalibre.' : '')
      : r.motivo + (base ? ' A calibração anterior continua valendo.' : '');
    if (seguir && base) { mudarEstado(t); modo = 'calibrando'; depois(tempoDaFala(t, 500), seguir); return; }
    parar(); mudarEstado(t, !r.ok);
  }

  // ------------------------------------------------------------ leitura livre
  function novoLeitor() { leitor = new M.Leitor(cfg, base); quali = ''; qualiDita = ''; ditaEm = Date.now(); }
  function lerAgora() {
    if (!base) { calibrar(lerAgora); return; }
    if (!ligarFonte()) { parar(); return; }
    modo = 'lendo'; novoLeitor(); botoes();
    dizer('mr-resposta', 'Nenhuma resposta ainda.');
    vibrar('comeco'); mudarEstado('Lendo o movimento da mão.');
    tratar = (l) => { const r = leitor.entrar(l); if (!r) return; qualidade(r, true); if (r.resposta) respondeu(r.resposta); };
  }
  const maiuscula = (t) => t.charAt(0).toUpperCase() + t.slice(1);
  function respondeu(r) {
    vibrar('resposta');
    const quer = cfg.respostas[r.direcao], nome = M.DIRECOES[r.direcao];
    const t = maiuscula(quer ? quer + ', ' + nome : nome) + '. Clareza de ' + r.clareza + ' por cento.';
    dizer('mr-resposta', 'Última resposta: ' + t); falar(t); ditaEm = Date.now();
  }
  /** O texto muda sempre; a fala só sai do que ajuda a corrigir, quando se mantém, e sem repetir. */
  function qualidade(r, completo) {
    const agora = Date.now();
    if (r.qualidade !== quali) { quali = r.qualidade; qualiDesde = agora; }
    if (agora - qualiDesde < 600) return;
    dizer('mr-quali', M.QUALIDADE[quali]);
    const falam = completo ? ['fraco', 'confuso', 'forte', 'cansada', 'posicao', 'irregular'] : ['cansada', 'posicao', 'irregular'];
    if (falam.includes(quali) ? quali !== qualiDita : quali === 'bom' && qualiDita) {
      if (agora - qualiDesde < 1500 || agora - ditaEm < 5000) return;
      qualiDita = quali === 'bom' ? '' : quali; ditaEm = agora; falar(M.QUALIDADE[quali]);
    }
  }

  // ------------------------------------------------------------ teste comparativo
  function testar() {
    if (!base) { teste = { i: 0, passos: [] }; calibrar(testar); return; }
    if (!ligarFonte()) { parar(); return; }
    teste = teste || { i: 0, passos: [] };
    modo = 'testando'; botoes();
    passo();
  }
  function passo() {
    const p = M.PASSOS[teste.i];
    modo = 'testando'; tratar = null; novoLeitor(); botoes();
    // o leitor já recebe as leituras durante a espera, para os filtros assentarem
    tratar = (l) => leitor.entrar(l);
    const t = 'Movimento ' + (teste.i + 1) + ' de ' + M.PASSOS.length + '. ' + p.texto + (p.pede === 'parada' ? ' Conta a partir da vibração.' : ' Comece quando vibrar e siga até a próxima instrução.');
    mudarEstado(t);
    depois(tempoDaFala(t, cfg.espera.antesMs), () => {
      vibrar('comeco'); mudarEstado('Já. ' + p.texto);
      leitor.recomecar();
      const m = new M.Medidor(cfg, p);
      tratar = (l) => {
        const r = leitor.entrar(l); if (!r) return;
        m.entrar(r); qualidade(r, false);
        if (m.pronto) { tratar = null; fimDoPasso(m.resultado()); }
      };
    });
  }
  function fimDoPasso(r) {
    teste.passos.push(r); teste.i++;
    vibrar(r.leu || r.pede === 'parada' ? 'resposta' : 'erro');
    const t = r.pede === 'parada' ? 'Feito.' : r.leu ? 'Lido: ' + M.DIRECOES[r.leu] + '.' : 'Sem resposta neste movimento.';
    mudarEstado(t);
    if (teste.i < M.PASSOS.length) { depois(tempoDaFala(t, 400), passo); return; }
    const texto = M.textoDoTeste({ quando: new Date().toLocaleString('pt-BR'), caminho: cfg.caminho, base, limite: leitor.limite, passos: teste.passos }, cfg);
    parar(); vibrar('fim');
    g.testes.push({ caminho: cfg.caminho, texto }); g.testes = g.testes.slice(-20);
    const foi = gravar(); resultados();
    if (foi) mudarEstado('Teste pronto e guardado. O resultado está abaixo.');
    $('mr-res-titulo').focus();
  }
  function resultados() {
    const n = g.testes.length, u = g.testes[n - 1];
    $('mr-res').hidden = !n;
    if (!n) return;
    $('mr-texto').replaceChildren(...u.texto.split('\n').map((l) => { const p = document.createElement('p'); p.textContent = l; return p; }));
    dizer('mr-quantos', n === 1 ? 'Há 1 teste guardado neste aparelho.' : 'Há ' + n + ' testes guardados neste aparelho. O aplicativo guarda os 20 últimos.');
  }
  async function copiar(texto, feito) {
    let foi = false;
    try { foi = !!(A.copiarTexto && A.copiarTexto(texto)); if (!foi) { await navigator.clipboard.writeText(texto); foi = true; } } catch (e) { /* cai no aviso */ }
    falar(foi ? feito : 'Não consegui copiar. O texto está na tela.', !foi);
  }

  // o app saiu da frente com a leitura ligada
  window.mesaRadParou = () => { if (modo === 'nada') return; parar(); vibrar('erro'); mudarEstado('A leitura parou porque o aplicativo saiu da frente. Toque de novo para recomeçar. A calibração e os testes guardados continuam.', true); };

  // ------------------------------------------------------------ tela (só existe com a mesa ligada)
  const TELA = `
  <h2 tabindex="-1">Mesa do Arcanjo Miguel</h2>
  <p>Experimental. Por enquanto é só o teste do sensor: a leitura vem do movimento da sua mão, sem sorteio.</p>
  <h3>Situação</h3>
  <p id="mr-estado"></p>
  <p id="mr-quali">Leitura parada.</p>
  <p id="mr-resposta">Nenhuma resposta ainda.</p>
  <div id="mr-painel">
    <h3>Leitura</h3>
    <p class="ajuda">Sente e apoie o cotovelo e o antebraço. Segure o celular baixo, com a mão leve, sem suspender. O que se lê é a inclinação do pulso.</p>
    <button id="mr-calibrar"></button>
    <button id="mr-ler" class="principal"></button>
    <h3>Teste comparativo</h3>
    <p class="ajuda">São cinco instruções faladas, uns dois minutos. Mede a estabilidade com a mão parada, o tempo até a resposta e a clareza de cada direção. O tempo inclui a sua reação à vibração.</p>
    <p class="ajuda" id="mr-caminhos"></p>
    <button id="mr-testar"></button>
  </div>
  <div id="mr-res" hidden>
    <h3 id="mr-res-titulo" tabindex="-1">Resultado do último teste</h3>
    <div id="mr-texto" class="caixa"></div>
    <button id="mr-copiar">Copiar este resultado</button>
    <p id="mr-quantos"></p>
    <button id="mr-copiar-todos">Copiar todos os testes</button>
    <button id="mr-apagar" class="perigo">Apagar os testes</button>
  </div>
  <h3>Ajustes da leitura</h3>
  <p class="ajuda">Valem a partir da próxima leitura ou teste.</p>
  <div id="mr-campos"></div>
  <p class="ajuda">O que cada movimento quer dizer é provisório.</p>
  <div id="mr-significados"></div>
  <button id="mr-fabrica">Voltar aos valores de fábrica</button>
  <button class="voltar">Voltar</button>`;

  function montarAjustes() {
    cfg = modo === 'nada' ? config() : cfg;
    const atual = config();
    $('mr-campos').replaceChildren(...CAMPOS.map((c, i) => {
      const d = document.createElement('div'), l = document.createElement('label'), e = document.createElement('input');
      e.id = 'mr-c' + i; l.htmlFor = e.id; l.textContent = c.nome;
      e.type = 'number'; e.step = 'any'; e.min = c.de; e.max = c.ate; e.value = naTela(c, ler(atual, c.k));
      e.onchange = () => {
        const v = parseFloat(e.value);
        if (!(v >= c.de && v <= c.ate)) { e.value = naTela(c, ler(config(), c.k)); falar('Use de ' + String(c.de).replace('.', ',') + ' a ' + c.ate + '. Voltei para ' + e.value.replace('.', ',') + '.', true); return; }
        g.ajustes[c.k] = v / (c.fator || 1); if (gravar()) falar('Guardado.');
        if (modo === 'nada') cfg = config();
      };
      d.append(l, e); return d;
    }));
    $('mr-significados').replaceChildren(...M.RESPONDEM.map((r) => {
      const d = document.createElement('div'), l = document.createElement('label'), e = document.createElement('select');
      e.id = 'mr-s-' + r; l.htmlFor = e.id; l.textContent = maiuscula(M.DIRECOES[r]);
      SIGNIFICADOS.forEach((s) => { const o = document.createElement('option'); o.value = s; o.textContent = s ? maiuscula(s) : 'Dizer só o movimento'; e.appendChild(o); });
      e.value = atual.respostas[r];
      e.onchange = () => { g.ajustes['respostas.' + r] = e.value; if (gravar()) falar('Guardado.'); if (modo === 'nada') cfg = config(); };
      d.append(l, e); return d;
    }));
  }

  function montarTela() {
    if ($('tela-mesa-rad')) return;
    const s = document.createElement('section'); s.className = 'tela'; s.id = 'tela-mesa-rad'; s.hidden = true; s.innerHTML = TELA;
    const css = document.createElement('style'); css.textContent = '#tela-mesa-rad button, #tela-mesa-rad select, #tela-mesa-rad input { min-height: 4rem; } #mr-texto p { margin: 0.5rem 0; } #mr-res-titulo:focus { outline: none; }'; s.appendChild(css);
    $('tela-aj-lab').after(s);
    s.querySelector('.voltar').onclick = voltar;
    $('mr-calibrar').onclick = () => {
      if (modo === 'calibrando') { parar(); mudarEstado(base ? 'Calibração cancelada. A anterior continua valendo.' : 'Calibração cancelada.'); return; }
      calibrar(modo === 'lendo' ? lerAgora : modo === 'testando' ? passo : null); // no meio do teste, repete só o movimento atual
    };
    $('mr-ler').onclick = () => { const era = modo; parar(); if (era === 'lendo') mudarEstado('Leitura parada.'); else lerAgora(); };
    $('mr-testar').onclick = () => { const era = teste; parar(); if (era) mudarEstado('Teste cancelado. Nada foi guardado.'); else testar(); };
    $('mr-copiar').onclick = () => copiar(g.testes[g.testes.length - 1].texto, 'Resultado copiado.');
    $('mr-copiar-todos').onclick = () => copiar(g.testes.map((t) => t.texto).join('\n\n'), 'Testes copiados.');
    $('mr-apagar').onclick = async () => {
      if (!await perguntar('Apagar todos os testes guardados?', { sim: 'Apagar', nao: 'Cancelar' })) { $('mr-apagar').focus(); return; }
      g.testes = []; if (gravar()) falar('Testes apagados.'); resultados(); $('mr-testar').focus();
    };
    $('mr-fabrica').onclick = () => { g.ajustes = {}; if (gravar()) falar('Valores de fábrica de volta.'); montarAjustes(); };
    // saiu da tela por qualquer caminho: solta o sensor. Cada visita à tela é uma sessão, com calibração própria.
    new MutationObserver(() => { if (s.hidden) { parar(); base = null; } }).observe(s, { attributes: true, attributeFilter: ['hidden'] });
    PREPARAR['mesa-rad'] = () => {
      cfg = config();
      const falta = FONTES[cfg.caminho].falta();
      $('mr-painel').hidden = !!falta;
      dizer('mr-estado', falta ? SEM[falta] + SAIDA_SEM : 'Giroscópio e acelerômetro prontos. Falta calibrar.');
      dizer('mr-resposta', falta ? '' : 'Nenhuma resposta ainda.');
      const c = cfg.caminhos;
      dizer('mr-caminhos', 'Caminho em teste: ' + cfg.caminho + ', ' + c[cfg.caminho].nome.toLowerCase() + '. Previstos, ainda não feitos: ' + Object.keys(c).filter((k) => !c[k].feito).map((k) => k + ', ' + c[k].nome.toLowerCase()).join('; ') + '.');
      parar(); montarAjustes(); resultados();
    };
  }

  // ------------------------------------------------------------ Ajustes, Experimentos
  const caixa = document.createElement('div');
  caixa.innerHTML = '<label class="marca"><input type="checkbox" id="mr-liga" aria-describedby="mr-liga-d"> Mesa do Arcanjo Miguel (experimental)</label>' +
    '<p class="ajuda" id="mr-liga-d">Teste do pêndulo pelo movimento da mão, com o giroscópio do celular. Nada é sorteado. Não entra na cópia de segurança e pode sair numa versão futura.</p>' +
    '<button id="mr-abrir" hidden>Abrir a mesa do Arcanjo Miguel</button>';
  $('lab-lista').after(caixa);
  const aplicar = () => { $('mr-liga').checked = g.ligada; $('mr-abrir').hidden = !g.ligada; if (g.ligada) montarTela(); else { parar(); const t = $('tela-mesa-rad'); if (t) t.remove(); delete PREPARAR['mesa-rad']; } };
  $('mr-liga').onchange = () => { g.ligada = $('mr-liga').checked; const foi = gravar(); aplicar(); if (foi) falar('Mesa do Arcanjo Miguel, ' + (g.ligada ? 'ligada. O botão para abrir está logo abaixo.' : 'desligada.')); };
  $('mr-abrir').onclick = () => ir('mesa-rad');
  aplicar();
})();
