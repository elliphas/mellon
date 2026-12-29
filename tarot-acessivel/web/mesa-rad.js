// Mesas radiônicas, EXPERIMENTAL. Este arquivo: a leitura do movimento e o teste comparativo, por dois caminhos:
// A, o celular apoiado na mão, com o sensor; D, o dedo na tela, numa área que o Android abre por cima da página (AreaDedo.java).
// As mesas, as cartas, a emissão e os atendimentos ficam em mesa-rad-mesas.js, que usa a leitura daqui por MesaRadMotor.
// O modelo e o formato do arquivo de uma mesa ficam explicados em mesa-rad-dados.js.
// Desligada de fábrica: liga em Perfil e ajustes, Computador, atualização e ajuda, Experimentos; aí aparece em Consultar. No computador não existe. Não usa o pêndulo sorteado de oraculos.js.
//
// PARA TIRAR TUDO:
//   1. Apague web/mesa-rad*.js, MesaRadionica.java, MesaArquivos.java e AreaDedo.java (app/src/main/java/br/tarotacessivel/app),
//      ferramentas/testar_mesa_rad.js, ferramentas/gerar_mesa_rad.js e a pasta ferramentas/mesa-rad-gravacoes.
//   2. Procure MESA-RAD: o bloco no fim de web/index.html, uma linha em MainActivity.java, duas em Baralhos.java (a que aceita os
//      nomes e a que entrega a mesa), quatro em Copia.java e as áreas em web/diagnostico.js. PacoteZip.java fica: é dos baralhos.
//   Nos aparelhos sobram mesa-rad.json e mesa-rad-pessoas (fora da cópia) e mesas-rad (as mesas, dentro da cópia, como os baralhos).
//   Nada da mesa vai para o localStorage nem para CFG: a loja, o conector, a ponte e a ligação com o computador não veem a mesa.
//   Só a ficha de uma pessoa nova é a ficha normal do Ânima.
//
// Usa de app.js: $, A, CFG, falar, ir, voltar, perguntar, PREPARAR, telaAtual. As contas ficam em mesa-rad-sensor.js.
(() => {
  if (A.pc) return;
  const M = MesaRad, copia = M.copia;
  // sem o aparelho por trás (navegador), nada de sensor inventado
  let memoria = '';
  const N = window.AndroidMesaRad || { falta: () => 'nenhum', ligar: () => 'nenhum', desligar: () => {}, ler: () => memoria, guardar: (j) => { memoria = j; return true; }, acesa: () => {} };

  // ------------------------------------------------------------ guardado: { ligada, caminho, ajustes: { 'classificar.piso': 0.05 }, testes: [{ caminho, texto, resumo }] }
  // e, de mesa-rad-mesas.js: atendimentos, fotos (de quem é cada foto), prontas (as de fábrica que já entraram: { miguel, tranca }), modelo (até a 1.81, a mesa em branco já foi criada), passo (da medida)
  const g = { ligada: false, caminho: 'A', ajustes: {}, testes: [], atendimentos: [], fotos: {}, prontas: {}, modelo: false, passo: 10 };
  try { const v = JSON.parse(N.ler() || '{}'); g.ligada = v.ligada === true; if ((M.FABRICA.caminhos[v.caminho] || {}).feito) g.caminho = v.caminho; if (v.ajustes && typeof v.ajustes === 'object') g.ajustes = v.ajustes; if (Array.isArray(v.testes)) g.testes = v.testes; if (Array.isArray(v.atendimentos)) g.atendimentos = v.atendimentos; if (v.fotos && typeof v.fotos === 'object') g.fotos = v.fotos; g.modelo = v.modelo === true; if (v.prontas && typeof v.prontas === 'object') g.prontas = v.prontas; if ([1, 5, 10].includes(v.passo)) g.passo = v.passo; } catch (e) { /* arquivo ruim: começa do zero */ }
  const gravar = () => { let foi = false; try { foi = N.guardar(JSON.stringify(g)); } catch (e) { /* cai no aviso */ } if (!foi) falar('Não consegui guardar. Pode faltar espaço no celular.', true); return foi; };

  // ------------------------------------------------------------ o que se ajusta na tela (o resto está em FABRICA)
  const CAMPOS = [
    { k: 'classificar.vezesTremor', nome: 'Quantas vezes o movimento precisa passar do tremor', de: 1.5, ate: 10 },
    { k: 'classificar.piso', nome: 'Menor movimento que conta, em graus por segundo', de: 1, ate: 30, fator: 180 / Math.PI, so: 'A' },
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
    { k: 'classificar.janelaMs', nome: 'Tempo de movimento que entra na leitura, em segundos', de: 2, ate: 8, fator: 0.001 },
    { k: 'dedo.piso', nome: 'Menor movimento do dedo que conta, em centímetros por segundo', de: 0.3, ate: 20, fator: 180 / Math.PI, so: 'D' },
    { k: 'dedo.limiteMs', nome: 'Tempo limite da área do dedo, em minutos', de: 1, ate: 10, fator: 1 / 60000, so: 'D' }
  ];
  const SIGNIFICADOS = ['', 'sim', 'não', 'talvez'];
  const ler = (o, k) => k.split('.').reduce((a, p) => a[p], o);
  const por = (o, k, v) => { const [a, b] = k.split('.'); o[a][b] = v; };
  const naTela = (c, v) => Math.round(v * (c.fator || 1) * 10) / 10;
  function config() {
    const cfg = copia(M.FABRICA);
    CAMPOS.forEach((c) => { const v = g.ajustes[c.k]; if (Number.isFinite(v) && naTela(c, v) >= c.de && naTela(c, v) <= c.ate) por(cfg, c.k, v); });
    M.RESPONDEM.forEach((d) => { const v = g.ajustes['respostas.' + d]; if (SIGNIFICADOS.includes(v)) cfg.respostas[d] = v; });
    cfg.caminho = g.caminho;
    return M.noCaminho(cfg);
  }
  const noDedo = () => cfg.caminho === 'D';

  // ------------------------------------------------------------ fontes: uma por caminho, todas com a mesma interface
  // { falta(), ligar(aoLer) -> '' ou motivo, desligar(), dizer?(texto, urgente) }. B e C entram aqui quando existirem.
  let contato = false, pontos = null;
  const FONTES = {
    A: {
      falta: () => N.falta(),
      ligar: (aoLer) => { window.mesaRadLeituras = (lista) => lista.forEach(aoLer); const e = N.ligar(); if (e) window.mesaRadLeituras = null; return e; },
      desligar: () => { window.mesaRadLeituras = null; N.desligar(); }
    },
    D: {
      falta: () => (N.dedoAbrir ? '' : 'area'),
      ligar: (aoLer) => {
        contato = false; pontos = new M.Dedo(cfg);
        window.mesaRadDedo = (lista) => lista.forEach((p) => { contato = !!p[3]; pontos.entrar(p).forEach(aoLer); });
        window.mesaRadDedoSaiu = (motivo) => { if (fonte !== FONTES.D) return; const era = teste; parar(); if (motivo === 'tempo' || motivo === 'erro') vibrar('erro'); mudarEstado(SAIU[motivo] + (era ? ' O teste foi cancelado, e nada foi guardado.' : '') + (base ? ' A calibração continua valendo.' : ''), true); };
        const e = N.dedoAbrir(cfg.dedo.limiteMs); if (e) FONTES.D.desligar(); return e;
      },
      desligar: () => { window.mesaRadDedo = null; window.mesaRadDedoSaiu = null; contato = false; N.dedoFechar(); fechouEm = Date.now(); },
      dizer: (t, u) => N.dedoDizer(t, !!u) // a página fica por trás da área, fora do alcance do leitor de tela
    }
  };
  const SAIU = { voltar: 'Área do dedo fechada pelo Voltar.', botao: 'Área do dedo fechada.', tempo: 'A área do dedo fechou sozinha, pelo tempo limite. Dá para mudar o tempo nos ajustes da leitura.', erro: 'Não consegui abrir a área do dedo neste aparelho. Use o outro caminho.' };
  const SEM = {
    giroscopio: 'Este celular não tem giroscópio, e o caminho A precisa dele.',
    acelerometro: 'Este celular não tem acelerômetro, e o caminho A precisa dele.',
    nenhum: 'Não achei sensor de movimento neste aparelho.',
    area: 'A leitura com o dedo só existe no aplicativo do celular.',
    recusado: 'O Android não liberou o sensor de movimento. Pode ser a economia de bateria ou o bloqueio de sensores nas configurações rápidas.'
  };
  const SAIDA_SEM = ' Sem ele, use o caminho do dedo na tela, um celular que tenha o sensor, ou um pêndulo físico fora do aplicativo. A leitura por sensor separado está prevista, mas ainda não existe. O resto do Ânima funciona igual.';

  // ------------------------------------------------------------ estado
  let cfg = config(), fonte = null, modo = 'nada'; // nada | calibrando | lendo | testando | mesa
  let base = null, leitor = null, tratar = null, retomar = null, teste = null, ultimaLeitura = 0, relogio = 0, vigia = 0;
  let quali = '', qualiDesde = 0, qualiDita = '', ditaEm = 0, fechouEm = 0;

  // onde a situação aparece e quem quer saber quando ela muda: a tela da leitura ou a do atendimento
  const MINHA = { estado: 'mr-estado', quali: 'mr-quali', mudou: null };
  let onde = MINHA;
  const dizer = (id, t) => { const e = $(id); if (e && e.textContent !== t) e.textContent = t; };
  /** Fala pela fonte, se ela tiver voz própria. Logo depois de a área fechar, espera o leitor de tela voltar para a página. */
  function diga(t, urgente) {
    if (fonte && fonte.dizer) { fonte.dizer(t, urgente); return; }
    const falta = 700 - (Date.now() - fechouEm); if (falta > 0) setTimeout(() => falar(t, urgente), falta); else falar(t, urgente);
  }
  const mudarEstado = (t, urgente) => { dizer(onde.estado, t); diga(t, urgente); };
  // cada vibração sai junto de um texto falado, e as leituras logo depois dela não contam
  const RITMO = { comeco: '0,60', fim: '0,60,120,60', resposta: '0,120', erro: '0,40,80,40,80,40' };
  function vibrar(qual) { if (CFG.vibrar) { try { if (A.vibrarRitmo) A.vibrarRitmo(RITMO[qual].split(',').map((n) => Math.round(n * cfg.vibracao.duracao)).join(',')); else A.vibrar(Math.round(80 * cfg.vibracao.duracao)); } catch (e) { /* sem vibrador */ } } if (leitor) leitor.ignorar(cfg.vibraMs); }
  const depois = (ms, fn) => { clearTimeout(relogio); relogio = setTimeout(fn, ms); };
  const tempoDaFala = (t, ms) => ms + t.length * cfg.espera.letraMs;

  function ligarFonte() {
    if (fonte) return true;
    const f = FONTES[cfg.caminho], erro = f ? f.ligar((l) => { ultimaLeitura = Date.now(); if (tratar) tratar(l); }) : 'nenhum';
    if (erro) { mudarEstado((SEM[erro] || SEM.recusado) + (erro === 'recusado' ? ' Libere e tente de novo.' : erro === 'area' ? '' : SAIDA_SEM), true); return false; }
    fonte = f; ultimaLeitura = Date.now();
    clearInterval(vigia);
    vigia = setInterval(() => { if (fonte && Date.now() - ultimaLeitura > 2500) { parar(); vibrar('erro'); mudarEstado((noDedo() ? 'A tela' : 'O sensor') + ' parou de mandar leituras. Toque de novo para tentar.', true); } }, 1000);
    return true;
  }
  /** Para o que estiver acontecendo e solta o sensor. A calibração e os testes guardados ficam. */
  function parar() {
    clearTimeout(relogio); clearInterval(vigia);
    if (fonte) { fonte.desligar(); fonte = null; }
    modo = 'nada'; tratar = null; retomar = null; teste = null; leitor = null; quali = ''; qualiDita = '';
    dizer(onde.quali, 'Leitura parada.');
    botoes();
  }
  function botoes() {
    if (onde.mudou) onde.mudou(modo);
    if (!$('mr-ler')) return;
    dizer('mr-calibrar', modo === 'calibrando' ? 'Cancelar a calibração' : base ? 'Recalibrar' : 'Calibrar');
    dizer('mr-ler', modo === 'lendo' ? 'Parar a leitura' : 'Começar a leitura');
    dizer('mr-testar', teste ? 'Cancelar o teste' : 'Começar o teste comparativo');
  }

  /** Segue quando a fonte está pronta: no dedo, só com ele apoiado há um instante. Sem dedo, chama de novo de tempos em tempos; o tempo limite da área encerra. */
  function quandoPronto(fn) {
    if (!noDedo()) { fn(); return; }
    let desde = 0, chamou = Date.now();
    const ver = () => {
      const t = Date.now(); if (!contato) desde = 0; else if (!desde) desde = t;
      if (desde && t - desde >= cfg.dedo.contatoMs) { fn(); return; }
      if (!contato && t - chamou >= cfg.dedo.chamaMs) { chamou = t; mudarEstado('Ainda não sinto o dedo. Apoie um dedo na área e deixe parado. Se não der, toque duas vezes e segure no segundo toque. Para sair, use o Voltar.'); }
      depois(100, ver);
    };
    ver();
  }

  // ------------------------------------------------------------ calibração. Falhar ou recalibrar não apaga nada.
  function calibrar(seguir) {
    if (!ligarFonte()) { parar(); return; }
    modo = 'calibrando'; tratar = null; leitor = null; retomar = seguir || null; botoes();
    dizer(onde.quali, 'Calibrando.');
    const t = (noDedo() ? 'Apoie a mão e deixe um dedo parado no meio da área, sem levantar.' : 'Apoie o cotovelo e o antebraço, deixe o celular baixo e a mão solta e parada.') + ' A calibração começa com uma vibração e leva ' + naTela(CAMPOS[6], cfg.calibrar.duracaoMs) + ' segundos.';
    mudarEstado(t);
    depois(tempoDaFala(t, cfg.espera.antesMs), () => quandoPronto(() => {
      vibrar('comeco'); mudarEstado(noDedo() ? 'Calibrando. Dedo parado.' : 'Calibrando. Mão parada.');
      depois(cfg.vibraMs, () => {
        const c = new M.Calibrador(cfg);
        tratar = (l) => { const r = c.entrar(l); if (r) { tratar = null; calibrou(r); } };
      });
    }));
  }
  function calibrou(r) {
    const seguir = retomar; retomar = null;
    if (r.ok) base = r.base;
    vibrar(r.ok ? 'fim' : 'erro');
    let t = r.ok
      ? 'Calibração pronta. Tremor ' + (noDedo() ? 'do dedo: ' : 'da mão: ') + (r.base.tremor * 180 / Math.PI).toFixed(1).replace('.', ',') + (noDedo() ? ' centímetros por segundo.' : ' graus por segundo.') + (r.solto ? ' Quase não há tremor: se o celular estiver largado na mesa, segure e recalibre.' : '')
      : r.motivo + (base ? ' A calibração anterior continua valendo.' : '');
    if (seguir && base) { mudarEstado(t); modo = 'calibrando'; depois(tempoDaFala(t, 500), seguir); return; }
    parar(); mudarEstado(t, !r.ok);
  }

  // ------------------------------------------------------------ o que a mesa pede à leitura (mesa-rad-mesas.js)
  /** Espera a fala, espera a mão, vibra e entrega cada leitura com a avaliação dela. Calibra antes, se faltar. */
  function conduzir(pedido, aoLer) {
    if (!base) { calibrar(() => conduzir(pedido, aoLer)); return; }
    if (!ligarFonte()) { parar(); return; }
    modo = 'mesa'; novoLeitor(); botoes();
    tratar = (l) => leitor.entrar(l); // os filtros assentam durante a fala
    const t = (noDedo() && !contato ? 'Apoie um dedo na área. ' : '') + pedido;
    mudarEstado(t);
    depois(tempoDaFala(t, cfg.espera.antesMs), () => quandoPronto(() => {
      vibrar('comeco'); leitor.recomecar();
      tratar = (l) => { const r = leitor.entrar(l); if (r) qualidade(r, true); aoLer(l, r); };
    }));
  }
  /** O movimento da mão põe `n` cartas em ordem (Embaralhador). seguir(ordem) quando a mão para. */
  function embaralhar(n, seguir) {
    const e = new MesaRadDados.Embaralhador(n); let chamou = 0;
    conduzir((noDedo() ? 'Deslize o dedo' : 'Mexa a mão de leve') + ' depois da vibração, do jeito que vier. Quando sentir que chega, pare.', (l, r) => {
      e.entrar(l, r);
      if (r && !chamou && e.movMs >= e.op.minMs) { chamou = 1; vibrar('resposta'); }
      if (e.pronto) { const o = e.ordem; parar(); vibrar('fim'); seguir(o); }
    });
  }
  const podeMedir = () => ['sim', 'não'].every((v) => Object.values(config().respostas).includes(v));
  /** Medida de 0 a 100 por perguntas de sim ou não. seguir(valor). */
  function medir(passo, seguir) {
    const m = new MesaRadDados.Medida(passo);
    const perguntarUma = (antes) => conduzir(antes + m.pergunta + ' Responda depois da vibração.', (l, r) => {
      if (!r || !r.resposta) return;
      const quer = cfg.respostas[r.resposta.direcao];
      if (quer !== 'sim' && quer !== 'não') { if (quer) { vibrar('resposta'); perguntarUma('Talvez. De novo: '); } return; }
      vibrar('resposta'); m.responder(quer === 'sim');
      if (m.pronta) { const v = m.valor; parar(); vibrar('fim'); seguir(v); return; }
      perguntarUma(maiuscula(quer) + '. ');
    });
    perguntarUma('');
  }
  window.MesaRadMotor = {
    g, gravar, copiar, embaralhar, medir, podeMedir, parar, diga, mudarEstado,
    N, noDedo: () => config().caminho === 'D', falta: () => { const f = FONTES[config().caminho].falta(); return f ? SEM[f] : ''; },
    /** A situação passa a aparecer noutra tela; sem argumento, volta para a daqui. */
    usar: (o) => { parar(); onde = o || MINHA; cfg = config(); }, esquecer: () => { base = null; },
    toque: (ritmo) => { if (CFG.vibrar) { try { const l = ritmo.map((n) => Math.round(n * cfg.vibracao.duracao)); if (A.vibrarRitmo) A.vibrarRitmo(l.join(',')); else A.vibrar(l[1]); } catch (e) { /* sem vibrador */ } } },
    recalibrar: () => { parar(); base = null; calibrar(); }, aoLigar: null, aoDesligar: null
  };

  // ------------------------------------------------------------ leitura livre
  function novoLeitor() { leitor = new M.Leitor(cfg, base); quali = ''; qualiDita = ''; ditaEm = Date.now(); }
  function lerAgora() {
    if (!base) { calibrar(lerAgora); return; }
    if (!ligarFonte()) { parar(); return; }
    modo = 'lendo'; novoLeitor(); botoes();
    dizer('mr-resposta', 'Nenhuma resposta ainda.');
    vibrar('comeco'); mudarEstado(noDedo() ? 'Lendo o movimento do dedo. ' + (contato ? 'Deslize sem levantar.' : 'Apoie um dedo na área, espere um instante e deslize sem levantar.') : 'Lendo o movimento da mão.');
    tratar = (l) => { const r = leitor.entrar(l); if (!r) return; qualidade(r, true); if (r.resposta) respondeu(r.resposta); };
  }
  const maiuscula = (t) => t.charAt(0).toUpperCase() + t.slice(1);
  function respondeu(r) {
    vibrar('resposta');
    const quer = cfg.respostas[r.direcao], nome = M.nomeDirecao(r.direcao, cfg.caminho);
    const t = maiuscula(quer ? quer + ', ' + nome : nome) + '. Clareza de ' + r.clareza + ' por cento.' + (noDedo() ? ' Velocidade de ' + (r.velocidade * 180 / Math.PI).toFixed(1).replace('.', ',') + ' centímetros por segundo.' : '');
    dizer('mr-resposta', 'Última resposta: ' + t); diga(t); ditaEm = Date.now();
  }
  /** O texto muda sempre; a fala só sai do que ajuda a corrigir, quando se mantém, e sem repetir. */
  function qualidade(r, completo) {
    const agora = Date.now();
    if (r.qualidade !== quali) { quali = r.qualidade; qualiDesde = agora; }
    if (agora - qualiDesde < 600) return;
    dizer(onde.quali, M.textoQualidade(quali, cfg.caminho));
    const falam = completo ? ['fraco', 'confuso', 'forte', 'cansada', 'posicao', 'irregular', 'semdedo'] : ['cansada', 'posicao', 'irregular', 'semdedo'];
    if (falam.includes(quali) ? quali !== qualiDita : quali === 'bom' && qualiDita) {
      if (agora - qualiDesde < 1500 || agora - ditaEm < 5000) return;
      qualiDita = quali === 'bom' ? '' : quali; ditaEm = agora; diga(M.textoQualidade(quali, cfg.caminho));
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
    const p = M.PASSOS[teste.i], pedido = noDedo() ? p.dedo : p.texto;
    modo = 'testando'; tratar = null; novoLeitor(); botoes();
    // o leitor já recebe as leituras durante a espera, para os filtros assentarem
    tratar = (l) => leitor.entrar(l);
    const t = 'Movimento ' + (teste.i + 1) + ' de ' + M.PASSOS.length + '. ' + (noDedo() && !contato ? 'Apoie um dedo na área. ' : '') + pedido + (p.pede === 'parada' ? ' Conta a partir da vibração.' : ' Comece quando vibrar e siga até a próxima instrução.');
    mudarEstado(t);
    depois(tempoDaFala(t, cfg.espera.antesMs), () => quandoPronto(() => {
      vibrar('comeco'); mudarEstado('Já. ' + pedido);
      leitor.recomecar();
      const m = new M.Medidor(cfg, p);
      tratar = (l) => {
        const r = leitor.entrar(l); if (!r) return;
        m.entrar(r); qualidade(r, false);
        if (m.pronto) { tratar = null; fimDoPasso(m.resultado()); }
      };
    }));
  }
  function fimDoPasso(r) {
    teste.passos.push(r); teste.i++;
    vibrar(r.leu || r.pede === 'parada' ? 'resposta' : 'erro');
    const t = r.pede === 'parada' ? 'Feito.' : r.leu ? 'Lido: ' + M.nomeDirecao(r.leu, cfg.caminho) + '.' : 'Sem resposta neste movimento.';
    mudarEstado(t);
    if (teste.i < M.PASSOS.length) { depois(tempoDaFala(t, 400), passo); return; }
    const texto = M.textoDoTeste({ quando: new Date().toLocaleString('pt-BR'), caminho: cfg.caminho, base, limite: leitor.limite, passos: teste.passos }, cfg), resumo = M.resumoDoTeste(teste.passos);
    parar(); vibrar('fim');
    g.testes.push({ caminho: cfg.caminho, texto, resumo }); g.testes = g.testes.slice(-20);
    const foi = gravar(); resultados();
    if (foi) mudarEstado('Teste pronto e guardado. O resultado está abaixo.');
    $('mr-res-titulo').focus();
  }
  function resultados() {
    const n = g.testes.length, u = g.testes[n - 1];
    $('mr-res').hidden = !n;
    if (!n) return;
    const linhas = (id, t) => $(id).replaceChildren(...t.split('\n').map((l) => { const p = document.createElement('p'); p.textContent = l; return p; })), lado = M.textoDaComparacao(g.testes, M.FABRICA);
    linhas('mr-texto', u.texto); $('mr-lado').hidden = !lado; if (lado) linhas('mr-lado-texto', lado);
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
  <h2 tabindex="-1">Leitura do movimento</h2>
  <p>Experimental. Aqui se escolhe o caminho, se testa e se ajusta a leitura que as mesas usam. Ela vem do movimento da sua mão ou do seu dedo, sem sorteio.</p>
  <h3>Caminho da leitura</h3>
  <label for="mr-caminho">Como ler o movimento</label>
  <select id="mr-caminho" aria-describedby="mr-caminhos"></select>
  <p class="ajuda" id="mr-caminhos"></p>
  <h3>Situação</h3>
  <p id="mr-estado"></p>
  <p id="mr-quali">Leitura parada.</p>
  <p id="mr-resposta">Nenhuma resposta ainda.</p>
  <div id="mr-painel">
    <h3>Leitura</h3>
    <div data-caminho="A"><p class="ajuda">Sente e apoie o cotovelo e o antebraço. Segure o celular baixo, com a mão leve, sem suspender. O que se lê é a inclinação do pulso.</p></div>
    <div data-caminho="D">
      <p class="ajuda">Ao calibrar, ler ou testar, abre uma área que toma quase toda a tela. Deixe o celular deitado na mesa, apoie a mão e um dedo só, espere vibrar e deslize de leve, sem levantar. Tirar o dedo conta como parar.</p>
      <p class="ajuda">Com o TalkBack ligado também funciona: apoie o dedo, espere ele dizer Área do dedo e só então mexa, sem levantar. Deslize rápido logo no começo é gesto do TalkBack, e a área não lê. Se o movimento não chegar, toque duas vezes, segure no segundo toque e deslize sem soltar.</p>
      <p class="ajuda">Para sair: Voltar, o botão Parar embaixo da área, ou espere o tempo limite. Nada do TalkBack é desligado.</p>
      <p class="ajuda">O dedo arrasta na tela, e isso pode prender o movimento fino. Faça o teste nos dois caminhos e compare.</p>
    </div>
    <button id="mr-calibrar"></button>
    <button id="mr-ler" class="principal"></button>
    <h3>Teste comparativo</h3>
    <p class="ajuda">São cinco instruções faladas, uns dois minutos. Mede a estabilidade com a mão parada, o tempo até a resposta e a clareza de cada direção. O tempo inclui a sua reação à vibração.</p>
    <button id="mr-testar"></button>
  </div>
  <div id="mr-res" hidden>
    <h3 id="mr-res-titulo" tabindex="-1">Resultado do último teste</h3>
    <div id="mr-texto" class="caixa"></div>
    <div id="mr-lado" hidden>
      <h3>Os caminhos, lado a lado</h3>
      <div id="mr-lado-texto" class="caixa"></div>
      <p class="ajuda">Vale o último teste de cada caminho.</p>
    </div>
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
      if (c.so && c.so !== g.caminho) return '';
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
      e.id = 'mr-s-' + r; l.htmlFor = e.id; l.textContent = maiuscula(M.nomeDirecao(r, g.caminho));
      SIGNIFICADOS.forEach((s) => { const o = document.createElement('option'); o.value = s; o.textContent = s ? maiuscula(s) : 'Dizer só o movimento'; e.appendChild(o); });
      e.value = atual.respostas[r];
      e.onchange = () => { g.ajustes['respostas.' + r] = e.value; if (gravar()) falar('Guardado.'); if (modo === 'nada') cfg = config(); };
      d.append(l, e); return d;
    }));
  }

  function montarTela() {
    if ($('tela-mesa-rad')) return;
    const s = document.createElement('section'); s.className = 'tela'; s.id = 'tela-mesa-rad'; s.hidden = true; s.innerHTML = TELA;
    const css = document.createElement('style'); css.textContent = '#tela-mesa-rad button, #tela-mesa-rad select, #tela-mesa-rad input { min-height: 4rem; } #mr-texto p, #mr-lado-texto p { margin: 0.5rem 0; } #mr-res-titulo:focus { outline: none; }'; s.appendChild(css);
    $('tela-aj-lab').after(s);
    if (window.MesaRadMotor.aoLigar) window.MesaRadMotor.aoLigar();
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
    let aberta = false; // ir() reescreve o hidden de todas as telas, também das que já estavam fechadas
    new MutationObserver(() => { if (!s.hidden) aberta = true; else if (aberta) { aberta = false; parar(); base = null; } }).observe(s, { attributes: true, attributeFilter: ['hidden'] });
    const c = M.FABRICA.caminhos;
    $('mr-caminho').replaceChildren(...Object.keys(c).filter((k) => c[k].feito).map((k) => { const o = document.createElement('option'); o.value = k; o.textContent = c[k].nome; return o; }));
    $('mr-caminho').onchange = () => { g.caminho = $('mr-caminho').value; base = null; const foi = gravar(); PREPARAR['mesa-rad'](); if (foi) falar(c[g.caminho].nome + '. ' + $('mr-estado').textContent); };
    PREPARAR['mesa-rad'] = () => {
      window.MesaRadMotor.usar();
      const falta = FONTES[cfg.caminho].falta();
      $('mr-painel').hidden = !!falta;
      dizer('mr-estado', falta ? SEM[falta] + (falta === 'area' ? '' : SAIDA_SEM) : noDedo() ? 'Área do dedo pronta para abrir. Falta calibrar.' : 'Giroscópio e acelerômetro prontos. Falta calibrar.');
      dizer('mr-resposta', falta ? '' : 'Nenhuma resposta ainda.');
      $('mr-caminho').value = g.caminho; s.querySelectorAll('[data-caminho]').forEach((e) => { e.hidden = e.dataset.caminho !== g.caminho; });
      dizer('mr-caminhos', 'Cada caminho tem calibração própria. Previstos, ainda não feitos: ' + Object.keys(c).filter((k) => !c[k].feito).map((k) => c[k].nome.toLowerCase()).join('; ') + '.');
      montarAjustes(); resultados();
    };
  }

  // ------------------------------------------------------------ Ajustes, Experimentos
  const caixa = document.createElement('div');
  caixa.innerHTML = '<label class="marca"><input type="checkbox" id="mr-liga" aria-describedby="mr-liga-d"> Mesas radiônicas (experimental)</label>' +
    '<p class="ajuda" id="mr-liga-d">Mesas com cartas, lidas pelo movimento da mão, com o giroscópio do celular, ou do dedo na tela. As mesas entram na cópia de segurança; os atendimentos e as fotos das pessoas, não. Pode sair numa versão futura.</p>' +
    '<button id="mr-abrir" hidden>Abrir as mesas radiônicas</button>';
  $('lab-lista').after(caixa);
  const bc = document.createElement('button'); bc.id = 'ct-mesas-rad'; bc.dataset.icone = 'mesa'; bc.hidden = true; bc.textContent = 'Mesas radiônicas: experimental'; bc.onclick = () => ir('mr-mesas'); $('b-combo').after(bc); // em Consultar
  const aplicar = () => { $('mr-liga').checked = g.ligada; $('mr-abrir').hidden = bc.hidden = !g.ligada; if (g.ligada) montarTela(); else { parar(); const t = $('tela-mesa-rad'); if (t) t.remove(); delete PREPARAR['mesa-rad']; if (window.MesaRadMotor.aoDesligar) window.MesaRadMotor.aoDesligar(); } };
  $('mr-liga').onchange = () => { g.ligada = $('mr-liga').checked; const foi = gravar(); aplicar(); if (foi) falar('Mesas radiônicas, ' + (g.ligada ? 'ligadas. O botão para abrir está logo abaixo e em Consultar.' : 'desligadas.')); };
  $('mr-abrir').onclick = () => ir('mr-mesas');
  aplicar();
})();
