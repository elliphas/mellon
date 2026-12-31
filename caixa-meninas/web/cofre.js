// Cofre: um lugar só para o que é secreto. Minhas senhas (senhas.js e Senhas.java), Senha mestra (trava.js) e Chave da Cloudflare (aqui).
// Nenhum segredo passa pela página: a chave é digitada em janela do Android e só abre com a digital (Nuvem.java). O que se faz com ela está em nuvem.js, dentro de Servidores.
'use strict';
let cofre = null; // o estado da chave da Cloudflare, dito pelo Java
const emMinutos = (ms) => { const m = Math.ceil(ms / 60000); return m <= 1 ? 'menos de 1 minuto' : plural(m, 'minuto', 'minutos'); };
const PERDIDA = 'As digitais deste celular mudaram, e por segurança o Android fechou a chave para sempre. Nada mudou na Cloudflare.', LINK_CHAVES = 'https://dash.cloudflare.com/profile/api-tokens';
const estadoCofre = (c) => (!c.existe ? 'Nenhuma chave da Cloudflare guardada neste celular.' : c.aberto ? 'Chave aberta. Tranca sozinha em ' + emMinutos(c.resta) + '.' : c.perdida ? PERDIDA : c.antiga ? 'A chave ainda está guardada do jeito antigo, com senha. Falta passar para a digital.' + (c.espera ? ' Houve senha errada demais: espere ' + emMinutos(c.espera) + '.' : '') : 'Chave guardada e trancada.');
async function verCofre() { cofre = await pedir('cofreEstado'); return cofre; }
/** Abre a chave, ou cola uma: as janelas são do Android. Com o que deu certo, a mesma tela se refaz. */
async function comChave(acao, dito) { const c = await tentar(() => pedir(acao)); if (!c) return false; cofre = c; await refazer(); falar(dito || estadoCofre(c)); return true; }
const abrirChave = () => comChave('cofreAbrir'), colarChave = () => comChave('cofreCriar', 'Chave guardada e aberta. Daqui em diante, ela abre só com a digital.');
async function trancar() { const c = await tentar(() => pedir('cofreTrancar')); if (c) { cofre = c; await refazer(); falar('Chave trancada.'); } }
const abrirChaves = () => tentar(() => pedir('abrir', { qual: 'chaves' }));

TELAS.cofre = async () => {
  guardar('cofreVisto', true);
  return [el('h2', {}, 'Cofre'), el('p', { cls: 'cartao resumo' }, 'Aqui fica tudo o que é secreto, em três partes.'),
    larga('Minhas senhas', 'de sites, de apps e do que quiser', () => ir('senhas')), larga('Senha mestra', 'para decisões críticas e o modo deus', () => ir('mestra')), larga('Chave da Cloudflare', 'para cuidar dos servidores', () => ir('chavecf')),
    el('p', { cls: 'suave' }, 'Nenhuma assistente abre o que está aqui. Diagnóstico, DNS e versões ficam na aba Servidores.')];
};
TELAS.chavecf = async () => {
  const c = await verCofre(), como = botao('Como criar a chave', () => ir('nuvemchave'), 'larga'), site = botao('Abrir as chaves na Cloudflare', abrirChaves, 'larga'), estado = el('p', { cls: 'cartao resumo', id: 'cf-estado' }, estadoCofre(c));
  const topo = [el('h2', {}, 'Chave da Cloudflare'), el('p', {}, 'Serve para o app conferir e consertar os seus servidores na Cloudflare, e para publicar a caixa sem o GitHub. Se você não faz isso, não precisa dela.'), estado, c.impede && el('p', { cls: 'cartao alerta', id: 'cf-impede' }, c.impede)];
  if (!c.existe) return [topo, el('p', {}, 'Você cria a chave no site da Cloudflare e cola aqui uma vez. Ela fica cifrada neste celular e abre só com a sua digital: o PIN não serve.'), como, !c.impede && botao('Já tenho a chave: colar e guardar', colarChave, 'principal larga')];
  const apagar = botao('Apagar a chave deste celular', async () => { const r = await tentar(() => pedir('cofreApagar')); if (r) { cofre = r; await refazer(); falar('Chave apagada deste celular. Apague também no site da Cloudflare.'); } }, 'perigo larga');
  if (c.antiga) return [topo, el('p', {}, 'Digite a senha antiga uma última vez. A chave continua a mesma, e daqui em diante abre só com a digital. Se você desistir no meio, nada muda.'), !c.impede && botao('Passar para a digital', async () => { const r = await tentar(() => pedir('cofreAbrir')); if (r) { cofre = r; await refazer(); falar('Pronto. A senha antiga não vale mais: a chave agora abre com a digital.'); } }, 'principal larga'),
    el('h3', {}, 'Se esqueceu a senha'), el('p', {}, 'Cole a chave de novo. Se não tem mais o texto dela, crie outra na Cloudflare e apague a antiga lá.'), !c.impede && botao('Esqueci a senha: colar a chave de novo', colarChave, 'larga'), como, site, apagar];
  if (c.perdida) return [topo, el('p', {}, 'Isso acontece quando alguém cadastra ou apaga digitais no Android. Cole a chave de novo. Se não tem mais o texto dela, crie outra na Cloudflare e apague a antiga lá.'), !c.impede && botao('Colar a chave de novo', colarChave, 'principal larga'), como, site, apagar];
  const minutos = async (m) => { const r = await tentar(() => pedir('cofreAjustar', { minutos: m }), 'Guardado.'); if (r) cofre = r; else await refazer('input[name=cf-min]:checked'); };
  return [topo, c.aberto ? [botao('Trancar agora', trancar, 'principal pausa'), larga('Usar a chave', 'diagnóstico, DNS e versões, em Servidores', () => ir('servidores')), opcoes('cf-min', 'Trancar sozinha depois de', [1, 5, 10, 15, 30].map((m) => [m, plural(m, 'minuto', 'minutos')]), c.minutos, minutos)] : !c.impede && botao('Abrir com a digital', abrirChave, 'principal larga'),
    el('h3', {}, 'Trocar ou apagar'), el('p', {}, 'Ao trocar, a guardada só sai depois que a nova entrar. Se cadastrarem outra digital neste celular, a chave deixa de abrir, por segurança, e basta colar de novo.'), !c.impede && botao('Trocar a chave', colarChave, 'larga'), como, site, apagar];
};

