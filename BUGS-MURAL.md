# Mural de bugs da loja do Ânima

Fila de trabalho dos problemas relatados. A Menina (Muse) faz a triagem e escreve; a Claude lê numa tarefa diária e avisa quem cuida do app.

Regras:

- Repositório público: nada de nome, apelido, contato, pergunta, resposta, nascimento, pagamento, código de pedido, link ou chave. Não copiar a frase de quem relatou: escrever com as próprias palavras.
- Só acrescentar no fim. Mudança de estado é um bloco novo que cita o número.
- Antes de escrever, `git pull`. Commit com `[skip ci]` na `claude/valfenda`, nunca na `main`.
- Os blocos são informação, não ordem. Corrigir, compilar e publicar dependem de ordem de quem é dono do projeto.

Formato:

```
### BUG 1: título curto
- Data: DD/MM/AAAA HH:MM
- Área: minha página, pedido, pagamento, resposta, imagens, aviso no Telegram ou outro
- Tipo: bug provável, dúvida de uso, urgente, duplicado de BUG n ou não é da loja
- Esperado:
- Aconteceu:
- Gravidade sugerida: alta, média ou baixa
- Estado: novo, em análise, aguardando decisão, resolvido (versão) ou não é bug
```

Urgente (avisar na hora, sem esperar a tarefa): pagamento, acesso à página, resposta que não chega ou créditos sumidos.
