// Loja do Ânima: o livro de créditos e a conferência dos ajustes. Só contas, sem rede e sem guardar nada.
//
// O saldo nunca é um número solto: é a soma dos lançamentos do cliente. Cada lançamento tem
//   n (ordem), quando, tipo, d (muda o disponível), r (muda o reservado), texto e, nos que entram, vence (0 = não vence).
// O nome do lançamento sai do que o causou (compra:<id>, reserva:<id>...). Por isso repetir não credita nem cobra duas vezes.
import { LJ_TIPOS, LJ_PADRAO, LJ_MAX, LJ_TEMAS, LJ_SERVICOS, LJ_CATALOGO, LJ_FUNDOS, LJ_DESTAQUES, LJ_ICONES, LJ_APRESENTACAO_VELHA, pixChaveNormal } from './dados-gerados.mjs';

export const DIA = 86400000, HORA = 3600000;
export class Problema extends Error { constructor(msg, status) { super(msg); this.status = status || 400; } }

export const ordenar = (l) => l.slice().sort((a, b) => a.n - b.n);
export const saldoDe = (l) => l.reduce((s, x) => ({ disponivel: s.disponivel + x.d, reservado: s.reservado + x.r }), { disponivel: 0, reservado: 0 });
/** O que resta de cada entrada de créditos. Gasta-se primeiro o que vence antes. */
export function lotes(l) {
  const ls = [];
  ordenar(l).forEach((x) => {
    if (x.d > 0) ls.push({ id: x.id, resta: x.d, vence: x.vence || 0 });
    else if (x.tipo === 'venceu') { const a = ls.find((y) => y.id === x.lote); if (a) a.resta += x.d; } else {
      let falta = -x.d;
      ls.filter((y) => y.resta > 0).sort((a, b) => (a.vence || Infinity) - (b.vence || Infinity) || 0).forEach((y) => { const t = Math.min(falta, y.resta); y.resta -= t; falta -= t; });
    }
  });
  return ls.filter((x) => x.resta > 0);
}