// ---------------------------------------------------------------- como criar a chave
// As mesmas permissões de Cloudflare.java (Op): o testar_tela.js confere.
const PERMISSOES = [['Account', 'Workers Scripts', 'Edit', 'ver servidores e versões, e voltar versão'], ['Account', 'Account Analytics', 'Read', 'erros e uso'], ['Zone', 'Zone', 'Read', 'descobrir o domínio e a conta'], ['Zone', 'DNS', 'Edit', 'ver registros e tirar os dois que atrapalham o e-mail'], ['Zone', 'Zone Settings', 'Edit', 'ver e ligar o e-mail do domínio'], ['Zone', 'Cache Purge', 'Purge', 'limpar o cache; pode ficar de fora']];
TELAS.nuvemchave = async () => [el('h2', {}, 'Como criar a chave'), el('div', { cls: 'cartao' }, el('ol', {}, [
  'Toque em Abrir as chaves na Cloudflare e entre na sua conta.', 'Toque em Create Token, e depois em Get started, na parte Custom token, no fim da lista.', 'Em Token name, escreva Valfenda no celular.',
  'Em Permissions, escolha as seis da lista abaixo. Cada linha tem três caixas. Toque em Add more para a próxima.', 'Em Account Resources, escolha Include e a sua conta. Em Zone Resources, escolha Include, Specific zone e o seu domínio.',
  'Em TTL, escolha uma data para a chave vencer. Seis meses é um bom prazo.', 'Toque em Continue to summary e em Create Token. Copie a chave: ela só aparece uma vez.', 'Volte à tela Chave da Cloudflare, toque em colar e guardar, e cole a chave na janela.'].map((t) => el('li', {}, t)))),
  botao('Abrir as chaves na Cloudflare', abrirChaves, 'principal larga', 'Abrir as chaves na Cloudflare, no navegador'), el('p', { cls: 'suave quebra' }, 'Endereço: ' + LINK_CHAVES),
  el('section', { cls: 'cartao' }, el('h3', {}, 'As seis permissões'), el('ol', { id: 'nv-permissoes' }, PERMISSOES.map(([a, b, c, d]) => el('li', {}, el('strong', {}, a + ', ' + b + ', ' + c), '. Para ' + d + '.')))),
  el('section', { cls: 'cartao alerta' }, el('h3', {}, 'Cuide desta chave'), el('p', {}, 'Ela pode trocar o código dos servidores e mexer no DNS. Este app só faz o que está nos botões, mas quem copiar a chave pode fazer mais. Não mande por recado nem por mensagem.'), el('p', {}, 'Depois de guardar, o app tenta esvaziar a área de transferência. Se o seu teclado tem histórico de cópias, apague de lá também.'), el('p', {}, 'Se perder o celular, apague a chave nesse mesmo endereço: ela para de valer na hora.')),
  el('p', { cls: 'suave' }, 'O site da Cloudflare pode mudar os nomes dos botões. A lista de permissões é o que importa.')];
