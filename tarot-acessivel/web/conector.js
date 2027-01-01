// Ânima: revisar uma consulta com o Claude, pelo conector (servidor em conector/). Carregado depois de consulta-mesa.js.
// O app manda a consulta, a revisão é feita na conversa com o Claude e volta para cá quando marcada como pronta.
// Nada sai do aparelho sem tocar em "Revisar com o Claude". A chave é sorteada aqui e não entra na cópia de segurança.
'use strict';

const SERVIDOR_CONECTOR = typeof window.__servidorConector === 'string' ? window.__servidorConector : 'https://anima-conector.valfenda-sam.workers.dev';
const CN_CHAVE = 'anima.conector', CN_ENVIADAS = 'tarot.conectorEnviadas';

/** O endereço que este aparelho sorteou. Só muda em Trocar o endereço. */
function cnMinhaChave() {
  let c = localStorage.getItem(CN_CHAVE);
  if (!/^[a-f0-9]{64}$/.test(c || '')) {
    c = Array.from(crypto.getRandomValues(new Uint8Array(32)), (b) => b.toString(16).padStart(2, '0')).join('');
    localStorage.setItem(CN_CHAVE, c);
  }
  return c;
}
const cnChave = () => { const c = cnCel(); return c ? c.chave : cnMinhaChave(); };
const cnEnviadas = () => guardado(cnCel() ? CN_CEL_ENV : CN_ENVIADAS, {});
function cnGuardarEnvio(qid, dados) { const t = cnEnviadas(); if (dados) t[qid] = dados; else delete t[qid]; guardar(cnCel() ? CN_CEL_ENV : CN_ENVIADAS, t); }

// ---------------------------------------------------------------- o computador usando o conector do celular
// A caixa do servidor é do celular: nela, o computador só põe e tira o que é seu. A tela e a ligação ficam em conector-celular.js.
//   A consulta mandada daqui leva um id só dela ('pc' + marca deste computador + '-' + id), então nunca troca, revisa nem apaga a do celular,
//   mesmo quando a sincronia dos perfis deixou a mesma consulta nos dois.
//   Consulta criada pelo Claude é lida e fica lá: o celular também a recebe. Anotação e mudança pedida só saem da fila pelo aparelho dono delas.
//   O resto (fichas, baralhos, agenda, padrão, funções, retrato, loja, senha, zerar) é recusado aqui, em cnPedir, antes de ir para a rede.
const CN_CEL = 'anima.conectorCelular', CN_CEL_ENV = 'anima.conectorCelularEnviadas'; // {chave, marca, sal, k, zerado}; fora da cópia, como tudo de anima.conector
const cnCel = () => (A.pc ? guardado(CN_CEL, null) : null);
const cnIdLa = (qid) => { const c = cnCel(); return c ? 'pc' + c.marca + '-' + qid : qid; };
const cnDeComputador = (id) => /^pc[a-f0-9]{4}-/.test(id || '');
/** O id daqui, se a consulta do servidor foi mandada por este computador; '' se não foi. */
const cnMinha = (id) => { const pre = cnIdLa(''); return pre && String(id || '').startsWith(pre) ? id.slice(pre.length) : ''; };
const CN_CEL_SO_LA = 'isso só se faz no celular, porque este computador usa o conector dele';
const cnCelMeus = new Set(); // caminhos da fila que já se sabe que são deste computador
function cnCelPode(metodo, caminho, corpo) {
  if (metodo === 'GET' && ['/api/cofre', '/api/novas'].includes(caminho)) return true;
  if (metodo === 'POST' && ['/api/cofre/destravar', '/api/cofre/trancar', '/api/cofre/tempo'].includes(caminho)) return !(corpo && 'minutos' in corpo); // o tempo é o do celular
  return caminho.startsWith('/api/consulta/' + cnIdLa('')) || (metodo === 'DELETE' && cnCelMeus.has(caminho));
}

