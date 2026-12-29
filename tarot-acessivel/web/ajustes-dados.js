// Ânima: os ajustes que o Claude pode ler e pedir para mudar pelo conector. Só dados, sem tela.
// O app e o servidor leem esta mesma lista (conector/preparar.js junta este arquivo ao do conector) e os dois conferem o valor.
// Ficam fora de propósito, e não entram nunca: chave da IA, token do Mercado Pago, chave Pix, senhas, sons e imagens do aparelho.
'use strict';

const CF_GESTOS = { batidas2: 'duas batidinhas', batidas3: 'três batidinhas', girar: 'girar o pulso', inclinar: 'inclinar a ponta', nenhum: 'nenhum, só o botão' };
const CF_SONS = { 'tigela-eletronica': 'sino eletrônico 1', 'sino-eletronico': 'sino eletrônico 2', 'tigela-nepal': 'tigela do Nepal', tingsha: 'tingsha', meu: 'meu som, já escolhido no aparelho', nenhum: 'nenhum' };
const CF_SN = 'sim ou não';
// [grupo, [[chave no app, nome, tipo]]]; tipo: CF_SN, [mínimo, máximo], número (tamanho do texto) ou {valor: nome}
const CF_AJUSTES_GRUPOS = [
  ['Imagem da tiragem', [
    ['fundo', 'Cor do fundo', { escuro: 'roxo escuro', preto: 'preto', verde: 'verde de mesa de cartas', vinho: 'vinho', azul: 'azul noite', claro: 'creme claro', branco: 'branco' }],
    ['tamanho', 'Tamanho das cartas', { 240: 'pequenas', 320: 'médias', 420: 'grandes' }],
    ['nomes', 'Nome embaixo de cada carta', CF_SN], ['numeros', 'Número de cada carta', CF_SN], ['titulo', 'Título da tiragem', CF_SN], ['data', 'Data', CF_SN],
    ['assinatura', 'Assinatura', 120], ['marcaDagua', "Marca d'água", { nenhuma: 'nenhuma', discreta: 'discreta', forte: 'forte' }],
    ['oraculistaImagem', 'Nome de quem atende na imagem', CF_SN], ['oraculistaPdf', 'Nome de quem atende no PDF', CF_SN]
  ]],
  ['Aparência', [
    ['tema', 'Tema', { profunda: 'noite profunda, preto e dourado', noite: 'noite mística, roxo e dourado', vinho: 'vinho e ouro', floresta: 'verde e dourado', ceu: 'azul e prata', pergaminho: 'claro, papel antigo', contraste: 'alto contraste' }],
    ['fonteTitulo', 'Letra dos títulos', { cinzel: 'Cinzel', marcellus: 'Marcellus', playfair: 'Playfair Display', greatvibes: 'Great Vibes, cursiva', sistema: 'a comum do celular' }],
    ['fonteTexto', 'Letra do texto', { sistema: 'a comum do celular', cormorant: 'Cormorant Garamond', lora: 'Lora', quicksand: 'Quicksand' }],
    ['letra', 'Tamanho da letra', { normal: 'normal', grande: 'grande', enorme: 'muito grande' }],
    ['botoes', 'Botões', { brilho: 'com brilho', liso: 'lisos', contorno: 'só o contorno' }],
    ['densidade', 'Espaço entre os itens', { conforto: 'confortável', compacto: 'compacto' }],
    ['fundoTela', 'Fundo das telas', { estrelas: 'estrelas que piscam', paradas: 'estrelas paradas', liso: 'liso' }],
    ['animacoes', 'Animações', { todas: 'todas', baralho: 'só as do baralho', nenhuma: 'nenhuma' }],
    ['explicacoes', 'Explicações nas telas', { auto: 'automático', mostrar: 'sempre na tela', esconder: 'sempre no botão Ajuda' }],
    ['icones', 'Ícones nos botões', CF_SN], ['ornamentos', 'Traço dourado nos títulos', CF_SN], ['menuLinhas', 'Descrição em outra linha nos menus', CF_SN], ['simples', 'Modo simples, sem enfeites', CF_SN], ['mostrarRepetir', 'Botão Repetir na tela inicial', CF_SN]
  ]],
  ['Som, fala e vibração', [
    ['abertura', 'Abertura do app', { completa: 'logo com som', som: 'só o som', nada: 'nada' }], ['somAbertura', 'Som da abertura', CF_SONS], ['volumeAbertura', 'Volume da abertura', [0, 100]], ['falarBoasVindas', 'Falar boas-vindas', CF_SN],
    ['som', 'Som das cartas', CF_SN], ['somCartas', 'Qual som das cartas', { gravado: 'gravações', feito: 'feito pelo app' }], ['volumeCartas', 'Volume das cartas', [5, 100]],
    ['vibrar', 'Vibrar', CF_SN], ['vibracao', 'Força da vibração', [5, 100]], ['descricaoCartas', 'Falar a descrição da carta tirada', CF_SN],
    ['somMesa', 'Som quando alguém entra na mesa', CF_SONS], ['somChamada', 'Som da chamada', CF_SN], ['somEntrou', 'Som de quem entrou', CF_SN]
  ]],
  ['Gestos e teclas', [
    ['gestos', 'Usar gestos', CF_SN],
    ['gestoEmbaralhar', 'Gesto de embaralhar', { lado: 'balançar de um lado para o outro', qualquer: 'sacudir', girar: 'girar o pulso', nenhum: 'nenhum, só o botão' }],
    ['gestoCortar', 'Gesto de cortar', CF_GESTOS], ['gestoTirar', 'Gesto de tirar', Object.assign({ virar: 'virar o celular para baixo e voltar', puxao: 'um puxão seco' }, CF_GESTOS)], ['gestoTrocar', 'Gesto de trocar de baralho', Object.assign({ virar: 'virar o celular para baixo e voltar', puxao: 'um puxão seco' }, CF_GESTOS)],
    ['sensEmbaralhar', 'Sensibilidade de embaralhar', [5, 100]], ['sensCortar', 'Sensibilidade de cortar', [5, 100]], ['sensTirar', 'Sensibilidade de tirar', [5, 100]], ['sensTrocar', 'Sensibilidade de trocar', [5, 100]],
    ['pausaDigitando', 'Segundos sem gesto depois de digitar', { '2.5': '2,5 segundos', 5: '5 segundos', 0: 'não param' }],
    ['teclasVolume', 'Teclas de volume na mesa', { nada: 'mudam o volume', 'tirar-trocar': 'para cima tira, para baixo troca o baralho', tirar: 'as duas tiram' }]
  ]],
  ['Consulta', [['invertidas', 'Cartas invertidas na nova tiragem', CF_SN], ['cobrancaJeito', 'Jeito de cobrar', { pix: 'Pix manual', mp: 'Mercado Pago' }], ['economia', 'Economizar bateria', CF_SN]]],
  ['Arquivo do consulente', [['arq.nome', 'Nome do atendimento no arquivo', 120], ['arq.frase', 'Frase do fecho', 400], ['arq.ordem', 'Ordem das consultas', { recente: 'da mais recente para a mais antiga', antiga: 'da mais antiga para a mais recente' }]]],
  ['Botões da mesa', [['mesa.trocar', 'Trocar o baralho do gesto', CF_SN], ['mesa.numero', 'Tirar pelo número', CF_SN], ['mesa.todas', 'Tirar todas as que faltam', CF_SN], ['mesa.extra', 'Tirar mais uma carta', CF_SN], ['mesa.desfazer', 'Devolver a última carta', CF_SN], ['mesa.clar', 'Clarificação', CF_SN], ['mesa.imagem', 'Mandar e guardar a imagem', CF_SN], ['mesa.ver', 'Mostrar a imagem', CF_SN],
    ['mesa.cliente', 'Nome de quem recebe', CF_SN], ['mesa.consulta', 'Dados da consulta', CF_SN], ['mesa.notas', 'Anotações da leitura', CF_SN], ['mesa.pdf', 'Inserir em material', CF_SN], ['mesa.aba-consulente', 'Aba Consulente', CF_SN], ['mesa.aba-cobranca', 'Aba Cobrança', CF_SN]]],
  ['Experimentos', [['lab.passo', 'Falar o valor das barras', CF_SN], ['lab.desfazer', 'Desfazer no diário', CF_SN], ['lab.rascunho', 'Rascunho da nova tiragem', CF_SN], ['lab.dica', 'Dica falada em cada tela', CF_SN], ['lab.marcador', 'Marcar tiragens', CF_SN], ['lab.vibraBotao', 'Vibração leve nos botões', CF_SN], ['lab.gravarLeitura', 'Gravar a leitura em áudio', CF_SN], ['lab.erroMotivo', 'Erros com o motivo provável', CF_SN],
    ['lab.falaCarta', 'Minha voz em cada carta', CF_SN], ['lab.roda', 'Roda de ações', CF_SN], ['lab.rodaEsconde', 'Esconder o que está na roda', CF_SN], ['lab.rodaEsquerda', 'Botão Ações à esquerda', CF_SN], ['lab.combo', 'Combo completo e divulgação', CF_SN], ['lab.comboMini', 'Minitelas no combo', CF_SN], ['lab.vozKendra', 'Áudio com a voz do Kendra', CF_SN], ['lab.atualiza', 'Falar o que mudou ao atualizar', CF_SN]]]
];
const CF_AJUSTES = CF_AJUSTES_GRUPOS.flatMap(([grupo, l]) => l.map(([id, nome, tipo]) => ({ id, nome, tipo, grupo })));
const cfAjuste = (id) => CF_AJUSTES.find((a) => a.id === id);
const cfAjusteTipo = (t) => (t === CF_SN ? CF_SN : Array.isArray(t) ? 'número de ' + t[0] + ' a ' + t[1] : typeof t === 'number' ? 'texto até ' + t + ' letras' : t);
const cfAjusteFala = (id, v) => { const t = cfAjuste(id).tipo; return t === CF_SN ? (v ? 'sim' : 'não') : typeof t === 'object' && !Array.isArray(t) ? t[v] || String(v) : v === '' ? 'vazio' : String(v); };
/** O valor certo para o ajuste, ou um erro que diz o que vale. */
function cfAjusteValor(id, v) {
  const a = cfAjuste(id);
  if (!a) throw new Error('Ajuste desconhecido ou que só se muda no aparelho: ' + id + '.');
  const t = a.tipo, ruim = (oque) => { throw new Error(a.nome + ' (' + id + '): ' + oque + '.'); };
  if (t === CF_SN) return typeof v === 'boolean' ? v : ruim('use true ou false');
  if (Array.isArray(t)) { const n = Math.round(Number(v)); return v !== '' && v !== null && typeof v !== 'boolean' && n >= t[0] && n <= t[1] ? n : ruim('vai de ' + t[0] + ' a ' + t[1]); }
  if (typeof t === 'number') return typeof v === 'string' && v.length <= t ? v.trim() : ruim('é um texto de até ' + t + ' letras');
  return Object.prototype.hasOwnProperty.call(t, String(v)) ? String(v) : ruim('há ' + Object.entries(t).map(([k, n]) => k + ' (' + n + ')').join(', '));
}

