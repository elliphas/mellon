// Os oráculos do app que não são baralho. Não roda sozinho: preparar.js junta este arquivo com os dados e sorteios do app.

const oracMais = (id, acao, ctx) => MAIS.find((d) => d.id === id).acoes.find((a) => a.id === acao).fazer(Object.assign({ pergunta: '', campo: '', selecao: '' }, ctx));
const oracPalavra = (a, o) => {
  const w = String(a.palavra || '').trim().slice(0, 60);
  if (!w && o) throw new Error('Este oráculo precisa de "palavra".');
  return w;
};

function oracIching() {
  const linhas = Array.from({ length: 6 }, () => {
    let caras = 0;
    for (let i = 0; i < 3; i++) if (aleatorio(2) === 1) caras++;
    return { soma: caras * 3 + (3 - caras) * 2, caras };
  });
  const r = icResultado(linhas);
  const jogadas = linhas.map((l, i) => 'Linha ' + (i + 1) + ': ' + icMoedas(l.caras) + ', soma ' + l.soma + ', ' + icNomeLinha(l.soma) + '.');
  return { titulo: 'I Ching: hexagrama ' + r.h[0] + ', ' + r.h[3], partes: r.partes.concat('Jogadas, de baixo para cima. ' + jogadas.join(' ')) };
}

// id -> [nome, o que aceita, função]
const ORACULOS = {
  iching: ['I Ching, três moedas, seis linhas', '', () => oracIching()],
  ogham: ['Ogham, letras das árvores', 'quantidade 1 ou 3', (a) => orOgham(a.quantidade === 3 ? 3 : 1)],
  sim_nao: ['Sim ou não', 'talvez', (a) => { CAMPOS = { 'or-talvez': { checked: !!a.talvez } }; return orSimNao(); }],
  pendulo: ['Pêndulo', '', () => orPendulo()],
  carta_do_dia: ['Carta do dia, com recado (sorteada aqui; não muda a guardada no app)', '', () => ({ titulo: 'Carta do dia', partes: [orDescreverCarta(aleatorio(78))] })],
  chakra: ['Um chakra', '', () => oracMais('chakras', 'um')],
  chakras_sete: ['Leitura dos sete chakras', '', () => oracMais('chakras', 'sete')],
  animais: ['Animais de poder', 'quantidade 1 ou 3; origem brasil ou todos', (a) => oracMais('animais', a.quantidade === 3 ? 'tres' : 'um', { selecao: a.origem === 'brasil' ? 'brasil' : 'todos' })],
  afirmacao: ['Cartas de afirmação', 'tema (sem ele, ao acaso)', (a) => {
    let selecao = 'acaso';
    if (a.tema) {
      const i = MAIS_AFIRMACOES.findIndex((t) => maisSemAcento(t[0]) === maisSemAcento(a.tema));
      if (i < 0) throw new Error('Tema desconhecido. Há: ' + MAIS_AFIRMACOES.map((t) => t[0]).join(', ') + '.');
      selecao = String(i);
    }
    return oracMais('afirmacao', 'tirar', { selecao });
  }],
  livro: ['Livro das respostas', '', () => oracMais('livro', 'abrir')],
  palavra: ['Oráculo por palavra', 'palavra (obrigatória)', (a) => oracMais('palavra', 'ler', { campo: oracPalavra(a, true) })],
  litomancia: ['Litomancia, pedras nas casas', 'quantidade 1 ou 3', (a) => oracMais('litomancia', a.quantidade === 1 ? 'uma' : 'tres')],
  astragalo: ['Astragalomancia, ossos', '', () => oracMais('astragalo', 'jogar')],
  varetas: ['Varetas chinesas, kau cim', '', () => oracMais('varetas', 'tirar')],
  omikuji: ['Omikuji, sorte japonesa', '', () => oracMais('omikuji', 'tirar')],
  cabala_tiragem: ['Tiragem da Árvore da Vida, dez cartas', '', () => cbTiragem()],
  cabala_sephirah: ['Cabala: uma Sephirah ao acaso', '', () => cbSephirah(aleatorio(CB_SEPHIROT.length))],
  cabala_caminho: ['Cabala: um caminho ao acaso', '', () => cbCaminho(aleatorio(CB_CAMINHOS.length))],
  dados: ['Dados oraculares: planeta, signo e casa', '', () => clDados()],
  profeta: ['Assim falou o Profeta', '', () => clProfeta()],
  sonhos: ['Dicionário de sonhos (consulta, não sorteia)', 'palavra (obrigatória)', (a) => clSonhos({ busca: oracPalavra(a, true) })]
};

function consultarOraculo(a) {
  if (!Object.prototype.hasOwnProperty.call(ORACULOS, a.oraculo)) throw new Error('Oráculo desconhecido. Há: ' + Object.keys(ORACULOS).join(', ') + '.');
  CAMPOS = {};
  const r = ORACULOS[a.oraculo][2](a);
  if (r.erro) throw new Error(r.erro);
  return { oraculo: a.oraculo, titulo: r.titulo, partes: r.partes };
}
