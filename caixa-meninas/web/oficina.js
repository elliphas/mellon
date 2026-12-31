// Central dos apps, voltar versão, compilações que falharam, testar campainha, caderno, enviar erro, Meu dia e retrato da semana.
// Regra: só diz que algo foi feito quando quem fez disser. Pedido enviado é pedido enviado; o que não deu para conferir aparece como não conferido.
'use strict';
const MB = (b) => (b ? plural(Math.max(1, Math.round(b / 1048576)), 'megabyte', 'megabytes') : '');
const juntar = (l) => (l.length < 2 ? l.join('') : l.slice(0, -1).join(', ') + ' e ' + l[l.length - 1]);
const semPonto = (t) => String(t).trim().replace(/[.\s]+$/, '');
const escreveNaTela = (p, t) => { p.textContent = t; };

// ---------------------------------------------------------------- pedidos fixos para Claude (os textos estão no CONTEXTO.md: mude nos dois)
const HOJE = () => new Date().toLocaleDateString('pt-BR');
const FIXOS = {
  ideia: { feito: /^\W*anotad[ao](?![\p{L}])/iu, titulo: (d) => 'Anotar ideia: ' + d.app, texto: (d) => 'Pedido fixo do app ' + NOME_DO_APP + ', do tipo rotina. Anote esta ideia no CADERNO.md do repositório ' + CAD.repositorio + ', na parte Para fazer, em ' + d.app + ', com a data ' + HOJE() + '. Só anote: não faça a ideia, não compile e não apague nada. Depois responda neste assunto. Comece com Anotada, se ela já estiver gravada no arquivo, ou com Não anotei e o motivo.\n\nIdeia, nas minhas palavras:\n' + d.texto },
  erro: { feito: /^\W*registrad[ao](?![\p{L}])/iu, titulo: (d) => 'Registrar erro: ' + d.app, texto: (d) => 'Pedido fixo do app ' + NOME_DO_APP + ', do tipo rotina. Registre este erro no BUGS.md de ' + d.app + (d.pasta ? ' (pasta ' + d.pasta + ')' : '') + ' do repositório ' + CAD.repositorio + '. Versão instalada no meu celular: ' + (d.versao || 'não sei') + '. Data: ' + HOJE() + '. O repositório é público: se o texto tiver nome ou dado de cliente, não registre e me avise. Só registre: não conserte e não compile. Depois responda neste assunto. Comece com Registrado, se já estiver gravado no arquivo, ou com Não registrei e o motivo.\n\nErro, como chegou até mim:\n' + d.texto },
  loja: { titulo: () => 'Pedidos da loja', texto: () => 'Pedido fixo do app ' + NOME_DO_APP + ', do tipo rotina. Conte quantos pedidos da loja estão sem resposta e quantos prazos vencem hoje. Só números, sem nome nem dado de cliente. Não responda nem publique nada na loja. Se não der para contar, diga por quê e não estime. Responda neste assunto.' }
};
const FIXO_MAX = 3000;
async function mandarFixo(tipo, d) {
  const f = FIXOS[tipo], r = await rede('POST', '/recados', { para: [idFaz()], titulo: f.titulo(d).slice(0, 120), texto: f.texto(d), rotina: true });
  guardar('fixos.' + tipo, [{ id: r.assunto_id, titulo: f.titulo(d).slice(0, 120), quando: Date.now(), resumo: (d.texto || '').replace(/\s+/g, ' ').slice(0, 90) }, ...guardado('fixos.' + tipo, [])].slice(0, 15));
  return r;
}
/** O que Claude respondeu em cada pedido. Só vale como feito a resposta que começa dizendo isso. */
async function lerFixos(tipo) {
  const l = guardado('fixos.' + tipo, []); if (!l.length) return [];
  const { recados } = await rede('GET', '/recados?autor=' + idFaz() + '&dias=30&limite=100');
  return l.map((x) => { const r = recados.find((y) => y.assunto_id === x.id); return { ...x, resposta: r || null, feito: !!r && !!FIXOS[tipo].feito && FIXOS[tipo].feito.test(r.texto) }; });
}
function listaFixos(tipo, feito, raiz) {
  const caixa = el('div', {});
  const encher = async () => {
    let l; try { l = await lerFixos(tipo); } catch (e) { caixa.replaceChildren(el('p', { cls: 'cartao' }, 'Não consegui ver as respostas: ' + e.message)); return null; }
    caixa.replaceChildren(...(l.length ? l.map((x) => el('article', { cls: 'cartao pedido' + (x.feito ? ' feito' : '') }, el('h3', {}, x.titulo), el('p', { cls: 'sv-estado' }, x.feito ? feito + nos(', disse Claude ') + ha(x.resposta.quando) + '.' : x.resposta ? nos('Claude respondeu, mas não disse que está ') + feito.toLowerCase() + '. Veja a conversa.' : 'Pedido enviado ' + ha(x.quando) + nos('. Claude ainda não respondeu.')),
      x.resumo && el('p', { cls: 'suave' }, x.resumo), botao('Ver a conversa', () => ir('assunto', { id: x.id, titulo: x.titulo }), '', 'Ver a conversa: ' + x.titulo + ', ' + (x.resumo || '')))) : [el('p', { cls: 'suave' }, 'Nenhum pedido enviado deste celular.')]));
    return l;
  };
  setTimeout(encher, 0);
  return [el('h3', {}, raiz), el('div', { cls: 'linha' }, botao('Ver se já responderam', async () => { const l = await encher(); if (l) { const n = l.filter((x) => x.feito).length, s = l.filter((x) => !x.resposta).length; falar(!l.length ? 'Nenhum pedido enviado.' : plural(n, 'confirmado', 'confirmados') + nos(' por Claude, ') + s + ' sem resposta.'); } })), caixa];
}
function escolha(id, rotulo, ops, valor) { return [el('label', { for: id }, rotulo), el('select', { id }, ops.map(([v, t]) => el('option', { value: v, selected: v === valor }, t)))]; }
const depoisDeMandar = (nao) => nos('Pedido enviado para Claude. ') + nao + (est && quemFaz() && !est.elas[idFaz()].ligada ? nos(' Claude ainda não tem chave da caixa: o pedido fica esperando.') : '');

TELAS.caderno = async () => {
  if (precisaServidor()) return TELAS.inicio();
  const apps = await pedir('apps'), r = guardado('rascunho.ideia', { texto: '', app: '' }), campos = comDitar('i-texto', 'A ideia', r.texto, FIXO_MAX);
  const ops = [['Geral', 'Geral, sem app'], ['App novo', 'App novo'], ['Programas do PC', 'Programas do PC'], ...apps.map((a) => [a.nome, a.nome])], qual = escolha('i-app', 'De qual app', ops, r.app);
  const salvar = () => guardar('rascunho.ideia', { texto: campos[1].value, app: qual[1].value }); campos[1].addEventListener('input', salvar); qual[1].addEventListener('change', salvar);
  return [el('h2', {}, 'Caderno de ideias'), el('p', { cls: 'suave' }, nos('A ideia vai para Claude pela caixa, com o pedido de anotar no caderno do repositório, que é público. Não escreva senha nem dado de cliente.')), campos, qual,
    botao('Mandar anotar', async (ev) => {
      const texto = campos[1].value.trim(), b = ev.currentTarget; if (!texto) { falar('Escreva ou dite a ideia.'); return campos[1].focus(); }
      b.disabled = true; const x = await tentar(() => mandarFixo('ideia', { app: qual[1].value, texto })); b.disabled = false; if (!x) return b.focus();
      guardar('rascunho.ideia', { texto: '', app: qual[1].value }); await refazer(); falar(depoisDeMandar('Ainda não foi anotada.'));
    }, 'principal larga'), listaFixos('ideia', 'Anotada', 'Ideias enviadas')];
};