// aparência do material em PDF; o tema troca as três cores de uma vez
const CF_ESTILO = {
  tema: ['noite', 'preto', 'ceu', 'vinho', 'floresta', 'pergaminho', 'rosa', 'lavanda', 'branco'], pagina: ['a4', 'celular', 'quadrado'],
  efeito: ['liso', 'degrade', 'estrelas', 'lua'], moldura: ['nenhuma', 'fina', 'dupla', 'cantos'],
  fonteTitulo: ['cormorant', 'cinzel', 'playfair', 'lora', 'marcellus', 'greatvibes', 'parisienne', 'dancing', 'quicksand', 'sistema'], fonteTexto: ['cormorant', 'cinzel', 'playfair', 'lora', 'marcellus', 'dancing', 'quicksand', 'sistema'],
  letra: ['p', 'm', 'g', 'gg'], alinhar: ['justificado', 'esquerda', 'centro'], numeros: [true, false], assinatura: [true, false]
};
/** Só o que existe em CF_ESTILO. */
function cfEstilo(o) {
  const r = {};
  Object.entries(o || {}).forEach(([k, v]) => { if (!CF_ESTILO[k] || !CF_ESTILO[k].includes(v)) throw new Error('Aparência errada em ' + k + ': ' + v + '.' + (CF_ESTILO[k] ? ' Há: ' + CF_ESTILO[k].join(', ') + '.' : '')); r[k] = v; });
  return r;
}
// oráculos do combo: [chave, nome, só automático, como se joga no conector: [ferramenta, qual, outros dados]]
const CF_COMBO = [
  ['mapa', 'Mapa astral', true, ['calculos', 'mapa']], ['numerologia', 'Numerologia', true, ['calculos', 'numerologia']], ['tzolkin', 'Calendário maia', true, ['calculos', 'tzolkin']], ['chines', 'Signo chinês', true, ['calculos', 'chines']],
  ['bio', 'Biorritmo', true, ['calculos', 'biorritmo']], ['runas', 'Runas do nome', true, ['calculos', 'nome_runas']], ['cabala', 'Cabala do nome', true, null], ['lua', 'Lua do dia', true, ['calculos', 'lua']],
  ['chakras', 'Chakras', false, ['oraculos', 'chakras_sete']], ['animais', 'Animais de poder', false, ['oraculos', 'animais', { quantidade: 3 }]], ['afirmacao', 'Carta de afirmação', false, ['oraculos', 'afirmacao']], ['cartas', 'Cartas', false, ['tiragens', 'o padrão, ou o que a pessoa disser']],
  ['iching', 'I Ching', false, ['oraculos', 'iching']], ['livro', 'Livro das respostas', false, ['oraculos', 'livro']], ['astragalo', 'Ossos', false, ['oraculos', 'astragalo']], ['varetas', 'Varetas chinesas', false, ['oraculos', 'varetas']],
  ['omikuji', 'Omikuji', false, ['oraculos', 'omikuji']], ['litomancia', 'Pedras', false, ['oraculos', 'litomancia', { quantidade: 3 }]], ['pendulo', 'Pêndulo', false, ['oraculos', 'pendulo']], ['simnao', 'Sim ou não', false, ['oraculos', 'sim_nao']], ['ogham', 'Ogham', false, ['oraculos', 'ogham']]
];
/** Os modos de um combo, completos e conferidos. */
function cfCombo(modos) {
  Object.entries(modos || {}).forEach(([k, m]) => { const c = CF_COMBO.find((x) => x[0] === k); if (!c || !['auto', 'guiado', 'pula'].includes(m) || (c[2] && m === 'guiado')) throw new Error('Oráculo ou modo errado no combo: ' + k + ', ' + m + '. ' + (c && c[2] ? 'Esse só vai em auto ou pula.' : 'Oráculos: ' + CF_COMBO.map((x) => x[0]).join(', ') + '. Modos: auto, guiado, pula.')); });
  const r = {}; CF_COMBO.forEach(([k]) => { r[k] = (modos && modos[k]) || 'pula'; });
  if (!Object.values(r).some((m) => m !== 'pula')) throw new Error('O combo precisa de pelo menos um oráculo.');
  return r;
}
