// Ânima: os problemas que clientes relatam na página ("Algo deu errado?"), dentro da loja. Carregado depois de loja.js. No servidor: loja/relatos.mjs.
//
// Regras:
//   O texto chega fechado e só este aparelho abre. O que vai para a Muse é outra cópia, só com Relatos ligado na caixa da Muse ou na ponte da loja.
//   Nada daqui sai sozinho. Mudar a situação aparece na página de quem relatou; apagar tira dos dois lados.
'use strict';

const lrRelatos = () => (lj.dados && lj.dados.relatos) || []; // loja antiga no ar não manda a lista
const lrEsperam = () => lrRelatos().filter((r) => ['novo', 'triado'].includes(r.estado));
const LR_MUSE = { vai: 'A Muse ainda não triou.', triou: 'A Muse já triou.', tirado: 'A Muse não lê mais.', '': 'Não vai para a Muse.' };
/** O que a primeira tela da loja mostra. */
const lrAviso = () => {
  const l = lrEsperam(), u = l.filter((r) => LJ_RELATO.areas[r.area].urgente).length; if (!l.length) return [];
  return [ljEl('h3', {}, 'Problemas relatados'), ljBotao('Ver ' + csPlural(l.length, 'relato', 'relatos') + (u ? ', ' + csPlural(u, 'urgente', 'urgentes') : ''), () => ir('loja-relatos'), u ? 'principal' : '')];
};
async function lrCartao(r) {
  const o = await ljAbrirSelo('r' + r.numero + r.cif.slice(-12), r.cif), a = LJ_RELATO.areas[r.area], rot = ': relato ' + r.numero, fazer = (nome, estado) => r.estado !== estado && ljBotao(nome + rot, () => ljFazer({ acao: 'relato', numero: r.numero, estado }));
  return ljEl('div', { classe: 'barra-consulta' }, ljEl('h4', {}, 'Relato ' + r.numero + ', ' + a.nome + (a.urgente ? ', urgente' : '')),
    ljP('De ' + ljNome(r.cid) + ', em ' + ljQuando(r.quando) + '. Situação: ' + LJ_RELATO.estados[r.estado].nome + '. ' + LR_MUSE[r.ia]),
    ljP(o ? o.texto : 'Não consigo abrir neste aparelho. Quando a pessoa abrir a página dela, o relato se ajusta sozinho.', 'texto-loja'),
    r.pedido && ljPedidoDe(r.pedido) && ljBotao('Ver o pedido' + rot, () => ljAbrirPedido(r.pedido)),
    fazer('Em análise', 'analise'), fazer('Resolvido', 'resolvido'), fazer('Não é bug', 'naoebug'),
    ljBotao('Apagar' + rot, async () => { if (await perguntar('Apagar o relato ' + r.numero + '? Some daqui e da página da pessoa.' + (r.ia === 'triou' ? ' O que a Muse já leu continua com ela.' : ''), { sim: 'Apagar' })) await ljFazer({ acao: 'apagarRelato', numero: r.numero }); }, 'perigo'));
}
LJ_TELAS['loja-relatos'] = async () => {
  const l = lrRelatos(), fim = (r) => !!LJ_RELATO.estados[r.estado].fim, ab = await Promise.all(l.filter((r) => !fim(r)).map(lrCartao)), fe = await Promise.all(l.filter(fim).map(lrCartao));
  if (telaAtual !== 'loja-relatos') return;
  ljPor('lr-lista', [lj.dados && !lj.dados.relatos && ljP('A loja que está no ar ainda não recebe relatos. É preciso publicar a loja nova.'), ljEl('h3', {}, 'Abertos'), ab.length ? ab : ljP('Nenhum relato aberto.'), fe.length && ljEl('h3', {}, 'Encerrados'), fe]);
};
PREPARAR['loja-relatos'] = () => ljAbrir('loja-relatos');
$('lj-ir-relatos').onclick = () => ir('loja-relatos');
ljTravar('lr-atualizar', async () => { falar('Buscando.'); await ljAtualizar(); const n = lrEsperam().length; falar(n ? csPlural(n, 'relato espera', 'relatos esperam') + ' você.' : 'Nenhum relato novo.'); });
$('lr-muse').onclick = () => ir(muAtiva() ? 'muse-funcoes' : 'loja-ponte'); // a caixa vem antes: a ponte é o outro jeito
