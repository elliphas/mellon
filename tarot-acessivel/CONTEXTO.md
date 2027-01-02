# Ânima (pasta `tarot-acessivel`) — contexto
- **O que faz:** tarot virtual: tiragens viram imagem alinhada para mandar ao consulente, baralhos próprios por foto, embaralhar sacudindo, link da mesa para o consulente.
- **Tecnologia:** página em `web/` lida como assets dentro de WebView; Java em `app/` (`br.tarotacessivel.app`); ponte `Ponte.java` com `@JavascriptInterface`.
- **Integra com:** servidor `mesa/` (Cloudflare Worker `anima-mesa`); Windows em `pc/` (Electron) e teste em `pc-tauri/`; iPhone em `iphone/` (site na tela de início); Lançador a lista em Mais apps.
- **Arquivos principais:** `web/index.html`, `web/app.js`, `web/anima.js` (perfis de oraculista, abertura, aparência), `web/consulta.js`, `app/src/main/java/br/tarotacessivel/app/Ponte.java`, `Baralhos.java`, `Sacudir.java`.
- **Fluxos:** `tarot-acessivel-apk.yml` (item `tarot-acessivel-apk`), `anima-pc.yml`, `anima-mesa.yml`, `anima-pc-tauri.yml`, `anima-iphone.yml` (só à mão).
- **Detalhe:** `ANOTACOES.md` (estado de hoje). Versões antigas em `HISTORICO.md`: leia só a seção (`grep -n '^## ' tarot-acessivel/HISTORICO.md`).
- **Planos e testes:** `PLANO.md` (fases dos oráculos); testes do motor do mapa: `node tarot-acessivel/ferramentas/testar_mapa.js` e `testar_sinastria.js`.

## Regra fixa: conectores sempre por igual
- Função nova ou mudança em um conector (Claude, Muse, ChatGPT) vai para os três no mesmo trabalho: ferramenta, permissão, texto, ajuda e teste.
- Decidido pela pessoa dona (31/12/2026): números da loja e áudio de resposta são do Claude e da Muse; Loja na hora também é das duas; relatos e flyer da loja (`relatos_loja`, `flyer_loja`), só da Muse; o ChatGPT fica sem a loja. O Claude tem permissões mais soltas de propósito, porque o Ânima é essencialmente criado com ele: não acrescentar a ele autorização por ficha, limite de uso nem duas etapas para apagar.
- Pix automático (`pix_automatico`, função `pix`), só da Muse: pedido da pessoa dona (02/01/2027), por proteção. É ela que atende no WhatsApp, e a chave Pix não precisa existir em outra caixa. O conector recusa nas outras duas.
- Outra diferença, só de proteção (dados de consulentes e clientes, loja, publicar). Não se decide sozinho: lista-se para a pessoa dona escolher, e o motivo fica em `DE_PROPOSITO`, em `ferramentas/testar_conector_igual.js`.
- Esse teste acusa ferramenta, campo ou função que há em um e falta em outro. Roda junto de `testar_acessibilidade.js`. `web/conector-gpt.js` é gerado: mude `conector-muse.js` e rode `ferramentas/montar_gpt.mjs`.

