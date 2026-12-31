// O cofre, as ações na Cloudflare e os pedidos grandes. A chave e a senha nunca passam por aqui: são digitadas em janelas do Android (Nuvem.java).
// A página só diz qual ação e sobre o quê. Quem monta o pedido, mostra o que vai mudar e pede confirmação é o Java. Nada aqui nasce de um recado.
'use strict';
let cofre = null;
const emMinutos = (ms) => { const m = Math.ceil(ms / 60000); return m <= 1 ? 'menos de 1 minuto' : plural(m, 'minuto', 'minutos'); };
const estadoCofre = (c) => (!c.existe ? 'Ainda não há cofre neste celular.' : c.aberto ? 'Cofre aberto. Tranca sozinho em ' + emMinutos(c.resta) + '.' : 'Cofre trancado.' + (c.espera ? ' Houve senha errada demais: espere ' + emMinutos(c.espera) + '.' : ''));
async function verCofre() { cofre = await pedir('cofreEstado'); return cofre; }
async function destrancar() { const c = await tentar(() => pedir('cofreAbrir')); if (!c) return false; cofre = c; return true; }
async function trancar() { const c = await tentar(() => pedir('cofreTrancar')); if (c) { cofre = c; await ir('nuvem', { volta: true }); falar('Cofre trancado.'); } }
const abrirChaves = () => tentar(() => pedir('abrir', { qual: 'chaves' }));
const LINK_CHAVES = 'https://dash.cloudflare.com/profile/api-tokens';

/** O que toda tela da nuvem mostra quando o cofre está fechado, em vez do conteúdo. */
async function semCofre(titulo, nome) {
  const c = await verCofre(); if (c.aberto) return null;
  return [el('h2', {}, titulo), el('p', { cls: 'cartao resumo' }, estadoCofre(c)), c.existe ? botao('Destrancar', async () => { if (await destrancar()) { await ir(nome, { ...dados, volta: true }); falar(estadoCofre(cofre)); } }, 'principal larga') : botao('Criar o cofre', () => ir('nuvem'), 'principal larga')];
}
const botaoTrancar = () => botao('Trancar agora', trancar, 'larga');
/** Mostra as partes que o Java montou, sempre como texto. */
const partesDaNuvem = (r) => (r.partes || []).map((p) => el('section', { cls: 'cartao' + (p.alerta ? ' alerta' : '') }, el('h3', {}, p.titulo + (p.alerta ? ', precisa de atenção' : '')), el('ul', {}, p.itens.map((i) => el('li', {}, i)))));
/** Uma tela que pergunta à Cloudflare: abre logo, mostra quando chega e fala o resumo. */
function consulta(espera, buscar) {
  const resumo = el('p', { cls: 'cartao resumo', id: 'nv-resumo' }, espera), corpo = el('div', {}), x = { resumo, corpo, dito: espera, vez: 0 };
  x.fazer = async () => {
    const minha = ++x.vez; escreveNaTela(resumo, espera); let r;
    try { r = await buscar(); } catch (e) { r = { fala: 'Não deu: ' + semPonto(e.message) + '.', partes: [] }; }
    if (minha !== x.vez || !resumo.isConnected) return null;
    x.dito = r.fala; escreveNaTela(resumo, r.fala); corpo.replaceChildren(...partesDaNuvem(r)); falar(r.fala, true); return r;
  };
  x.botoes = el('div', { cls: 'linha' }, botao('Conferir de novo', () => { falar(espera); x.fazer(); }, 'principal'), botao('Ouvir', () => ouvir([{ quem: 'dono', texto: x.dito }])));
  setTimeout(() => x.fazer(), 0); return x;
}
OUVINTES.cofre = () => { const era = cofre && cofre.aberto; cofre = { ...cofre, aberto: false, resta: 0 }; if (/^nuvem/.test(atual) && atual !== 'nuvemchave' && atual !== 'nuvemparar' && era) { pilha.length = 0; ir('nuvem', { volta: true }).then(() => falar('O tempo acabou. Cofre trancado.')); } else if (era) falar('Cofre trancado.'); };

