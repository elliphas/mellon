// Cadastro: as assistentes, os apps, os servidores e o repositório de quem usa. Quem guarda e confere é a caixa (servidor/cadastro.mjs); quem pede a digital é o Java.
// Assistentes qualquer pessoa muda. Apps, servidores e repositório são do modo deus, e o Java recusa com ele fechado.
'use strict';
const JEITOS = [['mcp', 'Endereço de conector, como no claude.ai'], ['rest', 'Pedidos com chave, por um programa']], SINOS = [['', 'Nenhuma: confere a caixa por conta própria'], ['rotina', 'Rotina do Claude Code'], ['email', 'E-mail curto']];
const PAPEIS = [['', 'Só conversa'], ['executa', 'Programa: faz os pedidos, como compilar, publicar e anotar'], ['pede', 'Leva o pedido: pede em seu nome, com a senha da liberação']], ARTIGOS = [['', 'Sem artigo: recado de Ana'], ['a', 'Com a: recado da Ana'], ['o', 'Com o: recado do Rui']];
const apelidoDe = (nome) => nome.normalize('NFD').replace(/[^A-Za-z0-9]/g, '').toLowerCase().replace(/^[0-9]+/, '').slice(0, 16);
const copiaCad = () => { const { em, ...c } = structuredClone(CAD); return c; };
const cadAntigo = () => CAD.em === 0 && el('p', { cls: 'cartao resumo', id: 'cd-antigo' }, 'O servidor da caixa ainda é o antigo e não guarda o cadastro. Dá para ver; para mudar, publique a caixa de novo.');
/** Pede a digital, manda o cadastro inteiro e volta para a lista. */
async function guardarCad(c, oque, volta, dito) {
  const r = await tentar(() => pedir('cadastroGuardar', { cadastro: c, em: CAD.em, oque })); if (!r) return false;
  usarCadastro(r); pilha.pop(); await ir(volta, { volta: true }); falar(dito + '.'); return true;
}
/** Um campo por linha: texto, escolha ou marcar. Cada explicação fica ligada ao campo, para o leitor de tela dizer junto. */
function campoCad(id, rotulo, valor, { ops, dica, tipo = 'text', max = 100, so } = {}) {
  const d = dica && el('p', { cls: 'suave', id: id + '-dica' }, dica), at = { id, 'aria-describedby': dica && id + '-dica' };
  if (tipo === 'checkbox') return [el('label', { cls: 'opcao' }, el('input', { ...at, type: 'checkbox', checked: !!valor }), el('span', {}, rotulo)), d];
  const c = ops ? el('select', at, ops.map(([v, t]) => el('option', { value: v, selected: v === valor }, t))) : el('input', { ...at, type: tipo, maxlength: String(max), value: valor || '', readonly: so, autocapitalize: tipo === 'text' && !/nome/.test(id) ? 'none' : null, spellcheck: 'false' });
  return [el('label', { for: id }, rotulo), c, d];
}
const valorCad = (id) => $('#' + id).value.trim();

