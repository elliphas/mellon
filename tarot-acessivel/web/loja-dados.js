// Ânima: os dados de fábrica da loja. Só dados, sem tela. O app e o servidor leem esta mesma lista (loja/preparar.js).
// Tudo aqui se muda depois, no app ou no bot. Valores em centavos; preços em créditos.
'use strict';

// tipo: o que a página pede a consulente
const LJ_TIPOS = {
  pergunta: { nome: 'Pergunta', campos: ['pergunta'] },
  jogo: { nome: 'Consulta', campos: ['pergunta', 'detalhes'] },
  mapa: { nome: 'Com dados de nascimento', campos: ['nascimento', 'pergunta'] },
  sinastria: { nome: 'Com duas pessoas', campos: ['nascimento', 'outra', 'pergunta'] },
  esclarecimento: { nome: 'Sobre uma resposta já entregue', campos: ['pergunta'], sobre: true },
  livro: { nome: 'Livro de leituras: compra única, entregue na hora', campos: [], direto: true },
  pdf: { nome: 'PDF de uma resposta já entregue', campos: [], sobre: true, velho: true } // virou o livro; fica só para os pedidos antigos
};
// [id, nome, descrição, tipo, preço, ligado de fábrica, oráculo do app, créditos que voltam na compra (só o livro)]
const LJ_SERVICOS = [
  ['pergunta', 'Uma pergunta', 'Uma pergunta, uma resposta.', 'pergunta', 20, true, 'cartas'],
  ['jogo', 'Consulta de cartas completa', 'Uma tiragem maior, sobre o tema que você escolher.', 'jogo', 50, true, 'cartas'],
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
  ['O que é o Livro de leituras?', 'É um PDF com as suas perguntas e respostas. Você paga uma vez, e ele cresce a cada resposta nova. Leva também as respostas de antes da compra. As fotos das cartas entram também. Áudio e outros arquivos entram só pelo nome.'],
  ['Quem lê o que eu escrevo?', 'Só quem atende. A sua pergunta sai fechada do seu aparelho. Quem atende pode usar inteligência artificial, o Claude, da Anthropic, ou a Muse, da Meta, para ler o pedido e escrever a resposta, e é sempre uma pessoa que revisa e aprova. O texto completo está em Regras e uso dos dados.'],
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
const LJ_MAX = { nome: 60, texto: 4000, pergunta: 3000, creditos: 100000, valor: 10000000, pacotes: 20, servicos: 60, arquivo: 20 * 1048576, imagem: 300 * 1024, flyer: 5 * 1048576, flyerAlt: 500, foto: 300 * 1024, publicar: 9 * 1048576, audio: 5 * 1048576, audioDur: 600, faq: 40, faixas: 10 }; // audio e audioDur: o áudio da resposta, em bytes e segundos. flyer: o que a Muse sugere, antes de o app diminuir; o que o app guarda cabe em imagem, e o que a Muse publica vai como veio
const LJ_PRIVACIDADE = 5; // sobe quando o texto de privacidade da página mudar: a página pede o aceite de novo
// "Algo deu errado?", na página de quem é consulente. urgente: quem atende é avisado na hora pelo bot, sem o texto. fim: relato encerrado
const LJ_RELATO = {
  max: 2000,
  areas: { outro: { nome: 'Não sei ou outro lugar' }, pagina: { nome: 'Minha página' }, acesso: { nome: 'Entrar na minha página', urgente: true }, pedido: { nome: 'Fazer ou ver um pedido' }, pagamento: { nome: 'Pagamento', urgente: true }, creditos: { nome: 'Créditos', urgente: true }, resposta: { nome: 'Resposta que não chegou ou não abre', urgente: true }, imagens: { nome: 'Imagens' }, telegram: { nome: 'Avisos no Telegram' } },
  estados: { novo: { nome: 'novo', cliente: 'Recebido' }, triado: { nome: 'triado pela Muse', cliente: 'Recebido' }, analise: { nome: 'em análise', cliente: 'Em análise' }, resolvido: { nome: 'resolvido', cliente: 'Resolvido', fim: true }, naoebug: { nome: 'não é bug', cliente: 'Encerrado', fim: true } }
};
const LJ_PRIVACIDADE_CLAUDE = 2; // o primeiro texto que fala do Claude: pedido de quem aceitou um mais antigo não vai para o conector
const LJ_PRIVACIDADE_CALCULO = 3; // o primeiro que diz que signos, casas e aspectos calculados podem ir
const LJ_PRIVACIDADE_MUSE = 5; // o primeiro que diz que a Muse, da Meta, pode ler a pergunta e o nome: pedido de quem aceitou um mais antigo não vai para a ponte

// ==== REGRAS ==== Daqui para baixo não vai para a página de consulente (loja/preparar.js corta aqui).
/** A conferência dos ajustes, uma só para a loja, para o app e para o conector do Claude. Só contas: sem rede e sem guardar nada. */
const LJ_REGRAS = (() => {
class Problema extends Error { constructor(msg, status) { super(msg); this.status = status || 400; } }
/** Tira o que não se vê e o que inverte a leitura; corta no tamanho. */
const texto = (v, max) => String(v === undefined || v === null ? '' : v).replace(/\r\n?/g, '\n').replace(/[\u0000-\u0009\u000b-\u001f\u007f-\u009f\u200b-\u200f\u2028-\u202e\u2060-\u206f\ufeff]/g, '').trim().slice(0, max);
function inteiro(v, min, max, nome) {
  const n = typeof v === 'string' && /^[+-]?\d+$/.test(v.trim()) ? Number(v) : v;
  if (!Number.isInteger(n) || n < min || n > max) throw new Problema(nome + ': escreva um número inteiro de ' + min + ' a ' + max + '.');
  return n;
}
const idServe = (i) => /^[a-z0-9]{1,24}$/.test(i || '');

// ---------------------------------------------------------------- ajustes da loja
const tem = (o, k) => typeof k === 'string' && Object.prototype.hasOwnProperty.call(o, k);
function perguntaCerta(f) {
  if (!f || !idServe(f.id)) throw new Problema('Pergunta sem código.');
  const p = texto(f.p, 200), r = texto(f.r, 3000);
  if (!p || !r) throw new Problema('A pergunta frequente precisa da pergunta e da resposta.');
  return { id: f.id, p, r, ativo: f.ativo !== false };
}
/** Imagem da loja: só o código do que já foi mandado. Sem texto alternativo não entra. */
function imagemCerta(i, nome, max) {
  if (!i) return null;
  const alt = texto(i.alt, max || 200).replace(/\s+/g, ' ');
  if (!/^[a-f0-9]{12}$/.test(i.v || '')) throw new Problema('A imagem não foi guardada. Escolha de novo.');
  if (!alt) throw new Problema('Escreva o texto alternativo: ' + nome + '.');
  return { v: i.v, alt };
}
/** Quantidade escolhida por quem compra. */
function avulsoCerto(a) {
  if (!a || !Array.isArray(a.faixas || [])) throw new Problema('Ajuste da quantidade mal escrito.');
  const min = inteiro(a.min, 1, LJ_MAX.creditos, 'Mínimo de créditos'), max = inteiro(a.max, 1, LJ_MAX.creditos, 'Máximo de créditos'), preco = inteiro(a.preco, 1, 100000, 'Preço por crédito, em centavos');
  if (max < min) throw new Problema('O máximo de créditos precisa ser igual ou maior que o mínimo.');
  if (max * preco > LJ_MAX.valor) throw new Problema('Com esse preço, o máximo passaria de ' + reais(LJ_MAX.valor) + '. Diminua o máximo de créditos.');
  const faixas = (a.faixas || []).map((f) => ({ de: inteiro(f && f.de, min, max, 'Começo da faixa de bônus'), bonus: inteiro(f && f.bonus, 1, LJ_MAX.creditos, 'Créditos de bônus') })).sort((x, y) => x.de - y.de);
  if (faixas.length > LJ_MAX.faixas) throw new Problema('Até ' + LJ_MAX.faixas + ' faixas de bônus.');
  if (new Set(faixas.map((f) => f.de)).size !== faixas.length) throw new Problema('Há duas faixas de bônus com o mesmo começo.');
  return { ativo: a.ativo !== false, min, max, preco, faixas };
}
function pacoteCerto(p) {
  if (!p || !idServe(p.id)) throw new Problema('Pacote sem código.');
  const nome = texto(p.nome, LJ_MAX.nome);
  if (!nome) throw new Problema('O pacote precisa de um nome.');
  return { id: p.id, nome, creditos: inteiro(p.creditos, 1, LJ_MAX.creditos, 'Créditos do pacote'), valor: inteiro(p.valor, 1, LJ_MAX.valor, 'Valor do pacote em centavos'), ativo: p.ativo !== false };
}
/** Serviço que já vem na loja. Flyer é só para os que quem atende cria, para uma ocasião. */
const deFabrica = (id) => LJ_SERVICOS.some((s) => s.id === id);
function servicoCerto(s) {
  if (!s || !idServe(s.id)) throw new Problema('Serviço sem código.');
  if (!Object.prototype.hasOwnProperty.call(LJ_TIPOS, s.tipo)) throw new Problema('Tipo de serviço desconhecido.');
  if (LJ_TIPOS[s.tipo].velho) throw new Problema('O PDF de uma resposta virou o Livro de leituras. Escolha outro tipo.');
  const nome = texto(s.nome, LJ_MAX.nome);
  if (!nome) throw new Problema('O serviço precisa de um nome.');
  const c = { id: s.id, nome, desc: texto(s.desc, 300), tipo: s.tipo, preco: inteiro(s.preco, 0, LJ_MAX.creditos, 'Preço em créditos'), ativo: s.ativo !== false, oraculo: /^[a-z]{0,20}$/.test(s.oraculo || '') ? s.oraculo || '' : '' };
  if (s.icone) { if (!tem(LJ_ICONES, s.icone)) throw new Problema('Ícone desconhecido.'); c.icone = s.icone; }
  if (s.img && deFabrica(s.id)) throw new Problema('O flyer é só para serviço criado por você, para uma ocasião. ' + nome + ' já vem na loja.');
  if (s.img) c.img = imagemCerta(s.img, 'flyer de ' + nome, LJ_MAX.flyerAlt);
  if (s.tipo === 'livro') { c.volta = inteiro(s.volta || 0, 0, LJ_MAX.creditos, 'Créditos que voltam'); if (c.volta > c.preco) throw new Problema('O livro devolve ' + c.volta + ' créditos, mais do que o preço. Mude primeiro quanto volta.'); }
  return c;
}
function cupomCerto(k) {
  if (!k || !/^[A-Z0-9]{3,20}$/.test(k.id || '')) throw new Problema('O cupom precisa de um código de 3 a 20 letras e números.');
  const tipo = k.tipo === 'desconto' ? 'desconto' : 'bonus';
  if (k.ate && !/^\d{4}-\d{2}-\d{2}$/.test(k.ate)) throw new Problema('A data do cupom está errada.');
  return { id: k.id, tipo, valor: inteiro(k.valor, 1, tipo === 'desconto' ? 90 : 10000, tipo === 'desconto' ? 'Desconto por cento' : 'Créditos do cupom'), limite: inteiro(k.limite, 1, 10000, 'Limite de usos'), ate: k.ate || '', ativo: k.ativo !== false };
}
/** A loja configurada antes do livro: ele entra no lugar do PDF completo. Nenhum outro serviço muda, e o preço do PDF só fica se a pessoa tinha trocado o de fábrica. */
function catalogoEmDia(c) {
  if (c && c.faq) c = Object.assign({}, c, { faq: c.faq.map((f) => Object.assign({}, f, { r: String(f.r || '').replace('Áudio, imagem e arquivo entram só pelo nome.', 'As fotos das cartas entram também. Áudio e outros arquivos entram só pelo nome.').replace('é sempre uma pessoa que revisa e publica.', 'é sempre uma pessoa que revisa e aprova.').replace('Quem atende pode usar o Claude, uma inteligência artificial, para ler o pedido e escrever um rascunho, e é', 'Quem atende pode usar inteligência artificial, o Claude, da Anthropic, ou a Muse, da Meta, para ler o pedido e escrever a resposta, e é') })) }); // frases de fábrica de antes da 1.69 e da 1.76
  if (c && c.servicos && c.servicos.some((s) => s.id === 'jogo' && s.nome === 'Jogo de cartas completo')) c = Object.assign({}, c, { servicos: c.servicos.map((s) => (s.id === 'jogo' && s.nome === 'Jogo de cartas completo' ? Object.assign({}, s, { nome: 'Consulta de cartas completa' }) : s)) }); // nome de fábrica de antes da 1.82; o que a pessoa escreveu fica
  if (!c || !c.servicos || c.catalogo >= LJ_CATALOGO) return c;
  const l = c.servicos.slice(), i = l.findIndex((s) => s.tipo === 'pdf'), livro = Object.assign({}, LJ_SERVICOS.find((s) => s.tipo === 'livro'));
  if (i >= 0 && l[i].preco !== 30) { livro.preco = l[i].preco; livro.volta = Math.min(livro.volta, livro.preco); }
  if (!l.some((s) => s.tipo === 'livro')) l.splice(i < 0 ? l.length : i, i < 0 ? 0 : 1, livro);
  return Object.assign({}, c, { servicos: l.filter((s) => s.tipo !== 'pdf'), catalogo: LJ_CATALOGO }, c.apresentacao === LJ_APRESENTACAO_VELHA ? { apresentacao: LJ_PADRAO.apresentacao } : {});
}
const semRepetir = (l, oque) => { if (new Set(l.map((x) => x.id)).size !== l.length) throw new Problema('Há ' + oque + ' com o mesmo código.'); return l; };
/** Junta as mudanças aos ajustes. Só passa o que se conhece; o que vier errado derruba tudo, com o motivo. */
function ajustesCertos(antes, m) {
  const c = Object.assign({}, LJ_PADRAO, antes), n = {};
  const poe = (k, f) => { if (m[k] !== undefined) n[k] = f(m[k]); };
  poe('nome', (v) => { const t = texto(v, LJ_MAX.nome); if (!t) throw new Problema('A loja precisa de um nome.'); return t; });
  ['apresentacao', 'regras', 'reembolso'].forEach((k) => poe(k, (v) => texto(v, LJ_MAX.texto)));
  poe('avisoPausa', (v) => texto(v, 500));
  poe('tema', (v) => { if (!Object.prototype.hasOwnProperty.call(LJ_TEMAS, v)) throw new Problema('Aparência desconhecida.'); return v; });
  poe('cores', (v) => { if (!v || !tem(LJ_FUNDOS, v.fundo) || !tem(LJ_DESTAQUES, v.destaque)) throw new Problema('Cor desconhecida.'); return { fundo: v.fundo, destaque: v.destaque }; });
  poe('saudacao', (v) => texto(v, 600));
  poe('imagens', (v) => ({ logo: imagemCerta(v && v.logo, 'foto ou logotipo'), capa: imagemCerta(v && v.capa, 'imagem de capa') }));
  poe('faq', (v) => { if (!Array.isArray(v) || v.length > LJ_MAX.faq) throw new Problema('Até ' + LJ_MAX.faq + ' perguntas frequentes.'); return semRepetir(v.map(perguntaCerta), 'perguntas'); });
  poe('avulso', avulsoCerto);
  poe('pausada', (v) => !!v);
  poe('prazo', (v) => inteiro(v, 1, 720, 'Prazo de resposta em horas'));
  poe('lembrete', (v) => inteiro(v, 0, 240, 'Lembrete em horas antes do prazo'));
  poe('validade', (v) => inteiro(v, 0, 3650, 'Validade em dias'));
  poe('guardar', (v) => inteiro(v, 7, 3650, 'Dias que o arquivo fica na página'));
  poe('pacotes', (v) => { if (!Array.isArray(v) || v.length > LJ_MAX.pacotes) throw new Problema('Até ' + LJ_MAX.pacotes + ' pacotes.'); return semRepetir(v.map(pacoteCerto), 'pacotes'); });
  poe('servicos', (v) => { if (!Array.isArray(v) || v.length > LJ_MAX.servicos) throw new Problema('Até ' + LJ_MAX.servicos + ' serviços.'); const l = semRepetir(v.map(servicoCerto), 'serviços'); if (l.filter((s) => s.tipo === 'livro').length > 1) throw new Problema('A loja só tem um Livro de leituras. Mude o que já existe.'); return l; });
  poe('volta', (v) => { if (!v) return ''; if (!/^\d{4}-\d{2}-\d{2}$/.test(v) || isNaN(Date.parse(v + 'T12:00:00Z')) || new Date(v + 'T12:00:00Z').toISOString().slice(0, 10) !== v) throw new Problema('A data de volta não existe.'); return v; });
  poe('limiteDia', (v) => inteiro(v, 0, 1000, 'Limite de pedidos por dia'));
  poe('fechoAviso', (v) => !!v);
  poe('depoimentos', (v) => !!v);
  poe('boasVindas', (v) => { const tipo = ['credito', 'desconto'].includes(v && v.tipo) ? v.tipo : 'nada'; return { tipo, valor: tipo === 'nada' ? 0 : inteiro(v.valor, 1, tipo === 'desconto' ? 100 : 1000, tipo === 'desconto' ? 'Desconto por cento' : 'Créditos de boas-vindas') }; });
  poe('indicacao', (v) => { const i = Object.assign({}, c.indicacao, v); return { ativa: !!i.ativa, quemIndica: inteiro(i.quemIndica, 0, 1000, 'Créditos para quem indica'), indicado: inteiro(i.indicado, 0, 1000, 'Créditos para quem chega'), limite: inteiro(i.limite, 1, 1000, 'Limite de indicações por pessoa') }; });
  poe('cupons', (v) => { if (!Array.isArray(v) || v.length > 50) throw new Problema('Até 50 cupons.'); return semRepetir(v.map(cupomCerto), 'cupons'); });
  poe('pix', (v) => {
    if (!v) return null;
    const chave = pixChaveNormal(v.chave, v.tipo);
    if (!chave) return null;
    if (chave.length > 77 || !/^[A-Za-z0-9@.+_-]+$/.test(chave)) throw new Problema('A chave Pix tem algo que não pode.');
    return { chave, nome: texto(v.nome, 25), cidade: texto(v.cidade, 15) };
  });
  return Object.assign(c, n);
}

const reais = (centavos) => { const [i, d] = (centavos / 100).toFixed(2).split('.'); return 'R$ ' + i.replace(/\B(?=(\d{3})+$)/g, '.') + ',' + d; };
const creditos = (n) => n + (Math.abs(n) === 1 ? ' crédito' : ' créditos');

// ---------------------------------------------------------------- mudar pelo Claude
// Cada mudança tem um caminho: 'tema', 'servicos/<id>' (o item inteiro; nulo apaga), 'servicos/<id>/preco', 'avulso/min', 'ordem' (das perguntas).
// O que não está nestas listas não se lê nem se muda por lá: chave Pix, imagens (nem o flyer do serviço, que fica como está), boas-vindas em créditos, indicação e tudo de consulente.
const ITENS = {
  servicos: ['serviço', { nome: 'nome', desc: 'descrição', tipo: 'o que a página pede', preco: 'preço', volta: 'créditos que voltam na compra', oraculo: 'oráculo do Ânima', icone: 'ícone', ativo: 'aparece na loja' }],
  pacotes: ['pacote', { nome: 'nome', creditos: 'créditos', valor: 'valor', ativo: 'à venda' }],
  cupons: ['cupom', { tipo: 'o que dá', valor: 'quanto', limite: 'limite de usos', ate: 'vale até', ativo: 'valendo' }],
  faq: ['pergunta frequente', { p: 'pergunta', r: 'resposta', ativo: 'aparece na página' }]
};
const AVULSO = { ativo: 'ligada', min: 'mínimo', max: 'máximo', preco: 'preço de cada crédito', faixas: 'bônus por faixa' };
const SOLTOS = { nome: 'nome da loja', saudacao: 'boas-vindas', apresentacao: 'apresentação', regras: 'regras', reembolso: 'devolução do dinheiro', prazo: 'prazo de resposta', lembrete: 'lembrete antes do prazo', validade: 'validade dos créditos', guardar: 'tempo dos arquivos na página', limiteDia: 'pedidos por dia', tema: 'tema', cores: 'cores', pausada: 'em pausa', volta: 'volta em', avisoPausa: 'recado da pausa' };
const CHAVES = Object.keys(SOLTOS).concat(Object.keys(ITENS), 'avulso');
/** Os ajustes que o Claude pode ver. */
const semImg = (s) => { if (!s || !s.img) return s; const { img, ...r } = s; return r; };
const paraClaude = (c) => Object.fromEntries(CHAVES.map((k) => [k, k === 'servicos' && c[k] ? c[k].map(semImg) : c[k]]));
function podeMudar(caminho) {
  const [a, id, k, mais] = String(caminho).split('/');
  if (mais !== undefined || !(id === undefined ? caminho === 'ordem' || tem(SOLTOS, a) : a === 'avulso' ? tem(AVULSO, id) && k === undefined : tem(ITENS, a) && /^[A-Za-z0-9]{1,24}$/.test(id) && (k === undefined || tem(ITENS[a][1], k)))) throw new Problema('Isso não se muda por aqui: ' + caminho + '.');
}
function ler(c, caminho) {
  const [a, id, k] = caminho.split('/');
  if (caminho === 'ordem') return c.faq.map((x) => x.id);
  if (id === undefined || a === 'avulso') return id === undefined ? c[a] : c.avulso[id];
  const x = c[a].find((y) => y.id === id); return k === undefined ? semImg(x) : x && x[k];
}
/** Muda a cópia c, sem conferir o valor: quem confere é fechar. */
function por(c, caminho, v) {
  podeMudar(caminho);
  const [a, id, k] = caminho.split('/');
  if (caminho === 'ordem') { const onde = (x) => { const i = v.indexOf(x.id); return i < 0 ? v.length : i; }; c.faq = c.faq.slice().sort((x, y) => onde(x) - onde(y)); return; }
  if (id === undefined) { c[a] = v; return; }
  if (a === 'avulso') { c.avulso = Object.assign({}, c.avulso, { [id]: v }); return; }
  const i = c[a].findIndex((y) => y.id === id); c[a] = c[a].slice();
  if (k !== undefined) { if (i < 0) throw new Problema('Não há mais ' + ITENS[a][0] + ' ' + id + ' na loja.'); c[a][i] = Object.assign({}, c[a][i], { [k]: v }); return; }
  if (v && a === 'servicos') { v = Object.assign({}, v); delete v.img; if (i >= 0 && c[a][i].img) v.img = c[a][i].img; } // o flyer só muda na tela do serviço
  if (!v) { if (i >= 0) c[a].splice(i, 1); } else if (i >= 0) c[a][i] = Object.assign({}, v, { id }); else c[a].push(Object.assign({}, v, { id }));
}
/** Texto que a conferência cortaria: melhor recusar do que guardar pela metade. */
function cortou(a, b) { return typeof a === 'string' ? typeof b === 'string' && texto(a, 1e7).length > b.length : !!a && typeof a === 'object' && !!b && Object.keys(a).some((k) => cortou(a[k], b[k])); }
/** Confere a cópia mudada com as mesmas regras das telas. Devolve só o que mudou, pronto para guardar, e os ajustes inteiros. hoje: AAAA-MM-DD */
function fechar(antes, depois, hoje) {
  const m = Object.fromEntries(CHAVES.filter((k) => JSON.stringify(antes[k]) !== JSON.stringify(depois[k])).map((k) => [k, depois[k]]));
  if (m.volta && m.volta <= hoje) throw new Problema('A data de volta precisa ser depois de hoje.');
  if (depois.volta && !depois.pausada) { if (m.volta) throw new Problema('A data de volta só vale com a loja em pausa.'); m.volta = ''; }
  (m.servicos || []).forEach((s) => {
    const v = antes.servicos.find((x) => x.id === s.id);
    if (v && v.tipo !== s.tipo && (v.tipo === 'livro' || s.tipo === 'livro')) throw new Problema('O Livro de leituras não vira outro serviço, e outro serviço não vira o livro.');
    if (s.oraculo && !CS_ORACULOS.some((o) => o.id === s.oraculo)) throw new Problema('Oráculo desconhecido: ' + s.oraculo + '.');
  });
  const c = ajustesCertos(antes, m), muda = Object.fromEntries(Object.keys(m).map((k) => [k, c[k]])), k = Object.keys(m).find((x) => cortou(m[x], muda[x]));
  if (k) throw new Problema('Texto comprido demais em ' + (SOLTOS[k] || (ITENS[k] || ['quantidade'])[0]) + '. Encurte.');
  return { muda, inteira: Object.assign({}, antes, c) };
}
const data = (v) => v.split('-').reverse().join('/'), nomeDe = (x) => x.nome || x.p || x.id;
/** O caminho em palavras: 'serviço Runas, preço'. */
function falarCaminho(c, caminho) {
  const [a, id, k] = caminho.split('/');
  if (caminho === 'ordem') return 'ordem das perguntas frequentes';
  if (id === undefined) return SOLTOS[a] || a;
  if (a === 'avulso') return 'quantidade à escolha, ' + AVULSO[id];
  const x = c[a].find((y) => y.id === id); return ITENS[a][0] + ' ' + (x ? nomeDe(x) : id) + (k ? ', ' + ITENS[a][1][k] : '');
}
/** O valor em palavras. */
function falarValor(c, caminho, v) {
  const [a, id, k] = caminho.split('/'), campo = k || (a === 'avulso' ? id : a), n = (um, varios) => v + ' ' + (v === 1 ? um : varios);
  if (caminho === 'ordem') return v.map((x) => { const f = c.faq.find((y) => y.id === x); return f ? f.p : x; }).join(' | ');
  if (id !== undefined && k === undefined && a !== 'avulso') return !v ? 'fora da loja' : Object.keys(ITENS[a][1]).filter((x) => v[x] !== undefined && v[x] !== '').map((x) => ITENS[a][1][x] + ': ' + falarValor(c, caminho + '/' + x, v[x])).join('; ');
  if (v === true || v === false) return v ? 'sim' : 'não';
  if (campo === 'icone') return v && LJ_ICONES[v] ? LJ_ICONES[v][0] : 'automático';
  if (campo === 'volta' && v && !k) return data(v);
  if (campo === 'ate') return v ? data(v) : 'não vence';
  if (v === undefined || v === null || v === '') return 'vazio';
  if (a === 'pacotes' && campo === 'valor') return reais(v);
  if (a === 'avulso' && campo === 'preco') return reais(v);
  if (campo === 'faixas') return v.length ? v.map((f) => 'a partir de ' + f.de + ', mais ' + f.bonus).join('; ') : 'sem bônus';
  if (campo === 'preco' || campo === 'creditos' || campo === 'volta' || campo === 'min' || campo === 'max') return v === 0 && campo === 'preco' ? 'sem custo' : creditos(v);
  if (a === 'servicos' && campo === 'tipo') return LJ_TIPOS[v] ? LJ_TIPOS[v].nome : v;
  if (a === 'servicos' && campo === 'oraculo') return (CS_ORACULOS.find((o) => o.id === v) || { nome: v }).nome;
  if (a === 'cupons' && campo === 'tipo') return v === 'desconto' ? 'desconto por cento' : 'créditos a mais';
  if (a === 'tema') return LJ_TEMAS[v] || v;
  if (a === 'cores') return 'fundo ' + (LJ_FUNDOS[v.fundo] || [v.fundo])[0] + ', títulos e botões ' + (LJ_DESTAQUES[v.destaque] || [v.destaque])[0];
  if (a === 'prazo' || a === 'lembrete') return n('hora', 'horas');
  if (a === 'validade' || a === 'guardar') return a === 'validade' && !v ? 'não vencem' : n('dia', 'dias');
  if (a === 'limiteDia') return v ? String(v) : 'sem limite';
  return String(v);
}
return { Problema, texto, inteiro, pacoteCerto, deFabrica, servicoCerto, cupomCerto, perguntaCerta, catalogoEmDia, ajustesCertos, reais, creditos, paraClaude, podeMudar, ler, por, fechar, falarCaminho, falarValor, CHAVES };
})();