// ---------------------------------------------------------------- a porta de entrada
const ACOES_NUVEM = [['nuvemdiag', 'Diagnóstico geral', 'servidores, e-mail, DNS, erros e uso'], ['nuvemdns', 'DNS e e-mail do domínio', 'ver e consertar'], ['nuvemerros', 'Erros e uso'], ['nuvemversoes', 'Voltar versão de um servidor'], ['nuvemcache', 'Limpar o cache']];
TELAS.nuvem = async () => {
  const c = await verCofre(); let topo;
  if (!c.existe) topo = [el('div', { cls: 'cartao' }, el('p', { cls: 'resumo' }, estadoCofre(c)), el('p', {}, 'O cofre guarda uma chave da Cloudflare, criada por você, cifrada com uma senha que só você sabe. Com ele aberto, o celular confere e conserta coisas direto na Cloudflare.'), el('p', {}, 'Se esquecer a senha, não há como recuperar: apague o cofre e crie outra chave.')),
    botao('Primeiro, como criar a chave', () => ir('nuvemchave'), 'larga'), botao('Já tenho a chave: criar o cofre', async () => { const n = await tentar(() => pedir('cofreCriar')); if (n) { cofre = n; await refazer(); falar('Cofre criado e aberto. A chave está cifrada neste celular.'); } }, 'principal larga')];
  else if (!c.aberto) topo = [el('p', { cls: 'cartao resumo', id: 'nv-cofre' }, estadoCofre(c)), botao('Destrancar', async () => { if (await destrancar()) { await refazer(); falar(estadoCofre(cofre)); } }, 'principal pausa')];
  else topo = [el('p', { cls: 'cartao resumo', id: 'nv-cofre' }, estadoCofre(c)), botao('Trancar agora', trancar, 'principal pausa'), ...ACOES_NUVEM.map(([id, nome, valor]) => larga(nome, valor || '', () => ir(id)))];
  return [el('h2', {}, 'Cofre e nuvem'), topo, el('h3', {}, 'Sem precisar do cofre'), larga('Pedidos grandes', 'compilar, testar e copiar', () => ir('pesados')), larga('Modo manutenção', '', () => ir('nuvemparar')), c.existe && [larga('Como criar a chave', '', () => ir('nuvemchave')), larga('Ajustes do cofre', '', () => ir('nuvemcofre'))],
    el('p', { cls: 'suave' }, 'Os recados da caixa não chegam até aqui: nenhuma assistente abre o cofre nem aciona estes botões.')];
};
TELAS.nuvemcofre = async () => {
  const c = await verCofre(); if (!c.existe) return TELAS.nuvem();
  const guarda = async (o, foco) => { const r = await tentar(() => pedir('cofreAjustar', { minutos: cofre.minutos, digital: cofre.digital, ...o }), 'Guardado.'); if (r) cofre = r; else { await refazer(foco); } };
  const d = el('input', { type: 'checkbox', id: 'cf-digital', checked: c.digital }); d.addEventListener('change', () => guarda({ digital: d.checked }, '#cf-digital'));
  return [el('h2', {}, 'Ajustes do cofre'), el('p', { cls: 'cartao resumo' }, estadoCofre(c)),
    c.aberto ? [opcoes('cf-min', 'Trancar sozinho depois de', [1, 5, 10, 15, 30].map((m) => [m, plural(m, 'minuto', 'minutos')]), c.minutos, (m) => guarda({ minutos: m }, 'input[name=cf-min]:checked')), el('label', { cls: 'opcao' }, d, el('span', {}, 'Depois da senha, pedir também a digital ou o bloqueio do celular')), el('p', { cls: 'suave' }, 'A digital é uma confirmação a mais. Ela nunca substitui a senha. O cofre também tranca quando o app fecha.'), botaoTrancar()]
      : botao('Destrancar para mudar', async () => { if (await destrancar()) { await refazer(); falar(estadoCofre(cofre)); } }, 'principal larga'),
    el('h3', {}, 'Recomeçar'), el('p', {}, 'Para trocar a senha ou a chave, ou se esqueceu a senha: apague o cofre e crie outro, com uma chave nova. Apague a antiga no site da Cloudflare.'),
    botao('Apagar o cofre', async () => { const r = await tentar(() => pedir('cofreApagar')); if (r) { cofre = r; pilha.length = 0; await ir('nuvem', { volta: true }); falar('Cofre apagado deste celular. Apague também a chave no site da Cloudflare.'); } }, 'perigo larga'), botao('Abrir as chaves na Cloudflare', abrirChaves, 'larga')];
};

