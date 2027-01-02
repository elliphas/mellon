// Ânima: as funções do conector do Claude que se ligam e desligam em Ajustes. Só dados, sem tela.
// O app e o servidor leem esta mesma lista (conector/preparar.js junta este arquivo ao do conector).
// Tudo nasce ligado, menos o que tem true no fim da linha: isso é da loja, ou traz arquivo de fora, e só se liga no aparelho. Função nova: uma linha aqui, e o id no porteiro do conector (FUNCAO_DA) ou na skill anima.
'use strict';

// [grupo, [[id, nome, o que faz, nasce desligada]]]
const CF_GRUPOS = [
  ['Consultar', [
    ['sorteio', 'Sortear cartas', 'Tira cartas de um baralho na conversa, sem gravar.'],
    ['oraculos', 'Outros oráculos', 'I Ching, Ogham, pêndulo, chakras e os outros que não são baralho.'],
    ['calculos', 'Mapa, sinastria e números', 'Mapa astral, sinastria, numerologia e os outros cálculos do app.'],
    ['mesa', 'Link da mesa', 'Cria o link para a pessoa ver as cartas no navegador.'],
    ['fotos', 'Fotos das cartas', 'Mostra na conversa as fotos das cartas, sempre com o nome escrito.'],
    ['padrao', 'Consulta de sempre', 'Lê e muda a consulta que vale quando você só faz a pergunta.'],
    ['modelos', 'Consultas prontas', 'Consultas com nome, como amor ou trabalho, cada um com baralho, tiragem e tom.'],
    ['esclarecedora', 'Carta esclarecedora', 'Tira mais uma carta ligada a uma que já saiu, na mesma consulta.'],
    ['pergunta', 'Sugerir pergunta melhor', 'Antes de sortear, propõe outra forma de perguntar. Você decide.'],
    ['estudo', 'Modo estudo', 'Treina as cartas com você, sem gravar nada.']
  ]],
  ['Fichas e consultas', [
    ['fichas', 'Ler fichas', 'Lista e lê as fichas que você mandou.'],
    ['consultas', 'Criar consultas', 'Faz a consulta na conversa, e ela entra na ficha.'],
    ['fila', 'Fila de atendimentos', 'Cria as consultas de várias pessoas de uma vez.'],
    ['revisar', 'Revisar consultas', 'Lê a consulta que você mandou e grava o que você aprovar.'],
    ['ditado', 'Ditar anotação', 'Guarda a anotação que você ditar na consulta certa.'],
    ['preparar', 'Preparar o atendimento', 'Resume a pessoa antes de atender: últimas consultas, lembretes e datas.'],
    ['acrescentar', 'Acrescentar resultado', 'Põe mais uma tiragem, cálculo ou oráculo numa consulta que já existe, ou em Para mim.'],
    ['editar_ficha', 'Criar e corrigir fichas', 'Pede uma ficha nova ou a correção de uma. Só entra quando você buscar.'],
    ['juntar', 'Juntar fichas repetidas', 'Passa tudo de uma ficha para outra. Em Buscar, o app pergunta antes.'],
    ['apagar_ficha', 'Apagar ficha', 'Pede para apagar uma pessoa e as consultas dela. Em Buscar, o app pergunta antes.'],
    ['editar_consulta', 'Corrigir consultas', 'Muda pergunta, data, recado e anotação de uma consulta, ou passa para outra pessoa.'],
    ['apagar_consulta', 'Apagar consulta', 'Pede para apagar uma consulta ou um resultado. Em Buscar, o app pergunta antes.']
  ]],
  ['Leitura', [
    ['abertura', 'Frase de abertura', 'Começa a leitura com uma frase tirada da primeira carta.'],
    ['significados', 'Meus significados', 'Usa nas leituras o sentido que você escreveu para cada carta.'],
    ['comparar', 'Comparar com a última consulta', 'Diz o que mudou e o que voltou desde a vez anterior.'],
    ['estatistica', 'Estatística da ficha', 'Conta as cartas e os assuntos que voltam para a mesma pessoa.'],
    ['irmas', 'Cartas irmãs', 'Avisa quando um par de cartas reaparece junto para a mesma pessoa.'],
    ['segunda', 'Segunda leitura', 'Relê a consulta e aponta o que ficou de fora.'],
    ['recado', 'Recado pronto', 'Escreve um recado curto para você mandar à pessoa.']
  ]],
  ['Rotina', [
    ['agenda', 'Agenda e lembretes', 'Marca voltas e lembretes. Aparecem aqui no Ânima.'],
    ['diario', 'Diário pessoal', 'Guarda o seu diário e o resumo do mês.'],
    ['mes', 'Fecho do mês', 'Soma o mês: consultas, pessoas, cartas e assuntos.']
  ]],
  ['Céu e datas', [
    ['ceu', 'Céu do dia no mapa', 'Compara os planetas do dia com o mapa da pessoa.'],
    ['datas', 'Datas importantes', 'Aniversários e retorno solar que estão chegando.'],
    ['luas', 'Calendário de luas', 'Dia e hora de cada fase da lua.']
  ]],
  ['Aqui no aplicativo', [
    ['livro', 'Livro de leituras', 'Na ficha, um PDF único com tudo da pessoa, em ordem de data.'],
    ['audio', 'Recado em áudio', 'Na consulta, uma voz do Kendra lê o recado pronto. Precisa do Kendra instalado.'],
    ['copia', 'Cópia cifrada', 'No Diário, bloqueio e cópia: guarda as fichas num arquivo que só abre com senha.']
  ]],
  ['Gerir o aplicativo pela conversa', [
    ['guardadas', 'Tiragens guardadas', 'Lê, corrige e apaga tiragens guardadas.'],
    ['gerir_baralhos', 'Baralhos', 'Cria baralho sem fotos, muda nomes e descrições das cartas, apaga carta ou baralho.'],
    ['importar', 'Importar baralhos e mesas', 'Nasce desligada. Ligada, um baralho ou uma mesa radiônica que você recebeu, em .zip ou com as fotos soltas, pode chegar pela conversa e fica no conector, cifrado com a sua senha. Nada entra sozinho: quando você buscar, o Ânima abre o arquivo, diz o que veio e pergunta. Entra sempre como novo.', true],
    ['gerir_tiragens', 'Minhas tiragens', 'Cria, muda e apaga as suas tiragens, com o papel de cada posição, e tira cartas com elas.'],
    ['combos', 'Combos', 'Cria, muda e apaga combos, e faz um deles na conversa.'],
    ['materiais', 'Material em PDF', 'Cria e corrige as páginas do material. O PDF é feito aqui no aparelho.'],
    ['cobrancas', 'Cobranças', 'Vê, cria, cancela e marca como recebida. A chave Pix e o token ficam aqui no aparelho.'],
    ['ajustes', 'Ajustes', 'Lê e muda aparência, sons, gestos e outros ajustes. Senhas e chaves ficam de fora.'],
    ['ajuda_app', 'Dúvidas do aplicativo', 'Responde como se usa o Ânima com o texto de Como usar.']
  ]],
  ['Loja', [
    ['loja', 'Pedidos da loja', 'Nasce desligada. Ligada, a pergunta de cada consulente passa a ficar no conector, cifrada com a sua senha, e é lida pelo Claude, com o nome, o serviço e o prazo. Só os pedidos sem resposta. Não vão áudio, nascimento, contato nem pagamento. O rascunho que o Claude escrever só chega a quem consulta se você publicar aqui. Com ele pode vir um áudio com voz gerada, que você ouve no pedido antes de publicar.', true],
    ['loja_ajustes', 'Editar a loja', 'Nasce desligada. Ligada, o Claude lê os ajustes da loja e propõe mudanças em serviços, preços, pacotes, cupons, perguntas frequentes, regras, prazos, textos, cores e pausa. Nada muda antes de você buscar aqui, a não ser com Loja na hora ligada. Não vão consulentes, pedidos, saldos, imagens, chave Pix nem o token do bot.', true],
    ['loja_na_hora', 'Loja na hora', 'Nasce desligada. Ligada, o que você aprovar na conversa com o Claude vale na loja na hora, sem buscar aqui: pausar e abrir, serviços, preços, pacotes, cupons, perguntas, textos, prazos e cores. Ele mostra o que vai mudar e espera o seu sim. Pagamento, saldo, devolução, chave Pix e imagens ficam de fora: a própria loja recusa. Precisa de Editar a loja. O que mudou fica escrito na tela Loja. Desligar revoga na hora.', true],
    ['loja_publicar', 'Deixar o Claude publicar respostas', 'Nasce desligada. Ligada, o Claude publica na página de consulente a resposta que você aprovar na conversa, sem passar por aqui, e os créditos do pedido são gastos. A permissão só serve para isso, em pedido sem resposta: não aprova pagamento, não mexe em saldo nem na loja. Pode levar um áudio com voz gerada. Precisa de Pedidos da loja. Desligar revoga na hora.', true],
    ['loja_numeros', 'Números da loja', 'Nasce desligada. Ligada, o Claude lê quantos pedidos há em cada situação e serviço, os prazos, o total de vendas e de créditos do mês e quantos pagamentos esperam conferência. Só contas somadas: nada de nome nem de consulente.', true]
  ]],
  ['Administrar pela conversa', [
    ['destrancar', 'Destrancar com a senha escrita', 'Desligado, só o botão Destravar daqui abre as fichas.'],
    ['zerar', 'Zerar o conector', 'Apaga tudo do servidor, depois de você confirmar na conversa.']
  ]]
];
const CF_FUNCOES = CF_GRUPOS.flatMap(([grupo, l]) => l.map(([id, nome, ajuda, off]) => ({ id, nome, ajuda, grupo, soAqui: !!off })));
/** Ao desligar a primeira, a segunda cai junto: não funciona sem ela. */
const CF_CAI = { loja: 'loja_publicar', loja_ajustes: 'loja_na_hora' };
const cfFuncao = (id) => CF_FUNCOES.find((f) => f.id === id);
const cfDaLoja = (id) => /^loja/.test(id);
/** ligadas: {id: true ou false}; o que não está escrito está como nasceu. soAqui: nasce desligada, e só se liga no aparelho. */
const cfLigada = (ligadas, id) => { const v = ligadas && ligadas[id]; return typeof v === 'boolean' ? v : !(cfFuncao(id) || {}).soAqui; };
/** Só os ids que existem, em verdadeiro ou falso. */
function cfLimpar(ligadas, lista) { const o = {}; (lista || CF_FUNCOES).forEach((f) => { if (ligadas && typeof ligadas[f.id] === 'boolean') o[f.id] = ligadas[f.id]; }); return o; }

