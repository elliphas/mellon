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
  pdf: { nome: 'PDF de uma resposta já entregue', campos: [], sobre: true }
};
// [id, nome, descrição, tipo, preço, ligado de fábrica, oráculo do app]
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
  ['pdf', 'PDF completo', 'O jogo inteiro em PDF, para guardar.', 'pdf', 30, true, '']
].map(([id, nome, desc, tipo, preco, ativo, oraculo]) => ({ id, nome, desc, tipo, preco, ativo, oraculo }));
const LJ_TEMAS = { noite: 'Noite (roxo e dourado)', vinho: 'Vinho', mata: 'Mata (verde)', claro: 'Claro' };
const LJ_PADRAO = {
  nome: 'Leituras e oráculos', tema: 'noite', pausada: false, avisoPausa: '',
  apresentacao: 'Tarot, oráculos e mapa astral, feitos com calma por uma pessoa. Você compra créditos, faz o seu pedido e recebe a resposta na sua página.',
  regras: 'Cada pedido é lido e respondido por uma pessoa. As leituras são para reflexão e não substituem médico, psicólogo, advogado nem outro profissional.',
  reembolso: 'Créditos não usados podem ser devolvidos em dinheiro até 7 dias depois da compra. Pedido recusado devolve os créditos na hora.',
  prazo: 72, lembrete: 12, validade: 180, guardar: 180,
  volta: '', limiteDia: 0, fechoAviso: true, depoimentos: true, boasVindas: { tipo: 'nada', valor: 0 }, cupons: [], indicacao: { ativa: false, quemIndica: 10, indicado: 5, limite: 10 },
  pacotes: [{ id: 'p20', nome: 'Pacote de 20', creditos: 20, valor: 2000, ativo: true }, { id: 'p100', nome: 'Pacote de 100', creditos: 100, valor: 10000, ativo: true }],
  servicos: LJ_SERVICOS
};
const LJ_MAX = { nome: 60, texto: 4000, pergunta: 3000, creditos: 100000, valor: 10000000, pacotes: 20, servicos: 60, arquivo: 20 * 1048576 };
const LJ_PRIVACIDADE = 2; // sobe quando o texto de privacidade da página mudar: a página pede o aceite de novo
const LJ_PRIVACIDADE_CLAUDE = 2; // o primeiro texto que fala do Claude: pedido de quem aceitou um mais antigo não vai para o conector
