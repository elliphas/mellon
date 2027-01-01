// Diagnóstico: lista de conferência por versão, com botões que alternam, nota por item,
// relatório em texto, guardado no aparelho e que dá para mandar.
// Usa: $, A, falar, ir, perguntar (app.js). A lista de cada versão fica em DIAG_LISTAS.
// Para uma versão nova: acrescente a chave da versão; a tela usa a lista da versão instalada
// ou, se não houver, a mais nova que existir.
// Cada item: [texto, aviso]. O aviso diz o que já foi conferido e onde.
const DIAG_LISTAS = {
  '1.86': [
    ['Mesa radiônica com fotos', [
      ['Importar o .zip da mesa com fotos que antes falhava: a mesa chega, com as imagens nas cartas certas.', 'testado no navegador, com mesa de teste; o arquivo que falhou e o aparelho não testados'],
      ['Importar um .zip com as imagens soltas, fora do mesa.json, continua funcionando.', 'não testado no aparelho']
    ]]
  ],
  '1.85': [
    ['Fichas e consultas pela caixa', [
      ['Na tela da Muse, Todas as fichas autorizadas vem desligada; ao ligar, o aviso diz que os dados vão para a Meta.', 'testado no navegador; aparelho, TalkBack e Muse não testados'],
      ['Com a opção ligada, desmarcar uma ficha a deixa de fora, e a tela lista quem ficou.', 'testado no navegador; aparelho, TalkBack e Muse não testados'],
      ['Uma consulta já feita, registrada pela Muse, entra na ficha ao Buscar, com as cartas, posições, invertidas, leitura e data certas.', 'testado no navegador; aparelho, TalkBack e Muse não testados']
    ]]
  ],
  '1.85': [
    ['Todas as fichas autorizadas e consulta já feita', [
      ['Em Assistentes, Muse, Todas as fichas autorizadas vem desligada. Ao ligar, o app avisa que nomes e dados vão para a Meta e pergunta antes.', 'testado no navegador, com servidor local; aparelho, TalkBack e NVDA não testados'],
      ['Com ela ligada, a ficha nova já aparece com Autorizada para a Muse marcada, sem perguntar.', 'testado no navegador, com servidor local; aparelho, TalkBack e NVDA não testados'],
      ['Desmarcar uma ficha tira só ela, e a tela da Muse diz quem ficou de fora.', 'testado no navegador, com servidor local; aparelho, TalkBack e NVDA não testados'],
      ['No ChatGPT, a mesma opção existe, separada, e não leva consulentes da loja.', 'testado no navegador, com servidor local; ChatGPT de verdade não testado'],
      ['Pedir à Muse que registre uma consulta já feita, com data, cartas e leitura: depois de Buscar da Muse, ela aparece na ficha na data certa, com as mesmas cartas.', 'testado com servidor de mentira; Cloudflare e Muse não testados']
    ]]
  ],
  '1.84': [
    ['Flyer e novidades', [
      ['Na loja, ao editar um serviço criado por você, dá para escolher o flyer, escrever o texto alternativo, guardar e tirar.', 'testado no navegador; não testado no aparelho nem na Cloudflare'],
      ['Num serviço que já vem na loja, o campo do flyer não aparece.', 'testado no navegador; não testado no aparelho nem na Cloudflare'],
      ['Na página da loja, o flyer aparece no serviço e o leitor de tela lê o texto alternativo.', 'testado no navegador; não testado no aparelho nem na Cloudflare'],
      ['A sugestão da Muse aparece na edição do serviço, com Usar este flyer e Descartar; antes disso nada muda na página.', 'testado no navegador; não testado no aparelho nem na Cloudflare'],
      ['As mesas radiônicas aparecem em Consultar, sem experimental.', 'testado no navegador; não testado no aparelho nem na Cloudflare']
    ]]
  ],
  '1.82': [
    ['O dedo em cima da opção (o mais importante)', [
      ['Logo ao abrir o app, com o TalkBack, pôr o dedo num botão e tocar duas vezes: abre na primeira vez, sem precisar deslizar.', 'testado no navegador; aparelho, TalkBack e NVDA não testados'],
      ['Depois de cada fala do Ânima, pôr o dedo na última opção da tela, embaixo: ela é lida e abre.', 'testado no navegador; aparelho, TalkBack e NVDA não testados'],
      ['Nas caixas de marcar, pôr o dedo em cima do texto, e não só do quadradinho: ela é lida com o nome e marca.', 'testado no navegador; aparelho, TalkBack e NVDA não testados'],
      ['Na Loja, abrir a tela e, enquanto ela busca, pôr o dedo num pedido: o foco não foge.', 'testado no navegador; aparelho, TalkBack e NVDA não testados'],
      ['Se ainda falhar: diga a tela, o botão e o que o TalkBack falou.', 'testado no navegador; aparelho, TalkBack e NVDA não testados']
    ]],
    ['Tela inicial e Consultar', [
      ['A tela inicial tem Continuar, só quando há algo em andamento, Consultar, Consulentes, Baralhos, Loja e Perfil e ajustes.', 'testado no navegador; aparelho, TalkBack e NVDA não testados'],
      ['Consultar: Consulta rápida abre os oráculos sem ficha. Consulta com ficha pede a pessoa e os oráculos.', 'testado no navegador; aparelho, TalkBack e NVDA não testados'],
      ['Consultas prontas: a de sempre vem primeiro. Criar outra, abrir e tocar em Usar como a consulta de sempre. A que valia antes continua na lista.', 'testado no navegador; aparelho, TalkBack e NVDA não testados'],
      ['Num pedido de cartas da loja, Tirar a consulta de sempre usa a que você marcou.', 'testado no navegador; aparelho, TalkBack e NVDA não testados']
    ]],
    ['Perfil e ajustes', [
      ['Os sete grupos abrem, e Voltar retorna para o grupo e para Perfil e ajustes.', 'testado no navegador; aparelho, TalkBack e NVDA não testados'],
      ['Escrever gestos no campo de busca: ele diz quantos achou. Tocar num resultado abre a tela com o foco no ajuste.', 'testado no navegador; aparelho, TalkBack e NVDA não testados'],
      ['Assistentes: Claude e Muse dizem se estão ligados, e por dentro têm a mesma ordem.', 'testado no navegador; aparelho, TalkBack e NVDA não testados'],
      ['Perfil e assinatura: o nome nas imagens e o nome, a frase e os contatos do arquivo estão juntos, com o que você já tinha escrito.', 'testado no navegador; aparelho, TalkBack e NVDA não testados'],
      ['Na primeira vez que abrir a versão nova, o Ânima fala o que mudou de lugar. Na segunda, não.', 'testado no navegador; aparelho, TalkBack e NVDA não testados']
    ]],
    ['Loja e Ajuda para escrever', [
      ['O botão Loja diz quantos pedidos esperam. Na Loja, eles vêm primeiro, por prazo.', 'testado no navegador; aparelho, TalkBack e NVDA não testados'],
      ['Num pedido, Ajuda para escrever pergunta se é o Claude ou a Muse. O rascunho de um não apaga o da outra.', 'testado no navegador; aparelho, TalkBack e NVDA não testados'],
      ['Nada é publicado sem Conferir e publicar.', 'testado no navegador; aparelho, TalkBack e NVDA não testados']
    ]],
    // MESA-RAD (experimental): ao tirar a mesa, apague esta área também
    ['Mesas radiônicas prontas', [
      ['Ligar em Experimentos e abrir em Consultar: há duas mesas, a do Arcanjo Miguel e a de Tranca-Rua das Almas, cada uma com desenho descrito.', 'testado no navegador; aparelho, TalkBack e NVDA não testados'],
      ['A mesa que você já tinha editado continua igual.', 'testado no navegador; aparelho, TalkBack e NVDA não testados'],
      ['Emitir uma carta: o app lê o nome e o comando e pergunta antes. Carta em branco diz que está sem comando e dá para emitir.', 'testado no navegador; aparelho, TalkBack e NVDA não testados'],
      ['Na Porta Fechada, o nome da pessoa atendida entra no lugar de [nome].', 'testado no navegador; aparelho, TalkBack e NVDA não testados'],
      ['Editar, duplicar e apagar uma mesa pronta. A apagada não volta.', 'testado no navegador; aparelho, TalkBack e NVDA não testados']
    ]]
  ],
  '1.81': [
    // MESA-RAD (experimental): ao tirar a mesa, apague esta área também
    ['Mesas radiônicas completas', [
      ['Ajustes, Experimentos, Mesas radiônicas: ligar e tocar em Abrir as mesas radiônicas. A Mesa do Arcanjo Miguel já está lá, com 27 cartas, e diz o que falta preencher.', 'testado no navegador, com arquivos e movimento de mentira; aparelho, TalkBack e NVDA não testados'],
      ['Editar esta mesa: mudar nome, descrição, preço, comando, tempo e toques da vibração. Sair e voltar: ficou guardado.', 'testado no navegador, com arquivos e movimento de mentira; aparelho, TalkBack e NVDA não testados'],
      ['Escolher o desenho da mesa e a imagem de uma carta, e escrever a descrição: o TalkBack lê a sua descrição ao passar pela imagem.', 'testado no navegador, com arquivos e movimento de mentira; aparelho, TalkBack e NVDA não testados'],
      ['Criar, duplicar, editar e apagar uma mesa. A mesa original não muda quando a cópia muda.', 'testado no navegador, com arquivos e movimento de mentira; aparelho, TalkBack e NVDA não testados'],
      ['Mandar esta mesa para o WhatsApp e, de lá, abrir o arquivo com o Ânima: entra como mesa nova, com as imagens. Um baralho em arquivo continua entrando como baralho.', 'testado no navegador, com arquivos e movimento de mentira; aparelho, TalkBack e NVDA não testados'],
      ['Importar um arquivo que não é de mesa, ou com o mesa.json estragado: o aplicativo diz o motivo, e nada muda.', 'testado no navegador, com arquivos e movimento de mentira; aparelho, TalkBack e NVDA não testados'],
      ['Começar um atendimento com pessoa nova, por nome e data: a ficha aparece em Consulentes. A foto é opcional.', 'testado no navegador, com arquivos e movimento de mentira; aparelho, TalkBack e NVDA não testados'],
      ['Embaralhar com a mão, pelos dois caminhos: calibra, vibra, você mexe, sente um toque, para, e ele diz as três cartas. Com a mão parada, nada sai.', 'testado no navegador, com arquivos e movimento de mentira; aparelho, TalkBack e NVDA não testados'],
      ['Medir antes, pelo movimento: pergunta É 50 ou mais, e segue até dar a medida. Escrever a medida também funciona.', 'testado no navegador, com arquivos e movimento de mentira; aparelho, TalkBack e NVDA não testados'],
      ['Emitir uma carta: o comando é lido inteiro antes da vibração. Proteger vibra uma vez, Limpar duas, Fortalecer três. No fim, uma vibração longa.', 'testado no navegador, com arquivos e movimento de mentira; aparelho, TalkBack e NVDA não testados'],
      ['Se o comando for cortado pela vibração: aumente o tempo por letra em Leitura do movimento, Ajustes da leitura.', 'testado no navegador, com arquivos e movimento de mentira; aparelho, TalkBack e NVDA não testados'],
      ['Começar a limpeza de 21 dias, marcar o dia de hoje e anotar. A primeira tela das mesas mostra em que dia está.', 'testado no navegador, com arquivos e movimento de mentira; aparelho, TalkBack e NVDA não testados'],
      ['Relato para mandar: copiar e colar no WhatsApp. Não leva preço, nascimento, foto nem anotação.', 'testado no navegador, com arquivos e movimento de mentira; aparelho, TalkBack e NVDA não testados'],
      ['Fazer e restaurar uma cópia de segurança: as mesas voltam, com imagens. Os atendimentos do celular continuam como estavam.', 'testado no navegador, com arquivos e movimento de mentira; aparelho, TalkBack e NVDA não testados']
    ]],
    ['Muse: só a caixa (mudou)', [
      ['Loja, Ajustes da loja: não há mais Ponte da loja. Tudo da Muse fica em Claude, Caixa da Muse.', 'testado no navegador, com servidor local; aparelho, TalkBack e NVDA não testados'],
      ['Se a chave antiga da ponte ainda vale, a Caixa da Muse diz o que ela pode e mostra um botão só: Apagar a chave antiga da ponte. Ele pergunta antes, diz o que some, e depois o aviso sai e o foco vai para o título.', 'testado no navegador, com servidor local; aparelho, TalkBack e NVDA não testados'],
      ['O que a Muse pode fazer: a contagem diz quais faltam, com as da loja à parte. Ligar todas não liga as cinco da loja, e a fala diz os nomes. Cada uma se marca na lista.', 'testado no navegador, com servidor local; aparelho, TalkBack e NVDA não testados']
    ]]
  ],
  '1.80': [
    ['Áudio na resposta da loja (novo)', [
      ['Loja, um pedido, Áudio da resposta: Gravar um áudio, falar depois de ouvir Pode falar, e Parar a gravação. O foco fica no mesmo botão, e a fala do leitor não entra no começo.', 'testado no navegador, com servidor e microfone de mentira; aparelho, TalkBack, NVDA e iPhone não testados'],
      ['Tocar, pausar, voltar e avançar 10 segundos, gravar de novo e apagar.', 'testado no navegador, com servidor e microfone de mentira; aparelho, TalkBack, NVDA e iPhone não testados'],
      ['Escolher um áudio do aparelho: MP3, M4A, OGG e WAV entram. Outro tipo, mais de 5 megabytes ou mais de 10 minutos: o app diz o motivo.', 'testado no navegador, com servidor e microfone de mentira; aparelho, TalkBack, NVDA e iPhone não testados'],
      ['Conferir e publicar sem ter ouvido: o app pede para ouvir e leva ao botão Tocar. Sem texto, não publica.', 'testado no navegador, com servidor e microfone de mentira; aparelho, TalkBack, NVDA e iPhone não testados'],
      ['Na página de quem pediu: o texto, e depois Áudio da resposta. Não toca sozinho. Tocar, pausar, voltar, avançar e baixar.', 'testado no navegador, com servidor e microfone de mentira; aparelho, TalkBack, NVDA e iPhone não testados'],
      ['Áudio de arquivo com a marca de voz gerada, e áudio da Muse: a página diz Voz gerada por inteligência artificial.', 'testado no navegador, com servidor e microfone de mentira; aparelho, TalkBack, NVDA e iPhone não testados'],
      ['A Muse manda um áudio com o rascunho, pela caixa ou pela ponte: ele aparece no pedido, e só vai depois de você ouvir. Se ela trocar, o app avisa e não publica.', 'testado com servidor de mentira; Cloudflare e Muse não testados'],
      ['Publicar pela Muse com áudio: a prévia na conversa diz a duração, e o bot diz que foi com áudio.', 'testado com servidor de mentira; Cloudflare e Muse não testados']
    ]]
  ],
  '1.79': [
    ['Uma chave só para a Muse (novo)', [
      ['Claude, Caixa da Muse, e Loja, Ajustes da loja, Ponte da loja: cada tela diz qual é a sua chave, como ela começa e para que serve.', 'testado no navegador, com servidor local; aparelho, TalkBack e NVDA não testados'],
      ['O que a Muse pode fazer: Números da loja e Relatos de problemas existem, desligadas. Ligar cada uma explica o risco e pergunta. No Claude, elas não aparecem.', 'testado no navegador, com servidor local; aparelho, TalkBack e NVDA não testados'],
      ['Com Números da loja ligada, a Muse lê as contas da loja só com a chave da caixa.', 'testado com servidor de mentira; Cloudflare e Muse não testados'],
      ['Com Relatos de problemas ligada, a página de consulente avisa antes de enviar. A Muse lê o relato novo, com contato e código tapados, e marca como triado. Os de antes não vão.', 'testado com servidor de mentira; Cloudflare e Muse não testados'],
      ['Com a caixa e a ponte ligadas, as duas telas avisam que dá para desligar a ponte. Desligar ou revogar a ponte: a caixa continua lendo.', 'testado com servidor de mentira; Cloudflare e Muse não testados'],
      ['Desligar Relatos de problemas: a página para de avisar e a Muse para de ler. Revogar a chave da caixa: a loja também esquece a permissão.', 'testado com servidor de mentira; Cloudflare e Muse não testados']
    ]],
    // MESA-RAD (experimental): ao tirar a mesa, apague esta área também
    ['Mesa do Arcanjo Miguel, dedo na tela', [
      ['Experimentos, Mesa do Arcanjo Miguel, Caminho da leitura: escolher Dedo na tela. A tela explica como usar com o TalkBack e como sair. Falta calibrar.', 'testado no navegador com área de mentira; a área de verdade, o TalkBack e o aparelho não testados'],
      ['TalkBack ligado, tocar em Calibrar: abre a área, e a instrução é falada. Apoiar um dedo, ouvir Área do dedo e deixar parado: vibra, calibra e diz o tremor.', 'testado no navegador com área de mentira; a área de verdade, o TalkBack e o aparelho não testados'],
      ['Começar a leitura, apoiar, esperar e deslizar sem levantar: para cima e para baixo, de lado e em círculo nos dois sentidos. Cada um é dito certo, com clareza e velocidade.', 'testado no navegador com área de mentira; a área de verdade, o TalkBack e o aparelho não testados'],
      ['Se com o dedo apoiado nada chegar: tocar duas vezes, segurar no segundo toque e deslizar sem soltar. Diga qual dos dois jeitos funcionou.', 'testado no navegador com área de mentira; a área de verdade, o TalkBack e o aparelho não testados'],
      ['Dedo parado por um minuto, ou tirar o dedo: nenhuma resposta é dita.', 'testado no navegador com área de mentira; a área de verdade, o TalkBack e o aparelho não testados'],
      ['Sair da área pelo Voltar, pelo gesto de voltar do TalkBack, pelo botão Parar, trocando de aplicativo e esperando o tempo limite. Em todos, a página volta e o TalkBack continua normal.', 'testado no navegador com área de mentira; a área de verdade, o TalkBack e o aparelho não testados'],
      ['Repetir a leitura com o TalkBack desligado: o dedo funciona igual.', 'testado no navegador com área de mentira; a área de verdade, o TalkBack e o aparelho não testados'],
      ['Teste comparativo nos dois caminhos, celular apoiado e dedo na tela: no fim aparece Os caminhos, lado a lado.', 'testado no navegador com área de mentira; a área de verdade, o TalkBack e o aparelho não testados']
    ]]
  ],
  '1.78': [
    ['Caixa da Muse no conector (novo)', [
      ['Claude, Muse: a tela diz que está desligada e explica o risco. Criar a caixa e a chave pergunta antes, e a chave some ao sair da tela.', 'testado no navegador, com servidor local; aparelho, TalkBack e NVDA não testados'],
      ['Criar a senha da Muse com a mesma senha do Claude: o app recusa.', 'testado no navegador, com servidor local; aparelho, TalkBack e NVDA não testados'],
      ['O que a Muse pode fazer: todas desligadas. Ligar todas não liga as da loja.', 'testado no navegador, com servidor local; aparelho, TalkBack e NVDA não testados'],
      ['Na ficha, Mais opções, Autorizada para a Muse: vem desmarcada, explica o risco e pergunta. Com Nunca mandar esta ficha, não deixa marcar.', 'testado no navegador, com servidor local; aparelho, TalkBack e NVDA não testados'],
      ['Com Mandar as fichas autorizadas ligado, só a ficha marcada chega à Muse. O nome de outra pessoa com ficha sai tapado.', 'testado com servidor de mentira; Cloudflare e Muse não testados'],
      ['A Muse pede uma correção: ela não aparece em Buscar do Claude. Buscar da Muse lista o pedido e pergunta; Agora não deixa tudo esperando.', 'testado com servidor de mentira; Cloudflare e Muse não testados'],
      ['Desmarcar a ficha: a Muse para de ler na hora. O Claude continua com a dele.', 'testado com servidor de mentira; Cloudflare e Muse não testados'],
      ['Pedidos da loja para a Muse: só o de quem aceitou o texto. Publicar pede o Telegram ligado ao bot, e o bot diz que foi a Muse.', 'testado com servidor de mentira; Cloudflare e Muse não testados'],
      ['Zerar a caixa da Muse e Revogar a chave: a do Claude não muda.', 'testado com servidor de mentira; Cloudflare e Muse não testados']
    ]]
  ],
  '1.76': [
    ['Muse na loja: ajustes, pedidos, rascunhos e publicar (novo)', [
      ['Página de consulente, depois de publicar a loja: ela pede de novo o aceite do uso dos dados. O texto diz que a Muse, da Meta, pode ler o nome e a pergunta.', 'testado no navegador, com servidor local; aparelho, TalkBack e NVDA não testados'],
      ['Loja, Ajustes da loja, Ponte com a Muse: Ajustes da loja, Pedidos, Rascunhos e Publicar vêm desligadas. Cada uma diz o risco e pergunta antes de ligar.', 'testado no navegador, com servidor local; aparelho, TalkBack e NVDA não testados'],
      ['Ligar Rascunhos ou Publicar sem Pedidos: o app diz para ligar Pedidos antes, e a caixa volta. Publicar sem o Telegram ligado ao bot também é recusado.', 'testado no navegador, com servidor local; aparelho, TalkBack e NVDA não testados'],
      ['Ligar Pedidos: o app diz quantos foram e quantos ficaram de fora. No pedido, a parte Muse diz se ele foi ou por que não foi.', 'testado no navegador, com servidor local; aparelho, TalkBack e NVDA não testados'],
      ['Marcar Nunca mandar esta ficha para o Claude nem para a Muse: o pedido dessa pessoa some para a Muse na hora.', 'testado no navegador, com servidor local; aparelho, TalkBack e NVDA não testados'],
      ['A Muse propõe uma mudança na loja: ela aparece na primeira tela da Loja, com o valor de antes e o de depois. Publicar muda a loja; Recusar não muda nada.', 'testado com servidor e Telegram de mentira; Cloudflare, Telegram e Muse não testados'],
      ['A Muse sorteia cartas e guarda um rascunho: no pedido, Revisar o rascunho da Muse põe o texto e a tiragem na resposta, e nada sai antes de Conferir e publicar.', 'testado com servidor e Telegram de mentira; Cloudflare, Telegram e Muse não testados'],
      ['Com Publicar ligada, a Muse mostra a resposta inteira, espera o seu sim e publica. O bot avisa você, e o Registro mostra o código do pedido.', 'testado com servidor e Telegram de mentira; Cloudflare, Telegram e Muse não testados'],
      ['Desligar Pedidos: Rascunhos e Publicar desligam junto, e a Muse não lê mais nenhum pedido.', 'testado no navegador, com servidor local; aparelho, TalkBack e NVDA não testados']
    ]]
  ],
  '1.75': [
    ['Relato de problemas da loja (novo)', [
      ['Página de consulente, depois de publicar a loja: ela pede de novo o aceite do uso dos dados. O texto fala da triagem dos relatos pela Muse.', 'testado no navegador; aparelho, TalkBack e NVDA não testados'],
      ['Tocar em Algo deu errado?: o formulário abre. Enviar vazio diz que falta escrever, e o foco volta ao campo.', 'testado no navegador; aparelho, TalkBack e NVDA não testados'],
      ['Num pedido, tocar em Algo deu errado neste pedido?: o relato já vem ligado a ele, e dá para desligar.', 'testado no navegador; aparelho, TalkBack e NVDA não testados'],
      ['Sem internet, enviar: diz o motivo e o texto continua no campo. Com internet, enviar: diz o número do relato, e ele aparece em Os seus relatos.', 'testado no navegador; aparelho, TalkBack e NVDA não testados'],
      ['Relatar em Pagamento: o bot avisa você na hora, só com o número e a área.', 'testado com servidor local; Cloudflare, Telegram e Muse não testados'],
      ['Loja, Relatos de problemas: ler, abrir o pedido, marcar Em análise, Resolvido ou Não é bug, e apagar. A pessoa vê a situação na página.', 'testado no navegador; aparelho, TalkBack e NVDA não testados'],
      ['Ponte com a Muse: Relatos começa desligado. Com chave antiga, a tela pede para trocar a chave antes. Ligar pergunta antes e muda o aviso da página.', 'testado no navegador; aparelho, TalkBack e NVDA não testados'],
      ['A Muse lê só os relatos novos mandados depois de ligar, com contato e código tapados, e marca como triados. O Registro mostra as chamadas.', 'testado com servidor local; Cloudflare, Telegram e Muse não testados']
    ]]
  ],
  // MESA-RAD (experimental): ao tirar a mesa, apague esta área (ver mesa-rad.js)
  '1.74': [
    ['Mesa do Arcanjo Miguel, teste do sensor', [
      ['Ajustes, Experimentos: Mesa do Arcanjo Miguel começa desligada. Ligar: aparece o botão Abrir a mesa do Arcanjo Miguel. Desligar: ele some.', 'testado no navegador com sensor de mentira; aparelho, sensor real e TalkBack não testados'],
      ['Abrir a mesa: o foco cai no título. A situação diz que o giroscópio e o acelerômetro estão prontos, sem precisar tocar em nada.', 'testado no navegador com sensor de mentira; aparelho, sensor real e TalkBack não testados'],
      ['Apoiar o cotovelo e o antebraço, celular baixo e solto na mão. Tocar em Calibrar e ficar parado: vibra e fala no começo e no fim, e diz o tamanho do tremor.', 'testado no navegador com sensor de mentira; aparelho, sensor real e TalkBack não testados'],
      ['Calibrar mexendo a mão de propósito: o aplicativo recusa, diz o motivo e mantém a calibração anterior, se houver.', 'testado no navegador com sensor de mentira; aparelho, sensor real e TalkBack não testados'],
      ['Tocar em Começar a leitura e deixar a mão parada por um minuto: nenhuma resposta é dita.', 'testado no navegador com sensor de mentira; aparelho, sensor real e TalkBack não testados'],
      ['Balançar de leve para a frente e para trás, parar, balançar de lado, parar, e girar em círculo nos dois sentidos: cada um é dito certo, uma vez, com vibração.', 'testado no navegador com sensor de mentira; aparelho, sensor real e TalkBack não testados'],
      ['Com a leitura ligada, mudar a inclinação do celular: diz que mudou de posição. Tocar em Calibrar: volta a ler, sem perder os testes guardados.', 'testado no navegador com sensor de mentira; aparelho, sensor real e TalkBack não testados'],
      ['Começar o teste comparativo e seguir as cinco instruções faladas. No fim, o foco vai para o resultado, com estabilidade, tempo e clareza.', 'testado no navegador com sensor de mentira; aparelho, sensor real e TalkBack não testados'],
      ['Copiar este resultado e colar numa conversa: sai em texto simples, uma informação por linha.', 'testado no navegador com sensor de mentira; aparelho, sensor real e TalkBack não testados'],
      ['Sair do aplicativo no meio da leitura e voltar: diz que a leitura parou, e recomeça ao tocar no botão. Sair da tela pelo Voltar também para o sensor.', 'testado no navegador com sensor de mentira; aparelho, sensor real e TalkBack não testados'],
      ['Mudar um limite em Ajustes da leitura, recomeçar e conferir. Depois, Voltar aos valores de fábrica.', 'testado no navegador com sensor de mentira; aparelho, sensor real e TalkBack não testados'],
      ['Num celular sem giroscópio, se houver: a tela diz que falta o sensor e o que dá para fazer, e os botões de leitura não aparecem.', 'testado no navegador com sensor de mentira; aparelho, sensor real e TalkBack não testados']
    ]]
  ],
  '1.73': [
    ['O computador com o conector do celular (novo)', [
      ['No computador e no celular, com os dois ligados em Celular como baralho: no computador, Claude, Usar o conector do celular, Pedir ao celular. O mesmo número de 6 algarismos aparece nos dois.', 'testado no navegador; aparelho, TalkBack e NVDA não testados'],
      ['Permitir no celular: o computador diz que está pronto, e nem o endereço nem a senha são falados.', 'testado no navegador; aparelho, TalkBack e NVDA não testados'],
      ['No computador, abrir uma consulta e usar Revisar com o Claude. Na conversa, ela aparece como mandada do computador. Pronta, a revisão entra no computador.', 'testado com servidor local; Cloudflare, claude.ai, aparelho e NVDA não testados'],
      ['Pedir ao Claude para criar uma consulta e usar Buscar do Claude no computador e depois no celular: ela entra nos dois, uma vez em cada.', 'testado com servidor local; Cloudflare, claude.ai, aparelho e NVDA não testados'],
      ['No computador, Fichas e consultas: ficam só destravar, trancar e buscar, com o motivo escrito.', 'testado no navegador; aparelho, TalkBack e NVDA não testados'],
      ['Trocar a senha das fichas no celular: o computador diz que ela mudou e pede a nova na tela Usar o conector do celular.', 'testado com servidor local; Cloudflare, claude.ai, aparelho e NVDA não testados'],
      ['Voltar ao conector deste computador: o que ele já tinha volta, e as fichas do celular continuam no Claude.', 'testado com servidor local; Cloudflare, claude.ai, aparelho e NVDA não testados']
    ]]
  ],
  '1.72': [
    ['Ponte com a Muse (novo)', [
      ['Loja, Ajustes da loja, Ponte com a Muse: a tela diz o que a Muse vê, o que nunca vê, e que a ponte está desligada.', 'testado no navegador; aparelho, TalkBack e NVDA não testados'],
      ['Criar a chave e ligar a ponte: o app pergunta antes, e o foco cai em Copiar a chave. Sair da tela e voltar: a chave não aparece mais.', 'testado no navegador; aparelho, TalkBack e NVDA não testados'],
      ['Colar a chave na tela segura da Muse e pedir os números da loja. Conferir com o que está em Loja.', 'testado com servidor local; Cloudflare e Muse não testadas'],
      ['Atualizar o Registro: diz a data, ler os números da loja e atendida, sem mostrar o que foi lido.', 'testado com servidor local; Cloudflare não testada'],
      ['Trocar a chave: a Muse para de ler com a antiga. Colar a nova: volta a ler.', 'testado com servidor local; Cloudflare e Muse não testadas'],
      ['Desligar a ponte ou Revogar a chave: a Muse é recusada, e a tentativa aparece no Registro.', 'testado com servidor local; Cloudflare e Muse não testadas']
    ]]
  ],
  '1.70': [
    ['Responder um pedido numa tela só (novo)', [
      ['Abrir um pedido de cartas e tocar em Jogar o padrão: as cartas saem ali mesmo, com um campo de leitura para cada tiragem.', 'testado no navegador; aparelho e TalkBack não testados'],
      ['Abrir um pedido de mapa ou sinastria: o cálculo já vem pronto, com a roda. Se a cidade não for achada, o app diz e deixa corrigir.', 'testado no navegador; aparelho e TalkBack não testados'],
      ['Tocar em Pedir o texto ao Claude: a frase é copiada, e Abrir o Claude leva à conversa. Lá, o Claude já conhece as cartas ou o cálculo, sem data, hora nem cidade de nascimento.', 'testado com servidor local; claude.ai não testado'],
      ['Aprovar o texto na conversa e tocar em Buscar do Claude: ele cai no campo do pedido, e nada é publicado.', 'testado com servidor local; claude.ai não testado'],
      ['Tocar em Conferir e publicar: diz o que vai e avisa se faltar a roda ou alguma foto. Cancelar não manda nada.', 'testado no navegador; aparelho e TalkBack não testados'],
      ['Na página da pessoa, a roda do mapa aparece com descrição, junto da explicação e do texto.', 'testado com servidor local; Cloudflare, aparelho, TalkBack e NVDA não testados'],
      ['Abrir a ficha e a consulta da pessoa depois: estão preenchidas, sem você ter criado nada.', 'testado no navegador; aparelho e TalkBack não testados']
    ]],
    ['Telas reorganizadas (novo)', [
      ['Na tela inicial, Loja e Claude estão sempre lá. Perfil e ajustes não repete nenhum dos dois.', 'testado no navegador; aparelho e TalkBack não testados'],
      ['Em Claude: Buscar do Claude, Fichas e consultas, O que o Claude pode fazer, Padrão de jogo e Modelos de leitura.', 'testado no navegador; aparelho e TalkBack não testados'],
      ['O botão de buscar se chama Buscar do Claude em todas as telas.', 'testado no navegador; aparelho e TalkBack não testados']
    ]],
    ['Cadastro de consulentes (novo)', [
      ['Na página da loja, criar um cadastro: pede nome completo, data, hora se souber, e cidade de nascimento.', 'testado com servidor local; Cloudflare, aparelho, TalkBack e NVDA não testados'],
      ['Quem já tinha página aceita o texto de privacidade novo e completa os dados em Minha conta.', 'testado com servidor local; Cloudflare, aparelho, TalkBack e NVDA não testados'],
      ['Em Loja, Consulentes, criar a página de uma pessoa: os campos de nascimento são opcionais, e o link sai pronto.', 'testado com servidor local; Cloudflare, aparelho, TalkBack e NVDA não testados'],
      ['Na tela de uma pessoa, ouvir Link novo e Desligar o link: cada um explica o que acontece.', 'testado no navegador; aparelho e TalkBack não testados']
    ]]
  ],
  '1.69': [
    ['Fotos das cartas na resposta da loja (novo)', [
      ['Num pedido com consulta do Ânima, ouvir Tiragens que vão junto: diz quantas são, e cada uma tem a leitura para mudar.', 'testado no navegador; TalkBack não testado'],
      ['Publicar as tiragens e o texto. Na página da pessoa, cada tiragem tem a foto com os nomes, a lista das cartas e a leitura. O texto do final vem em Juntando tudo.', 'testado com servidor local; Cloudflare, aparelho, TalkBack e NVDA não testados'],
      ['Baixar o Livro de leituras: as fotos estão lá, com texto alternativo.', 'testado lendo o PDF; NVDA não testado'],
      ['Desmarcar Levar as fotos das cartas e publicar outra resposta: vai só o texto.', 'testado no navegador'],
      ['Pedir ao Claude um rascunho com as cartas, buscar no pedido e tocar em Revisar: os campos já vêm cheios.', 'testado com servidor local; claude.ai não testado']
    ]],
    ['Deixar o Claude publicar respostas (novo)', [
      ['Ajustes, Conector do Claude, Deixar o Claude publicar respostas: nasce desligada. Ao ligar, o app explica o risco e pergunta.', 'testado no navegador; TalkBack não testado'],
      ['No Claude, pedir para publicar a resposta de um pedido de teste: ele mostra o pedido, os créditos e o texto inteiro, e espera o sim.', 'testado com servidor local; claude.ai não testado'],
      ['Depois do sim, a resposta aparece na página da pessoa, com as fotos, e o bot avisa você.', 'testado com servidor local; Cloudflare e Telegram não testados'],
      ['Desligar a caixa: o app diz que a permissão foi revogada, e o Claude não publica mais.', 'testado com servidor local; Cloudflare não testada']
    ]]
  ],
  '1.68': [
    ['Editar a loja pelo Claude (novo)', [
      ['Ajustes, Conector do Claude, Editar a loja: ligar. O app diz o que vai e o que não vai, e avisa que os ajustes já estão no conector.', 'testado no navegador; TalkBack não testado'],
      ['No Claude, com as fichas destravadas, pedir para mudar o preço de um serviço. Ele mostra como está e como vai ficar, e espera o sim.', 'testado com servidor local; claude.ai não testado'],
      ['Loja, Buscar mudanças do Claude: o app diz o que entrou. Abrir a página da loja e conferir o preço.', 'testado com servidor local; Cloudflare e aparelho não testados'],
      ['Pedir ao Claude um serviço novo e depois apagar esse serviço. Ao buscar, o app pergunta antes de apagar.', 'testado no navegador; TalkBack não testado'],
      ['Pedir para pausar a loja com um recado, buscar, e depois pedir para abrir de novo.', 'testado com servidor local'],
      ['Mudar as horas para responder no app depois do sim no Claude, e então buscar: o app mostra os dois valores e pergunta.', 'testado no navegador; TalkBack não testado'],
      ['Desligar Editar a loja: os ajustes saem do conector e o botão some da Loja.', 'testado com servidor local']
    ]]
  ],
  '1.67': [
    ['Aparência da loja (novo)', [
      ['Loja, Aparência da loja: trocar as cores. O app fala o contraste. Em As minhas cores, escolher Creme e Dourado: ele diz que escureceu a cor.', 'testado no navegador; TalkBack não testado'],
      ['Foto ou logotipo, escolher a imagem: uma foto da galeria. O foco vai para o texto alternativo. Sem ele, Guardar não deixa.', 'testado no navegador; galeria do aparelho não testada'],
      ['Ver a prévia: abre no navegador com a Pessoa de Exemplo, e há um link para a outra página. A loja ainda está como antes.', 'testado com servidor local; aparelho não testado'],
      ['Guardar a aparência: abrir a loja e ouvir as boas-vindas e o texto da foto.', 'testado no navegador; TalkBack e NVDA não testados'],
      ['Pacotes, preços e cupons, abrir um serviço, Ícone na página: trocar. O leitor de tela não lê o ícone na página.', 'testado no navegador; TalkBack e NVDA não testados']
    ]],
    ['Perguntas frequentes (novo)', [
      ['Na página da loja e na de consulente: as perguntas vêm fechadas, dá para pular por títulos, e cada uma abre num toque.', 'testado no navegador; TalkBack e NVDA não testados'],
      ['Loja, Perguntas frequentes da página: criar uma, mudar o lugar, desligar outra e apagar.', 'testado no navegador; TalkBack não testado'],
      ['Mudar as horas para responder em Ajustes da loja: a resposta de Quando a minha resposta chega muda junto.', 'testado com servidor local']
    ]],
    ['Comprar a quantidade que quiser (novo)', [
      ['Na página de consulente, Comprar créditos, Escolher a quantidade: escrever 1000 e tocar em Ver o total. Ouvir o total, o bônus e a validade antes de confirmar.', 'testado no navegador; TalkBack e NVDA não testados'],
      ['Confirmar e gerar o Pix, Já paguei: o bot diz o valor e a quantidade. Os créditos só entram depois de Recebi.', 'testado com Telegram de mentira; Pix no banco não testado'],
      ['Pacotes, preços e cupons, o botão em Quantidade à escolha: mudar mínimo, máximo e preço, acrescentar uma faixa de bônus, e desligar.', 'testado no navegador; TalkBack não testado'],
      ['Se vender para o ano todo: em Ajustes da loja, Prazos, conferir os dias que o crédito vale. De fábrica são 180.', 'testado com servidor local']
    ]],
    ['Pedidos da loja no Claude (novo)', [
      ['Ajustes, Conector do Claude, Pedidos da loja: vem desligada. Ao ligar, o app avisa que a pergunta de cada consulente passa a ficar no conector e é lida pelo Claude.', 'testado no navegador com servidores locais; aparelho não testado'],
      ['Ligar todas não liga Pedidos da loja. Pedir ao Claude para ligar também não liga.', 'testado com servidor local; claude.ai não testado'],
      ['Abrir um pedido de quem ainda não aceitou o texto novo da loja: o app diz por que ele não vai. Depois que a pessoa abre a página e aceita, tocar em Atualizar na Loja, e ele vai.', 'testado com servidores locais'],
      ['Destravar e pedir ao Claude: veja os pedidos da loja. Ele diz nome, serviço, prazo e a pergunta.', 'testado com servidor local; claude.ai não testado'],
      ['Pedir um rascunho de resposta e dizer sim. No pedido, Buscar rascunho do Claude, Revisar o rascunho do Claude: o texto vai para o campo, e o foco vai junto.', 'testado no navegador; TalkBack não testado'],
      ['Antes de publicar, a página de consulente não mostra nada. Depois de publicar, o pedido some do conector.', 'testado com servidores locais'],
      ['Desligar Pedidos da loja: ouvir que os pedidos saíram do conector.', 'testado com servidor local']
    ]],
    ['Página de consulente (novo)', [
      ['Comprar créditos, logo abaixo do saldo, leva aos pacotes.', 'testado no navegador; TalkBack e NVDA não testados'],
      ['Abrir a página com resposta nova: Pedidos e respostas vem antes de Fazer um pedido. Abrir de novo: volta à ordem de sempre.', 'testado no navegador'],
      ['Pergunta de esclarecimento não está em O que você quer. Fica num botão dentro da resposta e abre o pedido já escolhido.', 'testado no navegador; TalkBack não testado'],
      ['Minha conta vem recolhida. Aberta, o leitor não lê o link: só depois de Mostrar o meu link. Copiar funciona sem mostrar.', 'testado no navegador; TalkBack e NVDA não testados']
    ]],
    ['Livro de leituras na loja (novo)', [
      ['Loja, Pacotes, serviços e cupons: Livro de leituras aparece no lugar de PDF completo, com 50 créditos e devolve 10. Os outros preços continuam os seus.', 'testado com servidor local'],
      ['Abrir o serviço: dá para mudar o preço e quantos créditos voltam.', 'testado no navegador; TalkBack não testado'],
      ['Na página de consulente, em Livro de leituras: comprar pede confirmação, e o saldo cai 50 e sobe 10.', 'testado no navegador; TalkBack e NVDA não testados'],
      ['Baixar o meu livro em PDF: abrir e ouvir. Traz as perguntas e respostas já publicadas, com títulos para pular de uma a outra.', 'estrutura do PDF conferida; leitura por TalkBack e NVDA não testada'],
      ['Publicar outra resposta e baixar de novo: ela está no livro, sem nova cobrança.', 'testado no navegador'],
      ['Publicar o PDF desta consulta na loja: na página há Ler o texto de, com o nome do PDF, e esse texto entra no livro.', 'testado no navegador'],
      ['Abrir a compra do livro em Todos os pedidos, Desfazer a compra do livro: voltam 50, saem 10, e o livro some da página.', 'testado no navegador; TalkBack não testado']
    ]],
    ['Loja, para conferir de novo', [
      ['Página de consulente: quem já tinha página lê e aceita o texto novo uma vez, e o saldo não muda.', 'testado com servidor local; NVDA e TalkBack não testados'],
      ['Escrever uma resposta num pedido, sair sem publicar e abrir outro: o campo vem vazio. Voltar ao primeiro: o texto está lá.', 'testado no navegador']
    ]]
  ],
  '1.66': [
    ['Ligar a Loja (novo)', [
      ['Perfil e ajustes, Loja: a tela diz que está desligada e que a chave Pix sai do aparelho ao ligar.', 'testado no navegador com servidor local; aparelho não testado'],
      ['Colar o token do bot e tocar em Ligar a loja. Ouvir Loja ligada.', 'testado com servidor e Telegram de mentira; Cloudflare não testada'],
      ['Ajustes da loja, Ligar o meu Telegram: abrir o Telegram, tocar em Iniciar, e escrever ajuda para o bot.', 'testado com Telegram de mentira'],
      ['Copiar o link da loja e abrir no navegador. Passar o TalkBack ou o NVDA pela página toda.', 'testado no navegador; leitor de tela não testado']
    ]],
    ['Vender e responder (novo)', [
      ['Criar uma página para você, comprar com um Pix de valor pequeno e tocar em Já paguei. O aviso chega no bot e em Loja.', 'testado sem banco; Pix da loja no banco não testado'],
      ['Tocar em Recebi: os créditos aparecem na página. Tocar de novo não dá em dobro.', 'testado com servidor local'],
      ['Mandar uma pergunta pela página. No app, abrir o pedido, Abrir a consulta no Ânima, jogar e Publicar o PDF desta consulta na loja.', 'testado no navegador; aparelho não testado'],
      ['Com outra conta de Telegram, ligar os avisos na página e mandar uma mensagem de voz. O bot diz a duração e o saldo antes de gastar.', 'testado com Telegram de mentira'],
      ['Mandar a sua resposta por voz ao bot, escolher o pedido e publicar. O áudio abre na página da pessoa.', 'testado com Telegram de mentira; som não ouvido']
    ]],
    ['Extras da Loja (novo)', [
      ['Ajustes da loja: pôr em pausa com data de volta. A página mostra a data.', 'testado com servidor local'],
      ['Pôr limite de pedidos por dia, boas-vindas e indicação, e guardar.', 'testado com servidor local'],
      ['Fecho do mês, Mês anterior.', 'testado com servidor local'],
      ['Criar um cupom em Pacotes, preços e cupons, e usar na página.', 'testado com servidor local'],
      ['Deixar um depoimento na página, aprovar em Loja e ver na página de entrada.', 'testado com servidor local']
    ]]
  ],
  '1.65': [
    ['Tempo destravado (novo)', [
      ['Perfil e ajustes, Fichas e consultas no Claude, Tempo destravado: escolher 2 horas e tocar em Destravar. A hora falada é daqui a 2 horas.', 'testado no navegador com servidor local; aparelho não testado'],
      ['Com 2 horas escolhidas, trancar e destravar escrevendo a senha no Claude: ele responde 2 horas.', 'testado com servidor local; claude.ai não testado'],
      ['Ainda destravado, voltar para 30 minutos: a hora de trancar encurta.', 'testado com servidor local']
    ]]
  ],
  '1.64': [
    ['Corrigir, juntar e apagar pelo Claude (novo)', [
      ['No Claude: corrige a data de nascimento dessa pessoa. Ele mostra o que muda e espera o sim. No app, Consulentes, Buscar consultas do Claude: a ficha muda.', 'testado no navegador com servidor local; aparelho e claude.ai não testados'],
      ['No Claude: junta as duas fichas dessa pessoa. O app pergunta antes, e tudo fica numa ficha só.', 'testado no navegador com servidor local; aparelho e claude.ai não testados'],
      ['Na ficha, Mais opções, Juntar com outra ficha da mesma pessoa: escolher a repetida e juntar.', 'testado no navegador; TalkBack não testado'],
      ['No Claude, pedir para apagar uma consulta de teste. No app, dizer Não fazer: ela fica. Pedir de novo e confirmar: ela some.', 'testado no navegador com servidor local; aparelho e claude.ai não testados'],
      ['Pedir uma correção no Claude, escrever outra coisa no mesmo campo aqui, e buscar: o app pergunta qual fica.', 'testado no navegador com servidor local']
    ]],
    ['Gerir o app pelo Claude (novo)', [
      ['Perfil e ajustes, Fichas e consultas no Claude: marcar Mandar também os ajustes, os baralhos, os materiais e as tiragens guardadas.', 'testado no navegador; TalkBack não testado'],
      ['No Claude: cria uma tiragem de quatro cartas com o papel de cada uma, e joga com ela.', 'testado no navegador com servidor local; claude.ai não testado'],
      ['No Claude: cria um material com esta leitura. No app, abrir em Material em PDF.', 'testado no navegador; o PDF feito a partir dele não testado'],
      ['No Claude: muda o tema do aplicativo. Buscar e conferir.', 'testado no navegador com servidor local'],
      ['No Claude: cria uma cobrança Pix nesta tiragem. O app pergunta antes de criar.', 'testado no navegador; pagamento de verdade não testado'],
      ['Em Ajustes, Conector do Claude: desligar uma das funções novas. O Claude recusa.', 'testado no navegador com servidor local']
    ]],
    ['Fotos e oráculos no Claude (novo)', [
      ['No Claude: mostra as fotos das cartas desta tiragem. Vem o nome de cada carta em texto, e a foto junto.', 'testado com servidor local; não se sabe se o claude.ai mostra a foto para quem usa'],
      ['No Claude: abre uma consulta com I Ching, runas e três cartas. Tudo entra na mesma consulta.', 'testado no navegador com servidor local; claude.ai não testado'],
      ['Tiragem de apoio: o título diz apoio uma vez só, também nas antigas.', 'testado no navegador']
    ]]
  ],
  '1.63': [
    ['Ligar e desligar o conector (novo)', [
      ['Em Ajustes, Conector do Claude: desligar uma função e pedir por ela no Claude. Ele recusa e diz como ligar.', 'testado no navegador com servidor local; aparelho e claude.ai não testados'],
      ['No Claude, perguntar o que está liberado, e pedir para ligar uma função com a senha. Em Ajustes, a caixa muda.', 'testado no navegador com servidor local; aparelho e claude.ai não testados']
    ]],
    ['Agenda, diário, significados e modelos (novo)', [
      ['Consulentes, Agenda e datas: marcar um lembrete para hoje, voltar à tela inicial e achar o botão da agenda. Marcar Feito.', 'testado no navegador; TalkBack não testado'],
      ['No Claude: marca a volta dessa pessoa em 15 dias. No app, o lembrete aparece na agenda.', 'testado no navegador com servidor local; aparelho e claude.ai não testados'],
      ['Consulentes, Diário pessoal: escrever, mudar e apagar uma entrada.', 'testado no navegador, menos mudar e apagar'],
      ['Baralhos, Meus significados das cartas: escrever o de uma carta e pedir no Claude uma leitura com ela.', 'testado no navegador com servidor local; aparelho e claude.ai não testados'],
      ['Perfil e ajustes, Modelos de leitura no Claude: criar o modelo amor e jogar com ele.', 'testado no navegador com servidor local; aparelho e claude.ai não testados']
    ]],
    ['Na consulta e na ficha (novo)', [
      ['Recado pronto para mandar: escrever, copiar e mandar.', 'tela testada no navegador; mandar e copiar não testados no aparelho'],
      ['Recado em áudio com o Kendra instalado: gerar, ouvir e mandar.', 'não testado, só dá no aparelho'],
      ['No Claude, ditar uma anotação e tirar uma carta esclarecedora. Buscar no app: entram na consulta certa, uma vez só.', 'testado no navegador com servidor local; aparelho e claude.ai não testados'],
      ['Na ficha, Livro de leituras em PDF: tudo em ordem de data, com as imagens.', 'a ordem foi testada; o PDF não']
    ]],
    ['Cópia cifrada (novo)', [
      ['Em Ajustes, na cópia do diário: guardar a cópia cifrada na pasta Download e importar de volta com a senha.', 'a cifra foi testada no navegador; o arquivo no aparelho não']
    ]]
  ],
  '1.62': [
    ['Fichas e consultas no Claude (novo)', [
      ['Em Perfil e ajustes, Fichas e consultas no Claude: criar a senha, ligar o envio das fichas e mandar agora.', 'testado no navegador; TalkBack e servidor real não testados'],
      ['No Claude, com a senha, pedir um jogo para uma ficha inventada. No app, Consulentes, Buscar consultas do Claude: a consulta aparece na ficha, com cartas e fotos, sem repetir se buscar de novo.', 'testado no navegador'],
      ['Mandar o arquivo dessa consulta: o PDF sai com as cartas e a leitura.', 'não testado'],
      ['Destravar por 30 minutos, trancar e zerar. Três senhas erradas no chat bloqueiam até liberar no app.', 'testado no navegador']
    ]],
    ['Padrão de jogo no Claude (novo)', [
      ['Escolher baralho, quantidade, apoio e estilo. No Claude, /anima só com o nome e a pergunta usa esse padrão.', 'não testado no claude.ai']
    ]]
  ],
  '1.59': [
    ['Baralhos na tela inicial (novo)', [
      ['A tela inicial tem o botão Baralhos. Nele, os seus vêm primeiro e os que vêm com o app ficam no fim, cada grupo com o seu título.', 'testado no navegador']
    ]],
    ['Baralho próprio no Claude', [
      ['Na tela inicial, Baralhos, abrir um baralho seu e tocar em Deixar disponível no Claude, logo depois de Adicionar fotos: o app fala o andamento e avisa quando termina. Anote na nota quanto tempo levou.', 'testado no navegador com servidor local'],
      ['No Claude, pedir a lista de baralhos: o seu aparece com o nome e o número de cartas.', 'testado com servidor local'],
      ['Pedir uma tiragem com ele: vêm cartas do seu baralho, com a descrição que você escreveu.', 'testado com servidor local'],
      ['Pedir o link da mesa e abrir: aparecem as fotos do seu baralho.', 'testado com mesa simulada'],
      ['Mudar o nome ou a foto de uma carta e tocar em Atualizar no Claude: a mudança aparece lá.', 'testado com servidor local'],
      ['Tocar em Tirar do Claude: o baralho some da lista de lá e continua no aparelho.', 'testado com servidor local']
    ]]
  ],
  '1.58': [
    ['Baralho próprio no Claude (novo)', [
      ['Num baralho seu, Ações do baralho, Deixar disponível no Claude: o app fala o andamento e avisa quando termina. Anote na nota quanto tempo levou.', 'testado no navegador com servidor local'],
      ['No Claude, pedir a lista de baralhos: o seu aparece com o nome e o número de cartas.', 'testado com servidor local'],
      ['Pedir uma tiragem com ele: vêm cartas do seu baralho, com a descrição que você escreveu.', 'testado com servidor local'],
      ['Pedir o link da mesa e abrir: aparecem as fotos do seu baralho.', 'testado com mesa simulada'],
      ['Mudar o nome ou a foto de uma carta e tocar em Atualizar no Claude: a mudança aparece lá.', 'testado com servidor local'],
      ['Tocar em Tirar do Claude: o baralho some da lista de lá e continua no aparelho.', 'testado com servidor local']
    ]]
  ],
  '1.57': [
    ['Conector do Claude (novo)', [
      ['Em Perfil e ajustes, abrir Conector do Claude e copiar o endereço: o app avisa que copiou.', 'testado no navegador'],
      ['Colar o endereço nos conectores do claude.ai e pedir para sortear três cartas.', 'não testado'],
      ['Numa consulta inventada, tocar em Revisar com o Claude: avisa que enviou.', 'testado no navegador com servidor local'],
      ['No Claude, ler a consulta, mudar um recado e dizer deixa pronta. Abrir a consulta no app: a revisão entra, é falada e vai no arquivo.', 'testado no navegador com servidor local'],
      ['Pedir ao Claude o link da mesa e abrir: as cartas sorteadas aparecem.', 'testado com servidor local'],
      ['Apagar do servidor do Claude e conferir que a consulta some da lista no Claude.', 'não testado']
    ]]
  ],
  '1.52': [
    ['Arquivo do consulente (novo)', [
      ['Em Ajustes, Arquivo do consulente: o resumo no alto diz o modelo e quantos itens estão marcados. Escolher Completo, Resumido ou Enxuto marca as caixas; mexer numa caixa passa o modelo para Personalizado.', 'testado no Chromium e pelo teste de acessibilidade; TalkBack não'],
      ['Cada grupo (Conteúdo, Fechamento) tem Marcar todos e Desmarcar todos. Guardar como Meu modelo e voltar a ele depois.', 'testado no Chromium'],
      ['Preencha nome, frase e contatos. Na ficha de uma pessoa, escolha a ordem própria das consultas.', 'testado só na lógica (Node)'],
      ['Mande o PDF de uma pessoa com consultas repetidas: a pergunta e o título aparecem uma vez; mapa, sinastria e numerologia uma vez só, antes do caderno; o aviso de reflexão só no fim; rodapé "Nome, página N de M"; sem página em branco; sem "Ânima" no PDF.', 'montagem testada no Chromium; o PDF final no celular não'],
      ['Nos oráculos (pêndulo, sim ou não, cabala, numerologia) o aviso "jogo de reflexão" não aparece mais. Na tiragem com clarificação, o campo do nome do espaço começa vazio.', 'testado no Chromium']
    ]]
  ],
  '1.51': [
    ['Descrição da carta (novo)', [
      ['Em Baralhos, abra um baralho seu e uma carta: depois de "Nome da carta" tem o campo "Descrição da carta (opcional)", com a dica de que é lida na tiragem. O campo de várias linhas é lido e editado sem travar? Nos baralhos que vêm no app o campo não aparece.', 'testado no Chromium; TalkBack não'],
      ['Escreva uma descrição e mude de carta, ou saia pelo Voltar, sem tocar em mais nada: ao voltar, o texto está lá. O mesmo vale para o nome da carta.', 'testado no Chromium; gesto de voltar do Android não'],
      ['Tire essa carta numa tiragem: o app fala o nome da carta e depois a descrição. Em Ajustes, desligar "Ler a descrição da carta" tira a descrição da fala e da lista.', 'testado no Chromium; fala no TalkBack não'],
      ['Mandar o baralho em zip e importar de novo: a descrição volta junto de cada carta.', 'não testado (a exportação é nativa)']
    ]]
  ],
  '1.50': [
    ['Bloqueio do diário (novo)', [
      ['Em Ajustes, Diário: bloqueio e cópia, Ligar o bloqueio com senha avisa que não há recuperação, pede a senha de 4 a 8 números duas vezes e liga. O campo é de senha: o TalkBack não lê os dígitos.', 'testado no Chromium com ponte de mentira; Cofre.java e TalkBack não testados'],
      ['Com o bloqueio ligado, fechar o app e abrir de novo: Tiragens guardadas, Consulentes e o arquivo pedem a senha. Sortear cartas e os oráculos abrem sem senha.', 'testado no Chromium; no aparelho não'],
      ['Senha errada fala "tentativa 2 de 5". No quinto erro fala quanto esperar (30 segundos) e não deixa tentar. Fechar e abrir o app durante a espera não zera a contagem.', 'contagem testada só na ponte de mentira; a real (Cofre.java) não testada'],
      ['Depois de 2 minutos com o app em segundo plano, o diário fecha e, se estava numa tela dele, volta para o início. Com Modo atendimento ligado, fica aberto até fechar o app.', 'testado só simulando o evento; voltar do segundo plano no aparelho não testado'],
      ['Mudar a senha pede a atual e a nova. Desligar o bloqueio pede a senha. Esqueci a senha: só apaga o diário se escrever APAGAR.', 'testado no Chromium']
    ]],
    ['Digital, rosto ou PIN (novo)', [
      ['Se o aparelho tem digital, rosto ou PIN, aparece a opção "Abrir com digital, rosto ou PIN". Ao ligar, o sistema pede a conferência na hora.', 'não testado no aparelho (BiometricPrompt)'],
      ['Com ela ligada, abrir o diário pede a digital ou o PIN do aparelho; se falhar ou cancelar, cai na senha do app.', 'não testado no aparelho'],
      ['A janela do sistema é lida com clareza pelo TalkBack e o foco volta ao app depois.', 'não testado no aparelho']
    ]],
    ['Cópia só do diário (novo)', [
      ['Guardar a cópia do diário cria "Diário do Ânima AAAA-MM-DD.json" na pasta Download e fala o tamanho.', 'testado no Chromium com ponte de mentira; gravar em Download não testado'],
      ['Mandar a cópia do diário abre a lista do Android para enviar o arquivo.', 'não testado no aparelho'],
      ['Importar uma cópia: o app diz quantos itens o arquivo tem, quantos já existem e quantos entram. Juntar não apaga nem repete; importar o mesmo arquivo duas vezes não muda nada.', 'testado no Chromium; escolher arquivo real não testado'],
      ['Substituir guarda o diário de antes dentro do app e Desfazer a última substituição devolve.', 'testado no Chromium'],
      ['Arquivo errado ou de outra coisa: o app diz o motivo e nada muda.', 'testado no Chromium']
    ]],
    ['Cópias com o diário fechado (novo)', [
      ['Com o bloqueio ligado e o diário fechado, mandar ou guardar o perfil, a cópia de segurança completa e a cópia do diário pedem a senha antes.', 'testado no Chromium; no aparelho não']
    ]]
  ],
  '1.49': [
    ['Seções que abrem e fecham (novo)', [
      ['Em Ajustes, Sons dos oráculos, cada oráculo é um botão. O TalkBack fala o nome e "recolhido" ou "expandido", sem falar "triângulo de divulgação".', 'testado no Chromium; TalkBack não testado'],
      ['Abrir um oráculo e mudar uma opção (Som, Som de ambiente) não fecha os outros que estavam abertos.', 'testado no Chromium'],
      ['Em Para mim e em cada consulta, cada resultado é um botão que abre e fecha. Dentro vêm o texto, as anotações, Mostrar a imagem, Mandar o texto e Tirar este resultado.', 'testado no Chromium; TalkBack não testado']
    ]],
    ['Montagem do baralho (corrigido)', [
      ['Na tela de edição da foto, Guardar sem passar para a próxima funciona e o foco vai para o título da edição, não para o da tela de Material.', 'testado só a estrutura da página; câmera e editor não testados no aparelho']
    ]],
    ['Nomes que o TalkBack fala (novo)', [
      ['Em Aparência e artes, cada botão diz de qual arte é: "Escolher imagem do celular para <arte>", "Mostrar a arte <arte>" e "Tirar a imagem do celular de <arte>".', 'testado no Chromium; TalkBack não testado'],
      ['No Diagnóstico, o botão de cada área diz "Marcar tudo de <área> como funcionou".', 'testado no Chromium']
    ]]
  ],
  '1.48': [
    ['Sibilla Italiana (novo)', [
      ['Em Consultar, na lista de baralhos, aparece "Sibilla Italiana, 52 cartas, vem com o app". Ao escolher, a tiragem usa as 52 cartas com a arte própria.', 'testado no navegador; TalkBack não testado'],
      ['Cada carta é lida com o nome italiano impresso e o valor de naipe, por exemplo "Conversazione (Ás de Copas)". As duas "L\'Amante" são Valete e Dama de Copas.', 'testado no navegador; leitura no TalkBack não testada'],
      ['O link da mesa para o consulente só mostra a Sibilla depois que o servidor da mesa for publicado.', 'conhecido, depende de publicar']
    ]],
    ['Aviso ao guardar na galeria (corrigido)', [
      ['Dentro do popup Ações da tiragem, ao tocar em Guardar a imagem, o TalkBack fala "Guardei na galeria." quando termina.', 'testado no navegador; TalkBack não testado'],
      ['Tocar de novo antes do aviso fala "Ainda estou guardando a imagem. Espere o aviso." e não guarda outra cópia.', 'testado no navegador']
    ]]
  ],
  '1.47': [
    ['Correções depois da 1.46 (novo)', [
      ['A tela inicial não tem mais o texto solto sobre Consultar: o TalkBack lê só os botões.', 'testado no navegador; TalkBack não testado'],
      ['Em Nova consulta, o botão e o popup dizem "Consulente" (antes saía "Consultente").', 'testado no navegador'],
      ['Apagar um consulente apaga de vez: feche e abra o app e ele não volta. As tiragens soltas dele continuam em Para mim.', 'testado no navegador, incluindo reabrir a página; no aparelho não'],
      ['Predefinições (combinações salvas de oráculos) não aparece mais em nenhuma tela.', 'testado no navegador']
    ]],
    ['Botões no lugar dos triângulos (novo)', [
      ['Mais opções, Mais ações, Anotações e recados, Dados da consulta, Cortar à mão e os 4 de gestos são botões que abrem e fecham, e o TalkBack diz aberto ou fechado, sem falar "triângulo de divulgação".', 'testado no navegador; leitura do TalkBack não conferida'],
      ['Ao abrir um desses botões, o conteúdo aparece logo abaixo e dá para fechar de novo com o mesmo botão.', 'testado no navegador'],
      ['Ainda ficam com o triângulo antigo: cada resultado dentro de uma consulta e a lista de sons por oráculo.', 'conhecido, ainda não arrumado']
    ]]
  ],
  '1.46': [
    ['Tela inicial mais curta (novo)', [
      ['A tela inicial tem só Consultar, Consulentes e Perfil e ajustes como botões fixos. Repetir só aparece se você ligar "Mostrar o botão Repetir na tela inicial" em Aparência e abertura, e só depois de jogar algo. Voltar para a consulta em andamento só aparece quando há uma, já na primeira tela aberta (antes só aparecia depois de navegar e voltar pra Início).', 'testado no navegador com Playwright, sem TalkBack'],
      ['O botão Atualizar o Ânima saiu da tela inicial. Avisos de versão nova e o botão Baixar e instalar agora ficam só em Perfil e ajustes, Bateria e atualização.', 'testado no navegador; a fala automática de versão nova não foi ouvida (precisa de uma versão nova de verdade no servidor)']
    ]],
    ['Jogar agora dentro de Consultar (novo)', [
      ['Jogar agora não é mais um botão da tela inicial: é um botão dentro da tela Consultar ("Jogar agora, sem ficha. O que sair fica em Para mim."), logo acima do botão Consultente.', 'testado no navegador']
    ]],
    ['Popup para escolher o consultente (novo)', [
      ['Na tela Consultar, o campo "Quem é" virou um botão "Consultente: <nome>" que abre um popup com a lista de consulentes e Novo consulente, no mesmo estilo do popup de oráculos logo abaixo.', 'testado no navegador: escolher um consulente existente e criar um novo pelo popup'],
      ['Ao usar Adicionar outro oráculo numa consulta já aberta, esse popup de consultente não aparece (só o de oráculos).', 'testado no navegador']
    ]],
    ['Mais oráculos em grupos (novo)', [
      ['A tela Mais oráculos tem os 9 oráculos em 4 grupos com título: Rápidos, Corpo e símbolos, Palavras e frases e Lançamentos, em vez de uma lista só.', 'testado no navegador']
    ]],
    ['Texto de ajuda corrigido em Jogar agora', [
      ['Depois do botão Cálculos, aparece só o texto dele. Depois do botão Mais oráculos, um texto mais curto só sobre ele (antes, o texto de Mais oráculos vinha junto com o de Cálculos, fora de ordem).', 'testado no navegador']
    ]]
  ],
  '1.42': [
    ['Entrada: Consultar e Jogar agora (novo)', [
      ['A tela inicial tem Consultar, Jogar agora, Consulentes e Perfil e ajustes. Repetir: <oráculo> aparece depois do primeiro uso. Voltar para a consulta em andamento só aparece quando há uma.', 'testado no navegador, sem TalkBack'],
      ['Consultar pede o consulente (escolher ou criar só com o nome) e mostra os oráculos numa lista plana, cada um com uma linha de descrição. Dá para começar sem marcar nenhum.', 'testado no navegador; leitura das caixas no TalkBack não testada'],
      ['Jogar agora abre a lista de oráculos sem pedir nome. O que sair fica em Para mim, que aparece também em Consulentes.', 'testado no navegador, sem TalkBack'],
      ['Cartas e baralhos: o botão Meus baralhos fica na tela Cartas: nova tiragem. Consulentes tem só a lista de pessoas, Para mim e as tiragens guardadas.', 'testado no navegador']
    ]],
    ['Mesa da consulta (novo)', [
      ['A consulta abre direto na mesa: oráculos como botões com pendente ou N jogadas, Adicionar outro oráculo, resultados, anotações e recados, ações.', 'testado no navegador; TalkBack não testado'],
      ['Jogar um oráculo guarda o resultado sozinho e fala Guardado na consulta. No oráculo há Outra jogada e Voltar à consulta, sem botão de guardar. Ao voltar, o último resultado vem aberto.', 'testado no navegador com I Ching e Cartas; os outros oráculos não foram jogados um a um'],
      ['Cada resultado tem a pergunta, o texto, o botão Mostrar a imagem, Anotação (só sua), Recado (vai no arquivo), Mandar o texto e Tirar da consulta.', 'testado no navegador'],
      ['Cartas: a pergunta escrita antes de tirar vira o título do resultado. O I Ching já vem com a pergunta da última jogada de cartas, e dá para trocar ou apagar.', 'testado no navegador'],
      ['Em Para a próxima consulta escreva um lembrete: na consulta seguinte com a mesma pessoa ele aparece no alto, com Apagar o lembrete.', 'testado no navegador'],
      ['Encerrar a consulta fica na mesa, o botão some e o arquivo continua disponível.', 'testado no navegador']
    ]],
    ['Arquivo do consulente (novo)', [
      ['Mandar o arquivo (na consulta e na ficha) gera um PDF com todas as consultas da pessoa, da mais nova para a mais antiga, com perguntas, imagens, textos e recados. Anotações nunca entram. Depois a fala diz folhas e megabytes.', 'PDF montado no navegador (3 folhas, 0,4 MB com uma tiragem); envio pelo Android não testado'],
      ['Outras opções do arquivo: tudo da pessoa ou só esta consulta, PDF ou texto, guardar ou mandar.', 'testado no navegador'],
      ['O link ao vivo continua só nas tiragens de cartas, criado na mesa das cartas como antes. Os outros oráculos nunca vão ao vivo.', 'servidor da mesa não mudou'],
      ['As imagens do I Ching, mapa, sinastria, cabala e mais oráculos ficam guardadas no aparelho (IndexedDB) e não entram na cópia de segurança.', 'não testado no aparelho']
    ]],
    ['Ações do resultado (novo)', [
      ['Em cada oráculo (I Ching, Cálculos, Mapa, Sinastria, Cabala, Oráculos rápidos, Mais oráculos), depois do resultado há o título Ações do resultado, com os botões sempre na mesma ordem: mandar o texto, mandar a imagem, guardar a imagem, e os extras.', 'testado no navegador; TalkBack não testado'],
      ['Não existe mais o botão Ouvir de novo. O resultado aparece em texto na tela e dá para percorrer com o TalkBack.', 'testado no navegador; TalkBack não testado']
    ]],
    ['Sons dos oráculos (novo)', [
      ['Ajustes, Sons dos oráculos e ambiente: ligar ou desligar, volume dos sons e do ambiente, e uma caixa por oráculo com som e ambiente. Tudo gerado pelo app, sem arquivo.', 'testado no navegador, sem som real ouvido'],
      ['I Ching: moedas (as de antes) e tigela ao fechar o hexagrama. Dados: batidas de madeira. Ossos, varetas, pedras, páginas e sacudir nos Mais oráculos. Cabala: uma nota por Sephirah. Mapa: três notas, Sol, Lua e Ascendente. Sinastria: duas notas, consonantes se predominar o fluxo e tensas se predominar a tensão. Consulta: sino ao abrir e encerrar.', 'sons não ouvidos por mim; avalie se agradam e se não cobrem a fala do TalkBack'],
      ['Ouvir o som de cada oráculo e Ouvir o ambiente por 7 segundos nos próprios Ajustes.', 'testado no navegador'],
      ['Som de ambiente por oráculo: tigelas, chuva, vento, lareira, floresta, ondas, sinos ou o seu arquivo. Entra e sai com fade de 2 segundos, volume inicial 15 por cento, desligado de fábrica. No topo da tela do oráculo, o botão Pausar o som de ambiente.', 'testado no navegador; o TalkBack baixar ou não o ambiente enquanto fala precisa de teste no aparelho'],
      ['O ambiente para ao ir para o segundo plano, com a tela apagada e ao entrar numa chamada.', 'segundo plano testado só no navegador; tela apagada e chamada não testadas'],
      ['Meu som por oráculo e meu ambiente: escolher um arquivo (MP3, M4A) ou gravar até 10 segundos, apagar a qualquer hora. Fica guardado no perfil.', 'código Java novo, não testado no aparelho'],
      ['Dados e ossos agora têm sons gravados (duas variações de cada, sorteadas a cada jogada). Moedas, varetas e pedras são feitos pelo app. A moeda do I Ching virou três cordas de guzheng dedilhadas, na escala pentatônica chinesa, no lugar do som antigo.', 'arquivos tocam no navegador; no aparelho não testado'],
      ['Cartas, runas e baralhos continuam só com o som das cartas.', 'testado no navegador']
    ]]
  ],
  '1.37': [
    ['Mapa astral melhorado (novo)', [
      ['Casas de Placidus por padrão. O seletor Sistema de casas escolhe entre Placidus, iguais, signo inteiro e Porfírio.', 'testado no navegador; conferido com o app Horos'],
      ['Depois dos planetas, a fala traz Descendente, Fundo do Céu, Nó Sul, Lilith, Quíron, Ceres, Palas, Juno, Vesta, Parte da Fortuna e Vértice.', 'testado no navegador'],
      ['Mapa sem hora: o seletor de casas some e a roda sai sem casas.', 'testado no navegador'],
      ['Botões Mandar a imagem da roda e Guardar a imagem da roda na galeria. A imagem na tela não é lida pelo TalkBack.', 'galeria e envio não testados no aparelho'],
      ['Mapas guardados reabrem com o sistema de casas escolhido.', 'testado no navegador']
    ]],
    ['Sinastria (novo)', [
      ['Na tela inicial, o botão Sinastria abre a tela e o foco vai ao título.', 'testado no navegador, sem TalkBack'],
      ['Com menos de dois mapas guardados, a tela avisa e o botão leva ao Mapa astral.', 'testado no navegador'],
      ['Escolher Pessoa 1 e Pessoa 2 nas listas e calcular. Escolher o mesmo mapa nas duas avisa.', 'testado no navegador; as listas no TalkBack não testadas'],
      ['O resumo, os contatos principais, as casas cruzadas, os elementos e o mapa composto são falados por itens.', 'testado no navegador'],
      ['Mapa de uma pessoa sem hora: a sinastria avisa o que falta.', 'testado no navegador'],
      ['Ler os contatos, com os significados, ouvir de novo e mandar.', 'textos para você revisar'],
      ['Mandar e guardar a imagem da roda dupla.', 'galeria e envio não testados no aparelho'],
      ['Sinastrias guardadas: reabrir e apagar.', 'testado no navegador']
    ]],
    ['Ainda sem teste no aparelho, de versões anteriores', [
      ['Mais oráculos, Cabala, Cálculos e I Ching: abrir e ouvir.', ''],
      ['Foco do TalkBack ao abrir telas e ao voltar.', '']
    ]]
  ],
  '1.36': [
    ['Mais oráculos (novo)', [
      ['Na tela inicial há um botão Mais oráculos e não há mais o botão Oráculos rápidos solto.', 'testado no navegador'],
      ['A lista abre com o foco no título e tem Oráculos rápidos, os nove oráculos e o Caderno do consulente.', 'testado no navegador, sem TalkBack'],
      ['Abrir um oráculo troca o conteúdo na mesma tela e leva o foco ao título dele.', 'testado no navegador, sem TalkBack'],
      ['Voltar à lista devolve o foco ao botão do oráculo. O botão Voltar do Android faz o mesmo.', 'Voltar do Android não testado'],
      ['Oráculos rápidos pela lista: abrir e voltar para a lista.', 'testado no navegador']
    ]],
    ['Os nove oráculos: sortear e ouvir (novo)', [
      ['Livro das respostas: abrir ao acaso e ouvir a frase.', 'testado no navegador'],
      ['Omikuji: ouvir o grau de sorte e os seis assuntos.', 'testado no navegador'],
      ['Astragalomancia: jogar os quatro ossos e ouvir a leitura.', 'testado no navegador'],
      ['Chakras: sortear um e a leitura dos sete.', 'testado no navegador'],
      ['Animais de poder: um e três animais, só do Brasil e todos.', 'testado no navegador'],
      ['Cartas de afirmação: ao acaso e por tema.', 'testado no navegador'],
      ['Litomancia: três pedras e uma pedra.', 'testado no navegador'],
      ['Oráculo por palavra: palavra vazia avisa; a mesma palavra dá a mesma leitura.', 'testado no navegador'],
      ['Varetas chinesas: tirar uma vareta e ouvir o poema.', 'testado no navegador'],
      ['A fala dos textos longos no TalkBack e o foco no título do resultado.', 'não testado'],
      ['Os cerca de 410 textos novos são para você revisar, em especial os 100 poemas das varetas.', 'não testado']
    ]],
    ['Imagem, lista e PDF (novo)', [
      ['Mandar a imagem e guardar a imagem na galeria.', 'só no navegador, a galeria não foi testada'],
      ['Guardar na minha lista, abrir em Minhas consultas e apagar.', 'testado no navegador'],
      ['Guardar a consulta em PDF e mandar o PDF.', 'PDF conferido no computador; guardar e mandar no aparelho não testados'],
      ['Livreto em PDF de um oráculo (o das varetas tem 20 folhas e cerca de 6 MB).', 'não testado no aparelho; pode demorar'],
      ['Caderno do consulente: marcar consultas, escrever o nome e gerar o PDF.', 'PDF conferido no computador'],
      ['Abrir o PDF no leitor de tela e ouvir o texto.', 'não testado']
    ]],
    ['Ainda sem teste no aparelho, de versões anteriores', [
      ['Mapa astral, Cabala, Cálculos e I Ching: abrir e ouvir.', ''],
      ['Oráculos rápidos: sim ou não com som, pêndulo sacudindo.', '']
    ]],
    ['Regressão', [
      ['Diagnóstico: abrir a lista, alternar um item e gerar o relatório.', ''],
      ['Foco do TalkBack ao abrir telas e ao voltar.', '']
    ]]
  ],
  '1.35': [
    ['Oráculos rápidos (novo)', [
      ['O botão Oráculos rápidos abre a tela.', 'testado no navegador'],
      ['Carta do dia: falada, e ao tocar de novo avisa que é a mesma de hoje.', 'testado no navegador'],
      ['Tirar outra carta do dia pergunta antes de trocar.', 'testado no navegador'],
      ['Sim ou não: som e vibração diferentes para sim, não e talvez.', 'som e vibração não testados'],
      ['Pêndulo por botão e sacudindo o celular.', 'sacudir não testado'],
      ['Ogham de uma e de três letras.', 'testado no navegador'],
      ['Os textos do Ogham e da carta do dia são para você revisar.', 'não testado']
    ]],
    ['Cabala e Mapa astral, ainda sem teste no aparelho', [
      ['Cabala: ouvir uma Sephirah, o nome pelas letras hebraicas e a tiragem de dez cartas.', ''],
      ['Mapa astral: calcular e ouvir a leitura.', '']
    ]],
    ['Regressão', [
      ['Cálculos, I Ching, Mapa astral e Cabala: abrir e ouvir.', ''],
      ['Diagnóstico: abrir a lista, alternar um item e gerar o relatório.', ''],
      ['Foco do TalkBack ao abrir telas e ao voltar.', '']
    ]]
  ],
  '1.34': [
    ['Cabala: árvore da vida (novo)', [
      ['O botão Cabala abre a tela e o foco vai para o título.', 'testado no navegador'],
      ['Ouvir uma Sephirah e um caminho: o foco vai para o título do resultado.', 'testado no navegador, sem TalkBack'],
      ['Numerologia do nome: nome vazio avisa e leva o foco ao campo.', 'testado no navegador'],
      ['Onde uma carta fica na árvore, maior, número e corte.', 'testado no navegador'],
      ['Tirar dez cartas na árvore e ouvir as posições.', 'testado no navegador, sem TalkBack'],
      ['Os textos e a correspondência (Golden Dawn) são para você revisar.', 'não testado']
    ]],
    ['Mapa astral, ainda sem teste no aparelho', [
      ['Calcular o mapa com data, hora e capital, e ouvir a leitura.', ''],
      ['Conferir Sol, Lua, Ascendente e casas com um mapa de referência.', '']
    ]],
    ['Regressão', [
      ['Cálculos, I Ching e Mapa astral: abrir e ouvir.', ''],
      ['Diagnóstico: abrir a lista, alternar um item e gerar o relatório.', ''],
      ['Foco do TalkBack ao abrir telas e ao voltar.', '']
    ]]
  ],
  '1.33': [
    ['Mapa astral (novo)', [
      ['O botão Mapa astral na tela inicial abre a tela.', 'testado no navegador'],
      ['Data, hora e capital: o resultado é falado e o foco vai para o título.', 'testado no navegador, sem TalkBack'],
      ['Data vazia ou hora inválida: o app avisa e o foco volta ao campo.', 'testado no navegador, sem TalkBack'],
      ['Não sei a hora: o resultado vem sem Ascendente, Meio do Céu e casas.', 'testado no navegador'],
      ['Outro lugar com latitude e longitude, e fuso automático ou digitado.', 'testado no navegador'],
      ['Conferir Sol, Lua, Ascendente e casas com um mapa que você já tenha de referência.', 'não testado'],
      ['Ler o mapa, com os significados: foco no título da leitura e fala dos textos longos.', 'testado no navegador, sem TalkBack'],
      ['Mandar o mapa e a leitura como texto.', 'não testado'],
      ['Mapas guardados: abrir um e apagar.', 'testado no navegador']
    ]],
    ['Regressão', [
      ['Cálculos e I Ching: abrir, calcular e ouvir.', ''],
      ['Diagnóstico: abrir a lista, alternar um item e gerar o relatório.', ''],
      ['Foco do TalkBack ao abrir telas e ao voltar.', '']
    ]]
  ],
  '1.32': [
    ['Cálculos (novo)', [
      ['O botão Cálculos na tela inicial abre a tela.', 'testado no navegador'],
      ['Numerologia, Tzolkin, signo chinês e biorritmo com uma data: o resultado é falado e o foco vai para o título.', 'testado no navegador, sem TalkBack'],
      ['Data inválida: o app avisa e o foco volta ao campo.', 'testado no navegador, sem TalkBack'],
      ['Lua do dia, gematria, runas do nome e dados oraculares.', 'testado no navegador'],
      ['Dicionário de sonhos: escrever uma palavra e ouvir a interpretação.', 'testado no navegador'],
      ['Nome e nascimento ficam guardados e o botão apaga.', 'testado no navegador'],
      ['A fala dos textos longos no TalkBack.', 'não testado']
    ]],
    ['I Ching: linhas que mudam (novo)', [
      ['Depois do hexagrama, cada linha que muda é falada como Linha N e o texto.', 'testado no navegador, sem TalkBack'],
      ['As linhas são claras de ouvir. Anote as que ficaram enigmáticas.', 'os textos são para você revisar']
    ]],
    ['I Ching e runas, ainda sem teste na 1.30 e na 1.31', [
      ['Jogar as moedas pelo botão seis vezes e ouvir cada linha.', ''],
      ['Sacudir o celular joga uma moeda.', ''],
      ['Depois da sexta linha, o foco do TalkBack vai para o resultado.', ''],
      ['Mandar a imagem e o texto do I Ching, e guardar a imagem na galeria.', ''],
      ['Runas: Três Nornes, invertidas e o TalkBack lendo só o nome e o significado.', ''],
      ['Imagem e link da mesa com runas.', '']
    ]],
    ['Regressão', [
      ['Diagnóstico: abrir a lista, alternar um item e gerar o relatório.', ''],
      ['Embaralhar sacudindo e tirar carta no Rider-Waite.', ''],
      ['Mandar a imagem de uma tiragem normal.', ''],
      ['Foco do TalkBack ao abrir telas e ao voltar.', '']
    ]]
  ],
  '1.31': [
    ['Diagnóstico (novo)', [
      ['O botão Diagnóstico na tela inicial abre a lista da 1.31.', 'testado no navegador'],
      ['Tocar duas vezes num item muda o estado, e o TalkBack fala o estado novo.', 'testado no navegador, sem TalkBack'],
      ['Escrever nota: a janela abre no campo, OK e Cancelar fecham e o foco volta ao mesmo botão.', 'testado no navegador, sem TalkBack'],
      ['Gerar relatório e Mandar o relatório abre o compartilhar do Android.', 'o compartilhar não foi testado'],
      ['Relatórios salvos: abrir e mandar um relatório antigo.', 'testado no navegador']
    ]],
    ['Runas, ainda sem teste na 1.30', [
      ['Texto curto, poético e só o nome: o app fala o certo em cada um.', ''],
      ['Três Nornes: a fala diz Urd, Verdandi e Skuld e o significado de cada runa.', ''],
      ['Com invertidas ligadas, as nove runas que não invertem saem sempre em pé.', ''],
      ['Mais Novo: tirar uma tiragem inteira e ouvir os textos.', ''],
      ['Imagem da tiragem com runas: mandar e guardar.', ''],
      ['Link da mesa com runas, aberto no navegador do consulente.', ''],
      ['O TalkBack lê só o nome e o significado, nunca o caractere da runa.', '']
    ]],
    ['I Ching, ainda sem teste na 1.30', [
      ['O botão I Ching na tela inicial abre a tela.', ''],
      ['Jogar as moedas pelo botão seis vezes e ouvir cada linha.', ''],
      ['Sacudir o celular joga uma moeda.', ''],
      ['Som das moedas e vibração.', ''],
      ['Depois da sexta linha, o foco do TalkBack vai para o resultado.', ''],
      ['Resultado falado: hexagrama, texto, linhas que mudam e hexagrama novo.', ''],
      ['Mandar a imagem e o texto, e guardar a imagem na galeria.', ''],
      ['Consultas anteriores: abrir uma e ouvir de novo.', '']
    ]],
    ['Regressão: o que já funcionou na 1.30', [
      ['Embaralhar sacudindo e tirar carta no Rider-Waite.', ''],
      ['Tiragem com o Lenormand.', ''],
      ['Mandar a imagem de uma tiragem normal.', ''],
      ['Link da mesa para o consulente.', ''],
      ['Foco do TalkBack ao abrir telas e ao voltar.', '']
    ]]
  ],
  '1.30': [
    ['Instalação', [
      ['Atualizou sozinho para a 1.30 e abriu sem travar.', 'não testado em nenhum lugar']
    ]],
    ['Runas', [
      ['Os baralhos de runas aparecem na lista: Elder Futhark e Futhark Mais Novo.', 'testado no navegador'],
      ['Texto curto, poético e só o nome: o app fala o certo em cada um.', 'testado no navegador, só o poético'],
      ['Três Nornes: a fala diz Urd, Verdandi e Skuld e o significado de cada runa.', 'testado no navegador'],
      ['Com invertidas ligadas, as nove runas que não invertem saem sempre em pé.', 'a regra foi conferida no código, não no sorteio da tela'],
      ['Mais Novo: tirar uma tiragem inteira e ouvir os textos.', 'não testado'],
      ['Imagem da tiragem com runas: mandar e guardar.', 'não testado com runas'],
      ['Link da mesa com runas, aberto no navegador do consulente.', 'não testado'],
      ['O TalkBack lê só o nome e o significado, nunca o caractere da runa.', 'não testado']
    ]],
    ['I Ching', [
      ['O botão I Ching na tela inicial abre a tela.', 'testado no navegador'],
      ['Jogar as moedas pelo botão seis vezes e ouvir cada linha.', 'testado no navegador'],
      ['Sacudir o celular joga uma moeda.', 'não testado em nenhum lugar'],
      ['Som das moedas e vibração.', 'não testado'],
      ['Depois da sexta linha, o foco do TalkBack vai para o resultado.', 'não testado'],
      ['Resultado falado: hexagrama, texto, linhas que mudam e hexagrama novo.', 'testado no navegador'],
      ['Mandar a imagem e o texto, e guardar a imagem na galeria.', 'mandar testado no navegador, guardar não'],
      ['Consultas anteriores: abrir uma e ouvir de novo.', 'não testado']
    ]],
    ['Regressão: o que já existia', [
      ['Embaralhar sacudindo e tirar carta no Rider-Waite.', ''],
      ['Tiragem com o Lenormand.', ''],
      ['Mandar a imagem de uma tiragem normal.', ''],
      ['Link da mesa para o consulente.', ''],
      ['Foco do TalkBack ao abrir telas e ao voltar.', '']
    ]]
  ]
};

