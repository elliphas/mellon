// O cadastro da caixa: as assistentes, os apps, os servidores e o repositório de quem é dono. Tudo o que era fixo no código e muda de pessoa para pessoa.
// Fica guardado na própria caixa (chave cadastro) e se edita no app. Caixa nova nasce com FABRICA; caixa de antes do cadastro ganha os valores de migracao.mjs, uma vez.
// certo(d) confere e devolve uma cópia limpa: campo desconhecido não entra. O app tem as mesmas regras só para ajudar a digitar; quem decide é aqui.
import { motivoDaRecusa } from './conferir-texto.mjs';

export const MAX = { assistentes: 6, apps: 60, servidores: 12 };
/** Caixa nova: uma assistente, e mais nada de ninguém. */
export const FABRICA = {
  assistentes: [{ id: 'assistente', nome: 'Assistente', artigo: '', jeito: 'mcp', sino: '', papel: 'executa' }],
  apps: [], servidores: [{ id: 'caixa', nome: 'Caixa de recados', fluxo: '', endereco: '', porta: '/no-ar', marca: 'caixa-meninas', loja: false }],
  repositorio: '', principal: 'main', trabalho: '', como_publicar: '', como_testar: '', copia_fluxo: '', copia_destino: '', outros_fluxos: []
};
const RESERVADOS = ['tudo', 'dono', 'caixa', 'outra', 'todos', 'noar', 'mcp', 'constructor', 'valueof', 'tostring'];
export const ID = /^[a-z][a-z0-9]{1,15}$/;
const falta = (m) => { throw new Error(m); };
const lista = (v, nome, max) => { if (!Array.isArray(v)) falta(nome + ': mande uma lista.'); if (v.length > max) falta(nome + ': no máximo ' + max + '.'); for (const x of v) if (!x || typeof x !== 'object' || Array.isArray(x)) falta(nome + ': cada item tem de ser um objeto.'); return v; };
/** Texto de uma linha só, que entra em frases e em pedidos: sem aspas, sinais de marcação nem segredo. */
function linha(v, nome, max, vazio) {
  if (v !== undefined && v !== null && typeof v !== 'string') falta(nome + ' tem de ser texto.');
  const t = String(v || '').normalize('NFC').replace(/\s+/g, ' ').trim();
  if (!t && !vazio) falta('Falta ' + nome + '.');
  if (t.length > max) falta(nome + ' passou de ' + max + ' letras.');
  if (/[\p{Cc}\p{Cf}<>"`{}\\]/u.test(t)) falta(nome + ' tem um sinal que não pode.');
  if (motivoDaRecusa(t)) falta(nome + ' parece ter senha, chave ou dado pessoal. Escreva sem isso.');
  return t;
}
const casa = (v, nome, forma, vazio, max = 100) => { const t = linha(v, nome, max, vazio); if (t && !forma.test(t)) falta(nome + ' não está no formato certo: ' + t.slice(0, 40)); return t; };
const um = (v, nome, l) => { const t = v === undefined ? '' : v; if (!l.includes(t)) falta(nome + ': ' + l.map((x) => x || 'vazio').join(', ') + '.'); return t; };
const semRepetir = (l, campo, nome) => { const s = new Set(l.map((x) => x[campo].toLowerCase())); if (s.size !== l.length) falta(nome + ' repetido.'); return l; };
const RAMO = /^(?!.*(\.\.|\/\/|@\{))[A-Za-z0-9][A-Za-z0-9._/-]*[A-Za-z0-9]$|^[A-Za-z0-9]$/, FLUXO = /^[A-Za-z0-9][A-Za-z0-9._-]*\.ya?ml$/;

function endereco(v) {
  const t = casa(v, 'O endereço do servidor', /^https:\/\/[a-z0-9.-]+(:\d{1,5})?(\/[A-Za-z0-9._~/-]*)?$/i, true, 200).replace(/\/+$/, '');
  if (t && !/\.[a-z]{2,}$/i.test(new URL(t).hostname)) falta('O endereço do servidor precisa ser público, como https://exemplo.com.br.');
  return t;
}
export function certo(d) {
  if (!d || typeof d !== 'object' || Array.isArray(d)) falta('Mande o cadastro inteiro.');
  const assistentes = lista(d.assistentes, 'Assistentes', MAX.assistentes).map((x) => {
    const id = casa(x.id, 'O apelido da assistente', ID, false, 16); if (RESERVADOS.includes(id)) falta('O apelido ' + id + ' é da própria caixa. Escolha outro.');
    return { id, nome: casa(x.nome, 'O nome da assistente', /^[\p{L}\p{N}][\p{L}\p{N} .'-]*$/u, false, 30), artigo: um(x.artigo, 'artigo', ['', 'a', 'o']), jeito: um(x.jeito, 'jeito', ['mcp', 'rest']), sino: um(x.sino, 'sino', ['', 'rotina', 'email']), papel: um(x.papel, 'papel', ['', 'executa', 'pede']) };
  });
  if (!assistentes.length) falta('A caixa precisa de pelo menos uma assistente.');
  semRepetir(assistentes, 'id', 'Apelido de assistente'); semRepetir(assistentes, 'nome', 'Nome de assistente');
  for (const [k, v, m] of [['papel', 'executa', 'Só uma assistente pode fazer os pedidos.'], ['papel', 'pede', 'Só uma assistente pode pedir com a senha da liberação.'], ['sino', 'rotina', 'Só uma assistente pode usar a campainha por rotina.'], ['sino', 'email', 'Só uma assistente pode usar a campainha por e-mail.']]) if (assistentes.filter((x) => x[k] === v).length > 1) falta(m);
  const apps = lista(d.apps, 'Apps', MAX.apps).map((x) => ({ pasta: casa(x.pasta, 'A pasta do app', /^[a-z0-9][a-z0-9-]*$/, false, 40), nome: linha(x.nome, 'O nome do app', 60), pacote: casa(x.pacote, 'O pacote do app', /^[a-z][a-z0-9_]*(\.[a-z][a-z0-9_]*)+$/i, true, 120) }));
  if (apps.some((x) => RESERVADOS.includes(x.pasta))) falta('Essa pasta tem um nome que a caixa usa. Escolha outra.');
  semRepetir(apps, 'pasta', 'Pasta de app'); semRepetir(apps.filter((x) => x.pacote), 'pacote', 'Pacote de app');
  const servidores = lista(d.servidores, 'Servidores', MAX.servidores).map((x) => ({
    id: casa(x.id, 'O apelido do servidor', ID, false, 16), nome: linha(x.nome, 'O nome do servidor', 60), fluxo: casa(x.fluxo, 'O fluxo do GitHub', FLUXO, true), endereco: endereco(x.endereco),
    porta: casa(x.porta || '/', 'O caminho que o servidor responde', /^\/[A-Za-z0-9._~/-]*$/), marca: linha(x.marca, 'O texto que o servidor responde', 60, true), loja: x.loja === true
  }));
  semRepetir(servidores, 'id', 'Apelido de servidor');
  if (servidores.some((x) => x.id !== 'caixa' && RESERVADOS.includes(x.id))) falta('Esse apelido de servidor é da própria caixa. Escolha outro.');
  if (servidores.filter((x) => x.loja).length > 1) falta('Só um servidor pode ser a loja.');
  const caixa = servidores.find((x) => x.id === 'caixa'); // a própria caixa sempre está na lista, e o endereço dela é o que o app já usa
  if (!caixa) { if (servidores.length === MAX.servidores) falta('Servidores: no máximo ' + MAX.servidores + '.'); servidores.push(structuredClone(FABRICA.servidores[0])); } else Object.assign(caixa, { endereco: '', porta: '/no-ar', marca: 'caixa-meninas', loja: false });
  const semNada = (s) => s.replace(/\{pasta\}/g, 'x');
  const receita = (v, nome) => { const t = String(v || ''); linha(semNada(t), nome, 200, true); return t.normalize('NFC').replace(/\s+/g, ' ').trim(); };
  const repo = /^[A-Za-z0-9](?:[A-Za-z0-9-]{0,38})\/(?!\.{1,2}$)[A-Za-z0-9._-]{1,100}$/, outros = d.outros_fluxos || []; if (!Array.isArray(outros) || outros.length > 20) falta('Outros fluxos: mande uma lista de até 20.');
  return {
    assistentes, apps, servidores,
    repositorio: casa(d.repositorio, 'O repositório', repo, true, 140),
    principal: casa(d.principal || 'main', 'O ramo principal', RAMO), trabalho: casa(d.trabalho, 'O ramo de trabalho', RAMO, true),
    como_publicar: receita(d.como_publicar, 'Como publicar'), como_testar: receita(d.como_testar, 'Como testar'),
    copia_fluxo: casa(d.copia_fluxo, 'O fluxo da cópia de segurança', FLUXO, true), copia_destino: casa(d.copia_destino, 'O repositório da cópia', repo, true, 140), outros_fluxos: [...new Set(outros.map((x) => casa(x, 'Outro fluxo', FLUXO)))]
  };
}
