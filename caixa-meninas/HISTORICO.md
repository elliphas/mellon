# Histórico de caixa-meninas

## Arquivado do CONTEXTO.md em 2026-12-31

Código da versão 0.1 mais o gerenciador dos servidores, ainda sem número novo de versão. Testes do servidor, da tela e da leitura das respostas passam; o Java e os recursos compilam com o `android.jar`. O Gradle com o nome vindo de `nome.js` não rodou.

Não testado: Cloudflare de verdade, GitHub de verdade, rotina da Anthropic, Email Routing, conector no claude.ai, Muse, e o app no celular (TalkBack, digital, vozes, ditado, bloco, widget, avisos, barras).

## Arquivado do CONTEXTO.md em 2026-12-31

**Versão 0.2 mandada compilar (31/12/2026):** app chama Valfenda (provisório), com a tela Servidores. Servidor da caixa ainda não publicado; app não testado no celular.

## Arquivado do CONTEXTO.md em 2026-12-31

**Servidor publicado (31/12/2026):** https://caixa-meninas.valfenda-sam.workers.dev no ar (0.2.0), segredo `CAIXA_RESUMO_DONO` criado; chaves inventadas são recusadas. Falta testar no app e criar as chaves de Claude e Muse; campainhas não configuradas. A primeira publicação falhou na conferência com 404 (endereço novo ainda propagando) e a repetição passou.

## Arquivado do CONTEXTO.md em 2026-12-31

**Versão 0.3 mandada compilar (30/12/2026):** tela Vozes com escolha do motor (para usar o Kendra) e erro falado quando o motor recusa o texto. Antes o app só usava o motor do sistema. Relato "as vozes não tocaram": não reproduzido; não testado no celular. Campainha do Claude funcionando; a da Muse (e-mail) falta configurar.

## Arquivado do CONTEXTO.md em 2026-12-31

**Campainhas publicadas (30/12/2026):** a do Claude testada e funcionando; a da Muse (e-mail) publicada sem aviso de segredo faltando, ainda não testada. O remetente tem padrão no fluxo.

## Arquivado do CONTEXTO.md em 2026-12-31

**Oito funções novas para a 0.4, só em código (31/12/2026):** Central dos apps, testar campainha, compilações que falharam (tela e aviso), caderno de ideias, Meu dia, voltar versão, enviar erro pelo Compartilhar e retrato da semana. Novidades já escritas; o número da versão ainda é 0.3 (quem sobe é o `nova-versao.sh`). **O servidor precisa ser publicado de novo** (0.3.0): sem isso, só o teste da campainha não funciona, e a tela diz isso.

## Arquivado do CONTEXTO.md em 2026-12-31 (0.4 a 0.8)