const cnChamar = (metodo, qid, corpo) => cnPedir(metodo, '/api/consulta/' + cnIdLa(qid), corpo);
async function cnPedir(metodo, caminho, corpo) {
  const cel = cnCel();
  if (cel && !cnCelPode(metodo, caminho, corpo)) throw new Error(CN_CEL_SO_LA);
  return cnPedirCom(cel ? cel.chave : cnChave(), metodo, caminho, corpo);
}
async function cnPedirCom(chave, metodo, caminho, corpo) {
  const cab = { Authorization: 'Bearer ' + chave }, foto = corpo instanceof Blob;
  if (corpo) cab['Content-Type'] = foto ? 'image/jpeg' : 'application/json';
  const r = await fetch(SERVIDOR_CONECTOR + caminho, { method: metodo, headers: cab, body: corpo ? (foto ? corpo : JSON.stringify(corpo)) : undefined });
  if (!r.ok) throw Object.assign(new Error('o servidor respondeu ' + r.status), { status: r.status });
  return r.json();
}

/** As cartas de uma tiragem guardada, com os ids, para o conector contar, comparar e tirar esclarecedora. Tiragem pela metade fica só no texto. */
function cnCartas(x) {
  const h = x.k === 'leitura' && historico.find((l) => l.id === x.id);
  if (!h || !(h.cartas || []).length || !h.cartas.every(Boolean)) return {};
  const pos = (h.tiragem && h.tiragem.pos) || [];
  return { baralho: h.baralhoId, cartas: h.cartas.map((c, i) => ({ id: c.id, nome: c.nome, invertida: !!c.inv, papel: (pos[i] && pos[i].papel) || '' })), ligada: h.ligada };
}
function cnPacote(q) {
  return {
    consulente: csNomeDe(q), data: csData(q.data), pergunta: q.pergunta || '', recado: q.recado || '', nota: q.nota || '', proxima: q.proxima || '', mensagem: q.mensagem || '',
    itens: csItensDe(q).map((x) => Object.assign({ id: x.id, k: x.k, oraculo: csNomeOraculo(x.tipo), titulo: x.titulo, pergunta: x.pergunta || '', texto: lpSemNascimento(q, x.texto), recado: x.recado || '', nota: x.nota || '' }, cnCartas(x)))
  };
}
/** Os campos que a revisão pode mudar, como estão agora: 'recado' (da consulta) e 'idDoResultado|recado'. */
function cnCampos(q) {
  const p = cnPacote(q), c = { recado: p.recado, nota: p.nota, proxima: p.proxima, mensagem: p.mensagem };
  p.itens.forEach((i) => ['pergunta', 'recado', 'nota', 'texto'].forEach((k) => { c[i.id + '|' + k] = i[k]; }));
  return c;
}

/** Aplica uma revisão pronta. O que foi mudado nos dois lados só troca se a pessoa confirmar. envio e guardarEnvio: da caixa de onde ela veio. */
async function cnAplicar(q, revisao, envio = cnEnviadas()[q.id], guardarEnvio = cnGuardarEnvio, auto = null, de = 'o Claude') {
  const agora = cnCampos(q), mudancas = [];
  Object.entries(revisao.campos || {}).forEach(([k, v]) => mudancas.push({ chave: k, campo: k, valor: v }));
  Object.entries(revisao.itens || {}).forEach(([id, campos]) => Object.entries(campos).forEach(([k, v]) => mudancas.push({ chave: id + '|' + k, id, campo: k, valor: v })));
  const antes = envio.aplicadas || {}; // o que uma revisão anterior já trouxe não volta
  const validas = mudancas.filter((m) => m.chave in agora && agora[m.chave] !== m.valor && antes[m.chave] !== m.valor);
  const conflito = (m) => agora[m.chave] !== (envio.campos[m.chave] || '');
  let trocar = true;
  const n = validas.filter(conflito).length;
  if (n && auto) throw new GaEspera('você mudou a mesma parte aqui');
  if (n) trocar = await perguntar('Você mudou ' + csPlural(n, 'campo', 'campos') + ' neste aparelho depois de mandar a consulta. Trocar pelo que veio revisado? Se não, o resto da revisão entra assim mesmo.', { sim: 'Trocar' });
  let feitas = 0;
  rgCom({ frase: 'Revisão na consulta de ' + csNomeDe(q) + ', ' + csData(q.data) + '.', op: 'revisao', de }, () => {
    validas.forEach((m) => {
      if (conflito(m) && !trocar) return;
      if (!m.id) q[m.campo] = m.valor;
      else {
        const x = csItensDe(q).find((i) => i.id === m.id);
        if (!x) return;
        if (x.k === 'leitura') csGravarLeitura(x.id, { [m.campo === 'nota' ? 'notas' : m.campo]: m.valor });
        else csGravarItem(x, { [m.campo]: m.valor });
      }
      if (m.campo === 'proxima') q.proximaFeita = false;
      feitas++;
    });
    csSalvarQ();
    const aplicadas = Object.assign({}, antes);
    mudancas.forEach((m) => { aplicadas[m.chave] = m.valor; });
    guardarEnvio(q.id, { campos: cnCampos(q), vista: revisao.quando, aplicadas });
  });
  return feitas;
}

