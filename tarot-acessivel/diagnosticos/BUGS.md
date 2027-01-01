# Bugs do Ânima

Um bug por seção. Campos: descrição, versão em que apareceu, versão em que foi corrigido, versões em que voltou.
O relatório de cada versão fica em `diagnosticos/<versão>.md`.

## Envio parcial da resposta pode ficar incompleto sem nova tentativa
- **Descrição:** Em `web/loja-pedido.js:84-90`, `lpFoi` considera o cálculo enviado se qualquer item de mapa, capa ou cálculo já estiver no pedido. Se a primeira imagem entrar e a segunda imagem ou o texto falhar, a tela passa a dizer que o cálculo já está na resposta e não tenta de novo o que faltou. O mesmo risco aparece em `web/loja.js:247-253` e `web/loja.js:282-286`: se a foto da tiragem entrar e a leitura falhar, `ljFaltam` tira a tiragem da lista por causa do item da foto. Em `web/loja-pedido.js:93-97`, se o texto do cálculo já estiver igual na consulta, `lpNaConsulta` volta antes de garantir as imagens, então uma falha anterior ao guardar as imagens também não é refeita.
- **Apareceu em:** 1.70 (relatado em 2026-12-27)
- **Corrigido em:** 1.71 (no código, ainda não compilada)
- **Voltou em:** —

## Cadastro criado por quem atende aceita data futura e informa o estado errado
- **Descrição:** Em `web/loja.js:304-309`, a criação da página usa `clData`, que aceita data de nascimento futura, e guarda nascimento parcial só com hora ou cidade. Depois, em `loja/paginas/cliente.js:40-47`, a página diz que o cadastro está completo só porque há data, mesmo sem cidade; sem data, diz que faltam data e cidade mesmo se a cidade já estiver guardada. `porNascimento` também não completa um campo isolado quando o nome ou a data já veio preenchido no formulário do pedido.
- **Apareceu em:** 1.70 (relatado em 2026-12-27)
- **Corrigido em:** 1.71 (no código, ainda não compilada)
- **Voltou em:** —

## Novidade da 1.70 duplicada
- **Descrição:** Em `novidades.txt:1-2`, a mesma novidade da 1.70 aparece duas vezes seguidas.
- **Apareceu em:** 1.70 (relatado em 2026-12-27)
- **Corrigido em:** 1.71 (no código, ainda não compilada)
- **Voltou em:** —

## Skill do Ânima ainda aponta caminhos antigos das telas
- **Descrição:** Em `.claude/skills/anima/SKILL.md:29`, `.claude/skills/anima/SKILL.md:76`, `.claude/skills/anima/SKILL.md:80`, `.claude/skills/anima/SKILL.md:86` e `.claude/skills/anima/SKILL.md:107`, a skill ainda manda para Ajustes, Conector do Claude, e para Perfil e ajustes, Fichas e consultas no Claude. Na 1.70, isso fica em Claude, na tela inicial, em O que o Claude pode fazer e em Fichas e consultas. Em `.claude/skills/anima/SKILL.md:89`, a frase sobre Buscar do Claude também ficou repetida.
- **Apareceu em:** 1.70 (relatado em 2026-12-27)
- **Corrigido em:** 1.71 (no código, ainda não compilada)
- **Voltou em:** —

## Zip de mesa radiônica com foto não importa
- **Descrição:** Zip de mesa radiônica com foto não importa: arquivo JSON com mais de 1 MB. Corrigir.
- **Apareceu em:** 1.85 (relatado em 2026-12-31)
- **Corrigido em:** 1.86
- **Voltou em:** —

## Ao voltar para a tela anterior, o TalkBack ainda fala o status da tela que saiu
- **Descrição:** Ao voltar para a tela anterior, o TalkBack ainda fala o status da tela que saiu e, em alguns casos, seleção removida
- **Apareceu em:** 1.88 (relatado em 2027-01-01)
- **Corrigido em:** 1.89 (em código; a fala do TalkBack falta confirmar no aparelho)
- **Voltou em:** —