// ---------------------------------------------------------------- texto que vem de fora
/** Tira o que não se vê e o que inverte a leitura; corta no tamanho. */
export const texto = (v, max) => String(v === undefined || v === null ? '' : v).replace(/\r\n?/g, '\n').replace(/[\u0000-\u0009\u000b-\u001f\u007f-\u009f\u200b-\u200f\u2028-\u202e\u2060-\u206f\ufeff]/g, '').trim().slice(0, max);
/** Nome de gente: sem endereço, sem número, sem símbolo. Ele aparece no Telegram de quem atende. */
export function nomePessoa(v) {
  const n = texto(v, 200).replace(/\s+/g, ' ');
  if (n.length < 2 || n.length > 60 || !/^[\p{L}\p{M} .'’-]+$/u.test(n) || /\.\S/.test(n) || !/\p{L}{2}/u.test(n)) throw new Problema('Escreva o nome só com letras, de 2 a 60.');
  return n;
}
export const semAcento = (s) => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();
export function inteiro(v, min, max, nome) {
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
function imagemCerta(i, nome) {
  if (!i) return null;
  const alt = texto(i.alt, 200).replace(/\s+/g, ' ');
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
export function pacoteCerto(p) {
  if (!p || !idServe(p.id)) throw new Problema('Pacote sem código.');
  const nome = texto(p.nome, LJ_MAX.nome);
  if (!nome) throw new Problema('O pacote precisa de um nome.');
  return { id: p.id, nome, creditos: inteiro(p.creditos, 1, LJ_MAX.creditos, 'Créditos do pacote'), valor: inteiro(p.valor, 1, LJ_MAX.valor, 'Valor do pacote em centavos'), ativo: p.ativo !== false };
}
export function servicoCerto(s) {
  if (!s || !idServe(s.id)) throw new Problema('Serviço sem código.');
  if (!Object.prototype.hasOwnProperty.call(LJ_TIPOS, s.tipo)) throw new Problema('Tipo de serviço desconhecido.');
  if (LJ_TIPOS[s.tipo].velho) throw new Problema('O PDF de uma resposta virou o Livro de leituras. Escolha outro tipo.');
  const nome = texto(s.nome, LJ_MAX.nome);
  if (!nome) throw new Problema('O serviço precisa de um nome.');
  const c = { id: s.id, nome, desc: texto(s.desc, 300), tipo: s.tipo, preco: inteiro(s.preco, 0, LJ_MAX.creditos, 'Preço em créditos'), ativo: s.ativo !== false, oraculo: /^[a-z]{0,20}$/.test(s.oraculo || '') ? s.oraculo || '' : '' };
  if (s.icone) { if (!tem(LJ_ICONES, s.icone)) throw new Problema('Ícone desconhecido.'); c.icone = s.icone; }
  if (s.tipo === 'livro') { c.volta = inteiro(s.volta || 0, 0, LJ_MAX.creditos, 'Créditos que voltam'); if (c.volta > c.preco) throw new Problema('O livro devolve ' + c.volta + ' créditos, mais do que o preço. Mude primeiro quanto volta.'); }
  return c;
}
export function cupomCerto(k) {
  if (!k || !/^[A-Z0-9]{3,20}$/.test(k.id || '')) throw new Problema('O cupom precisa de um código de 3 a 20 letras e números.');
  const tipo = k.tipo === 'desconto' ? 'desconto' : 'bonus';
  if (k.ate && !/^\d{4}-\d{2}-\d{2}$/.test(k.ate)) throw new Problema('A data do cupom está errada.');
  return { id: k.id, tipo, valor: inteiro(k.valor, 1, tipo === 'desconto' ? 90 : 10000, tipo === 'desconto' ? 'Desconto por cento' : 'Créditos do cupom'), limite: inteiro(k.limite, 1, 10000, 'Limite de usos'), ate: k.ate || '', ativo: k.ativo !== false };
}
/** A loja configurada antes do livro: ele entra no lugar do PDF completo. Nenhum outro serviço muda, e o preço do PDF só fica se a pessoa tinha trocado o de fábrica. */
export function catalogoEmDia(c) {
  if (!c || !c.servicos || c.catalogo >= LJ_CATALOGO) return c;
  const l = c.servicos.slice(), i = l.findIndex((s) => s.tipo === 'pdf'), livro = Object.assign({}, LJ_SERVICOS.find((s) => s.tipo === 'livro'));
  if (i >= 0 && l[i].preco !== 30) { livro.preco = l[i].preco; livro.volta = Math.min(livro.volta, livro.preco); }
  if (!l.some((s) => s.tipo === 'livro')) l.splice(i < 0 ? l.length : i, i < 0 ? 0 : 1, livro);
  return Object.assign({}, c, { servicos: l.filter((s) => s.tipo !== 'pdf'), catalogo: LJ_CATALOGO }, c.apresentacao === LJ_APRESENTACAO_VELHA ? { apresentacao: LJ_PADRAO.apresentacao } : {});
}
const semRepetir = (l, oque) => { if (new Set(l.map((x) => x.id)).size !== l.length) throw new Problema('Há ' + oque + ' com o mesmo código.'); return l; };
/** Junta as mudanças aos ajustes. Só passa o que se conhece; o que vier errado derruba tudo, com o motivo. */
export function ajustesCertos(antes, m) {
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

// ---------------------------------------------------------------- como se fala
export const reais = (centavos) => { const [i, d] = (centavos / 100).toFixed(2).split('.'); return 'R$ ' + i.replace(/\B(?=(\d{3})+$)/g, '.') + ',' + d; };
export const creditos = (n) => n + (Math.abs(n) === 1 ? ' crédito' : ' créditos');
export const plural = (n, um, varios) => n + ' ' + (n === 1 ? um : varios);
const FUSO = { timeZone: 'America/Sao_Paulo' };
/** O dia no Brasil, AAAA-MM-DD. */
export const hoje = (t) => new Intl.DateTimeFormat('en-CA', Object.assign({ year: 'numeric', month: '2-digit', day: '2-digit' }, FUSO)).format(t);
export const mesNome = (m) => new Intl.DateTimeFormat('pt-BR', { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date(m + '-15T12:00:00Z'));
export const dia = (t) => new Intl.DateTimeFormat('pt-BR', Object.assign({ day: '2-digit', month: '2-digit', year: 'numeric' }, FUSO)).format(t);
export const diaHora = (t) => new Intl.DateTimeFormat('pt-BR', Object.assign({ day: '2-digit', month: '2-digit' }, FUSO)).format(t) + ' às ' + new Intl.DateTimeFormat('pt-BR', Object.assign({ hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }, FUSO)).format(t);
