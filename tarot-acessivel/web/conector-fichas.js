// Ânima: fichas e consultas no conector do Claude. Carregado depois de conector.js (usa cnPedir, cnChave) e de cofre-cripto.js.
//
// Regras:
//   Nada vai sem a pessoa ligar "Mandar as fichas" (por perfil de oraculista, desligado de fábrica).
//   A ficha sai daqui já cifrada. O servidor só abre com a senha, ditada no chat, ou com o botão Destravar, pelo tempo escolhido aqui.
//   A senha não fica guardada no aparelho, só a chave que sai dela, e nada disso entra na cópia de segurança.
//   Consulta criada pelo Claude entra uma vez só (o id vem do servidor). Buscar de novo só completa o que mudou lá
//   e não passa por cima do que a pessoa escreveu aqui. Consulta apagada aqui não volta.
'use strict';

const FC_COFRE = 'anima.conectorCofre'; // {sal, prova, k}
const FC_OPC = 'anima.conectorFichasCfg'; // {perfil: {mandar, nasc, notas, historico}}
const FC_FORAM = 'anima.conectorFichas'; // {consulente: {h: resumo do que foi, p: perfil}}
const FC_ZERADO = 'anima.conectorZerado', FC_QUANDO = 'anima.conectorFichasQuando';
const FC_VINDAS = 'tarot.conectorVindas'; // {consulta: {quando, campos}}: vai na cópia, junto com as consultas
const FC_MAX = 250000;

const fcCofre = () => { const c = cnCel(); return c ? (c.k ? { sal: c.sal, k: c.k } : null) : guardado(FC_COFRE, null); };
const fcOpc = (p) => Object.assign({ mandar: false, nasc: true, notas: true, historico: true }, guardado(FC_OPC, {})[p || perfilId]);
function fcGuardarOpc(o) { const t = guardado(FC_OPC, {}); t[perfilId] = Object.assign(fcOpc(), o); guardar(FC_OPC, t); }
/** O nome de todo botão que traz do conector o que foi feito na conversa. Um só, em todas as telas. */
const FC_BUSCAR = 'Buscar do Claude';
const fcHora = (t) => new Date(t).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
const fcErro = (e) => (e && e.message) || 'sem internet';
/** Cifra o que vai para o servidor, se já houver senha. */
const fcSelar = async (o) => (fcCofre() ? { cif: await cofreCifrar(fcCofre().k, o) } : o);
const fcAbrirSelo = async (o) => (o && o.cif ? Object.assign(await cofreDecifrar(fcCofre().k, o.cif), { quando: o.quando }) : o);

/** Esquece o que este aparelho sabia do servidor. Fichas, consultas e baralhos daqui não mudam. */
function fcEsquecer() {
  if (cnCel()) return; // usando o conector do celular, o que é do conector deste computador fica parado e inteiro
  [FC_COFRE, FC_FORAM, FC_QUANDO, CN_ENVIADAS, CN_BARALHOS, MM_MANDAR, GA_MANDAR, GA_FORAM].concat(LC_ENVIOS.map((e) => e.foi)).forEach((k) => localStorage.removeItem(k));
  const t = guardado(FC_OPC, {});
  Object.keys(t).forEach((p) => { t[p].mandar = false; });
  guardar(FC_OPC, t);
  fnLojaDesligar(); lcQuieto(); // mandar de novo o que é da loja, só ligando de novo; a permissão de publicar é revogada
}
/** O estado do servidor. Se foi zerado (por aqui ou na conversa), o app para de mandar. */
/** Quanto tempo o cofre fica destravado, em minutos. */
const FC_TEMPOS = { 30: '30 minutos', 120: '2 horas', 480: '8 horas', 1440: '24 horas' };
const FC_TEMPO = 'anima.claude.tempo'; // um só para o aparelho: a senha e o cofre valem para todos os perfis
const fcTempo = () => FC_TEMPOS[guardado(FC_TEMPO, 30)] ? Number(guardado(FC_TEMPO, 30)) : 30;
const fcTempoFala = () => FC_TEMPOS[cnCel() ? (fcUltimo && FC_TEMPOS[fcUltimo.minutos] ? fcUltimo.minutos : 30) : fcTempo()];
async function fcEstado() {
  const cel = cnCel(), e = await cnPedir('GET', '/api/cofre'), sabia = guardado(FC_ZERADO, 0);
  if (cel) {
    // zerado no celular ou na conversa: a senha e o que foi mandado daqui não valem mais
    if (e.zerado !== cel.zerado && cnCel()) { localStorage.removeItem(CN_CEL_ENV); guardar(CN_CEL, { chave: cel.chave, marca: cel.marca, zerado: e.zerado }); }
    return e;
  }
  if (e.zerado !== sabia) { fcEsquecer(); guardar(FC_ZERADO, e.zerado); }
  return e;
}
/** Garante que a senha está no servidor (ele a apaga depois de 30 dias sem uso). Devolve false se não há senha aqui. */
async function fcGarantir() {
  const e = await fcEstado(), c = fcCofre();
  if (cnCel()) {
    if (!e.existe) { if (c) guardar(CN_CEL, Object.assign(cnCel(), { sal: undefined, k: undefined })); return false; }
    // a senha é do celular: aqui ela só se confere, nunca se cria nem se troca
    const vale = c && (e.sal ? e.sal === c.sal : await cnPedir('POST', '/api/cofre/tempo', { k: c.k }).then(() => true, (x) => { if (x.status === 403) return false; throw x; }));
    if (!vale) {
      if (c && cnCel()) guardar(CN_CEL, Object.assign(cnCel(), { sal: undefined, k: undefined })); // a tela passa a pedir a nova
      throw new Error(c ? 'a senha das fichas mudou no celular. Escreva a nova em Perfil e ajustes, Assistentes, Claude, Usar o conector do celular' : 'falta a senha das fichas, a que foi criada no celular. Escreva em Perfil e ajustes, Assistentes, Claude, Usar o conector do celular');
    }
    return true;
  }
  if (!c) return false;
  if (!e.existe) { [FC_FORAM, LC_FOI].forEach((x) => localStorage.removeItem(x)); await cnPedir('PUT', '/api/cofre', Object.assign({ minutos: fcTempo() }, c)); }
  return true;
}