## Estado Atual
**Pix automático da Muse (02/01/2027), em código, não publicado nem compilado:** desligado de fábrica, em Perfil e ajustes, Assistentes, Muse, Pix automático.
- Conector 1.18.0, `conector/pix.mjs`: ferramenta `pix_automatico` (ver, registrar, entregar, desligar) e `/api/muse/pix`. A chave é a de Pagamentos (`CFG.pixChave`), em `j:pix`, cifrada com a senha da caixa: trancada, nada sai. Só `PUT /pix` liga, com a prova da senha; `PUT /funcoes` e a conversa não ligam. Desligar apaga a chave.
- Travas: ficha com nome completo e nascimento (vale a que ainda espera o app), pergunta, serviço da lista, pedido de Pix depois do registro, uma por pedido, uma por pessoa no dia (mesma ficha, ou mesmo nome e nascimento), limite diário de Brasília, uma entrega por vez. Valor não entra. Registro em `g:`, cifrado, sem a chave.
- CPF, CNPJ e chave aleatória são recusados no que a Muse grava e tapados no que ela lê, com a função ligada e a caixa aberta.
- App: `web/pix-muse.js`. Liga com pergunta e digital, rosto ou PIN do aparelho; sem isso, a senha da Muse. Há ensaio com chave de mentira. A chave Pix saiu da cópia de segurança e do arquivo do perfil.
- Teste: `testar_pix_automatico.js`. Não testado: Cloudflare, Muse e WhatsApp de verdade, digital no aparelho, TalkBack.
- **Próximo Passo:** com ordem, publicar o conector e depois o app, com a linha em `novidades.txt`. Ligar primeiro em ensaio, com ficha inventada.
**Versão 1.89 mandada compilar (01/01/2027),** com loja e conector no mesmo envio, por ordem da pessoa dona: Ânima na hora, Desfazer, consulente e voltar sem falar a tela anterior. Não testada em aparelho.
**Consulente, e volta de tela sem resto de fala (01/01/2027), em código, não publicado nem compilado:**
- "Cliente" virou "consulente" em todo texto visto ou falado: app, loja, bot, conectores e `MUSE.md`. Campos, rotas e ids continuam `cliente`. O bot entende as duas palavras. O texto de privacidade não tinha a palavra, e a versão do aceite não mudou. `testar_consulente.js` acusa a palavra de volta e roda junto de `testar_acessibilidade.js`.
- `ir` leva o foco ao título novo antes de a tela velha sumir, e `calar()` esvazia os avisos; Voltar pedido pela pessoa usa `voltarCalando`. O aviso dado junto com a troca pelo próprio app fica. Teste: `testar_voltar.js`. A fala do TalkBack só se confirma no aparelho.
- **Próximo Passo:** vai com a 1.89; a loja e o conector também mudaram de texto e precisam ser publicados, com ordem.
**Ânima na hora (01/01/2027), em código, não publicado nem compilado:** o que se confirma na conversa entra sozinho, com o app aberto ou fechado, nas três caixas. Desligado de fábrica, em Perfil e ajustes, Assistentes.
- Conector 1.17.0: contador de novidade e `/api[/muse|/gpt]/aviso` (GET ou WebSocket que hiberna), só `{n}`. Com o celular ligado nele, a resposta das ferramentas traz `na_hora`.
- Android: `NaHoraServico` (primeiro plano, `specialUse`, aviso fixo) com `Escuta` (WebSocket à mão, Java puro); `NaHoraTrabalho` (15 minutos); `NaHoraComeco` (ao ligar o celular e ao atualizar). `NaHora` garante uma página só: a da tela ou, com o app fechado, uma WebView sem tela em `index.html?fundo=1`. `MainActivity.onDestroy` agora destrói a WebView.
- Página: `web/na-hora.js` aplica; `web/desfazer.js` guarda antes de cada mudança um arquivo (`Registro`, em `noBackupFilesDir`), que serve para Desfazer (30 dias, 40 mudanças) e para voltar ou refazer se o sistema fechar no meio. `GaEspera` é o que fica esperando: valor diferente no aparelho, ficha de nome repetido, importar, item aberto na tela, outro perfil, função desligada, sem espaço para a cópia. Perfil com senha: nada entra com o app fechado.
- Testes: `testar_anima_na_hora.js`, e uma conferência em `testar_conector_muse.js` e `testar_conector_gpt.js`. À parte, WebSocket no miniflare, `Escuta` na JVM (com e sem certificado certo) e checagem de tipos do Java. Não testado: aparelho, HyperOS, bateria, WebView sem tela de verdade, Cloudflare, TalkBack.
- **Próximo Passo:** com ordem, publicar o conector 1.17.0 e depois o app 1.89, com a linha em `novidades.txt`. No aparelho: ligar, liberar bateria e início automático, fechar o app e pedir uma correção pela conversa.
**Versão 1.88 mandada compilar (01/01/2027),** com loja e conector no mesmo envio, por ordem da pessoa dona: Loja na hora. Não testada em aparelho, Cloudflare, Claude nem Muse de verdade. Pendente: `testar_conector_funcoes.js` falha no diário na virada do mês (também sem a mudança).
**Loja na hora (01/01/2027), em código, não publicada nem compilada:**
- Função `loja_na_hora`, no Claude e na Muse (o ChatGPT fica sem loja), desligada de fábrica, só se liga no aparelho, com pergunta, e exige Editar a loja (`CF_CAI`: desligar uma leva a outra). Ligada, `editar_loja` lê e muda a loja direto, sem o app, em duas etapas. Publicar resposta já valia na hora e continua só com a função dela.
- Loja: `loja/nahora.mjs`, área `nahora` das permissões `caixaClaude` e `caixaMuse`, `/api/caixa/nahora/ajustes` e `/mudar`. É ela que confere (`LJ_REGRAS`), dá o código (ligado aos ajustes de agora, à permissão e à contagem) e recusa Pix, saldo, imagens e o resto. Guarda o que mudou e quem mudou em `nahora`, e o bot avisa. Conector 1.16.0, `/api/loja/nahora`.
- App: Mudou pela conversa, na tela Loja, falado uma vez. Cópia velha não passa por cima: as telas mandam só o que mudou e o que mostravam (`de`), a loja responde 412 e o app pergunta (`ljGuardarConfig`, `ljGuardarFaq`).
- Teste: `testar_loja_na_hora.js`. Não testado: Cloudflare, conversa de verdade com o Claude e a Muse, aparelho, TalkBack e NVDA.
- **Próximo Passo:** com ordem, publicar a loja, depois o conector, depois o app 1.88, com a linha em `novidades.txt`. Depois, ligar Loja na hora em cada assistente.
**Versão 1.87 mandada compilar (31/12/2026),** com loja e conector publicados no mesmo envio, por ordem da pessoa dona: importar baralhos e mesas pelos três conectores; números da loja e áudio também no Claude. Não testada em aparelho, Cloudflare, Muse nem ChatGPT de verdade. O Ânima web (iPhone) não foi publicado.
**Importar baralhos e mesas pelos conectores (31/12/2026), em código, não publicado nem compilado:**
- Ferramenta `importar`, igual nas três caixas (conector 1.15.0, `conector/importar.mjs`), função `importar` desligada de fábrica, uma chave por caixa, só se liga no aparelho. O caminho principal é a Muse mandar o .zip recebido, em partes, por HTTPS (`conector/MUSE.md`). Link é recusado.
- `web/pacote-dados.js` abre o zip e entende o pacote, no app e no servidor. `web/conector-importar.js` baixa, confere, diz o que veio, pergunta e guarda como novo. Mesa só no celular (`mesaRadReceber`); no computador o pedido espera.
- Testes: `testar_conector_importar.js`, `testar_conector_igual.js`. Não testado: Cloudflare, Muse, ChatGPT, aparelho, TalkBack, NVDA, iPhone.
- **Próximo Passo:** com ordem, publicar o conector e depois compilar a 1.87, com a linha em `novidades.txt`. Ver a ordem abaixo.
**Números da loja e áudio de resposta também no Claude (31/12/2026), em código, não publicado nem compilado:**
- `numeros_loja` (função `loja_numeros`, desligada de fábrica, só se liga no aparelho) e `audio_loja` (com Pedidos da loja). O app cria na loja outra permissão, `caixaClaude` (`loja/ponte.mjs`), que só abre `gestao` e `rascunhos`, e a revoga ao desligar. O áudio sai sempre marcado como voz gerada; um assistente não vê nem troca o do outro (`de`, em `loja/audio.mjs`).
- Mudou loja, conector e app. Teste: `testar_loja_claude_caixa.js`. Não testado: Cloudflare, conversa de verdade, aparelho, TalkBack e NVDA.
- **Próximo Passo:** com ordem, publicar a loja, depois o conector, depois o app 1.87.
**Versão 1.86 mandada compilar (31/12/2026):** mesa radiônica com foto importa: o mesa.json importado pode ter até 30 MB, e imagem embutida (data:image) vira arquivo (`separarEmbutidas`, em `mesa-rad-mesas.js`). Testado no navegador; várias mesas em zip importadas no aparelho pela pessoa dona, tudo certo. Não testado no iPhone.
**Versão 1.85 mandada compilar (31/12/2026):** consulta já feita pela caixa (`ja_feita`) e Todas as fichas autorizadas. Não testada em aparelho nem com a Muse de verdade. Texto de privacidade da loja ainda não fala das fichas (decisão pendente).
**Consulta já feita e Todas as fichas autorizadas (30/12/2026), em código, não publicado nem compilado:**
- Conector 1.14.0: `criar_consulta` e `criar_fila` aceitam `ja_feita` (`conferirJaFeita`, em `conector.js`), nas três caixas. Exige data, baralho e todas as cartas; recusa carta inexistente, repetida, a menos, e a mesma consulta mandada duas vezes. Nada é sorteado. Só precisa publicar o conector: o app de hoje já recebe.
- App: `todas`, em `MU_CFG` e `GP_CFG`, desligada de fábrica, vale em todos os perfis. De fora: `fora` (desmarcadas), Nunca mandar, e cliente da loja sem o aceite da privacidade 5 (`muSemAceite`; no ChatGPT, todo cliente da loja). A caixa do Claude nunca teve marca por ficha. Vale na próxima versão, 1.85 (a lista do diagnóstico já é a 1.85).
- Privacidade da loja: não mudou. O texto fala de pedidos, e não diz que a ficha e o histórico podem ir à Muse. Decidir se entra uma frase, o que faria uma privacidade 6, com novo aceite.
- Teste: `node tarot-acessivel/ferramentas/testar_conector_ja_feita.js`. Não testado: Cloudflare, Muse, ChatGPT, aparelho, TalkBack e NVDA.
- **Próximo Passo:** com ordem, publicar o conector e compilar a 1.85, com a linha em `novidades.txt`.
**Flyer da Muse publica direto depois do sim (30/12/2026), em código, não publicado:** `flyer_loja`, acao `publicar`, em duas etapas, com a sugestão guardada (também as já pendentes), na mesma função Editar a loja.
- O código sai na loja (`publicarFlyer`, em `loja/flyer.mjs`) e deixa de valer se mudar a sugestão, o serviço ou o que está na página. A imagem vai como veio, até 5 MB, sem diminuir; o que passa de 1 MB fica em pedaços (`imp:`), que entram na cópia da loja.
- Basta publicar loja e conector, a loja primeiro. No app só mudaram os textos da função e o Guardar do serviço, que não tira mais um flyer publicado com a tela aberta: valem na próxima versão.
- Testes: `testar_loja_flyer.js` e `testar_conector_muse.js`. Não testado: Cloudflare, Muse de verdade, aparelho.
- **Próximo Passo:** com ordem, publicar loja e conector.
**Versão 1.84 mandada compilar (30/12/2026):** flyer de serviço ocasional, com loja e conector junto. Não testada em aparelho, Cloudflare nem com a Muse de verdade.
**Flyer de serviço ocasional (30/12/2026, recado 53), em código, vai na 1.84:**
- Só serviço criado por quem atende, sempre opcional; os que já vêm na loja não têm (`LJ_REGRAS.deFabrica`). `img: {v, alt}` no serviço, texto alternativo obrigatório, até 500 letras. Aparece na entrada da loja e no pedido. Desligado o serviço, some da página; apagado, a imagem sai na limpeza. `editar_loja` não lê nem apaga o flyer.
- App: `web/loja-flyer.js`, na edição do serviço. Muse: `flyer_loja`, com Editar a loja ligada; fica como sugestão (`loja/flyer.mjs`, `fl:` e `fb:`) até Usar este flyer e Guardar, ou Descartar.
- O limite de 30 imagens agora conta só as sem uso.
- Teste: `node tarot-acessivel/ferramentas/testar_loja_flyer.js`. Não testado: aparelho, TalkBack, Cloudflare, Muse de verdade.
- **Próximo Passo:** com ordem, publicar loja e conector junto com o app novo.
**Versão 1.83 mandada compilar (30/12/2026):** servidores editáveis e Criar meu servidor, cópia da loja, demonstração, caixa do ChatGPT, mesa radiônica fora do experimental e créditos novos. Vão junto loja, conector e mesa. Não testada em aparelho, Cloudflare, Telegram nem ChatGPT de verdade. O Ânima web (iPhone) segue na 1.82.
**Ânima web mandado publicar (29/12/2026)** em app.animaescuta.com.br, com mesa e conector da pessoa dona como padrão de teste (sem loja). Antes de passar o endereço a mais gente: tirar esse padrão (iphone/iniciar.js).
**Ânima web (iPhone) preparado para app.animaescuta.com.br (29/12/2026), não publicado:** endereço escolhido para teste; publicar só com ordem (levar anima-iphone.yml à main e rodar com "publicar").
- Site que se põe na tela de início. `node tarot-acessivel/iphone/montar.mjs` faz `iphone/site` (fora do git) a partir de `web/`: mesmas telas, ponte em `iphone/ponte/`, textos trocados na montagem (`TROCAS`; se mudar frase em `web/`, conferir). `iphone.js` tira das telas o que não existe lá; `sw.js` abre sem internet e serve fotos e sons do IndexedDB.
- Começa vazio e sem servidor: loja, link da mesa e assistentes só aparecem com o endereço de quem usa, em Perfil e ajustes, Meus serviços. Em `web/`, `window.__servidorMesa` e os outros três aceitam texto vazio. A montagem para se achar endereço de quem publica. Mesas radiônicas prontas não vão.
- Fora: Mercado Pago, vibração, câmera guiada, ligação com o computador, digital, dedo na tela.
- Teste: `node tarot-acessivel/ferramentas/testar_iphone.js [pasta das capturas]`. Só rodou no Chromium; o fluxo roda também no WebKit. Não testado: iPhone, VoiceOver, Safari, sensor e microfone reais, compartilhar, PDF, Cloudflare.
- **Próximo Passo:** com ordem, levar à `main` e rodar `anima-iphone.yml` (Run workflow), primeiro sem marcar publicar. Conferir o custo na Cloudflare antes. Depois, testar no iPhone 12 mini.
- Início: Continuar (só quando há), Consultar, Consulentes, Baralhos, Loja (diz quantos pedidos esperam), Perfil e ajustes. `tela-consultar`: rápida, com ficha, combo, mesas radiônicas (se ligadas), Consultas prontas. Nos textos nunca "jogar" nem "jogo": é consulta. Ids, telas e chaves antigos continuam (`TELAS_JUNTAS`, em `app.js`).
- Consultas prontas juntam padrão e modelos. A de sempre segue em `tarot.padraoJogo`; `tarot.padraoQual` diz qual pronta está marcada (`pjMarcada`).
- Perfil e ajustes: sete grupos (`tela-cfg-*`, botões com `data-ir`) e busca (`busca-ajustes.js`, monta a lista das próprias telas). O aviso do que mudou é falado uma vez (`anima.mudouDeLugar`).
- Assistentes: Claude e Muse na mesma ordem. `Ajuda para escrever` pergunta qual; um rascunho por assistente (`lcRascunhos`, em `loja-claude.js`), lendo o formato antigo.
- Foco com TalkBack, causa provável: a abertura e a faixa de avisos cobriam os botões, as caixas só valiam no quadradinho e a loja trocava os botões ao chegar a rede. Corrigido, com o teste `alvos()` em `testar_acessibilidade.js`. Só o aparelho confirma.
- Mesas radiônicas prontas (`mesa-rad-prontas.js`): Arcanjo Miguel e Tranca-Rua das Almas, uma vez cada (`g.prontas`), sem mexer nas que existem. Emitir lê nome e comando e pergunta antes; `[nome]` vira a pessoa atendida.
- Testes: `testar_organizacao.js` (novo) e todos os outros. Não testado: aparelho, TalkBack, NVDA, Cloudflare.
- **Próximo Passo:** com ordem, publicar loja e conector (textos e nome do serviço mudaram), depois o app 1.82 com a linha em `novidades.txt` (o diagnóstico já é a 1.82).
- Várias mesas editáveis (criar, duplicar, apagar, mandar, importar em `.zip` pelo mesmo caminho dos baralhos), atendimento por ficha do Ânima, cartas escolhidas pelo movimento, medida de 0 a 100, emissão, limpeza de 21 dias e relato. Nomes genéricos; comandos, tempos, preços e desenhos em branco para a pessoa preencher.
- `web/mesa-rad-dados.js` (modelo, `validar`, formato no topo), `web/mesa-rad-mesas.js` (telas), `MesaRadMotor` em `mesa-rad.js`, `MesaArquivos.java`. `PacoteZip.java` abre e faz os zips de baralho e de mesa, com limites. Para tirar: começo de `mesa-rad.js` e os marcadores `MESA-RAD`.
- As mesas (`files/mesas-rad`) entram na cópia; atendimentos e fotos das pessoas não. Fora da loja, do conector e do computador.
- As cartas não são sorteadas: `Embaralhador` tira a ordem das leituras. A medida são perguntas de sim ou não.
- Teste: `node tarot-acessivel/ferramentas/testar_mesa_rad.js [captura.jpg]`. Não testado: aparelho, TalkBack, compartilhar e cópia no Android; o Java da mesa só passou por checagem de tipos (o zip rodou de verdade no computador).
- **Próximo Passo:** com ordem de compilar, subir para 1.81 com a linha em `novidades.txt` (o diagnóstico já é a 1.81).
- Saíram a tela e os botões da Ponte da loja (`loja-ponte.js`). As rotas do servidor ficaram. Quem ainda tem chave `ponte_` segue com ela, com as permissões de antes, até Apagar a chave antiga da ponte, na Caixa da Muse (`pnVer`, `pnApagar`, em `loja-muse.js`). O app pergunta à loja se há chave. O par `PN_PAR` fica se a caixa lê relatos.
- `muse-funcoes`: a contagem diz quais faltam, com as cinco da loja à parte; Ligar todas não liga essas (`muFaltam`).
- Testes: `testar_loja_muse.js`, `testar_loja_ponte.js`, `testar_conector_muse.js`. Não testado: Cloudflare, Muse, aparelho, TalkBack e NVDA.
- **Próximo Passo:** vai na 1.81. Depois, na Caixa da Muse, ligar as funções da loja que faltarem e apagar a chave antiga.
- Vai junto do texto, nunca no lugar. Origens: gravado no pedido, arquivo ou Muse (`POST rascunhos/audio` na ponte, `audio_loja` na caixa). Um por resposta, 5 MB e 10 min (`LJ_MAX.audio`, `audioDur`); MP3, M4A, OGG, WAV (WebM só do app).
- `web/audio-loja.js`: formato, duração e tocador, no app, na página e no servidor. App: `web/loja-audio.js` (exige ouvir antes). Servidor: `loja/audio.mjs` (`ma:<pedido>`; outro áudio troca o `id` e invalida o código). Voz da Muse sai sempre marcada (`ia`).
- A caixa da Muse ganhou na loja a área `rascunhos`, só para o áudio. O conector do Claude não manda áudio: teria de escrever o arquivo letra por letra.
- Teste: `node tarot-acessivel/ferramentas/testar_loja_audio.js [pasta]`. Não testado: Cloudflare, Muse, microfone no aparelho, iPhone, TalkBack e NVDA.
- **Próximo Passo:** com ordem, publicar a loja, depois o conector, depois o app 1.80 com a linha em `novidades.txt` (o diagnóstico já é a 1.80).
- Caixa da Muse ganhou `loja_numeros` e `loja_relatos` (`numeros_loja`, `relatos_loja`), desligadas de fábrica e só dela (`CF_SO_MUSE`). O conector lê a loja ao vivo por `/api/caixa/` com uma permissão à parte (`caixaMuse` na loja, só o resumo; `muLeitura` no app). Mesma resposta e mesmo tapado da ponte. O par que abre relatos é um só (`PN_PAR`): quem mexer em um lado confere o outro.
- Mesa, caminho D: `Dedo` em `mesa-rad-sensor.js` vira as mesmas leituras (1 cm/s vale 1 grau/s; limiares em `FABRICA.dedo`); `AreaDedo.java` é a área. A região de passagem do Android 11 só existe para serviço de acessibilidade, então a área lê o pairar que o TalkBack entrega com o dedo apoiado e, se falhar, o toque duplo com o segundo segurado. Saídas no Java: Voltar, Parar, sair do app e tempo limite (3 min).
- Testes: `testar_conector_muse.js`, `testar_loja_relatos.js`, `testar_mesa_rad.js`. Não testado: Cloudflare, Muse, aparelho, TalkBack com a área; o Java só passou por checagem de tipos.
- **Próximo Passo:** com ordem, publicar a loja, depois o conector, depois o app 1.79 com a linha em `novidades.txt` (o diagnóstico já é a 1.79). Ligar Números e Relatos na caixa, ver a Muse ler e desligar a ponte. No Poco, comparar os dois caminhos da mesa.
- As mesmas ferramentas do Claude, noutra caixa: `conector/muse.mjs` (regras no topo), `web/conector-muse.js` (telas `muse` e `muse-funcoes`), `conector/MUSE.md` (para ela). Chave `muse_` tirada por mão única do segredo do app; senha, funções, envios e registro próprios, tudo desligado. MCP em `/muse/mcp`, HTTPS em `/muse/ferramentas`.
- Só vai ficha marcada em Autorizada para a Muse (guardada em `anima.conectorMuse`, fora da cópia); o servidor também recusa sem a marca. Nome de quem não está autorizado sai tapado (`muFiltro`), só de quem tem ficha. Sinastria não vai. Loja: privacidade 5, texto tapado por `web/tapar.js`, sem cálculo.
- Buscar da Muse é separado, lista e pergunta. Publicar usa a credencial `credencialMuse` da loja, com aviso do bot e o limite de 20 da ponte. A ponte não mudou.
- Teste: `node tarot-acessivel/ferramentas/testar_conector_muse.js [pasta]`. Não testado: Cloudflare, Muse, aparelho, TalkBack e NVDA.
- **Próximo Passo:** com ordem, publicar a loja e o conector antes do app, e subir para 1.78 com a linha em `novidades.txt` (a lista do diagnóstico já é a 1.78).
- Permissões novas da ponte, cada uma à parte e desligada: `apresentacao` (ler e propor), `pedidos`, `rascunhos` (sortear e guardar), `publicar`. Servidor: `loja/ponte-loja.mjs` (cifra e regras no topo); app: `web/loja-muse.js`; para ela: `loja/PONTE.md`.
- O app abre a pergunta, tira o que não vai e fecha uma cópia para a chave da ponte (`mp:`). Fora: quem não aceitou a privacidade 5 e quem está em Nunca mandar esta ficha. Sorteio `ms:` e rascunho `mr:` também fechados; tudo sai quando o pedido é respondido. Proposta: `mm:`.
- Propor, guardar e publicar pedem código (30 min, uma vez, preso ao conteúdo). O servidor não confere o sim da pessoa. Publicar exige o bot ligado, avisa a cada uma, 20 por dia, e passa por `publicarDoClaude`.
- O sorteio é o do conector: `loja/preparar.js` corta de `conector/conector.js`. Fotos: endereço público do repositório, como a mesa.
- Teste: `node tarot-acessivel/ferramentas/testar_loja_muse.js [pasta]`. Não testado: Cloudflare, Telegram, Muse, aparelho, TalkBack e NVDA.
- **Próximo Passo:** com ordem, publicar a loja antes do app e subir para 1.76 com a linha em `novidades.txt` (a lista do diagnóstico já é a 1.76). Se a chave for de antes dos relatos, trocar.