let cnOcupado = false;
/** Busca a revisão da consulta aberta. calado: só fala quando há novidade. */
async function cnBuscar(calado) {
  const q = consultas.find((x) => x.id === csVendoQ);
  if (!q || cnOcupado || !cnEnviadas()[q.id]) return 0;
  cnOcupado = true;
  try {
    const r = await cnChamar('GET', q.id);
    const envio = cnEnviadas()[q.id];
    if (!r.revisao || r.revisao.quando === envio.vista) {
      if (!calado) falar(r.existe ? 'Ainda não há revisão pronta.' : 'Essa consulta não está mais no servidor. Mande de novo.', true);
      return 0;
    }
    if (r.revisao.cif && cnCel()) await fcGarantir(); // a senha pode ter mudado no celular
    if (telaAtual !== 'consulta' || csVendoQ !== q.id) return 0;
    csGravarCamposConsulta();
    const n = await cnAplicar(q, await fcAbrirSelo(r.revisao));
    PREPARAR.consulta();
    falar(n ? 'A revisão do Claude entrou: ' + csPlural(n, 'campo mudado', 'campos mudados') + '. Confira e toque em Mandar o arquivo.' : 'A revisão chegou e não mudou nada aqui.', true);
    return n;
  } catch (e) {
    if (!calado) falar('Não consegui buscar a revisão: ' + (e.message || 'sem internet') + '.', true);
    return 0;
  } finally { cnOcupado = false; }
}

async function cnMandar() {
  const q = consultas.find((x) => x.id === csVendoQ);
  if (!q || cnOcupado) return;
  csGravarCamposConsulta();
  await cnBuscar(true); // uma revisão pronta e não aplicada não se perde
  cnOcupado = true;
  try {
    if (cnCel() || fcCofre()) await fcGarantir(); // com senha criada, a consulta também vai cifrada
    await cnChamar('PUT', q.id, await fcSelar(cnPacote(q)));
    cnGuardarEnvio(q.id, { campos: cnCampos(q), vista: 0 });
    cnMostrar(q);
    falar((csItensDe(q).length ? 'Consulta enviada.' : 'Consulta enviada, só com a pergunta e as anotações: ainda não há resultados.') + ' Peça ao Claude: abra a consulta de ' + (csNomeDe(q) || 'hoje') + '.' + (fcCofre() ? ' Antes, destrave em Perfil e ajustes, Assistentes, Claude, ou diga a senha.' : ''), true);
  } catch (e) {
    falar('Não consegui enviar: ' + (e.message || 'sem internet') + '.', true);
  } finally { cnOcupado = false; }
}

function cnMostrar(q) {
  const enviada = !!(q && cnEnviadas()[q.id]);
  $('cc-ajuda').hidden = csEhEu(q);
  $('cc-claude-buscar').hidden = !enviada || csEhEu(q);
  $('cc-claude-tirar').hidden = !enviada || csEhEu(q);
}

const prepararConsultaAntesConector = PREPARAR.consulta;
PREPARAR.consulta = () => {
  prepararConsultaAntesConector();
  const q = consultas.find((x) => x.id === csVendoQ);
  if (!q) return;
  cnMostrar(q);
  if (!cnOcupado) setTimeout(() => cnBuscar(true), 400);
};
document.addEventListener('visibilitychange', () => { if (!document.hidden && telaAtual === 'consulta') cnBuscar(true); });

