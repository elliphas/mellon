// Ânima: demonstração. Tudo inventado e só na memória: ao sair, ou ao fechar o aplicativo, some, e o que é de verdade volta como estava.
// Primeiro arquivo da página: antes dos outros, troca o que guarda (localStorage, IndexedDB), a ponte do aparelho e a rede. Nada do aparelho é lido nem escrito.
// A loja é a de verdade (servidores/loja.txt, o mesmo que Criar meu servidor instala), rodando aqui dentro, com consulentes inventados e sem Telegram.
'use strict';

const DM_CHAVE = 'anima.demo', DM = (() => { try { return sessionStorage.getItem(DM_CHAVE) === '1'; } catch (e) { return false; } })(), DM_LOJA = 'https://loja.demonstracao.invalid';
const dmReal = window.Android; let dmLoja = null; // a loja, quando estiver de pé

if (DM) {
  // ---- o que o aplicativo guarda
  class Memoria { getItem(k) { return Object.prototype.hasOwnProperty.call(this, k) ? this[k] : null; } setItem(k, v) { this[k] = String(v); } removeItem(k) { delete this[k]; } clear() { Object.keys(this).forEach((k) => delete this[k]); } key(i) { return Object.keys(this)[i] ?? null; } get length() { return Object.keys(this).length; } }
  Object.defineProperty(window, 'localStorage', { value: new Memoria(), configurable: true }); localStorage.setItem('anima.ultimaCopia', String(Date.now())); // sem o lembrete da cópia
  const abrir = IDBFactory.prototype.open; ['anima.iching', 'anima-consultas'].forEach((n) => indexedDB.deleteDatabase('demo.' + n)); IDBFactory.prototype.open = function (n, v) { return abrir.call(this, 'demo.' + n, v); };
  // ---- o aparelho: a ponte de mentira de app.js entra no lugar; o que é só gesto, vibração e fala vem da de verdade, mais abaixo
  window.Android = undefined; window.AndroidMesaRad = undefined;
  // ---- os servidores: só a loja, daqui de dentro
  window.__servidorMesa = window.__servidorConector = window.__turnChamada = ''; window.__servidorLoja = DM_LOJA;
  const rede = window.fetch.bind(window), aqui = new URL(location.href);
  window.fetch = async (u, o) => {
    const q = u instanceof Request ? u : null, d = new URL(q ? q.url : u, location.href);
    if (d.origin === DM_LOJA) return (await dmLoja)(new Request(d.href, o));
    if (d.hostname === 'telegram.demonstracao.invalid') return new Response(JSON.stringify({ ok: true, result: /getMe$/.test(d.pathname) ? { username: 'bot_da_demonstracao' } : { message_id: 1 } }));
    if (['blob:', 'data:'].includes(d.protocol) || (d.protocol === aqui.protocol && d.host === aqui.host)) return rede(u, o);
    throw new TypeError('Na demonstração não há internet.');
  };
  window.WebSocket = class { constructor() { throw new Error('Na demonstração não há internet.'); } };
}

// ---------------------------------------------------------------- a loja inventada
async function dmMontarLoja() {
  const { default: worker, Loja } = await import(URL.createObjectURL(new Blob([await (await fetch('servidores/loja.txt')).text()], { type: 'text/javascript' })));
  const m = new Map(), ordem = (a, b) => (a[0] < b[0] ? -1 : 1), copia = (v) => (v === undefined ? undefined : structuredClone(v)); let alarme = null;
  const storage = {
    get: async (k) => copia(m.get(k)), put: async (k, v) => { (typeof k === 'string' ? [[k, v]] : Object.entries(k)).forEach(([a, b]) => m.set(a, copia(b))); }, delete: async (k) => { [].concat(k).forEach((a) => m.delete(a)); }, deleteAll: async () => m.clear(),
    list: async ({ prefix = '', startAfter, limit } = {}) => new Map([...m].filter(([k]) => k.startsWith(prefix) && (!startAfter || k > startAfter)).sort(ordem).slice(0, limit || Infinity).map(([k, v]) => [k, copia(v)])), getAlarm: async () => alarme, setAlarm: async (t) => { alarme = t; }, deleteAlarm: async () => { alarme = null; }
  };
  const token = 'demonstracao', env = { TELEGRAM_BOT_TOKEN: token, TELEGRAM_API: 'https://telegram.demonstracao.invalid' }, loja = new Loja({ storage, waitUntil() {} }, env); env.LOJA = { idFromName: (n) => n, get: () => loja };
  const atender = (r) => worker.fetch(r, env), pede = async (metodo, rota, corpo, chave) => { const r = await atender(new Request(DM_LOJA + rota, { method: metodo, headers: Object.assign({ 'Content-Type': 'application/json' }, chave ? { Authorization: 'Bearer ' + chave } : {}), body: corpo ? JSON.stringify(corpo) : undefined })), j = await r.json(); if (!r.ok) throw new Error(j.erro || String(r.status)); return j; };
  // ---- quem atende
  const eu = Object.assign({ chave: seloSorte(32) }, await seloPar()), dono = (me, ro, c) => pede(me, '/api/dono' + ro, c, eu.chave); await dono('POST', '/ativar', { prova: seloHex(await seloResumo('anima-loja:' + token)), pub: eu.pub });
  await dono('PUT', '/config', { nome: 'Loja da demonstração', pix: { chave: 'demonstracao@exemplo.com', tipo: 'email', nome: 'Demonstração', cidade: 'Olinda' } });
  // ---- duas pessoas, um pedido e uma compra esperando
  const cliente = async (nome, creditos) => { const c = await seloCliente(nome, '', eu.pub), chave = c.corpo.auth, r = await pede('POST', '/api/cadastro', Object.assign({ aceite: 5 }, c.corpo)); const cid = (await dono('GET', '')).clientes.find((x) => x.nome === nome).id; if (creditos) await dono('POST', '/acao', { acao: 'ajuste', cliente: cid, creditos, motivo: 'demonstração', ref: seloSorte(8) }); return { chave, pub: c.corpo.pub, r }; };
  const iris = await cliente('Íris Inventada', 100), bento = await cliente('Bento Inventado', 0), s = LJ_PADRAO.servicos.find((x) => x.id === 'mapa') || LJ_PADRAO.servicos[0], pac = LJ_PADRAO.pacotes[0], o = { pergunta: 'O que o meu mapa diz sobre trabalho?', nascimento: { nome: 'Íris Inventada', data: '1990-03-25', hora: '14:30', lugar: 'Olinda' } };
  await pede('PUT', '/api/pedido/' + seloSorte(6), { servico: s.id, preco: s.preco, dono: eu.pub, cif: await seloFechar(eu.pub, o), copia: await seloFechar(iris.pub, o) }, iris.chave);
  const compra = seloSorte(6); await pede('PUT', '/api/compra/' + compra, { pacote: pac.id, valor: pac.valor, creditos: pac.creditos }, bento.chave); await pede('POST', '/api/compra/' + compra + '/paguei', {}, bento.chave);
  guardar(LJ_CHAVE, Object.assign({}, eu, { ligada: true })); return atender;
}