- Página de cliente: Algo deu errado? (e um botão em cada pedido), 5 por dia. App: `web/loja-relatos.js`, tela `loja-relatos`. Servidor: `loja/relatos.mjs` (`r:<cliente>:<id>`), que explica a cifra no topo.
- Ponte: permissão `relatos`, desligada de fábrica, `GET /api/ponte/relatos/novos` e `POST /api/ponte/relatos/triar` (`loja/PONTE.md`). A página fecha uma cópia para a chave da ponte (`paraIa`); a particular fica no servidor trancada com a chave da Muse. Chave antiga precisa ser trocada para ligar.
- Áreas `urgente` de `LJ_RELATO` avisam pelo bot, sem texto nem nome. Privacidade 4: todo cliente aceita de novo.
- Quem não consegue abrir a página não relata por ela: não há como saber quem é.
- Teste: `node tarot-acessivel/ferramentas/testar_loja_relatos.js [pasta]`. Não testado: Cloudflare, Telegram, Muse, aparelho, TalkBack e NVDA.
- **Próximo Passo:** com ordem, publicar a loja antes do app e subir o app para 1.75 com a linha em `novidades.txt` (a lista do diagnóstico já é a 1.75).

- Só o sensor (caminho A: celular apoiado, giroscópio e acelerômetro) e o teste comparativo. Desligada de fábrica; liga em Ajustes, Experimentos. No computador não existe. Fora da cópia, da loja, do conector e da ponte: guarda em `mesa-rad.json` (Java, `getNoBackupFilesDir`).
- `web/mesa-rad-sensor.js` (calibração, filtro, classificação, explicados no topo), `web/mesa-rad.js` (tela e como tirar tudo), `MesaRadionica.java`. Pontos de ligação: procure `MESA-RAD` (`index.html`, `MainActivity.java`, `diagnostico.js`).
- Limiares em `FABRICA`; os principais mudam na tela. O sentido de cada movimento (frente sim, lado não) é provisório. B e C só previstos em `caminhos` e `FONTES`; o B deve ser fraco (movimento constante quase não aparece no acelerômetro).
- Teste: `node tarot-acessivel/ferramentas/testar_mesa_rad.js`, com gravações sintéticas. Não testado: sensor real, aparelho, vibração e TalkBack; os limiares são estimativa.
- **Próximo Passo:** com ordem de compilar, subir para 1.74 (a lista do diagnóstico já é a 1.74), fazer o teste comparativo no Poco e acertar os limiares. Depois, etapa 2: a sessão.