TELAS.erro = async ({ app: pedido }) => {
  if (precisaServidor()) return TELAS.inicio(); // o texto compartilhado continua guardado no Java até esta tela abrir de verdade
  const apps = await pedir('apps'), veio = await pedir('compartilhado').catch(() => ({ texto: '' })), r = guardado('rascunho.erro', { texto: '', app: '' });
  if (veio.texto) { r.texto = (r.texto ? r.texto + '\n' : '') + veio.texto; }
  const passou = veio.cortado || r.texto.length > FIXO_MAX; r.texto = r.texto.slice(0, FIXO_MAX);
  const campos = comDitar('b-texto', 'O erro', r.texto, FIXO_MAX), qual = escolha('b-app', 'De qual app', [['', 'Escolha o app'], ...apps.map((a) => [a.id, a.nome + (a.instalada ? ', versão ' + a.instalada : '')]), ['outro', 'Outro, eu digo no texto']], pedido || r.app);
  const salvar = () => guardar('rascunho.erro', { texto: campos[1].value, app: qual[1].value }); campos[1].addEventListener('input', salvar); qual[1].addEventListener('change', salvar); salvar();
  return [el('h2', {}, 'Enviar erro'), el('p', { cls: 'cartao alerta' }, el('strong', {}, 'Atenção: '), 'o repositório é público. Qualquer pessoa pode ler o que for registrado. Tire nome e dado de cliente antes de enviar.'), veio.texto && el('p', {}, 'O texto compartilhado já está no campo abaixo.' + (passou ? ' Ele era grande: ficaram só as primeiras ' + FIXO_MAX + ' letras.' : '')), qual, campos,
    botao('Mandar registrar', async (ev) => {
      const texto = campos[1].value.trim(), a = apps.find((x) => x.id === qual[1].value), b = ev.currentTarget;
      if (!qual[1].value) { falar('Escolha o app.'); return qual[1].focus(); } if (!texto) { falar('Escreva o erro.'); return campos[1].focus(); }
      if (!await perguntar({ titulo: 'Mandar registrar?', texto: ['O texto vai para um arquivo público. Confira se não há nome nem dado de cliente.', texto.length > 600 ? texto.slice(0, 600) + '…' : texto], sim: 'Conferi, pode mandar' })) return;
      b.disabled = true; const x = await tentar(() => mandarFixo('erro', { app: a ? a.nome : 'outro app, dito no texto', pasta: a && a.id, versao: a && a.instalada, texto })); b.disabled = false; if (!x) return b.focus();
      guardar('rascunho.erro', { texto: '', app: '' }); await ir('erro', { volta: true }); falar(depoisDeMandar('Ainda não foi registrado.'));
    }, 'principal larga'), el('p', { cls: 'suave' }, nos('Dá para chegar aqui de outro app: selecione o texto do erro, toque em Compartilhar e escolha Enviar erro para Claude.')), listaFixos('erro', 'Registrado', 'Erros enviados')];
};

// ---------------------------------------------------------------- central dos apps
const temNova = (r) => r.codigo > 0 && r.codigoNovo > r.codigo;
async function conferirApps() { return Promise.all((await pedir('apps')).map(async (a) => { try { return await pedir('appNovo', { id: a.id }); } catch (e) { return { ...a, erro: e.message || 'algo falhou' }; } })); }
TELAS.apps = async () => {
  const resumo = el('p', { cls: 'cartao resumo', id: 'ap-resumo' }, 'Conferindo as versões.'), corpo = el('div', {}), sabe = {}, cartoes = {}; let dito = 'Ainda não conferi.', vez = 0;
  const instalar = async (r) => {
    const c = cartoes[r.id]; if (c.ocupado) return falar('Já estou baixando ' + r.nome + '.');
    if (!r.codigo && !await perguntar({ titulo: 'Instalar ' + r.nome + '?', texto: 'Versão ' + r.nova + (r.tamanho ? ', ' + MB(r.tamanho) : '') + '. O Android vai pedir a sua confirmação.', sim: 'Instalar' })) return;
    if (!r.meu) c.ocupado = true; escreveNaTela(c.andar, 'Baixando.'); c.andar.hidden = false; falar('Baixando ' + r.nome + '.');
    if (!await tentar(() => pedir('appInstalar', { id: r.id }))) { c.ocupado = false; c.andar.hidden = true; }
  };
  const cartao = (r) => {
    const c = cartoes[r.id] = { andar: el('p', { cls: 'sv-estado', hidden: true }), ocupado: false }, nov = (r.novidades || '').split('\n').map((x) => x.trim()).filter(Boolean), nova = temNova(r);
    return el('section', { cls: 'cartao app' + (nova ? ' nova' : r.codigo ? '' : ' fora-daqui'), id: 'ap-' + r.id }, el('h3', {}, r.nome), el('p', {}, r.codigo ? 'Instalada: versão ' + r.instalada + '.' : 'Não está instalado neste celular.'),
      el('p', { cls: nova ? 'sv-estado' : '' }, r.erro ? 'Não sei da versão publicada, porque ' + semPonto(r.erro) + '.' : nova ? 'Versão nova: ' + r.nova + (r.tamanho ? ', ' + MB(r.tamanho) : '') + '.' : r.codigo > r.codigoNovo ? 'Mais nova que a publicada, que é a ' + r.nova + '.' : r.codigo ? 'Está em dia.' : 'Publicada: versão ' + r.nova + (r.tamanho ? ', ' + MB(r.tamanho) : '') + '.'),
      !r.erro && nov[0] && el('p', {}, el('strong', {}, 'Novidade: '), nov[0]), c.andar,
      el('div', { cls: 'linha' }, !r.erro && (nova || !r.codigo) && botao(nova ? 'Atualizar' : 'Instalar', () => instalar(r), nova ? 'principal' : '', (nova ? 'Atualizar ' : 'Instalar ') + r.nome), nov.length > 1 && botao('Todas as novidades', () => perguntar({ titulo: 'Novidades: ' + r.nome, texto: nov.slice(0, 20), sim: 'Fechar', nao: '' }), '', 'Todas as novidades de ' + r.nome), !r.erro && botao('Voltar versão', () => ir('voltar', { id: r.id }), '', 'Voltar versão de ' + r.nome)));
  };
  const conferir = async () => {
    const minha = ++vez, l = await conferirApps();
    if (minha !== vez || !resumo.isConnected) return;
    const peso = (r) => (temNova(r) ? 0 : r.codigo ? 1 : 2); l.sort((a, b) => peso(a) - peso(b)); l.forEach((r) => { sabe[r.id] = r; });
    corpo.replaceChildren(...l.map(cartao)); const novas = l.filter(temNova), erros = l.filter((r) => r.erro), dia = l.filter((r) => r.codigo && !r.erro && !temNova(r)).length, fora = l.filter((r) => !r.codigo).length;
    dito = erros.length === l.length ? 'Não consegui ver as versões publicadas, porque ' + semPonto(erros[0].erro) + '.' : (novas.length ? plural(novas.length, 'app com versão nova', 'apps com versão nova') + ': ' + juntar(novas.map((r) => r.nome)) + '. ' : 'Nenhuma atualização. ') + dia + ' em dia, ' + plural(fora, 'não instalado', 'não instalados') + '.' + (erros.length ? ' Não consegui conferir ' + juntar(erros.map((r) => r.nome)) + '.' : '');
    escreveNaTela(resumo, dito); falar(dito, true);
  };
  OUVINTES.app = async (d) => {
    const c = cartoes[d.id], r = sabe[d.id]; if (!r || !resumo.isConnected) return;
    if (d.progresso !== undefined) { escreveNaTela(c.andar, d.progresso >= 100 ? 'Baixado. Confirme na janela do Android, se ela aparecer.' : 'Baixando, ' + d.progresso + ' por cento.'); if (d.progresso === 50 || d.progresso >= 100) falar(c.andar.textContent, true); return; }
    c.ocupado = false;
    if (d.erro) { escreveNaTela(c.andar, r.nome + ': ' + d.erro); return d.calado ? undefined : falar(c.andar.textContent, true); }
    if (d.feita) { const a = (await pedir('apps')).find((x) => x.id === d.id), novo = { ...r, ...a }, velho = $('#ap-' + d.id), tinha = velho.contains(document.activeElement); sabe[d.id] = novo; const n = cartao(novo); velho.replaceWith(n); if (tinha) focar(n.querySelector('h3')); falar(r.nome + ' instalado, versão ' + novo.instalada + '.'); }
  };
  setTimeout(() => conferir().catch((e) => falar(e.message)), 0);
  return [el('h2', {}, 'Central dos apps'), resumo, el('div', { cls: 'linha' }, botao('Conferir de novo', () => { falar('Conferindo.'); conferir().catch((e) => falar(e.message)); }, 'principal'), botao('Ouvir o resumo', () => ouvir([{ quem: 'dono', texto: dito }]))), larga('Atualizar vários de uma vez', '', () => ir('fila')), corpo,
    el('p', { cls: 'suave' }, 'Os apps vêm do repositório público, sem conta. Antes de instalar, o app confere o arquivo e a assinatura. Uma versão publicada agora pode demorar uns minutos para aparecer.')];
};