// ---------------------------------------------------------------- fichas e tiragens inventadas
function dmFichas() {
  const rws = BARALHOS.find((b) => b.embutido), agora = Date.now(), dia = 864e5;
  consulentes.push({ id: 'demo-iris', nome: 'Íris Inventada', nasc: '1990-03-25', hora: '14:30', lugar: 'Olinda', notas: 'Pessoa inventada para a demonstração.', criado: agora - 40 * dia }, { id: 'demo-bento', nome: 'Bento Inventado', nasc: '1984-11-02', hora: '', lugar: '', notas: '', criado: agora - 12 * dia });
  consultas.push({ id: 'demo-q1', consulenteId: 'demo-iris', data: agora - 3 * dia, tema: 'Trabalho', oraculos: ['cartas'], itens: [], encerrada: agora - 3 * dia + 36e5 }); csSalvarC(); csSalvarQ();
  const antes = leitura; novaLeitura(rws, TIRAGENS.find((t) => t.id === 'tres'), 'Íris Inventada', false); const l = JSON.parse(JSON.stringify(leitura)); leitura = antes; guardar('tarot.leitura', antes || null);
  l.cartas = l.cartas.map((_, i) => ({ id: rws.cartas[i * 7].id, nome: rws.cartas[i * 7].nome, inv: i === 1 })); Object.assign(l, { id: 'demo-t1', data: agora - 3 * dia, consultaId: 'demo-q1', consulenteId: 'demo-iris' }); historico = historico.filter((h) => h.id !== l.id); historico.unshift(l); guardar('tarot.historico', historico);
}

// ---------------------------------------------------------------- depois de tudo carregado
document.addEventListener('DOMContentLoaded', () => {
  $('b-demo').onclick = async () => {
    if (!(await perguntar('Abrir a demonstração? Tudo nela é inventado: fichas, tiragens e uma loja com consulentes. Nada do que é seu aparece nem muda, e nada do que fizer lá fica guardado. Para sair, há um botão no começo de cada tela.', { sim: 'Abrir' }))) return;
    sessionStorage.setItem(DM_CHAVE, '1'); falar('Abrindo a demonstração.'); setTimeout(() => (A.recarregar ? A.recarregar() : location.reload()), 700);
  };
  if (!DM) return;
  const sair = () => { sessionStorage.removeItem(DM_CHAVE); falar('Saindo da demonstração.'); setTimeout(() => (dmReal && dmReal.recarregar ? dmReal.recarregar() : location.reload()), 700); };
  $('demo-faixa').hidden = false; $('demo-sair').onclick = sair; $('b-demo').hidden = true;
  // gesto, vibração, fala e tela: não guardam nem mandam nada, então são os do aparelho
  if (dmReal) ['vibrar', 'vibrarRitmo', 'vibrarEfeito', 'vibracaoIntensidade', 'temAcelerometro', 'temGiroscopio', 'sacudirLigar', 'sacudirConfig', 'sacudirModo', 'sacudirDesligar', 'leitorDeTela', 'falarLeitor', 'telaAcesa', 'telaEconomica', 'barras', 'versao', 'versaoNumero'].forEach((f) => { if (typeof dmReal[f] === 'function') A[f] = (...a) => dmReal[f](...a); });
  // o que mexeria no aparelho ou sairia dele: avisa e para
  Object.keys(A).filter((f) => /^(fotografar|escolher|guardar|mandar|exportar|importar|copia(Fazer|Escolher|r[A-Z])|pdf|carrossel|gravar|solo(Abrir|Tirar)|lerCarta|conferirFoto|ajustarFoto|mercadoPago|diario(Fazer|Escolher)|cofreDefinir|autenticar|remoto(Conectar|Buscar|Mandar)|voz(Gerar|Mandar|Ouvir)|lojaCopia|atualizacaoBaixar|colar|cloudflare)/.test(f)).forEach((f) => { A[f] = () => { falar('Na demonstração isto não funciona. Saia da demonstração para usar.', true); return false; }; });
  A.cloudflare = undefined; dmFichas();
  dmLoja = dmMontarLoja(); dmLoja.then(() => { if (telaAtual === 'inicio' || telaAtual.startsWith('loja')) ljAtualizar().catch(() => {}); }, (e) => { $('demo-texto').textContent += ' A loja não abriu: ' + e.message; });
});