- No Ânima para Windows: Claude, Usar o conector do celular (`web/conector-celular.js`). Dois jeitos: Pedir ao celular (pelo vínculo de `remoto.js`, com chaves novas por ECDH, número de 6 algarismos conferido nos dois e sim no celular) ou colar o endereço com a senha das fichas. O vínculo sozinho não serve para segredo: no Wi-Fi vai sem cifra.
- Guardado em `anima.conectorCelular*` (fora da cópia). `cnChave()` devolve a do celular; a própria (`cnMinhaChave`) e tudo o que é do conector do computador ficam parados e voltam em Voltar ao conector deste computador.
- A trava fica em `cnPedir` (`cnCelPode`): o computador só lê `/cofre` e `/novas`, destrava, tranca e mexe em consulta com id `pc<marca>-<id>` (`cnIdLa`). Fichas, baralhos, agenda, padrão, funções, retrato, loja, senha e zerar são recusados antes da rede. Envio novo ao conector precisa respeitar `cnCel()`.
- Fila: `n:` entra nos dois e não sai; `x:` e `p:` só saem pelo aparelho dono da consulta. O celular precisa da mesma versão, senão tira da fila o que é do computador. Ficha criada ao buscar ganha id igual nos dois (`fcFichaNova`).
- Conector: `GET /api/cofre` devolve o `sal` (só para a senha digitada) e `listar_consultas` diz `mandada_de`. Versão não mudou.
- Teste: `node tarot-acessivel/ferramentas/testar_conector_celular.js [pasta]`. Não testado: Cloudflare, claude.ai, Ânima para Windows de verdade, vínculo real, aparelho, TalkBack e NVDA.
- **1.73 mandada compilar (28/12/2026), conector 1.9.0.**
- **Próximo Passo:** conferir no aparelho e no Windows; era: publicar o conector antes do app; subir para 1.73 com a linha em `novidades.txt` (a lista do diagnóstico já é a 1.73); atualizar celular e computador.

