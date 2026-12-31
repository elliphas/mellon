// Modo deus: as funções de programador, fechadas de fábrica. A página só esconde; quem recusa é o Java (ModoDeus.java), e quem confere a senha é a caixa.
'use strict';
const O_QUE_LIGA = ['Central dos apps: atualizar um ou vários, voltar versão e ver compilações que falharam.', 'Pedidos a Claude: compilar, testar, copiar, anotar ideia e registrar erro.', 'Pedir para publicar um servidor.', 'Em Servidores: diagnóstico, DNS, versões e o resto da sua conta da Cloudflare.', 'Na Liberação da Muse, os alcances Consertar e Procuração completa.', 'Mudar no cadastro os apps, os servidores e o repositório.'];
const oQueLiga = () => O_QUE_LIGA.filter((t) => quemPede() || !/Muse/.test(t)).map(nos);
const SEMPRE_ABERTO = 'Trancar agora, decisões, recados e o que está em Cofre funcionam sempre, com o modo aberto ou fechado.';
/** No lugar da tela de programador, com o modo fechado. Nada foi apagado: diz onde ligar. */
function telaFechada(nome) {
  const m = DO_DEUS.get(nome);
  return [el('h2', {}, m), el('p', { cls: 'cartao resumo' }, 'Isto agora fica no modo deus, que está fechado. Nada seu foi apagado.'), botao('Ir para o modo deus', () => ir('deus'), 'principal larga'), el('p', { cls: 'suave' }, 'Ele abre com a sua senha mestra e a digital, e fica aberto até você fechar.')];
}
async function fecharDeus() { if (!await tentar(() => pedir('deusFechar'))) return; app.deus = false; pilha.length = 0; await ir('deus', { volta: true }); const t = est && est.trava; falar('Modo deus fechado.' + (t && restaTrava(est) && t.alcance !== 'compilar' ? nos(' Atenção: a liberação da Muse que já estava ligada continua. Para acabar com ela, use Trancar agora, em Liberação da Muse.') : '')); }
TELAS.deus = async () => {
  if (precisaServidor()) return TELAS.inicio();
  guardar('deusVisto', true); app = { ...app, ...(await pedir('estadoApp')) };
  const titulo = el('h2', {}, 'Modo deus'), liga = el('div', { cls: 'cartao' }, el('h3', {}, app.deus ? 'O que está ligado' : 'O que ele liga'), el('ul', {}, oQueLiga().map((t) => el('li', {}, t)))), sempre = el('p', { cls: 'suave' }, SEMPRE_ABERTO);
  if (app.deus) return [titulo, el('p', { cls: 'cartao resumo', id: 'de-estado' }, 'Aberto neste celular. Fica assim até você fechar.'), botao('Fechar o modo deus', fecharDeus, 'principal pausa'), liga, sempre];
  let m; try { m = (await atualizar()).mestra; } catch (e) { return [titulo, el('p', { cls: 'cartao resumo', id: 'de-estado' }, 'Fechado. Para abrir, a caixa precisa responder: é ela que confere a senha mestra. ' + e.message), botao('Tentar de novo', () => ir('deus', { volta: true }), 'principal larga'), liga, sempre]; }
  if (!m) return [titulo, el('p', { cls: 'cartao resumo', id: 'de-estado' }, 'Fechado. O servidor da caixa ainda é o antigo e não tem senha mestra. Publique a caixa de novo, pelo GitHub, e volte aqui.'), botao('Abrir a publicação no GitHub', () => tentar(() => pedir('abrir', { qual: 'publicar' })), 'principal larga'), liga, sempre];
  const abrir = async () => {
    const r = await tentar(() => pedir('deusAbrir')); if (!r) return;
    app.deus = true; await ir('deus', { volta: true });
    const ja = guardado('deusAvisado', false); guardar('deusAvisado', true);
    falar('Modo deus aberto.' + (ja ? '' : ' Agora dá para: ' + oQueLiga().join(' ') + ' Fechar é um toque, nesta tela.') + (r.antigo ? ' O servidor ainda é o antigo: nos recados, isto aparece como troca da senha mestra, mas ela continua a mesma.' : ''), true);
  };
  return [titulo, el('p', { cls: 'cartao resumo', id: 'de-estado' }, 'Fechado.' + (m.criada ? '' : ' Para abrir, crie antes a sua senha mestra.')), m.criada ? botao('Abrir, com senha mestra e digital', abrir, 'principal larga') : botao('Criar a senha mestra', () => ir('mestra'), 'principal larga'), liga, sempre,
    el('p', { cls: 'suave' }, 'É para quem cuida do código. Se você só usa a caixa para conversar e decidir, não precisa dele.')];
};
