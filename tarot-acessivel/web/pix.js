// Ânima: o Pix copia e cola (BR Code com valor). Só contas, sem tela.
// O mesmo código roda no app (web/pagamento.js) e no servidor da loja (loja/preparar.js junta este arquivo ao de lá).
'use strict';

function pixCampo(id, v) { return id + String(v.length).padStart(2, '0') + v; }
function pixCrc(s) {
  let c = 0xFFFF;
  for (let i = 0; i < s.length; i++) {
    c ^= s.charCodeAt(i) << 8;
    for (let k = 0; k < 8; k++) c = (c & 0x8000 ? (c << 1) ^ 0x1021 : c << 1) & 0xFFFF;
  }
  return c.toString(16).toUpperCase().padStart(4, '0');
}
const pixLimpo = (t, max) => String(t || '').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^A-Za-z0-9 .-]/g, '').trim().toUpperCase().slice(0, max);
/** A chave como o Pix espera: telefone +55..., CPF/CNPJ só números, e-mail e aleatória em minúsculas. */
function pixChaveNormal(chave, tipo) {
  const c = String(chave || '').trim();
  if (!c) return '';
  if (tipo === 'cpf') return c.replace(/\D/g, '');
  if (tipo === 'telefone') { const d = c.replace(/\D/g, ''); return '+' + (d.startsWith('55') && d.length >= 12 ? d : '55' + d); }
  return c.toLowerCase();
}
/** `chave` já normalizada; `valor` em reais. */
function pixMontar({ chave, nome, cidade }, valor, ref) {
  const conta = pixCampo('00', 'br.gov.bcb.pix') + pixCampo('01', chave);
  const p = pixCampo('00', '01') + pixCampo('26', conta) + pixCampo('52', '0000') + pixCampo('53', '986') +
    pixCampo('54', valor.toFixed(2)) + pixCampo('58', 'BR') + pixCampo('59', pixLimpo(nome, 25) || 'RECEBEDOR') +
    pixCampo('60', pixLimpo(cidade, 15) || 'BRASIL') + pixCampo('62', pixCampo('05', ref.replace(/[^A-Za-z0-9]/g, '').slice(0, 25) || '***')) + '6304';
  return p + pixCrc(p);
}