- API só de leitura no Worker da loja: `GET /api/ponte` e `/api/ponte/gestao/resumo` (`loja/ponte.mjs`; para a Muse: `loja/PONTE.md`). Só contagens e somas; de texto, só o nome dos serviços à venda. Desligada de fábrica.
- Chave própria (`ponte_…`): nasce no app, aparece uma vez, e a loja guarda só o resumo (`ponte`). Sem relação com cofre, conector do Claude nem chave do app. Cai ao revogar, ao tirar a loja do aparelho e ao ativar em outro.
- Permissão por área em `AREAS` (só `gestao`). 30 chamadas por minuto e 500 por dia. Registro (`ponteReg`): data, ação e resultado, 90 dias, repetição somada por hora.
- Teste: `node tarot-acessivel/ferramentas/testar_loja_ponte.js [pasta]`. Não testado: Cloudflare, a Muse, aparelho, TalkBack e NVDA.
- **1.72 mandada compilar (28/12/2026), conector 1.8.0.**
- **Próximo Passo:** conferir a 1.72 no aparelho; era: subir para 1.72 com a linha em `novidades.txt` (a lista do diagnóstico já é a 1.72) e publicar a loja antes do app. Fases 2 (apresentação) e 3 (pedidos, com novo aceite de privacidade) só com ordem.

