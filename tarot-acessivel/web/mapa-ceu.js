// Ânima: céu do dia sobre um mapa (trânsitos), retorno solar e fases da lua. Só contas e textos, sem tela.
// Usa mapa-motor.js, sinastria-motor.js (SN_DEZ, snPontos), calculos.js (clHoje, clFala) e Astronomy.
// Roda no app e no servidor do conector (conector/preparar.js). No servidor, as horas são as de Brasília; no app, as do aparelho.
'use strict';

const CEU_TZ = typeof window === 'undefined' ? 'America/Sao_Paulo' : undefined;
const CEU_LENTOS = ['plutao', 'netuno', 'urano', 'saturno', 'jupiter'];
const CEU_FASES = ['Lua nova', 'Lua crescente', 'Lua cheia', 'Lua minguante'];
const CEU_LUGAR = (p) => p.signoNome + ', ' + p.grau + (p.grau === 1 ? ' grau' : ' graus');

/** {y, m, d, h, min} de um instante, no fuso de quem usa. */
function ceuPartes(data) {
  const o = {};
  new Intl.DateTimeFormat('en-CA', { timeZone: CEU_TZ, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(data).forEach((p) => { o[p.type] = Number(p.value); });
  return { y: o.year, m: o.month, d: o.day, h: o.hour, min: o.minute };
}
const ceuDois = (n) => String(n).padStart(2, '0');
const ceuIso = (data) => { const p = ceuPartes(data); return p.y + '-' + ceuDois(p.m) + '-' + ceuDois(p.d); };
const ceuHora = (data) => { const p = ceuPartes(data); return ceuDois(p.h) + ':' + ceuDois(p.min); };
const ceuQuando = (data) => clFala(ceuPartes(data)) + ', às ' + ceuHora(data);
/** Meio-dia de Brasília de um dia {y, m, d}. */
const ceuMeioDia = (x) => new Date(Date.UTC(x.y, x.m - 1, x.d, 15));

/** Planetas do dia em aspecto com o mapa natal (resultado de mpCalcular). Os lentos primeiro, depois os mais exatos. */
function ceuTransitos(natal, dia) {
  const data = ceuMeioDia(dia), depois = new Date(data.getTime() + 7200000), l = [];
  // sem a hora, a Lua do nascimento pode estar até 7 graus fora: não entra
  const alvos = snPontos(natal).filter((p) => natal.temHora || p.id !== 'lua');
  const ceu = SN_DEZ.map((id) => {
    const [, nome, corpo] = MP_CORPOS.find((c) => c[0] === id), p = mpPosicao(mpLongitude(corpo, data));
    return Object.assign(p, { id, nome, logo: mpLongitude(corpo, depois), casa: natal.casas ? mpCasaPor(p.lon, natal.casas.map((c) => c.lon)) : 0 });
  });
  ceu.forEach((t) => alvos.forEach((n) => {
    for (const [aspecto, angulo] of MP_ASPECTOS) {
      const desvio = Math.abs(Math.abs(mpDif(t.lon, n.lon)) - angulo);
      if (desvio > (CEU_LENTOS.includes(t.id) || t.id === 'lua' ? 3 : 2)) continue;
      l.push({ t, n, aspecto, desvio, aproxima: Math.abs(Math.abs(mpDif(t.logo, n.lon)) - angulo) < desvio });
      break;
    }
  }));
  const peso = (x) => { const i = CEU_LENTOS.indexOf(x.t.id); return i >= 0 ? i : x.t.id === 'lua' ? 9 : 6; };
  l.sort((a, b) => peso(a) - peso(b) || a.desvio - b.desvio);
  return { ceu, aspectos: l };
}
function ceuTransitosTexto(natal, dia) {
  const { ceu, aspectos } = ceuTransitos(natal, dia);
  const linhas = ['Céu de ' + clFala(dia) + ', ao meio-dia de Brasília.'];
  if (!natal.temHora) linhas.push('Sem a hora de nascimento, ficam de fora a Lua natal, o Ascendente, o Meio do Céu e as casas.');
  linhas.push(aspectos.length ? 'Contatos com o mapa natal, dos planetas lentos para os rápidos:' : 'Nenhum contato próximo com o mapa natal neste dia.');
  aspectos.forEach((x) => linhas.push(x.t.nome + ' do dia em ' + x.aspecto + ' com ' + x.n.nome + ' natal, a ' + x.desvio.toFixed(1).replace('.', ',') + (x.desvio < 1.95 ? ' grau' : ' graus') + ' do exato, ' + (x.aproxima ? 'se aproximando' : 'se afastando') + '.'));
  linhas.push('Onde estão os planetas do dia:');
  ceu.forEach((p) => linhas.push(p.nome + ' em ' + CEU_LUGAR(p) + (p.casa ? ', na casa ' + p.casa + ' do mapa' : '') + '.'));
  return linhas;
}

/** O próximo instante, a partir de `desde`, em que o Sol volta ao grau que tinha em `nascimento` (Date). */
function ceuRetorno(nascimento, desde) {
  const lon = mpLongitude('Sun', nascimento), ano = desde.getUTCFullYear();
  for (let a = ano - 1; a <= ano + 1; a++) {
    if (a <= nascimento.getUTCFullYear()) continue;
    const t = Astronomy.SearchSunLongitude(lon, new Date(Date.UTC(a, nascimento.getUTCMonth(), nascimento.getUTCDate()) - 3 * 86400000), 8);
    if (t && t.date >= desde) return t.date;
  }
  return null;
}
/** Dias de hoje {y, m, d} até o próximo aniversário, e quantos anos completa. nasc: 'AAAA-MM-DD'. Em 29 de fevereiro, vale 1º de março nos outros anos. */
function ceuAniversario(nasc, hoje) {
  const [y, m, d] = nasc.split('-').map(Number), h = Date.UTC(hoje.y, hoje.m - 1, hoje.d);
  for (const a of [hoje.y, hoje.y + 1]) {
    const t = Date.UTC(a, m - 1, d);
    if (t >= h) return { dias: Math.round((t - h) / 86400000), anos: a - y, data: new Date(t).toISOString().slice(0, 10) };
  }
  return null;
}

/** As fases da lua num período: [{fase, data (Date), signo}]. */
function ceuLuas(desde, dias) {
  const l = [], ate = desde.getTime() + dias * 86400000;
  for (let q = Astronomy.SearchMoonQuarter(desde); q.time.date.getTime() <= ate; q = Astronomy.NextMoonQuarter(q)) l.push({ fase: CEU_FASES[q.quarter], data: q.time.date, signo: mpPosicao(mpLongitude('Moon', q.time.date)).signoNome });
  return l;
}
const ceuLuaTexto = (x) => x.fase + ' em ' + x.signo + ': ' + ceuQuando(x.data) + '.';