// ---------------------------------------------------------------- como criar a chave
// As mesmas permissões de Cloudflare.java (Op): o testar_tela.js confere.
const PERMISSOES = [['Account', 'Workers Scripts', 'Edit', 'ver servidores e versões, e voltar versão'], ['Account', 'Account Analytics', 'Read', 'erros e uso'], ['Zone', 'Zone', 'Read', 'descobrir o domínio e a conta'], ['Zone', 'DNS', 'Edit', 'ver registros e tirar os dois que atrapalham o e-mail'], ['Zone', 'Zone Settings', 'Edit', 'ver e ligar o e-mail do domínio'], ['Zone', 'Cache Purge', 'Purge', 'limpar o cache; pode ficar de fora']];
TELAS.nuvemchave = async () => [el('h2', {}, 'Como criar a chave'), el('div', { cls: 'cartao' }, el('ol', {}, [
  'Toque em Abrir as chaves na Cloudflare e entre na sua conta.', 'Toque em Create Token, e depois em Get started, na parte Custom token, no fim da lista.', 'Em Token name, escreva Valfenda no celular.',
  'Em Permissions, escolha as seis da lista abaixo. Cada linha tem três caixas. Toque em Add more para a próxima.', 'Em Account Resources, escolha Include e a sua conta. Em Zone Resources, escolha Include, Specific zone e o seu domínio.',
  'Em TTL, escolha uma data para a chave vencer. Seis meses é um bom prazo.', 'Toque em Continue to summary e em Create Token. Copie a chave: ela só aparece uma vez.', 'Volte aqui, toque em Criar o cofre e cole a chave na janela.'].map((t) => el('li', {}, t)))),
  botao('Abrir as chaves na Cloudflare', abrirChaves, 'principal larga', 'Abrir as chaves na Cloudflare, no navegador'), el('p', { cls: 'suave quebra' }, 'Endereço: ' + LINK_CHAVES),
  el('section', { cls: 'cartao' }, el('h3', {}, 'As seis permissões'), el('ol', { id: 'nv-permissoes' }, PERMISSOES.map(([a, b, c, d]) => el('li', {}, el('strong', {}, a + ', ' + b + ', ' + c), '. Para ' + d + '.')))),
  el('section', { cls: 'cartao alerta' }, el('h3', {}, 'Cuide desta chave'), el('p', {}, 'Ela pode trocar o código dos servidores e mexer no DNS. Este app só faz o que está nos botões, mas quem copiar a chave pode fazer mais. Não mande por recado nem por mensagem.'), el('p', {}, 'Depois de guardar, o app tenta esvaziar a área de transferência. Se o seu teclado tem histórico de cópias, apague de lá também.'), el('p', {}, 'Se perder o celular, apague a chave nesse mesmo endereço: ela para de valer na hora.')),
  el('p', { cls: 'suave' }, 'O site da Cloudflare pode mudar os nomes dos botões. A lista de permissões é o que importa.')];

