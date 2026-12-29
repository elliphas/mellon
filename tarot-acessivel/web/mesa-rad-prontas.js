// Mesas radiônicas (EXPERIMENTAL): as duas mesas que vêm prontas. Como tirar tudo: no começo de mesa-rad.js.
//
// Vêm de fábrica e são da pessoa: ela edita, duplica e apaga como qualquer outra. Entram uma vez só (g.prontas, em mesa-rad-mesas.js): apagada não volta, editada não é mexida.
// O que ninguém escreveu fica em branco: nada de comando nem de fundamento inventado. Nas cartas do Arcanjo Miguel, o nome é só o do movimento com um número.
// [nome], num comando, vira o nome da pessoa atendida na hora de emitir e no relato.
// Os desenhos são originais, feitos aqui por código. Não copiam imagem, ponto riscado nem símbolo de nenhuma casa.
(function (raiz) {
  'use strict';
  const D = raiz.MesaRadDados || require('./mesa-rad-dados.js');
  const TRANCA = {
    'Fechar e Guardar': ['Porta Fechada', 'Chave de Ferro', 'Cadeado nas Costas', 'Guarda da Casa', 'Guarda do Corpo', 'Fechamento de Brecha', 'Proteção na Rua', 'Proteção no Sono', 'Selamento da Porta'],
    'Cortar e Descarregar': ['Corte de Demanda', 'Quebra de Feitiço', 'Desmanche de Trabalho Feito', 'Corte de Laço que Prende', 'Descarrego do Campo', 'Encaminhamento do que Não é Dela', 'Limpeza da Mente', 'Limpeza do Coração', 'Queima do Peso'],
    'Abrir e Firmar': ['Rua Aberta', 'Passo Firme', 'Caminho de Trabalho', 'Caminho de Dinheiro', 'Clareza de Decisão', 'Força para Sustentar', 'Volta Protegida', 'Firmeza do Nome', 'Ancoragem do Trabalho']
  };
  const COMANDO = 'Tranca-Rua das Almas, fecha a porta de [nome] para toda demanda, inveja e trabalho feito contra [nome]. O que não é de [nome] não entra, o que é de [nome] fica guardado.';

  function miguel() {
    const m = D.mesaNova('Mesa do Arcanjo Miguel');
    m.descricao = 'Três movimentos, com nove cartas cada um. Os nomes são provisórios e os comandos estão em branco: escreva os seus em Editar esta mesa.';
    m.desenho.descricao = 'Fundo azul escuro. No centro, uma espada dourada em pé, com a ponta para cima e a lâmina clara. Dos lados dela, duas asas abertas, brancas e azuis. Em volta, dois círculos dourados e doze raios curtos. Embaixo, três medalhões: um escudo à esquerda, uma gota no meio e um sol à direita, um para cada movimento.';
    return m;
  }
  function trancaRua() {
    const m = D.mesaNova('Mesa de Tranca-Rua das Almas');
    m.descricao = 'Três movimentos, com nove cartas cada um. Só a Porta Fechada já tem comando. Os outros estão em branco: escreva os seus em Editar esta mesa.';
    m.desenho.descricao = 'Fundo quase preto, com um brilho vermelho no centro. Quatro ruas claras se cruzam no meio, sob uma lua dourada. Na frente do cruzamento, um portão de ferro de duas folhas, fechado, com uma chave dourada em pé sobre a fechadura. Dos lados, duas velas acesas. Embaixo, três medalhões: um cadeado à esquerda, uma lâmina cortando um laço no meio e um portão aberto à direita, um para cada movimento. É um desenho do aplicativo, não um ponto riscado.';
    Object.entries(TRANCA).forEach(([nome, cartas], i) => { m.movimentos[i].nome = nome; cartas.forEach((c, k) => { m.movimentos[i].cartas[k].nome = c; }); });
    m.movimentos[0].cartas[0].comando = COMANDO; return m;
  }

  // ------------------------------------------------------------ os desenhos, em 1000 por 1000
  const OURO = '#e3bd5a', giro = (g) => g * Math.PI / 180;
  function traco(x, cor, larg, fn) { x.beginPath(); fn(x); x.strokeStyle = cor; x.lineWidth = larg; x.lineCap = x.lineJoin = 'round'; x.stroke(); }
  function cheio(x, cor, fn) { x.beginPath(); fn(x); x.fillStyle = cor; x.fill(); }
  const roda = (cx, cy, r) => (x) => x.arc(cx, cy, r, 0, 2 * Math.PI);
  const poli = (...p) => (x) => { p.forEach(([a, b], i) => (i ? x.lineTo(a, b) : x.moveTo(a, b))); x.closePath(); };
  function fundo(x, claro, escuro) { const g = x.createRadialGradient(500, 430, 40, 500, 500, 720); g.addColorStop(0, claro); g.addColorStop(1, escuro); x.fillStyle = g; x.fillRect(0, 0, 1000, 1000); traco(x, OURO, 6, (c) => c.rect(24, 24, 952, 952)); traco(x, OURO, 2, (c) => c.rect(40, 40, 920, 920)); }
  const medalhao = (x, cx, dentro) => { cheio(x, 'rgba(0,0,0,0.35)', roda(cx, 850, 82)); traco(x, OURO, 5, roda(cx, 850, 82)); x.save(); x.translate(cx, 850); dentro(x); x.restore(); };
  function desenharMiguel(x) {
    fundo(x, '#2f5fa8', '#0b1638');
    traco(x, OURO, 5, roda(500, 410, 330)); traco(x, OURO, 2, roda(500, 410, 306));
    for (let i = 0; i < 12; i++) { const a = giro(i * 30 + 15); traco(x, OURO, 7, (c) => { c.moveTo(500 + 338 * Math.cos(a), 410 + 338 * Math.sin(a)); c.lineTo(500 + 366 * Math.cos(a), 410 + 366 * Math.sin(a)); }); }
    [-1, 1].forEach((s) => { for (let i = 0; i < 6; i++) { // cada asa, seis penas em leque
      x.save(); x.translate(500 + s * 34, 400); x.scale(s, 1); x.rotate(giro(-52 + i * 19)); const c = 262 - i * 22;
      cheio(x, i % 2 ? '#bcd4f5' : '#f4f8ff', (k) => { k.moveTo(0, -14); k.quadraticCurveTo(c * 0.6, -48, c, 0); k.quadraticCurveTo(c * 0.6, 26, 0, 14); }); traco(x, '#6f93cc', 3, (k) => { k.moveTo(10, 0); k.lineTo(c - 14, 0); }); x.restore();
    } });
    const l = x.createLinearGradient(476, 0, 524, 0); l.addColorStop(0, '#ffffff'); l.addColorStop(1, '#a9c1e6');
    cheio(x, l, poli([500, 130], [526, 180], [522, 545], [478, 545], [474, 180])); traco(x, '#5f7fb4', 3, (c) => { c.moveTo(500, 160); c.lineTo(500, 540); });
    cheio(x, OURO, (c) => c.roundRect(392, 542, 216, 30, 15)); cheio(x, '#8a6420', (c) => c.roundRect(484, 572, 32, 92, 8)); cheio(x, OURO, roda(500, 684, 25));
    medalhao(x, 270, (c) => { cheio(c, OURO, (k) => { k.moveTo(0, -50); k.lineTo(42, -34); k.quadraticCurveTo(42, 30, 0, 54); k.quadraticCurveTo(-42, 30, -42, -34); k.closePath(); }); });
    medalhao(x, 500, (c) => { cheio(c, '#cfe2ff', (k) => { k.moveTo(0, -54); k.bezierCurveTo(48, 4, 38, 50, 0, 50); k.bezierCurveTo(-38, 50, -48, 4, 0, -54); }); });
    medalhao(x, 730, (c) => { cheio(c, OURO, roda(0, 0, 24)); for (let i = 0; i < 8; i++) { const a = giro(i * 45); traco(c, OURO, 7, (k) => { k.moveTo(34 * Math.cos(a), 34 * Math.sin(a)); k.lineTo(54 * Math.cos(a), 54 * Math.sin(a)); }); } });
  }
  function desenharTranca(x) {
    fundo(x, '#7a1420', '#0c0809');
    [[60, 700, 150, 740], [940, 700, 850, 740], [330, 110, 400, 80], [670, 110, 600, 80]].forEach(([a, b, c, d]) => cheio(x, 'rgba(222,205,180,0.28)', poli([a, b], [c, d], [540, 420], [500, 380], [460, 420])));
    cheio(x, OURO, roda(500, 160, 62)); cheio(x, '#5c1019', roda(526, 146, 52));
    const ferro = '#c9c2bd'; traco(x, ferro, 12, (c) => c.rect(300, 330, 400, 390)); traco(x, ferro, 10, (c) => { c.moveTo(500, 330); c.lineTo(500, 720); c.moveTo(300, 430); c.lineTo(700, 430); c.moveTo(300, 640); c.lineTo(700, 640); });
    for (let i = 0; i < 8; i++) { const a = 325 + i * 50; traco(x, ferro, 6, (c) => { c.moveTo(a, 330); c.lineTo(a, 720); }); cheio(x, ferro, poli([a - 11, 330], [a, 292], [a + 11, 330])); }
    cheio(x, '#1c1112', roda(500, 535, 84)); traco(x, OURO, 5, roda(500, 535, 84));
    traco(x, OURO, 13, roda(500, 490, 21)); traco(x, OURO, 13, (c) => { c.moveTo(500, 511); c.lineTo(500, 594); c.moveTo(500, 590); c.lineTo(530, 590); c.moveTo(500, 566); c.lineTo(524, 566); });
    [190, 810].forEach((a) => { cheio(x, '#f1e6d2', (c) => c.roundRect(a - 22, 560, 44, 160, 8)); cheio(x, '#f6a13a', (c) => { c.moveTo(a, 470); c.bezierCurveTo(a + 34, 520, a + 20, 552, a, 552); c.bezierCurveTo(a - 20, 552, a - 34, 520, a, 470); }); cheio(x, '#fff2c4', roda(a, 532, 9)); });
    medalhao(x, 270, (c) => { traco(c, OURO, 10, (k) => k.arc(0, -10, 24, Math.PI, 0)); cheio(c, OURO, (k) => k.roundRect(-36, -10, 72, 56, 8)); cheio(c, '#1c1112', roda(0, 14, 8)); });
    medalhao(x, 500, (c) => { traco(c, '#d8434f', 8, (k) => { k.moveTo(-54, 14); k.quadraticCurveTo(-20, -30, 0, 0); k.quadraticCurveTo(20, 30, 54, -14); }); c.rotate(giro(35)); cheio(c, '#eef0f2', poli([0, -58], [11, 20], [-11, 20])); cheio(c, OURO, (k) => k.roundRect(-18, 20, 36, 9, 4)); cheio(c, OURO, (k) => k.roundRect(-6, 29, 12, 26, 4)); });
    medalhao(x, 730, (c) => { traco(c, OURO, 6, (k) => k.rect(-30, -44, 60, 88)); [-1, 1].forEach((s) => cheio(c, OURO, poli([s * 30, -44], [s * 54, -56], [s * 54, 56], [s * 30, 44]))); cheio(c, 'rgba(255,240,200,0.7)', poli([-10, -40], [10, -40], [26, 40], [-26, 40])); });
  }

  // nomeAntigo: a mesa em branco que versões antigas criavam sozinhas. Se ninguém mexeu nela, ganha o desenho em vez de aparecer outra igual
  const LISTA = [{ k: 'miguel', id: 'mpronta1', imagem: 'pronta-miguel.jpg', mesa: miguel, desenhar: desenharMiguel, nomeAntigo: 'Mesa do Arcanjo Miguel' }, { k: 'tranca', id: 'mpronta2', imagem: 'pronta-tranca-rua.jpg', mesa: trancaRua, desenhar: desenharTranca }];
  /** O desenho em JPEG, sem o começo do endereço; '' se não deu. */
  function imagem(x) { try { const c = document.createElement('canvas'); c.width = c.height = 1000; x.desenhar(c.getContext('2d')); return c.toDataURL('image/jpeg', 0.88).split(',')[1] || ''; } catch (e) { return ''; } }
  const API = { LISTA, imagem, TRANCA, COMANDO };
  if (typeof module !== 'undefined' && module.exports) module.exports = API; else raiz.MesaRadProntas = API;
})(typeof window !== 'undefined' ? window : this);
