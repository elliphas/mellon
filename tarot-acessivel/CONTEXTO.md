# Ânima (pasta `tarot-acessivel`) — contexto
- **O que faz:** tarot virtual: tiragens viram imagem alinhada para mandar ao consulente, baralhos próprios por foto, embaralhar sacudindo, link da mesa para o consulente.
- **Tecnologia:** página em `web/` lida como assets dentro de WebView; Java em `app/` (`br.tarotacessivel.app`); ponte `Ponte.java` com `@JavascriptInterface`.
- **Integra com:** servidor `mesa/` (Cloudflare Worker `anima-mesa`); Windows em `pc/` (Electron) e teste em `pc-tauri/`; Lançador a lista em Mais apps.
- **Arquivos principais:** `web/index.html`, `web/app.js`, `web/anima.js` (perfis de oraculista, abertura, aparência), `web/consulta.js`, `app/src/main/java/br/tarotacessivel/app/Ponte.java`, `Baralhos.java`, `Sacudir.java`.
- **Fluxos:** `tarot-acessivel-apk.yml` (item `tarot-acessivel-apk`), `anima-pc.yml`, `anima-mesa.yml`, `anima-pc-tauri.yml`.
- **Detalhe:** `ANOTACOES.md` (estado de hoje). Versões antigas em `HISTORICO.md`: leia só a seção (`grep -n '^## ' tarot-acessivel/HISTORICO.md`).
- **Planos e testes:** `PLANO.md` (fases dos oráculos); testes do motor do mapa: `node tarot-acessivel/ferramentas/testar_mapa.js` e `testar_sinastria.js`.

## Estado Atual
**Fichas, consultas, mapa e padrão de jogo pelo Claude (27/12/2026), conector 1.2.0, 1.62:**
- Cofre: senha criada no app, fichas e consultas cifradas (`web/cofre-cripto.js`, o mesmo código no servidor). Destravar por 30 minutos no app ou `destrancar` no chat; 3 erros bloqueiam; some com 30 dias sem uso; zerar pelo app ou `zerar_tudo`. Envio das fichas desligado de fábrica, por perfil. Com senha, a consulta mandada para revisar também vai cifrada.
- `criar_consulta` (sorteia ou aceita cartas já tiradas, apoio, cálculos) e `calcular` (mapa, sinastria, numerologia; `conector/calculos.js`, com as contas do app). O app busca em Consulentes ou na tela Fichas e consultas no Claude (`web/conector-fichas.js`), sem repetir e sem passar por cima do que foi escrito aqui; a roda do mapa é redesenhada no aparelho.
- Padrão de jogo no Claude: um só, em Perfil e ajustes; muda aqui ou por `mudar_padrao`. Skill `/anima` em `.claude/skills/anima`.
- Testes: `node tarot-acessivel/ferramentas/testar_conector_fichas.js`; depois de publicar, o fluxo roda `conector/conferir.mjs`. Não testado na Cloudflare, no celular nem no claude.ai. O app novo precisa do conector 1.2.0 publicado.

**Todos os oráculos no conector (27/12/2026), conector 1.1.0:** ferramenta `consultar_oraculo` (`conector/oraculos.js`; `preparar.js` junta os dados e sorteios de `web/`, e falha se mudarem de nome). Ficaram fora os cálculos sem sorteio, mapa e sinastria. Testado em Node; não testado pelo claude.ai.

**Servidor novo (27/12/2026):** conectores na conta Cloudflare própria, `valfenda-sam.workers.dev`. Não testado no aparelho.

**Trazido do repo antigo para o mellon (26/12/2026):** código da 1.58 e 1.59. No mellon a 1.58 publicada é só a 1.57 recompilada (teste de build); compilada aqui como 1.60, para passar a 1.59 do repo antigo.

**1.59 (26/12/2026), compilada e publicada no repo antigo; aqui saiu como 1.60:** Baralhos na tela inicial (`b-inicio-baralhos`), lista separada em Meus baralhos e Vêm com o app, e Deixar disponível no Claude direto na tela do baralho. Motivo: na 1.58, no aparelho, o botão não foi achado dentro do popup Ações do baralho; no Chromium com a página do APK ele aparece, causa não encontrada.

**1.58 (26/12/2026), baralho próprio no conector do Claude, não testada no aparelho:** em Ações do baralho, Deixar disponível no Claude manda nomes, descrições e fotos (700 px, só as novas ou mudadas) para o `anima-conector`; `listar_baralhos`, `sortear_cartas` e `criar_mesa` passam a aceitar o baralho. Fica no servidor até tirar pelo app, apagar o baralho ou trocar o endereço. Teste: `node tarot-acessivel/ferramentas/testar_conector_baralho.js`. Não testado na Cloudflare nem no celular.

**1.57 (26/12/2026), Conector do Claude, não testada no aparelho:** `conector/` (Worker `anima-conector`, MCP em `/mcp/<chave>`; fluxo `anima-conector.yml`) sorteia cartas, cria e apaga o link da mesa e lê e revisa consultas; `web/conector.js` tem o botão Revisar com o Claude na consulta e o ajuste Conector do Claude em Perfil e ajustes. A chave nasce no aparelho (fora da cópia); o conector é sem login, o endereço é o segredo. Testado aqui com `wrangler dev` (os dois servidores) e o app no navegador; não testado na Cloudflare, no celular nem no claude.ai.

**Próximo passo:** no Poco, instalar a 1.62, criar a senha, mandar uma ficha inventada, jogar com `/anima` e buscar a consulta. Depois: seção em Ajustes para ligar e desligar cada função do conector (regra: toda ideia aprovada ganha um liga e desliga ali; o chat pergunta o que está liberado; mudar pelo chat só com a senha).

**Ideias aprovadas para o conector (27/12/2026), ainda não feitas; cada uma com liga e desliga em Ajustes:** comparar com a última consulta; agenda e lembretes; recado pronto para mandar; diário pessoal; dicionário de significados de quem atende; ditado de anotação; estatística da ficha; fila de atendimentos; resumo antes do atendimento; céu do dia sobre o mapa; datas importantes; modelos de leitura; modo estudo; livro de leituras em PDF; recado em áudio com a voz Kendra; segunda leitura que aponta o que ficou de fora; carta esclarecedora na mesma consulta; calendário de luas; sugerir pergunta melhor antes de sortear; fecho do mês.
