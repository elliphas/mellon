// O sensor de movimento no navegador (devicemotion): as mesmas contas e os mesmos avisos do Sacudir.java, no lugar dele.
// O iPhone só deixa ler o movimento depois de um toque e de Permitir, a cada vez que o app abre: pedir() cuida disso.
// Os eixos saem no padrão do Android (com a tela para cima, z vale 9,8); no iPhone o sinal vem trocado.
(() => {
  'use strict';
  const DM = window.DeviceMotionEvent, IOS = !!(DM && DM.requestPermission) || /iPhone|iPad|iPod/.test(navigator.userAgent);
  const chamar = (nome, ...a) => { const f = window[nome]; if (typeof f === 'function') { try { f(...a); } catch (e) { console.error(nome, e); } } };
  let permissao = DM && DM.requestPermission ? 'falta' : 'sim', chegou = false, ouvindo = false; // falta | sim | nao
  const ouvintes = new Set(); // cada um recebe {t, x, y, z (com gravidade), lx, ly, lz (sem), gx, gy, gz (rad/s)}

  const existe = () => !!DM && permissao !== 'nao' && (chegou || matchMedia('(pointer: coarse)').matches);
  /** Precisa estar dentro de um toque. Devolve 'sim', 'nao' ou 'toque' (o iPhone quer um toque antes). */
  async function pedir() {
    if (permissao === 'sim') return 'sim';
    if (!DM) return 'nao';
    try { permissao = (await DM.requestPermission()) === 'granted' ? 'sim' : 'nao'; } catch (e) { return 'toque'; }
    if (permissao === 'sim') ligarEvento();
    return permissao;
  }
  const RAD = Math.PI / 180, sinal = IOS ? -1 : 1;
  let gx = 0, gy = 0, gz = 9.81;
  function leitura(e) {
    const a = e.accelerationIncludingGravity; if (!a || a.x === null) return; chegou = true;
    const x = sinal * a.x, y = sinal * a.y, z = sinal * a.z, l = e.acceleration, r = e.rotationRate || {};
    gx = 0.85 * gx + 0.15 * x; gy = 0.85 * gy + 0.15 * y; gz = 0.85 * gz + 0.15 * z;
    const tem = l && l.x !== null, o = { t: performance.now(), x, y, z, gravx: gx, gravy: gy, gravz: gz, lx: tem ? sinal * l.x : x - gx, ly: tem ? sinal * l.y : y - gy, lz: tem ? sinal * l.z : z - gz, gx: (r.alpha || 0) * RAD, gy: (r.beta || 0) * RAD, gz: (r.gamma || 0) * RAD };
    ouvintes.forEach((f) => f(o));
  }
  function ligarEvento() {
    const quer = ouvintes.size > 0 && permissao === 'sim' && !document.hidden;
    if (quer && !ouvindo) { window.addEventListener('devicemotion', leitura); ouvindo = true; } else if (!quer && ouvindo) { window.removeEventListener('devicemotion', leitura); ouvindo = false; }
  }
  document.addEventListener('visibilitychange', ligarEvento);
  const ligar = (f) => { ouvintes.add(f); ligarEvento(); }, desligar = (f) => { ouvintes.delete(f); ligarEvento(); };

  // ------------------------------------------------------------ gestos (Sacudir.java, com os mesmos números)
  let c = null, s = null;
  const lim = (v, p) => Math.max(5, Math.min(100, Number(v) || p)), u = (v) => v / 100;
  function configurar(json) {
    let j; try { j = JSON.parse(json); } catch (e) { return; }
    c = { mesa: j.modo === 'mesa', embaralhar: j.embaralhar || 'lado', cortar: j.cortar || 'batidas2', tirar: j.tirar || 'virar', trocar: j.trocar || 'nenhum', sEmbaralhar: lim(j.sEmbaralhar, 50), sCortar: lim(j.sCortar, 50), sTirar: lim(j.sTirar, 50), sTrocar: lim(j.sTrocar, 50) };
    if (c.trocar === c.tirar || (c.trocar.startsWith('batidas') && c.tirar.startsWith('batidas'))) c.trocar = 'nenhum';
    const t = performance.now();
    s = { ant: null, sinal: 0, pico: 0, ida: 0, envio: 0, mov: 0, mexendo: false, batidas: 0, batidaZ: 0, calmo: t, gesto: -9999, brucos: false, brucosDesde: 0, cimaDesde: 0, ang: 0, giroUlt: 0, giroIni: 0, giroFoi: false, giroVirou: false, pitch: NaN, inclinado: false, inclinouEm: 0, calmoPux: t, puxEm: 0, puxPico: 0 };
    ligar(gestos);
  }
  function parar() { desligar(gestos); }
  function gestos(o) {
    if (c.mesa) {
      if (c.tirar === 'puxao') puxao(o, c.sTirar); else if (c.trocar === 'puxao') puxao(o, c.sTrocar);
      idaEVolta(maior(o), o.t);
      [[c.tirar, c.sTirar], [c.trocar, c.sTrocar]].forEach(([g, n]) => { if (g === 'virar') virar(o, n); if (g === 'inclinar') inclinar(o, n); if (g.startsWith('batidas')) batidas(o, g === 'batidas3' ? 3 : 2, n); });
    } else {
      if (c.embaralhar === 'lado') idaEVolta(Math.abs(o.lx) >= Math.abs(o.ly) ? o.lx : o.ly, o.t); else if (c.embaralhar === 'qualquer') idaEVolta(maior(o), o.t);
      if (c.cortar === 'inclinar') inclinar(o, c.sCortar);
      if (c.cortar.startsWith('batidas')) batidas(o, c.cortar === 'batidas3' ? 3 : 2, c.sCortar);
    }
    girou(o); s.ant = o;
  }
  const maior = (o) => { let m = o.lx; if (Math.abs(o.ly) > Math.abs(m)) m = o.ly; if (Math.abs(o.lz) > Math.abs(m)) m = o.lz; return m; };
  const limiar = () => 10 * Math.pow(0.25, u(c.sEmbaralhar));
  function idaEVolta(v, t) {
    const L = limiar(), f = Math.abs(v);
    if (f >= L * 0.5) s.mov = t;
    if (f >= L) {
      const q = v > 0 ? 1 : -1;
      if (q !== s.sinal) {
        const inter = s.ida === 0 ? 400 : t - s.ida;
        if (s.sinal !== 0 && inter >= 70 && t - s.envio >= 70) { s.envio = t; s.mexendo = true; chamar('sacudida', Math.round(Math.max(s.pico, f) * 50 / L) / 10, Math.min(1500, Math.round(inter))); }
        s.sinal = q; s.pico = f; s.ida = t;
      } else if (f > s.pico) s.pico = f;
    }
    if (s.mexendo && t - s.mov > 500) { s.mexendo = false; s.sinal = 0; s.pico = 0; s.ida = 0; chamar('parouDeMexer'); }
  }
  function gesto(g) {
    const t = performance.now(); if (c.mesa && t - s.gesto < 1500) return; s.gesto = t;
    if (!c.mesa) { chamar('batidinhas'); return; }
    s.batidas = 0; s.giroFoi = false; s.ang = 0; s.puxEm = 0; s.inclinado = false;
    if (g === c.tirar) chamar('virouCarta'); else if (g === c.trocar) chamar('trocouBaralho');
  }
  function batidas(o, n, sens) {
    if (!s.ant) return;
    const L = 6 * Math.pow(0.3, u(sens)), dz = Math.abs(o.z - s.ant.z), dxy = Math.max(Math.abs(o.x - s.ant.x), Math.abs(o.y - s.ant.y)), q = Math.max(L * 0.35, 1.15), t = o.t;
    if (dz < q && dxy < q && !s.calmo) s.calmo = t;
    if (!(dz >= L && dz > dxy * 1.6)) { if ((dz >= q || dxy >= q) && t - s.batidaZ > 80) s.calmo = 0; return; }
    if (t - s.batidaZ < 90) return;
    const antes = s.batidaZ; s.batidaZ = t;
    if (s.mexendo || t - s.gesto < 1200) { s.batidas = 0; return; }
    if (s.batidas === 0 || t - antes > 600) { s.batidas = s.calmo && t - s.calmo >= 250 ? 1 : 0; return; }
    if (t - antes < 110) return;
    if (++s.batidas >= n) { s.batidas = 0; gesto('batidas' + n); }
  }
  function virar(o, sens) {
    const t = o.t;
    if (!s.brucos) {
      if (o.gravz < -(9 - 5 * u(sens))) { if (!s.brucosDesde) s.brucosDesde = t; if (t - s.brucosDesde >= 180 && t - s.gesto > 900) { s.brucos = true; s.cimaDesde = 0; chamar('virouParaBaixo'); } } else s.brucosDesde = 0;
      return;
    }
    if (o.gravz > 3) { if (!s.cimaDesde) s.cimaDesde = t; if (t - s.cimaDesde >= 150) { s.brucos = false; s.brucosDesde = 0; gesto('virar'); } } else s.cimaDesde = 0;
  }
  function inclinar(o, sens) {
    const p = Math.atan2(o.gravy, o.gravz) / RAD, t = o.t;
    if (!s.inclinado) {
      if (Number.isNaN(s.pitch)) s.pitch = p;
      const d = Math.abs(p - s.pitch);
      if (d >= 65 - 40 * u(sens) && t - s.gesto > 1000) { s.inclinado = true; s.inclinouEm = t; } else if (d < 12 && Math.abs(o.lx) + Math.abs(o.ly) + Math.abs(o.lz) < 1.5) s.pitch = s.pitch * 0.95 + p * 0.05;
      return;
    }
    if (Math.abs(p - s.pitch) < 15) { s.inclinado = false; if (t - s.inclinouEm <= 1500) gesto('inclinar'); } else if (t - s.inclinouEm > 2500) { s.inclinado = false; s.pitch = p; }
  }
  function girou(o) {
    const w = Math.abs(o.gy) >= Math.abs(o.gz) ? o.gy : o.gz, t = o.t;
    if (!c.mesa && c.embaralhar === 'girar') { idaEVolta(w * limiar() / (6 * Math.pow(0.3, u(c.sEmbaralhar))), t); return; }
    if (!(c.mesa ? c.tirar === 'girar' || c.trocar === 'girar' : c.cortar === 'girar')) return;
    const sens = c.mesa ? (c.tirar === 'girar' ? c.sTirar : c.sTrocar) : c.sCortar, dt = s.giroUlt ? Math.min(0.1, (t - s.giroUlt) / 1000) : 0; s.giroUlt = t;
    if (Math.abs(w) < 0.4 && !s.giroFoi) { s.ang = 0; return; }
    if (s.ang === 0) { s.giroIni = t; s.giroVirou = false; }
    if (o.gravz < 2 || s.brucos || s.brucosDesde) s.giroVirou = true;
    s.ang += w * dt / RAD; const precisa = 60 - 30 * u(sens);
    if (!s.giroFoi && Math.abs(s.ang) >= precisa) s.giroFoi = true;
    if (s.giroFoi && Math.abs(s.ang) < precisa * 0.35) { s.giroFoi = false; s.ang = 0; if (t - s.giroIni <= 1200 && t - s.gesto > 1000 && !s.giroVirou) gesto('girar'); }
    if (t - s.giroIni > 2000) { s.giroFoi = false; s.ang = 0; }
  }
  function puxao(o, sens) {
    const m = Math.hypot(o.lx, o.ly, o.lz), L = 13 * Math.pow(0.25, u(sens)), t = o.t;
    if (s.puxEm) { if (t - s.puxEm > 220 && t - s.puxEm < 650 && m > s.puxPico * 0.8) { s.puxEm = 0; s.calmoPux = 0; return; } if (t - s.puxEm >= 650) { s.puxEm = 0; if (t - s.gesto > 1000) gesto('puxao'); } return; }
    if (m < L * 0.3) { if (!s.calmoPux) s.calmoPux = t; return; }
    if (m >= L && s.calmoPux && t - s.calmoPux >= 250) { s.puxEm = t; s.puxPico = m; } else if (m >= L * 0.3) s.calmoPux = 0;
  }
  window.MOVIMENTO = { existe, pedir, permissao: () => permissao, ligar, desligar, configurar, parar, IOS };
})();