// ---------------------------------------------------------------- diagnóstico e números
TELAS.nuvemdiag = async () => {
  const f = await semCofre('Diagnóstico geral', 'nuvemdiag'); if (f) return f;
  const x = consulta('Conferindo tudo. Pode levar um minuto.', async () => {
    const [s, n] = await Promise.all([Promise.all(SERVIDORES.map(([id]) => pedir('conferir', { id }).catch((e) => ({ id, ok: false, motivo: semPonto(e.message) })))), pedir('nuvemDiagnostico')]), fala = resumoServidores(s);
    return { fala: fala + ' ' + n.fala, partes: [{ titulo: 'Servidores', alerta: s.some((r) => !r.ok), itens: s.map((r) => nomeDe(r.id) + ': ' + (r.ok ? 'no ar, respondeu em ' + tempo(r.ms) : r.semInternet ? 'não sei, sem internet' : 'fora do ar, ' + semPonto(r.motivo)) + '.') }, ...n.partes] };
  });
  return [el('h2', {}, 'Diagnóstico geral'), x.resumo, x.botoes, x.corpo, botao('DNS e e-mail do domínio', () => ir('nuvemdns'), 'larga'), botaoTrancar(), el('p', { cls: 'suave' }, 'Isto só lê: nada muda.')];
};
TELAS.nuvemerros = async ({ horas = 24 }) => {
  const f = await semCofre('Erros e uso', 'nuvemerros'); if (f) return f; let h = horas;
  const x = consulta('Buscando os números.', () => pedir('nuvemErros', { horas: h }));
  return [el('h2', {}, 'Erros e uso'), x.resumo, x.botoes, opcoes('nv-horas', 'Erros de quanto tempo', [[1, 'Última hora'], [6, 'Últimas 6 horas'], [24, 'Últimas 24 horas']], h, (v) => { h = dados.horas = v; x.fazer(); }), x.corpo, botaoTrancar()];
};

// ---------------------------------------------------------------- domínio
/** Com mais de um domínio na chave, pergunta qual. */
function escolherDominio(l, zona, nome) { if (l.length < 2) return el('p', {}, 'Domínio: ' + l[0].nome + '.'); const s = escolha('nv-zona', 'Domínio', l.map((d) => [d.id, d.nome]), zona); s[1].addEventListener('change', () => ir(nome, { zona: s[1].value, volta: true, foco: '#nv-zona' })); return s; }
const SEM_DOMINIO = 'A chave não enxerga nenhum domínio. Na Cloudflare, inclua o domínio em Zone Resources.';
TELAS.nuvemdns = async ({ zona }) => {
  const f = await semCofre('DNS e e-mail do domínio', 'nuvemdns'); if (f) return f;
  const l = await pedir('nuvemDominios'); if (!l.length) return [el('h2', {}, 'DNS e e-mail do domínio'), el('p', { cls: 'cartao' }, SEM_DOMINIO), botao('Como criar a chave', () => ir('nuvemchave'))];
  const z = l.some((d) => d.id === zona) ? zona : l[0].id;
  const conserta = async () => { falar('Conferindo antes de mudar.'); const r = await tentar(() => pedir('nuvemEmailConsertar', { zona: z })); if (r) { await x.fazer(); falar(r.fala); } else x.fazer(); };
  const x = consulta('Lendo o DNS e o e-mail.', async () => {
    const [e, d] = await Promise.all([pedir('nuvemEmail', { zona: z }).catch((erro) => ({ erro: semPonto(erro.message) })), pedir('nuvemDns', { zona: z })]);
    const cartao = e.erro ? el('section', { cls: 'cartao alerta' }, el('h3', {}, 'E-mail do domínio'), el('p', {}, 'Não consegui ver: ' + e.erro + '.')) : el('section', { cls: 'cartao' + (e.pronto ? '' : ' alerta') }, el('h3', {}, 'E-mail do domínio'), el('p', {}, e.fala), e.passos.length > 0 && [el('p', {}, 'O conserto faria isto:'), el('ol', {}, e.passos.map((p) => el('li', {}, p))), botao('Consertar o e-mail', conserta, 'principal larga', 'Consertar o e-mail, com confirmação')], e.avisos.length > 0 && el('ul', {}, e.avisos.map((a) => el('li', {}, a))));
    return { fala: (e.erro ? 'Não consegui ver o e-mail: ' + e.erro + '.' : e.fala) + ' ' + d.fala, partes: d.partes, email: cartao };
  });
  const antes = x.fazer, lugar = el('div', {}); x.fazer = async () => { const r = await antes(); if (r) lugar.replaceChildren(r.email || ''); return r; };
  return [el('h2', {}, 'DNS e e-mail do domínio'), escolherDominio(l, z, 'nuvemdns'), x.resumo, x.botoes, lugar, x.corpo, botaoTrancar(), el('p', { cls: 'suave' }, 'O conserto só tira dois registros, o MX nulo e o SPF que recusa tudo, e pede à Cloudflare para pôr os dela. Qualquer outro registro fica como está. Para mudar o resto, use o site da Cloudflare.')];
};
TELAS.nuvemcache = async ({ zona }) => {
  const f = await semCofre('Limpar o cache', 'nuvemcache'); if (f) return f;
  const l = await pedir('nuvemDominios'); if (!l.length) return [el('h2', {}, 'Limpar o cache'), el('p', { cls: 'cartao' }, SEM_DOMINIO)]; const z = l.some((d) => d.id === zona) ? zona : l[0].id;
  return [el('h2', {}, 'Limpar o cache'), el('div', { cls: 'cartao' }, el('p', {}, 'A Cloudflare guarda cópias das páginas do domínio para abrir mais rápido. Limpar joga fora só essas cópias: nada do site é apagado.'), el('p', {}, 'Use quando você publicou e o site ainda mostra o antigo. Os servidores com endereço workers.dev não passam por este cache: para eles, isto não muda nada.')), escolherDominio(l, z, 'nuvemcache'),
    botao('Limpar o cache', async () => { const r = await tentar(() => pedir('nuvemCache', { zona: z })); if (r) falar(r.fala); }, 'principal larga', 'Limpar o cache, com confirmação'), botaoTrancar()];
};