TELAS.cadastro = async () => {
  if (precisaServidor()) return TELAS.inicio();
  await atualizar(); const papel = (x) => (PAPEIS.find((p) => p[0] === x.papel) || PAPEIS[0])[1].split(':')[0].toLowerCase(), so = CAD.em === 0;
  return [el('h2', {}, 'Cadastro'), el('p', { cls: 'suave' }, 'Fica na sua caixa e vale em todos os seus aparelhos.'), cadAntigo(), el('h3', {}, 'Assistentes'), el('p', {}, 'Podem ser quaisquer assistentes que se conectem à caixa, de uma a seis. Uma programa, outra leva o seu pedido, e as demais só conversam.'), CAD.assistentes.map((x) => larga(x.nome, papel(x), () => ir('cadassistente', { id: x.id }))), !so && CAD.assistentes.length < 6 && botao('Incluir assistente', () => ir('cadassistente'), 'larga'), botao('Chaves das assistentes', () => ir('assistentes'), 'larga'),
    el('h3', {}, 'Trabalho no GitHub'), app.deus ? [larga('Repositório', CAD.repositorio || 'falta dizer', () => ir('cadgithub')), larga('Apps', String(CAD.apps.length), () => ir('cadapps')), larga('Servidores', String(CAD.servidores.length), () => ir('cadservidores'))]
      : [el('p', { cls: 'cartao' }, 'Repositório: ' + (CAD.repositorio || 'nenhum') + '. ' + plural(CAD.apps.length, 'app', 'apps') + ' e ' + plural(CAD.servidores.length, 'servidor', 'servidores') + '. Para mudar, abra o modo deus.'), botao('Ir para o modo deus', () => ir('deus'), 'larga')]];
};
TELAS.cadassistente = async ({ id }) => {
  const velha = CAD.assistentes.find((x) => x.id === id), x = velha || { id: '', nome: '', artigo: '', jeito: 'mcp', sino: '', papel: '' }, so = CAD.em === 0;
  const guardar_ = async () => {
    const n = { id: velha ? id : apelidoDe(valorCad('ca-nome')), nome: valorCad('ca-nome'), artigo: valorCad('ca-artigo'), jeito: valorCad('ca-jeito'), papel: valorCad('ca-papel'), sino: valorCad('ca-sino') }, c = copiaCad(), avisos = [];
    if (!n.nome) { falar('Falta o nome.'); return $('#ca-nome').focus(); } if (!n.id) { falar('O nome precisa ter letras de A a Z.'); return $('#ca-nome').focus(); }
    if (!velha) for (let i = 2, b = n.id; c.assistentes.some((y) => y.id === n.id); i++) n.id = b.slice(0, 14) + i;
    for (const [k, t] of [['papel', { executa: 'programa', pede: 'leva o pedido' }], ['sino', { rotina: 'usa a rotina', email: 'usa o e-mail' }]]) for (const y of c.assistentes) if (n[k] && y.id !== n.id && y[k] === n[k]) { y[k] = ''; avisos.push('Só uma ' + t[n[k]] + ': deixa de ser ' + y.nome + '.'); }
    if (velha && velha.jeito !== n.jeito) avisos.push('Mudar o jeito de entrar tira a chave de agora. Crie outra depois.');
    if (velha && velha.papel !== n.papel) avisos.push('Mudar o que faz tranca a liberação e derruba os pedidos por procuração.');
    if (avisos.length && !await perguntar({ titulo: 'Guardar assim?', texto: avisos, sim: 'Guardar' })) return;
    if (velha) c.assistentes[c.assistentes.findIndex((y) => y.id === id)] = n; else c.assistentes.push(n);
    await guardarCad(c, n.nome, 'cadastro', velha ? n.nome + ' mudou' : n.nome + ' entrou no cadastro. Agora crie a chave, em Chaves das assistentes');
  };
  const tirar = async () => { if (await perguntar({ titulo: 'Tirar ' + x.nome + '?', texto: ['A chave para de valer na hora. Os recados que já existem ficam.', x.papel && 'Tranca a liberação e derruba os pedidos por procuração.'].filter(Boolean), sim: 'Tirar com digital', perigo: true })) { const c = copiaCad(); c.assistentes = c.assistentes.filter((y) => y.id !== id); await guardarCad(c, 'tirar ' + x.nome, 'cadastro', x.nome + ' saiu do cadastro'); } };
  return [el('h2', {}, velha ? x.nome : 'Incluir assistente'), cadAntigo(), campoCad('ca-nome', 'Nome', x.nome, { max: 30, dica: velha ? 'O apelido na caixa é ' + x.id + ', e não muda.' : 'O apelido na caixa sai do nome.' }), campoCad('ca-artigo', 'Como falar o nome', x.artigo, { ops: ARTIGOS }), campoCad('ca-papel', 'O que faz', x.papel, { ops: PAPEIS }), campoCad('ca-jeito', 'Como entra na caixa', x.jeito, { ops: JEITOS }), campoCad('ca-sino', 'Campainha', x.sino, { ops: SINOS, dica: 'A rotina e o e-mail precisam dos segredos no servidor.' }),
    !so && el('div', { cls: 'linha' }, botao('Guardar com digital', guardar_, 'principal'), velha && CAD.assistentes.length > 1 && botao('Tirar ' + x.nome, tirar, 'perigo')), velha && CAD.assistentes.length === 1 && el('p', { cls: 'suave' }, 'A caixa precisa de pelo menos uma: por isso não dá para tirar.')];
};

