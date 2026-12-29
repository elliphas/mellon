// Mesa radiônica (EXPERIMENTAL): o que é uma mesa, sem tela e sem sorteio. Roda na página e no Node (ferramentas/testar_mesa_rad.js).
// Como tirar tudo: no começo de mesa-rad.js.
//
// O ARQUIVO DE UMA MESA é um .zip com um mesa.json e, se quiser, as imagens, tudo solto ou numa pasta só. O jeito mais fácil de
// montar é mandar uma mesa pelo aplicativo, abrir o .zip, mudar e juntar de novo. O mesa.json, em UTF-8:
//
//   {
//     "formato": "anima-mesa-radionica",      obrigatório, exatamente assim
//     "versao": 1,
//     "nome": "Minha mesa",                   obrigatório
//     "descricao": "", "preco": "",           textos livres; preco nunca entra no relato
//     "desenho": { "imagem": "mesa.png", "descricao": "o que se vê, em palavras" },
//     "foto":    { "imagem": "foto.jpg", "descricao": "" },
//     "pulso": 10,                            de quantos em quantos segundos vibra na emissão; 0 é nunca
//     "limpeza": { "dias": 21, "texto": "" },
//     "movimentos": [                         obrigatório, de 1 a 9
//       { "nome": "Proteger", "descricao": "",
//         "tiragem": 3,                       cartas sugeridas
//         "toques": 1,                        toques da vibração desta etapa, de 1 a 6
//         "cartas": [                         obrigatório, de 1 a 30
//           { "nome": "Proteger 1", "comando": "", "emissao": null,
//             "imagem": "proteger-1.png", "descricao": "" } ] } ]
//   }
//
//   Em comando, [nome] vira o nome da pessoa atendida na hora de emitir e no relato.
//   emissao é em segundos, de 1 a 3600; null quer dizer sem tempo marcado: a emissão vai até a pessoa encerrar.
//   Imagens: jpg, png ou webp, nome só com letras sem acento, números e hífen, até 12 megabytes cada.
//   Só o que está acima é lido. O que falta entra em branco; o que passa do limite é cortado, e o aplicativo avisa.
//
// O QUE DECIDE AS CARTAS: a classe Embaralhador. Enquanto a mão se mexe, cada leitura (instante, giro e inclinação) entra numa conta,
//   e o resultado diz quais cartas trocam de lugar. Não há sorteio do aplicativo: a mesma gravação dá sempre a mesma ordem, e sem
//   movimento a ordem não muda. Quando a mão para, as primeiras são as que saíram.
(function (raiz) {
  'use strict';
  const FORMATO = 'anima-mesa-radionica';
  const MAX = { json: 1024 * 1024, movimentos: 9, cartas: 30, nome: 80, texto: 4000, preco: 200, emissao: 3600, dias: 120, pulso: 120, toques: 6 };

  // ------------------------------------------------------------ a mesa
  /** Os movimentos e as 27 cartas do plano, com tudo o que é escolha da pessoa em branco. */
  function mesaNova(nome) {
    const mov = (n, i) => ({ id: 'v' + (i + 1), nome: n, descricao: '', tiragem: 3, toques: i + 1, cartas: Array.from({ length: 9 }, (_, k) => cartaNova('c' + (i * 9 + k + 1), n + ' ' + (k + 1))) });
    return { formato: FORMATO, versao: 1, nome, descricao: '', preco: '', desenho: { imagem: '', descricao: '' }, foto: { imagem: '', descricao: '' }, pulso: 10, limpeza: { dias: 21, texto: '' }, movimentos: ['Proteger', 'Limpar', 'Fortalecer'].map(mov) };
  }
  const cartaNova = (id, nome) => ({ id, nome, comando: '', emissao: null, imagem: '', descricao: '' });
  const movimentoNovo = (id, nome, carta) => ({ id, nome, descricao: '', tiragem: 1, toques: 1, cartas: [cartaNova(carta, nome + ' 1')] });
  /** O próximo id livre na mesa: letra v (movimento) ou c (carta). */
  function idLivre(mesa, letra) {
    const usados = new Set(mesa.movimentos.flatMap((m) => [m.id].concat(m.cartas.map((c) => c.id))));
    let n = 1; while (usados.has(letra + n)) n++; return letra + n;
  }
  const todasAsCartas = (mesa) => mesa.movimentos.flatMap((m) => m.cartas);
  const imagensDe = (mesa) => [mesa.desenho, mesa.foto].concat(todasAsCartas(mesa)).map((x) => x.imagem).filter(Boolean);

  const objeto = (o) => !!o && typeof o === 'object' && !Array.isArray(o);
  /** O nome da imagem do mesmo jeito que o Java guarda (MesaArquivos.nomeNoZip); '' se não serve. */
  function nomeDeImagem(v) {
    if (typeof v !== 'string') return '';
    const n = v.replace(/\\/g, '/').split('/').pop().toLowerCase().replace(/[ _]/g, '-');
    return /^[a-z0-9-]{1,60}\.(jpg|jpeg|png|webp)$/.test(n) ? n : '';
  }

  /** Lê o texto de um mesa.json que pode ter vindo de qualquer lugar. Devolve { mesa, avisos } só com campos conhecidos, ou lança o motivo. */
  function validar(texto) {
    if (typeof texto !== 'string' || !texto.trim()) throw new Error('o mesa.json está vazio');
    if (texto.length > MAX.json) throw new Error('o mesa.json passa de 1 megabyte');
    let o;
    texto = texto.replace(/^\uFEFF/, '');
    try { o = JSON.parse(texto); } catch (e) {
      const p = /position (\d+)/.exec(e.message), linha = p ? texto.slice(0, Number(p[1])).split('\n').length : 0;
      throw new Error('o mesa.json tem um erro de escrita' + (linha ? ', perto da linha ' + linha : '') + '. Confira vírgulas, aspas e chaves');
    }
    if (!objeto(o) || o.formato !== FORMATO) throw new Error('o mesa.json não é de uma mesa do Ânima. Falta o formato ' + FORMATO);
    if (Number(o.versao) > 1) throw new Error('a mesa foi feita numa versão mais nova do Ânima. Atualize o aplicativo');
    const avisos = [];
    const txt = (v, max, onde) => {
      if (v === undefined || v === null) return '';
      if (typeof v !== 'string' && typeof v !== 'number') { avisos.push(onde + ' não é texto e ficou em branco.'); return ''; }
      const t = String(v).replace(/\r\n?/g, '\n').replace(/[\u0000-\u0009\u000B-\u001F\u007F\u200E\u200F\u202A-\u202E\u2066-\u2069]/g, ' ').trim();
      if (t.length > max) avisos.push(onde + ' passou de ' + max + ' letras e foi cortado.');
      return t.slice(0, max);
    };
    const num = (v, de, ate, padrao, onde) => {
      if (v === undefined || v === null || v === '') return padrao;
      if (typeof v !== 'number' || !Number.isFinite(v) || v < de || v > ate) { avisos.push(onde + ' precisa ser um número de ' + de + ' a ' + ate + '. ' + (padrao === null ? 'Ficou em branco.' : 'Ficou ' + padrao + '.')); return padrao; }
      return Math.round(v);
    };
    const figura = (v, onde) => {
      if (!v) return '';
      const n = nomeDeImagem(v); if (!n) avisos.push(onde + ': o nome da imagem não serve. Use letras sem acento, números e hífen, com jpg, png ou webp.');
      return n;
    };
    const quadro = (v, onde) => { v = objeto(v) ? v : {}; return { imagem: figura(v.imagem, onde), descricao: txt(v.descricao, MAX.texto, 'A descrição de ' + onde) }; };
    const lista = (v, max, onde) => {
      if (!Array.isArray(v) || !v.length) throw new Error(onde + ' está sem lista, ou com a lista vazia');
      if (v.length > max) throw new Error(onde + ' tem ' + v.length + ' itens. O limite é ' + max);
      if (!v.every(objeto)) throw new Error(onde + ' tem um item que não é um bloco entre chaves');
      return v;
    };
    const usados = new Set();
    const id = (v, letra) => { let r = typeof v === 'string' && new RegExp('^' + letra + '\\d{1,6}$').test(v) && !usados.has(v) ? v : ''; for (let n = 1; !r; n++) if (!usados.has(letra + n) && !reservados.has(letra + n)) r = letra + n; usados.add(r); return r; };
    const movs = lista(o.movimentos, MAX.movimentos, 'movimentos');
    const cartas = movs.map((m, i) => lista(m.cartas, MAX.cartas, 'cartas do movimento ' + (i + 1)));
    const reservados = new Set(movs.concat(...cartas).map((x) => x.id)); // id novo não toma o de quem já tem
    const nome = txt(o.nome, MAX.nome, 'O nome da mesa');
    if (!nome) throw new Error('a mesa está sem nome');
    const limpeza = objeto(o.limpeza) ? o.limpeza : {};
    const mesa = {
      formato: FORMATO, versao: 1, nome, descricao: txt(o.descricao, MAX.texto, 'A descrição da mesa'), preco: txt(o.preco, MAX.preco, 'O preço'),
      desenho: quadro(o.desenho, 'o desenho da mesa'), foto: quadro(o.foto, 'a foto da mesa'),
      pulso: num(o.pulso, 0, MAX.pulso, 10, 'pulso'), limpeza: { dias: num(limpeza.dias, 1, MAX.dias, 21, 'Os dias da limpeza'), texto: txt(limpeza.texto, MAX.texto, 'O texto da limpeza') },
      movimentos: movs.map((m, i) => {
        const nm = txt(m.nome, MAX.nome, 'O nome do movimento ' + (i + 1)) || 'Movimento ' + (i + 1), n = cartas[i].length;
        return {
          id: id(m.id, 'v'), nome: nm, descricao: txt(m.descricao, MAX.texto, 'A descrição de ' + nm), tiragem: num(m.tiragem, 1, n, Math.min(3, n), 'A tiragem de ' + nm), toques: num(m.toques, 1, MAX.toques, i % MAX.toques + 1, 'Os toques de ' + nm),
          cartas: cartas[i].map((c, k) => { const nc = txt(c.nome, MAX.nome, 'O nome da carta ' + (k + 1) + ' de ' + nm) || nm + ' ' + (k + 1); return { id: id(c.id, 'c'), nome: nc, comando: txt(c.comando, MAX.texto, 'O comando de ' + nc), emissao: num(c.emissao, 1, MAX.emissao, null, 'A emissão de ' + nc), imagem: figura(c.imagem, nc), descricao: txt(c.descricao, MAX.texto, 'A descrição de ' + nc) }; })
        };
      })
    };
    return { mesa, avisos };
  }

  /** O que ainda está em branco, para a pessoa saber o que falta preencher. */
  function faltaPreencher(mesa) {
    const c = todasAsCartas(mesa), sem = (fn) => c.filter(fn).length, l = [];
    const diz = (n, um, varios) => { if (n) l.push(n + ' ' + (n === 1 ? um : varios)); };
    diz(sem((x) => !x.comando), 'carta sem comando', 'cartas sem comando'); diz(sem((x) => !x.emissao), 'carta sem tempo de emissão', 'cartas sem tempo de emissão'); diz(sem((x) => !x.imagem), 'carta sem imagem', 'cartas sem imagem');
    if (!mesa.desenho.imagem && !mesa.foto.imagem) l.push('mesa sem desenho nem foto');
    [[mesa.desenho, 'desenho da mesa'], [mesa.foto, 'foto da mesa']].forEach(([q, n]) => { if (q.imagem && !q.descricao) l.push(n + ' sem descrição em texto'); });
    diz(sem((x) => x.imagem && !x.descricao), 'imagem de carta sem descrição', 'imagens de cartas sem descrição');
    return l;
  }

  // ------------------------------------------------------------ o movimento decide a ordem
  /** entrar(leitura, avaliacao): a leitura bruta e o que o Leitor devolveu para ela (ou null). Quando a mão para, `pronto`; `ordem` tem as posições. */
  class Embaralhador {
    constructor(n, op) { this.ordem = Array.from({ length: n }, (_, i) => i); this.op = Object.assign({ minMs: 3000, quietoMs: 1200 }, op); this.h = 0x811C9DC5 | 0; this.mexendo = false; this.movMs = 0; this.quietoMs = 0; this.t = null; this.trocas = 0; this.pronto = false; }
    entrar(l, r) {
      if (this.pronto || !Array.isArray(l)) return;
      if (this.mexendo) for (let i = 0; i < 7; i++) this.h = Math.imul(this.h ^ Math.round((Number(l[i]) || 0) * 1e4), 16777619);
      if (!r) return;
      const passou = this.t === null ? 0 : Math.min(500, r.t - this.t); this.t = r.t;
      if (r.estado === 'mexendo') {
        if (this.mexendo) { this.movMs += passou; this.trocar(); }
        this.mexendo = true; this.quietoMs = 0;
      } else {
        this.mexendo = false;
        if (this.movMs >= this.op.minMs && (this.quietoMs += passou) >= this.op.quietoMs) this.pronto = true;
      }
    }
    trocar() { // percorre as cartas, e a conta das leituras diz com quem cada uma troca
      let x = this.h;
      for (let i = this.ordem.length - 1; i > 0; i--) {
        x = (x + 0x9E3779B9) | 0; let z = Math.imul(x ^ (x >>> 16), 0x85EBCA6B); z = Math.imul(z ^ (z >>> 13), 0xC2B2AE35); z = (z ^ (z >>> 16)) >>> 0;
        const j = z % (i + 1), a = this.ordem[i]; this.ordem[i] = this.ordem[j]; this.ordem[j] = a;
      }
      this.trocas++;
    }
  }

  /** Medida de 0 a 100 por perguntas de sim ou não: cada resposta corta o que sobra ao meio. passo: 10, 5 ou 1. */
  class Medida {
    constructor(passo) { this.passo = passo; this.de = 0; this.ate = 100 / passo; this.feitas = 0; }
    get meio() { return Math.ceil((this.de + this.ate) / 2); }
    get pronta() { return this.de >= this.ate; }
    get valor() { return this.de * this.passo; }
    get pergunta() { return 'É ' + this.meio * this.passo + ' ou mais?'; }
    responder(sim) { if (this.pronta) return; const m = this.meio; if (sim) this.de = m; else this.ate = m - 1; this.feitas++; }
  }

  // ------------------------------------------------------------ dias da limpeza. Datas em aaaa-mm-dd, no dia do aparelho.
  const doisDigitos = (n) => String(n).padStart(2, '0');
  const dataDe = (d) => d.getFullYear() + '-' + doisDigitos(d.getMonth() + 1) + '-' + doisDigitos(d.getDate());
  const utc = (s) => { const [a, m, d] = s.split('-').map(Number); return Date.UTC(a, m - 1, d); };
  const somarDias = (s, n) => new Date(utc(s) + n * 86400000).toISOString().slice(0, 10);
  const dataFalada = (s) => (/^\d{4}-\d\d-\d\d$/.test(s || '') ? s.split('-').reverse().join('/') : '');
  /** { hoje: o número do dia (0 antes do começo, dias + 1 depois do fim), feitos, atrasados, acabou }. */
  function situacaoLimpeza(l, hoje) {
    const n = Math.max(0, Math.min(l.dias + 1, Math.round((utc(hoje) - utc(l.inicio)) / 86400000) + 1));
    let feitos = 0, atrasados = 0; for (let d = 1; d <= l.dias; d++) { if (l.feitos[d]) feitos++; else if (d < n) atrasados++; }
    return { hoje: n, feitos, atrasados, acabou: feitos === l.dias };
  }
  function textoLimpeza(l, hoje) {
    const s = situacaoLimpeza(l, hoje), dias = (n) => n + (n === 1 ? ' dia' : ' dias');
    return (s.acabou ? 'Limpeza completa' : s.hoje > l.dias ? 'O prazo de ' + dias(l.dias) + ' passou' : 'Hoje é o dia ' + s.hoje + ' de ' + l.dias) + '. Feitos: ' + s.feitos + '.' + (s.atrasados ? ' Sem marcar: ' + dias(s.atrasados) + '.' : '');
  }

  // ------------------------------------------------------------ relato final, em texto simples
  /** a: { nome, mesa, data, antes, depois, movimentos: [{ nome, cartas: [{ nome, comando, emitida }] }], limpeza, recado, assina }; op: { comandos } */
  function relato(a, op, hoje) {
    const l = [a.mesa, 'Atendimento de ' + a.nome, 'Data: ' + dataFalada(a.data)];
    const partes = a.movimentos.filter((m) => m.cartas.length);
    partes.forEach((m) => {
      l.push('', m.nome);
      m.cartas.forEach((c) => { l.push(c.nome + (c.emitida ? '' : ' (não emitida)')); if (op.comandos && c.comando) l.push(c.comando); });
    });
    const tem = (v) => Number.isFinite(v);
    if (tem(a.antes) || tem(a.depois)) l.push('', 'Medida, de 0 a 100', ...(tem(a.antes) ? ['Antes: ' + a.antes] : []), ...(tem(a.depois) ? ['Depois: ' + a.depois] : []));
    if (a.limpeza) l.push('', 'Limpeza de ' + a.limpeza.dias + ' dias', 'Começo: ' + dataFalada(a.limpeza.inicio) + '. Último dia: ' + dataFalada(somarDias(a.limpeza.inicio, a.limpeza.dias - 1)) + '.', textoLimpeza(a.limpeza, hoje));
    if (a.recado) l.push('', a.recado);
    if (a.assina) l.push('', a.assina);
    l.push('', 'Este atendimento é espiritual e não substitui cuidado médico ou psicológico.');
    return l.join('\n');
  }

  /** O comando com o nome de quem está sendo atendido. */
  const comNome = (comando, nome) => String(comando || '').replace(/\[\s*nome\s*\]/gi, () => nome);

  const API = { FORMATO, comNome, MAX, mesaNova, cartaNova, movimentoNovo, idLivre, todasAsCartas, imagensDe, nomeDeImagem, validar, faltaPreencher, Embaralhador, Medida, dataDe, dataFalada, somarDias, situacaoLimpeza, textoLimpeza, relato };
  if (typeof module !== 'undefined' && module.exports) module.exports = API; else raiz.MesaRadDados = API;
})(this);