**Atualização que não instalava e teste da Muse, para a 0.8, só em código (31/12/2026):** relato: baixava, o Play Protect verificava e não instalava.
- Certo, no código da 0.7: sem resposta do Android nada era dito; a confirmação barrada em segundo plano não dá erro; instalando sem perguntar, o app sumia e, ao abrir, não dizia se atualizou (`acabouDeAtualizar` nunca era chamado). Assinatura, versionCode, recebedor e PendingIntent estão certos.
- Hipóteses, sem prova: janela do HyperOS fechada ou engolida depois do Play Protect; sessão velha presa; regra do Google de desenvolvedor registrado, no Brasil desde 30/09/2026.
- Agora: relógio (`PlanoFila.vigia`), pergunta sempre visível para este app, motivo falado, tela Instalar com três caminhos (`ApkBaixado.java` entrega o APK ao instalador do sistema) e o resultado contado ao abrir. Com o Shizuku pronto, Atualizar também passa por ele.
- Muse: sem e-mail montado, o app diz que ela confere a caixa sozinha, e o teste manda um recado e diz quando ela leu. O servidor não mudou.
- Testes: servidor, tela, regras e acessibilidade passam; o Java compila. Não testado: nada disto no celular. **Para sair da versão atual, instalar a 0.8 pelo navegador.** O número da versão ainda é 0.7.
**Versão 0.7 mandada compilar (31/12/2026):** fila de atualização com Shizuku. Não testada no celular.
**Fila de atualização com Shizuku, para a 0.7, só em código (31/12/2026):** Central dos apps, Atualizar vários de uma vez. Marcar um a um ou todos os com atualização; instala um após o outro, com cancelar e resumo no fim (guardado, porque este app fecha ao se atualizar e fica por último).
- Com o Shizuku pronto, sem confirmação: só com pacote, assinatura, versão maior e SHA-256 publicado conferidos; app novo precisa ter a assinatura deste app, senão vai pelo Android. O APK vai ao `pm install` pela entrada padrão. Sem Shizuku, ou se o HyperOS barrar, vale o instalador comum.
- Testes: tela, regras da fila e acessibilidade passam; o Java compila com a biblioteca do Shizuku. Não testado: o APK montado pelo Gradle e, no celular, o Shizuku, a permissão, o HyperOS e este app se atualizando. O número da versão ainda é 0.6.
**Versão 0.6 mandada compilar e servidor 0.4.0 mandado publicar (31/12/2026):** trava "Muse pode pedir compilação". Não testada no celular nem com a Muse real.
**Trava "Muse pode pedir compilação", para a 0.6, só em código (31/12/2026):** Início ou Mais. Desligada de fábrica. A pessoa escolhe 15 minutos, 1 hora, 4 horas ou outro tempo até 24 horas, cria uma senha, confirma com a digital e pode limitar a uma compilação. O servidor confere prazo e senha, tranca com 3 erros, com a pausa geral ou com troca de chave, e avisa a pessoa de cada uso e erro com autor `caixa`. **O servidor precisa ser publicado de novo** (0.4.0): sem isso, a tela diz que ele é o antigo. O número da versão do app ainda é 0.5.
- Testes: servidor, tela e acessibilidade passam; o Java compila. Não testado: a janela da senha com TalkBack e a digital no celular, o tempo da conta da senha na Cloudflare e a Muse de verdade chamando a ferramenta.
**Versão 0.5 mandada compilar (31/12/2026):** resumo e histórico periódicos e modo híbrido com cofre. Nada testado no celular nem com chave real da Cloudflare. A campainha foi autorizada pela pessoa dona a atender Compilar, Testar e Cópia (31/12/2026), só com autor dono e tipo rotina.
**Modo híbrido com cofre, para a 0.5, só em código (31/12/2026):** Mais, Cofre e nuvem: diagnóstico geral, DNS em linguagem simples, conserto do e-mail do domínio, erros e uso, voltar versão de servidor, limpar cache e ajuda para criar a chave. Mais, Pedidos grandes: compilar, testar e cópia de segurança, pela caixa. O servidor não mudou.
- Permissões da chave: Account Workers Scripts Edit, Account Analytics Read; Zone Zone Read, DNS Edit, Zone Settings Edit, Cache Purge Purge (opcional).
- Não deu: modo manutenção (exigiria trocar o código no ar; a tela explica); texto de cada erro, leituras e gravações do banco e tempo de processamento (a tela diz).
- Testes: cofre, API simulada, tela, servidor e acessibilidade passam; o Java compila. Não testado: chave de verdade na Cloudflare e, no celular, as janelas de senha com TalkBack, digital, Keystore e tempo para destrancar.
**Campainha da Muse por e-mail desligada (31/12/2026):** ela confere a caixa por script, de minuto em minuto (testado: respondeu em 86 s). Resumo e histórico periódicos prontos em código, sem compilar.
**Resumo e histórico gerados sozinhos, para a 0.5, só em código (31/12/2026):** Mais, Resumo e histórico. Desligados até ligar; padrão de 7 dias para o resumo e de 30 em 30 dias, cobrindo 30, para o histórico. Ajustes: intervalo, período, dia da semana e hora. Gerar agora, ouvir, compartilhar, apagar e ver os anteriores. Novidade já na primeira linha; o número da versão ainda é 0.4. O servidor não mudou.
- Limites: a hora tem uns 15 minutos de folga e o Android pode atrasar mais; se faltou recado porque a caixa já apagou (guarda 3000), o texto diz. Texto maior que 50 mil letras é compartilhado como arquivo.
- Testes: texto, datas, tela, servidor e acessibilidade passam; o Java compila. Não testado no celular: a entrega na hora marcada, depois de reiniciar, a notificação, a cópia em Downloads e o Compartilhar.
**Versão 0.4 mandada compilar (31/12/2026)** com as oito funções novas, e servidor 0.3.0 mandado publicar. Nada testado no celular.
- Limites: do GitHub sem conta sai o passo e o erro escrito pelo fluxo, não o log. Voltar versão apaga os dados do app. Meu dia não sabe dos pedidos da loja: pede a contagem a Claude.
- Testes: servidor, tela e acessibilidade passam; Java e recursos compilam. Não testado no celular: instalar, desinstalar e voltar versão, Compartilhar, aviso de falha, e as leituras do GitHub feitas pelo Java.

- Servidores: no ar ou motivo, tempo, versão (só a caixa informa a dela), última publicação pelo GitHub, espaço da caixa, endereços editáveis e aviso ao cair e ao voltar.
- Pedir para publicar: digital, recado e decisão já aprovada para o Claude, e a campainha. A tela só fala em publicado quando o GitHub mostra.
- Pausar a loja: só no Ânima, explicado na tela. A caixa pausa pelo app. Conector e mesa não têm pausa.
- Rotinas saiu da barra de baixo: está em Início e em Mais.

## Arquivado do CONTEXTO.md em 2026-12-31

**Cofre de senhas, para a próxima versão, só em código (31/12/2026):** Mais, Cofre de senhas. Tela do Android à parte (`Senhas.java`), com guardar, buscar, editar, apagar, copiar, ouvir e mostrar. Abre só com biometria forte, sem PIN. Cópia em arquivo cifrado com código de 8 palavras, e restauração, inclusive depois de as digitais mudarem. Na Liberação da Muse, Sortear senha.

## Arquivado do CONTEXTO.md em 2026-12-31

**Alcance da liberação e senha mestra, para a 0.8, só em código (31/12/2026):** na Liberação da Muse, a pessoa escolhe Só compilar, Consertar e compilar ou Procuração completa; mesma senha e digital. Não há mais chave separada da procuração. Decisão crítica só é aprovada com a senha mestra e a digital. **Falta publicar o servidor (0.6.0), pôr na rotina os dois trechos acima, lançar a 0.8 e criar a senha mestra no app.** App antigo com servidor novo só libera compilar e não aprova decisão crítica.

## Arquivado do CONTEXTO.md em 2026-12-31

**Versão 0.8 mandada compilar, servidor 0.6.0 mandado publicar e trechos aplicados na rotina (31/12/2026),** por ordem da pessoa dona: liberação com alcance, procuração, senha mestra e correção do atualizador. Nada testado no celular.

## Arquivado do CONTEXTO.md em 2027-01-01

**Modo deus, para a próxima versão, só em código (31/12/2026):** Mais, Modo deus. Funções de programador fechadas de fábrica; abrem com a senha mestra e a digital e ficam abertas até fechar, com um toque. Início avisa uma vez, a quem já usava, para onde foram. **Falta publicar o servidor (0.7.0).** Com o 0.6.0 no ar, o app também abre: confere a senha trocando-a por ela mesma, e nos recados isso aparece como troca.