// ---------------------------------------------------------------- fila: vários apps, um após o outro. Quem baixa, confere e instala é o Java
const SHIZUKU = {
  pronto: ['O Shizuku está ligado e autorizado: os apps são instalados sem a confirmação do Android.'],
  permissao: ['O Shizuku está ligado, mas ainda não autorizou este app. Sem isso, o Android pode pedir a confirmação de cada um.', 'Permitir no Shizuku', 'shizukuPedir'],
  desligado: ['O Shizuku está desligado. Sem ele, o Android pode pedir a confirmação de cada um. Para ligar: abra o Shizuku e toque em Iniciar, na parte da depuração por Wi-Fi. Depois, volte aqui e toque em Permitir no Shizuku. É preciso iniciar de novo sempre que o celular reinicia.', 'Abrir o Shizuku', 'shizukuAbrir'],
  ausente: ['Sem o Shizuku, o Android pode pedir a confirmação de cada um. O Shizuku é um app gratuito que deixa instalar sem essa pergunta. Para ligar: instale o Shizuku, abra e siga a parte da depuração por Wi-Fi, que pede as opções do desenvolvedor. Depois, volte aqui e toque em Permitir no Shizuku.', 'Baixar o Shizuku', 'shizukuAbrir']
};
/** Uma frase com o que foi feito e o motivo de cada falha. */
function resumoFila(l, cancelada, parou) {
  const de = (e) => l.filter((r) => r.estado === e), nomes = (x) => juntar(x.map((r) => r.nome)), feitos = de('feito'), falhas = de('falhou'), nada = de('nada'), fora = de('cancelado');
  return (cancelada ? 'Fila cancelada. ' : parou ? 'A fila parou no meio. ' : 'Fila terminada. ') + (feitos.length ? plural(feitos.length, 'instalado', 'instalados') + ': ' + juntar(feitos.map((r) => r.nome + ' ' + r.versao)) + '.' : 'Nada foi instalado.') +
    (falhas.length ? ' ' + plural(falhas.length, 'falhou', 'falharam') + ': ' + falhas.map((r) => r.nome + ', porque ' + semPonto(r.motivo || 'o motivo não veio')).join('; ') + '.' : '') + (nada.length ? ' Já em dia: ' + nomes(nada) + '.' : '') + (fora.length ? ' Não feitos: ' + nomes(fora) + '.' : '');
}
function faseDita(d) {
  const qual = d.total > 1 ? d.n + ' de ' + d.total + ': ' : '';
  if (d.fase === 'baixando') return qual + 'baixando ' + d.nome + (d.pct ? ', ' + d.pct + ' por cento' : '') + '.';
  if (d.fase === 'instalando') return qual + 'instalando ' + d.nome + '.';
  if (d.fase === 'confirme') return 'Confirme ' + d.nome + ' na janela do Android.';
  if (d.fase === 'proprio') return 'Falta ' + d.nome + '. Este app vai fechar sozinho para se atualizar; depois, abra de novo.' + (d.resultados && d.resultados.length ? ' Até aqui: ' + resumoFila(d.resultados).replace('Fila terminada. ', '') : '');
  return 'Começando.';
}
let filaDita = ''; // o fim de um app é falado junto com o começo do próximo, para um não cortar o outro
OUVINTES.fila = (d) => { // vale em qualquer tela
  const onde = $('#fl-agora'), barra = $('#fl-barra');
  if (d.fase === 'fim') { filaDita = ''; const t = resumoFila(d.resultados, d.cancelada); if (atual === 'fila') ir('fila', { volta: true, acabou: t }); else falar(t); return; }
  if (d.fase === 'item') { const r = d.resultado; filaDita = r.nome + ({ feito: ' instalado. ', falhou: ' não foi. ', nada: ' já estava em dia. ' }[r.estado] || ' não foi feito. '); return; }
  const t = faseDita(d); if (onde) escreveNaTela(onde, t); if (barra) barra.style.width = Math.round((d.n - 1 + (d.fase === 'baixando' ? (d.pct || 0) / 125 : 0.85)) / d.total * 100) + '%';
  if (d.fase === 'instalando' || (d.fase === 'baixando' && d.pct && d.pct !== 50)) return; // fala só o que muda algo para quem ouve
  falar(filaDita + t, !!onde); filaDita = '';
};
function parteShizuku(estado) {
  const [texto, rotulo, acao] = SHIZUKU[estado] || SHIZUKU.ausente;
  return el('div', { id: 'fl-shizuku', 'data-estado': estado }, el('p', {}, texto), rotulo && botao(rotulo, () => tentar(() => pedir(acao))));
}
OUVINTES.shizuku = (d) => {
  const velha = $('#fl-shizuku');
  if (velha && velha.dataset.estado !== d.estado) { const tinha = velha.contains(document.activeElement), nova = parteShizuku(d.estado); velha.replaceWith(nova); if (tinha) focar(nova.querySelector('button') || nova.querySelector('p')); }
  if (d.permissao === 'sim') falar('Permissão dada. Os apps serão instalados sem a confirmação do Android.');
  else if (d.permissao === 'nao') falar('O Shizuku não deu a permissão. Para mudar, abra o Shizuku e procure ' + NOME_DO_APP + ' nos aplicativos autorizados.');
};
TELAS.fila = async ({ acabou }) => {
  const [f, s] = await Promise.all([pedir('filaEstado'), pedir('shizuku')]), u = f.ultima, titulo = el('h2', {}, 'Atualizar vários');
  if (f.rodando) return [titulo, el('div', { cls: 'cartao' }, el('p', { cls: 'resumo', id: 'fl-agora' }, faseDita(f.agora || {})), el('div', { cls: 'andamento', 'aria-hidden': 'true' }, el('div', { id: 'fl-barra' }))),
    botao('Cancelar a fila', async () => { if (await tentar(() => pedir('filaCancelar'))) falar('Cancelando. Uma instalação já começada vai até o fim.'); }, 'perigo larga'), el('p', { cls: 'suave' }, 'Deixe este app aberto até o fim. O que já foi instalado continua instalado.')];
  const dito = acabou || (u && Date.now() - u.quando < 86400000 ? resumoFila(u.resultados, u.cancelada, !u.fim) : ''), marcados = new Set();
  const onde = el('p', { cls: 'cartao resumo' }, 'Procurando as versões novas.'), corpo = el('div', {}), conta = el('p', { cls: 'sv-estado', id: 'fl-conta' }); let l = [];
  const quais = () => l.filter((r) => marcados.has(r.id)), peso = () => { const t = MB(quais().reduce((n, r) => n + (r.tamanho || 0), 0)); return t && ', ' + t; };
  const contar = () => escreveNaTela(conta, marcados.size ? plural(marcados.size, 'app marcado', 'apps marcados') + peso() + '.' : 'Nenhum app marcado.');
  const marcar = (quem) => { marcados.clear(); quem.forEach((r) => marcados.add(r.id)); corpo.querySelectorAll('input').forEach((i) => { i.checked = marcados.has(i.value); }); contar(); falar(conta.textContent, true); };
  const opcao = (r) => {
    const i = el('input', { type: 'checkbox', id: 'fl-' + r.id, value: r.id }); i.addEventListener('change', () => { if (i.checked) marcados.add(r.id); else marcados.delete(r.id); contar(); });
    return el('label', { cls: 'opcao', for: i.id }, i, el('span', {}, r.nome + (temNova(r) ? ', da ' + r.instalada + ' para a ' : ', não instalado, versão ') + r.nova + (r.tamanho ? ', ' + MB(r.tamanho) : '')));
  };
  const grupo = (legenda, x) => (x.length ? el('fieldset', {}, el('legend', {}, legenda), x.map(opcao)) : '');
  const comecar = async () => {
    const x = quais(), meu = x.find((r) => r.meu); if (!x.length) return falar('Marque pelo menos um app.');
    const pronto = (await pedir('shizuku').catch(() => ({}))).estado === 'pronto';
    if (!await perguntar({ titulo: 'Começar a fila com ' + plural(x.length, 'app', 'apps') + '?', texto: [juntar(x.map((r) => r.nome)) + peso() + '.', pronto ? 'Os apps serão instalados sem a confirmação do Android, pelo Shizuku.' : 'O Android pode pedir a sua confirmação em cada um. Fique por perto.', meu && meu.nome + ' fica por último: este app vai fechar para se atualizar. Depois, abra de novo.'].filter(Boolean), sim: 'Começar' })) return;
    if (await tentar(() => pedir('filaComecar', { ids: x.map((r) => r.id) }))) await ir('fila', { volta: true });
  };
  const procurar = async () => {
    const todos = await conferirApps(); if (!onde.isConnected) return;
    l = todos.filter((r) => !r.erro && (temNova(r) || !r.codigo)); const novas = l.filter(temNova), fora = l.filter((r) => !r.codigo), erros = todos.filter((r) => r.erro); contar();
    escreveNaTela(onde, (novas.length ? plural(novas.length, 'app com atualização', 'apps com atualização') : 'Nenhuma atualização') + '. ' + plural(fora.length, 'não instalado', 'não instalados') + '.' + (erros.length ? ' Não consegui conferir ' + juntar(erros.map((r) => r.nome)) + ', porque ' + semPonto(erros[0].erro) + '.' : ''));
    if (l.length) corpo.replaceChildren(el('div', { cls: 'linha' }, novas.length > 0 && botao('Marcar todos os com atualização', () => marcar(novas)), botao('Desmarcar todos', () => marcar([]))), grupo('Com atualização', novas), grupo('Não instalados', fora), conta, botao('Atualizar os marcados', comecar, 'principal larga'));
    if (!acabou) falar(onde.textContent, true);
  };
  setTimeout(() => { if (acabou) falar(acabou, true); procurar().catch((e) => falar(e.message)); }, 0);
  return [titulo, dito && el('section', { cls: 'cartao', id: 'fl-ultima' }, el('h3', {}, acabou ? 'Resultado' : 'Última fila, ' + ha(u.quando)), el('p', {}, dito), botao('Ouvir o resultado', () => ouvir([{ quem: 'dono', texto: dito }]))), onde, corpo, el('h3', {}, 'Instalar sem confirmação'), parteShizuku(s.estado),
    el('p', { cls: 'suave' }, 'O arquivo e a assinatura são conferidos antes, com ou sem o Shizuku. A fila não desinstala nada e não volta versão.')];
};