// ---------------------------------------------------------------- voltar versão de um servidor
TELAS.nuvemversoes = async ({ conta, worker }) => {
  const f = await semCofre('Voltar versão de um servidor', 'nuvemversoes'); if (f) return f;
  if (!worker) { const l = await pedir('nuvemWorkers'); return [el('h2', {}, 'Voltar versão de um servidor'), el('p', {}, l.length ? 'Escolha o servidor. Ver as versões não muda nada.' : 'A chave não enxerga nenhum servidor nesta conta.'), l.map((w) => larga(w.nome, '', () => ir('nuvemversoes', { conta: w.conta, worker: w.nome }))), botaoTrancar()]; }
  const r = await pedir('nuvemVersoes', { conta, worker }), nome = (v) => (v.numero ? 'Versão ' + v.numero : 'Versão sem número') + ', publicada em ' + dataHora(Date.parse(v.quando));
  const agora = 'No ar: ' + r.agora.map((v) => nome(v) + (r.agora.length > 1 ? ', com ' + v.parte + ' por cento dos pedidos' : '')).join('; e ') + '.';
  const volta = async () => { const v = $('input[name=nv-versao]:checked').value; const x = await tentar(() => pedir('nuvemVoltar', { versao: v })); if (x) { await refazer(); falar(x.fala); } else refazer('#nv-voltar'); };
  return [el('h2', {}, 'Voltar versão: ' + worker), el('p', { cls: 'cartao resumo' }, agora), r.antes.length ? [opcoes('nv-versao', 'Voltar para', r.antes.map((v, i) => [v.id, nome(v) + (i ? '' : ', a anterior')]), r.antes[0].id), el('button', { type: 'button', id: 'nv-voltar', cls: 'perigo larga', ao: volta }, 'Voltar para a versão escolhida')] : el('p', { cls: 'cartao' }, 'Não há versão anterior guardada na Cloudflare. Não dá para voltar.'),
    el('section', { cls: 'cartao alerta' }, el('h3', {}, 'Antes de voltar'), el('p', {}, 'O app pede duas confirmações. A troca vale na hora, para quem usa o servidor.'), el('p', {}, 'Só o código volta. Os dados ficam como estão: se a versão nova mudou a forma de guardar, a antiga pode falhar. Para ir de novo à versão nova, peça para publicar em Servidores.')), botao('Outro servidor', () => ir('nuvemversoes', { volta: true }), 'larga'), botaoTrancar()];
};
TELAS.nuvemparar = async () => [el('h2', {}, 'Modo manutenção'), el('div', { cls: 'cartao' }, el('p', { cls: 'resumo' }, 'Não há um botão de manutenção pela nuvem.'), el('p', {}, 'Para mostrar um aviso no lugar dos servidores, a Cloudflare exige publicar outro código por cima ou desligar o endereço. As duas coisas param pedidos de verdade, e um erro no meio deixaria tudo fora do ar. Por isso o app não faz.'), el('p', {}, 'O que já existe e é seguro: a caixa' + (aLoja() ? ' e a loja têm a própria pausa.' : ' tem a própria pausa.'))), botao('Pausar a caixa', () => ir('silencio'), 'larga'), aLoja() && botao('Pausar ou reabrir a loja', () => ir('pausarloja'), 'larga')];

