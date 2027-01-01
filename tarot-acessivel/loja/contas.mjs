// Loja do Ânima: o livro de créditos e a conferência dos ajustes. Só contas, sem rede e sem guardar nada.
//
// O saldo nunca é um número solto: é a soma dos lançamentos de consulente. Cada lançamento tem
//   n (ordem), quando, tipo, d (muda o disponível), r (muda o reservado), texto e, nos que entram, vence (0 = não vence).
// O nome do lançamento sai do que o causou (compra:<id>, reserva:<id>...). Por isso repetir não credita nem cobra duas vezes.
import { LJ_REGRAS } from './dados-gerados.mjs';
// a conferência dos ajustes mora em web/loja-dados.js: a loja, o app e o conector do Claude usam a mesma
export const { Problema, texto, inteiro, pacoteCerto, servicoCerto, cupomCerto, catalogoEmDia, ajustesCertos, reais, creditos } = LJ_REGRAS;

export const DIA = 86400000, HORA = 3600000;

export const ordenar = (l) => l.slice().sort((a, b) => a.n - b.n);
export const saldoDe = (l) => l.reduce((s, x) => ({ disponivel: s.disponivel + x.d, reservado: s.reservado + x.r }), { disponivel: 0, reservado: 0 });
/** O que resta de cada entrada de créditos. Gasta-se primeiro o que vence antes. */
export function lotes(l) {
  const ls = [];
  ordenar(l).forEach((x) => {
    if (x.d > 0) ls.push({ id: x.id, resta: x.d, vence: x.vence || 0 });
    else if (x.tipo === 'venceu') { const a = ls.find((y) => y.id === x.lote); if (a) a.resta += x.d; } else {
      let falta = -x.d;
      ls.filter((y) => y.resta > 0).sort((a, b) => (a.vence || Infinity) - (b.vence || Infinity) || 0).forEach((y) => { const t = Math.min(falta, y.resta); y.resta -= t; falta -= t; });
    }
  });
  return ls.filter((x) => x.resta > 0);
}

// ---------------------------------------------------------------- texto que vem de fora
/** Nome de gente: sem endereço, sem número, sem símbolo. Ele aparece no Telegram de quem atende. */
export function nomePessoa(v) {
  const n = texto(v, 200).replace(/\s+/g, ' ');
  if (n.length < 2 || n.length > 100 || !/^[\p{L}\p{M} .'’-]+$/u.test(n) || /\.\S/.test(n) || !/\p{L}{2}/u.test(n)) throw new Problema('Escreva o nome só com letras, de 2 a 100.');
  return n;
}
/** Um conteúdo já fechado: só confere a forma e o tamanho. */
export function selo(v, max, nome) { if (typeof v !== 'string' || v.length < 20 || v.length > max || !/^[A-Za-z0-9+/]+={0,2}$/.test(v)) throw new Problema((nome || 'O conteúdo') + ' veio errado ou grande demais.', 413); return v; }
export const semAcento = (s) => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();
// ---------------------------------------------------------------- como se fala
export const plural = (n, um, varios) => n + ' ' + (n === 1 ? um : varios);
const FUSO = { timeZone: 'America/Sao_Paulo' };
/** O dia no Brasil, AAAA-MM-DD. */
export const hoje = (t) => new Intl.DateTimeFormat('en-CA', Object.assign({ year: 'numeric', month: '2-digit', day: '2-digit' }, FUSO)).format(t);
export const mesNome = (m) => new Intl.DateTimeFormat('pt-BR', { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date(m + '-15T12:00:00Z'));
export const dia = (t) => new Intl.DateTimeFormat('pt-BR', Object.assign({ day: '2-digit', month: '2-digit', year: 'numeric' }, FUSO)).format(t);
export const diaHora = (t) => new Intl.DateTimeFormat('pt-BR', Object.assign({ day: '2-digit', month: '2-digit' }, FUSO)).format(t) + ' às ' + new Intl.DateTimeFormat('pt-BR', Object.assign({ hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }, FUSO)).format(t);