TELAS.voltar = async ({ id = 'orfeu' }) => {
  let a = (await pedir('apps')).find((x) => x.id === id), l = [], baixada = null, pedida = null, ocupado = false;
  const nome = a.nome, onde = el('p', { cls: 'sv-estado' }, 'Procurando as versões anteriores.'), passos = el('div', {});
  const diz = (t, calado) => { escreveNaTela(onde, t); if (!calado) falar(t, true); };
  const marcada = () => { const m = $('input[name=antiga]:checked'); return l.find((v) => v.commit === (m && m.value)) || l[0]; };
  const desenhar = (foco) => {
    if (!onde.isConnected) return;
    const lista = l.length > 1 || (l.length && !baixada) ? opcoes('antiga', 'Para qual versão', l.map((v) => [v.commit, 'Versão ' + v.versao + ', publicada ' + ha(v.quando) + (v.tamanho ? ', ' + MB(v.tamanho) : '')]), (baixada || l[0]).commit, () => { if (baixada) { baixada = null; desenhar('input[name=antiga]:checked'); diz('Baixe a versão escolhida.'); } }) : null;
    passos.replaceChildren(...[lista, l.length && (a.meu ? botao('Baixar pelo navegador', () => tentar(() => pedir('abrir', { qual: 'apkantigo', id, commit: marcada().commit })), 'principal larga') :
      !baixada ? botao('Primeiro, baixar a versão anterior', async () => { if (ocupado) return falar('Já estou baixando.'); ocupado = true; const v = marcada(); diz('Baixando a versão ' + v.versao + '. Nada foi apagado.'); if (await tentar(() => pedir('antigaBaixar', { id, commit: v.commit }))) pedida = v; else { ocupado = false; escreveNaTela(onde, 'Não baixou. Nada foi apagado.'); } }, 'principal larga') :
        a.codigo ? botao('Desinstalar e apagar os dados', async () => { if (await perguntar({ titulo: 'Desinstalar ' + nome + '?', texto: ['Todos os dados de ' + nome + ' neste celular serão apagados. Isso não tem volta.', 'Se o app tem cópia de segurança, faça antes e guarde fora dele.', 'O Android ainda vai perguntar mais uma vez. Depois, volte aqui para instalar a versão ' + baixada.versao + '.'], sim: 'Apagar e desinstalar', perigo: true })) await tentar(() => pedir('desinstalar', { id })); }, 'perigo larga') :
          botao('Instalar a versão ' + baixada.versao, async () => { diz('Confirme na janela do Android.'); await tentar(() => pedir('antigaInstalar', { id })); }, 'principal larga'))].filter(Boolean));
    if (foco) focar(passos.querySelector(foco));
  };
  OUVINTES.voltar = async (d) => {
    if (!onde.isConnected || (d.id && d.id !== id)) return;
    if (d.progresso !== undefined) { if (d.progresso === 50) diz('Baixando, 50 por cento.'); else escreveNaTela(onde, 'Baixando, ' + d.progresso + ' por cento.'); return; }
    if (d.voltou) { a = (await pedir('apps')).find((x) => x.id === id); desenhar('button'); return diz(a.codigo ? nome + ' continua instalado. Nada mudou.' : nome + ' foi desinstalado. Agora instale a versão ' + baixada.versao + '.'); }
    ocupado = false;
    if (d.erro) return diz('Não baixou: ' + semPonto(d.erro) + '. Nada foi apagado.');
    if (d.baixada) { baixada = pedida; desenhar('button'); diz('A versão ' + baixada.versao + ' está baixada e conferida. ' + (a.codigo ? 'O próximo passo desinstala ' + nome + ' e apaga os dados dele.' : 'Já pode instalar.')); }
  };
  OUVINTES.app = async (d) => { // o resultado da instalação
    if (!onde.isConnected || d.id !== id) return; if (d.erro) return diz('Não foi: ' + semPonto(d.erro) + '.');
    if (d.feita) { a = (await pedir('apps')).find((x) => x.id === id); baixada = null; l = []; desenhar(); focar($('#tela h2')); diz(nome + ' instalado, versão ' + a.instalada + '.'); }
  };
  setTimeout(async () => { try { l = await pedir('antigas', { id }); } catch (e) { return diz('Não consegui procurar, porque ' + semPonto(e.message) + '.'); } if (!onde.isConnected) return; desenhar(); diz(l.length ? plural(l.length, 'versão anterior encontrada', 'versões anteriores encontradas') + '.' : 'Não há versão anterior para baixar. Não dá para voltar.'); }, 0);
  return [el('h2', {}, 'Voltar versão: ' + nome), el('div', { cls: 'cartao alerta' }, el('h3', {}, 'Isto apaga os dados do app'), el('p', {}, 'O Android não instala uma versão menor por cima da que está no celular. Para voltar, é preciso desinstalar, e isso apaga tudo o que ' + nome + ' guarda neste aparelho.'),
    el('p', {}, a.meu ? 'Este é o app aberto agora, e ele não pode se desinstalar. Baixe a versão anterior pelo navegador, desinstale este app pelos ajustes do Android e abra o arquivo baixado. A sua chave da caixa também é apagada: depois, em Mais, Servidor, copie o código novo, troque o segredo CAIXA_RESUMO_DONO e publique a caixa de novo.' : 'Antes, faça a cópia de segurança dentro de ' + nome + ', se ele tiver uma, e guarde fora dele. Nem toda versão antiga lê a cópia feita na nova.'),
    el('p', {}, 'Depois de voltar, o app pode oferecer a versão nova outra vez. Não aceite até sair o conserto.')), el('p', {}, a.codigo ? 'Instalada agora: versão ' + a.instalada + '.' : nome + ' não está instalado neste celular.'),
    el('p', {}, 'Se der para esperar o conserto, os dados ficam. Neste caso, mande o erro.'), botao('Prefiro mandar o erro', () => ir('erro', { app: id })), onde, passos];
};