// o mesmo botão das outras telas: a revisão desta consulta e tudo o mais que espera
$('cc-claude-buscar').onclick = async () => { if (!fcCofre() && !cnCel()) { await cnBuscar(false); return; } const n = await cnBuscar(true); await fcBuscar(n ? 'A revisão do Claude entrou: ' + csPlural(n, 'campo mudado', 'campos mudados') + '. Confira e toque em Mandar o arquivo' : ''); };
$('cc-claude-tirar').onclick = async () => {
  const q = consultas.find((x) => x.id === csVendoQ);
  if (!q || !(await perguntar('Apagar esta consulta do servidor? Aqui no aparelho ela continua.', { sim: 'Apagar do servidor' }))) return;
  try { await cnChamar('DELETE', q.id); cnGuardarEnvio(q.id, null); cnMostrar(q); falar('Apaguei do servidor.'); $('cc-titulo').focus(); }
  catch (e) { falar('Não consegui apagar: ' + (e.message || 'sem internet') + '.', true); }
};

$('cf-claude-copiar').onclick = () => {
  if (cnCel()) { falar('O endereço em uso é o do celular. Copie no celular.', true); return; }
  falar(A.copiarTexto(SERVIDOR_CONECTOR + '/mcp/' + cnChave()) ? 'Endereço do conector copiado. É secreto: cole só nos conectores do claude.ai.' : 'Não consegui copiar.', true);
};
$('cf-claude-trocar').onclick = async () => {
  if (cnCel()) { falar('O endereço em uso é o do celular. Troque no celular.', true); return; }
  if (!(await perguntar('Trocar o endereço? O antigo para de receber consultas deste aparelho, as fichas, as consultas feitas no Claude e os baralhos que você mandou saem de lá, e você terá de colar o novo no claude.ai.', { sim: 'Trocar' }))) return;
  // os baralhos não vencem sozinhos: sem apagar com a chave antiga, ficariam lá para sempre
  try {
    for (const id of Object.keys(cnBaralhos())) await cnTirarBaralho(id);
    await cnPedir('DELETE', '/api/memoria');
    await cnPedir('DELETE', '/api/retrato');
    if (fcCofre()) await cnPedir('DELETE', '/api/cofre');
  } catch (e) { falar('Não troquei: não consegui apagar tudo do endereço antigo, ' + (e.message || 'sem internet') + '. Tente de novo.', true); return; }
  localStorage.removeItem(CN_CHAVE);
  const tinhaSenha = !!fcCofre();
  fcEsquecer(); localStorage.removeItem(FC_ZERADO); fnReenviar();
  falar('Endereço trocado. Copie o novo e cole no claude.ai.' + (tinhaSenha ? ' Para as fichas, crie a senha de novo.' : ''), true);
};

// ---------------------------------------------------------------- baralhos próprios no Claude
const CN_BARALHOS = 'anima.conectorBaralhos'; // {id: quando foi mandado}; fora da cópia, como a chave
const cnBaralhos = () => guardado(CN_BARALHOS, {});
function cnAnotarBaralho(id, quando) { const t = cnBaralhos(); if (quando) t[id] = quando; else delete t[id]; guardar(CN_BARALHOS, t); }
async function cnTirarBaralho(id) { await cnPedir('DELETE', '/api/baralho/' + id); cnAnotarBaralho(id, 0); }

