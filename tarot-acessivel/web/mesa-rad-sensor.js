// Mesa radiônica (EXPERIMENTAL): as contas do sensor. Sem tela, sem sorteio e sem relógio próprio: o tempo é o das leituras,
// então a mesma gravação dá sempre a mesma resposta. Roda na página e no Node (ferramentas/testar_mesa_rad.js).
// Como tirar tudo: no começo de mesa-rad.js.
//
// ENTRADA (a mesma para qualquer caminho, A, B ou C): leituras [t, gx, gy, gz, ax, ay, az]
//   t em milissegundos; g do giroscópio, em rad/s; a do acelerômetro com a gravidade, em m/s². Eixos do Android:
//   X para a direita da tela, Y para o alto da tela, Z saindo da tela.
//
// FILTRAGEM, nesta ordem (todos os filtros usam o intervalo real entre as leituras):
//   1. Gravidade: passa-baixa de 0,4 Hz no acelerômetro. Diz onde é "para cima".
//   2. Desvio fixo do giroscópio e deriva: passa-alta de 0,15 Hz.
//   3. Tremor: duas passa-baixas seguidas de 3,5 Hz. O tremor da mão fica entre 8 e 12 Hz e cai para uns 10 por cento;
//      o vai e vem de propósito, entre 0,5 e 3 Hz, passa. O que sobra é a "banda do movimento".
//   4. À parte, duas passa-altas de 6 Hz medem só o tremor. Serve para dizer mão cansada, não para responder.
//   5. A banda do movimento é virada para os eixos da mão pela gravidade da calibração: tombar para a frente e para trás,
//      tombar de lado, e torcer (girar em volta da vertical).
//
// CALIBRAÇÃO: com a mão em repouso, mede o tamanho médio (RMS) do que sobra na banda do movimento, o do tremor e a gravidade.
//   Limite do movimento = o maior entre `piso` e `vezesTremor` x o repouso. Abaixo dele a mão conta como parada.
//
// CLASSIFICAÇÃO, a cada `passoMs`, sobre os últimos `janelaMs`:
//   parada       o movimento do último trecho não passa do limite
//   torcao       mais que `torcao` da energia está em volta da vertical
//   giro         a área que a inclinação varre: 1 num círculo, 0 numa reta. Passou de `circuloHorario` ou `circuloAnti`, é giro, e o sinal diz o lado
//   frente, lado a direção com mais energia, com até `graus` de folga em volta de cada eixo; no meio é diagonal
//   Um empurrão só não vale: é preciso ir e voltar `trocas` vezes, e a direção se manter por `firmeMs`.
(function (raiz) {
  'use strict';

  const FABRICA = {
    caminho: 'A',
    // Trocar de caminho é trocar a fonte das leituras (mesa-rad.js, FONTES). O resto não muda.
    caminhos: {
      A: { nome: 'Celular apoiado, mão leve', feito: true },
      // B provavelmente é fraco: movimento lento e constante quase não aparece no acelerômetro (que só sente arrancar e parar),
      // e o celular deitado que não gira também não mexe no giroscópio. Medir antes de investir.
      B: { nome: 'Celular deslizando na mesa', feito: false },
      C: { nome: 'Sensor leve separado', feito: false }
    },
    calibrar: { duracaoMs: 6000, descartaMs: 1000, maxMovimento: 0.12, minLeituras: 100, soltoTremor: 0.006 },
    filtro: { gravidadeHz: 0.4, altaHz: 0.15, baixaHz: 3.5, tremorHz: 6 },
    classificar: { janelaMs: 3000, curtoMs: 900, passoMs: 200, piso: 0.05, vezesTremor: 3, circuloHorario: 0.75, circuloAnti: 0.75, reta: 0.5, graus: 30, torcao: 0.6, clareza: 55, trocas: 3, firmeMs: 800 },
    qualidade: { buracoMs: 300, minHz: 25, graus: 35, solavanco: 4, solavancoMs: 700, forte: 4, cansaVezes: 2.2, cansaPiso: 0.05, cansaVaza: 0.15, cansaMs: 3000 },
    teste: { paradaMs: 8000, passoMs: 12000 },
    // antes de vibrar: antesMs fixos mais letraMs por letra falada, para o leitor de tela terminar
    espera: { antesMs: 2000, letraMs: 55 },
    vibracao: { duracao: 1 }, // multiplica os toques da vibração
    vibraMs: 600, // leituras desprezadas depois de cada vibração do próprio aparelho
    // PROVISÓRIO: o que cada movimento quer dizer ainda será decidido. Vazio = diz só o movimento.
    respostas: { frente: 'sim', lado: 'não', horario: '', antihorario: '' }
  };

  const DIRECOES = {
    parada: 'mão parada', frente: 'para a frente e para trás', lado: 'de um lado para o outro',
    horario: 'giro no sentido do relógio', antihorario: 'giro contra o relógio',
    diagonal: 'na diagonal', torcao: 'torção do pulso', solto: 'movimento sem padrão'
  };
  const RESPONDEM = ['frente', 'lado', 'horario', 'antihorario'];

  const QUALIDADE = {
    esperando: 'Esperando a primeira leitura.',
    comecou: 'Movimento percebido. Continue no mesmo ritmo.',
    parada: 'Sinal estável, mão parada.',
    bom: 'Sinal bom.',
    fraco: 'Sinal fraco: o movimento quase não passa do tremor. Mexa um pouco mais.',
    confuso: 'Sinal pouco claro: a direção não está definida.',
    forte: 'Movimento forte demais. Mexa mais leve.',
    solavanco: 'Solavanco: esta parte não conta.',
    cansada: 'Mão cansada: o tremor aumentou. Descanse e recalibre.',
    posicao: 'O celular mudou de posição. Volte à posição da calibração ou recalibre.',
    irregular: 'Leitura irregular: o sensor está falhando ou lento.'
  };

  const copia = (o) => JSON.parse(JSON.stringify(o));
  const ponto = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const tamanho = (a) => Math.sqrt(ponto(a, a));
  const cruz = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const vezes = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
  const menos = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
  const unitario = (a) => { const t = tamanho(a); return t > 1e-9 ? vezes(a, 1 / t) : [0, 0, 1]; };
  const angulo = (a, b) => Math.acos(Math.max(-1, Math.min(1, ponto(unitario(a), unitario(b))))) * 180 / Math.PI;

  /** Passa-baixa de primeira ordem em três eixos, com intervalo variável. */
  class Baixa {
    constructor(hz) { this.hz = hz; this.v = null; }
    passar(x, dt) {
      if (!this.v) { this.v = x.slice(); return this.v; }
      const a = 1 - Math.exp(-2 * Math.PI * this.hz * dt);
      this.v = this.v.map((v, i) => v + a * (x[i] - v));
      return this.v;
    }
  }
  class Alta { // o que sobra ao tirar a passa-baixa
    constructor(hz) { this.b = new Baixa(hz); }
    passar(x, dt) { return menos(x, this.b.passar(x, dt)); }
  }

  /** Uma leitura bruta vira { t, dt, mov, tremor, grav, linear }. Leitura repetida, fora de ordem ou quebrada devolve null. */
  class Filtro {
    constructor(cfg) {
      const f = cfg.filtro;
      this.buracoMs = cfg.qualidade.buracoMs;
      this.g = new Baixa(f.gravidadeHz); this.d = new Alta(f.altaHz);
      this.b1 = new Baixa(f.baixaHz); this.b2 = new Baixa(f.baixaHz);
      this.t1 = new Alta(f.tremorHz); this.t2 = new Alta(f.tremorHz);
      this.antes = null;
    }
    passar(l) {
      if (!Array.isArray(l) || l.length < 7 || !l.every(Number.isFinite)) return null;
      const t = l[0], intervalo = this.antes === null ? 10 : t - this.antes;
      if (intervalo <= 0) return null;
      this.antes = t;
      const dt = Math.min(intervalo, 100) / 1000;
      const w = [l[1], l[2], l[3]], a = [l[4], l[5], l[6]];
      const grav = this.g.passar(a, dt);
      const semDesvio = this.d.passar(w, dt);
      return { t, dt, buraco: intervalo > this.buracoMs, grav, linear: tamanho(menos(a, grav)),
        mov: this.b2.passar(this.b1.passar(semDesvio, dt), dt), tremor: this.t2.passar(this.t1.passar(w, dt), dt) };
    }
  }

  /** Eixos da mão, a partir da gravidade: em volta de `direita` tomba para a frente e para trás; em volta de `frente`, de lado. */
  function eixos(grav) {
    const cima = unitario(grav);
    let f = menos([0, 1, 0], vezes(cima, cima[1]));
    if (tamanho(f) < 0.5) f = menos([0, 0, -1], vezes(cima, -cima[2])); // celular em pé: a frente é o lado de trás dele
    const frente = unitario(f);
    return { cima, frente, direita: cruz(frente, cima) };
  }

  /** Recebe leituras até `pronto`. O resultado traz a base ou o motivo de não ter servido. */
  class Calibrador {
    constructor(cfg) { this.cfg = cfg; this.f = new Filtro(cfg); this.t0 = null; this.n = 0; this.mov = 0; this.tre = 0; this.grav = [0, 0, 0]; this.buracos = 0; this.pronto = false; this.resultado = null; }
    entrar(l) {
      if (this.pronto) return this.resultado;
      const x = this.f.passar(l);
      if (!x) return null;
      if (this.t0 === null) this.t0 = x.t;
      const passou = x.t - this.t0, c = this.cfg.calibrar;
      if (passou >= c.descartaMs) {
        this.n++; if (x.buraco) this.buracos++;
        this.mov += ponto(x.mov, x.mov); this.tre += ponto(x.tremor, x.tremor);
        this.grav = this.grav.map((v, i) => v + x.grav[i]);
      }
      if (passou >= c.duracaoMs) this.fechar();
      return this.resultado;
    }
    fechar() {
      const c = this.cfg.calibrar;
      this.pronto = true;
      if (this.n < c.minLeituras || this.buracos > 2) return (this.resultado = { ok: false, motivo: 'O sensor mandou poucas leituras. Feche outros aplicativos e calibre de novo.' });
      const grav = vezes(this.grav, 1 / this.n), mov = Math.sqrt(this.mov / this.n), tremor = Math.sqrt(this.tre / this.n);
      if (mov > c.maxMovimento) return (this.resultado = { ok: false, motivo: 'A mão se mexeu durante a calibração. Apoie o antebraço, espere a mão assentar e calibre de novo.' });
      return (this.resultado = { ok: true, base: { mov, tremor, grav }, solto: tremor < c.soltoTremor });
    }
  }

  const rms = (lista, chave) => Math.sqrt(lista.reduce((s, x) => s + x[chave], 0) / Math.max(1, lista.length));

  /** Direção e padrão de um trecho [{ f, l, c, dt }] (rad/s nos eixos da mão). Clareza de 0 a 100. */
  function classificar(j, cfg) {
    const c = cfg.classificar;
    let ff = 0, ll = 0, cc = 0, fl = 0;
    j.forEach((x) => { ff += x.f * x.f; ll += x.l * x.l; cc += x.c * x.c; fl += x.f * x.l; });
    const total = ff + ll + cc;
    if (!(total > 0)) return { direcao: 'parada', clareza: 0, trocas: 0 };
    const plano = (ff + ll) / total;
    // idas e voltas ao longo da direção com mais energia, com folga para o ruído não contar
    const rumo = 0.5 * Math.atan2(2 * fl, ff - ll), torceu = 1 - plano > c.torcao;
    const ao = j.map((x) => (torceu ? x.c : x.f * Math.cos(rumo) + x.l * Math.sin(rumo)));
    const folga = 0.4 * Math.sqrt(ao.reduce((s, v) => s + v * v, 0) / ao.length);
    let sinal = 0, trocas = 0;
    ao.forEach((v) => { const s = v > folga ? 1 : v < -folga ? -1 : 0; if (s && s !== sinal) { if (sinal) trocas++; sinal = s; } });
    if (torceu) return { direcao: 'torcao', clareza: Math.round(100 * (1 - plano)), trocas };
    // área varrida pela inclinação: não depende da velocidade do giro
    let tf = 0, tl = 0; const ang = j.map((x) => { tf += x.f * x.dt; tl += x.l * x.dt; return [tf, tl]; });
    const mf = ang.reduce((s, a) => s + a[0], 0) / ang.length, ml = ang.reduce((s, a) => s + a[1], 0) / ang.length;
    let area = 0, quad = 0;
    j.forEach((x, i) => { const a = ang[i][0] - mf, b = ang[i][1] - ml; area += x.l * a - x.f * b; quad += a * a + b * b; });
    const giro = area / Math.sqrt((ff + ll) * quad || 1); // positivo: contra o relógio, visto de cima
    if (Math.abs(giro) >= (giro > 0 ? c.circuloAnti : c.circuloHorario)) return { direcao: giro > 0 ? 'antihorario' : 'horario', clareza: Math.round(100 * Math.min(1, Math.abs(giro)) * plano), trocas };
    if (Math.abs(giro) > c.reta) return { direcao: 'solto', clareza: Math.round(100 * (1 - Math.abs(giro)) * plano), trocas };
    const graus = Math.abs(rumo) * 180 / Math.PI; // 0 = para a frente e para trás; 90 = de lado
    const direcao = graus <= c.graus ? 'frente' : graus >= 90 - c.graus ? 'lado' : 'diagonal';
    const fora = Math.min(graus, 90 - graus) / 45; // 0 em cima do eixo, 1 no meio do caminho
    const alongado = Math.sqrt((ff - ll) * (ff - ll) + 4 * fl * fl) / (ff + ll);
    return { direcao, clareza: Math.round(100 * alongado * plano * (1 - 0.5 * fora)), trocas };
  }

  /**
   * A interface única de leitura: new Leitor(cfg, base).entrar(leitura) devolve null ou, a cada `passoMs`,
   * { t, estado, direcao, clareza, qualidade, movimento, limite, resposta }. `resposta` só vem quando a direção se firma,
   * uma vez por movimento: { direcao, clareza }. Para responder de novo, pare a mão ou mude a direção.
   */
  class Leitor {
    constructor(cfg, base) {
      this.cfg = cfg; this.base = base; this.f = new Filtro(cfg); this.e = eixos(base.grav);
      this.limite = Math.max(cfg.classificar.piso, cfg.classificar.vezesTremor * base.mov);
      this.j = []; this.tr = []; this.t0 = null; this.ultimo = null; this.ignorarAte = -Infinity; this.solavancoAte = -Infinity;
      this.cansaDesde = null; this.firme = ''; this.firmeDesde = 0; this.dada = ''; this.buracoEm = -Infinity;
    }
    /** Despreza as leituras pelos próximos ms (o aparelho vibrou, ou alguém tocou na tela). */
    ignorar(ms) { this.pedidoIgnorar = ms; }
    /** Esquece o movimento em curso e a resposta já dada. A calibração fica. */
    recomecar() { this.j = []; this.firme = ''; this.dada = ''; }
    entrar(l) {
      const x = this.f.passar(l), q = this.cfg.qualidade, c = this.cfg.classificar;
      if (!x) return null;
      if (this.t0 === null) { this.t0 = x.t; this.ultimo = x.t; }
      if (this.pedidoIgnorar) { this.ignorarAte = x.t + this.pedidoIgnorar; this.pedidoIgnorar = 0; }
      if (x.buraco) { this.buracoEm = x.t; this.recomecar(); }
      if (x.linear > q.solavanco && x.t - this.t0 > 1000) { this.solavancoAte = x.t + q.solavancoMs; this.j = []; this.firme = ''; }
      // o primeiro meio segundo é o filtro assentando
      if (x.t >= this.ignorarAte && x.t >= this.solavancoAte && x.t - this.t0 > 500) {
        const f = ponto(x.mov, this.e.direita), lado = ponto(x.mov, this.e.frente), cima = ponto(x.mov, this.e.cima);
        this.j.push({ t: x.t, dt: x.dt, f, l: lado, c: cima, q: f * f + lado * lado + cima * cima });
        this.tr.push({ t: x.t, q: ponto(x.tremor, x.tremor) });
      }
      while (this.j.length && x.t - this.j[0].t > c.janelaMs) this.j.shift();
      while (this.tr.length && x.t - this.tr[0].t > 1000) this.tr.shift();
      if (x.t - this.ultimo < c.passoMs) return null;
      this.ultimo = x.t;
      return this.avaliar(x);
    }
    avaliar(x) {
      const q = this.cfg.qualidade, c = this.cfg.classificar;
      const curto = this.j.filter((a) => x.t - a.t <= c.curtoMs);
      const cheio = curto.length > 5 && curto[curto.length - 1].t - curto[0].t >= c.curtoMs * 0.6;
      const movimento = cheio ? rms(curto, 'q') : 0;
      const r = { t: x.t, estado: 'parada', direcao: 'parada', clareza: 0, movimento, limite: this.limite, tremor: rms(this.tr, 'q'), valido: cheio, qualidade: 'parada', resposta: null };
      if (movimento > this.limite) {
        r.estado = 'mexendo';
        Object.assign(r, classificar(this.j, this.cfg));
        const vale = RESPONDEM.includes(r.direcao) && r.clareza >= c.clareza && r.trocas >= c.trocas;
        const agora = vale ? r.direcao : '';
        if (agora !== this.firme) { this.firme = agora; this.firmeDesde = x.t; }
        if (agora && agora !== this.dada && x.t - this.firmeDesde >= c.firmeMs && movimento <= q.forte) { this.dada = agora; r.resposta = { direcao: agora, clareza: r.clareza }; }
        r.qualidade = movimento > q.forte ? 'forte' : vale ? 'bom' : r.trocas < c.trocas ? 'comecou' : 'confuso';
      } else {
        this.firme = ''; this.firmeDesde = x.t;
        if (cheio) { this.dada = ''; if (movimento > this.limite * 0.6) r.qualidade = 'fraco'; } else r.qualidade = 'esperando';
      }
      // o que atrapalha a leitura fala mais alto que o sinal
      const cansa = this.tr.length > 5 && r.tremor > Math.max(q.cansaPiso, q.cansaVezes * this.base.tremor) + q.cansaVaza * movimento;
      if (!cansa) this.cansaDesde = null; else if (this.cansaDesde === null) this.cansaDesde = x.t;
      if (this.cansaDesde !== null && x.t - this.cansaDesde >= q.cansaMs) r.qualidade = 'cansada';
      if (x.t < this.solavancoAte) r.qualidade = 'solavanco';
      if (angulo(x.grav, this.base.grav) > q.graus) { r.qualidade = 'posicao'; r.resposta = null; this.dada = ''; this.firme = ''; }
      if (x.t - this.buracoEm < 2000 || (this.tr.length && x.t - this.t0 > 2000 && x.t >= this.ignorarAte + 1000 && x.t >= this.solavancoAte + 1000 && this.tr.length < q.minHz)) r.qualidade = 'irregular';
      return r;
    }
  }

  // ------------------------------------------------------------ teste comparativo
  const PASSOS = [
    { pede: 'parada', texto: 'Mão parada.' },
    { pede: 'frente', texto: 'Balance para a frente e para trás.' },
    { pede: 'lado', texto: 'Balance de um lado para o outro.' },
    { pede: 'horario', texto: 'Gire em círculo, no sentido do relógio.' },
    { pede: 'antihorario', texto: 'Gire em círculo, contra o relógio.' }
  ];

  /** Um passo do teste. entrar(r) recebe o que o Leitor devolve; tempo contado da primeira leitura do passo. */
  class Medidor {
    constructor(cfg, passo) { this.cfg = cfg; this.passo = passo; this.t0 = null; this.n = 0; this.quietas = 0; this.maior = 0; this.falsas = 0; this.resposta = null; this.confusas = 0; this.pior = {}; this.pronto = false; }
    entrar(r) {
      if (this.pronto || !r) return;
      if (this.t0 === null) this.t0 = r.t;
      const passou = r.t - this.t0;
      if (r.valido) { this.n++; if (r.movimento <= r.limite) this.quietas++; this.maior = Math.max(this.maior, r.movimento / r.limite); }
      if (['fraco', 'confuso', 'forte', 'solavanco', 'cansada', 'posicao', 'irregular'].includes(r.qualidade)) this.pior[r.qualidade] = (this.pior[r.qualidade] || 0) + 1;
      if (r.resposta) {
        if (this.passo.pede === 'parada') this.falsas++;
        else this.resposta = { direcao: r.resposta.direcao, clareza: r.resposta.clareza, tempoMs: passou };
      }
      if (this.resposta || passou >= (this.passo.pede === 'parada' ? this.cfg.teste.paradaMs : this.cfg.teste.passoMs)) this.pronto = true;
    }
    resultado() {
      // menos de cinco avaliações (um segundo) é só a passagem de parada para movimento
      const aviso = Object.keys(this.pior).filter((k) => this.pior[k] >= 5).sort((a, b) => this.pior[b] - this.pior[a] || (a < b ? -1 : 1))[0] || '';
      if (this.passo.pede === 'parada') return { pede: 'parada', estabilidade: this.n ? Math.round(100 * this.quietas / this.n) : null, maior: Math.round(this.maior * 100), falsas: this.falsas, aviso };
      const d = this.resposta;
      return { pede: this.passo.pede, leu: d ? d.direcao : '', certo: !!d && d.direcao === this.passo.pede, tempoMs: d ? Math.round(d.tempoMs) : null, clareza: d ? d.clareza : null, aviso };
    }
  }

  const segundos = (ms) => (ms / 1000).toFixed(1).replace('.', ',') + ' segundos';
  /** Resultado do teste em texto simples. teste = { quando, caminho, base, limite, passos: [resultado()] }. */
  function textoDoTeste(teste, cfg) {
    const l = ['Mesa radiônica, teste do sensor', 'Data: ' + teste.quando, 'Caminho ' + teste.caminho + ': ' + cfg.caminhos[teste.caminho].nome];
    l.push('Repouso: ' + teste.base.mov.toFixed(3).replace('.', ',') + ' rad/s. Tremor: ' + teste.base.tremor.toFixed(3).replace('.', ',') + ' rad/s. Limite do movimento: ' + teste.limite.toFixed(3).replace('.', ',') + ' rad/s.');
    teste.passos.forEach((p) => {
      if (p.pede === 'parada') {
        l.push(p.estabilidade === null ? 'Mão parada: sem leitura que servisse.' : 'Mão parada: estabilidade de ' + p.estabilidade + ' por cento. Respostas falsas: ' + p.falsas + '. Pico: ' + p.maior + ' por cento do limite.');
      } else {
        const nome = DIRECOES[p.pede];
        l.push(nome.charAt(0).toUpperCase() + nome.slice(1) + ': ' + (p.leu ? (p.certo ? 'leitura certa' : 'leitura errada, saiu ' + DIRECOES[p.leu]) + ' em ' + segundos(p.tempoMs) + ', clareza de ' + p.clareza + ' por cento.' : 'sem resposta.'));
      }
      if (p.aviso) l.push('Aviso mais comum: ' + QUALIDADE[p.aviso]);
    });
    const mov = teste.passos.filter((p) => p.pede !== 'parada'), lidos = mov.filter((p) => p.leu);
    if (mov.length) l.push('Resumo: ' + mov.filter((p) => p.certo).length + ' de ' + mov.length + ' direções certas.' + (lidos.length ? ' Tempo médio: ' + segundos(lidos.reduce((s, p) => s + p.tempoMs, 0) / lidos.length) + '. Clareza média: ' + Math.round(lidos.reduce((s, p) => s + p.clareza, 0) / lidos.length) + ' por cento.' : ''));
    return l.join('\n');
  }

  const API = { FABRICA, DIRECOES, RESPONDEM, QUALIDADE, PASSOS, Filtro, Calibrador, Leitor, Medidor, classificar, eixos, copia, textoDoTeste };
  if (typeof module !== 'undefined' && module.exports) module.exports = API; else raiz.MesaRad = API;
})(this);
