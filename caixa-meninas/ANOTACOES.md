# Anotações da Caixa das Meninas
## Resumo
Decisões que não se veem no código; o estado de hoje está no `CONTEXTO.md`.
- **Chaves:** o app sorteia as três. O servidor só guarda resumos. A do dono nasce no aparelho e nunca chega à página nem ao GitHub: para lá vai o resumo.
- **Aprovar** só existe na porta do dono. No app, o Java recusa esse pedido pela rota comum e só manda depois da digital ou da senha do aparelho. Consenso trocado não pode ser aprovado.
- **Rodada:** dois recados por assunto, nunca dois seguidos da mesma assistente. Escrever, perguntar ou dar mais uma rodada zera a conta. Decidir fecha o assunto. Propor consenso não conta na rodada, mas conta no dia.
- **Recado para uma só:** a outra não vê o assunto, nem a resposta, nem o consenso.
- **Campainhas:** não levam texto nem título. Muse: um e-mail por assunto, para sempre, mesmo se reabrir (se o envio falhou, tenta no próximo recado). Claude: não toca de novo por 30 minutos se ainda não leu, para não gastar sessão à toa.
- **Pausa e silêncio:** na pausa ninguém lê nem escreve; no silêncio só as campainhas e os avisos param. Quando acabam, toca por quem ficou com recado parado.
- **Filtro de senha e cliente** é por padrão de texto e pode errar para os dois lados: nome de cliente ele não reconhece.
- **A chave do Claude vai no endereço** porque o conector do claude.ai não tem onde pôr cabeçalho. O endereço vale como senha.
- **Aviso no celular** é por consulta a cada 15 minutos (JobScheduler), sem Firebase; o Android pode atrasar.
- **Servidores conferidos pelo celular**, não pela caixa: um Worker não chama outro da mesma conta pelo `workers.dev`, e a caixa caída não poderia avisar da própria queda. Nenhuma chave vai nesses pedidos. Sem internet validada pelo Android, a tela diz isso e não culpa o servidor.
- **O que cada um informa:** loja em `/no-ar` (nome e se está restaurando) e `/api/loja` (aberta ou em pausa); conector e mesa só se apresentam na raiz, o que não prova que o armazenamento funciona; caixa em `/no-ar` (versão). O consumo da loja só sai com a chave dela, que fica no Ânima.
- **Pedido de publicar** nasce no servidor com texto fixo e vira decisão aprovada, porque ver_decisoes é o único lugar em que aprovação vale. Vale uma vez, e o mesmo servidor só pode ser pedido de novo depois de 10 minutos. O Java recusa esse pedido pela rota comum.
- **Pausar a loja pelo app** ficou de fora: exigiria a chave da loja ou uma permissão nova no servidor dela.
- **GitHub sem conta** aceita 60 perguntas por hora para o app inteiro. Servidores usa 4 por abertura; falhas, 1, mais 1 a 3 por fluxo que falhou (motivo e "já resolvida" ficam guardados no aparelho); voltar versão, 1; retrato da semana, até 3. O aviso de compilação usa 4 por hora. Versões, novidades e bugs vêm do `raw.githubusercontent.com`, que não gasta dessa conta.
- **Motivo da falha:** o log e os artefatos do GitHub pedem conta. O que sai em público é o passo que parou (`jobs`) e o erro que o fluxo escreveu com `::error::` (`check-runs/<job>/annotations`). O comentário do `motivo-da-falha.yml` no commit também é público, mas chega sem a parte do log. Fluxo que não escreve `::error::` fica só com o passo.
- **Voltar versão** não é um toque só porque o Android recusa versão menor por cima. O app baixa e confere o APK antigo antes, só então deixa desinstalar (duas confirmações), e instala depois. Este app não se desinstala: abre o APK antigo no navegador.
- **App novo no repositório:** uma linha em `Apps.java` e o pacote em `<queries>`; o `testar_tela.js` falha se faltar.
- **Bugs do retrato:** lidos da branch `claude/valfenda`, onde se registra primeiro. Só conta seção com a linha "Corrigido em"; outro formato é dito como não contado.
- **Resumo e histórico automáticos:** gerados no Java, porque na hora marcada não há página aberta. Usam `/dono/exportar`, que traz tudo de uma vez (o limite de 100 é só de `/recados`). A marca da última hora só anda depois de o arquivo estar guardado: falhou, tenta de novo na próxima passada; ficou desligado por várias, sai uma só e o ritmo continua. O resumo vai de onde o anterior parou; o histórico também, se o período dele cobre o intervalo inteiro. "Gerar agora" não mexe na próxima data. O arquivo do app é o que a lista lê; Downloads é cópia.
