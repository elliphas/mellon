// Ânima: as peças de escrever um PDF à mão. O app usa em material.js; a página da loja, no Livro de leituras (loja/preparar.js).
'use strict';

const WIN_ANSI = { '€': 0x80, '‚': 0x82, 'ƒ': 0x83, '„': 0x84, '…': 0x85, '†': 0x86, '‡': 0x87, 'ˆ': 0x88, '‰': 0x89, 'Š': 0x8A, '‹': 0x8B, 'Œ': 0x8C, 'Ž': 0x8E,
  '‘': 0x91, '’': 0x92, '“': 0x93, '”': 0x94, '•': 0x95, '–': 0x96, '—': 0x97, '˜': 0x98, '™': 0x99, 'š': 0x9A, '›': 0x9B, 'œ': 0x9C, 'ž': 0x9E, 'Ÿ': 0x9F };
function textoPdf(s) {
  let o = '';
  for (const ch of s) {
    let c = ch.codePointAt(0);
    if (WIN_ANSI[ch]) c = WIN_ANSI[ch];
    else if (c > 255 || (c >= 0x80 && c < 0xA0)) c = 0x3F;
    const x = String.fromCharCode(c);
    o += x === '(' || x === ')' || x === '\\' ? '\\' + x : x;
  }
  return o;
}
function bytesLatin1(s) { const b = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) b[i] = s.charCodeAt(i) & 255; return b; }
function hexUtf16(s) { let h = 'FEFF'; for (let i = 0; i < s.length; i++) h += s.charCodeAt(i).toString(16).toUpperCase().padStart(4, '0'); return '<' + h + '>'; }
const num = (x) => (Math.round(x * 100) / 100).toString();
