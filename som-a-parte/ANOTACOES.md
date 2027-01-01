# Som à Parte: anotações

## Resumo
App pequeno em Java nativo. O trabalho pesado é do `Auxiliar`, aberto pelo Shizuku com `app_process` a partir do próprio APK (nada fica em `/data/local/tmp`).

## Como separa
- Técnica do SplitAudio (MIT): o usuário shell tem `MODIFY_AUDIO_ROUTING` e registra uma `AudioPolicy` com mixes `RENDER` e `RULE_MATCH_UID` para o alto-falante. O SplitAudio tem relatos de uso em aparelhos Poco e Redmi com Android 15 a 17; o Poco X7 Pro não está na lista deles.
- 20 uids por mix e 50 mixes por política; passando disso, outra política. Entram todos os uids de `pm list packages -U`, apps primeiro e sistema depois, menos os do Spotify (inclusive app duplicado) e o do Bluetooth (1002).
- App novo: o serviço avisa o auxiliar na hora, e ele confere a cada minuto. Entra numa política a mais, sem tirar as que já valem.
- Vale enquanto há caixa (A2DP ou LE Audio), mesmo com a música parada. Em ligação (modo 2 ou maior) a regra sai, senão a conversa iria para o viva-voz. Com o telefone só tocando, ela fica.
- Com fone com fio ligado ao mesmo tempo, os apps saem no alto-falante do celular.

## Como desfaz sozinho
- App fecha: o Shizuku mata o processo e a entrada do auxiliar se encerra. Shizuku cai: a entrada se encerra. App congelado: 60 segundos sem sinal. Auxiliar travado: a guarda interna o encerra em 60 segundos.
- Caixa sai: a regra é tirada em até 1 segundo; depois de 10 minutos sem caixa, tudo se encerra.
- O Android aceita mas não obedece: o sinal sai na caixa, e o app desfaz.

## Volume
Com a caixa ligada, os botões do aparelho mexem no volume dela. O do alto-falante é outro: o auxiliar lê e muda com `getDeviceVolume` e `setDeviceVolume`, canais música e acessibilidade. Ao separar, abaixo de 30 por cento sobe para 40.

## Fora de propósito
- Lista automática de playlists: exige Client ID, login e conta Premium do dono do cadastro.
- Criar Jam: o Spotify não tem API pública.
- Impedir que um vídeo pause o Spotify: só mudando um ajuste do sistema (multi audio focus), que ficaria ligado depois.
- Ligar sozinho quando a caixa conecta.
