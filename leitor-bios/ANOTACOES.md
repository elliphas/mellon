# Anotações

## Resumo
O app acha a tela pelas palavras fixas da BIOS (abas, teclas, CPU, DRAM, TEMP), endireita a foto por conta e mede a cor de cada altura da coluna das opções. A faixa mais clara é a destacada. Sem faixa clara, ou com duas, fala que não tem certeza.

## Fontes
- Guia oficial da BIOS da A320MH, 11/03/2019, com 33 telas: https://www.biostar.com.tw/upload/Manual/A320MH_BIOS_190311.pdf
- Manual da A320MH 2.0, 26/01/2021 (Delete entra na BIOS, F12 atualiza a BIOS, Save Changes and Reset): https://biostar-usa.com/upload/Manual/A320MH%202.0_210126(EN+RU+KR+TC).pdf
- Placa parecida mais nova, B550MH, com fotos da BIOS: https://www.thefpsreview.com/2020/10/08/biostar-b550mh-motherboard-review/2 (fala em AMD CBS e numa aba Tweaker).
- ML Kit, texto: https://developers.google.com/ml-kit/vision/text-recognition/v2/android
Nenhuma imagem de terceiros entrou no repositório.

## Telas achadas no guia
Main; Advanced e os submenus Trusted Computing, ACPI, SATA, Promontory, Super IO, Hardware Monitor, CPU, PCI, USB, CSM, NVMe, SATA extra e Network Stack; Chipset, South Bridge, North Bridge e Onboard Device; Boot; Security e Secure Boot; O.N.E e Memory Insight; Save & Exit; ventoinhas (F5).

## Não achado, então não confirmado
- Foto da BIOS da A320MH 2.0 com a versão de 2022. O guia é de 2019 e não cita a revisão 2.0.
- Lista de valores aberta, pergunta de salvar (Yes e No) e cor do botão marcado nelas.
- Submenu AMD CBS (o guia só diz que aparece com este tipo de processador).
- Tecla do menu de inicialização. F9 aparece em conversas, sem fonte. O guia dá F12 para atualizar a BIOS.
- Se a aba O.N.E virou Tweaker nesta placa. O app aceita as duas.

## Medidas do guia (tela de 1024 por 768)
- Abas de y 90 a 134, limites em x 104, 213, 366, 492, 587, 715, 814. Aba aberta: amarela, perto de E6DC50 em cima.
- Linha destacada: faixa azul clara de A4CDE6 a 7C8FA5, x 113 a 513, 19 pontos de altura, letra branca. Valor destacado: azul 4B91B1, x 537 a 713.
- Fundo 242426. Letra cinza é informação, não opção. Seta na frente do nome é submenu.
- Teclas no quadro direito a partir de x 825; ajuda da opção abaixo de y 425.

## Decisões
- ML Kit embutido: lê no aparelho, uns 4 MB por tipo de processador, e dá certeza por palavra. Não é código aberto. Tesseract é livre, mas costuma errar mais em foto; pode entrar trocando só `Ocr`.
- Sem permissão de internet: o ML Kit manda estatística de uso, e sem ela nada sai. O serviço de envio também foi tirado do manifesto. Conferir no celular se o reconhecimento segue normal.
- Letra branca em faixa clara tem pouco contraste: se a linha destacada não for lida, a faixa é recortada, ganha contraste e é lida de novo.
- Número diferente nunca é corrigido pelo dicionário (IPv4 e IPv6, S3 e S5).
- Mudança só é anotada quando o valor da linha destacada foi lido com certeza duas vezes seguidas.
- Lista em janela pequena nunca passa de "talvez".
- Android 10 ou mais novo, para gravar em Download sem permissão.
- A calibração parte das palavras fixas do guia. Se a BIOS real for muito diferente, ela não começa: é o caso de usar Ensinar telas.

## Placa de captura HDMI
Só a interface `FonteImagem` existe. A classe nova entrega um Bitmap reto por vez ao mesmo ouvinte; o resto não muda.

## Roteiro do diagnóstico (para a página do `diag leitor-bios`)
Tela inicial: abre e o TalkBack lê todos os botões. Câmera: permissão pedida e negada com aviso. Enquadramento: as direções batem com o movimento, e "tela inteira" sai uma vez. Leitura: linha certa ao andar com as setas, tempo até falar, valor novo ao trocar, aba nova. Dúvida: fala que não tem certeza com a mão na frente ou com reflexo. Botões: repetir, ajuda da opção, tela toda, procurar, mudanças, guardar, pausar. Sair: mudanças lidas antes da linha. Calibrar: sete abas, duas setas, refazer, exportar, apagar, cancelar mantendo a antiga. Ensinar: imagem e texto em Download. Ajustes: voz, tradução, brilho, cores, prévia, barras. Modo avião: tudo igual.