// ---------------------------------------------------------------- compilações que falharam
TELAS.falhas = async () => {
  const resumo = el('p', { cls: 'cartao resumo' }, 'Conferindo.'), corpo = el('div', {}); let dito = 'Ainda não conferi.';
  const conferir = async () => {
    let r; try { r = await pedir('falhas', { viu: true }); } catch (e) { dito = 'Não consegui conferir, porque ' + semPonto(e.message) + '.'; if (resumo.isConnected) { escreveNaTela(resumo, dito); falar(dito, true); } return; }
    if (!resumo.isConnected) return;
    dito = fraseFalhas(r) || 'Nenhuma compilação falhando na ' + CAD.principal + '.'; escreveNaTela(resumo, r.falhas.length ? plural(r.falhas.length + r.mais, 'fluxo falhando', 'fluxos falhando') + ' na ' + CAD.principal + '.' : dito); falar(dito, true);
    corpo.replaceChildren(...r.falhas.map((f) => el('article', { cls: 'cartao servidor fora' }, el('h3', {}, f.nome), el('p', { cls: 'suave' }, ha(f.quando)), el('p', {}, f.motivo), botao('Ver no GitHub', () => tentar(() => pedir('abrir', { qual: 'execucao', id: String(f.id) })), '', 'Ver no GitHub: ' + f.nome))),
      r.mais ? el('p', {}, 'Há mais ' + r.mais + ' fora desta lista.') : '', r.resolvidas.length ? el('p', { cls: 'suave' }, 'Falharam e já deram certo depois: ' + juntar(r.resolvidas.map((f) => f.nome)) + '.') : '');
  };
  setTimeout(conferir, 0); app = { ...app, ...(await pedir('estadoApp').catch(() => ({}))) };
  return [el('h2', {}, 'Compilações que falharam'), resumo, el('div', { cls: 'linha' }, botao('Conferir de novo', () => { falar('Conferindo.'); conferir(); }, 'principal'), botao('Ouvir', () => ouvir([{ quem: 'dono', texto: dito }]))), corpo, chaveAviso('vigiaFalha', 'Avisar no celular quando uma compilação falhar'),
    el('p', { cls: 'suave' }, 'Olha as execuções do GitHub na ' + CAD.principal + ', dos últimos 14 dias. Sem conta, o GitHub mostra o passo que parou e o erro que o fluxo escreveu, mas não o log inteiro.')];
};
const fraseFalhas = (r) => (r.falhas.length ? plural(r.falhas.length + r.mais, 'compilação falhou', 'compilações falharam') + '. ' + r.falhas.map((f) => semPonto(f.nome) + '. ' + f.motivo).join(' ') : '');

