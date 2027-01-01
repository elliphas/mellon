# Guia dos projetos

Para assistentes aprenderem os apps deste repositório. Gerado sozinho por _padroes/ferramentas/guia.sh: não edite à mão.
Antes de responder sobre um app, leia de novo, porque muda. Todos são feitos para quem usa leitor de tela (TalkBack ou NVDA), em português do Brasil.
Novidade escrita aqui pode ainda não ter sido compilada ou testada no aparelho. Para saber o estado exato, pergunte à Claude na caixa.

## Aldrava (antes Valfenda)

Conversar com assistentes de IA, decidir com a digital, guardar senhas e cuidar de servidores. A função de recados se chama Caixa das Meninas. O passo a passo das telas está na ajuda do próprio app.
Versão no código: 0.11.
APK: https://github.com/elliphas/mellon/raw/main/downloads/caixa-meninas.apk

O que há de novo:
- As vozes agora saem no motor que você escolheu já na primeira fala, inclusive nos avisos falados, e as vozes do Kendra aparecem pelo nome.
- O app agora se chama Aldrava, como a argola de bater na porta. Nada do que está guardado muda.
- Tudo o que é secreto agora fica junto em Mais, Cofre: Minhas senhas, Senha mestra e Chave da Cloudflare. Diagnóstico, DNS e versões foram para Servidores. A chave da Cloudflare não tem mais senha própria: abre com a digital. Se você já tinha uma, o app pede a senha antiga uma última vez; se esqueceu, basta colar a chave de novo. Avisos falados, em Mais, Avisos no celular: o app diz quem é e o que é, com a voz que você escolheu em Vozes para cada assistente, e com uma voz para os avisos dele....
- Cofre de senhas, em Mais: guarde nome, senha e observação de cada coisa, busque pelo nome e copie, ouça ou mostre só quando quiser. Fica só no celular e abre só com a digital. Faça a cópia de segurança e anote o código de 8 palavras: com os dois, as senhas voltam em outro celular. Na Liberação da Muse, Sortear senha cria uma com três palavras fáceis, para ouvir e copiar. Modo deus, também em Mais: Central dos apps, pedidos a Claude, publicação, nuvem e os alcances maiores da Muse agora ficam...

## Ânima

Tarot e outros oráculos para quem atende consulentes, com loja própria e conector para assistentes.
Versão no código: 1.89.
APK: https://github.com/elliphas/mellon/raw/main/downloads/tarot-acessivel.apk

O que há de novo:
- Novo: Ânima na hora, para o que você confirmar na conversa entrar no celular sem abrir o app (nasce desligado), com Desfazer. Consulente em todo texto, e voltar de uma tela não fala mais a tela de antes.
- Novo: Loja na hora, para o Claude e a Muse pausarem a loja ou mudarem serviços, preços e textos sem você abrir o app, depois do seu sim. Nasce desligada; ligue em cada assistente.
- Novo: importar baralhos e mesas radiônicas com fotos pelos conectores da Muse, do Claude e do ChatGPT. Nasce desligado; ligue em cada um, e o app pergunta antes de entrar qualquer coisa. O Claude também ganhou os números da loja e o áudio de resposta.
- Conserto: a mesa radiônica com fotos agora importa, mesmo com as imagens embutidas no mesa.json e o arquivo maior que 1 megabyte.

## Lançador

Tela inicial acessível do celular, com a assistente Ágata.
Versão no código: 2.38.
APK: https://github.com/elliphas/mellon/raw/main/downloads/lancador.apk

