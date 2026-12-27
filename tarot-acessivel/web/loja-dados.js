// Ânima: os dados de fábrica da loja. Só dados, sem tela. O app e o servidor leem esta mesma lista (loja/preparar.js).
// Tudo aqui se muda depois, no app ou no bot. Valores em centavos; preços em créditos.
'use strict';

// tipo: o que a página pede ao cliente
const LJ_TIPOS = {
  pergunta: { nome: 'Pergunta', campos: ['pergunta'] },
  jogo: { nome: 'Jogo', campos: ['pergunta', 'detalhes'] },
  mapa: { nome: 'Com dados de nascimento', campos: ['nascimento', 'pergunta'] },
  sinastria: { nome: 'Com duas pessoas', campos: ['nascimento', 'outra', 'pergunta'] },
  esclarecimento: { nome: 'Sobre uma resposta já entregue', campos: ['pergunta'], sobre: true },
  livro: { nome: 'Livro de leituras: compra única, entregue na hora', campos: [], direto: true },
  pdf: { nome: 'PDF de uma resposta já entregue', campos: [], sobre: true, velho: true } // virou o livro; fica só para os pedidos antigos
};
// [id, nome, descrição, tipo, preço, ligado de fábrica, oráculo do app, créditos que voltam na compra (só o livro)]
const LJ_SERVICOS = [
  ['pergunta', 'Uma pergunta', 'Uma pergunta, uma resposta.', 'pergunta', 20, true, 'cartas'],
  ['jogo', 'Jogo de cartas completo', 'Uma tiragem maior, sobre o tema que você escolher.', 'jogo', 50, true, 'cartas'],
  ['cigano', 'Baralho cigano (Lenormand)', 'Uma tiragem com o baralho cigano.', 'jogo', 40, true, 'cartas'],
  ['runas', 'Runas', 'Uma tiragem de runas.', 'jogo', 40, true, 'cartas'],
  ['iching', 'I Ching', 'Um hexagrama para a sua pergunta.', 'jogo', 40, true, 'iching'],
  ['mapa', 'Mapa astral', 'Planetas, ascendente e casas.', 'mapa', 80, true, 'mapa'],
  ['sinastria', 'Sinastria', 'Compara dois mapas astrais.', 'sinastria', 100, true, 'sinastria'],
  ['calculos', 'Numerologia e outros cálculos', 'Pelo nome completo e pela data de nascimento.', 'mapa', 40, true, 'calculos'],
  ['cabala', 'Cabala', 'Árvore da vida, Sephirot e caminhos.', 'jogo', 40, false, 'cabala'],
  ['rapidos', 'Oráculos rápidos', 'Carta do dia, sim ou não, pêndulo e Ogham.', 'jogo', 10, false, 'oraculos'],
  ['outros', 'Outros oráculos', 'Chakras, animais de poder, afirmações, pedras, varetas e outros.', 'jogo', 30, false, 'mais'],
  ['esclarecimento', 'Pergunta de esclarecimento', 'Uma dúvida sobre uma resposta que você já recebeu.', 'esclarecimento', 0, true, ''],
  ['livro', 'Livro de leituras', 'As suas perguntas e respostas num PDF que cresce a cada resposta nova. Você paga uma vez só.', 'livro', 50, true, '', 10]
].map(([id, nome, desc, tipo, preco, ativo, oraculo, volta]) => Object.assign({ id, nome, desc, tipo, preco, ativo, oraculo }, volta === undefined ? {} : { volta }));
const LJ_CATALOGO = 2; // sobe quando a lista de fábrica ganha algo que a loja já configurada também precisa ver (contas.mjs, catalogoEmDia)
// noite, vinho, mata e claro estão no estilo da página. Os outros são um par de cores, que ljPaleta completa e confere
const LJ_TEMAS = { noite: 'Noite, roxo e dourado', vinho: 'Vinho', mata: 'Mata, verde', claro: 'Claro, creme e roxo', mar: 'Mar, azul e prata', aurora: 'Aurora, rosa claro e vinho', terra: 'Terra, marrom e cobre', proprio: 'As minhas cores' };
const LJ_PARES = { mar: { fundo: 'azul', destaque: 'prata' }, aurora: { fundo: 'rosaclaro', destaque: 'vinho' }, terra: { fundo: 'marrom', destaque: 'cobre' } };
const LJ_FUNDOS = { roxo: ['Roxo escuro', '#1d1233'], azul: ['Azul noite', '#0d1a33'], vinho: ['Vinho escuro', '#270d17'], verde: ['Verde escuro', '#0f231a'], marrom: ['Marrom escuro', '#24170f'], cinza: ['Cinza escuro', '#20242b'], preto: ['Preto', '#101012'], creme: ['Creme', '#f8f1e3'], branco: ['Branco', '#ffffff'], rosaclaro: ['Rosa claro', '#fbe9ef'], lilasclaro: ['Lilás claro', '#f1ebfa'], azulclaro: ['Azul claro', '#e9f2fb'], verdeclaro: ['Verde claro', '#eaf5ec'] };
const LJ_DESTAQUES = { dourado: ['Dourado', '#dcb84a'], prata: ['Prata', '#cfd5de'], cobre: ['Cobre', '#dd9a6b'], rosa: ['Rosa', '#f08fb8'], vermelho: ['Vermelho', '#d94f4a'], laranja: ['Laranja', '#ee9440'], verde: ['Verde', '#5cb874'], turquesa: ['Turquesa', '#45bcb4'], azul: ['Azul', '#5a92e0'], lilas: ['Lilás', '#b592e8'], roxo: ['Roxo', '#6b3fa0'], vinho: ['Vinho', '#8a2347'] };
const ljRgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const ljMistura = (a, b, q) => { const x = ljRgb(a), y = ljRgb(b); return '#' + x.map((v, i) => Math.round(v + (y[i] - v) * q).toString(16).padStart(2, '0')).join(''); };
const ljLuz = (h) => { const [r, g, b] = ljRgb(h).map((v) => { const c = v / 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
const ljContraste = (a, b) => { const x = ljLuz(a), y = ljLuz(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
/** O menor contraste entre letra e fundo de uma paleta, em todo par que a página usa. */
const ljMenorContraste = (c) => Math.min(...[c.fundo, c.fundo2, c.cartao, c.campo].flatMap((o) => [c.texto, c.suave, c.erro, c.borda].map((x) => ljContraste(x, o))), ljContraste(c.sobre, c.borda), ljContraste(c.sobre, ljMistura(c.borda, '#ffffff', 0.15)));
/** Todas as cores da página a partir de duas. O destaque escurece ou clareia até se ler bem em todo lugar (4,5 para 1 ou mais). */
function ljPaleta(fundo, destaque) {
  const claro = ljLuz(fundo) > 0.35, longe = claro ? '#000000' : '#ffffff', texto = claro ? '#24182f' : '#f8f2e6';
  const c = { fundo, fundo2: ljMistura(fundo, destaque, claro ? 0.18 : 0.22), texto, suave: ljMistura(texto, fundo, 0.2), borda: destaque, cartao: ljMistura(fundo, '#ffffff', claro ? 0.65 : 0.08), campo: claro ? '#ffffff' : ljMistura(fundo, '#000000', 0.15), sobre: claro ? '#ffffff' : '#15101f', erro: claro ? '#96190a' : '#ffbdb2' };
  for (let i = 0; i < 40 && ljMenorContraste(c) < 4.6; i++) c.borda = ljMistura(c.borda, longe, 0.08);
  return { claro, contraste: ljMenorContraste(c), cores: c };
}
const ljPaletaDe = (tema, cores) => { const p = LJ_PARES[tema] || (tema === 'proprio' ? cores : null); return p ? ljPaleta(LJ_FUNDOS[p.fundo][1], LJ_DESTAQUES[p.destaque][1]) : null; };
// ícones dos serviços: só enfeite, desenhados aqui, numa grade de 24. [nome, traço]
const LJ_ICONES = {
  cartas: ['Cartas', 'M4 7l8-3 5 13-8 3zM14 4h6v13h-2'], pergunta: ['Interrogação', 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18M9.5 9.5a2.5 2.5 0 1 1 3.6 2.2c-.8.4-1.1.9-1.1 1.8M12 16.8v.2'], estrela: ['Estrela', 'M12 3l2.6 6 6.4.6-4.8 4.3 1.4 6.4L12 17l-5.6 3.3 1.4-6.4L3 9.6 9.4 9z'], lua: ['Lua', 'M19 14.5A8 8 0 1 1 10 4a6.5 6.5 0 0 0 9 10.5'], sol: ['Sol', 'M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8M12 2v3M12 19v3M2 12h3M19 12h3M5 5l2 2M17 17l2 2M19 5l-2 2M7 17l-2 2'],
  runa: ['Runa', 'M6 3h12v18H6zM11 7v10M11 7l4 3-4 3'], moeda: ['Moeda', 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18M9.5 9.5h5v5h-5z'], mapa: ['Roda do zodíaco', 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8M12 3v5M12 16v5M3 12h5M16 12h5'], coracao: ['Coração', 'M12 20s-8-5-8-11a4.3 4.3 0 0 1 8-2 4.3 4.3 0 0 1 8 2c0 6-8 11-8 11'], livro: ['Livro', 'M12 6c-2-1.5-5-2-8-2v14c3 0 6 .5 8 2 2-1.5 5-2 8-2V4c-3 0-6 .5-8 2v14'],
  numero: ['Números', 'M9 4L7 20M17 4l-2 16M4 9h16M3.5 15h16'], arvore: ['Árvore', 'M12 21v-9M12 16l4-3M12 14l-4-3M12 3a6 6 0 0 0-6 6 4 4 0 0 0 4 4h4a4 4 0 0 0 4-4 6 6 0 0 0-6-6'], pendulo: ['Pêndulo', 'M8 3h8M12 3v11M12 14l3 3-3 4-3-4z'], vela: ['Vela', 'M9 11h6v10H9zM12 11V9M12 9c-2-1.5-1-3.5 0-6 1 2.5 2 4.5 0 6'], bola: ['Bola de cristal', 'M12 3a7 7 0 1 0 0 14 7 7 0 0 0 0-14M7 17l-1 4h12l-1-4M9 8a4 4 0 0 1 2-2']
};
const LJ_ICONE_DE = { iching: 'moeda', runas: 'runa', calculos: 'numero', cabala: 'arvore', oraculos: 'pendulo', rapidos: 'pendulo', mais: 'bola', sinastria: 'coracao', mapa: 'mapa', livro: 'livro', pergunta: 'pergunta', esclarecimento: 'pergunta', cartas: 'cartas' };
/** O ícone escolhido ou, sem escolha, o que combina com o serviço. */
const ljIcone = (s) => s.icone || LJ_ICONE_DE[s.id] || LJ_ICONE_DE[s.oraculo] || LJ_ICONE_DE[s.tipo] || 'estrela';
// perguntas frequentes de fábrica: [pergunta, resposta]. {prazo}, {validade} e {guardar} viram o que está nos ajustes
const LJ_FAQ = [
  ['Como funciona?', 'Você compra créditos por Pix e escolhe o que quer pedir. Uma pessoa lê o seu pedido, faz a leitura com calma e publica a resposta na sua página.'],
  ['Quando a minha resposta chega?', 'Em até {prazo}. A data certa aparece em cada pedido. Se quiser um aviso, ligue o Telegram em Minha conta.'],
  ['Quando os créditos são gastos?', 'Só quando a resposta chega. Enquanto você espera, eles ficam reservados. Se o pedido não puder ser atendido, voltam na hora. O livro é diferente: ele é seu na hora da compra.'],
  ['Os créditos vencem?', 'Os créditos {validade}.'],
  ['Paguei e os créditos não apareceram. E agora?', 'Toque em Já paguei. Uma pessoa confere no banco antes de liberar, por isso pode demorar um pouco. Não pague de novo.'],
  ['Posso desistir de um pedido?', 'Pode, enquanto ele não tiver sido aceito. Os créditos voltam para o seu saldo. Para a devolução em dinheiro, veja as Regras.'],
  ['Por quanto tempo a resposta fica aqui?', 'O texto fica na sua página. PDF, imagem e áudio ficam por {guardar}: baixe para guardar.'],
  ['O que é o Livro de leituras?', 'É um PDF com as suas perguntas e respostas. Você paga uma vez, e ele cresce a cada resposta nova. Leva também as respostas de antes da compra. Áudio, imagem e arquivo entram só pelo nome.'],
  ['Quem lê o que eu escrevo?', 'Só quem atende. A sua pergunta sai fechada do seu aparelho. Quem atende pode usar o Claude, uma inteligência artificial, para ler o pedido e escrever um rascunho, e é sempre uma pessoa que revisa e publica. O texto completo está em Regras e uso dos dados.'],
  ['Preciso do Telegram?', 'Não. Ele só serve para avisar você e para mandar a pergunta em áudio, com até 2 minutos. Tudo o mais acontece nesta página.'],
  ['Perdi o meu link. O que eu faço?', 'Fale com quem atende. Dá para criar um link novo, com tudo o que era seu, e o antigo para de abrir.'],
  ['Alguém viu o meu link. Tem problema?', 'O link é a sua chave: quem tem o link abre a sua página. Em Minha conta, toque em Trocar o meu link.']
].map(([p, r], i) => ({ id: 'f' + (i + 1), p, r, ativo: true }));
const ljValidade = (dias) => (dias ? 'valem por ' + dias + (dias === 1 ? ' dia' : ' dias') + ', contados da confirmação do pagamento' : 'não vencem');
/** Põe na resposta o que está nos ajustes de agora. */
const ljPreencher = (t, l) => { const n = (x, um, v) => x + ' ' + (x === 1 ? um : v); return t.replace(/\{(prazo|validade|guardar)\}/g, (_, k) => (k === 'prazo' ? (l.prazo % 24 ? n(l.prazo, 'hora', 'horas') : n(l.prazo / 24, 'dia', 'dias')) : k === 'guardar' ? n(l.guardar, 'dia', 'dias') : ljValidade(l.validade))); };
// quantidade escolhida por quem compra. preco em centavos por crédito; faixas: a partir de `de` créditos, mais `bonus` (vale só a maior alcançada)
const LJ_AVULSO = { ativo: true, min: 20, max: 5000, preco: 100, faixas: [] };
/** A compra de n créditos avulsos, ou nada, se não pode. A página mostra com esta conta e o servidor cobra com ela. */
function ljAvulso(a, n) {
  if (!a || !a.ativo || !Number.isInteger(n) || n < a.min || n > a.max) return null;
  const f = a.faixas.filter((x) => n >= x.de).pop(), bonus = f ? f.bonus : 0;
  return { nome: n + (n === 1 ? ' crédito' : ' créditos') + ', quantidade escolhida' + (bonus ? ', mais ' + bonus + ' de bônus' : ''), creditos: n + bonus, valor: n * a.preco, quantidade: n, bonus };
}
/** O pacote com o cupom. Nenhuma compra com desconto fica abaixo de 1 real. */
function ljComCupom(p, k) {
  if (!k) return { nome: p.nome, creditos: p.creditos, valor: p.valor };
  return k.tipo === 'desconto' ? { nome: p.nome, creditos: p.creditos, valor: Math.max(100, Math.min(p.valor, Math.round(p.valor * (100 - k.valor) / 100))), cupom: k.id } : { nome: p.nome, creditos: p.creditos + k.valor, valor: p.valor, cupom: k.id };
}
const LJ_APRESENTACAO_VELHA = 'Tarot, oráculos e mapa astral, feitos com calma por uma pessoa. Você compra créditos, faz o seu pedido e recebe a resposta na sua página.';
const LJ_PADRAO = {
  nome: 'Leituras e oráculos', tema: 'noite', cores: { fundo: 'roxo', destaque: 'dourado' }, imagens: { logo: null, capa: null }, faq: LJ_FAQ, avulso: LJ_AVULSO,
  saudacao: 'Que bom ter você por aqui. Fique à vontade: pergunte com calma, e a resposta chega neste cantinho, que é só seu.',
  pausada: false, avisoPausa: '',
  apresentacao: 'Tarot, oráculos e mapa astral, lidos com calma e carinho por uma pessoa de verdade. Você pergunta, e a resposta fica guardada numa página só sua.',
  regras: 'Cada pedido é lido e respondido por uma pessoa. As leituras são para reflexão e não substituem médico, psicólogo, advogado nem outro profissional.',
  reembolso: 'Créditos não usados podem ser devolvidos em dinheiro até 7 dias depois da compra. Pedido recusado devolve os créditos na hora.',
  prazo: 72, lembrete: 12, validade: 180, guardar: 180,
  volta: '', limiteDia: 0, fechoAviso: true, depoimentos: true, boasVindas: { tipo: 'nada', valor: 0 }, cupons: [], indicacao: { ativa: false, quemIndica: 10, indicado: 5, limite: 10 },
  pacotes: [{ id: 'p20', nome: 'Pacote de 20', creditos: 20, valor: 2000, ativo: true }, { id: 'p100', nome: 'Pacote de 100', creditos: 100, valor: 10000, ativo: true }],
  servicos: LJ_SERVICOS, catalogo: LJ_CATALOGO
};
const LJ_MAX = { nome: 60, texto: 4000, pergunta: 3000, creditos: 100000, valor: 10000000, pacotes: 20, servicos: 60, arquivo: 20 * 1048576, imagem: 300 * 1024, faq: 40, faixas: 10 };
const LJ_PRIVACIDADE = 2; // sobe quando o texto de privacidade da página mudar: a página pede o aceite de novo
const LJ_PRIVACIDADE_CLAUDE = 2; // o primeiro texto que fala do Claude: pedido de quem aceitou um mais antigo não vai para o conector
