// Ânima: a cifra das fichas e consultas que passam pelo conector do Claude. Só contas, sem tela.
// O mesmo código roda no app e no servidor: conector/preparar.js junta este arquivo ao do conector.
//   senha -> PBKDF2-SHA256 (sal sorteado) -> chave de 256 bits -> AES-GCM. Tudo o que é binário viaja em base64.
'use strict';

const COFRE_VOLTAS = 100000; // o máximo que a Cloudflare aceita no PBKDF2
const COFRE_MINIMO = 8; // letras e números da senha, sem contar espaços
/** Maiúsculas, acentos e pontuação não contam: a senha pode ser ditada. */
const cofreNormal = (s) => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
const cofreSenhaServe = (s) => cofreNormal(s).replace(/ /g, '').length >= COFRE_MINIMO;
function cofreB64(bytes) {
  const b = new Uint8Array(bytes); let s = '';
  for (let i = 0; i < b.length; i += 8192) s += String.fromCharCode.apply(null, b.subarray(i, i + 8192));
  return btoa(s);
}
const cofreDeB64 = (t) => Uint8Array.from(atob(t), (c) => c.charCodeAt(0));
const cofreSal = () => cofreB64(crypto.getRandomValues(new Uint8Array(16)));
async function cofreDerivar(senha, sal) {
  const m = await crypto.subtle.importKey('raw', new TextEncoder().encode(cofreNormal(senha)), 'PBKDF2', false, ['deriveBits']);
  return cofreB64(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: cofreDeB64(sal), iterations: COFRE_VOLTAS }, m, 256));
}
const cofreChave = (k) => crypto.subtle.importKey('raw', cofreDeB64(k), 'AES-GCM', false, ['encrypt', 'decrypt']);
async function cofreCifrar(k, valor) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const c = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await cofreChave(k), new TextEncoder().encode(JSON.stringify(valor))));
  const t = new Uint8Array(12 + c.length); t.set(iv); t.set(c, 12);
  return cofreB64(t);
}
/** Falha (exceção) se a chave não for a certa ou se o conteúdo foi mexido. */
async function cofreDecifrar(k, cif) {
  const b = cofreDeB64(cif);
  return JSON.parse(new TextDecoder().decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: b.subarray(0, 12) }, await cofreChave(k), b.subarray(12))));
}
/** A prova deixa o servidor conferir a chave sem guardar a senha nem a chave. */
const cofreProva = (k) => cofreCifrar(k, 'anima');
async function cofreConfere(k, prova) { try { return (await cofreDecifrar(k, prova)) === 'anima'; } catch (e) { return false; } }
