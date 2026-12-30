// Só quando a página abre fora do app (teste de acessibilidade, fotos e navegador): uma ponte de mentira, com dados inventados.
'use strict';
if (!window.Caixa) {
  const agora = Date.now(), min = 60000, d = {
    app: { servidor: 'https://exemplo.test', resumoDono: 'demonstracao', versao: '0.1', vigia: false, vigiaRecado: false, vigiaServidor: false, enderecos: { loja: 'https://loja.exemplo.test', conector: 'https://conector.exemplo.test', mesa: 'https://mesa.exemplo.test', caixa: 'https://exemplo.test' }, trava: true },
    recados: [
      { n: 1, assunto_id: 's1', titulo: 'Tela de abertura', autor: 'claude', para: ['muse'], tipo: 'recado', quando: agora - 90 * min, texto: 'Proponho que a tela de abertura fale primeiro o que mudou desde ontem.' },
      { n: 2, assunto_id: 's1', titulo: 'Tela de abertura', autor: 'muse', para: ['claude'], tipo: 'recado', quando: agora - 70 * min, texto: 'Concordo, desde que a frase caiba em um toque e a pessoa possa desligar.' },
      { n: 3, assunto_id: 's1', titulo: 'Tela de abertura', autor: 'claude', para: ['muse', 'dono'], tipo: 'consenso', quando: agora - 60 * min, texto: 'Consenso proposto. Falar o que mudou ao abrir.\nVai ao ar: a frase nova.\nNão tem volta: nada' },
      { n: 4, assunto_id: 's2', titulo: 'Compilações', autor: 'dono', para: ['claude', 'muse'], tipo: 'rotina', quando: agora - 5 * min, texto: 'Como estão as compilações?' }
    ],
    consensos: [{ id: 'c1', assunto_id: 's1', titulo: 'Tela de abertura', por: 'claude', proposta: 'Falar em uma frase o que mudou ao abrir, com um ajuste para desligar.', vai_ao_ar: 'A frase nova, para quem atualizar o app.', sem_volta: 'Nada. O ajuste desliga.', discordancia: '', outra_falou: true, quando: agora - 60 * min, estado: 'esperando', resposta: '' }],
    pausa: { tudo: false, claude: false, muse: false }, silencio: 0, limites: { limite_dia: 20, teto: 2, campainhas_dia: 10 }
  };
  const ela = (q, r, s) => ({ ligada: true, desde: agora - 3 * 86400000, pausada: d.pausa.tudo || d.pausa[q], por_ler: q === 'muse' ? 1 : 0, novos: q === 'claude' ? 2 : 1, recados_hoje: r, campainhas_hoje: s, campainha_pronta: true, ultima_campainha: { quando: agora - 60 * min, ok: true, motivo: '' } });
  const estado = () => ({ agora: Date.now(), ultimo: 4, novos: 3, para_mim: 0, esperando: d.consensos, elas: { claude: ela('claude', 2, 1), muse: ela('muse', 1, 2) }, pausa: d.pausa, silencio: d.silencio, ...d.limites });
  const rede = ({ metodo, caminho, corpo }) => {
    const u = new URL(caminho, 'http://x');
    if (u.pathname === '/recados' && metodo === 'GET') return { recados: d.recados.filter((r) => (!u.searchParams.get('assunto') || r.assunto_id === u.searchParams.get('assunto')) && (!u.searchParams.get('autor') || r.autor === u.searchParams.get('autor'))).reverse(), tem_mais: false };
    if (u.pathname === '/assuntos') return { assuntos: [{ id: 's1', titulo: 'Tela de abertura', fechado: false, membros: ['claude', 'muse'] }, { id: 's2', titulo: 'Compilações', fechado: false, membros: ['claude', 'muse'] }] };
    if (u.pathname === '/ajustes') { Object.assign(d.pausa, corpo.pausa); if ('silencio_min' in corpo) d.silencio = corpo.silencio_min ? Date.now() + corpo.silencio_min * min : 0; for (const k of Object.keys(d.limites)) if (k in corpo) d.limites[k] = corpo[k]; return estado(); }
    if (u.pathname === '/exportar') return { feito: agora, recados: d.recados, assuntos: [], consensos: d.consensos, limites: d.limites };
    if (u.pathname === '/servidores') return { versao: '0.2.0', espaco: 2400000, limite_espaco: 5000000000, pedidos: { mesa: { quando: agora - 20 * min, assunto_id: 's2', titulo: 'Publicar de novo: Servidor da mesa' } } };
    return u.pathname === '/estado' ? estado() : { ok: true };
  };
  const conferidos = { loja: { ok: true, motivo: '', versao: '', ms: 340, pausada: false, pronta: true }, conector: { ok: false, motivo: 'não respondeu a tempo', versao: '', ms: 0 }, mesa: { ok: true, motivo: '', versao: '', ms: 1200 }, caixa: { ok: true, motivo: '', versao: '0.2.0', ms: 210 } };
  const vezes = [{ quando: agora - 26 * 60 * min, estado: 'completed', fim: 'success' }];
  const acoes = { conferir: ({ id }) => ({ id, ...conferidos[id] }), publicacao: () => ({ vezes }), publicar: () => ({ ok: true, assunto_id: 's2', quando: Date.now(), chamou: true, motivo: '' }), endereco: ({ id, endereco }) => ({ endereco: endereco || d.app.enderecos[id] }), estadoApp: () => d.app, rede, decidir: () => ({ ok: true }), novaChave: () => ({ texto: 'chave de demonstração' }), vozes: () => [{ nome: 'v1', rotulo: 'Voz 1' }, { nome: 'v2', rotulo: 'Voz 2' }], ditar: () => 'Texto ditado.', vigia: (a) => Object.assign(d.app, a) };
  window.Caixa = { pedir: (id, acao, args) => setTimeout(() => window.caixaVolta(id, true, JSON.stringify((acoes[acao] || (() => ({ ok: true })))(JSON.parse(args)))), 5) };
}
