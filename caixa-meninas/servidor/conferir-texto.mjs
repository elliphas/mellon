// O que não entra na caixa: senha, chave e dado de cliente. O motivo da recusa nunca repete o trecho achado.
const CHAVES = [
  /-----BEGIN [A-Z ]*PRIVATE KEY-----/, /\b(?:sk|pk|rk)[-_][A-Za-z0-9_-]{16,}/, /\bgh[pousr]_[A-Za-z0-9]{20,}/, /\bgithub_pat_[A-Za-z0-9_]{20,}/, /\bglpat-[A-Za-z0-9_-]{16,}/,
  /\bAKIA[0-9A-Z]{16}\b/, /\bAIza[0-9A-Za-z_-]{30,}/, /\bgsk_[A-Za-z0-9]{20,}/, /\bxai-[A-Za-z0-9]{20,}/, /\bxox[abprs]-[A-Za-z0-9-]{10,}/, /\bya29\.[A-Za-z0-9_-]{20,}/,
  /\beyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\./, /\b\d{8,10}:[A-Za-z0-9_-]{30,}/, /\b(?:claude|muse|dono|gpt)_[a-f0-9]{32,}/i, /\/mcp\/[A-Za-z0-9_-]{16,}/, /\bBearer\s+[A-Za-z0-9._~+/-]{16,}/i,
  /[a-z]+:\/\/[^\s/:@]+:[^\s/@]+@/i
];
const NOME = '(?:senhas?|passwords?|passwd|pwd|secret|token|api[ _-]?key|chave(?: de api| secreta| de acesso)?|pin|c[oó]digo de acesso)';
const ROTULO = new RegExp('(?<![\\p{L}\\p{N}])' + NOME + '\\s*[:=]\\s*["\'`]?([^\\s"\'`]{4,})', 'giu');
const FRASE = new RegExp('(?<![\\p{L}\\p{N}])' + NOME + '\\s+(?:é|e|eh|nova é|is)\\s+["\'`]?([^\\s"\'`]{4,})', 'giu');
const misto = (t) => /\d/.test(t) && /\p{L}/u.test(t);

function temChave(t) {
  if (CHAVES.some((r) => r.test(t))) return true;
  for (const m of t.matchAll(ROTULO)) if (misto(m[1]) || /^\d{4,}/.test(m[1]) || /[!@#$%^&*]/.test(m[1])) return true;
  for (const m of t.matchAll(FRASE)) if (misto(m[1]) || /^\d{4,}/.test(m[1])) return true;
  // pedaço comprido e sorteado. Resumo de commit (até 40 hexadecimais) e link de sessão do Claude passam.
  for (const [s] of t.matchAll(/[A-Za-z0-9_+=-]{32,}/g)) {
    if (/^[a-f0-9]{32,40}$/.test(s) || /^session_[A-Za-z0-9]{20,30}$/.test(s)) continue;
    if (/^[a-f0-9]+$/i.test(s) || (/[a-z]/.test(s) && /[A-Z]/.test(s) && /\d/.test(s))) return true;
  }
  return false;
}
const cpfCerto = (d) => { if (/^(\d)\1+$/.test(d)) return false; const dv = (n) => { let s = 0; for (let i = 0; i < n; i++) s += +d[i] * (n + 1 - i); return (s * 10) % 11 % 10; }; return dv(9) === +d[9] && dv(10) === +d[10]; };
function temCliente(t) {
  if (/[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+\.[A-Za-z.]{2,}/.test(t)) return 'um e-mail';
  for (const m of t.matchAll(/(?<!\d)\d{3}\.\d{3}\.\d{3}-\d{2}(?!\d)/g)) if (cpfCerto(m[0].replace(/\D/g, ''))) return 'um CPF';
  if (/\bCPF\D{0,5}\d{11}\b/i.test(t)) return 'um CPF';
  if (/(?:\(\d{2}\)\s*|(?<!\d)\d{2}[\s-]+)9?\d{4}[-\s]\d{4}(?!\d)/.test(t)) return 'um telefone';
  return '';
}
/** Tira caractere invisível e de inverter texto: o que se lê e o que se ouve têm de ser o mesmo. */
export const limpar = (t) => String(t == null ? '' : t).replace(/\r\n?/g, '\n').replace(/[\u0000-\u0008\u000b-\u001f\u007f-\u009f\u00ad\u200b-\u200f\u2028-\u202e\u2060-\u206f\ufeff]/g, '').trim();
/** Devolve o motivo da recusa, ou texto vazio se pode entrar. */
export function motivoDaRecusa(t) {
  if (temChave(t)) return 'Não guardei: o texto parece ter senha ou chave. Tire esse pedaço e diga só onde ela fica guardada.';
  const c = temCliente(t); if (c) return 'Não guardei: o texto parece ter ' + c + '. Dado de cliente não entra na caixa. Fale do caso sem identificar ninguém.';
  return '';
}