// ---------------------------------------------------------------- mandar as fichas
const fcDataHora = (t) => isoDoDia(t) + ' ' + fcHora(t);
const fcResultado = (x, o) => Object.assign({ id: x.id, oraculo: csNomeOraculo(x.tipo), titulo: x.titulo, data: fcDataHora(x.data), pergunta: x.pergunta || '', texto: x.qid ? lpSemNascimento(consultas.find((q) => q.id === x.qid), x.texto) : x.texto, recado: x.recado || '' }, cnCartas(x), o.notas ? { anotacao: x.nota || '' } : {});
function fcMontar(c, o) {
  const f = { nome: c.nome, perfil: perfilId, quem_atende: (CFG.oraculista || '').trim() };
  const doApp = (k) => (c[k] && !(c.nascLoja && c.nascLoja[k] === c[k]) ? c[k] : ''); // o que a pessoa contou na loja fica só aqui
  if (o.nasc) Object.assign(f, { nascimento: doApp('nasc'), hora: doApp('hora'), lugar: doApp('lugar') });
  if (o.notas) f.anotacoes = c.notas || '';
  if (!o.historico) return f;
  f.consultas = []; f.tiragens_avulsas = [];
  let tamanho = 0;
  const cabe = (lista, x) => { tamanho += JSON.stringify(x).length; if (tamanho > FC_MAX) f.cortado = 'As mais antigas ficaram de fora, por tamanho.'; else lista.push(x); };
  csConsultasDe(c.id).forEach((q) => cabe(f.consultas, Object.assign({ id: q.id, data: fcDataHora(q.data), tema: q.tema || '', pergunta: q.pergunta || '', recado: q.recado || '', mensagem: q.mensagem || undefined, resultados: csItensDe(q).map((x) => fcResultado(x, o)) }, o.notas ? { anotacao: q.nota || '', proxima: q.proxima || '' } : {})));
  csTiragensAvulsas(c.id).sort((a, b) => b.data - a.data).forEach((h) => cabe(f.tiragens_avulsas, fcResultado(csItemDeLeitura(h, ''), o)));
  return f;
}
async function fcResumo(t) { return cofreB64(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(t))); }

let fcOcupado = false;
/** Manda só as fichas novas ou mudadas e tira as que não devem mais estar lá. Devolve {foram, sairam, total}. */
async function fcSincronizar() {
  const k = fcCofre().k, o = fcOpc();
  const vao = o.mandar ? consulentes.filter((c) => !c.semClaude) : [], ids = new Set(vao.map((c) => c.id));
  const anotar = (id, v) => { const t = guardado(FC_FORAM, {}); if (v) t[id] = v; else delete t[id]; guardar(FC_FORAM, t); };
  let foram = 0, sairam = 0;
  for (const [id, v] of Object.entries(guardado(FC_FORAM, {}))) {
    if (v.p === perfilId ? ids.has(id) : perfis.some((p) => p.id === v.p)) continue;
    await cnPedir('DELETE', '/api/ficha/' + id); anotar(id); sairam++;
  }
  for (const c of vao) {
    const f = fcMontar(c, o), h = await fcResumo(k + JSON.stringify(f)), antes = guardado(FC_FORAM, {})[c.id];
    if (antes && antes.h === h) continue;
    const resumo = { nome: f.nome, nascimento: f.nascimento, perfil: f.perfil, quem_atende: f.quem_atende, consultas: f.consultas && f.consultas.length, ultima_atividade: o.historico ? isoDoDia(csUltimaAtividade(c)) : undefined };
    await cnPedir('PUT', '/api/ficha/' + c.id, { resumo: await cofreCifrar(k, resumo), ficha: await cofreCifrar(k, f) });
    anotar(c.id, { h, p: perfilId }); foram++;
  }
  guardar(FC_QUANDO, Date.now());
  return { foram, sairam, total: vao.length };
}
/** calado: na tela inicial, sem falar nada. */
async function fcMandar(calado) {
  if (cnCel()) { if (!calado) falar('As fichas só vão pelo celular: ' + CN_CEL_SO_LA + '.', true); return false; }
  if (fcOcupado) { if (!calado) falar('Ainda estou mandando ou buscando. Espere terminar.', true); return false; }
  if (!fcCofre()) { if (!calado) falar('Crie a senha primeiro.', true); return false; }
  fcOcupado = true;
  if (!calado) falar('Mandando as fichas.');
  try {
    if (!(await fcGarantir())) { if (!calado) falar('O conector foi zerado. Crie a senha de novo.', true); return false; }
    const r = await fcSincronizar();
    if (!calado) falar((r.foram ? csPlural(r.foram, 'ficha mandada', 'fichas mandadas') + '.' : 'Nada novo para mandar.') + (r.sairam ? ' ' + csPlural(r.sairam, 'ficha saiu', 'fichas saíram') + ' do servidor.' : '') + ' ' + csPlural(r.total, 'ficha disponível', 'fichas disponíveis') + ' para o Claude.', true);
    return true;
  } catch (e) {
    if (!calado) falar('Não consegui mandar tudo: ' + fcErro(e) + '. Toque em Mandar agora para continuar.', true);
    return false;
  } finally { fcOcupado = false; if (telaAtual === 'claude') fcMostrar(); }
}

