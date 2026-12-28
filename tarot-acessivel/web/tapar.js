// Ânima: tapa o que tem cara de dado pessoal num texto que vai para a Muse. Só a conta, sem tela: o app e o servidor da loja usam o mesmo (loja/preparar.js).
'use strict';

const TP_MESES = 'janeiro|fevereiro|março|marco|abril|maio|junho|julho|agosto|setembro|outubro|novembro|dezembro';
const TAPAR = [
  [/\b[a-z][a-z0-9+.-]*:\/\/\S+/gi, '[link]'], [/[^\s@]+@[^\s@]+\.[^\s@]+/g, '[contato]'], [/\b(?:www\.|t\.me\/|wa\.me\/)\S+/gi, '[link]'],
  [/\b[\w-]+(?:\.[\w-]+)*\.(?:com|br|net|org|dev|app)\b\S*/gi, '[link]'], [/(^|\s)@\w{3,}/g, '$1[contato]'], [/\S{25,}/g, '[código]'],
  [/R\$\s*\d[\d.,]*/gi, '[valor]'], [/\b\d[\d.,]*\s*(?:reais|real)\b/gi, '[valor]'],
  [new RegExp('\\b\\d{1,2}[º°]?\\s+de\\s+(?:' + TP_MESES + ')(?:\\s+(?:de\\s+)?\\d{2,4})?', 'gi'), '[data]'], [/\b\d{1,4}\s?[/.-]\s?\d{1,2}\s?[/.-]\s?\d{2,4}\b/g, '[data]'], [/\b\d{1,2}\/\d{1,2}\b/g, '[data]'],
  [/\+?\(?\d[\d\s().-]{5,}\d/g, '[número]'], [/\b(?:loja)?(?=[a-f0-9]*\d)[a-f0-9]{6,}\b/gi, '[código]'], [/\d{5,}/g, '[número]']
];
/** nome: de quem escreveu, para tapar também. Não reconhece nome de outra pessoa nem assunto íntimo. */
function taparDados(t, nome, max) {
  const simples = (s) => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase(), meu = new Set(simples(nome).split(/[^a-z]+/).filter((x) => x.length > 2 && !['dos', 'das'].includes(x)));
  return TAPAR.reduce((s, [de, por]) => s.replace(de, por), String(t || '').slice(0, max)).replace(/[\p{L}\p{M}]+/gu, (w) => (meu.has(simples(w)) ? '[nome]' : w));
}
