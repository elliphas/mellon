# Baixa as vozes da SUA conta Gradium no formato novo do Phonon (ba7a5a45@300). Pede a sua chave e não a guarda.
# iPhone (app a-Shell) ou qualquer computador: python3 vozes-gradium.py
import json, re, urllib.request

API = 'https://api.gradium.ai/api'


def pegar(caminho, chave):
    pedido = urllib.request.Request(API + caminho, headers={'x-api-key': chave, 'User-Agent': 'vozes-gradium'})
    with urllib.request.urlopen(pedido, timeout=60) as r:
        return r.read()


chave = input('Cole a chave da Gradium e toque em Return: ').strip()
try:
    minhas = [v for v in json.loads(pegar('/voices/?limit=0', chave)) if not v.get('is_catalog')]
    for v in minhas:
        nome = re.sub(r'[\\/:*?"<>|]', '-', v.get('name') or v['uid']) + '.safetensors'
        dados = pegar('/voices/embeddings/%s/ba7a5a45@300/blob?as_safetensors=1' % v['uid'], chave)
        with open(nome, 'wb') as f:
            f.write(dados)
        print('Salvo: ' + nome)
    print('Pronto. %d vozes baixadas.' % len(minhas))
except Exception as e:
    print('Deu erro: %s. Se for 401 ou 403, confira a chave.' % e)
