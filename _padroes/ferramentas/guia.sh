#!/usr/bin/env bash
# Uso: guia.sh  (sem argumentos). Gera GUIA-DOS-PROJETOS.md, para outra assistente aprender os projetos.
# Só entra o que já é público e escrito para quem usa: a frase de cada app (abaixo), a versão e as novidades. Nunca o CONTEXTO.md.
# App novo sem frase aqui aparece como "sem descrição"; o fecha.sh roda este script sozinho.
cd "$(dirname "$0")/../.." || exit 1
python3 - <<'PY'
import glob, os, re
APPS = {  # pasta: (nome, para que serve)
 'caixa-meninas': ('Aldrava (antes Valfenda)', 'Conversar com assistentes de IA, decidir com a digital, guardar senhas e cuidar de servidores. A função de recados se chama Caixa das Meninas. O passo a passo das telas está na ajuda do próprio app.'),
 'tarot-acessivel': ('Ânima', 'Tarot e outros oráculos para quem atende consulentes, com loja própria e conector para assistentes.'),
 'lancador': ('Lançador', 'Tela inicial acessível do celular, com a assistente Ágata.'),
 'atendente': ('Atendente', 'Responde mensagens quando a pessoa não pode ou não quer. Ainda provisório.'),
 'orfeu': ('Orfeu', 'Vozes e mesa de som: criar vozes e usar como voz do celular.'),
 'voz-dosvox': ('Voz Dosvox', 'Mecanismo de voz para o Android.'),
 'cena-falada': ('Linear Video', 'Editor de vídeo linear feito para uso só com som.'),
 'figurinhas': ('Figurinhas Acessíveis', 'Criar e organizar figurinhas do WhatsApp.'),
 'dobi': ('Dobi', 'Mensageiro acessível para Telegram e WhatsApp.'),
 'aventuras': ('Aventuras', 'Jogos de texto do Dosvox num app só.'),
 'brinca': ('Brinca', 'Para maiores de 18: busca e player de vídeos adultos.'),
 'recado-falado': ('Recado Falado', 'O computador manda um texto e o celular fala.'),
 'argus': ('Argus', 'Olhos de teste: relatório de acessibilidade de um app e comandos do computador.'),
 'poco-de-bolso': ('Sam, o Poco de Bolso', 'O Poco Wifi no próprio celular, com conector para assistentes.'),
 'som-a-parte': ('Som à Parte', 'Só o Spotify sai na caixa Bluetooth; o TalkBack e o resto ficam no celular.'),
 'radio-uv5r': ('Rádio Acessível', 'Programar rádio Baofeng pelo cabo, no celular ou no computador.'),
 'leitor-bios': ('Leitor de BIOS', 'Lê pela câmera a tela da BIOS e fala o que mudou.'),
 'leitor-tela': ('Leitor de tela', 'Estudo de um leitor de tela próprio; ainda sem app.'),
 'poco-wifi': ('Poco Wifi', 'Windows: arquivos, comandos e APKs para o celular pela rede.'),
 'diagnostico-pc': ('Diagnóstico PC', 'Windows: relatório do computador, para NVDA.'),
 'andrew': ('Andrew', 'Windows: ajudante de tarefas do computador, para NVDA.'),
 'agata-pc': ('Ágata PC', 'Windows: assistente de voz com IA local.'),
 'bateria-pc': ('Bateria PC', 'Windows: estúdio de bateria eletrônica para estudar, com NVDA.'),
 'voz-formantes': ('Faísca', 'Voz sintética em português para o NVDA.'),
 'atendimento-mago-celular': ('Atendimento do Mago no celular', 'Instalador de um atendente de WhatsApp no Android.'),
 'zelda-acessivel': ('Zelda Acessível', 'Adaptação de um jogo para TalkBack. Uso pessoal, não distribuído.'),
 'pokemon-acessivel': ('Pokémon Acessível', 'Adaptação de um jogo para TalkBack. Uso pessoal, não distribuído.'),
}
def ler(p):
    try: return open(p, encoding='utf-8', errors='replace').read()
    except OSError: return ''
pastas = sorted({os.path.dirname(p) for p in glob.glob('*/CONTEXTO.md') + glob.glob('*/README.md')})
pastas = [p for p in pastas if p in APPS or os.path.exists(p + '/CONTEXTO.md')]
ordem = [p for p in APPS if p in pastas] + [p for p in pastas if p not in APPS]
s = ['# Guia dos projetos', '',
 'Para assistentes aprenderem os apps deste repositório. Gerado sozinho por _padroes/ferramentas/guia.sh: não edite à mão.',
 'Antes de responder sobre um app, leia de novo, porque muda. Todos são feitos para quem usa leitor de tela (TalkBack ou NVDA), em português do Brasil.',
 'Novidade escrita aqui pode ainda não ter sido compilada ou testada no aparelho. Para saber o estado exato, pergunte à Claude na caixa.', '']
for p in ordem:
    nome, serve = APPS.get(p, (p, 'Sem descrição ainda.'))
    s += ['## ' + nome, '', serve]
    g = ler(p + '/app/build.gradle'); v = re.search(r'versionName\s*=?\s*["\']([^"\']+)', g)
    if v: s.append('Versão no código: ' + v.group(1) + '.')
    apk = None
    for w in glob.glob('.github/workflows/' + p + '*.yml'):
        apk = apk or re.search(r'downloads/[a-z0-9-]+\.apk', ler(w))
    if apk: s.append('APK: https://github.com/elliphas/mellon/raw/main/' + apk.group(0))
    n = [l.strip() for l in ler(p + '/novidades.txt').splitlines() if l.strip()][:4]
    if n: s += ['', 'O que há de novo:'] + ['- ' + (l if len(l) <= 500 else l[:500].rsplit(' ', 1)[0] + '...') for l in n]
    s.append('')
open('GUIA-DOS-PROJETOS.md', 'w', encoding='utf-8').write('\n'.join(s))
PY
