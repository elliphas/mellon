// Ânima: as funções do conector do Claude que se ligam e desligam em Ajustes. Só dados, sem tela.
// O app e o servidor leem esta mesma lista (conector/preparar.js junta este arquivo ao do conector).
// Tudo nasce ligado, menos o que tem true no fim da linha: isso é da loja, e só se liga no aparelho. Função nova: uma linha aqui, e o id no porteiro do conector (FUNCAO_DA) ou na skill anima.
'use strict';

// [grupo, [[id, nome, o que faz, nasce desligada]]]
const CF_GRUPOS = [
  ['Jogar', [
    ['sorteio', 'Sortear cartas', 'Tira cartas de um baralho na conversa, sem gravar.'],
    ['oraculos', 'Outros oráculos', 'I Ching, Ogham, pêndulo, chakras e os outros que não são baralho.'],
    ['calculos', 'Mapa, sinastria e números', 'Mapa astral, sinastria, numerologia e os outros cálculos do app.'],
    ['mesa', 'Link da mesa', 'Cria o link para a pessoa ver as cartas no navegador.'],
    ['fotos', 'Fotos das cartas', 'Mostra na conversa as fotos das cartas, sempre com o nome escrito.'],
    ['padrao', 'Padrão de jogo', 'Lê e muda o jogo que vale quando você só faz a pergunta.'],
    ['modelos', 'Modelos de leitura', 'Jogos com nome, como amor ou trabalho, cada um com baralho, tiragem e tom.'],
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
    ['juntar', 'Juntar fichas repetidas', 'Passa tudo de uma ficha para outra. O app pergunta antes.'],
    ['apagar_ficha', 'Apagar ficha', 'Pede para apagar uma pessoa e as consultas dela. O app pergunta antes.'],
    ['editar_consulta', 'Corrigir consultas', 'Muda pergunta, data, recado e anotação de uma consulta, ou passa para outra pessoa.'],
    ['apagar_consulta', 'Apagar consulta', 'Pede para apagar uma consulta ou um resultado. O app pergunta antes.']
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
    ['gerir_tiragens', 'Minhas tiragens', 'Cria, muda e apaga as suas tiragens, com o papel de cada posição, e joga com elas.'],
    ['combos', 'Combos', 'Cria, muda e apaga combos, e joga um deles na conversa.'],
    ['materiais', 'Material em PDF', 'Cria e corrige as páginas do material. O PDF é feito aqui no aparelho.'],
    ['cobrancas', 'Cobranças', 'Vê, cria, cancela e marca como recebida. A chave Pix e o token ficam aqui no aparelho.'],
    ['ajustes', 'Ajustes', 'Lê e muda aparência, sons, gestos e outros ajustes. Senhas e chaves ficam de fora.'],
    ['ajuda_app', 'Dúvidas do aplicativo', 'Responde como se usa o Ânima com o texto de Como usar.']
  ]],
  ['Loja', [
    ['loja', 'Pedidos da loja', 'Nasce desligada. Ligada, a pergunta do cliente passa a ficar no conector, cifrada com a sua senha, e é lida pelo Claude, com o nome, o serviço e o prazo. Só os pedidos sem resposta. Não vão áudio, nascimento, contato nem pagamento. O rascunho que o Claude escrever só chega ao cliente se você publicar aqui.', true],
    ['loja_ajustes', 'Editar a loja', 'Nasce desligada. Ligada, o Claude lê os ajustes da loja e propõe mudanças em serviços, preços, pacotes, cupons, perguntas frequentes, regras, prazos, textos, cores e pausa. Nada muda antes de você buscar aqui. Não vão clientes, pedidos, saldos, imagens, chave Pix nem o token do bot.', true],
    ['loja_publicar', 'Deixar o Claude publicar respostas', 'Nasce desligada. Ligada, o Claude publica na página do cliente a resposta que você aprovar na conversa, sem passar por aqui, e os créditos do pedido são gastos. A permissão só serve para isso, em pedido sem resposta: não aprova pagamento, não mexe em saldo nem na loja. Precisa de Pedidos da loja. Desligar revoga na hora.', true]
  ]],
  ['Administrar pela conversa', [
    ['destrancar', 'Destrancar com a senha escrita', 'Desligado, só o botão Destravar daqui abre as fichas.'],
    ['zerar', 'Zerar o conector', 'Apaga tudo do servidor, depois de você confirmar na conversa.']
  ]]
];
const CF_FUNCOES = CF_GRUPOS.flatMap(([grupo, l]) => l.map(([id, nome, ajuda, off]) => ({ id, nome, ajuda, grupo, soAqui: !!off })));
const cfFuncao = (id) => CF_FUNCOES.find((f) => f.id === id);
/** ligadas: {id: true ou false}; o que não está escrito está como nasceu. soAqui: nasce desligada, e só se liga no aparelho. */
const cfLigada = (ligadas, id) => { const v = ligadas && ligadas[id]; return typeof v === 'boolean' ? v : !(cfFuncao(id) || {}).soAqui; };
/** Só os ids que existem, em verdadeiro ou falso. */
function cfLimpar(ligadas) { const o = {}; CF_FUNCOES.forEach((f) => { if (ligadas && typeof ligadas[f.id] === 'boolean') o[f.id] = ligadas[f.id]; }); return o; }