- `web/loja-pedido.js` cuida do pedido: Jogar o padrão, mapa, sinastria e numerologia calculados ao abrir, Pedir o texto ao Claude, Buscar do Claude (o texto cai no campo vazio) e Conferir e publicar (diz o que vai e avisa se faltar imagem). Ficha e consulta se preenchem por trás (`ljGarantirConsulta`). Outros oráculos (I Ching, runas de mesa, método europeu) ainda abrem a consulta.
- Ao Claude vai `jogo` só nos pedidos em que se tocou em Pedir o texto: cartas, ou signos, casas, aspectos e números. Nunca data, hora, cidade nem nomes. O cálculo só vai de quem aceitou a privacidade 3 (`LJ_PRIVACIDADE_CALCULO`). O nascimento que a loja pôs na ficha (`nascLoja`) também não vai pelo envio de fichas.
- `rascunho_loja` usa as cartas do pedido, sem consulta. `publicar_resposta_loja` avisa que a roda do mapa não vai por lá.
- Telas: Loja e Claude sempre na inicial; `tela-claude` junta tudo do Claude; Perfil e Ajustes não repetem. Todos os botões de buscar se chamam Buscar do Claude (`FC_BUSCAR`).
- Cadastro: nome completo, data, hora opcional e cidade, cifrados em `paraDono` e `meu` (`seloCliente`); quem já tinha página completa em Minha conta (`POST /api/dados`). Quem atende cria a conta em `loja-cliente-novo`. Vai para a ficha sem passar por cima do que foi escrito. Se faltar algo no pedido, o cálculo usa o cadastro, e a tela diz.
- Privacidade 3: todo cliente aceita de novo ao abrir a página.
- Teste: `node tarot-acessivel/ferramentas/testar_loja_atender.js [pasta]`. Não testado: Cloudflare, claude.ai, Telegram, aparelho, TalkBack e NVDA.
- **Próximo Passo:** ao mandar compilar, subir a versão do app e a do conector, publicar loja, conector e app nesta ordem, e trocar em `.claude/skills/anima/SKILL.md` os nomes antigos dos botões e caminhos.

