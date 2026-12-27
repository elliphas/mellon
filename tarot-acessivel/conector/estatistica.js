// O que volta nas tiragens e nas perguntas de uma pessoa. Só contas. Não roda sozinho: preparar.js junta este arquivo ao do conector.
// Tiragem: {data, baralho, cartas: [{id, nome, invertida}]}

const EST_MAX = 15; // acima disso (Mesa Real), quase tudo sai sempre: não quer dizer que voltou
const estPequenas = (l) => l.filter((t) => t.cartas.length <= EST_MAX);
const estDia = (d) => String(d || '').slice(0, 10);

/** As cartas que saíram em mais de uma tiragem, das que mais voltaram para as que menos voltaram. */
function estCartas(tiragens, minimo) {
  const m = new Map();
  estPequenas(tiragens).forEach((t) => t.cartas.forEach((c) => {
    const k = t.baralho + '|' + c.id, x = m.get(k) || { carta: c.nome, baralho: t.nome_baralho || t.baralho, vezes: 0, invertida: 0, datas: [] };
    x.vezes++; if (c.invertida) x.invertida++; x.datas.push(estDia(t.data)); m.set(k, x);
  }));
  return [...m.values()].filter((x) => x.vezes >= (minimo || 2)).sort((a, b) => b.vezes - a.vezes || a.carta.localeCompare(b.carta, 'pt-BR'));
}
function estPares(tiragens) {
  const m = new Map();
  estPequenas(tiragens).forEach((t) => {
    const l = t.cartas.slice().sort((a, b) => (a.id < b.id ? -1 : 1));
    for (let i = 0; i < l.length; i++) for (let j = i + 1; j < l.length; j++) {
      const k = t.baralho + '|' + l[i].id + '|' + l[j].id, x = m.get(k) || { cartas: [l[i].nome, l[j].nome], baralho: t.nome_baralho || t.baralho, vezes: 0, datas: [] };
      x.vezes++; x.datas.push(estDia(t.data)); m.set(k, x);
    }
  });
  return m;
}
/** Pares que saíram juntos em mais de uma tiragem. */
const estIrmas = (tiragens) => [...estPares(tiragens).values()].filter((x) => x.vezes > 1).sort((a, b) => b.vezes - a.vezes);
/** Pares da tiragem nova que já tinham saído juntos antes. */
function estIrmasDe(nova, antes) {
  const velhos = estPares(antes);
  return [...estPares([nova])].filter(([k]) => velhos.has(k)).map(([k, x]) => ({ cartas: x.cartas, vezes_antes: velhos.get(k).vezes, datas: velhos.get(k).datas }));
}

const EST_COMUNS = new Set('a o as os um uma uns umas de do da dos das em no na nos nas por pelo pela para pra pro com sem sobre entre ate ao aos e ou mas que se como quando onde quem qual quais quanto porque porque eu ele ela eles elas voce me mim meu minha meus minhas seu sua seus suas dele dela isso isto esse essa este esta aquele aquela vai vou vao ir ser estar esta estou sou foi era tem ter tenho ha fazer faco devo deve pode posso vida mais menos muito ja nao sim agora ainda so tudo algo nada bem mal melhor dia ano mes hoje amanha saber ver dar vem vir acontecer acontece vale pena caminho seguir'.split(' '));
/** Palavras das perguntas e temas que aparecem em mais de uma consulta. É pista: quem lê junta os assuntos. */
function estAssuntos(consultas) {
  const m = new Map();
  consultas.forEach((c) => {
    const t = cofreNormal([c.tema, c.pergunta].concat((c.resultados || []).map((r) => r.pergunta)).filter(Boolean).join(' '));
    new Set(t.split(' ').filter((p) => p.length > 3 && !EST_COMUNS.has(p))).forEach((p) => m.set(p, (m.get(p) || []).concat(estDia(c.data))));
  });
  return [...m].filter(([, d]) => d.length > 1).sort((a, b) => b[1].length - a[1].length).slice(0, 15).map(([palavra, datas]) => ({ palavra, consultas: datas.length, datas }));
}