O que há de novo:
- Versão 2.38. AJUDANTE DESLIGADO POR PADRÃO. A assistente nos outros apps (Ajudante) não liga mais sozinha a cada abertura do Lançador. Antes, "Conceder sozinho pelo Shizuku" ligava ela de novo toda vez, então na prática ficava sempre ligada — e um serviço de acessibilidade sempre ligado é o tipo de coisa que o antifraude de banco (Nubank e outros) observa. Agora ela só liga quando você pede: na tela que avisa quando falta (agente, rotinas, ler a tela e as outras continuam pedindo do jeito de...
- Versão 2.37. AVISO AO ABRIR BANCO COM SHIZUKU OU DEPURAÇÃO LIGADOS. Se Shizuku, depuração USB ou depuração por Wi-Fi estiverem ligados ao abrir um banco (pelo Lançador ou por fora, como notificação), o Lançador fala um aviso antes do banco aparecer, porque isso pode fazer o banco acusar fraude. Não desliga essas três sozinho: desligar a depuração derrubaria a ligação que o próprio Shizuku usa para religar o Ajudante depois.
- Versão 2.36. SITUAÇÕES PELO ATENDENTE. Escolher Normal, Reunião, Fora, Dormindo ou Atendimento agora avisa o Atendente, que responde as pessoas no WhatsApp (uma vez por pessoa, em áudio da Ágata ou texto, e guarda o recado). O Lançador grava com a voz da Ágata o áudio de cada situação, avisa quando você entra e sai de uma chamada do WhatsApp e quando liga o Não perturbe, e por voz você pede: situação, recados, gravar os áudios e quem sempre passa. Se o Atendente estiver desligado, vale o jeito...
- Versão 2.35. A TELA DA ÁGATA VIROU O CENTRO. Ao deslizar com dois dedos depois da última tela: Conversar; Situação agora (Normal, Reunião, Fora, Dormindo, Atendimento: cada uma muda a pausa e quem responde por você); Pausar o que ela fala ou pergunta sozinha; Cuidado com as mensagens (perfis Quieta, Equilibrada e Tudo ligado); e os interruptores do dia a dia, direto na tela. Em Mais: Ferramentas (câmera ao vivo, fotos, áudios, rotinas, tarefa num app, memória, lugares e o resto, que saíram da...

## Atendente

Responde mensagens quando a pessoa não pode ou não quer. Ainda provisório.
Versão no código: 1.3.
APK: https://github.com/elliphas/mellon/raw/main/downloads/atendente.apk

O que há de novo:
- SITUAÇÕES: o Atendente responde por você quando você não pode ou não quer. Escolha Em chamada, Reunião, Fora, Dormindo ou Automático (ou crie as suas) na tela Situações do painel, com duração opcional e horários. Quem escrever recebe a resposta uma vez só (a cada 6 horas), com uma pausa de gente, e o recado fica guardado e na ficha; quando você volta, ouve o resumo. Palavras de urgência, três mensagens seguidas ou duas ligações viram aviso na hora. Quem ligou e você não atendeu também recebe...
- A Ágata pode atender os clientes no seu lugar. O Atendente ganhou um modo de atendimento: "robô" (o menu de sempre, como o perfil do Mago), "Ágata" (o Atendente fica quieto e a assistente do Lançador responde cada mensagem) ou "recado" (fica quieto e a assistente deixa um recado). Quem escolhe é o Lançador (em Mais apps, Atendente, "Como o Atendente atende"); o Atendente só obedece: no modo da Ágata ele não roda o menu, e é a Ágata quem responde pela mesma conta. O Atendente ainda ajuda a...
- O áudio da Ágata agora toca no WhatsApp. Antes o Lançador montava a nota de voz com o codificador do Android, que variava por aparelho e gerava um arquivo que o WhatsApp mostrava mas não tocava. Agora o Lançador manda a voz como WAV (áudio cru) e o Atendente monta a nota de voz Opus/OGG a 48 kHz — o formato certinho do WhatsApp, igual em qualquer aparelho, testado fora do celular. (Para isto, atualize também o Lançador para a 2.22.)
- Depois de mandar o áudio da Ágata, o Atendente confere se a mídia ficou mesmo guardada no servidor do WhatsApp: baixa o próprio áudio de volta e a Ágata fala o resultado (quantos kilobytes enviou e baixou). Serve para descobrir, quando a pessoa recebe "áudio indisponível", se o problema é o envio (não chegou inteiro ao servidor) ou o formato do áudio.

## Orfeu

Vozes e mesa de som: criar vozes e usar como voz do celular.
Versão no código: 0.7.
APK: https://github.com/elliphas/mellon/raw/main/downloads/orfeu.apk

O que há de novo:
- Novidades da 0.7: o Orfeu não para mais de falar depois de um tempo. Quando o Orfeu é o mecanismo de voz do sistema (TalkBack, ou apps como o Lançador), o motor da voz podia ficar num estado ruim depois de um tempo de uso ou de pouca memória, e aí a fala parava e só voltava reiniciando o app. Agora, se a síntese dá erro, o Orfeu solta o motor na hora e recarrega do zero na próxima fala, voltando a responder sozinho.
- Novidades da 0.6: levar as vozes para onde quiser. Em Minhas vozes, Compartilhar esta voz manda a voz pelo WhatsApp: as do Phonon vão como card, que abre no Orfeu e no app Phonon do iPhone. Exportar vozes junta as vozes que você marcar num pacote só (arquivo .orfeu), com as clonadas, as desenhadas e os ajustes. Quem recebe abre o pacote no Orfeu e escolhe quais vozes trazer. Em Mais, Cópia de segurança guarda todas as vozes e o dicionário num arquivo e restaura depois.

## Voz Dosvox

Mecanismo de voz para o Android.
Versão no código: 0.4.
APK: https://github.com/elliphas/mellon/raw/main/downloads/voz-dosvox.apk

O que há de novo:
- Corrige o erro ao ouvir o original, ouvir o seu e gravar um pedaço.

## Linear Video

Editor de vídeo linear feito para uso só com som.
Versão no código: 4.11.
APK: https://github.com/elliphas/mellon/raw/main/downloads/cena-falada.apk

O que há de novo:
- Versão 4.11: Modo enxuto, experimental e desligado por padrão. Ligue em Configurações. O projeto vira uma tela só: a linha do tempo falante, o item que está na agulha, Voltar e Avançar, e os botões Tocar, Adicionar, Exportar e Ações. A linha funciona como o cursor: botões de volume, ações do TalkBack ou deslizar para cima e para baixo, com passo por cena, marcador ou tempo. O menu muda conforme o item, e o botão Ações reúne Desfazer, repetir a última ação e os grupos. Para voltar, use Sair do...
- Versão 4.10: editor visual no projeto, com prévia e linha do tempo acessíveis. No alto do projeto ficam a prévia e a linha do tempo, com cenas, faixas de áudio, textos e marcadores, e embaixo uma barra de ferramentas. Para quem usa o TalkBack, ligue Imagem na tela em Configurações, Aparência: a prévia vira um botão com ações no menu do TalkBack e a linha do tempo vira um controle que anda deslizando. A cena selecionada é a que está embaixo da agulha. Novo ajuste Tela limpa: deixa na tela o que...
- Versão 4.9: roda de ações e som no cursor do projeto. Um botão Ações nas telas de projeto, cena e estúdio de áudio reúne o que a tela faz: no TalkBack as ações ficam no menu de ações do botão, e tocando nele abre a mesma lista em círculo. Com o foco numa barra, os botões de volume mudam o valor. Dá para desligar ou mudar de lado em Configurações. O cursor do projeto agora toca a música, a narração e as faixas junto com as cenas, e foram corrigidos o som que ficava mudo depois de um erro, o...
- Versão 4.8: dez melhorias de acessibilidade e edição. Estúdio de áudio: teste de 8 segundos para ouvir antes e depois dos efeitos sem guardar nada, pontos marcados enquanto você ouve (ouvir dali, cortar ali, usar como ruído) e redução de ruído por exemplo: você marca um pedaço só de ruído e o app tira esse ruído do resto. Projeto: marcar várias cenas e mexer de uma vez (volume, velocidade, tempo da foto, duplicar, apagar); ouvir só uma faixa, com o resto mudo; escolher quanto tempo a música...

## Figurinhas Acessíveis

Criar e organizar figurinhas do WhatsApp.
Versão no código: 0.1.
APK: https://github.com/elliphas/mellon/raw/main/downloads/figurinhas.apk

O que há de novo:
- Versão 0.1. A primeira versão do Figurinhas Acessíveis. Crie figurinhas do WhatsApp com descrição para leitor de tela: escolha uma foto, um GIF, uma figurinha ou um vídeo, ou compartilhe de outro app para cá. Do vídeo, escolha um quadro para figurinha parada ou um trecho de até 10 segundos para animada; a IA diz o que tem em cada quadro. Toque em Descrever com IA, ou escreva a descrição; o texto que já está na imagem entra depois de "Escrito:". Dá para escrever um texto na figurinha, escolher...

## Dobi

Mensageiro acessível para Telegram e WhatsApp.
Versão no código: 0.5.
APK: https://github.com/elliphas/mellon/raw/main/downloads/dobi.apk

O que há de novo:
- Dobi 0.5
- - Telegram: ao abrir uma conversa, o Dobi carrega o histórico recente (até 40 mensagens) e marca a conversa como lida.
- - Telegram: mensagem apagada por quem enviou continua na lista, marcada como apagada, para você ainda ouvir.
- - Telegram: se a conta pedir confirmação por e-mail, por outro aparelho ou ainda não existir, o Dobi explica o que fazer, em vez de dar erro.

## Aventuras

Jogos de texto do Dosvox num app só.
Versão no código: 0.2.
APK: https://github.com/elliphas/mellon/raw/main/downloads/aventuras.apk

O que há de novo:
- Primeira versão publicada: Ilha do Pirata, Caverna Colossal, Fuga de San Quentin, Resta 1, Soma 15 e roteiros do ScriptVox já incluídos.

## Brinca

Para maiores de 18: busca e player de vídeos adultos.
Versão no código: 0.5.
APK: https://github.com/elliphas/mellon/raw/main/downloads/brinca.apk

O que há de novo:
- Versão 0.5. Duas novidades. Tocar link copiado: na tela de busca, cole o link de um vídeo e toque pra abrir direto, sem precisar buscar; funciona nos três sites de fábrica e tenta tocar mesmo em sites não cadastrados. Adicionar site, em Ajustes: cadastre nome, endereço e cookie de idade de um site novo pra os links colados dele abrirem certo (isso não cria busca nesse site, só vale pra link colado).

## Recado Falado

O computador manda um texto e o celular fala.
Versão no código: 0.1.
APK: https://github.com/elliphas/mellon/raw/main/downloads/recado-falado.apk

O que há de novo:
- Primeira versão: o computador manda um texto e o celular fala.

## Argus

Olhos de teste: relatório de acessibilidade de um app e comandos do computador.
Versão no código: 0.1.
APK: https://github.com/elliphas/mellon/raw/main/downloads/argus.apk

O que há de novo:
- Primeira versão: testa um app no celular, anota as telas e os problemas de acessibilidade e gera um relatório com capturas. Também recebe comandos do computador pelo Poco Wifi.

## Sam, o Poco de Bolso

O Poco Wifi no próprio celular, com conector para assistentes.
Versão no código: 1.0.3.
APK: https://github.com/elliphas/mellon/raw/main/downloads/poco-de-bolso.apk

O que há de novo:
- O servidor do conector do Claude mudou. Copie o endereço de novo em Claude e conecte outra vez no claude.ai.

## Som à Parte

Só o Spotify sai na caixa Bluetooth; o TalkBack e o resto ficam no celular.
Versão no código: 0.1.
APK: https://github.com/elliphas/mellon/raw/main/downloads/som-a-parte.apk

O que há de novo:
- Primeira versão. Separa o som: só o Spotify sai na caixa Bluetooth, e o TalkBack e o resto ficam no celular. Tem teste com relatório para copiar, Desfazer na notificação e nas Configurações rápidas, volume do celular, playlists guardadas por link e entrada em Jam.

## Rádio Acessível

Programar rádio Baofeng pelo cabo, no celular ou no computador.
Versão no código: 0.1.
APK: https://github.com/elliphas/mellon/raw/main/downloads/radio-uv5r.apk

O que há de novo:
- Versão 0.1. A primeira versão do Rádio Acessível. Lê o rádio Baofeng pelo cabo de programação, salva backup, edita os canais, desbloqueia faixas no UV-5R clássico, cria canais de aviação nos modelos que ouvem avião e grava conferindo.

## Leitor de BIOS

Lê pela câmera a tela da BIOS e fala o que mudou.
Versão no código: 0.1.
APK: https://github.com/elliphas/mellon/raw/main/downloads/leitor-bios.apk

O que há de novo:
- Primeira versão: lê pela câmera a linha destacada da BIOS e só o que mudou, guia o enquadramento por voz, lê a ajuda, procura palavra, guarda a tela em texto e lê as mudanças antes de sair. Tem Calibrar, falado passo a passo, e Ensinar telas.

## Leitor de tela

Estudo de um leitor de tela próprio; ainda sem app.

## Poco Wifi

Windows: arquivos, comandos e APKs para o celular pela rede.

## Diagnóstico PC

Windows: relatório do computador, para NVDA.

## Andrew

Windows: ajudante de tarefas do computador, para NVDA.

## Ágata PC

Windows: assistente de voz com IA local.

## Bateria PC

Windows: estúdio de bateria eletrônica para estudar, com NVDA.

## Faísca

Voz sintética em português para o NVDA.

## Atendimento do Mago no celular

Instalador de um atendente de WhatsApp no Android.

## Zelda Acessível

Adaptação de um jogo para TalkBack. Uso pessoal, não distribuído.

## Pokémon Acessível

Adaptação de um jogo para TalkBack. Uso pessoal, não distribuído.
Versão no código: 0.7.