- Item `arquivo` com `foto: true` (`PUT /api/dono/arquivo/…?foto=1`, até 300 KB): não vence, entra na página e no livro. O selo leva título e nomes das cartas. A leitura é um texto com `de` = id da foto; o id sai do pedido e da tiragem (`ljIdFoto`), e a mesma não vai duas vezes. A foto vem de `desenharTiragem(h, true)`, sem o nome da ficha. Anotação nunca vai.
- App: Tiragens que vão junto, em `#lq-responder` (`web/loja.js`); fonte: o rascunho do Claude ou a consulta ligada ao pedido. `CFG.lojaSemFotos` desliga.
- Conector: `rascunho_loja` recebe `consulta_id` ou `tiragens`. `publicar_resposta_loja` (função `loja_publicar`, desligada de fábrica, só se liga no app e exige `loja`) publica em duas etapas, com o cofre aberto.
- Credencial: nasce no app (`anima.lojaClaudeCredencial`), a loja guarda só o resumo (`dono.credencial`) e o conector a guarda cifrada (`j:loja_publicar`). Só serve em `/api/claude/pedido/<6 letras>`: ver o necessário e publicar uma vez em pedido sem resposta (`doClaude`). Desligar, zerar, tirar a loja ou ativar noutro aparelho revoga. O conector chama a loja por `LOJA_SVC` (`conector/wrangler.toml`).
- Pelo conector vão as cartas soltas numa foto só, e a página as junta (`juntarCartas` em `cliente.js`).
- Publicar a loja antes do conector. Teste: `node tarot-acessivel/ferramentas/testar_loja_fotos.js [pasta]` (uns 3 min). Não testado: Cloudflare, claude.ai, Telegram, aparelho, TalkBack e NVDA.

- Função `loja_ajustes` (nasce desligada, só se liga no app). O app manda os ajustes a `PUT /api/loja/ajustes` cifrados, só as chaves de `LJ_REGRAS.paraClaude`: sem Pix, imagens, indicação, boas-vindas em créditos nem cliente.
- Ferramenta `editar_loja` (`conector/gerir.mjs`), ler e mudar, em duas etapas. O pedido vai por caminhos (`servicos/<id>/preco`); `GA_OPS['loja.mudar']` (`web/loja-claude.js`) lê a loja na hora, compara, confere e publica por `PUT /config`. Botão Buscar mudanças do Claude, em Loja.
- A conferência saiu de `loja/contas.mjs` para `LJ_REGRAS`, no fim de `web/loja-dados.js`: uma só para loja, app e conector. `loja/preparar.js` corta essa parte da página do cliente, na marca `// ==== REGRAS ====`.
- Loja fora do ar: a mudança espera no conector (`GaDepois`). Recusa da regra apaga o pedido e diz o motivo.
- Corrigido junto: desligar pela conversa e religar logo depois não mandava os dados de novo (valia também para os pedidos da loja).
- Teste: `node tarot-acessivel/ferramentas/testar_loja_editar.js [pasta]`. Não testado: Cloudflare, claude.ai, aparelho, TalkBack e NVDA.

- Boas-vindas (`saudacao`), textos curtos, explicações em Perguntas frequentes (`faq`, `LJ_FAQ`; `{prazo}`, `{validade}` e `{guardar}` saem dos ajustes). Aviso de gasto e de privacidade continua curto junto do botão; o texto inteiro da privacidade abre ali e em Regras.
- App: telas `loja-aparencia` (tema, cores, foto, capa, boas-vindas, prévia), `loja-faq` e `loja-avulso`; ícone por serviço em `loja-item`. Cores em `ljPaleta` (`web/loja-dados.js`): ajusta o destaque até 4,5 para 1.
- Imagens: o app reduz para WebP de até 300 KB, o servidor confere pelo conteúdo (sem SVG), guarda em `img:`/`imq:` e apaga a que ninguém usa. Prévia: `/previa` e `/previa-loja`, com código de 1 hora; nada é mandado.
- Quantidade à escolha (`avulso`): de 20 a 5000, R$ 1,00 por crédito, faixas de bônus. `ljAvulso` faz a conta na página e no servidor; o valor cobrado é sempre o do servidor. Aprovação igual à dos pacotes.
- Loja já configurada recebe tudo pelos padrões, sem perder textos nem preços.
- Teste: `node tarot-acessivel/ferramentas/testar_loja_aparencia.js [pasta]`. Não testado: Cloudflare, Telegram real, Pix no banco, aparelho, TalkBack e NVDA.

- Serviço `livro` (tipo `direto`), no lugar do PDF completo: 50 créditos, uma vez, com 10 de volta (`volta`, editável). Entregue na hora: `venderLivro` em `loja/loja.js`; `desfazerLivro` (app, na compra) devolve o preço e tira o crédito de volta.
- O PDF é montado no aparelho do cliente (`loja/paginas/livro.js`, com `web/pdf-base.js`), porque o servidor não lê as respostas. Texto de verdade, marcado (idioma, títulos, marcadores). Leva a pergunta e o que foi publicado, também antes da compra. Nunca contexto, nascimento, rascunho nem ficha.
- Arquivo entra só pelo nome. O PDF da consulta publicado pelo app vai com a versão escrita (item de texto com `de`): lê-se na página, entra no livro e fica depois que o PDF vence. PDF publicado antes da 1.67 não tem essa versão: publicar de novo resolve.
- Loja já configurada: `catalogoEmDia` (`contas.mjs`) troca o PDF pelo livro ao ler os ajustes; os outros preços não mudam, e o preço do PDF só fica se não era o de fábrica (30).
- Teste: `node tarot-acessivel/ferramentas/testar_loja_livro.js`. Não testado: Cloudflare, aparelho, TalkBack e NVDA no PDF.

