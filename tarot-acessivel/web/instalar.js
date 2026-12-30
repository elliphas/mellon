// Ânima: criar o próprio servidor (mesa, loja e conector) na conta da Cloudflare de quem usa, e abrir a loja, passo a passo.
// O aplicativo fala direto com a Cloudflare, pela ponte (Android e computador). Nada passa por servidor de quem desenvolve.
// O que já foi feito fica em anima.instalar, só neste aparelho e fora da cópia de segurança: é daí que continua. O token some ao terminar, ou no botão.
// Os servidores vêm prontos em servidores/, feitos por ferramentas/montar_servidores.mjs.
'use strict';

const IN_CHAVE = 'anima.instalar', IN_SERVIDORES = [['mesa', 'Link da mesa'], ['loja', 'Loja'], ['conector', 'Conector dos assistentes']], IN_MARCA = 'FEITO_PELO_ANIMA';
const IN_LINKS = {
  conta: 'https://dash.cloudflare.com/sign-up', bot: 'https://t.me/BotFather',
  token: 'https://dash.cloudflare.com/profile/api-tokens?permissionGroupKeys=' + encodeURIComponent(JSON.stringify([{ key: 'workers_scripts', type: 'edit' }, { key: 'account_settings', type: 'read' }])) + '&accountId=%2A&zoneId=all&name=' + encodeURIComponent('Ânima, criar servidor')
};
if (!A.cloudflare && window.__nuvem) A.cloudflare = window.__nuvem; // nos testes
const inst = { indo: false, passo: '', espera: 6000 }, inLer = () => guardado(IN_CHAVE, {}) || {}, inPor = (o) => { const s = Object.assign(inLer(), o); Object.keys(s).forEach((k) => { if (s[k] === undefined) delete s[k]; }); guardar(IN_CHAVE, s); return s; };

// ---------------------------------------------------------------- a Cloudflare, pela ponte
const inEspera = {}; let inN = 0;
window.cfResposta = (pedido, status, texto) => { const f = inEspera[pedido]; delete inEspera[pedido]; if (f) f({ status, texto }); };
async function inPedir(metodo, caminho, corpo, tipo) {
  const token = inLer().token, r = await new Promise((ok) => { const id = 'cf' + Date.now().toString(36) + (++inN); inEspera[id] = ok; A.cloudflare(id, metodo, caminho, tipo || 'application/json', corpo === undefined ? '' : typeof corpo === 'string' ? corpo : JSON.stringify(corpo), token || ''); });
  if (!r.status) throw new Error('Não consegui falar com a Cloudflare: ' + r.texto + '.');
  let j = {}; try { j = JSON.parse(r.texto); } catch (e) { /* sem corpo */ }
  if (r.status < 400 && j.success !== false) return j.result;
  const x = (j.errors && j.errors[0]) || {}, e = new Error(r.status === 401 || (r.status === 403 && !x.message) ? 'A Cloudflare recusou o token. Volte ao passo do token e crie outro.' : /verif.*e-?mail|e-?mail.*verif/i.test(x.message || '') ? 'A Cloudflare quer que você confirme o seu e-mail. Abra a mensagem que ela mandou, toque no link e tente de novo.' : 'A Cloudflare não aceitou: ' + (x.message || 'erro ' + r.status) + (x.code ? ' (código ' + x.code + ')' : '') + '.');
  e.status = r.status; throw e;
}

