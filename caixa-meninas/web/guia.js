// Instalação guiada: um passo por tela, cada um com o link certo e, quando dá, a conferência. O padrão é pelo GitHub (Guia.java tem os endereços); direto pelo app é o outro caminho (web/publicar.js).
'use strict';
const MODO_PRIVADO = 'Se a cópia for privada, o app não enxerga: siga sem conferir.';
const G = () => ({ passo: 0, pessoa: '', repo: 'minha-caixa', endereco: '', ...guardado('guia', {}) });
const guiar = (m) => { const g = { ...G(), ...m }; guardar('guia', g); return g; };
const abrirGuia = (passo) => { const g = G(); return tentar(() => pedir('abrir', { qual: 'guia', passo, pessoa: g.pessoa, repo: g.repo }), 'Abri no navegador. Volte aqui quando terminar.'); };
const linkGuia = (texto, passo, antes) => botao(texto, async () => { if (!antes || await antes()) await abrirGuia(passo); }, 'principal larga');
const copiarGuia = (texto, oque, dito) => botao(texto, () => tentar(() => pedir('copiar', { texto: oque }), dito), 'larga');
/** Lê um campo do passo e guarda; vazio não passa. */
const pegar = (id, k, falta) => { const v = $('#' + id).value.trim(); if (!v) { falar(falta); $('#' + id).focus(); return false; } guiar({ [k]: v }); return true; };

const PASSOS = [
  { nome: 'Conta no GitHub', corpo: (g) => [el('p', {}, 'O GitHub guarda a sua cópia do servidor e publica quando você manda. A conta é grátis. Se você já tem, pule para o nome de usuário.'), linkGuia('Criar conta no GitHub', 'contaGithub'), campoCad('g-pessoa', 'Seu nome de usuário no GitHub', g.pessoa, { max: 39, dica: 'Não é o e-mail. Aparece no endereço do seu perfil, depois de github.com, barra.' })],
    antes: () => pegar('g-pessoa', 'pessoa', 'Falta o nome de usuário.'), confere: 'contaGithub', certo: 'O GitHub conhece esse nome.' },
  { nome: 'Sua cópia do modelo', corpo: (g) => [el('p', {}, 'O link abre a página de criar repositório já com o modelo escolhido. Na página, confira o nome e toque em Create repository.'), campoCad('g-repo', 'Nome do repositório', g.repo, { max: 100, dica: 'Deixe este, ou escreva o que você quer usar.' }), linkGuia('Criar a minha cópia', 'copia', async () => { if (!pegar('g-repo', 'repo', 'Falta o nome do repositório.')) return false; const r = await tentar(() => pedir('guiaConferir', { passo: 'modelo' })); if (r && !r.ok) falar(r.motivo); return r && r.ok; }), el('p', { cls: 'suave' }, 'Deixe pública: nenhuma senha fica nos arquivos, e assim o app consegue conferir. ' + MODO_PRIVADO)],
    antes: () => pegar('g-repo', 'repo', 'Falta o nome do repositório.'), confere: 'copia', certo: 'Achei a sua cópia.' },
  { nome: 'Conta na Cloudflare', corpo: () => [el('p', {}, 'É na Cloudflare que a caixa funciona, no plano grátis. Crie a conta e confirme o e-mail. Depois abra uma vez a página dos Workers: é nessa hora que ela cria o seu endereço, terminado em workers.dev.'), linkGuia('Criar conta na Cloudflare', 'contaCloudflare'), linkGuia('Abrir a página dos Workers', 'workers')], semVer: 'Daqui não dá para conferir a sua conta. Se faltar algo, o passo de publicar diz.' },
  { nome: 'Chave da Cloudflare', corpo: () => [el('p', {}, 'O link abre a página com a permissão certa já marcada: Workers Scripts, Edit. Vá até o fim, toque em Continue to summary e depois em Create Token.'), linkGuia('Criar a chave', 'chave'), el('p', {}, 'A chave aparece uma vez só. Copie e siga logo para o próximo passo, onde ela é colada. Se quiser guardar, use o cofre de senhas, em Mais.')], semVer: 'Nunca cole essa chave num recado nem num arquivo do GitHub.' },
  { nome: 'Guardar a chave no GitHub', corpo: () => [el('p', {}, 'A página pede duas coisas. Em Name, cole o nome abaixo. Em Secret, cole a chave da Cloudflare. Depois toque em Add secret.'), linkGuia('Abrir a página do segredo', 'segredo'), copiarGuia('Copiar o nome: CLOUDFLARE_API_TOKEN', 'CLOUDFLARE_API_TOKEN', 'Nome copiado. Atenção: ele ocupou o lugar da chave na área de transferência.'), el('p', { cls: 'suave' }, 'Dica: cole a chave em Secret primeiro, e só depois volte aqui para copiar o nome.')], semVer: 'O GitHub não mostra segredo a ninguém, nem ao app. O passo de publicar diz se faltou.' },
  { nome: 'Guardar o seu código', corpo: () => [el('p', {}, 'Este código diz ao servidor que quem manda é este celular. É só um resumo: a chave de verdade não sai daqui. Crie mais um segredo: em Name, o nome; em Secret, o código.'), linkGuia('Abrir a página do segredo', 'segredo'), copiarGuia('Copiar o nome: CAIXA_RESUMO_DONO', 'CAIXA_RESUMO_DONO', 'Nome copiado.'), copiarGuia('Copiar o meu código', app.resumoDono, 'Código copiado.')], semVer: 'Também só dá para saber no passo de publicar.' },
  { nome: 'Publicar', corpo: () => [el('p', {}, 'Na página, toque em Run workflow e, na janelinha que abre, em Run workflow de novo. Leva uns dois minutos.'), linkGuia('Abrir a página de publicar', 'publicar'), el('p', { cls: 'suave' }, 'Se falhar, o app lê o motivo que o GitHub mostra. Corrija e publique de novo.')], confere: 'publicar', certo: 'Publicou.', espera: true },
  { nome: 'Ligar o app à caixa', corpo: (g) => [el('p', {}, g.endereco ? 'O endereço já veio da publicação. É só testar.' : 'Escreva o endereço que a publicação mostrou no fim.'), campoCad('g-end', 'Endereço da caixa', g.endereco || app.servidor, { tipo: 'url', max: 200, dica: 'Como https://caixa-meninas.seu-nome.workers.dev' })],
    antes: () => pegar('g-end', 'endereco', 'Falta o endereço.'), liga: () => ligarCaixa(G().endereco), certo: 'Funcionou. O app está ligado à caixa.' },
  { nome: 'Primeira assistente', corpo: () => [el('p', { cls: 'resumo' }, 'A caixa está no ar e é sua.'), el('p', {}, 'Falta dizer quem conversa nela. Dê o nome da primeira assistente em Cadastro. Depois crie a chave dela, em Assistentes e chaves, e cole onde ela entra.'), botao('Abrir o cadastro', () => ir('cadastro'), 'principal larga'), botao('Criar a chave', () => ir('assistentes'), 'larga')], fim: true },
];