// ---------------------------------------------------------------- quando a instalação não anda
/** O que o Java conta de uma instalação: pedindo, confirme, falhou (com o motivo) ou igual (voltou da tela do sistema e a versão é a mesma). */
async function instalacao(d) {
  if (d.fase === 'pedindo') return falar(d.meu ? 'Baixado. Vou pedir a instalação ao Android. Se der certo, este app fecha: abra de novo.' : 'Baixado. Vou pedir a instalação ao Android.');
  if (d.fase === 'confirme') return falar('O Android quer a sua confirmação. Procure Atualizar ou Instalar na janela dele.');
  const situacao = d.fase === 'igual' ? 'A versão instalada de ' + d.nome + ' ainda é a mesma' + (d.versao ? ', ' + d.versao : '') + '. Se o Android ainda estiver instalando, espere um pouco.' : (d.espera ? 'Sem resposta' : 'Não instalou') + ': ' + semPonto(d.motivo || 'o Android não disse o motivo') + '.' + (d.versao ? ' ' + d.nome + ' continua na versão ' + d.versao + '.' : '');
  const x = { id: d.id, nome: d.nome, antiga: d.antiga, situacao }; if (atual === 'instalacao') { await ir('instalacao', { ...x, volta: true }); return falar(situacao); }
  if ($('#dialogo').open) $('#dialogo').close(); await new Promise((r) => setTimeout(r, 50));
  if (await perguntar({ titulo: d.nome + (d.versao ? ' não atualizou' : ' não instalou'), texto: [situacao, 'Há outros caminhos para instalar.'], sim: 'Ver os outros caminhos', nao: 'Fechar' })) ir('instalacao', x);
}
TELAS.instalacao = async ({ id, nome, antiga, situacao }) => {
  return [el('h2', {}, 'Instalar ' + nome), el('p', { cls: 'cartao resumo' }, situacao),
    el('section', { cls: 'cartao' }, el('h3', {}, 'Abrir no instalador do Android'), el('p', {}, 'Usa o arquivo que já está baixado e conferido. O Android abre a tela dele e pergunta.'), botao('Abrir no instalador do Android', () => tentar(() => pedir('apkNoSistema', { id, antiga: !!antiga }), 'Abrindo a tela de instalação do Android.'), 'principal larga')),
    el('section', { cls: 'cartao' }, el('h3', {}, 'Tentar de novo por aqui'), el('p', {}, 'Com o Shizuku ligado e autorizado, a atualização entra sem a janela do Android.'), botao('Tentar de novo', () => tentar(() => pedir(antiga ? 'antigaInstalar' : 'appInstalar', { id }), 'Tentando de novo.'), 'larga')),
    !antiga && el('section', { cls: 'cartao' }, el('h3', {}, 'Baixar pelo navegador'), el('p', {}, 'Quando o download acabar, abra o arquivo pela notificação dele. Se o Android pedir, permita ao navegador instalar.'), botao('Baixar pelo navegador', () => tentar(() => pedir('abrir', { qual: 'apknovo', id }), 'Abrindo o navegador.'), 'larga')),
    el('p', { cls: 'suave' }, 'Não desinstale ' + nome + ' para atualizar: isso apaga os dados dele.')];
};

// ---------------------------------------------------------------- testar campainha
/** Para quem não usa campainha, o teste é um recado de texto fixo. O servidor não toca nada nem gasta do dia; o app olha quando ele deixa de estar por ler. */
const TESTE_MUSE = { titulo: 'Teste de leitura', texto: 'Teste de leitura, pedido por quem é dono, no app. Basta ler este recado: não precisa responder nem fazer nada.' };
/** A caixa de antes do cadastro só tinha uma assistente assim, e o teste dela ficava em testeMuse. */
const chaveTeste = (q) => (q === 'muse' ? 'testeMuse' : 'teste.' + q);
const lendoTeste = (q) => { const t = guardado(chaveTeste(q), null); return t && !t.leu; };
const tempoDe = (ms) => { const s = Math.max(1, Math.round(ms / 1000)); return s < 100 ? plural(s, 'segundo', 'segundos') : plural(Math.round(s / 60), 'minuto', 'minutos'); };
const horaDe = (t) => new Date(t).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
/** Compara com o que a caixa diz agora. visto: a última vez que ainda estava por ler. */
function olharTeste(q) { const t = guardado(chaveTeste(q), null); if (!t || t.leu || !est.elas[q]) return; if (est.elas[q].por_ler) t.visto = Date.now(); else t.leu = Date.now(); guardar(chaveTeste(q), t); }
function fraseTeste(q) {
  const t = guardado(chaveTeste(q), null), quem = NOME[q]; if (!t) return 'Nenhum teste mandado por este celular.';
  if (!t.leu) return 'Teste mandado ' + ha(t.quando) + '. ' + quem + ' ainda não leu.' + (est.elas[q].pausada ? ' Está em pausa.' : Date.now() - t.quando > 5 * 60000 ? ' Já passou de 5 minutos: o que confere a caixa pode estar parado. Peça a ' + quem + ' para conferir.' : '');
  return t.leu - t.visto < 30000 ? quem + ' leu o teste às ' + horaDe(t.leu) + ', cerca de ' + tempoDe(t.leu - t.quando) + ' depois do envio.' : quem + ' leu o teste. A hora certa eu não vi, porque esta tela estava fechada: foi entre ' + dataHora(t.visto) + ' e ' + dataHora(t.leu) + '.';
}
const ACEITOU = { rotina: 'a Anthropic aceitou abrir a sessão', email: 'a Cloudflare aceitou o e-mail' };
TELAS.campainhas = async () => {
  if (precisaServidor()) return TELAS.inicio();
  const olhar = () => ELAS.forEach(olharTeste);
  await atualizar(); olhar(); const linhas = {}, esperando = {}, semSino = (q) => !tocaSino(est, q), quietas = () => ELAS.filter(semSino), viva = () => Object.values(linhas).some((x) => x.isConnected); let voltas = 0;
  const frase = (q) => { if (semSino(q)) return fraseTeste(q); const u = est.elas[q].ultima_campainha; if (!u) return 'Ainda não tocou.'; if (u.ok === false) return 'A última, ' + ha(u.quando) + ', falhou: ' + semPonto(u.motivo) + '.'; if (u.ok === null) return 'Tocando agora.'; return 'Tocou ' + ha(u.quando) + ': ' + (ACEITOU[ela(q).sino] || 'o serviço aceitou') + '. ' + (u.leu ? NOME[q] + ' leu os recados' + (u.leu_em ? ' ' + ha(u.leu_em) : '') + '.' : NOME[q] + ' ainda não leu.'); };
  const mostrar = () => { for (const q of ELAS) if (linhas[q]) { const e = est.elas[q]; escreveNaTela(linhas[q], frase(q) + (!semSino(q) ? ' Hoje: ' + e.campainhas_hoje + ' de ' + est.campainhas_dia + ' campainhas.' : '')); } };
  let relogio; const vigiar = () => { clearTimeout(relogio); relogio = setTimeout(async () => { // enquanto a tela está aberta, por até 10 minutos
    if (!viva() || ++voltas > 60 || !(Object.values(esperando).some(Boolean) || quietas().some(lendoTeste))) return;
    if (!document.hidden) { try { await atualizar(); } catch (e) { return vigiar(); } const lendo = quietas().filter(lendoTeste); olhar(); if (!viva()) return; mostrar(); for (const q of lendo) if (!lendoTeste(q)) falar(fraseTeste(q), true); for (const q of ELAS) { const u = est.elas[q].ultima_campainha; if (esperando[q] && u && u.leu) { esperando[q] = false; falar(NOME[q] + ' leu o recado do teste.', true); } } }
    vigiar();
  }, 10000); };
  const testar = async (q, b) => {
    if (!await perguntar({ titulo: 'Tocar a campainha de ' + NOME[q] + '?', texto: [ela(q).sino === 'rotina' ? 'Toca de verdade: abre uma sessão de ' + NOME[q] + ' e gasta do seu plano.' : 'Toca de verdade: manda um e-mail curto para ' + NOME[q] + '.', 'Conta no limite de ' + est.campainhas_dia + ' campainhas por dia. Vai junto um recado de teste, que não pede resposta.'], sim: 'Tocar' })) return;
    b.disabled = true; falar('Tocando.'); let r; try { r = await rede('POST', '/sino/' + q, {}); } catch (e) { r = { tocou: false, motivo: e.message === 'Não existe.' ? 'o servidor da caixa ainda é o antigo e não tem este teste. Em Servidores, peça para publicar a Caixa de recados' : e.message }; }
    b.disabled = false; b.focus(); await atualizar().catch(() => {}); if (!viva()) return; mostrar();
    if (!r.tocou) return falar((r.gastou ? 'Falhou: ' : 'Não tocou: ') + semPonto(r.motivo) + '.');
    esperando[q] = true; voltas = 0; vigiar(); falar('Tocou: ' + (ACEITOU[ela(q).sino] || 'o serviço aceitou') + '. Aviso aqui quando ' + NOME[q] + ' ler.');
  };
  const testarLeitura = async (q, b) => {
    await tentar(atualizar); olharTeste(q); mostrar(); const m = est.elas[q];
    if (!m.ligada) return falar(NOME[q] + ' ainda não tem chave da caixa. Crie em Assistentes e chaves.');
    if (m.pausada) return falar(NOME[q] + ' está em pausa e não lê nada. Ligue a conversa e teste de novo.');
    if (lendoTeste(q)) { voltas = 0; vigiar(); return falar('Não mandei outro: o teste de antes ainda não foi lido. ' + fraseTeste(q)); }
    b.disabled = true; const quando = Date.now(), r = await tentar(() => rede('POST', '/recados', { para: [q], ...TESTE_MUSE, rotina: true })); b.disabled = false; b.focus(); if (!r) return;
    guardar(chaveTeste(q), { quando, visto: quando, leu: 0 }); if (!viva()) return; mostrar(); voltas = 0; vigiar(); falar('Recado de teste mandado. Com esta tela aberta, aviso quando ' + NOME[q] + ' ler. Costuma levar até uns 2 minutos.');
  };
  if (quietas().some(lendoTeste)) setTimeout(vigiar, 0);
  const cartoes = ELAS.map((q) => { linhas[q] = el('p', {}); return el('section', { cls: 'cartao recado ' + corDe(q), id: 'cp-' + q }, el('h3', {}, NOME[q]), semSino(q) && el('p', { cls: 'suave' }, SEM_SINO(q) + ' O teste manda um recado e diz quando foi lido. Não gasta campainha.'), linhas[q], semSino(q) ? botao('Mandar recado de teste para ' + NOME[q], (ev) => testarLeitura(q, ev.currentTarget), 'principal larga') : botao('Testar a campainha de ' + NOME[q], (ev) => testar(q, ev.currentTarget), 'principal larga')); }); mostrar();
  const soam = ELAS.filter((q) => !semSino(q));
  return [el('h2', {}, 'Testar campainha'), soam.length > 0 && el('p', { cls: 'suave' }, (soam.length < ELAS.length ? 'Tocar a de ' + juntar(soam.map((q) => NOME[q])) : 'Tocar') + ' quer dizer que o serviço aceitou o chamado. Ler é buscar os recados na caixa.'), cartoes, botao('Ver de novo', async () => { if (await tentar(atualizar)) { olhar(); mostrar(); falar(ELAS.map((q) => NOME[q] + ': ' + frase(q)).join(' ')); } })];
};

