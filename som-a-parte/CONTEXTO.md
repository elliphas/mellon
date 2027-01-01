# Som à Parte
- **O que faz:** com uma caixa Bluetooth conectada, só o Spotify sai nela; TalkBack e o resto ficam no alto-falante do celular. Também guarda playlists por link, entra em Jam e controla a música.
- **Tecnologia:** Java nativo, pacote `br.somaparte.app`, Android 12 ou mais novo. Única biblioteca: Shizuku (oficial ou Shizuku-Next, mesmo pacote).
- **Arquivos** (`app/src/main/java/br/somaparte/app/`): `Auxiliar` (processo do shell que registra a política de som), `SomService` (abre e vigia o auxiliar, notificação, estado), `Regras` (decisões sem Android: uids, volume, links), `Sinal` (duas notas que provam por onde o som sai), `Spotify`, `Bloco` (Configurações rápidas), `Ouvido` (acesso opcional), `MainActivity`, `Tela` e `Visual` (telas), `Shell`, `Dados`, `Atualizar`.
- **Fluxo:** `som-a-parte-apk.yml`, item `som-a-parte-apk`, `downloads/som-a-parte.apk`. **Testes:** `bash som-a-parte/testes/testar.sh`.

## Regras do app
- O leitor de tela nunca pode ficar mudo: toda falha termina com o auxiliar morto, e o Android apaga a regra junto com ele. Não trocar isso por algo que sobreviva ao processo (arquivo, ajuste do sistema).
- Dizer "funcionou" só depois do sinal conferido por `getRoutedDevice`. Sem resposta do Android, dizer que não deu para conferir.
- Crédito e licença do SplitAudio ficam em `Auxiliar.java`, na Ajuda e em `LICENCA-splitaudio.txt`.

## Estado Atual
**0.1 (01/01/2027):** primeira versão, criada e com ordem da pessoa dona para compilar. Testado no PC: lógica, compilação, telas e o serviço com auxiliar de mentira (ligar, ligação, sem caixa, desfazer, queda). **Não testado em aparelho:** a separação de verdade no MediaTek com HyperOS 3, volume do alto-falante, bloco, `playFromUri` do Spotify, links de Jam e a atualização pelo app.

## Próximo Passo
Instalar, conectar a caixa, pôr uma música e tocar em Testar; mandar o diagnóstico se não funcionar.
