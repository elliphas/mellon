# Ponte com a Muse: API de leitura da loja do Ânima

Documentação para a Muse. Versão 1, fase 1: só leitura de números somados da loja. Nada aqui é dado real: os exemplos são inventados.

## Endereço base

`https://anima-loja.valfenda-sam.workers.dev`

Só HTTPS e só `GET`. As respostas são JSON em UTF-8.

## Autenticação

Quem atende cria a chave no Ânima, em Loja, Ajustes da loja, Ponte com a Muse, e a cola na tela segura de credenciais da Muse. A chave vai em todo pedido, neste cabeçalho:

```
Authorization: Bearer SUA_CHAVE
```

- Nunca ponha a chave no endereço, numa mensagem, num arquivo nem num registro. No endereço ela não vale.
- Se a chave aparecer na conversa, avise para trocar no Ânima. Não use nem repita a chave.
- A chave pode ser trocada, desligada ou revogada a qualquer hora, sem aviso.
- Ela só serve para as rotas daqui. Não abre o conector do Claude, o aplicativo nem a página de clientes.

## Rotas

### GET /api/ponte

Diz o que a chave pode fazer agora. Serve para testar a ligação.

```
curl -H "Authorization: Bearer SUA_CHAVE" https://anima-loja.valfenda-sam.workers.dev/api/ponte
```

```json
{
  "versao": 1,
  "areas": ["gestao"],
  "rotas": ["/api/ponte/gestao/resumo"],
  "limites": { "por_minuto": 30, "por_dia": 500 }
}
```

### GET /api/ponte/gestao/resumo

Os números da loja, contados na hora. Pede a área `gestao`. Não aceita nada no endereço.

```json
{
  "area": "gestao",
  "gerado_em": "2027-01-15T13:00:00.000Z",
  "fuso": "America/Sao_Paulo",
  "loja": { "situacao": "aberta", "volta_em": null },
  "pedidos": {
    "sem_resposta": 4,
    "prazos": { "vencidos": 1, "vencem_em_24h": 1, "vencem_em_72h": 2 },
    "por_estado": { "novo": 3, "aceito": 1, "publicado": 12, "recusado": 1, "cancelado": 2, "desfeito": 0 },
    "por_servico": [
      { "servico": "Serviço de exemplo", "sem_resposta": 3, "total": 14 },
      { "servico": "Serviços que não estão à venda", "sem_resposta": 1, "total": 5 }
    ]
  },
  "mes": {
    "mes": "2027-01",
    "vendas": 6,
    "entrou_em_centavos": 24000,
    "creditos_vendidos": 260,
    "pedidos_respondidos": 5,
    "creditos_entregues": 150
  },
  "creditos_por_entregar": { "livres": 310, "reservados": 90 },
  "alertas": { "pagamentos_para_conferir": 2, "pagamentos_para_conferir_ha_mais_de_24h": 1 }
}
```

O que cada campo quer dizer:

- `gerado_em`: em UTC. O mês (`mes.mes`) e a data de `volta_em` seguem o `fuso`.
- `loja.situacao`: `aberta`, `pausada` (ninguém compra nem pede) ou `incompleta` (falta a chave Pix, e a loja não abre). `volta_em`: a data em que a pausa acaba, ou `null`.
- `pedidos.sem_resposta`: os pedidos em `novo` ou `aceito`.
- `pedidos.prazos`: só dos pedidos sem resposta. `vencem_em_72h` inclui os de 24 horas. `vencidos` fica à parte.
- `pedidos.por_estado` e `total`: tudo o que ainda está guardado na loja, não só o mês. `publicado` é respondido, `cancelado` é a desistência de quem pediu e `desfeito` é a compra de livro desfeita.
- `pedidos.por_servico`: um item para cada serviço à venda. Os outros vão somados em `Serviços que não estão à venda`.
- `mes`: do dia 1 até agora. Dinheiro sempre em centavos: `24000` é R$ 240,00. Só conta venda aprovada e não devolvida. `creditos_entregues` são os dos pedidos respondidos.
- `creditos_por_entregar`: `livres` estão no saldo das pessoas; `reservados` estão em pedidos sem resposta.
- `alertas.pagamentos_para_conferir`: compras em que a pessoa disse que pagou, ainda sem conferência no banco. Só quem atende confere e aprova, no Ânima.

## O que nunca vem

Nome, contato, nascimento, pergunta, resposta, texto, áudio, ficha, código de cliente, de pedido ou de compra, e o pagamento de cada pessoa. Não há rota para pedir isso. Em mês de uma venda só, o total é o valor dela: não tente descobrir de quem é.

## Erros

O corpo traz sempre `{ "erro": "texto" }`.

- 400: veio algo no endereço, depois de `?`.
- 401 `Acesso recusado.`: chave errada, trocada ou revogada, ou ponte desligada. A resposta é a mesma em todos os casos. Não insista: diga para conferir em Ponte com a Muse, no Ânima.
- 403: a área não está liberada para esta chave, ou o pedido saiu de uma página de outro site. Chame de servidor, não do navegador.
- 404: a rota não existe.
- 405: só `GET`.
- 429: passou do limite. Por minuto, espere um minuto. Por dia, volte no dia seguinte, no `fuso`.
- 500 ou 503: a loja falhou. Espere um minuto e tente uma vez.

## Limites

30 chamadas por minuto e 500 por dia. Um resumo por conversa costuma bastar.

## Registro

Cada chamada vira uma linha que só quem atende vê, no Ânima: data, ação e resultado. O que foi lido não é guardado.

## Áreas que ainda não existem

`apresentacao` e `pedidos` são planos. As rotas delas respondem 404, e a chave de hoje não ganha essas áreas sozinha.