// ---------------------------------------------------------------- Meu dia
/** Só o que precisa da pessoa. Cada item: o que falar e para onde ir. O que não deu para conferir é dito, nunca escondido. */
async function juntarMeuDia() {
  const itens = [], semSaber = [], ligado = !precisaServidor();
  const [caixa, servidores, falhas] = await Promise.all([ligado ? atualizar().catch((e) => e) : null, Promise.all(SERVIDORES.map(([id]) => pedir('conferir', { id }).catch((e) => ({ id, ok: false, motivo: semPonto(e.message) })))), app.deus ? pedir('falhas', {}).catch((e) => e) : { falhas: [] }]);
  if (caixa instanceof Error) semSaber.push('os recados e as decisões'); else if (caixa) {
    const d = caixa.esperando.filter((c) => c.estado !== 'pergunta' || c.respondida);
    if (d.length) itens.push({ texto: plural(d.length, 'decisão espera', 'decisões esperam') + ' você: ' + juntar(d.map((c) => c.titulo)) + '.', botao: 'Decidir', tela: 'esperando' });
    if (caixa.novos) itens.push({ texto: plural(caixa.novos, 'recado não lido', 'recados não lidos') + (caixa.para_mim ? ', ' + plural(caixa.para_mim, 'escrito para você', 'escritos para você') : '') + '.', botao: 'Ler recados', tela: 'recados' });
  }
  if (servidores.some((r) => r.semInternet)) semSaber.push('os servidores, porque o celular está sem internet');
  else { const f = servidores.filter((r) => !r.ok && !r.falta); if (f.length) itens.push({ texto: plural(f.length, 'servidor fora do ar', 'servidores fora do ar') + '. ' + f.map((r) => nomeDe(r.id) + ': ' + semPonto(r.motivo) + '.').join(' '), botao: 'Ver servidores', tela: 'servidores' }); }
  if (falhas instanceof Error) semSaber.push('as compilações, porque ' + semPonto(falhas.message)); else if (falhas.falhas.length) itens.push({ texto: fraseFalhas(falhas), botao: 'Ver compilações', tela: 'falhas' });
  const fala = (itens.length ? itens.map((i) => i.texto).join(' ') : semSaber.length ? 'No que consegui conferir, nada precisa de você.' : 'Nada precisa de você agora.') + (semSaber.length ? ' Não consegui conferir ' + semSaber.join('; nem ') + '.' : '') + (ligado ? '' : ' Este app ainda não está ligado à caixa: não sei de recados nem de decisões.');
  return { itens, fala };
}
TELAS.meudia = async () => {
  const resumo = el('p', { cls: 'cartao resumo' }, 'Juntando o seu dia.'), corpo = el('div', {}), loja = el('p', {}), verLoja = el('button', { type: 'button', hidden: true }, 'Ver a conversa dos pedidos'); let dito = 'Ainda não terminei de juntar.';
  const juntar_ = async () => { const r = await juntarMeuDia(); if (!resumo.isConnected) return; dito = r.fala; escreveNaTela(resumo, dito); desenharAbas(); corpo.replaceChildren(...r.itens.map((i) => botao(i.botao, () => ir(i.tela), 'larga'))); falar(dito, true); if (guardado('falarAoAbrir', false)) ouvir([{ quem: 'dono', texto: dito }]); };
  const mostrarLoja = async () => { if (!aLoja()) return; const l = precisaServidor() ? [] : await lerFixos('loja').catch(() => null), x = l && l[0]; verLoja.hidden = !x; if (x) verLoja.onclick = () => ir('assunto', { id: x.id, titulo: x.titulo }); escreveNaTela(loja, l === null ? nos('Não consegui ver se Claude respondeu.') : !x ? nos('Este app não sabe quantos pedidos há na loja. Claude pode contar.') : x.resposta ? nos('Claude respondeu ') + ha(x.resposta.quando) + ': ' + x.resposta.texto : 'Você pediu a contagem ' + ha(x.quando) + nos('. Claude ainda não respondeu.')); };
  setTimeout(() => { juntar_().catch((e) => falar(e.message)); mostrarLoja(); }, 0);
  return [el('h2', {}, 'Meu dia'), resumo, el('div', { cls: 'linha' }, botao('Ouvir', () => ouvir([{ quem: 'dono', texto: dito }]), 'principal'), botao('Conferir de novo', () => { falar('Conferindo.'); juntar_().catch((e) => falar(e.message)); mostrarLoja(); })), corpo,
    aLoja() && el('section', { cls: 'cartao' }, el('h3', {}, 'Pedidos da loja'), loja, el('div', { cls: 'linha' }, !precisaServidor() && botao(nos('Pedir a contagem a Claude'), async (ev) => { const b = ev.currentTarget; b.disabled = true; const r = await tentar(() => mandarFixo('loja', {})); b.disabled = false; b.focus(); if (r) { await mostrarLoja(); falar(depoisDeMandar('A contagem aparece aqui quando a resposta chegar.')); } }), verLoja))];
};