/** Lista e formulário de apps e de servidores: a mesma forma, com campos diferentes. */
function telaLista(tela_, chave_, titulo, um, incluir, valor, explica) {
  DO_DEUS.set(tela_, titulo); TELAS[tela_] = async () => { await atualizar(); return [el('h2', {}, titulo), el('p', { cls: 'suave' }, explica), cadAntigo(), CAD[chave_].map((x, i) => larga(x.nome, valor(x), () => ir(um, { i }))), CAD.em !== 0 && botao(incluir, () => ir(um), 'larga')]; };
}
const LISTAS = { cadapp: ['apps', 'cadapps', 'app'], cadservidor: ['servidores', 'cadservidores', 'servidor'] };
function telaItem(um, titulo, campos, ler) {
  const [chave_, lista] = LISTAS[um]; DO_DEUS.set(um, titulo);
  TELAS[um] = async ({ i }) => {
    const velho = CAD[chave_][i], x = velho || {};
    const manda = async () => { const n = ler(x); if (!n.nome) { falar('Falta o nome.'); return $('#ci-nome').focus(); } const c = copiaCad(); if (velho) c[chave_][i] = n; else c[chave_].push(n); await guardarCad(c, n.nome, lista, n.nome + (velho ? ' mudou' : ' entrou no cadastro')); };
    const tira = async () => { if (await perguntar({ titulo: 'Tirar ' + x.nome + ' do cadastro?', texto: 'Só sai da lista. Nada é apagado no celular, no GitHub nem no servidor.', sim: 'Tirar com digital', perigo: true })) { const c = copiaCad(); c[chave_].splice(i, 1); await guardarCad(c, 'tirar ' + x.nome, lista, x.nome + ' saiu do cadastro'); } };
    return [el('h2', {}, velho ? x.nome : titulo), cadAntigo(), campos(x), CAD.em !== 0 && el('div', { cls: 'linha' }, botao('Guardar com digital', manda, 'principal'), velho && x.id !== 'caixa' && botao('Tirar ' + x.nome, tira, 'perigo'))];
  };
}
telaLista('cadapps', 'apps', 'Apps do cadastro', 'cadapp', 'Incluir app', (x) => 'pasta ' + x.pasta, 'Os seus apps Android no repositório. Cada um tem uma pasta, e o APK pronto fica em downloads, com o nome da pasta.');
telaItem('cadapp', 'Incluir app', (x) => [campoCad('ci-nome', 'Nome', x.nome, { max: 60 }), campoCad('ci-pasta', 'Pasta no repositório', x.pasta, { max: 40, dica: 'Letras minúsculas, números e traço. O app procura downloads, barra, pasta, ponto apk, e o mesmo nome com ponto json.' }), campoCad('ci-pacote', 'Pacote no Android', x.pacote, { max: 120, dica: 'Como br.exemplo.agenda. É por ele que se confere a versão instalada e o APK baixado. Sem ele, o app não instala.' })],
  () => ({ nome: valorCad('ci-nome'), pasta: valorCad('ci-pasta').toLowerCase(), pacote: valorCad('ci-pacote') }));