// ---------------------------------------------------------------- buscar as consultas criadas pelo Claude
const fcSemRepetir = (t) => String(t || '').replace(/(, apoio){2,}$/i, ', apoio');
function fcPosicoes(i) {
  const n = i.cartas.length, t = TIRAGENS.find((x) => x.id === i.tiragem);
  // sem tiragem do app: até 5 numa linha; acima disso, linhas de tamanho parecido
  const pos = t && t.pos && t.pos.length === n ? t.pos.map((p) => Object.assign({}, p))
    : t && t.europeu ? gruposEuropeu(n - 1).map((grupo, x) => ({ x, y: 0, grupo })) : emGrade(n, i.por_linha ? i.por_linha : n <= 5 ? n : n > 27 ? 9 : Math.ceil(n / Math.ceil(n / 5)));
  i.cartas.forEach((c, k) => { if (c.papel) pos[k].papel = c.papel; });
  return { id: t ? t.id : 'livre', nome: fcSemRepetir(i.titulo), pos, explica: (t && t.explica) || '' };
}
function fcTiragem(i, q, c) {
  const b = acharBaralho(i.baralho);
  const l = { id: i.id, data: q.data, cliente: c.nome, nomeCompleto: c.nome, baralhoId: i.baralho, baralhoNome: b ? b.nome : i.nome_baralho, tiragem: fcPosicoes(i),
    cartas: i.cartas.map((x) => { const daqui = b && acharCarta(b, x.id); return { id: x.id, nome: daqui ? daqui.nome : x.nome, inv: !!x.invertida }; }),
    ordemTirada: i.cartas.map((_, n) => n), extras: 0, invertidas: i.cartas.some((x) => x.invertida), embaralhadas: 0, travado: true, v2: 1,
    consultaId: q.id, consulenteId: c.id, pergunta: i.pergunta, recado: i.recado, notas: i.nota };
  if (i.ligada) l.ligada = i.ligada; // carta esclarecedora: de que tiragem e de que carta
  if (c.nasc) l.nascimento = c.nasc;
  return l;
}
/** A imagem do mapa ou da sinastria, desenhada aqui com os mesmos dados. Sem ela, o texto continua valendo. */
async function fcRoda(i) {
  try {
    const calc = (v) => { const e = mptLer(v); return { e, r: mpCalcular({ ano: e.dt.y, mes: e.dt.m, dia: e.dt.d, hora: e.hora, min: e.min, fuso: e.fuso, lat: e.lat, lon: e.lon, casas: e.casas }) }; };
    const A = calc(i.dados.a), foto = (cv) => cv.toDataURL('image/jpeg', 0.88), novo = () => document.createElement('canvas'), urls = [];
    if (i.tipo === 'mapa') {
      const cv = novo(); await mprDesenhar(cv, A.r, i.titulo, i.texto.split('\n')[0].replace(/ Fuso:.*$/, '')); urls.push(foto(cv));
    } else {
      const B = calc(i.dados.b), nA = sntNome(i.dados.a, 1), nB = sntNome(i.dados.b, 2), capa = novo(), roda = novo();
      await snrCapa(capa, A.r, B.r, nA, nB); await snrBiroda(roda, A.r, B.r, nA, nB, snCalcular(A.r, B.r).aspectos);
      urls.push(foto(capa), foto(roda));
    }
    await csImgPut(i.id, urls);
  } catch (e) { /* fica só o texto */ }
}
/** Põe um resultado a mais (carta esclarecedora) numa consulta que já está aqui. Devolve false se ele já estava. */
function fcAcrescentar(q, i) {
  const tem = csItensDe(q), c = csConsulente(q.consulenteId) || { id: '', nome: '', nasc: '' };
  if (tem.some((x) => x.id === i.id)) return false;
  const data = Math.max(q.data, ...tem.map((x) => x.data)) + 1;
  if (i.k === 'item') { q.itens.push({ id: i.id, tipo: i.tipo, titulo: i.titulo, pergunta: i.pergunta, texto: i.texto, data, nota: i.nota, recado: i.recado }); if (i.dados) fcRoda(i); } else {
    historico.unshift(Object.assign(fcTiragem(i, q, c), { data }));
    if (historico.length > 300) historico.length = 300;
    guardar('tarot.historico', historico);
    if (q.oraculos && !q.oraculos.includes('cartas')) q.oraculos.push('cartas');
  }
  csSalvarQ();
  return true;
}
/** Se a consulta é de outro perfil deste aparelho. */
const fcDeOutroPerfil = (chave, id) => !!id && perfis.some((p) => { if (p.id === perfilId) return false; try { return (JSON.parse(localStorage.getItem(chaveReal(chave, p.id))) || []).some((x) => x.id === id); } catch (e) { return false; } });
/** Uma anotação ditada ou uma carta esclarecedora. Entra uma vez só. Devolve 'nota', 'carta', 'outro' (fica no servidor) ou ''. */
function fcReceberCaixa(id, x) {
  const vindas = guardado(FC_VINDAS, {});
  if (vindas[id]) return '';
  if (x.consulta_id === CS_EU) csParaMim(); // cada perfil tem a sua: entra na de quem buscou
  else if (fcDeOutroPerfil(CS_Q, x.consulta_id) || (!x.consulta_id && fcDeOutroPerfil(CS_C, x.consulente_id))) return 'outro';
  const q = x.consulta_id && consultas.find((y) => y.id === x.consulta_id), juntar = (a) => (a && a.trim() ? a.replace(/\s+$/, '') + '\n\n' : '') + x.texto;
  let r = '';
  if (x.tipo === 'tiragem') r = q && fcAcrescentar(q, x.item) ? (x.item.ligada ? 'carta' : 'resultado') : '';
  else if (q) { q.nota = juntar(q.nota); csSalvarQ(); r = 'nota'; } else {
    const c = csConsulente(gaFicha(x.consulente_id)); // a consulta foi apagada daqui: a anotação não se perde
    if (c) { c.notas = juntar(c.notas); csSalvarC(); r = 'nota'; }
  }
  vindas[id] = { quando: Date.now(), campos: {} };
  guardar(FC_VINDAS, vindas);
  return r;
}
const fcCampos = (n) => {
  const c = { recado: n.recado, nota: n.nota, proxima: n.proxima, mensagem: n.mensagem || '' };
  n.itens.forEach((i) => ['pergunta', 'recado', 'nota'].forEach((k) => { c[i.id + '|' + k] = i[k] || ''; }));
  return c;
};
function fcGravarCampo(q, chave, valor) {
  const [id, campo] = chave.includes('|') ? chave.split('|') : ['', chave];
  if (!id) { q[campo] = valor; if (campo === 'proxima') q.proximaFeita = false; return; }
  const it = q.itens.find((i) => i.id === id);
  if (it) it[campo] = valor; else csGravarLeitura(id, { [campo === 'nota' ? 'notas' : campo]: valor });
}
/** 'nova', 'mudou', 'conflito', 'outro' (de outro perfil) ou '' (nada a fazer). */
/** A ficha de quem ainda não tem ficha aqui. O id sai do que veio, para celular e computador criarem a mesma e a sincronia dos perfis não repetir. */
function fcFichaNova(id, n) {
  const c = csPorNome(n.consulente, true), certo = n.consulente_id && !guardado(GA_JUNTADAS, {})[n.consulente_id] ? n.consulente_id : 'c-' + id;
  if (idDeFicha(certo) && !csConsulente(certo)) { c.id = certo; csSalvarC(); }
  return c;
}
const idDeFicha = (id) => /^[A-Za-z0-9_-]{1,40}$/.test(id);
function fcReceber(id, quando, n) {
  if (n.perfil && n.perfil !== perfilId && perfis.some((p) => p.id === n.perfil)) return 'outro';
  const vindas = guardado(FC_VINDAS, {}), v = vindas[id], campos = fcCampos(n);
  const anotar = () => { vindas[id] = { quando, campos }; guardar(FC_VINDAS, vindas); };
  let q = consultas.find((x) => x.id === id);
  if (q || v) {
    if (v && v.quando === quando) return '';
    let mudou = 0, meus = 0;
    if (q && v) {
      // resultado que não veio da outra vez (o que veio e foi apagado aqui não volta)
      n.itens.forEach((i) => { if (!((i.id + '|pergunta') in v.campos) && fcAcrescentar(q, i)) mudou++; });
      const agora = cnCampos(q);
      Object.entries(campos).forEach(([k, novo]) => {
        if (novo === v.campos[k] || !(k in agora) || agora[k] === novo) return; // não mudou lá, saiu daqui ou já está igual
        if (agora[k] !== (v.campos[k] || '')) { meus++; return; } // a pessoa escreveu aqui: fica o dela
        fcGravarCampo(q, k, novo); mudou++;
      });
      if (mudou) csSalvarQ();
    }
    anotar();
    return meus ? 'conflito' : mudou ? 'mudou' : '';
  }
  const c = csConsulente(gaFicha(n.consulente_id)) || csPorNome(n.consulente) || fcFichaNova(id, n);
  if (n.nascimento && !c.nasc) { c.nasc = n.nascimento; csSalvarC(); }
  let data = n.criada;
  if (n.data) { const [a, m, d, h, min] = n.data.split(/[- :]/).map(Number); data = new Date(a, m - 1, d, h || 0, min || 0).getTime(); }
  q = { id, consulenteId: c.id, data, pergunta: n.pergunta, tema: '', oraculos: Array.from(new Set(n.itens.map((i) => (i.k === 'item' ? i.tipo : 'cartas')))), itens: [], nota: n.nota, recado: n.recado, proxima: n.proxima, mensagem: n.mensagem || '', encerrada: data, v2: 1 };
  // as cartas entram primeiro: se faltar espaço no meio, buscar de novo começa do zero sem repetir
  const ids = new Set(n.itens.map((i) => i.id)), tiragens = [];
  n.itens.forEach((i, k) => {
    if (i.k !== 'item') { tiragens.push(Object.assign(fcTiragem(i, q, c), { data: data + k })); return; }
    q.itens.push({ id: i.id, tipo: i.tipo, titulo: i.titulo, pergunta: i.pergunta, texto: i.texto, data: data + k, nota: i.nota, recado: i.recado });
    if (i.dados) fcRoda(i);
  });
  historico = tiragens.slice().reverse().concat(historico.filter((h) => !ids.has(h.id)));
  if (historico.length > 300) historico.length = 300;
  guardar('tarot.historico', historico);
  consultas.unshift(q); csSalvarQ();
  anotar();
  return 'nova';
}
/** antes: o que já entrou nesta mesma busca, para dizer junto. */
async function fcBuscar(antes, auto) {
  const falar = auto ? (t) => { auto.disse = t; } : window.falar; // na hora, quem fala é na-hora.js
  if (fcOcupado) { falar('Ainda estou mandando ou buscando. Espere terminar.', true); return; }
  const cel = !!cnCel();
  if (!cel && !fcCofre()) { falar('Crie a senha primeiro, em Perfil e ajustes, Assistentes, Claude.', true); return; }
  fcOcupado = true;
  falar('Buscando.');
  try {
    if (!(await fcGarantir())) { falar(cel ? 'O conector do celular está sem senha. Crie a senha no celular, em Perfil e ajustes, Assistentes, Claude, e depois escreva aqui.' : 'O conector foi zerado. Não há consultas para buscar.', true); return; }
    const { novas, caixa, pedidos } = await cnPedir('GET', '/api/novas');
    if (telaAtual === 'consulta') csGravarCamposConsulta();
    if (telaAtual === 'consulente') csGravarFicha(false);
    const conta = { resultado: 0, nova: 0, mudou: 0, conflito: 0, outro: 0, ruim: 0, nota: 0, carta: 0, deLa: 0 }, nomes = new Set();
    for (const x of novas.sort((a, b) => a.quando - b.quando)) {
      let n; try { n = await cofreDecifrar(fcCofre().k, x.cif); } catch (e) { conta.ruim++; continue; }
      const r = rgCom({ frase: 'Consulta de ' + (n.consulente || 'Para mim') + ', completada na conversa.', op: 'consulta', de: 'o Claude' }, () => fcReceber(x.id, x.quando, n));
      if (r) conta[r]++;
      if (r === 'nova') nomes.add(n.consulente);
    }
    for (const x of (caixa || []).sort((a, b) => a.quando - b.quando)) {
      let n; try { n = await cofreDecifrar(fcCofre().k, x.cif); } catch (e) { conta.ruim++; continue; }
      // o que é de uma consulta mandada por um computador espera aquele computador; o resto espera o celular
      const minha = cel && cnMinha(n.consulta_id);
      if (cel ? !minha : cnDeComputador(n.consulta_id)) { conta.deLa++; continue; }
      if (minha) { n.consulta_id = minha; cnCelMeus.add('/api/caixa/' + x.id); }
      const r = rgCom({ frase: 'Anotação ou carta da conversa.', op: 'caixa', de: 'o Claude' }, () => fcReceberCaixa(x.id, n));
      if (r) conta[r]++;
      if (r !== 'outro') await cnPedir('DELETE', '/api/caixa/' + x.id);
    }
    const mudancas = await gaReceberPedidos(pedidos || [], GA_CLAUDE, auto);
    const lembretes = await mmSincronizar().catch(() => 0);
    if (!auto && (telaAtual === 'consulentes' || telaAtual === 'consulente' || telaAtual === 'consulta')) PREPARAR[telaAtual]();
    if (auto && conta.outro) auto.espera.push({ id: 'outro', frase: csPlural(conta.outro, 'consulta', 'consultas') + ' de outro perfil.', motivo: 'é de outro perfil' });
    const f = (typeof antes === 'string' && antes ? [antes] : []).concat(mudancas);
    if (conta.nova) f.push(csPlural(conta.nova, 'consulta nova', 'consultas novas') + ': ' + Array.from(nomes).join(', ') + '. Abra em Consulentes');
    if (conta.mudou) f.push(csPlural(conta.mudou, 'consulta completada', 'consultas completadas'));
    if (conta.carta) f.push(csPlural(conta.carta, 'carta esclarecedora entrou', 'cartas esclarecedoras entraram'));
    if (conta.resultado) f.push(csPlural(conta.resultado, 'resultado a mais entrou', 'resultados a mais entraram'));
    if (conta.nota) f.push(csPlural(conta.nota, 'anotação ditada entrou', 'anotações ditadas entraram'));
    if (lembretes) f.push('Agenda, diário, significados ou modelos: ' + csPlural(lembretes, 'mudança', 'mudanças'));
    if (conta.conflito) f.push('Em ' + csPlural(conta.conflito, 'consulta', 'consultas') + ', o que você escreveu aqui ficou no lugar do que mudou no Claude');
    if (conta.outro) f.push(csPlural(conta.outro, 'consulta é', 'consultas são') + ' de outro perfil. Abra o outro perfil e busque lá');
    if (conta.deLa) f.push(csPlural(conta.deLa, 'anotação ou carta espera', 'anotações ou cartas esperam') + (cel ? ' o celular. Busque lá' : ' o computador que mandou a consulta. Busque lá'));
    if (conta.ruim) f.push(csPlural(conta.ruim, 'consulta não abriu', 'consultas não abriram') + ' com a sua senha');
    if (auto) auto.feitas.push(...f);
    falar((f.length ? f.join('. ') + '.' : 'Nada novo.') + (cel && conta.nova ? ' No celular, elas também entram quando você buscar lá.' : ''), true);
    // o que mudou aqui volta para lá, em silêncio
    if (mudancas.length && !cel) { if (fcOpc().mandar || Object.keys(guardado(FC_FORAM, {})).length) await fcSincronizar().catch(() => {}); await gaSincronizar().catch(() => {}); }
  } catch (e) {
    if (auto) auto.erro = e;
    falar('Não consegui buscar: ' + fcErro(e) + '.', true);
  } finally { fcOcupado = false; }
}

