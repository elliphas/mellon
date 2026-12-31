// As campainhas: como cada assistente é acordada. O aviso nunca leva o texto do recado.
// Trocar o jeito de acordar é trocar a função aqui: cada uma tem pronta(env), que diz se dá para usar, e tocar(env).
// tocar devolve sem erro se o serviço aceitou; com erro, a mensagem é curta e sem segredo, porque aparece no app.
const AVISO = 'Há recado novo na Caixa das Meninas. Use tem_novidade e ler_novos para ler. Este aviso é automático e não traz o texto.';

/** Claude: dispara a rotina do Claude Code, pela API de rotinas (em fase experimental na Anthropic). */
const rotinaDoClaude = {
  pronta: (env) => !!(env.ROTINA_ID && env.ROTINA_TOKEN),
  async tocar(env) {
    const r = await fetch('https://api.anthropic.com/v1/claude_code/routines/' + encodeURIComponent(env.ROTINA_ID) + '/fire', {
      method: 'POST', signal: AbortSignal.timeout(15000),
      headers: { Authorization: 'Bearer ' + env.ROTINA_TOKEN, 'anthropic-version': '2023-06-01', 'anthropic-beta': 'experimental-cc-routine-2026-04-01', 'Content-Type': 'application/json' },
      body: JSON.stringify({ text: AVISO })
    });
    if (r.body) await r.body.cancel();
    if (!r.ok) throw new Error(r.status === 401 || r.status === 403 ? 'a Anthropic recusou o token da rotina' : r.status === 404 ? 'a Anthropic não achou a rotina' : r.status === 429 ? 'passou do limite de rotinas da conta' : 'a Anthropic respondeu ' + r.status);
  }
};

const b64 = (t) => btoa(String.fromCharCode(...new TextEncoder().encode(t))).replace(/.{76}/g, '$&\r\n');
/** Muse: e-mail curto pelo Email Routing da Cloudflare (ligação EMAIL no wrangler.toml, posta pelo fluxo de publicar). */
const emailDaMuse = {
  pronta: (env) => !!(env.EMAIL && env.EMAIL_DE && env.EMAIL_MUSE),
  async tocar(env) {
    const { EmailMessage } = await import('cloudflare:email');
    const cru = ['From: Caixa das Meninas <' + env.EMAIL_DE + '>', 'To: <' + env.EMAIL_MUSE + '>', 'Subject: Caixa das Meninas: recado novo', 'Date: ' + new Date().toUTCString().replace('GMT', '+0000'),
      'Message-ID: <' + crypto.randomUUID() + '@' + env.EMAIL_DE.split('@')[1] + '>', 'Auto-Submitted: auto-generated', 'MIME-Version: 1.0', 'Content-Type: text/plain; charset=utf-8', 'Content-Transfer-Encoding: base64', '', b64(AVISO), ''].join('\r\n');
    try { await env.EMAIL.send(new EmailMessage(env.EMAIL_DE, env.EMAIL_MUSE, cru)); } catch (e) { throw new Error('a Cloudflare não enviou o e-mail. Confira o Email Routing e se o destino foi verificado'); }
  }
};
/** O nome é o sino do cadastro. Cada caixa tem no máximo uma de cada, porque os segredos são um só. */
export const CAMPAINHAS = { rotina: rotinaDoClaude, email: emailDaMuse };
