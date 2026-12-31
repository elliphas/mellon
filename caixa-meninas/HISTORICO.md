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
