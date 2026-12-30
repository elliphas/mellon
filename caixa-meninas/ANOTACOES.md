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
- **GitHub sem conta** aceita 60 perguntas por hora; cada abertura da tela usa 4, e o app guarda a resposta por 3 minutos. O aviso periódico não pergunta ao GitHub.