- `web/loja-claude.js`: com a função `loja` ligada (Ajustes, Conector do Claude; nasce desligada, só se liga no app, exige senha do cofre), o app manda os pedidos sem resposta a `PUT /api/loja`, numa lista só (`j:loja`), cifrada pela senha. Vão: id curto, nome, serviço, pergunta ou anotação, datas e prazo. Não vão: contexto, nascimento, contato, pagamento, áudio. Respondido, recusado ou cancelado sai quando o app atualiza a loja; lista parada 30 dias some.
- Ferramentas `pedidos_loja` e `rascunho_loja` (`conector/gerir.mjs`). O rascunho fica só no aparelho (`anima.lojaClaudeRascunhos`), fora do rascunho da loja, porque publicar lá publica tudo. Quem atende revisa e publica.
- Privacidade da loja na versão 2 (`LJ_PRIVACIDADE`), que fala do Claude: todo cliente aceita de novo ao abrir a página, e o pedido de quem ainda não aceitou não vai para o conector. Quem está em Nunca mandar esta ficha também não.
- Página do cliente: Comprar créditos junto do saldo; com resposta nova, os pedidos vêm antes (só ao abrir, `loja.lidas`); esclarecimento só no botão da resposta; Minha conta recolhida; o link só entra na tela em Mostrar o meu link.
- Teste: `node tarot-acessivel/ferramentas/testar_loja_claude.js`. Não testado: Cloudflare, Telegram, aparelho, claude.ai, TalkBack e NVDA.

- `loja/`: Worker `anima-loja` separado do conector (uma loja só). `loja.js` (contas, pedidos, API do dono), `contas.mjs` (livro de lançamentos), `bot.mjs`, `bot-comandos.mjs`, `voz.mjs` (pergunta em áudio até 2 min), `mais.mjs` (férias, limite, fecho, boas-vindas, cupom, indicação, depoimento), `paginas/`. Fluxo `anima-loja.yml`, só pela main ou à mão.
- App: `web/loja.js` (telas `loja-*`), `web/loja-dados.js` (dados de fábrica, lidos também pelo servidor), `web/selo.js` (cifra), `web/pix.js`. Desligada de fábrica; `anima.loja*` fica fora da cópia.
- Perguntas pela página e nascimento só abrem no app. Voz e resposta pelo bot passam pelo Telegram. Depoimento fica sem cifra. Telegram é opcional para o cliente. Saldo mora no servidor.
- Quem tem o token do bot manda na loja: ativar de novo troca o aparelho. Pedido aberto feito para o aparelho antigo só abre no novo depois que a pessoa entrar na página.
- Testes: `testar_loja.js`, `testar_loja_pedidos.js`, `testar_loja_bot.js`, `testar_loja_app.js` (em `ferramentas/`). Não testado: Cloudflare, Telegram, banco, aparelho, TalkBack e NVDA.

- `conector/gerir.mjs`: editar, criar, juntar e apagar ficha; editar e apagar consulta ou resultado; acrescentar resultado; tiragens guardadas; baralhos; minhas tiragens; combos; materiais; cobranças; ajustes (`web/ajustes-dados.js`); como usar; fotos das cartas (`ver_cartas`, imagem com o nome em texto, até 4 por vez). São 48 funções em `web/funcoes-dados.js`.
- Toda mudança é um pedido cifrado (`p:`), com cofre aberto e duas chamadas (prévia e código). O app (`web/conector-gerir.js`) aplica em Buscar consultas do Claude: pergunta se o que está aqui é outro, e sempre para apagar, juntar e cobrar. Função desligada ou outro perfil: o pedido espera.
- Retrato do app (`o:<perfil>`): desligado de fábrica, cifrado, sem chave Pix, token, senhas nem quem está em Nunca mandar.
- Na ficha, Mais opções: Juntar com outra ficha.
- Fora do conector: pôr foto, fazer e mandar o PDF, áudio, chamada, Mercado Pago, chaves e senhas, cópia de segurança.
- A 1.63 ignora os pedidos: precisa da 1.64 no aparelho e do conector 1.4.0 publicado.
- Teste: `node tarot-acessivel/ferramentas/testar_conector_gerir.js`. Não testado na Cloudflare, no aparelho nem no claude.ai (nem se ele mostra a foto).

- Liga e desliga: Ajustes, Conector do Claude (`web/funcoes-dados.js`, uma lista para app e servidor). Desligada, o conector recusa (`FUNCAO_DA`); no chat, `listar_funcoes` e `mudar_funcoes`, este só com a senha.
- No servidor (`conector/conector.js`, `estatistica.js`, `calculos.js` com `web/mapa-ceu.js`): agenda, diário, significados, modelos, anotar, criar_fila, tirar_esclarecedora, comparar, estatística, preparar, datas, fecho do mês, céu do dia, luas, cartas irmãs.
- No app (`web/conector-mais.js`): agenda e datas, diário pessoal, meus significados, modelos, recado pronto (texto e áudio), livro em PDF, cópia cifrada. Agenda e diário vão cifrados e só com o envio marcado em Fichas e consultas no Claude; significados e modelos vão sem cifra.
- Só na skill `/anima`: pergunta melhor, estudo, frase de abertura, segunda leitura, redação do recado e dos resumos.
- Limites: lembrete não toca com o app fechado (faltaria alarme em Java); o áudio só sai no Android com o Kendra instalado, o conector não gera.
- Teste: `node tarot-acessivel/ferramentas/testar_conector_funcoes.js`. Não testado na Cloudflare, no aparelho nem no claude.ai.

- Cofre: senha criada no app, fichas e consultas cifradas (`web/cofre-cripto.js`, o mesmo código no servidor). Destravar por 30 minutos no app ou `destrancar` no chat; 3 erros bloqueiam; some com 30 dias sem uso; zerar pelo app ou `zerar_tudo`. Envio das fichas desligado de fábrica, por perfil. Com senha, a consulta mandada para revisar também vai cifrada.
- `criar_consulta` (sorteia ou aceita cartas já tiradas, apoio, cálculos) e `calcular` (mapa, sinastria, numerologia; `conector/calculos.js`, com as contas do app). O app busca em Consulentes ou na tela Fichas e consultas no Claude (`web/conector-fichas.js`), sem repetir e sem passar por cima do que foi escrito aqui; a roda do mapa é redesenhada no aparelho.
- Padrão de jogo no Claude: um só, em Perfil e ajustes; muda aqui ou por `mudar_padrao`. Skill `/anima` em `.claude/skills/anima`.
- Testes: `node tarot-acessivel/ferramentas/testar_conector_fichas.js`; depois de publicar, o fluxo roda `conector/conferir.mjs`. Não testado na Cloudflare, no celular nem no claude.ai. O app novo precisa do conector 1.2.0 publicado.