// ---------------------------------------------------------------- as mesmas funções, para a Muse
// A caixa da Muse (conector/muse.mjs, web/conector-muse.js) usa esta lista, com interruptores próprios: lá, todas nascem desligadas e só se ligam no aparelho.
const CF_MUSE_FORA = ['livro', 'audio', 'copia']; // são só do aplicativo: não há o que a Muse fazer
const CF_MUSE = {
  fichas: ['Ler fichas', 'Lista e lê as fichas que você autorizou. As outras não existem para ela.'],
  consultas: ['Criar consultas', 'Faz a consulta na conversa, ou registra uma que já foi feita, com as cartas que saíram, só para quem tem ficha autorizada.'],
  fila: ['Fila de atendimentos', 'Cria as consultas de várias pessoas de uma vez, todas com ficha autorizada.'],
  editar_ficha: ['Criar e corrigir fichas', 'Pede uma ficha nova ou a correção de uma autorizada. Só entra quando você buscar. A nova só fica autorizada se você marcar, ou se Todas as fichas autorizadas estiver ligada.'],
  guardadas: ['Tiragens guardadas', 'Lê, corrige e apaga tiragens guardadas, só as suas e as de ficha autorizada.'],
  cobrancas: ['Cobranças', 'Vê, cria, cancela e marca como recebida, só em tiragem que ela pode ver. A chave Pix e o token ficam aqui no aparelho.'],
  loja: ['Pedidos da loja', 'Ligada, ficam na caixa dela, cifrados com a senha dela, o nome, a pergunta, o serviço, o prazo e as cartas que já saíram. Só pedidos sem resposta, e só de quem aceitou na página o texto que fala da Muse. Contato, link, código, data e valor saem tapados. Não vão áudio, contexto, nascimento, cálculo nem pagamento. Com o rascunho, ela pode mandar um áudio com voz gerada, que você ouve no pedido antes de publicar.'],
  loja_ajustes: ['Editar a loja', 'Ligada, a Muse lê os ajustes da loja e propõe mudanças em serviços, preços, pacotes, cupons, perguntas frequentes, regras, prazos, textos, cores e pausa. Nada muda antes de você buscar aqui, a não ser com Loja na hora ligada. Pode sugerir o flyer de um serviço que você criou, com texto alternativo: você vê dentro do serviço e escolhe usar ou descartar. Se você disser sim ao flyer na conversa, ela publica direto na página, sem passar por aqui.'],
  loja_na_hora: ['Loja na hora', 'Ligada, o que você aprovar na conversa com a Muse vale na loja na hora, sem buscar aqui: pausar e abrir, serviços, preços, pacotes, cupons, perguntas, textos, prazos e cores. Ela mostra o que vai mudar e espera o seu sim. Pagamento, saldo, devolução e chave Pix ficam de fora: a própria loja recusa. Precisa de Editar a loja. O que mudou fica escrito na tela Loja. Desligar revoga na hora.'],
  loja_publicar: ['Deixar a Muse publicar respostas', 'Ligada, a Muse publica na página da pessoa a resposta que você aprovar na conversa, sem passar por aqui, e os créditos do pedido são gastos. Pode levar um áudio com voz gerada. O bot avisa cada uma. Precisa de Pedidos da loja e do seu Telegram ligado ao bot. Desligar revoga na hora.'],
  loja_numeros: ['Números da loja', 'Ligada, a Muse lê quantos pedidos há em cada situação e serviço, os prazos, o total de vendas e de créditos do mês e quantos pagamentos esperam conferência. Só contas somadas: nada de nome nem de consulente.'],
  zerar: ['Zerar a caixa da Muse', 'Apaga do servidor tudo o que está na caixa dela, depois de você confirmar na conversa. Não toca na do Claude.']
};
// Só dela, por decisão de quem é dono do app: os relatos, que antes a chave da ponte da loja dava. O conector pede à loja na hora, com uma permissão que só lê isto.
const CF_SO_MUSE = [
  ['loja_relatos', 'Relatos de problemas', 'Ligada, a Muse lê os relatos novos de Algo deu errado e marca como triados. Contato, link, código, data e o nome de quem escreveu saem tapados. A página avisa a pessoa antes de enviar, e relato mandado antes de ligar não vai.']
].map(([id, nome, ajuda]) => ({ id, nome, ajuda, grupo: 'Loja', soAqui: true }));
// Também só dela: o Pix automático (conector/pix.mjs, web/pix-muse.js). Liga-se numa tela própria, com a digital ou a senha.
const CF_PIX = { id: 'pix', nome: 'Pix automático', ajuda: 'Ligada, a Muse pode mandar a sua chave Pix no WhatsApp quando você não está, só a quem tem ficha com nome completo e nascimento, pergunta e serviço registrados, e pediu o Pix depois disso. Uma vez por pedido, com limite por dia. Liga-se na tela Pix automático, com a digital ou a senha. Desligar apaga a chave do conector na hora.', grupo: 'Pagamento', soAqui: true };
/** Tudo o que a caixa da Muse pode ter, na ordem da tela. */
const CF_DA_MUSE = CF_FUNCOES.filter((f) => !CF_MUSE_FORA.includes(f.id)).flatMap((f) => (f.id === 'loja_numeros' ? [f, ...CF_SO_MUSE, CF_PIX] : [f]));
const cfFuncaoMuse = (id) => CF_DA_MUSE.find((f) => f.id === id);
const cfDaMuse = (id) => { const f = cfFuncaoMuse(id) || cfFuncao(id), [nome, ajuda] = CF_MUSE[id] || [f.nome, f.ajuda]; return { nome, ajuda }; };
// As respostas do servidor foram escritas para o Claude: aqui viram as da Muse, só nestas frases, para não mexer no texto de ninguém.
const CF_FALA_MUSE = [
  ['Perfil e ajustes, Assistentes, Claude, O que o Claude pode fazer', 'Perfil e ajustes, Assistentes, Muse, O que a Muse pode fazer'], ['O que o Claude pode fazer', 'O que a Muse pode fazer'],
  ['Perfil e ajustes, Assistentes, Claude', 'Perfil e ajustes, Assistentes, Muse'], ['Mandar as fichas dos consulentes', 'Mandar as fichas autorizadas'],
  ['Buscar do Claude', 'Buscar da Muse'], ['Revisar com o Claude', 'Revisar com a Muse'], ['Deixar o Claude publicar respostas', 'Deixar a Muse publicar respostas'],
  ['Deixar disponível no Claude', 'Deixar disponível na Muse'], ['deixado disponível no Claude', 'deixado disponível na Muse'], ['criadas pelo Claude', 'criadas pela Muse']
];
const cfFalaMuse = (t) => CF_FALA_MUSE.reduce((s, [de, por]) => s.split(de).join(por), String(t));

