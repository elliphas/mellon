// Ânima: o selo da loja. Só contas, sem tela. O mesmo código roda no app, na página de consulente e no servidor (loja/preparar.js).
//   Cada lado tem um par de chaves (ECDH P-256). Fechar usa a chave pública de quem vai ler; só a particular dessa pessoa abre.
//   selo = chave pública de uma vez só (65 bytes) + iv (12) + conteúdo em AES-GCM. Chave: HKDF-SHA256 do segredo combinado.
//   O link de consulente leva um segredo depois do #, que o navegador não manda ao servidor. Dele saem:
//     auth  prova de quem é, que vai em cada pedido (o servidor guarda só o resumo dela)
//     k     chave que tranca a chave particular de consulente, guardada no servidor já trancada
// Usa cofreB64, cofreDeB64 e cofreCifrar (cofre-cripto.js).
'use strict';

const SELO_CURVA = { name: 'ECDH', namedCurve: 'P-256' };
const seloTexto = (t) => new TextEncoder().encode(t);
const seloResumo = async (t) => new Uint8Array(await crypto.subtle.digest('SHA-256', seloTexto(t)));
const seloHex = (b) => Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('');
const seloSorte = (n) => seloHex(crypto.getRandomValues(new Uint8Array(n)));

async function seloPar() {
  const p = await crypto.subtle.generateKey(SELO_CURVA, true, ['deriveBits']);
  return { pub: cofreB64(await crypto.subtle.exportKey('raw', p.publicKey)), priv: cofreB64(await crypto.subtle.exportKey('pkcs8', p.privateKey)) };
}
const seloPub = (b) => crypto.subtle.importKey('raw', b, SELO_CURVA, false, []);
async function seloPubServe(t) { try { if (typeof t !== 'string' || t.length !== 88) return false; await seloPub(cofreDeB64(t)); return true; } catch (e) { return false; } }
async function seloChave(priv, pub, uma, uso) {
  const bits = await crypto.subtle.deriveBits({ name: 'ECDH', public: pub }, priv, 256);
  const base = await crypto.subtle.importKey('raw', bits, 'HKDF', false, ['deriveKey']);
  return crypto.subtle.deriveKey({ name: 'HKDF', hash: 'SHA-256', salt: uma, info: seloTexto('anima-loja') }, base, { name: 'AES-GCM', length: 256 }, false, [uso]);
}
async function seloFecharBytes(pub, bytes) {
  const par = await crypto.subtle.generateKey(SELO_CURVA, true, ['deriveBits']), uma = new Uint8Array(await crypto.subtle.exportKey('raw', par.publicKey));
  const iv = crypto.getRandomValues(new Uint8Array(12)), k = await seloChave(par.privateKey, await seloPub(cofreDeB64(pub)), uma, 'encrypt');
  const c = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, k, bytes)), t = new Uint8Array(77 + c.length);
  t.set(uma); t.set(iv, 65); t.set(c, 77);
  return t;
}
/** Falha (exceção) se não for para esta chave ou se o conteúdo foi mexido. */
async function seloAbrirBytes(priv, b) {
  const minha = await crypto.subtle.importKey('pkcs8', cofreDeB64(priv), SELO_CURVA, false, ['deriveBits']), uma = b.slice(0, 65);
  return new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: b.slice(65, 77) }, await seloChave(minha, await seloPub(uma), uma, 'decrypt'), b.subarray(77)));
}
const seloFechar = async (pub, o) => cofreB64(await seloFecharBytes(pub, seloTexto(JSON.stringify(o))));
const seloAbrir = async (priv, t) => JSON.parse(new TextDecoder().decode(await seloAbrirBytes(priv, cofreDeB64(t))));

async function seloLink(segredo) {
  return { auth: seloHex(await seloResumo('loja-auth:' + segredo)), k: cofreB64(await seloResumo('loja-chave:' + segredo)) };
}
const seloSegredoServe = (s) => /^[a-f0-9]{48}$/.test(s || '');
/** Quem chega à loja: { segredo, corpo }. O corpo vai para o servidor; o segredo fica só no link. */
/** nascimento: {nome, data, hora, lugar}, se houver. Vai fechado, como o contato: o servidor não lê. */
async function seloCliente(nome, contato, pubDono, nascimento) {
  const segredo = seloSorte(24), par = await seloPar(), l = await seloLink(segredo);
  return { segredo, corpo: { nome, auth: l.auth, pub: par.pub, priv: await cofreCifrar(l.k, par.priv), dono: pubDono, paraDono: await seloFechar(pubDono, { priv: par.priv, contato, nascimento }), meu: await seloFechar(par.pub, { contato, nascimento }) } };
}
/** Troca o segredo do link: o antigo para de abrir. */
async function seloTrocar(priv) {
  const segredo = seloSorte(24), l = await seloLink(segredo);
  return { segredo, corpo: { auth: l.auth, priv: await cofreCifrar(l.k, priv) } };
}
