// Só para a caixa que já existia antes do cadastro: os valores que eram fixos no código até a versão 0.7.0. Entram uma vez, quando a caixa tem recados ou ajustes e ainda não tem cadastro.
// O modelo para outras pessoas (caixa-meninas/modelo) leva ATUAL = null. O app tem os mesmos valores em web/cadastro-antigo.json (o testar_servidor.mjs confere).
export const ATUAL = {
  assistentes: [{ id: 'claude', nome: 'Claude', artigo: '', jeito: 'mcp', sino: 'rotina', papel: 'executa' }, { id: 'muse', nome: 'Muse', artigo: 'a', jeito: 'rest', sino: 'email', papel: 'pede' }],
  apps: [
    { pasta: 'tarot-acessivel', nome: 'Ânima', pacote: 'br.tarotacessivel.app' }, { pasta: 'argus', nome: 'Argus', pacote: 'br.argus.app' }, { pasta: 'atendente', nome: 'Atendente', pacote: 'br.atendente.app' },
    { pasta: 'aventuras', nome: 'Aventuras', pacote: 'br.aventuras.app' }, { pasta: 'brinca', nome: 'Brinca', pacote: 'br.brinca.app' }, { pasta: 'dobi', nome: 'Dobi', pacote: 'br.dobi.app' },
    { pasta: 'figurinhas', nome: 'Figurinhas Acessíveis', pacote: 'br.figurinhas.app' }, { pasta: 'lancador', nome: 'Lançador Acessível', pacote: 'br.lancador.app' }, { pasta: 'leitor-bios', nome: 'Leitor de BIOS', pacote: 'br.leitorbios.app' },
    { pasta: 'cena-falada', nome: 'Linear Video', pacote: 'br.cenafalada.app' }, { pasta: 'orfeu', nome: 'Orfeu', pacote: 'br.orfeu.app' }, { pasta: 'radio-uv5r', nome: 'Rádio Acessível', pacote: 'br.radiouv5r.app' },
    { pasta: 'recado-falado', nome: 'Recado Falado', pacote: 'br.recadofalado.app' }, { pasta: 'poco-de-bolso', nome: 'Sam, o Poco de Bolso', pacote: 'br.pocodebolso.app' }, { pasta: 'caixa-meninas', nome: 'Valfenda', pacote: 'br.caixameninas.app' },
    { pasta: 'voz-dosvox', nome: 'Voz do DOSVOX', pacote: 'br.vozdosvox.app' }
  ],
  servidores: [
    { id: 'loja', nome: 'Loja do Ânima', fluxo: 'anima-loja.yml', endereco: 'https://animaescuta.com.br', porta: '/no-ar', marca: 'anima-loja', loja: true },
    { id: 'conector', nome: 'Conector do Ânima', fluxo: 'anima-conector.yml', endereco: 'https://anima-conector.valfenda-sam.workers.dev', porta: '/', marca: 'anima-conector', loja: false },
    { id: 'mesa', nome: 'Servidor da mesa', fluxo: 'anima-mesa.yml', endereco: 'https://anima-mesa.valfenda-sam.workers.dev', porta: '/', marca: 'anima-mesa', loja: false },
    { id: 'caixa', nome: 'Caixa de recados', fluxo: 'caixa-meninas-servidor.yml', endereco: '', porta: '/no-ar', marca: 'caixa-meninas', loja: false }
  ],
  repositorio: 'elliphas/mellon', principal: 'main', trabalho: 'claude/valfenda',
  como_publicar: 'Use a skill nova-versao', como_testar: 'bash _padroes/ferramentas/testar-app.sh {pasta}',
  copia_fluxo: 'backup-apps.yml', copia_destino: 'elliphas/apps',
  outros_fluxos: ['poco-de-bolso-conector.yml', 'anima-pc.yml', 'anima-iphone.yml', 'atendente-programa.yml', 'cena-falada-pc.yml', 'orfeu-pc.yml']
};