telaLista('cadservidores', 'servidores', 'Servidores do cadastro', 'cadservidor', 'Incluir servidor', (x) => (x.id === 'caixa' ? 'esta caixa' : x.endereco ? new URL(x.endereco).hostname : 'sem endereço'), 'O que o app confere na tela Servidores e pede para publicar.');
telaItem('cadservidor', 'Incluir servidor', (x) => [campoCad('ci-nome', 'Nome', x.nome, { max: 60 }),
  x.id === 'caixa' ? el('p', { cls: 'suave' }, 'O endereço da própria caixa muda em Mais, Servidor.') : [campoCad('ci-endereco', 'Endereço', x.endereco, { tipo: 'url', max: 200, dica: 'Começa com https.' }), campoCad('ci-porta', 'Caminho que responde', x.porta || '/', { dica: 'Uma barra, se é a página inicial.' }), campoCad('ci-marca', 'Texto que ele responde', x.marca, { max: 60, dica: 'Serve para saber que é ele mesmo. Vazio: basta responder.' })],
  campoCad('ci-fluxo', 'Fluxo do GitHub que publica', x.fluxo, { dica: 'O nome do arquivo, como publicar.yml. Vazio: sem o botão de pedir para publicar.' }), x.id !== 'caixa' && campoCad('ci-loja', 'É a loja do Ânima: mostrar se está aberta e contar pedidos', x.loja, { tipo: 'checkbox' })],
(x) => { const nome = valorCad('ci-nome'); let id = x.id || apelidoDe(nome) || 'servidor'; if (!x.id) for (let i = 2, b = id; CAD.servidores.some((y) => y.id === id); i++) id = b.slice(0, 14) + i; return x.id === 'caixa' ? { ...x, nome, fluxo: valorCad('ci-fluxo') } : { id, nome, endereco: valorCad('ci-endereco').replace(/\/+$/, ''), porta: valorCad('ci-porta') || '/', marca: valorCad('ci-marca'), fluxo: valorCad('ci-fluxo'), loja: $('#ci-loja').checked }; });

DO_DEUS.set('cadgithub', 'Repositório do GitHub');
TELAS.cadgithub = async () => {
  await atualizar(); const L = [['repositorio', 'Repositório', 'Dono, barra e nome, como fulano/apps. O app lê sem conta: só funciona se ele for público.'], ['principal', 'Branch principal', 'De onde saem as versões. Quase sempre main.'], ['trabalho', 'Branch de trabalho', 'Onde as mudanças são preparadas. Vazio: sem uma separada.'], ['como_publicar', 'Como publicar', 'Uma frase para quem faz os pedidos, como: Rode o fluxo publicar.yml. Vazio: seguir as instruções do repositório.', 200], ['como_testar', 'Como testar', 'O comando, com {pasta} no lugar da pasta do app. Vazio: os testes que o repositório tiver.', 200], ['copia_fluxo', 'Fluxo da cópia de segurança', 'Se houver, aparece o botão em Pedidos grandes.'], ['copia_destino', 'Repositório da cópia', 'Para onde esse fluxo copia.'], ['outros_fluxos', 'Outros fluxos que publicam', 'Nomes separados por espaço, para o Retrato da semana.', 900]];
  return [el('h2', {}, 'Repositório do GitHub'), cadAntigo(), L.map(([k, nome, dica, max]) => campoCad('cg-' + k, nome, k === 'outros_fluxos' ? CAD[k].join(' ') : CAD[k], { dica, max: max || 140 })),
    CAD.em !== 0 && botao('Guardar com digital', async () => { const c = copiaCad(); for (const [k] of L) c[k] = k === 'outros_fluxos' ? valorCad('cg-' + k).split(/[\s,]+/).filter(Boolean) : valorCad('cg-' + k); c.repositorio = c.repositorio.replace(/^https?:\/\/github\.com\//, '').replace(/(\.git)?\/*$/, ''); await guardarCad(c, 'repositório', 'cadastro', 'Repositório guardado'); }, 'principal larga')];
};
