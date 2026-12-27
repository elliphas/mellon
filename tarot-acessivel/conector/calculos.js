// Mapa astral, sinastria e os cálculos por nome e data. Não roda sozinho: preparar.js junta este arquivo com as contas e os textos do app.

// id -> [nome, função do app, o que é obrigatório]
const CALCULOS = {
  mapa: ['Mapa astral, com significados', null, 'nascimento e lugar; sem hora não há Ascendente nem casas'],
  sinastria: ['Sinastria de duas pessoas', null, 'pessoa e pessoa2, cada uma com nascimento e lugar'],
  numerologia: ['Numerologia', clNumerologia, 'nome completo, nascimento, ou os dois'],
  vida: ['Dados da sua vida', clVida, 'nascimento'],
  tzolkin: ['Tzolkin maia', clTzolkinCalc, 'nascimento (opcional)'],
  chines: ['Signo chinês e elemento', clChinesCalc, 'nascimento'],
  biorritmo: ['Biorritmo', clBiorritmo, 'nascimento'],
  lua: ['Lua do dia', clLua, 'nada; data_referencia para outro dia'],
  gematria: ['Gematria', clGematria, 'nome'],
  nome_runas: ['Oráculo do nome, em runas', clNomeRunas, 'nome'],
  transitos: ['Céu do dia sobre o mapa da pessoa (trânsitos)', null, 'nascimento e lugar; data_referencia para outro dia'],
  retorno_solar: ['Próximo retorno solar, com o mapa dele', null, 'nascimento, hora e lugar'],
  luas: ['Calendário de luas: dia e hora de cada fase', null, 'nada; data_referencia para começar em outro dia e dias, de 1 a 400']
};

/** Data em AAAA-MM-DD ou dia, mês e ano. '' se vazia. */
function calcData(v, oque) {
  const t = String(v || '').trim(), iso = t.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/), br = iso ? iso[3] + '/' + iso[2] + '/' + iso[1] : t;
  if (br && !clData(br)) throw new Error('Data de ' + oque + ' errada: ' + t + '. Escreva AAAA-MM-DD.');
  return br;
}
/** Cidade escrita -> a opção do app. Nome repetido em mais de um estado não é adivinhado. */
function calcLugar(p, quem) {
  if (p.latitude !== undefined || p.longitude !== undefined) return { lugar: 'outro', lat: String(p.latitude), lon: String(p.longitude), fusoauto: 'manual', fuso: String(p.fuso === undefined ? '' : p.fuso) };
  const t = String(p.lugar || '').replace(/,?\s*brasil\s*$/i, '').trim();
  if (!t) throw new Error('Falta a cidade de nascimento de ' + quem + '. Escreva cidade e sigla do estado; fora do Brasil, latitude, longitude e fuso.');
  const achadas = mptBuscarCidades(t), nome = mptSemAcento(t), exatas = achadas.filter((c) => nome === mptSemAcento(c[1]) || nome === mptSemAcento(c[1] + ' ' + c[2]));
  if (exatas.length !== 1) {
    const l = (exatas.length ? exatas : achadas).slice(0, 8).map((c) => c[1] + ' ' + c[2]).join(', ');
    throw new Error((exatas.length ? 'Há mais de uma cidade com esse nome: ' + l + '.' : 'Não achei a cidade ' + t + '.' + (l ? ' Parecidas: ' + l + '.' : '')) + ' Escreva cidade e sigla do estado, como Campinas SP; fora do Brasil, latitude, longitude e fuso.');
  }
  return { lugar: 'c' + exatas[0][0], lat: '', lon: '', fusoauto: 'auto', fuso: '' };
}
/** Os dados de uma pessoa no formato dos mapas guardados do app: o aparelho refaz a roda com eles. */
function calcEntrada(p, n) {
  const nome = String((p && p.nome) || '').trim().slice(0, 120), quem = nome || 'pessoa ' + n;
  const data = calcData(p && p.nascimento, 'nascimento de ' + quem);
  if (!data) throw new Error('Falta a data de nascimento de ' + quem + '.');
  const hora = String(p.hora || '').trim();
  return Object.assign({ nome, data, hora, semhora: !hora, casas: 'placidus' }, calcLugar(p, quem));
}
function calcMapa(v) {
  const e = mptLer(v);
  if (e.erro) throw new Error((v.nome ? v.nome + ': ' : '') + e.erro);
  return { e, r: mpCalcular({ ano: e.dt.y, mes: e.dt.m, dia: e.dt.d, hora: e.hora, min: e.min, fuso: e.fuso, lat: e.lat, lon: e.lon, casas: e.casas }) };
}