// ---------------------------------------------------------------- e para o ChatGPT
// É a caixa da Muse, sem a loja: na página da loja, quem compra aceitou um texto que fala do Claude e da Muse, e não do ChatGPT.
const CF_DO_GPT = CF_DA_MUSE.filter((f) => !/^(loja|pix$)/.test(f.id));
/** Só para texto do próprio Ânima, nunca para o que alguém escreveu. */
const cfComoGpt = (t) => [[/(^|[^\p{L}])([Pp])ela Muse/gu, '$1$2elo ChatGPT'], [/(^|[^\p{L}])([DdNn])a Muse/gu, '$1$2o ChatGPT'], [/(^|[^\p{L}])à Muse/gu, '$1ao ChatGPT'], [/(^|[^\p{L}])a Muse/gu, '$1o ChatGPT'], [/(^|[^\p{L}])A Muse/gu, '$1O ChatGPT'], [/\bMuse\b/g, 'ChatGPT'], [/\bda Meta\b/g, 'da OpenAI'], [/\ba Meta\b/g, 'a OpenAI'], [/\bMeta\b/g, 'OpenAI'],
  [/\bcaixa dela\b/g, 'caixa dele'], [/\bsenha dela\b/g, 'senha dele']].reduce((s, [de, por]) => s.replace(de, por), String(t));
const cfDoGpt = (id) => { const { nome, ajuda } = cfDaMuse(id); return { nome: cfComoGpt(nome), ajuda: cfComoGpt(ajuda) }; };
const CF_FALA_GPT = CF_FALA_MUSE.map(([de, por]) => [de, cfComoGpt(por)]);
const cfFalaGpt = (t) => CF_FALA_GPT.reduce((s, [de, por]) => s.split(de).join(por), String(t));