const CN_BD_AJUDA = $('bd-claude-exp').textContent;
let cnMandandoBaralho = false;
/** Manda nomes, descrições e só as fotos novas ou mudadas. Se cair no meio, mandar de novo continua de onde parou. pedir e anotar: da caixa para onde vai. */
async function cnMandarBaralho(b, pedir = cnPedir, anotar = cnAnotarBaralho) {
  const cartas = cartasDoMonte(b), versao = (c) => String(b.fotos[c.id].v || 1);
  const r = await pedir('PUT', '/api/baralho/' + b.id, { nome: b.nome, prop: b.proporcao, cartas: cartas.map((c) => ({ id: c.id, nome: c.nome, descricao: c.descricao || '', grupo: grupoDaCarta(b, c), foto: temFoto(b, c) })) });
  anotar(b.id, Date.now());
  const faltam = cartas.filter((c) => temFoto(b, c) && r.fotos[c.id] !== versao(c));
  let ruins = 0;
  for (const [i, c] of faltam.entries()) {
    const foto = await blobDaImagem(urlCarta(b, c), 700);
    if (foto) await pedir('PUT', '/api/baralho/' + b.id + '/foto/' + c.id + '?v=' + encodeURIComponent(versao(c)), foto);
    else ruins++;
    if ((i + 1) % 10 === 0 && i + 1 < faltam.length) falar('Foto ' + (i + 1) + ' de ' + faltam.length + '.');
  }
  return { cartas: cartas.length, ruins };
}

function cnMostrarBaralho() {
  const la = !!cnBaralhos()[baralhoAberto] && !cnCel();
  $('bd-claude').hidden = !!cnCel();
  $('bd-claude-exp').textContent = cnCel() ? 'Este computador usa o conector do celular, e só o celular manda baralhos, para um não trocar o do outro. Deixe este baralho disponível no Claude pelo celular.' : CN_BD_AJUDA;
  $('bd-claude').textContent = la ? 'Atualizar no Claude' : 'Deixar disponível no Claude';
  $('bd-claude-tirar').hidden = !la;
}
const prepararBaralhoAntesConector = PREPARAR.baralho;
PREPARAR.baralho = () => { prepararBaralhoAntesConector(); cnMostrarBaralho(); };

/** Tira do servidor os baralhos que já foram apagados daqui. Sem internet, tenta de novo quando a lista de baralhos abrir. */
async function cnLimparBaralhos() {
  if (cnCel()) return;
  for (const id of Object.keys(cnBaralhos())) if (!acharBaralho(id)) { try { await cnTirarBaralho(id); } catch (e) { return; } }
}
const prepararBaralhosAntesConector = PREPARAR.baralhos;
PREPARAR.baralhos = () => { prepararBaralhosAntesConector(); cnLimparBaralhos(); };

$('bd-claude').onclick = async () => {
  const b = acharBaralho(baralhoAberto);
  if (!b || b.embutido) return;
  if (cnMandandoBaralho) { falar('Ainda estou mandando um baralho. Espere terminar.', true); return; }
  if (!cartasDoMonte(b).length) { falar('Este baralho ainda não tem cartas.', true); return; }
  cnMandandoBaralho = true;
  falar('Mandando o baralho. Deixe o app aberto até eu avisar.', true);
  try {
    const r = await cnMandarBaralho(b);
    falar('Pronto. ' + b.nome + ' está disponível no Claude, com ' + csPlural(r.cartas, 'carta', 'cartas') + '.' + (r.ruins ? ' ' + csPlural(r.ruins, 'foto não abriu e ficou', 'fotos não abriram e ficaram') + ' de fora.' : ''), true);
  } catch (e) {
    falar('Não consegui mandar tudo: ' + (e.message || 'sem internet') + '. Toque de novo para continuar de onde parou.', true);
  } finally { cnMandandoBaralho = false; if (telaAtual === 'baralho') cnMostrarBaralho(); }
};
$('bd-claude-tirar').onclick = async () => {
  const id = baralhoAberto;
  if (cnMandandoBaralho) { falar('Ainda estou mandando um baralho. Espere terminar.', true); return; }
  if (!(await perguntar('Tirar este baralho do Claude? Aqui no aparelho ele continua.', { sim: 'Tirar' }))) return;
  try { await cnTirarBaralho(id); cnMostrarBaralho(); $('bd-claude').focus(); falar('Tirei do Claude.', true); }
  catch (e) { falar('Não consegui tirar: ' + (e.message || 'sem internet') + '.', true); }
};
const apagarBaralhoAntesConector = $('bd-apagar').onclick;
$('bd-apagar').onclick = async () => { await apagarBaralhoAntesConector(); cnLimparBaralhos(); };