// ---------------------------------------------------------------- criar
/** O pacote que a Cloudflare espera. FormData não passa pela ponte: é montado como texto. */
function inPacote(nome, codigo, meta) {
  const b = 'anima' + seloSorte(16), parte = (n, tipo, t, arq) => '--' + b + '\r\nContent-Disposition: form-data; name="' + n + '"' + (arq ? '; filename="' + n + '"' : '') + '\r\nContent-Type: ' + tipo + '\r\n\r\n' + t + '\r\n';
  return { tipo: 'multipart/form-data; boundary=' + b, corpo: parte('metadata', 'application/json', JSON.stringify(meta)) + parte(nome, 'application/javascript+module', codigo, true) + '--' + b + '--\r\n' };
}
const inObjeto = (name, class_name) => ({ type: 'durable_object_namespace', name, class_name }), inServico = (name, service) => ({ type: 'service', name, service });
const IN_JEITO = {
  mesa: { classes: ['Mesa', 'Par'], tag: 'v2', ligados: () => [inObjeto('MESA', 'Mesa'), inObjeto('PAR', 'Par')] },
  loja: { classes: ['Loja'], tag: 'v1', ligados: (s) => [inObjeto('LOJA', 'Loja')].concat(s.bot ? [{ type: 'secret_text', name: 'TELEGRAM_BOT_TOKEN', text: s.bot }] : []) },
  conector: { classes: ['Caixa'], tag: 'v1', ligados: (s) => [inObjeto('CAIXA', 'Caixa'), inServico('MESA_SVC', 'anima-mesa')].concat(s.semLoja ? [] : [inServico('LOJA_SVC', 'anima-loja')]) }
};
/** Cria ou atualiza os servidores. Pode ser repetido: o que já existe é trocado pela versão nova, sem perder os dados. Um servidor de mesmo nome que não foi feito aqui não é tocado. */
async function inCriar(diz) {
  const s = inLer(), w = '/accounts/' + s.conta + '/workers', ind = await (await fetch('servidores/indice.json')).json(), lista = IN_SERVIDORES.filter(([k]) => k !== 'loja' || !s.semLoja);
  diz('Olhando o que já existe na conta.');
  const ha = (await inPedir('GET', w + '/scripts')) || [];
  for (const [k, nome] of lista) if (ha.some((x) => x.id === 'anima-' + k)) { const m = await inPedir('GET', w + '/scripts/anima-' + k + '/settings'); if (!((m && m.bindings) || []).some((b) => b.name === IN_MARCA)) throw new Error('Nesta conta já existe um servidor chamado anima-' + k + ', que não foi criado por aqui. Não mexi em nada. Se ele é seu, escreva o endereço dele em Meus serviços, no campo ' + nome + '.'); }
  let sub = ''; try { sub = ((await inPedir('GET', w + '/subdomain')) || {}).subdomain || ''; } catch (e) { if (e.status !== 404 && e.status !== 400) throw e; }
  if (!sub) { diz('Criando o seu endereço.'); sub = ((await inPedir('PUT', w + '/subdomain', { subdomain: 'anima-' + seloSorte(4) })) || {}).subdomain; if (!sub) throw new Error('A Cloudflare não deu um endereço para a conta. Tente de novo.'); }
  const end = {};
  for (const [k, nome] of lista) {
    diz('Criando: ' + nome + '. ' + (lista.findIndex((x) => x[0] === k) + 1) + ' de ' + lista.length + '.');
    const J = IN_JEITO[k], ja = ha.find((x) => x.id === 'anima-' + k), codigo = (await (await fetch('servidores/' + k + '.txt')).text()).split(ind.mesaMarca).join('https://anima-mesa.' + sub + '.workers.dev');
    const meta = { main_module: k + '.js', compatibility_date: ind.servidores[k].data, bindings: J.ligados(s).concat({ type: 'plain_text', name: IN_MARCA, text: ind.servidores[k].versao }), keep_bindings: ['secret_text'] };
    if (!ja || !ja.migration_tag) meta.migrations = { new_tag: J.tag, new_sqlite_classes: J.classes };
    else if (ja.migration_tag !== J.tag) throw new Error('O servidor ' + nome + ' que está na conta é de uma versão que este aplicativo não sabe atualizar. Nada foi mudado nele.');
    const p = inPacote(k + '.js', codigo, meta); await inPedir('PUT', w + '/scripts/anima-' + k, p.corpo, p.tipo);
    await inPedir('POST', w + '/scripts/anima-' + k + '/subdomain', { enabled: true }); end[k] = 'https://anima-' + k + '.' + sub + '.workers.dev';
  }
  return end;
}

