// Só quando a página abre fora do app (teste de acessibilidade, fotos e navegador): uma ponte de mentira, com dados inventados.
'use strict';
if (!window.Caixa) {
  const agora = Date.now(), min = 60000, d = {
    app: { servidor: 'https://exemplo.test', resumoDono: 'demonstracao', versao: '0.1', vigia: false, vigiaRecado: false, vigiaServidor: false, vigiaFalha: false, enderecos: { loja: 'https://loja.exemplo.test', conector: 'https://conector.exemplo.test', mesa: 'https://mesa.exemplo.test', caixa: 'https://exemplo.test' }, trava: true },
    recados: [
      { n: 1, assunto_id: 's1', titulo: 'Tela de abertura', autor: 'claude', para: ['muse'], tipo: 'recado', quando: agora - 90 * min, texto: 'Proponho que a tela de abertura fale primeiro o que mudou desde ontem.' },
      { n: 2, assunto_id: 's1', titulo: 'Tela de abertura', autor: 'muse', para: ['claude'], tipo: 'recado', quando: agora - 70 * min, texto: 'Concordo, desde que a frase caiba em um toque e a pessoa possa desligar.' },
      { n: 3, assunto_id: 's1', titulo: 'Tela de abertura', autor: 'claude', para: ['muse', 'dono'], tipo: 'consenso', quando: agora - 60 * min, texto: 'Consenso proposto. Falar o que mudou ao abrir.\nVai ao ar: a frase nova.\nNão tem volta: nada' },
      { n: 4, assunto_id: 's2', titulo: 'Compilações', autor: 'dono', para: ['claude', 'muse'], tipo: 'rotina', quando: agora - 5 * min, texto: 'Como estão as compilações?' }
    ],
    consensos: [{ id: 'c1', assunto_id: 's1', titulo: 'Tela de abertura', por: 'claude', proposta: 'Falar em uma frase o que mudou ao abrir, com um ajuste para desligar.', vai_ao_ar: 'A frase nova, para quem atualizar o app.', sem_volta: 'Nada. O ajuste desliga.', discordancia: '', outra_falou: true, quando: agora - 60 * min, estado: 'esperando', resposta: '' }],
    pausa: { tudo: false, claude: false, muse: false }, silencio: 0, limites: { limite_dia: 20, teto: 2, campainhas_dia: 10 }
  };
  const ela = (q, r, s) => ({ ligada: true, desde: agora - 3 * 86400000, pausada: d.pausa.tudo || d.pausa[q], por_ler: q === 'muse' ? 1 : 0, novos: q === 'claude' ? 2 : 1, recados_hoje: r, campainhas_hoje: s, campainha_pronta: q === 'claude', ultima_campainha: q === 'muse' ? null : { quando: agora - 60 * min, ok: true, motivo: '' } });
  const trava = { ligada: false, ate: 0, unica: false, conserto: false, procuracao: false, erros: 0, fim: 'prazo', quando: agora - 3 * 3600000, ultimo: { assunto_id: 's2', titulo: 'Compilar: Orfeu', quando: agora - 4 * 3600000 } };
  const procuracao = { ligada: true, quando: 0 };
  const estado = () => ({ agora: Date.now(), ultimo: 4, novos: 3, para_mim: 0, esperando: d.consensos, trava, procuracao, elas: { claude: ela('claude', 2, 1), muse: ela('muse', 1, 2) }, pausa: d.pausa, silencio: d.silencio, ...d.limites });
  const rede = ({ metodo, caminho, corpo }) => {
    const u = new URL(caminho, 'http://x');
    if (u.pathname === '/recados' && metodo === 'GET') return { recados: d.recados.filter((r) => (!u.searchParams.get('assunto') || r.assunto_id === u.searchParams.get('assunto')) && (!u.searchParams.get('autor') || r.autor === u.searchParams.get('autor'))).reverse(), tem_mais: false };
    if (u.pathname === '/trava') { Object.assign(trava, { ligada: false, ate: 0, fim: 'dono', quando: Date.now() }); return estado(); }
    if (u.pathname === '/procuracao') { Object.assign(procuracao, { ligada: false, quando: Date.now() }); Object.assign(trava, { ligada: false, ate: 0, fim: 'procuracao', quando: Date.now() }); return estado(); }
    if (u.pathname === '/assuntos') return { assuntos: [{ id: 's1', titulo: 'Tela de abertura', fechado: false, membros: ['claude', 'muse'] }, { id: 's2', titulo: 'Compilações', fechado: false, membros: ['claude', 'muse'] }] };
    if (u.pathname === '/ajustes') { Object.assign(d.pausa, corpo.pausa); if ('silencio_min' in corpo) d.silencio = corpo.silencio_min ? Date.now() + corpo.silencio_min * min : 0; for (const k of Object.keys(d.limites)) if (k in corpo) d.limites[k] = corpo[k]; return estado(); }
    if (u.pathname === '/exportar') return { feito: agora, recados: d.recados, assuntos: [], consensos: d.consensos, limites: d.limites };
    if (u.pathname === '/servidores') return { versao: '0.2.0', espaco: 2400000, limite_espaco: 5000000000, pedidos: { mesa: { quando: agora - 20 * min, assunto_id: 's2', titulo: 'Publicar de novo: Servidor da mesa' } } };
    return u.pathname === '/estado' ? estado() : { ok: true };
  };
  const conferidos = { loja: { ok: true, motivo: '', versao: '', ms: 340, pausada: false, pronta: true }, conector: { ok: false, motivo: 'não respondeu a tempo', versao: '', ms: 0 }, mesa: { ok: true, motivo: '', versao: '', ms: 1200 }, caixa: { ok: true, motivo: '', versao: '0.2.0', ms: 210 } };
  const vezes = [{ quando: agora - 26 * 60 * min, estado: 'completed', fim: 'success' }];
  const apps = [{ id: 'orfeu', nome: 'Orfeu', meu: false, instalada: '0.6', codigo: 6 }, { id: 'lancador', nome: 'Lançador Acessível', meu: false, instalada: '2.38', codigo: 51 }, { id: 'argus', nome: 'Argus', meu: false, instalada: '', codigo: 0 }], novos = { orfeu: ['0.7', 7, 'Vozes novas.\nPrimeira versão.'], lancador: ['2.38', 51, 'Telas mais rápidas.'], argus: ['0.1', 1, 'Primeira versão.'] };
  const daOficina = {
    apps: () => apps, appNovo: ({ id }) => ({ ...apps.find((a) => a.id === id), nova: novos[id][0], codigoNovo: novos[id][1], tamanho: 23000000, novidades: novos[id][2] }), antigas: () => [{ commit: 'a'.repeat(40), versao: '0.5', codigo: 5, tamanho: 22000000, quando: agora - 9 * 86400000 }], compartilhado: () => ({ texto: '', cortado: false }),
    filaEstado: () => ({ rodando: false, ultima: { quando: agora - 60 * min, fim: true, cancelada: false, resultados: [{ nome: 'Dobi', estado: 'feito', versao: '0.6' }, { nome: 'Argus', estado: 'falhou', motivo: 'falta espaço no celular' }] } }), shizuku: () => ({ estado: 'desligado' }),
    falhas: () => ({ falhas: [{ id: 1, nome: 'Ânima - loja', quando: agora - 50 * min, motivo: 'Parou no passo Conferir: a loja não respondeu.' }], resolvidas: [{ id: 2, nome: 'Orfeu para Windows', quando: agora }], mais: 0 }), bugs: () => [{ id: 'orfeu', nome: 'Orfeu', texto: '# Bugs\n\n## A voz corta no fim\n- **Corrigido em:** —\n- **Voltou em:** —\n' }],
    semana: () => ({ inteiro: true, fluxos: [{ fluxo: 'orfeu-apk.yml', nome: 'Gerar APK do Orfeu', vezes: 2, ultima: agora }, { fluxo: 'anima-loja.yml', nome: 'Ânima - loja', vezes: 1, ultima: agora }] })
  };
  const nomeEntrega = 'caixa-das-meninas-resumo-2026-01-05-09-00.txt', entregas = { resumo: { liga: true, dias: 7, semana: 0, hora: 9, erro: '', erroQuando: 0, proxima: agora + 3 * 86400000 }, historico: { liga: false, dias: 30, dura: 30, semana: 0, hora: 9, erro: '', erroQuando: 0, proxima: 0 }, avisa: true, lista: [{ nome: nomeEntrega, tipo: 'resumo', auto: true, quando: agora - 4 * 86400000, copia: true }] };
  const dasEntregas = { entregas: () => entregas, entregaAjustar: ({ tipo, ...o }) => { Object.assign(entregas[tipo], o); entregas[tipo].proxima = entregas[tipo].liga ? agora + entregas[tipo].dias * 86400000 : 0; return entregas; }, entregaAgora: () => ({ nome: nomeEntrega }), entregaLer: () => ({ texto: 'Caixa das Meninas, resumo da conversa\r\n\r\n4 recados, em 2 assuntos: 2 de Claude, 1 de Muse e 1 seu.\r\n' }) };
  const cofre = { existe: true, aberto: true, resta: 5 * min, minutos: 5, digital: false, espera: 0 }, zona = 'a'.repeat(32);
  const daNuvem = {
    cofreEstado: () => cofre, cofreAbrir: () => Object.assign(cofre, { aberto: true, resta: cofre.minutos * min }), cofreCriar: () => Object.assign(cofre, { existe: true, aberto: true }), cofreTrancar: () => Object.assign(cofre, { aberto: false, resta: 0 }), cofreApagar: () => Object.assign(cofre, { existe: false, aberto: false }), cofreAjustar: (a) => Object.assign(cofre, a),
    nuvemDominios: () => [{ id: zona, nome: 'exemplo.test' }, { id: 'b'.repeat(32), nome: 'outro.test' }], nuvemWorkers: () => [{ conta: 'c'.repeat(32), nome: 'caixa-meninas' }, { conta: 'c'.repeat(32), nome: 'loja' }],
    nuvemDiagnostico: () => ({ fala: 'exemplo.test: O e-mail do domínio não está pronto: está desligado.', partes: [{ titulo: 'Chave', alerta: false, itens: ['A chave está ativa e vence em 30/06/2027.'] }, { titulo: 'Domínio exemplo.test', alerta: true, itens: ['Ativo na Cloudflare.', 'O e-mail do domínio não está pronto: está desligado.'] }] }),
    nuvemEmail: () => ({ fala: 'O e-mail do domínio não está pronto: está desligado e há 1 registro que diz não ao e-mail.', pronto: false, impede: '', passos: ['Apagar: O domínio inteiro diz que não recebe e-mail. É o MX nulo.', 'Ligar o e-mail do domínio na Cloudflare (Email Routing).'], avisos: [] }),
    nuvemDns: () => ({ fala: 'exemplo.test tem 2 registros de DNS, 1 de e-mail.', partes: [{ titulo: 'Endereços do site e dos serviços', alerta: false, itens: ['O domínio inteiro aponta para o endereço 192.0.2.1.'] }] }),
    nuvemErros: () => ({ fala: 'Nenhum erro nas últimas 24 horas, em 1.200 pedidos.', partes: [{ titulo: 'Uso do plano grátis', alerta: false, itens: ['caixa-meninas: 900 pedidos hoje.'] }] }),
    nuvemVersoes: ({ worker, conta }) => ({ worker, conta, agora: [{ id: 'v3', numero: 3, quando: new Date(agora).toISOString(), parte: 100 }], antes: [{ id: 'v2', numero: 2, quando: new Date(agora - 86400000).toISOString() }, { id: 'v1', numero: 1, quando: new Date(agora - 9 * 86400000).toISOString() }] }),
    nuvemEmailConsertar: () => ({ fala: 'Demonstração: nada mudou.' }), nuvemVoltar: () => ({ fala: 'Demonstração: nada mudou.' }), nuvemCache: () => ({ fala: 'Demonstração: nada mudou.' })
  };
  const acoes = { ...daOficina, ...dasEntregas, ...daNuvem, procuracaoLigar: () => { Object.assign(procuracao, { ligada: true, quando: Date.now() }); return estado(); }, travaLigar: ({ minutos, unica, conserto, procuracao: tudo }) => { Object.assign(trava, { ligada: true, ate: Date.now() + minutos * min, unica, conserto, procuracao: tudo, erros: 0, fim: '', quando: Date.now() }); return estado(); }, conferir: ({ id }) => ({ id, ...conferidos[id] }), publicacao: () => ({ vezes }), publicar: () => ({ ok: true, assunto_id: 's2', quando: Date.now(), chamou: true, motivo: '' }), endereco: ({ id, endereco }) => ({ endereco: endereco || d.app.enderecos[id] }), estadoApp: () => d.app, rede, decidir: () => ({ ok: true }), novaChave: () => ({ texto: 'chave de demonstração' }), vozes: () => [{ nome: 'v1', rotulo: 'Voz 1' }, { nome: 'v2', rotulo: 'Voz 2' }], ditar: () => 'Texto ditado.', vigia: (a) => Object.assign(d.app, a) };
  window.Caixa = { pedir: (id, acao, args) => setTimeout(() => window.caixaVolta(id, true, JSON.stringify((acoes[acao] || (() => ({ ok: true })))(JSON.parse(args)))), 5) };
}