/** O instante do nascimento. Sem hora ou sem cidade conhecida, o meio-dia, e exato = false. */
function calcNascimento(p) {
  const x = clData(calcData(p.nascimento, 'nascimento'));
  try { const { e, r } = calcMapa(calcEntrada(p, 1)); return { data: r.data, exato: r.temHora, e }; } catch (erro) { return { data: ceuMeioDia(x), exato: false, e: null }; }
}

/** {tipo, titulo, texto, dados}: o mesmo texto que o app guarda na consulta. tipo é o do app. */
function calcular(a) {
  if (!Object.prototype.hasOwnProperty.call(CALCULOS, a.calculo)) throw new Error('Cálculo desconhecido. Há: ' + Object.keys(CALCULOS).join(', ') + '.');
  if (a.calculo === 'mapa') {
    const v = calcEntrada(a.pessoa, 1), { e, r } = calcMapa(v);
    return { tipo: 'mapa', titulo: 'Mapa astral' + (v.nome ? ' de ' + v.nome : ''), texto: mptFrases(r, e).join('\n') + '\n\nLeitura\n' + mptLeitura(r).join('\n'), dados: { a: v } };
  }
  if (a.calculo === 'sinastria') {
    const A = calcEntrada(a.pessoa, 1), B = calcEntrada(a.pessoa2, 2), rA = calcMapa(A).r, rB = calcMapa(B).r;
    let nA = sntNome(A, 1), nB = sntNome(B, 2);
    if (nA === nB) { nA += ' (1)'; nB += ' (2)'; }
    const s = snCalcular(rA, rB), l = stmCalcular(s, rA, rB, nA, nB);
    return { tipo: 'sinastria', titulo: 'Sinastria de ' + nA + ' e ' + nB, texto: sntTextoCompleto({ resumo: l.resumo, temas: l.temas, partes: sntFrases(s, rA, rB, nA, nB) }), dados: { a: A, b: B } };
  }
  const dia = clData(calcData(a.data_referencia, 'referência')) || clHoje();
  if (a.calculo === 'transitos') {
    const v = calcEntrada(a.pessoa, 1);
    return { tipo: 'calculos', titulo: 'Céu de ' + clFala(dia) + (v.nome ? ' no mapa de ' + v.nome : ' no mapa'), texto: ceuTransitosTexto(calcMapa(v).r, dia).join('\n') };
  }
  if (a.calculo === 'retorno_solar') {
    const v = calcEntrada(a.pessoa, 1), n = calcMapa(v), quando = ceuRetorno(n.r.data, new Date(ceuMeioDia(dia).getTime() - 43200000));
    if (!quando) throw new Error('Não achei o próximo retorno solar.');
    if (v.semhora) return { tipo: 'calculos', titulo: 'Retorno solar' + (v.nome ? ' de ' + v.nome : ''), texto: 'O Sol volta ao grau do nascimento por volta de ' + clFala(ceuPartes(quando)) + '. Sem a hora de nascimento, o dia pode variar em um, e não há mapa do retorno.' };
    const m = mpCalcular({ ano: quando.getUTCFullYear(), mes: quando.getUTCMonth() + 1, dia: quando.getUTCDate(), hora: quando.getUTCHours(), min: quando.getUTCMinutes(), fuso: 0, lat: n.e.lat, lon: n.e.lon, casas: n.e.casas });
    return { tipo: 'calculos', titulo: 'Retorno solar' + (v.nome ? ' de ' + v.nome : '') + ' em ' + ceuPartes(quando).y, texto: ['O Sol volta ao grau do nascimento em ' + ceuQuando(quando) + ', no horário de Brasília.', 'Mapa do retorno, para a cidade de nascimento:', 'Ascendente em ' + CEU_LUGAR(m.asc) + '.', 'Meio do Céu em ' + CEU_LUGAR(m.mc) + '.']
      .concat(m.planetas.map((p) => p.nome + ' em ' + CEU_LUGAR(p) + ', casa ' + p.casa + (p.retrogrado ? ', retrógrado' : '') + '.')).join('\n') };
  }
  if (a.calculo === 'luas') {
    const dias = Math.min(400, Math.max(1, Math.round(Number(a.dias) || 60)));
    return { tipo: 'calculos', titulo: 'Calendário de luas a partir de ' + clFala(dia), texto: ['Horário de Brasília.'].concat(ceuLuas(new Date(ceuMeioDia(dia).getTime() - 43200000), dias).map(ceuLuaTexto)).join('\n') };
  }
  const p = a.pessoa || {};
  const r = CALCULOS[a.calculo][1]({ nome: String(p.nome || '').trim().slice(0, 200), nasc: clData(calcData(p.nascimento, 'nascimento')), ref: clData(calcData(a.data_referencia, 'referência')) });
  if (r.erro) throw new Error(r.erro);
  return { tipo: 'calculos', titulo: r.titulo, texto: r.partes.join('\n') };
}