(function () {
  const NOMES = ['não testado', 'funcionou', 'com problema'];
  let versao = '', areas = [], itens = [], dados = { itens: {}, obs: '' }, usadaDe = '';

  function chaveVersao(v) { return String(v).split('.').map((n) => String(parseInt(n, 10) || 0).padStart(4, '0')).join('.'); }
  function escolherLista() {
    versao = ''; try { versao = String(A.versao() || ''); } catch (e) {}
    const ks = Object.keys(DIAG_LISTAS).sort((a, b) => chaveVersao(a).localeCompare(chaveVersao(b)));
    let k = ks.filter((x) => x === versao)[0];
    if (!k) k = ks.filter((x) => chaveVersao(x) <= chaveVersao(versao || '0')).pop() || ks[ks.length - 1];
    usadaDe = k; areas = DIAG_LISTAS[k];
    itens = []; let n = 0;
    areas.forEach(([area, lista]) => lista.forEach(([texto, aviso]) => itens.push({ n: ++n, area, texto, aviso })));
  }
  const chaveGuardada = () => 'anima.diag.' + usadaDe;
  const guardar = () => { try { localStorage.setItem(chaveGuardada(), JSON.stringify(dados)); } catch (e) {} };
  function carregar() {
    dados = { itens: {}, obs: '' };
    try { const g = JSON.parse(localStorage.getItem(chaveGuardada())); if (g && g.itens) dados = g; } catch (e) {}
  }
  const ficha = (n) => (dados.itens[n] = dados.itens[n] || { s: 0, nota: '' });
  const maiuscula = (t) => t.charAt(0).toUpperCase() + t.slice(1);

  // ---- montar a tela
  const refs = {};
  function atualizar(n) {
    const r = refs[n], f = ficha(n);
    r.bs.dataset.s = f.s;
    r.bs.textContent = maiuscula(NOMES[f.s]);
    r.bs.setAttribute('aria-label', 'Item ' + n + ': ' + r.i.texto + (r.i.aviso ? ' (' + r.i.aviso + ')' : '') + '. Estado: ' + NOMES[f.s] + '. Toque duas vezes para mudar.');
    const rot = f.nota ? 'Editar nota' : 'Escrever nota';
    r.bn.textContent = rot; r.bn.setAttribute('aria-label', rot + ' do item ' + n);
    r.nt.hidden = !f.nota; r.nt.textContent = f.nota ? 'Nota: ' + f.nota : '';
  }
  function montar() {
    const raiz = $('dg-lista'); raiz.textContent = '';
    areas.forEach(([area]) => {
      const h = document.createElement('h3'); h.textContent = area; raiz.appendChild(h);
      const marcar = document.createElement('button'); marcar.textContent = 'Marcar tudo desta área como funcionou'; marcar.setAttribute('aria-label', 'Marcar tudo de ' + area + ' como funcionou');
      marcar.onclick = () => { itens.filter((i) => i.area === area).forEach((i) => { ficha(i.n).s = 1; atualizar(i.n); }); guardar(); falar('Tudo de ' + area + ' marcado como funcionou.'); };
      raiz.appendChild(marcar);
      const ul = document.createElement('ul'); ul.className = 'lista'; raiz.appendChild(ul);
      itens.filter((i) => i.area === area).forEach((i) => {
        const li = document.createElement('li');
        const p = document.createElement('p'); p.setAttribute('aria-hidden', 'true');
        p.textContent = i.n + '. ' + i.texto + (i.aviso ? ' (' + i.aviso + ')' : '');
        const bs = document.createElement('button');
        bs.onclick = () => { const f = ficha(i.n); f.s = (f.s + 1) % 3; atualizar(i.n); guardar(); falar(NOMES[f.s]); };
        const bn = document.createElement('button');
        bn.onclick = async () => {
          const v = await perguntar('Nota do item ' + i.n + ': ' + i.texto, { campo: true, longo: true, rotulo: 'Nota', valor: ficha(i.n).nota, sim: 'OK', nao: 'Cancelar' });
          if (v === null) { bn.focus(); return; }
          ficha(i.n).nota = v; atualizar(i.n); guardar(); falar(v ? 'Nota guardada.' : 'Nota apagada.'); bn.focus();
        };
        const nt = document.createElement('p'); nt.className = 'ajuda'; nt.hidden = true;
        li.append(p, bs, bn, nt); ul.appendChild(li);
        refs[i.n] = { bs, bn, nt, i }; atualizar(i.n);
      });
    });
    mostrarObs();
  }
  function mostrarObs() {
    $('dg-obs-texto').hidden = !dados.obs; $('dg-obs-texto').textContent = dados.obs ? 'Observações: ' + dados.obs : '';
    $('dg-obs').textContent = dados.obs ? 'Editar observações gerais' : 'Escrever observações gerais';
  }
  $('dg-obs').onclick = async () => {
    const v = await perguntar('Observações gerais', { campo: true, longo: true, rotulo: 'Observações', valor: dados.obs, sim: 'OK', nao: 'Cancelar' });
    if (v !== null) { dados.obs = v; mostrarObs(); guardar(); falar(v ? 'Observações guardadas.' : 'Observações apagadas.'); }
    $('dg-obs').focus();
  };

  // ---- relatório
  function textoRelatorio() {
    const d = new Date(), pad = (x) => String(x).padStart(2, '0');
    const L = ['# Diagnóstico Ânima ' + usadaDe,
      'Data: ' + pad(d.getDate()) + '/' + pad(d.getMonth() + 1) + '/' + d.getFullYear() + ' ' + pad(d.getHours()) + ':' + pad(d.getMinutes()),
      'Versão instalada: ' + (versao || 'desconhecida')];
    if (versao && versao !== usadaDe) L.push('Aviso: não há lista para a ' + versao + '; usei a da ' + usadaDe + '.');
    L.push('');
    const grupo = (titulo, s) => {
      const l = itens.filter((i) => ficha(i.n).s === s);
      L.push('## ' + titulo + ' (' + l.length + ')');
      if (!l.length) L.push('- nenhum');
      l.forEach((i) => { const nt = ficha(i.n).nota; L.push('- ' + i.n + '. [' + i.area + '] ' + i.texto + (nt ? ' | Nota: ' + nt.replace(/\n+/g, ' ') : '')); });
      L.push('');
    };
    grupo('Funcionou', 1); grupo('Com problema', 2); grupo('Não testado', 0);
    L.push('## Observações gerais', dados.obs ? '- ' + dados.obs.replace(/\n+/g, ' ') : '- nenhuma');
    return L.join('\n');
  }
  const salvos = () => { try { return JSON.parse(localStorage.getItem('anima.diag.relatorios')) || []; } catch (e) { return []; } };
  function guardarRelatorio(texto) {
    const l = salvos(); l.unshift({ quando: Date.now(), versao: usadaDe, texto });
    try { localStorage.setItem('anima.diag.relatorios', JSON.stringify(l.slice(0, 30))); } catch (e) {}
  }
  async function copiar(texto) {
    try { await navigator.clipboard.writeText(texto); falar('Relatório copiado.'); return; } catch (e) {}
    try { const t = $('dg-relatorio'); t.focus(); t.select(); if (document.execCommand('copy')) { falar('Relatório copiado.'); return; } } catch (e) {}
    falar('Não consegui copiar. Use Mandar o relatório.');
  }
  $('dg-gerar').onclick = () => {
    const t = textoRelatorio(); $('dg-relatorio').value = t; $('dg-saida').hidden = false;
    guardarRelatorio(t); listarSalvos(false);
    falar('Relatório pronto e guardado neste aparelho.');
    setTimeout(() => $('dg-saida-titulo').focus(), 100);
  };
  $('dg-mandar').onclick = () => A.mandarTexto($('dg-relatorio').value);
  $('dg-copiar').onclick = () => copiar($('dg-relatorio').value);

  // ---- relatórios guardados
  function listarSalvos(mostrar) {
    const l = salvos(), ul = $('dg-salvos');
    $('dg-salvos-botao').textContent = 'Relatórios salvos (' + l.length + ')';
    ul.textContent = '';
    l.forEach((r) => {
      const li = document.createElement('li'), d = new Date(r.quando), pad = (x) => String(x).padStart(2, '0');
      const quando = pad(d.getDate()) + '/' + pad(d.getMonth() + 1) + '/' + d.getFullYear() + ' ' + pad(d.getHours()) + ':' + pad(d.getMinutes());
      const p = document.createElement('p'); p.textContent = 'Versão ' + r.versao + ', ' + quando;
      const ver = document.createElement('button'); ver.textContent = 'Abrir este relatório';
      ver.onclick = () => { $('dg-relatorio').value = r.texto; $('dg-saida').hidden = false; falar('Relatório aberto.'); $('dg-saida-titulo').focus(); };
      const man = document.createElement('button'); man.textContent = 'Mandar este relatório';
      man.onclick = () => A.mandarTexto(r.texto);
      li.append(p, ver, man); ul.appendChild(li);
    });
    if (mostrar !== undefined) ul.hidden = !(mostrar && l.length);
    if (mostrar && !l.length) falar('Nenhum relatório guardado ainda.');
  }
  $('dg-salvos-botao').onclick = () => { const abrir = $('dg-salvos').hidden; listarSalvos(abrir); if (abrir && salvos().length) falar('Lista aberta, ' + salvos().length + ' relatórios.'); };

  $('dg-limpar').onclick = async () => {
    const ok = await perguntar('Limpar todas as marcações e notas da versão ' + usadaDe + '? Os relatórios já guardados continuam.', { sim: 'Limpar', nao: 'Cancelar' });
    if (!ok) { $('dg-limpar').focus(); return; }
    dados = { itens: {}, obs: '' }; guardar(); itens.forEach((i) => atualizar(i.n)); mostrarObs(); $('dg-saida').hidden = true; falar('Marcações limpas.');
    $('dg-limpar').focus();
  };

  PREPARAR.diagnostico = () => {
    escolherLista(); carregar(); montar();
    $('dg-saida').hidden = true; listarSalvos(false);
    $('dg-intro').textContent = 'Lista da versão ' + usadaDe + (versao && versao !== usadaDe ? ' (não há lista para a ' + versao + ')' : '') + '. Cada item é um botão: toque duas vezes para mudar entre não testado, funcionou e com problema. Escrever nota abre uma janela só para aquele item. Tudo fica guardado neste aparelho. No fim, Gerar relatório monta o texto para você mandar.';
  };
  $('b-diagnostico').onclick = () => ir('diagnostico');
})();