/** Guarda o endereço e faz um pedido de verdade: só vale se a caixa reconhecer este celular. */
async function ligarCaixa(endereco) {
  app.servidor = (await pedir('servidor', { endereco })).servidor; await atualizar(); guardar('pronto', true); desenharAbas(); return { ok: true };
}
TELAS.guia = async () => {
  const g = G(), n = Math.min(Math.max(0, g.passo), PASSOS.length - 1), p = PASSOS[n], dito = el('p', { cls: 'cartao', id: 'g-dito', hidden: true }), para = async (k) => { guiar({ passo: k }); await ir('guia', { volta: true }); };
  const diz = (t) => { if (dito.isConnected) { dito.hidden = false; escreveNaTela(dito, t); } falar(t); };
  const conferir = async (b) => {
    if (p.antes && !p.antes()) return; b.disabled = true; falar('Conferindo.');
    try {
      const pergunta = () => (p.liga ? p.liga() : pedir('guiaConferir', { passo: p.confere, pessoa: G().pessoa, repo: G().repo })); let r = await pergunta();
      for (let k = 0; p.espera && r.estado === 'andando' && k < 20; k++) { if (!k) diz(r.motivo + ' Fico olhando: aviso aqui.'); await new Promise((f) => setTimeout(f, window.PAUSA_GUIA || 20000)); if (!dito.isConnected) return; r = await pergunta(); }
      if (!dito.isConnected) return; if (!r.ok) return diz(r.motivo);
      if (r.endereco) guiar({ endereco: r.endereco }); await para(n + 1); falar(p.certo + ' Passo ' + (n + 2) + ': ' + PASSOS[n + 1].nome + '.');
    } catch (e) { diz(e.message); } finally { b.disabled = false; }
  };
  return [el('h2', {}, 'Passo ' + (n + 1) + ' de ' + PASSOS.length + ': ' + p.nome), el('div', { cls: 'cartao' }, p.corpo(g)), p.semVer && el('p', { cls: 'suave' }, p.semVer), dito,
    (p.confere || p.liga) && botao(p.liga ? 'Testar e seguir' : 'Conferir e seguir', (ev) => conferir(ev.currentTarget), 'principal larga'),
    p.fim ? botao('Terminar', () => { guiar({ passo: 0 }); pilha.length = 0; ir('inicio'); }, 'larga') : !p.liga && botao(p.confere ? 'Seguir sem conferir' : 'Já fiz, próximo passo', () => { if (!p.antes || p.antes()) para(n + 1); }, p.confere ? 'larga' : 'principal larga'),
    n > 0 && botao('Passo anterior', () => para(n - 1), 'larga'), botao('Sair e continuar depois', () => { pilha.length = 0; ir(precisaServidor() ? 'inicio' : 'servidor'); }, 'larga')];
};
/** Primeira vez, sem caixa: os caminhos. */
const caminhos = () => { const g = guardado('guia', {}); return [
  larga('Instalar pelo GitHub', g.passo ? 'continuar do passo ' + (g.passo + 1) : 'o recomendado, passo a passo', () => ir('guia')), TELAS.publicarapp && larga('Publicar direto pelo app', 'sem conta no GitHub', () => ir('publicarapp')), larga('Já tenho uma caixa', 'escrever o endereço', () => ir('servidor'))]; };
