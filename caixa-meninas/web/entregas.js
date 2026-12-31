// Resumo e histórico que o app gera sozinho. Quem gera, guarda e avisa é o Java (Entregas.java); aqui ficam os ajustes, a lista e a leitura.
'use strict';
const ENTREGAS = { resumo: { nome: 'Resumo', titulo: 'Resumo da conversa', ligar: 'Gerar o resumo sozinho', oque: 'Quantos recados, os assuntos, quem falou por último e os consensos aprovados, recusados e esperando. Continua de onde o anterior parou. Só conta o que está na caixa: nenhuma assistente é chamada.' }, historico: { nome: 'Histórico', titulo: 'Histórico da conversa', ligar: 'Gerar o histórico sozinho', oque: 'Todos os recados e consensos do período, por extenso.' } };
const deDias = (n) => (n === 1 ? 'Todo dia' : 'A cada ' + n + ' dias'), DIAS_SEMANA = ['Qualquer dia', 'Segunda-feira', 'Terça-feira', 'Quarta-feira', 'Quinta-feira', 'Sexta-feira', 'Sábado', 'Domingo'];
const nomeEntrega = (x) => ENTREGAS[x.tipo].nome + ' de ' + new Date(x.quando).toLocaleString('pt-BR', { day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit' });
function quandoVem(e, t) {
  const x = e[t], p = !x.liga ? 'Desligado.' : x.proxima <= Date.now() ? 'A hora marcada já passou: sai assim que der.' : 'Próximo: ' + new Date(x.proxima).toLocaleString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' }) + '.';
  return p + (x.liga && x.erro ? ' A última tentativa não deu, ' + ha(x.erroQuando) + ': ' + semPonto(x.erro) + '. O app tenta de novo sozinho.' : '');
}
TELAS.entregas = async () => {
  if (precisaServidor()) return TELAS.inicio();
  let e = await pedir('entregas'), gerando = false;
  const semAviso = el('p', { cls: 'cartao', id: 'en-aviso', hidden: true }, 'As notificações deste app estão desligadas no Android: os arquivos saem, mas sem aviso.');
  const parte = (t) => {
    const d = ENTREGAS[t], x = e[t], quando = el('p', { id: 'en-quando-' + t }, quandoVem(e, t));
    const muda = async (o) => { const r = await tentar(() => pedir('entregaAjustar', { tipo: t, ...o })); if (!r) return false; e = r; quando.textContent = quandoVem(e, t); olhaAviso(); falar((o.liga === undefined ? 'Guardado. ' : o.liga ? 'Ligado. ' : '') + quando.textContent + (o.liga && !e.avisa ? ' Sem aviso: as notificações estão desligadas no Android.' : '')); return true; };
    const liga = el('input', { type: 'checkbox', id: 'en-liga-' + t, checked: x.liga }); liga.addEventListener('change', async () => { if (!await muda({ liga: liga.checked })) liga.checked = !liga.checked; });
    const sel = (k, rotulo, ops) => { const s = el('select', { id: 'en-' + k + '-' + t }, ops.map(([v, n]) => el('option', { value: String(v), selected: v === x[k] }, n))); s.addEventListener('change', async () => { if (!await muda({ [k]: +s.value })) s.value = String(e[t][k]); }); return [el('label', { for: s.id }, d.nome + ': ' + rotulo), s]; };
    const gerar = async () => { if (gerando) return falar('Ainda estou gerando.'); gerando = true; falar('Gerando.'); const r = await tentar(() => pedir('entregaAgora', { tipo: t })); gerando = false; if (!r) return; if (atual === 'entregas') await ir('entrega', { nome: r.nome }); falar(d.nome + ' pronto.'); };
    return el('section', { cls: 'cartao' }, el('h3', {}, d.titulo), el('p', { cls: 'suave' }, d.oque), el('label', { cls: 'opcao' }, liga, el('span', {}, d.ligar)), quando,
      sel('dias', 'intervalo', [1, 3, 7, 14, 15, 30, 60, 90, 180, 365].map((n) => [n, deDias(n)])),
      t === 'historico' && sel('dura', 'período que cobre', [[7, 'Últimos 7 dias'], [15, 'Últimos 15 dias'], [30, 'Últimos 30 dias'], [60, 'Últimos 60 dias'], [90, 'Últimos 90 dias'], [180, 'Últimos 180 dias'], [365, 'Último ano'], [0, 'Tudo o que a caixa guarda']]),
      sel('semana', 'dia da semana', DIAS_SEMANA.map((n, i) => [i, n])), sel('hora', 'hora', Array.from({ length: 24 }, (_, i) => [i, i === 0 ? 'Meia-noite' : i === 12 ? 'Meio-dia' : plural(i, 'hora', 'horas')])),
      el('div', { cls: 'linha' }, botao('Gerar ' + d.nome.toLowerCase() + ' agora', gerar, 'principal')));
  };
  const olhaAviso = () => { semAviso.hidden = e.avisa || !(e.resumo.liga || e.historico.liga); }; olhaAviso();
  return [el('h2', {}, 'Resumo e histórico'), el('p', { cls: 'suave' }, 'O app gera, guarda no celular com cópia em Downloads e avisa. Nada é enviado: quem compartilha é você.'), semAviso, Object.keys(ENTREGAS).map(parte),
    el('h3', {}, 'Já gerados'), e.lista.length ? e.lista.map((x) => larga(nomeEntrega(x), x.auto ? '' : 'pedido por você', () => ir('entrega', { nome: x.nome }))) : el('p', {}, 'Nenhum ainda.'),
    el('p', { cls: 'suave' }, 'A hora tem uns 15 minutos de folga, e o Android pode atrasar mais. Com o celular desligado ou sem internet, sai uma vez só, quando der, ou quando você abrir o app. Com dia da semana escolhido, o intervalo se estende até esse dia. No silêncio, espera ele acabar. A caixa guarda os últimos 3000 recados: se faltar algum do período, o texto diz.')];
};

const PARTE = 15000;
/** Divide em partes de uns 15 mil caracteres, sem cortar parágrafo: a tela e a voz não travam com um histórico grande. */
function emPartes(texto) {
  const l = ['']; for (const p of texto.replace(/\r\n/g, '\n').split(/\n{2,}/).map((x) => x.trim()).filter(Boolean)) { if (l[l.length - 1] && l[l.length - 1].length + p.length > PARTE) l.push(''); l[l.length - 1] += (l[l.length - 1] ? '\n\n' : '') + p; } return l;
}
TELAS.entrega = async ({ nome, parte = 0 }) => {
  const x = (await pedir('entregas')).lista.find((y) => !nome || y.nome === nome); if (!x) return [el('h2', {}, 'Não está mais aqui'), el('p', { cls: 'cartao' }, 'Este arquivo não está mais no app.'), botao('Ver os gerados', () => ir('entregas'))];
  const partes = emPartes((await pedir('entregaLer', { nome: x.nome })).texto), i = Math.min(parte, partes.length - 1), varias = partes.length > 1, vai = (n) => { pararFala(); ir('entrega', { nome: x.nome, parte: n, volta: true }); }, corpo = el('div', { cls: 'cartao' }, partes[i].split('\n\n').map((p) => el('p', { cls: 'quebra' }, p)));
  return [el('h2', {}, nomeEntrega(x) + (varias ? ', parte ' + (i + 1) + ' de ' + partes.length : '')),
    el('div', { cls: 'linha' }, botao(varias ? 'Ouvir esta parte' : 'Ouvir', () => ouvir([{ quem: 'dono', texto: partes[i] }], [corpo]), 'principal'), botao('Parar', () => { pararFala(); pedir('parar').catch(() => {}); falar('Parado.'); }, '', 'Parar de ouvir'), botao('Compartilhar', () => tentar(() => pedir('entregaCompartilhar', { nome: x.nome })))),
    corpo,
    varias && el('div', { cls: 'linha' }, i < partes.length - 1 && botao('Próxima parte', () => vai(i + 1)), i > 0 && botao('Parte anterior', () => vai(i - 1))),
    el('p', { cls: 'suave' }, x.copia ? 'Cópia em Downloads: ' + x.nome : 'Sem cópia em Downloads: o celular não deixou. O arquivo está guardado no app.'),
    botao('Apagar do app', async () => { if (await perguntar({ titulo: 'Apagar este arquivo do app?', texto: 'A cópia em Downloads, se houver, continua lá.', sim: 'Apagar', perigo: true }) && await tentar(() => pedir('entregaApagar', { nome: x.nome }))) { if (pilha.length && pilha[pilha.length - 1][0] === 'entregas') pilha.pop(); await ir('entregas', { volta: true }); falar('Apagado do app.'); } }, 'perigo')];
};