// ---------------------------------------------------------------- a tela
let fcUltimo = null, fcRelogio = 0;
function fcDesenhar(e) {
  fcUltimo = e || fcUltimo;
  const c = fcCofre(), o = fcOpc(), s = fcUltimo, aberto = !!(c && s && s.aberto_ate > Date.now());
  $('fc-estado').textContent = cnCel() && !c ? (s && !s.existe ? 'O celular ainda não criou a senha das fichas.' : 'Falta a senha criada no celular. Escreva em Perfil e ajustes, Assistentes, Claude, Usar o conector do celular.') : !c ? 'Ainda não há senha. Sem ela, nenhuma ficha vai para o Claude.' : !s ? 'Senha criada. Não consegui falar com o servidor agora.'
    : s.bloqueado ? 'Bloqueado por 3 senhas erradas. Toque em Liberar e destravar.' : aberto ? 'Destravado até ' + fcHora(s.aberto_ate) + '.' : 'Trancado.';
  $('fc-senha').textContent = c ? 'Trocar a senha' : 'Criar a senha';
  $('fc-tempo').value = String(fcTempo());
  $('fc-destravar').textContent = (s && s.bloqueado ? 'Liberar e destravar por ' : 'Destravar por ') + fcTempoFala();
  $('fc-destravar').hidden = !c; $('fc-trancar').hidden = !aberto;
  $('fc-mandar').checked = o.mandar;
  $('fc-partes').hidden = !o.mandar;
  ['nasc', 'notas', 'historico'].forEach((k) => { $('fc-' + k).checked = o[k]; });
  const t = guardado(FC_QUANDO, 0), n = Object.keys(guardado(FC_FORAM, {})).length;
  $('fc-foram').textContent = n ? csPlural(n, 'ficha', 'fichas') + ' no servidor. Último envio em ' + csData(t) + ', ' + fcHora(t) + '.' : 'Nenhuma ficha no servidor.';
  $('fc-buscar').hidden = !c && !cnCel();
  clearTimeout(fcRelogio);
  if (aberto) fcRelogio = setTimeout(() => fcDesenhar(), s.aberto_ate - Date.now() + 500);
}
async function fcMostrar() { let e = null; try { e = await fcEstado(); } catch (x) { fcUltimo = null; } fcDesenhar(e); }
PREPARAR.claude = () => { fcDesenhar(); fcMostrar(); };