// ---------------------------------------------------------------- pedidos grandes: vão pela caixa, e quem faz é Claude (os textos estão no CONTEXTO.md: mude nos dois)
const PEDIDO = () => 'Pedido fixo do app ' + NOME_DO_APP + ', do tipo rotina, feito por mim. ', DEPOIS = ' Responda neste assunto. ';
/** A mesma frase do servidor (textos.mjs). */
const comoPublicar = () => { const usa = /^Use /.test(CAD.como_publicar), t = CAD.como_publicar.replace(/[.\s]+$/, '') || 'Siga as instruções de publicação do repositório'; return t + (usa ? '' : ',') + ' com o que já está ' + (CAD.trabalho ? 'na branch ' + CAD.trabalho : 'no repositório'); };
FIXOS.compilar = { feito: /^\W*compilad[ao](?![\p{L}])/iu, titulo: (d) => 'Compilar: ' + d.app, texto: (d) => PEDIDO() + 'Compile e publique ' + d.app + ' (pasta ' + d.pasta + ') do repositório ' + CAD.repositorio + ', uma vez. É a minha ordem direta para este app, e só para ele. ' + comoPublicar() + ': não faça mudança nova no código. Se os testes falharem ou não houver nada novo, não publique e me diga.' + DEPOIS + 'Comece com Compilado e a versão, só depois de o fluxo do GitHub terminar certo, ou com Não compilei e o motivo.' };
FIXOS.testar = { feito: /^\W*testad[ao](?![\p{L}])/iu, titulo: (d) => 'Rodar testes: ' + d.app, texto: (d) => PEDIDO() + 'Rode os testes de ' + d.app + ' (pasta ' + d.pasta + ') do repositório ' + CAD.repositorio + (CAD.trabalho ? ', na branch ' + CAD.trabalho : '') + ', ' + (CAD.como_testar ? 'com ' + CAD.como_testar.replaceAll('{pasta}', d.pasta) : 'do jeito que ele indicar') + '. Só teste: não conserte, não compile e não publique.' + DEPOIS + 'Comece com Testado, se os testes foram até o fim, e diga em até três frases o que passou e o que falhou, ou com Não testei e o motivo.' };
FIXOS.copiar = { feito: /^\W*copiad[ao](?![\p{L}])/iu, titulo: () => 'Cópia de segurança', texto: () => PEDIDO() + 'Rode uma vez o fluxo ' + CAD.copia_fluxo + ' do repositório ' + CAD.repositorio + ', na ' + CAD.principal + ', que copia o repositório' + (CAD.copia_destino ? ' para ' + CAD.copia_destino : '') + '. Não mude nada no código e não rode outro fluxo.' + DEPOIS + 'Comece com Copiado, só depois de o fluxo terminar certo, ou com Não copiei e o motivo.' };
const GRANDES = [['compilar', 'Compilado'], ['testar', 'Testado'], ['copiar', 'Copiado']];
TELAS.pesados = async () => {
  if (precisaServidor()) return TELAS.inicio();
  const apps = await pedir('apps'), q = escolha('pg-app', 'Qual app', [['', 'Escolha o app'], ...apps.map((a) => [a.id, a.nome])], dados.app || ''), corpo = el('div', {});
  const listar = async () => {
    let l; try { l = (await Promise.all(GRANDES.map(async ([t, feito]) => (await lerFixos(t)).map((x) => ({ ...x, dito: feito }))))).flat().sort((a, b) => b.quando - a.quando).slice(0, 15); } catch (e) { corpo.replaceChildren(el('p', { cls: 'cartao' }, 'Não consegui ver as respostas: ' + e.message)); return null; }
    corpo.replaceChildren(...(l.length ? l.map((x) => el('article', { cls: 'cartao pedido' + (x.feito ? ' feito' : '') }, el('h3', {}, x.titulo), el('p', { cls: 'sv-estado' }, x.feito ? x.dito + nos(', disse Claude ') + ha(x.resposta.quando) + '.' : x.resposta ? nos('Claude respondeu, mas não disse que está feito.') : 'Pedido enviado ' + ha(x.quando) + nos('. Claude ainda não respondeu.')), x.resposta && el('p', { cls: 'quebra' }, x.resposta.texto.length > 400 ? x.resposta.texto.slice(0, 400) + '…' : x.resposta.texto), botao('Ver a conversa', () => ir('assunto', { id: x.id, titulo: x.titulo }), '', 'Ver a conversa: ' + x.titulo))) : [el('p', { cls: 'suave' }, 'Nenhum pedido enviado deste celular.')]));
    return l;
  };
  const mandar = async (tipo, ev) => {
    const b = ev.currentTarget, a = apps.find((x) => x.id === q[1].value); if (tipo !== 'copiar' && !a) { falar('Escolha o app.'); return q[1].focus(); }
    if (tipo === 'compilar') { if (!await perguntar({ titulo: 'Compilar e publicar ' + a.nome + '?', texto: ['Isto publica uma versão nova. Quem usa ' + a.nome + ' recebe a atualização.', nos('Vai o que já está pronto na branch de trabalho. Quem faz é Claude, no GitHub. O app só manda o pedido.')], sim: 'Pedir com digital' }) || !await tentar(() => pedir('confirmarCompilar', { id: a.id }))) return; }
    else if (!await perguntar({ titulo: tipo === 'testar' ? 'Rodar os testes de ' + a.nome + '?' : 'Fazer a cópia de segurança?', texto: tipo === 'testar' ? nos('Claude roda os testes e conta o resultado. Nada é publicado.') : nos('Claude roda o fluxo que copia o repositório dos apps para o repositório de reserva. Os dados da loja e do celular não entram nesta cópia.'), sim: 'Mandar o pedido' })) return;
    b.disabled = true; const r = await tentar(() => mandarFixo(tipo, a ? { app: a.nome, pasta: a.id } : {})); b.disabled = false; b.focus(); if (!r) return; await listar(); falar(depoisDeMandar('Ainda não foi feito.'));
  };
  setTimeout(listar, 0); q[1].addEventListener('change', () => { dados.app = q[1].value; });
  return [el('h2', {}, 'Pedidos grandes'), el('p', { cls: 'suave' }, nos('O que é pesado não roda no celular, e este app não guarda chave do GitHub. O pedido vai para Claude pela caixa. Só aparece como feito quando Claude disser.')), q,
    el('div', { cls: 'linha' }, botao('Rodar testes', (ev) => mandar('testar', ev)), botao('Compilar um app', (ev) => mandar('compilar', ev), 'principal', 'Compilar um app e publicar')), CAD.copia_fluxo && botao('Cópia de segurança', (ev) => mandar('copiar', ev), 'larga'), larga('Publicar um servidor', 'em Servidores', () => ir('servidores')),
    el('h3', {}, 'Pedidos enviados'), el('div', { cls: 'linha' }, botao('Ver se já responderam', async () => { const l = await listar(); if (l) falar(!l.length ? 'Nenhum pedido enviado.' : plural(l.filter((x) => x.feito).length, 'feito', 'feitos') + ', ' + l.filter((x) => !x.resposta).length + ' sem resposta.'); })), corpo];
};
