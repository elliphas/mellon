# Poco de Bolso
- **O que faz:** o Poco Wifi no próprio celular, para TalkBack: atualiza os apps do repositório, instala APK, cuida de apps, erros, som, tela, arquivos, comandos e rotinas, com o Shizuku quando precisa do poder do adb. Tem conector do Claude (relatórios e comandos sugeridos).
- **Tecnologia:** Java nativo, uma Activity com pilha de páginas (`Tela.java`), sem serviço de acessibilidade de propósito (bancos). Pacote `br.pocodebolso.app`. Única biblioteca: Shizuku.
- **Arquivos** (`app/src/main/java/br/pocodebolso/app/`): `MainActivity` (início, Shizuku, modo banco), `Tela` e `Visual` (motor das telas), `Shell` (Shizuku), `Poder` (configurações, perfis, banco, TalkBack), `Leitores` (lê as respostas e julga comandos), `Mascara` (esconde dados pessoais), `Atualizador`, `Instalador`, `Apps`, `Erros`, `Celular`, `Arquivos`, `Rotinas`, `Claude`, `Autoteste`, `GuardaService`.
- **Servidor:** `conector/` (Worker `poco-de-bolso-conector`, uma caixa por chave, tudo some em 7 dias). O Andrew (PC) usa o mesmo conector e endereço: relatórios e sugestões têm `aparelho` (`celular`, o padrão, ou `pc`).
- **Fluxos:** `poco-de-bolso-apk.yml`, `poco-de-bolso-conector.yml`. **Testes:** `bash poco-de-bolso/testes/testar.sh`.

## Regras do app
- Nenhum comando do Claude roda sem o toque em Executar. Nada vai ao servidor sem prévia.
- `Leitores.perigo`: só passa sem aviso o que `soLe` reconhece como leitura. Comando novo que só lê entra lá, com teste.
- Apps em uso como leitor de tela, voz, teclado ou tela inicial nunca são parados, desligados ou desinstalados (`Apps.protegidos`).
- `GET /api/sugestoes` sem parâmetro devolve só as do celular: a 1.0.1 pede assim e não pode receber comando de PC. As do PC, só com `?aparelho=pc`.
- As versões são lidas pelo commit da main, nunca pelo endereço `main`, que o GitHub guarda por uns minutos.

## Estado Atual
**Servidor novo (27/12/2026):** conectores na conta Cloudflare própria, `valfenda-sam.workers.dev`. Não testado no aparelho.

**Autoteste da 1.0 no Poco (26/12/2026, Android 17):** 27 funcionam; o único "problema" era o próprio Autoteste lendo "No operations." no segundo plano. Consertado na 1.0.1, a primeira compilada no mellon. Não testado no aparelho: instalar, desinstalar, desligar app, limpar cache, modo banco, emprestar, guarda do TalkBack, perfis, blocos.

**1.0.2 (27/12/2026):** o app se chama Sam (pasta, pacote e endereços continuam poco-de-bolso). Não testado no aparelho.

**Conector 1.1.0 (27/12/2026):** separa celular e PC. Testado no Node, ainda não publicado. O app não mudou.

## Próximo Passo
Publicar o conector (vai para a main em `conector/`) e conferir no claude.ai que `sugerir_comando` tem o campo aparelho.
Instalar a 1.0.2, rodar o Autoteste e testar no celular o que o Autoteste não mexe.

> Trazido do repo antigo em 26/12/2026; aqui o app atualiza pelo `elliphas/mellon`.