// ---------------------------------------------------------------- retrato da semana
/** Só conta a seção que tem a linha Corrigido em. Registro em outro formato devolve null: não dá para contar, e a tela diz isso. */
function bugsAbertos(texto) {
  const l = texto.split(/^(?=##? )/m).filter((s) => /^## /.test(s) && /\*\*Corrigido em:\*\*/.test(s)); if (!l.length) return /^## |^- \*\*/m.test(texto) ? null : [];
  const campo = (s, nome) => { const m = s.match(new RegExp('\\*\\*' + nome + ':\\*\\*[ \\t]*(.*)')); return m ? m[1].trim() : ''; }, vazio = (v) => !v || /^[—–-]+$/.test(v) || /^(ainda )?n[ãa]o(?![\p{L}])/iu.test(v);
  return l.filter((s) => vazio(campo(s, 'Corrigido em')) || !vazio(campo(s, 'Voltou em'))).map((s) => semPonto(s.split('\n')[0].slice(3)));
}
async function juntarSemana() {
  const FLUXO_DE = Object.fromEntries(CAD.servidores.filter((x) => x.fluxo).map((x) => [x.fluxo, x.id]));
  const vezes = (n) => (n === 1 ? '' : ', ' + n + ' vezes'), partes = [], apps = await pedir('apps');
  const [semana, bugs, caixa, falhas] = await Promise.all([pedir('semana').catch((e) => e), pedir('bugs').catch((e) => e), precisaServidor() ? null : atualizar().catch((e) => e), pedir('falhas', {}).catch((e) => e)]);
  if (semana instanceof Error) partes.push({ titulo: 'Publicado', curto: 'Não consegui ver o que foi publicado, porque ' + semPonto(semana.message) + '.', itens: [] }); else {
    const dosApps = await Promise.all(semana.fluxos.filter((f) => apps.some((a) => a.id + '-apk.yml' === f.fluxo)).map(async (f) => { const a = apps.find((x) => x.id + '-apk.yml' === f.fluxo), v = await pedir('appNovo', { id: a.id }).catch(() => null); return a.nome + (v ? ', agora na versão ' + v.nova : '') + vezes(f.vezes); }));
    const servs = semana.fluxos.filter((f) => FLUXO_DE[f.fluxo]).map((f) => nomeDe(FLUXO_DE[f.fluxo]) + vezes(f.vezes)), outros = semana.fluxos.filter((f) => CAD.outros_fluxos.includes(f.fluxo)).map((f) => f.nome + vezes(f.vezes)), n = dosApps.length + servs.length + outros.length;
    partes.push({ titulo: 'Publicado', curto: (n ? [dosApps.length && plural(dosApps.length, 'app compilado', 'apps compilados'), servs.length && plural(servs.length, 'servidor publicado', 'servidores publicados'), outros.length && plural(outros.length, 'outro programa', 'outros programas')].filter(Boolean).join(', ') : 'Nada foi publicado') + ' nos últimos 7 dias.' + (semana.inteiro ? '' : ' Houve muita coisa: a conta pode estar menor que a verdade.'), itens: [...dosApps, ...servs, ...outros] });
  }
  if (bugs instanceof Error) partes.push({ titulo: 'Bugs abertos', curto: 'Não consegui ler os registros de bugs, porque ' + semPonto(bugs.message) + '.', itens: [] }); else {
    const l = bugs.map((b) => ({ nome: b.nome, abertos: bugsAbertos(b.texto) })), n = l.reduce((s, b) => s + (b.abertos ? b.abertos.length : 0), 0), nao = l.filter((b) => b.abertos === null).map((b) => b.nome);
    partes.push({ titulo: 'Bugs abertos', curto: (n ? plural(n, 'bug aberto', 'bugs abertos') + ' nos registros.' : 'Nenhum bug aberto nos registros.') + (nao.length ? ' O registro de ' + juntar(nao) + ' está em outro formato, e não contei.' : ''), itens: l.flatMap((b) => (b.abertos || []).map((t) => b.nome + ': ' + t)) });
  }
  const espera = [], semSaber = [];
  if (caixa instanceof Error) semSaber.push('a caixa'); else if (caixa) {
    const d = caixa.esperando; if (d.length) espera.push(plural(d.length, 'decisão sua', 'decisões suas') + ': ' + juntar(d.map((c) => c.titulo))); if (caixa.novos) espera.push(plural(caixa.novos, 'recado não lido', 'recados não lidos'));
    for (const q of ELAS) if (caixa.elas[q].por_ler) espera.push(NOME[q] + ' ainda não leu ' + plural(caixa.elas[q].por_ler, 'recado', 'recados'));
    try { for (const [t, um, v] of [['ideia', nos('ideia sem resposta de Claude'), nos('ideias sem resposta de Claude')], ['erro', nos('erro enviado sem resposta de Claude'), nos('erros enviados sem resposta de Claude')]]) { const n = (await lerFixos(t)).filter((x) => !x.resposta).length; if (n) espera.push(plural(n, um, v)); } } catch (e) { semSaber.push(nos('as respostas de Claude')); }
  }
  if (falhas instanceof Error) semSaber.push('as compilações'); else espera.push(...falhas.falhas.map((f) => 'Conserto de ' + f.nome));
  partes.push({ titulo: 'Esperando', curto: (espera.length ? plural(espera.length, 'coisa ficou esperando', 'coisas ficaram esperando') + '.' : 'Nada ficou esperando.') + (semSaber.length ? ' Não consegui conferir ' + juntar(semSaber) + '.' : '') + (caixa === null ? ' O app não está ligado à caixa: não sei de recados nem de decisões.' : ''), itens: espera });
  return partes;
}
TELAS.semana = async () => {
  const resumo = el('p', { cls: 'cartao resumo' }, 'Juntando a semana. Pode demorar um pouco.'), corpo = el('div', {}); let dito = 'Ainda não terminei de juntar.';
  const juntarTudo = async () => { const l = await juntarSemana(); if (!resumo.isConnected) return; const curto = l.map((p) => p.curto).join(' '); dito = l.map((p) => p.titulo + '. ' + p.curto + ' ' + p.itens.map((i) => semPonto(i) + '.').join(' ')).join(' '); escreveNaTela(resumo, curto); corpo.replaceChildren(...l.filter((p) => p.itens.length).map((p) => el('section', { cls: 'cartao' }, el('h3', {}, p.titulo), el('ul', {}, p.itens.map((i) => el('li', {}, i)))))); falar(curto, true); };
  setTimeout(() => juntarTudo().catch((e) => { escreveNaTela(resumo, 'Não consegui juntar: ' + e.message); falar(resumo.textContent, true); }), 0);
  return [el('h2', {}, 'Retrato da semana'), resumo, el('div', { cls: 'linha' }, botao('Ouvir tudo', () => ouvir([{ quem: 'dono', texto: dito }]), 'principal'), botao('Parar', () => { pedir('parar').catch(() => {}); falar('Parado.'); }, '', 'Parar de ouvir')), corpo,
    el('p', { cls: 'suave' }, 'Publicado é o que rodou e deu certo na ' + CAD.principal + ', no GitHub. Os bugs vêm dos registros do repositório, como estão na branch de trabalho.')];
};
