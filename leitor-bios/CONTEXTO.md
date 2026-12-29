# Leitor de BIOS

App Android (Java nativo, CameraX e ML Kit embutido) que lê a tela da BIOS pela câmera e fala a linha destacada e só o que muda. Sem permissão de internet, sem atualização própria: o botão da tela inicial abre o link do APK no navegador.
Calibrado de fábrica pelas telas do guia oficial da BIOS da A320MH. PC alvo: A320MH 2.0, BIOS AMI 5.17 de 04/05/2022 (como o Windows mostrou), monitor 1920x1080.

## Arquivos (`app/src/main/java/br/leitorbios/app/`)
- Regras sem Android, testadas no PC: `Quadro` (pontos da imagem), `Mapa` (foto para tela e volta), `Perfil` (calibração e medidas de fábrica), `Dicionario`, `Analise` (acha tela, aba, faixa destacada, valor, ajuda, pergunta), `Leitura`, `Acompanha` (o que mudou), `Enquadrar` e `Guia` (dicas), `Aprender` (calibrar), `Frases`, `Relatorio`.
- Imagem: `FonteImagem` (interface; a placa de captura HDMI entra aqui), `FonteCamera`, `Ocr`, `Motor`, `Captador`.
- Telas: `MainActivity`, `LeituraActivity`, `CalibrarActivity`, `EnsinarActivity`, `GuardadasActivity`, `AjustesActivity`, `AjudaActivity`; comuns em `TelaBase`, `Visual`, `Fala`, `Guardar`, `Ajustes`.
- `assets/dicionario.txt` (nomes, tradução, caminho) e `assets/ajuda.txt`.
- Testes: `bash leitor-bios/testes/testar.sh` (uns 40 s). Fluxo: `leitor-bios-apk.yml`.

## Estado Atual
Versão 0.1 escrita, nunca compilada pelo Gradle nem instalada. Passaram aqui: regras puras com telas sintéticas, recursos e manifesto (aapt2) e Java (javac, com moldes do ML Kit). À parte, com as 33 telas do guia oficial e palavras postas à mão: aba certa em todas e linha destacada certa nas que têm destaque.
Não testado: reconhecimento de texto de verdade, câmera, fala, telas do app e a BIOS real.

## Próximo Passo
Compilar quando houver ordem, instalar, usar Ensinar telas na BIOS real e ajustar `Perfil` e `dicionario.txt` com o que vier. Conferir na BIOS real: nome da aba O.N.E, lista de valores aberta, pergunta de salvar e tecla do menu de inicialização.
