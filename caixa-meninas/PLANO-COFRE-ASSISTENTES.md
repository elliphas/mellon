# Plano: cofre que as assistentes usam com autorização

Só plano (02/01/2027). Nada foi implementado. Ler e decidir depois.

## Objetivo
As assistentes usam um dado seu sem você parar tudo, pelo tempo que você marcar, sem o resto do cofre sair do celular.

## A verdade primeiro
Para funcionar com o celular desligado, o servidor precisa conseguir abrir o item durante o prazo. Não existe automático, por muito tempo e impossível de ver. Quanto maior o prazo, maior a janela.

## Três níveis, escolhidos item a item
- Leve (Pix, endereço, dados do MEI): pode sair, até 30 dias.
- Usado sem mostrar (chave de serviço, token): o servidor usa por você; a assistente nunca vê. Sem prazo, com revogação.
- Grave (banco, cartão, gov.br, e-mail principal, documentos, senha mestra): nunca sai do celular.

Item novo nasce como grave. "Ligar tudo" não existe.

## Como funciona
1. No Aldrava, em Cofre, você marca o item, o nível, qual assistente e o prazo, e confirma com a digital.
2. O celular manda só esse item, cifrado, com uma chave daquele prazo.
3. A assistente pede pelo nome do item. O servidor confere assistente, prazo e limite por dia.
4. De preferência o servidor age (faz a chamada, entrega direto); mostrar o dado é a última opção e é avisado na hora de marcar.
5. Cada uso fica no registro, sem o conteúdo.
6. Desligar agora apaga do servidor. Vencido o prazo, apaga sozinho.

## O que já existe e se reaproveita
- Minhas senhas (cofre local, digital, cópia com 8 palavras).
- Liberação com prazo e Trancar agora.
- Pix automático do Ânima (travas, limite, registro sem a chave).

## O que não dá para garantir
- Dado mostrado a uma assistente passa pela empresa dela.
- Apagar no servidor não apaga o que já foi lido.
- Um pedido enganado (recado ou mensagem maliciosa) pode tentar usar o item: por isso o limite por dia e o "usar sem mostrar".

## Etapas, se você quiser
1. Marcar itens como leves, com prazo, registro e Desligar agora.
2. "Usar sem mostrar", começando por um único serviço que você use de verdade.
3. Campo de segredo longo (chaves grandes), só no celular.

## Perguntas para você
1. Quais três coisas você poria lá hoje?
2. Quais serviços têm chave que vale "usar sem mostrar"?
3. Prazo padrão: 1 dia ou 7 dias?