/** Um pedido por vez: toque repetido não manda duas vezes, e a falha é falada. */
const fcBotao = (id, fazer) => {
  $(id).onclick = async () => {
    if (fcOcupado) { falar('Ainda estou mandando ou buscando. Espere terminar.', true); return; }
    fcOcupado = true;
    let depois = null;
    try { depois = await fazer(); } catch (e) { falar('Não consegui: ' + fcErro(e) + '.', true); } finally { fcOcupado = false; }
    await fcMostrar();
    if ($(id).hidden && telaAtual === 'claude') $(cnCel() ? 'fc-destravar' : 'fc-senha').focus();
    if (depois) falar(depois, true);
  };
};
fcBotao('fc-senha', async () => {
  const antes = fcCofre();
  const s = await perguntar((antes ? 'Senha nova. A antiga deixa de valer. ' : '') + 'Use pelo menos ' + COFRE_MINIMO + ' letras ou números; três palavras soltas é uma boa. Maiúsculas, acentos e pontuação não contam. Não use senha de outro lugar: ela fica escrita na conversa com o Claude.', { campo: true, rotulo: 'Senha', sim: antes ? 'Trocar' : 'Criar' });
  if (s === null) return '';
  if (!cofreSenhaServe(s)) return 'Senha curta. Use pelo menos ' + COFRE_MINIMO + ' letras ou números. Nada mudou.';
  if (await muIgualADela(s)) return 'Esta é a senha da Muse. A do Claude precisa ser outra. Nada mudou.';
  if (await gpIgualADela(s)) return 'Esta é a senha do ChatGPT. A do Claude precisa ser outra. Nada mudou.';
  await fcEstado();
  const sal = cofreSal(), k = await cofreDerivar(s, sal), velho = fcCofre(), novo = { sal, prova: await cofreProva(k), k };
  // com a chave antiga, o servidor passa o que já está lá para a senha nova
  await cnPedir('PUT', '/api/cofre', Object.assign({ minutos: fcTempo() }, novo, velho ? { antiga: velho.k } : {}));
  guardar(FC_COFRE, novo);
  return (velho ? 'Senha trocada.' : 'Senha criada.') + ' No Claude, escreva: destranque com a senha, e a senha. Anote: o app não mostra de novo.';
});
fcBotao('fc-destravar', async () => {
  if (!(await fcGarantir())) return cnCel() ? 'O conector do celular está sem senha. Crie no celular.' : 'O conector foi zerado. Crie a senha de novo.';
  const r = await cnPedir('POST', '/api/cofre/destravar', Object.assign({ k: fcCofre().k }, cnCel() ? {} : { minutos: fcTempo() }));
  return 'Destravado até ' + fcHora(r.aberto_ate) + '. Depois tranca sozinho.';
});
$('fc-tempo').onchange = async () => {
  const m = Number($('fc-tempo').value);
  guardar(FC_TEMPO, m); fcDesenhar();
  if (!fcCofre()) { falar('Vale quando você criar a senha.', true); return; }
  try {
    await cnPedir('POST', '/api/cofre/tempo', { k: fcCofre().k, minutos: m });
    falar('Destravado passa a durar ' + fcTempoFala() + '.', true);
  } catch (e) { falar('Guardei aqui, mas não consegui avisar o conector: ' + fcErro(e) + '. Toque em Destravar para mandar.', true); }
  await fcMostrar();
};
fcBotao('fc-trancar', async () => { await cnPedir('POST', '/api/cofre/trancar'); return 'Trancado.'; });
fcBotao('fc-zerar', async () => {
  if (!(await perguntar('Zerar tudo no conector? Saem do servidor a senha, as fichas, as consultas, os baralhos que você mandou e os links de mesa feitos no Claude. Consulta feita no Claude que você ainda não buscou se perde. Neste aparelho nada é apagado.', { sim: 'Zerar' }))) return '';
  const r = await cnPedir('DELETE', '/api/cofre');
  fcEsquecer(); guardar(FC_ZERADO, r.zerado);
  return 'Zerado. Neste aparelho nada mudou.';
});
$('fc-agora').onclick = () => fcMandar(false);
$('fc-buscar').onclick = () => fcBuscar();
$('cs-claude-buscar').onclick = () => fcBuscar();
$('fc-mandar').onchange = async () => {
  const quer = $('fc-mandar').checked;
  const recusar = (t) => { $('fc-mandar').checked = !quer; falar(t, true); };
  if (fcOcupado) { recusar('Ainda estou mandando ou buscando. Espere terminar.'); return; }
  if (quer) {
    if (!fcCofre()) { recusar('Crie a senha primeiro.'); return; }
    if (!(await perguntar('Mandar as fichas de ' + csPlural(consulentes.filter((c) => !c.semClaude).length, 'consulente', 'consulentes') + ' deste perfil? São dados de outras pessoas. Vão cifradas, e o que o Claude ler fica no histórico da conversa.', { sim: 'Mandar' }))) { $('fc-mandar').checked = false; $('fc-mandar').focus(); return; }
    fcGuardarOpc({ mandar: true }); fcDesenhar();
    await fcMandar(false);
    return;
  }
  fcGuardarOpc({ mandar: false }); fcDesenhar();
  // desligar também tira do servidor; se falhar, a tela inicial tenta de novo
  if (await fcMandar(true)) falar('Desligado. As fichas deste perfil saíram do servidor.', true);
  else falar('Desligado, mas não consegui tirar as fichas do servidor agora. Vou tentar de novo quando a tela inicial abrir.', true);
};
['nasc', 'notas', 'historico'].forEach((k) => { $('fc-' + k).onchange = () => { fcGuardarOpc({ [k]: $('fc-' + k).checked }); falar('Vale no próximo envio. Toque em Mandar agora para mudar já.'); }; });

