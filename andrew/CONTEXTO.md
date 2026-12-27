# Andrew — contexto
- **O que faz:** ajudante do PC (Windows, NVDA), no estilo do Poco Wifi: roda o comando copiado, vê espaço nos discos, move pasta com desfazer, limpeza, PC pesado, programas e downloads. Nome de O Homem Bicentenário.
- **Arquivo:** `andrew.cmd` (instalador + PowerShell depois de `#:PS`). Instala em `D:\Andrew`, atalho Ctrl+Alt+R.
- **Como funciona:** cada comando ou função é uma tarefa em `D:\Andrew\tarefas\<data>`, com um processo vigia próprio (`andrew.ps1 -Tarefa`), então a janela nunca trava.
- **Cuidados:** apagar pasta só com `cmd /c rmdir` (não segue junção); não mover pasta do Windows, de programa ou principal do usuário.

- **Claude:** botão Claude, com o mesmo conector e endereço do Poco de Bolso (`poco-de-bolso/conector/`). Endereço em `claude-endereco.txt`, cifrado com DPAPI; `Ler-Copiado` nunca mostra esse endereço como comando. O Andrew pede `?aparelho=pc` e só aceita sugestão marcada `pc`.
- **Regras do Claude:** nada sai sem prévia (`Mandar-Relatorio`, máscara em `Esconder`); nada roda sem confirmação (`Ver-Sugestao`). `So-Le` é lista do que pode: comando novo que só lê entra lá, com teste.
- **Testes:** `PWSH=<caminho> bash andrew/testes/testar.sh` (lógica e conversa com o conector, sem janelas).

## Estado Atual
**Servidor novo (27/12/2026):** conectores na conta Cloudflare própria, `valfenda-sam.workers.dev`. Não testado no aparelho.

Seção Claude feita em 27/12/2026: configurar, sugestões, responder, mandar relatório. Lógica testada no Linux; janelas, NVDA, DPAPI e PowerShell 5.1 não testados. Consertadas as perguntas de apagar favorito, mover e desinstalar, que saíam sem o nome.

Primeira versão (25/12/2026). No Windows: instalou, abriu e "Espaço nos discos" trouxe os discos e as pastas do usuário; as partes de C:\ e D:\ também apareceram (26/12/2026). O resto não foi testado. "PC pesado" e "Programas, ver instalados" funcionaram; acentos quebrados e tabela do winget corrigidos (sem teste).

## Próximo Passo
Publicar primeiro o conector, depois o Andrew. No PC: atualizar, colar o endereço, mandar um relatório e executar uma sugestão com o NVDA.
Instalar no PC, abrir com o NVDA e testar tarefa longa, Tarefas e mover uma pasta pequena.