// ---------------------------------------------------------------- os passos
const inTudo = (s) => IN_SERVIDORES.every(([k]) => (k === 'loja' && s.semLoja) || (s.criados || {})[k]), inUsa = (s) => inTudo(s) && Object.entries(s.criados).every(([k, u]) => SERVICOS.ler()[k] === u);
const IN_PASSOS = [
  ['conta', 'Conta na Cloudflare', (s) => !!(s.temConta || s.conta || s.criados)],
  ['token', 'Permissão para o Ânima criar os servidores', (s) => !!((s.token && s.conta) || inTudo(s))],
  ['bot', 'Bot no Telegram, para a loja', (s) => !!(s.bot || s.semLoja || inUsa(s))],
  ['criar', 'Criar os servidores', (s) => inUsa(s)],
  ['pix', 'Chave Pix', () => !!CFG.pixChave, true],
  ['ligar', 'Ligar a loja', () => !!ljEu(), true],
  ['telegram', 'Avisos no seu Telegram', (s) => !!(s.semAvisos || (ljEu() && lj.dados && lj.dados.telegram)), true]
];
const inPassos = (s) => IN_PASSOS.filter((p) => !p[3] || !s.semLoja);
function inMostrar(foco) {
  const s = inLer(), l = inPassos(s), falta = l.find(([, , feito]) => !feito(s)), atual = l.some(([id]) => id === inst.passo) ? inst.passo : falta ? falta[0] : 'fim', i = l.findIndex(([id]) => id === atual);
  $('in-onde').textContent = falta ? csPlural(l.filter(([, , f]) => f(s)).length, 'passo feito', 'passos feitos') + ', de ' + l.length + '. Pode sair e voltar: eu lembro de onde parou.' : 'Tudo feito.';
  IN_PASSOS.map(([id]) => id).concat('fim').forEach((id) => { $('in-p-' + id).hidden = id !== atual; });
  if (i >= 0) $('in-p-' + atual).querySelector('h3').textContent = 'Passo ' + (i + 1) + ' de ' + l.length + ': ' + l[i][1];
  $('in-lista').replaceChildren(...l.map(([id, nome, f], n) => { const li = document.createElement('li'), b = document.createElement('button'), t = (n + 1) + '. ' + nome + ': ' + (f(s) ? 'feito' : id === atual ? 'é agora' : 'falta'); if (id === atual) { li.textContent = t; return li; } b.type = 'button'; b.textContent = t; b.onclick = () => { inst.passo = id; inMostrar(true); }; li.append(b); return li; }));
  const troca = Object.entries(SERVICOS.ler()).some(([k, u]) => u && k !== 'turn' && (s.criados || {})[k] !== u); $('in-troca').hidden = !troca;
  $('in-criar').textContent = inTudo(s) ? 'Criar de novo, ou atualizar' : 'Criar meu servidor'; $('in-pix-diz').textContent = CFG.pixChave ? 'A chave já está escrita. Confira se é a certa.' : 'Escreva a chave, o nome e a cidade na próxima tela, depois volte para cá.';
  $('in-fim-diz').textContent = s.semLoja ? 'Servidores criados e endereços preenchidos. O link da mesa e os assistentes já podem ser usados.' : 'Servidores criados, endereços preenchidos e loja ligada. O endereço que você divulga é ' + (SERVIDOR_LOJA || '') + '/'; $('in-loja').hidden = !!s.semLoja; $('in-com-loja').hidden = !s.semLoja;
  $('in-esquecer').hidden = !s.token && !s.bot; if (foco) { const h = $('in-p-' + atual).querySelector('h3'); h.focus(); }
}
function inSeguir(fala) { inst.passo = ''; inMostrar(true); if (fala) falar(fala + ' ' + (document.querySelector('#in-agora > div:not([hidden]) h3') || {}).textContent, true); }
PREPARAR.instalar = () => { inst.passo = ''; $('in-estado').textContent = ''; inMostrar(); if (ljEu() && !lj.dados) ljAtualizar().then(() => { if (telaAtual === 'instalar' && !inst.indo) inMostrar(); }).catch(() => {}); };
const inTravar = (id, f) => { $(id).onclick = async () => { if (inst.indo) return; inst.indo = true; try { await f(); } catch (e) { $('in-estado').textContent = e.message; falar(e.message, true); } finally { inst.indo = false; } }; };
const inAbrir = (u) => { if (A.abrirNavegador) A.abrirNavegador(u); else window.open(u, '_blank', 'noopener'); };

