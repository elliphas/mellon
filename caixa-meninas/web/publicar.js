// Publicar a caixa direto do celular, sem o GitHub. A chave da Cloudflare fica em Mais, Cofre, o código do servidor vem dentro do app, e quem confirma, pede a digital e envia é o Java (CaixaNova.java).
// Não é do modo deus: ele precisa de uma caixa no ar para abrir.
'use strict';
let contaCaixa = '';
const pausa = (ms) => new Promise((f) => setTimeout(f, window.PAUSA_GUIA || ms));
/** Endereço novo pode levar uns minutos para responder. Só diz pronto depois de a caixa reconhecer este celular. */
async function esperarCaixa(endereco) {
  await pedir('servidor', { endereco }); app.servidor = endereco; let erro = '';
  for (let k = 0; k < 16; k++) { try { return await ligarCaixa(endereco); } catch (e) { erro = e.message; if (/não reconheceu/.test(erro) && k > 2) break; if (!k) falar('Publicada. Esperando o endereço responder. Pode levar alguns minutos.'); await pausa(15000); } }
  throw new Error('A caixa foi publicada, mas ainda não respondeu: ' + erro + ' Tente depois em Servidor, Testar.');
}
TELAS.publicarapp = async () => {
  const c = await pedir('cofreEstado'), dito = el('p', { cls: 'cartao', id: 'pa-dito', hidden: true }), titulo = el('h2', {}, 'Publicar pelo app'); cofre = c;
  const diz = (t) => { if (dito.isConnected) { dito.hidden = false; escreveNaTela(dito, t); } falar(t); }, faz = async (b, f) => { b.disabled = true; try { await f(); } catch (e) { if (/trancada/.test(e.message)) { await refazer(); falar(e.message); } else diz(e.message); } finally { b.disabled = false; } };
  const abre = (acao) => async (ev) => faz(ev.currentTarget, async () => { cofre = await pedir(acao); await refazer(); falar(acao === 'cofreCriar' ? 'Chave guardada e aberta.' : 'Chave aberta.'); });
  if (!c.existe) return [titulo, el('p', { cls: 'cartao resumo' }, 'O app cria a sua caixa direto na Cloudflare, no plano grátis, sem conta no GitHub. Você precisa de uma chave da Cloudflare, que fica cifrada só neste celular.'),
    el('h3', {}, 'Primeiro, a conta'), linkGuia('Criar conta na Cloudflare', 'contaCloudflare'), el('p', { cls: 'suave' }, 'Confirme o e-mail que ela manda. Se já tem conta, pule.'), el('h3', {}, 'Depois, a chave'), linkGuia('Criar a chave', 'chave'), el('p', { cls: 'suave' }, 'A permissão certa já vem marcada: Workers Scripts, Edit. Vá até o fim, toque em Continue to summary e em Create Token. Copie a chave: ela aparece uma vez só.'),
    el('h3', {}, 'Por fim, guardar'), botao('Colar a chave e guardar', abre('cofreCriar'), 'principal larga'), el('p', { cls: 'suave' }, 'O Android abre uma janela para a chave e pede a sua digital. O app confere a chave antes de guardar. Ela fica em Mais, Cofre.'), dito];
  if (!c.aberto) return [titulo, el('p', { cls: 'cartao resumo' }, estadoCofre(c)), !c.antiga && !c.perdida && !c.impede && botao('Abrir a chave com a digital', abre('cofreAbrir'), 'principal larga'), larga('Chave da Cloudflare', c.antiga ? 'passar para a digital' : c.perdida ? 'colar de novo' : 'trocar ou apagar', () => ir('chavecf')), dito];
  const v = await pedir('cofreCaixaVer', { conta: contaCaixa }), trancar = botao('Trancar a chave agora', async () => { cofre = await pedir('cofreTrancar'); await refazer(); falar('Trancado.'); }, 'larga');
  if (!v.conta) return [titulo, el('p', { cls: 'cartao resumo' }, 'A chave enxerga mais de uma conta. Em qual fica a caixa?'), v.contas.map((x) => larga(x.nome, '', () => { contaCaixa = x.id; return refazer(); })), trancar, dito];
  contaCaixa = v.conta; const outra = v.contas.length > 1 && botao('Escolher outra conta', () => { contaCaixa = ''; return refazer(); }, 'larga'), topo = [titulo, el('dl', { cls: 'cartao' }, el('dt', {}, 'Conta'), el('dd', {}, v.nome), el('dt', {}, 'Endereço'), el('dd', {}, v.endereco || 'ainda não tem'), el('dt', {}, 'Caixa'), el('dd', {}, !v.existe ? 'ainda não existe' : 'no ar' + (v.noAr ? ', versão ' + v.noAr : '')), el('dt', {}, 'Versão deste app'), el('dd', {}, v.versao))];
  if (v.impede) return [topo, el('p', { cls: 'cartao resumo', id: 'pa-impede' }, v.impede), outra, trancar, dito];
  const publicar = async () => {
    const casa = v.subdominio ? '' : $('#pa-casa').value.trim().toLowerCase(); if (!v.subdominio && !/^[a-z0-9][a-z0-9-]{1,61}[a-z0-9]$/.test(casa)) { $('#pa-casa').focus(); throw new Error('O nome tem de 3 a 63 letras sem acento, números ou traço, sem traço no começo nem no fim.'); }
    const r = await pedir('cofreCaixaPublicar', { conta: v.conta, casa }); diz(r.primeira ? 'A Cloudflare aceitou. Esperando a caixa responder.' : 'A Cloudflare aceitou a versão ' + r.versao + '. Conferindo.'); await esperarCaixa(r.endereco);
    if (r.primeira) { pilha.length = 0; await ir('caixapronta'); falar('Pronto. A caixa está no ar, e este app já está ligado a ela.'); } else { await refazer(); falar('Caixa atualizada para a versão ' + r.versao + '. Os recados continuam lá.'); }
  };
  return [topo, !v.subdominio && campoCad('pa-casa', 'Nome do seu endereço', '', { max: 63, dica: 'A sua conta ainda não tem um. Fica nome, ponto, workers.dev, igual para todos os servidores dela, e é público. Só letras sem acento, números e traço.' }),
    botao(!v.existe ? 'Publicar a caixa' : v.noAr === v.versao ? 'Publicar de novo a mesma versão' : 'Atualizar a caixa', (ev) => faz(ev.currentTarget, publicar), 'principal larga'), dito,
    el('p', { cls: 'suave' }, v.existe ? 'Atualizar troca só o código. Recados, chaves e cadastro ficam.' : 'O app cria só o servidor da caixa e não mexe em mais nada da conta. Por este caminho não há campainha: as assistentes conferem a caixa por conta própria.'),
    v.existe && [el('h3', {}, 'Celular novo'), el('p', { cls: 'suave' }, 'Se o app diz que a caixa não reconhece a sua chave, faça este celular mandar nela. O outro deixa de entrar.'), botao('Fazer este celular mandar na caixa', (ev) => faz(ev.currentTarget, async () => { const r = await pedir('cofreCaixaDono', { conta: v.conta }); await esperarCaixa(r.endereco); diz('Feito. Este celular manda na caixa.'); }), 'larga')], outra, trancar];
};
TELAS.caixapronta = async () => [el('h2', {}, 'A caixa está no ar'), PASSOS[PASSOS.length - 1].corpo(G()), botao('Ir para o Início', () => { pilha.length = 0; ir('inicio'); }, 'larga'), el('p', { cls: 'suave' }, 'A chave da Cloudflare tranca sozinha. Quando o app trouxer uma versão nova da caixa, volte em Servidor, Publicar pelo app.')];