// ---------------------------------------------------------------- nas outras telas
const prepararConsulentesAntesFichas = PREPARAR.consulentes;
PREPARAR.consulentes = () => { prepararConsulentesAntesFichas(); $('cs-claude-buscar').hidden = !fcCofre() && !cnCel(); };
const prepararConsulenteAntesFichas = PREPARAR.consulente;
PREPARAR.consulente = () => {
  prepararConsulenteAntesFichas();
  const c = csConsulente(csVendoC);
  $('cn-sem-claude-caixa').hidden = !fcCofre() && !guardado(PN_HA, false);
  $('cn-sem-claude').checked = !!(c && c.semClaude);
};
$('cn-sem-claude').onchange = async () => {
  const c = csConsulente(csVendoC);
  if (!c) return;
  if ($('cn-sem-claude').checked) c.semClaude = true; else delete c.semClaude;
  csSalvarC(); const muse = await pmFichaMudou() + (c.semClaude ? await muDesautorizar(c.id) + await gpDesautorizar(c.id) : ''); if (c.semClaude) $('cn-muse').checked = $('cn-gpt').checked = false;
  if (cnCel()) { falar('Guardado neste computador. Quem manda fichas é o celular: marque lá também, ou sincronize os perfis.' + muse); return; }
  const la = !!guardado(FC_FORAM, {})[c.id];
  if (!c.semClaude) { falar((fcOpc().mandar ? 'Esta ficha volta no próximo envio.' : 'Certo. O envio das fichas está desligado.') + muse); return; }
  if (!la) { falar('Esta ficha não vai para o Claude, a Muse nem o ChatGPT.' + muse); return; }
  falar((await fcMandar(true) ? 'Esta ficha saiu do servidor.' : 'Não consegui tirar do servidor agora. Vou tentar de novo quando a tela inicial abrir.') + muse, true);
};
// ---------------------------------------------------------------- o padrão de jogo
// Um só, para todos os perfis: {principal, apoio, estilo, quando (a versão do servidor), sujo (mudou aqui e ainda não foi)}. Vai na cópia.
const PJ_CHAVE = 'tarot.padraoJogo';
const PJ_SEMPRE = 'Consulta de sempre';
const pjLer = () => guardado(PJ_CHAVE, null) || { principal: { baralho: 'rws', tiragem: 'tres', quantidade: 0, invertidas: false }, apoio: null, estilo: '', quando: 0 };
/** Troca com o conector: o que mudou aqui vai; senão, o que mudou na conversa vem. Devolve 'foi', 'veio' ou ''. */
async function pjSincronizar() {
  if (cnCel()) return '';
  const p = pjLer();
  if (p.sujo) { guardar(PJ_CHAVE, (await cnPedir('PUT', '/api/padrao', p)).padrao); return 'foi'; }
  const la = (await cnPedir('GET', '/api/padrao')).padrao;
  if (!la) { if (p.quando) guardar(PJ_CHAVE, Object.assign(p, { quando: 0 })); return ''; }
  if (la.quando === p.quando) return '';
  guardar(PJ_CHAVE, la);
  return 'veio';
}
function pjListas(pre, j) {
  const b = $(pre + '-baralho'), t = $(pre + '-tiragem');
  b.innerHTML = ''; t.innerHTML = '';
  const por = (sel, v, nome) => { const o = document.createElement('option'); o.value = v; o.textContent = nome; sel.appendChild(o); };
  BARALHOS.forEach((x) => por(b, x.id, x.nome));
  if (!acharBaralho(j.baralho)) por(b, j.baralho, 'Baralho que não está neste aparelho');
  por(t, '', 'Escolher a quantidade de cartas');
  TIRAGENS.filter((x) => x.pos || x.europeu).forEach((x) => por(t, x.id, x.nome));
  b.value = j.baralho; t.value = j.tiragem || '';
  $(pre + '-qtd').value = j.quantidade || 3; $(pre + '-invertidas').checked = !!j.invertidas;
  $(pre + '-qtd-caixa').hidden = !!t.value;
}
/** O id da consulta pronta marcada como a de sempre, ou ''. Se a de sempre mudou por outro lado (Claude, Muse, cópia), a marca não vale mais. */
const PJ_QUAL = 'tarot.padraoQual';
const pjMarcada = () => { const id = guardado(PJ_QUAL, ''); return id && pjIgual(mmPegar('modelos', id)) ? id : ''; };
function pjIgual(m) {
  const um = (j) => (j ? [j.baralho, j.tiragem || '', j.tiragem ? 0 : Number(j.quantidade) || 0, !!j.invertidas] : null), tudo = (x) => JSON.stringify([um(x.principal), um(x.apoio), (x.estilo || '').trim()]);
  return !!m && tudo(m) === tudo(pjLer());
}
/** Guarda a de sempre e manda ao conector. Sem internet, fica marcada para a próxima vez, e avisa. */
async function pjGravar(principal, apoio, estilo, qual) {
  guardar(PJ_QUAL, qual || '');
  guardar(PJ_CHAVE, { principal, apoio: apoio || null, estilo: estilo || '', quando: pjLer().quando, sujo: true });
  pjMostrar();
  try { await pjSincronizar(); } catch (e) { falar('Guardei aqui, mas não consegui mandar ao conector: ' + fcErro(e) + '. Vou tentar de novo quando esta tela abrir.', true); return false; }
  if (telaAtual === 'padrao-jogo') pjMostrar();
  return true;
}
let pjModelo = null; // null: o padrão; '' : modelo novo; id: o modelo que está na tela
function pjMostrar() {
  const m = pjModelo ? mmPegar('modelos', pjModelo) : null, p = pjModelo === null ? pjLer() : m || { principal: { baralho: 'rws', tiragem: 'tres', quantidade: 0 }, apoio: null, estilo: '' };
  $('pj-titulo').textContent = pjModelo === null ? 'A consulta de sempre' : m ? m.nome : 'Nova consulta pronta';
  $('pj-ajuda').hidden = pjModelo !== null; $('pj-nome-caixa').hidden = pjModelo === null;
  $('pj-nome').value = m ? m.nome : '';
  $('pj-salvar').textContent = pjModelo === null ? 'Salvar a consulta de sempre' : 'Salvar';
  $('pj-apagar').hidden = !m; $('pj-sempre').hidden = !m || pjMarcada() === pjModelo;
  pjListas('pj', p.principal); pjListas('pja', p.apoio || { baralho: 'rws', tiragem: '', quantidade: 3 });
  $('pj-apoio').checked = !!p.apoio; $('pj-apoio-caixa').hidden = !p.apoio;
  $('pj-estilo').value = p.estilo || '';
  $('pj-estado').textContent = m && pjMarcada() === pjModelo ? 'Esta é a sua consulta de sempre. O que você mudar aqui muda a de sempre também.' : cnCel() ? 'Este computador usa o conector do celular. No Claude, vale o que está no celular; o que mudar aqui fica só aqui.' : pjModelo !== null ? 'Na conversa, peça a consulta pelo nome dela.' : p.sujo ? 'Mudou aqui e ainda não foi para o conector.' : p.quando ? 'O conector está com ela.' : 'O conector ainda não tem a sua. Sem ele, valem três cartas do tarot, sem apoio.';
}
PREPARAR['padrao-jogo'] = async () => {
  pjMostrar();
  if (pjModelo !== null) return;
  try { if (await pjSincronizar() === 'veio' && telaAtual === 'padrao-jogo') { pjMostrar(); falar('A consulta de sempre mudou na conversa com o Claude. Já está aqui.'); } } catch (e) { /* sem internet: fica o daqui */ }
};
['pj', 'pja'].forEach((pre) => { $(pre + '-tiragem').onchange = () => { $(pre + '-qtd-caixa').hidden = !!$(pre + '-tiragem').value; }; });
$('pj-apoio').onchange = () => { $('pj-apoio-caixa').hidden = !$('pj-apoio').checked; };
/** Lê um jogo da tela; null se não dá para jogar (já avisou). */
function pjDaTela(pre) {
  const b = acharBaralho($(pre + '-baralho').value), t = TIRAGENS.find((x) => x.id === $(pre + '-tiragem').value), n = t ? 0 : Math.round(Number($(pre + '-qtd').value));
  const recusar = (msg, id) => { falar(msg, true); $(pre + id).focus(); return null; };
  if (!b) return recusar('Escolha um baralho deste aparelho.', '-baralho');
  const max = Math.min(78, cartasDoMonte(b).length);
  if (!t && !(n >= 1 && n <= max)) return recusar('Em ' + b.nome + ', a quantidade vai de 1 a ' + max + '.', '-qtd');
  if (t && t.pos && t.pos.length > max) return recusar(b.nome + ' não tem cartas para essa tiragem.', '-tiragem');
  if (t && t.europeu && (!contarGrupos(b).maior || contarGrupos(b).menor < 2)) return recusar('O método europeu é só para tarot, com arcanos maiores e menores.', '-tiragem');
  return { baralho: b.id, tiragem: t ? t.id : '', quantidade: n, invertidas: $(pre + '-invertidas').checked };
}
$('pj-salvar').onclick = async () => {
  if (cnMandandoBaralho) { falar('Ainda estou mandando um baralho. Espere terminar.', true); return; }
  const principal = pjDaTela('pj'), apoio = principal && $('pj-apoio').checked ? pjDaTela('pja') : null;
  if (!principal || ($('pj-apoio').checked && !apoio)) return;
  const estilo = $('pj-estilo').value.trim();
  if (pjModelo !== null) { const era = !!pjModelo && pjMarcada() === pjModelo; if (await mdSalvar(principal, apoio, estilo) && (!era || await pjGravar(principal, apoio, estilo, pjModelo))) await pjFaltam(principal, apoio, era ? 'Consulta de sempre salva' : 'Consulta pronta salva'); return; }
  if (await pjGravar(principal, apoio, estilo)) await pjFaltam(principal, apoio, 'Consulta de sempre salva');
};
/** Marca a consulta pronta que está na tela como a de sempre. A de sempre anterior, se só existia ali, vira uma consulta pronta: nada se perde. */
$('pj-sempre').onclick = async () => {
  const m = pjModelo && mmPegar('modelos', pjModelo); if (!m) return;
  let fica = '';
  if (guardado(PJ_CHAVE, null) && !pjMarcada() && !mmLista('modelos').some(pjIgual)) {
    const { principal, apoio, estilo } = pjLer(); let n = 1; while (mmPegar('modelos', 'de-sempre-anterior' + (n > 1 ? '-' + n : ''))) n++;
    fica = 'De sempre anterior' + (n > 1 ? ' ' + n : ''); mmGravar('modelos', 'de-sempre-anterior' + (n > 1 ? '-' + n : ''), { nome: fica, principal, apoio, estilo });
  }
  const foi = await pjGravar(m.principal, m.apoio, m.estilo, pjModelo); $('pj-titulo').focus();
  if (foi) falar(m.nome + ' agora é a consulta de sempre.' + (fica ? ' A que valia antes ficou na lista, como ' + fica + '.' : ''), true);
};
/** Baralho próprio só vale no Claude se já tiver sido mandado: oferece mandar. */
async function pjFaltam(principal, apoio, feito) {
  if (cnCel()) { falar(feito + ' neste computador. No Claude, vale o que está no celular.', true); return; }
  const faltam = Array.from(new Set([principal, apoio].filter(Boolean).map((j) => j.baralho))).map(acharBaralho).filter((b) => b && !b.embutido && !cnBaralhos()[b.id]);
  if (!faltam.length) { falar(feito + (mmVaiOuPadrao(feito) ? ', aqui e no conector.' : ' neste aparelho. Para o Claude ver, ligue o envio em Perfil e ajustes, Assistentes, Claude.'), true); return; }
  if (!(await perguntar(feito + '. ' + faltam.map((b) => b.nome).join(' e ') + ' ainda não está no Claude, e sem isso não dá para usar as cartas dele lá. Mandar nomes, descrições e fotos das cartas agora?', { sim: 'Mandar' }))) return;
  cnMandandoBaralho = true;
  falar('Mandando o baralho. Deixe o app aberto até eu avisar.', true);
  try { for (const b of faltam) await cnMandarBaralho(b); falar(feito.startsWith(PJ_SEMPRE) ? 'Pronto. A consulta de sempre já vale no Claude.' : 'Pronto. O baralho está no Claude.', true); }
  catch (e) { falar('Não consegui mandar tudo: ' + fcErro(e) + '. Abra o baralho e toque em Deixar disponível no Claude para continuar.', true); }
  finally { cnMandandoBaralho = false; }
}

// com o envio ligado (ou algo por tirar), a tela inicial atualiza em silêncio, no máximo a cada 2 minutos
let fcVez = 0;
function fcQuieto() {
  if (cnCel() || !fcCofre() || Date.now() - fcVez < 120000) return;
  if (!fcOpc().mandar && !Object.keys(guardado(FC_FORAM, {})).length) return;
  fcVez = Date.now();
  setTimeout(() => fcMandar(true), 1500);
}
const prepararInicioAntesFichas = PREPARAR.inicio;
PREPARAR.inicio = () => { prepararInicioAntesFichas(); fcQuieto(); };
fcQuieto();