$('in-conta-abrir').onclick = () => inAbrir(IN_LINKS.conta); $('in-token-abrir').onclick = () => inAbrir(IN_LINKS.token); $('in-bot-abrir').onclick = () => inAbrir(IN_LINKS.bot);
$('in-conta-tenho').onclick = () => { inPor({ temConta: true }); inSeguir('Certo.'); };
inTravar('in-token-ok', async () => {
  const token = $('in-token').value.replace(/\s+/g, ''); if (!/^[A-Za-z0-9_-]{30,200}$/.test(token)) { $('in-token').focus(); throw new Error('Isso não parece um token da Cloudflare. Copie de novo e cole aqui.'); }
  falar('Conferindo.'); const antes = inLer(); inPor({ token });
  try {
    const v = await inPedir('GET', '/user/tokens/verify'); if (!v || v.status !== 'active') throw new Error('Este token não está ativo. Crie outro.');
    const l = (await inPedir('GET', '/accounts?per_page=20')) || []; if (!l.length) throw new Error('Este token não mostra a sua conta. Crie outro pelo botão, sem tirar nenhuma permissão.');
    const conta = l.length === 1 ? l[0].id : await perguntar('O token alcança mais de uma conta. Em qual criar?', { entre: l.map((c) => [c.id, c.name]) }); if (!l.some((c) => c.id === conta)) throw new Error('Nenhuma conta escolhida.');
    await inPedir('GET', '/accounts/' + conta + '/workers/scripts'); if (antes.conta && antes.conta !== conta) inPor({ criados: undefined }); inPor({ conta });
  } catch (e) { inPor({ token: antes.token, conta: antes.conta }); throw e; }
  $('in-token').value = ''; $('in-estado').textContent = ''; inSeguir('Token certo.');
});
$('in-bot-ok').onclick = () => { const t = $('in-bot').value.replace(/\s+/g, ''); if (!/^\d{5,15}:[A-Za-z0-9_-]{25,80}$/.test(t)) { $('in-bot').focus(); falar('Isso não parece o token do bot. Ele é uma fila de números, dois pontos e mais letras. Copie de novo.', true); return; } inPor({ bot: t, semLoja: undefined }); $('in-bot').value = ''; inSeguir('Guardado.'); };
$('in-bot-sem').onclick = () => { inPor({ semLoja: true, bot: undefined }); inSeguir('Certo, sem loja.'); };
$('in-com-loja').onclick = () => { inPor({ semLoja: undefined }); inSeguir('Vamos à loja.'); };
inTravar('in-criar', async () => {
  const s = inLer(); if (!s.token || !s.conta) { inst.passo = 'token'; inMostrar(true); throw new Error('Falta o token da Cloudflare. Crie um no passo da permissão.'); }
  if (!s.semLoja && !s.bot && !(s.criados || {}).loja) { inst.passo = 'bot'; inMostrar(true); throw new Error('Falta o token do bot, para a loja.'); }
  const antes = SERVICOS.ler(), diz = (t) => { $('in-estado').textContent = t; falar(t); }, troca = !$('in-troca').hidden;
  if (!(await perguntar('Criar os servidores na sua conta da Cloudflare?' + (troca ? ' Os endereços de agora serão trocados: a loja, as mesas e os links do Claude e da Muse de antes ficam no servidor antigo. Se tem loja, guarde antes a Cópia da loja.' : ' Leva de um a três minutos. Fique com o Ânima aberto.'), { sim: 'Criar' }))) return;
  const criados = await inCriar(diz); inPor({ criados }); diz('Criados. Esperando ficarem no ar.');
  const faltam = new Set(Object.keys(criados)); for (let i = 0; i < 30 && faltam.size; i++) { await Promise.all([...faltam].map(async (k) => { if ((await svConferir(k, criados[k])).texto === 'no ar') faltam.delete(k); })); if (faltam.size) await new Promise((f) => setTimeout(f, inst.espera)); if (i % 5 === 4 && faltam.size) falar('Ainda esperando.'); }
  const novo = { mesa: criados.mesa, loja: criados.loja || antes.loja, conector: criados.conector, turn: '' }; if (ljEu() && novo.loja !== antes.loja) guardar(LJ_CHAVE, Object.assign({}, guardado(LJ_CHAVE, {}), { ligada: false }));
  await SERVICOS.por(novo); inPor({ voltar: true }); diz(faltam.size ? 'Criados, com os endereços preenchidos. Ainda não respondem: na primeira vez pode levar alguns minutos. Abrindo de novo.' : 'Tudo no ar, com os endereços preenchidos. Abrindo de novo.'); setTimeout(() => (A.recarregar ? A.recarregar() : location.reload()), 2500);
});
$('in-pix-ir').onclick = () => ir('aj-pagamentos');
inTravar('in-ligar', async () => {
  const s = inLer(); if (!s.bot) { inPor({}); ir('loja'); falar('Cole aqui o token do bot e ligue a loja.'); return; }
  $('lj-token').value = s.bot; await $('lj-ligar').onclick(); if (ljEu()) { $('in-estado').textContent = ''; inSeguir(''); }
});
$('in-tg-ir').onclick = () => ir('loja-ajustes'); $('in-tg-sem').onclick = () => { inPor({ semAvisos: true }); inSeguir('Certo. Dá para ligar depois, em Ajustes da loja.'); };
$('in-loja').onclick = () => ir('loja');
$('in-esquecer').onclick = async () => { if (!(await perguntar('Apagar deste aparelho os tokens da instalação? Os servidores continuam funcionando. Para atualizá-los depois, será preciso criar outro token.', { sim: 'Apagar' }))) return; inPor({ token: undefined, bot: undefined, temConta: true }); inSeguir('Tokens apagados.'); };
$('lj-ir-instalar').onclick = $('sv-ir-instalar').onclick = () => ir('instalar');
if (!A.cloudflare) svTirar('lj-ir-instalar', 'sv-ir-instalar', 'sv-instalar-d'); else BA_TELAS.push('instalar');
// depois de guardar os endereços, a página abre de novo: volta para cá
if (inLer().voltar) { inPor({ voltar: undefined }); setTimeout(() => { if (telaAtual === 'inicio') { ir('instalar'); falar('Endereços guardados.'); } }, 1800); }
