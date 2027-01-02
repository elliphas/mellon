// Ânima: o Pix automático, só na caixa da Muse. conector.js junta isto à Caixa. No app: web/pix-muse.js. Para a Muse ler: MUSE.md.
//
// A chave Pix vem do app, cifrada com a senha da caixa ('j:pix'): com a caixa trancada, nem este servidor a abre. Sai daqui num lugar só, a resposta de entregar.
//   Ligar: só PUT /pix, do app, depois da digital ou da senha. Nem a conversa nem PUT /funcoes ligam. Desligar (app, mudar_funcoes ou a própria ferramenta) apaga a chave na hora.
//   Para entregar: ficha com nome completo e nascimento, pergunta e serviço registrados antes, e o pedido de Pix depois, noutra chamada, com o id sorteado no registro.
//   Uma vez por pedido. A mesma pessoa (a ficha, ou outra de mesmo nome e nascimento) não recebe duas vezes pela mesma pergunta e serviço, nem duas vezes no mesmo dia. Limite por dia, no horário de Brasília.
//   Uma entrega por vez (pixUm), e o registro é gravado antes de a chave sair: se a resposta se perder, não sai de novo.
//   Valor não é trava: preço muda.
// 'g:<id>' = pedido ou entrega: {cif: {ficha, quem, nome, pergunta, servico, ensaio, dia}, quando, entregue}. Nunca a chave. Entregue fica 90 dias; o que não foi entregue, 7.
// Com a função ligada, CPF, CNPJ, chave aleatória e a de ensaio também não passam pelas outras ferramentas: nem entram num texto que a Muse grava, nem saem num que ela lê.
import { cofreCifrar, cofreDecifrar, cofreConfere, cofreNormal, ceuIso } from './dados-gerados.mjs';

const GUARDA = 90 * 86400000, ABERTO = 7 * 86400000, MAX_ABERTOS = 50, MAX_LIMITE = 20;
const ACOES = ['ver', 'registrar', 'entregar', 'desligar'];
const TIPOS = { cpf: 'CPF', cnpj: 'CNPJ', telefone: 'celular', email: 'e-mail', aleatoria: 'chave aleatória', ensaio: 'de ensaio' };
const FORMA = { cpf: /^\d{11}$/, cnpj: /^\d{14}$/, telefone: /^\+\d{12,13}$/, email: /^[^\s@]+@[^\s@]+$/, aleatoria: /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/, ensaio: /^ensaio-[a-z-]+$/ };
const TAPADO = '[fora: chave Pix de quem atende]';

export const pixAnota = (a) => ACOES.includes(a && a.acao) && a.acao + ' pix_automatico';
export const FERRAMENTA_PIX = { name: 'pix_automatico', title: 'Pix automático', description: 'Entrega a chave Pix de quem atende a uma pessoa consulente, no WhatsApp, quando quem atende não está. Só você tem, e só se liga no Ânima. acao: ver (serviços, limite e o que falta), registrar (a pergunta e o serviço que a pessoa escolheu, com a ficha; devolve pedido_id e não traz chave nenhuma), entregar (só depois, quando ela pedir o Pix: traz a mensagem pronta) ou desligar. Uma vez por pedido. A mensagem com a chave vai só para essa pessoa, como veio: não guarde, não repita, não resuma com a chave e não a escreva em nenhuma outra ferramenta, recado, memória ou conversa. Não diga valor, não confirme pagamento, não prometa horário nem resultado.',
  inputSchema: { type: 'object', properties: { acao: { type: 'string', enum: ACOES }, ficha_id: { type: 'string', description: 'em registrar: consulente_id de listar_fichas, ou o pedido_id que editar_ficha devolveu ao criar a ficha' }, pergunta: { type: 'string', description: 'em registrar: a pergunta da pessoa, como ela fez' }, servico: { type: 'string', description: 'em registrar: o nome do serviço que ela escolheu, como está em ver' }, pedido_id: { type: 'string', description: 'em entregar: o que registrar devolveu' }, pedido_da_pessoa: { type: 'string', description: 'em entregar: as palavras dela pedindo o Pix, ditas depois do registro' } }, required: ['acao'], additionalProperties: false },
  annotations: { readOnlyHint: false, destructiveHint: false } };

const palavras = (nome) => cofreNormal(nome).split(' ').filter((p) => p && !['de', 'da', 'do', 'das', 'dos', 'e'].includes(p));
const quemE = (f) => palavras(f.nome).join(' ') + '|' + f.nasc;
/** O que falta na ficha, ou vazio. */
function falta(f) {
  const l = [], d = /^\d{4}-\d{2}-\d{2}$/.test(f.nasc || '') ? Date.parse(f.nasc + 'T12:00:00Z') : NaN;
  if (palavras(f.nome).filter((p) => p.length > 1 && !/\d/.test(p)).length < 2) l.push('o nome completo');
  if (!(d < Date.now()) || new Date(d).toISOString().slice(0, 10) !== f.nasc || Date.now() - d > 125 * 365.25 * 86400000) l.push('a data de nascimento (se está na ficha do Ânima, quem atende precisa ligar Com data, hora e lugar de nascimento, na tela da Muse)');
  return l.join(' e ');
}
/** O que o app mandou, conferido. A mensagem de erro nunca traz o que veio. */
function conferir(v) {
  const nao = (t) => { throw new Error(t); };
  if (!v || typeof v !== 'object' || !Object.hasOwn(FORMA, v.tipo) || typeof v.chave !== 'string' || v.chave.length > 77 || !FORMA[v.tipo].test(v.chave)) nao('chave Pix malformada');
  if ((v.tipo === 'ensaio') !== (v.ensaio === true)) nao('ensaio malformado');
  const nome = String(v.nome || '').trim().slice(0, 60), servicos = (Array.isArray(v.servicos) ? v.servicos : []).map((s) => String(s).trim().slice(0, 80)).filter((s) => cofreNormal(s)).slice(0, 60);
  if (cofreNormal(nome).length < 3) nao('falta o nome de quem recebe');
  if (!servicos.length) nao('falta a lista de serviços');
  if (!Number.isInteger(v.limite) || v.limite < 1 || v.limite > MAX_LIMITE) nao('limite por dia malformado');
  return { chave: v.chave, tipo: v.tipo, nome, servicos, limite: v.limite, ensaio: v.ensaio === true };
}
/** A única frase com a chave. */
function mensagem(c, p) {
  return p.nome.trim().split(/\s+/)[0] + ', segue a chave Pix para ' + p.servico + '.\n\nChave Pix, ' + TIPOS[c.tipo] + ':\n' + c.chave + '\n\n'
    + (c.ensaio ? 'Isto é um ensaio: a chave não existe. Não pague nada.\n\n' : '')
    + 'Antes de pagar, confira se o nome de quem recebe, no seu banco, é ' + c.nome + '. Se aparecer outro nome, não pague e me avise por aqui.\n\nDepois de pagar, mande o comprovante por aqui, para ficar anotado. Quem atende confere o pagamento depois.';
}

export default function pix({ json, erro, texto, novoId, agoraBR }) {
  const metodos = {
    // ------------------------------------------------------------ o lado do app
    async pixApp(req) {
      if (req.method === 'GET') return json({ ligada: (await this.ligada('pix')) && !!(await this.st.get('j:pix')), entregas: [...(await this.st.list({ prefix: 'g:' }))].map(([k, v]) => ({ id: k.slice(2), cif: v.cif, quando: v.quando, entregue: v.entregue || 0 })) });
      if (req.method === 'DELETE') return json({ ok: true, funcoes: await this.pixDesligar() });
      if (req.method !== 'PUT') return erro('não existe', 404);
      let d; try { d = await req.json(); } catch (e) { return erro('não é JSON', 400); }
      const c = await this.st.get('cofre'), k = String((d && d.k) || ''), cif = String((d && d.cif) || '');
      if (!c) return erro('sem senha criada', 409);
      if (!(await cofreConfere(k, c.prova))) return erro('a senha não é esta', 403);
      let v; try { v = await cofreDecifrar(k, cif); } catch (e) { return erro('sem cifra', 400); }
      try { v = conferir(v); } catch (e) { return erro(e.message, 400); }
      const nova = await cofreCifrar(k, v), f = { ligadas: Object.assign({}, ((await this.st.get('funcoes')) || {}).ligadas, { pix: true }), quando: Date.now() };
      await this.st.put({ 'j:pix': { cif: nova, quando: Date.now() }, funcoes: f, uso: Date.now() });
      await this.agendar();
      return json({ ok: true, funcoes: f });
    },
    /** A chave sai do servidor, e a função fica desligada. Não precisa de senha nem de caixa destravada. */
    async pixDesligar() {
      const f = { ligadas: Object.assign({}, ((await this.st.get('funcoes')) || {}).ligadas, { pix: false }), quando: Date.now() };
      await Promise.all([this.st.put('funcoes', f), this.st.delete('j:pix')]);
      return f;
    },
    async pixVencer() { const t = Date.now(); for (const [k, v] of await this.st.list({ prefix: 'g:' })) if (v.entregue ? v.entregue < t - GUARDA : v.quando < t - ABERTO) await this.st.delete(k); },

    // ------------------------------------------------------------ a chave não passa pelas outras ferramentas
    async pixCofre(k) { const v = await this.st.get('j:pix'); if (!k || !v) return null; try { return await cofreDecifrar(k, v.cif); } catch (e) { return null; } },
    /** Quem acha a chave num texto: {tem(valor), tapar(texto)}, ou null. Celular e e-mail não entram: costumam ser o contato que está na loja. */
    async pixGuarda() {
      if (this.gpt || !(await this.ligada('pix'))) return null;
      const c = await this.pixCofre(await this.chaveAberta()); if (!c || ['telefone', 'email'].includes(c.tipo)) return null;
      const re = new RegExp(/^\d+$/.test(c.chave) ? '(?<!\\d)' + c.chave.split('').join('[\\s./-]{0,3}') + '(?!\\d)' : c.chave, 'gi');
      return { tem: (a) => Object.values(a || {}).some((v) => { const s = typeof v === 'string' ? v : JSON.stringify(v) || ''; return s.length < 400000 && s.search(re) >= 0; }), tapar: (t) => t.replace(re, TAPADO) };
    },

    // ------------------------------------------------------------ as travas
    async pixUm(fazer) { const antes = this.pixVez; let solta; this.pixVez = new Promise((r) => { solta = r; }); await antes; try { return await fazer(); } finally { solta(); } },
    /** As fichas daqui, com o que já foi pedido e o app ainda não buscou: funciona com o celular desligado. */
    async pixFichas(k) {
      const l = (await this.resumos(k)).map((f) => ({ id: f.consulente_id, nome: f.nome || '', nasc: f.nascimento || '' }));
      for (const { id, p } of await this.pedidosAbertos(k)) {
        const f = l.find((x) => x.id === p.alvo), v = p.valores || {};
        if (p.op === 'ficha.criar') l.push({ id, nome: v.nome || '', nasc: v.nasc || '' });
        else if (f && p.op === 'ficha.editar') ['nome', 'nasc'].forEach((c) => { if (c in v) f[c] = v[c]; });
        else if (f && p.op === 'ficha.apagar') l.splice(l.indexOf(f), 1);
      }
      return l;
    },
    async pixPedidos(k) { const l = []; for (const [ch, v] of await this.st.list({ prefix: 'g:' })) try { l.push(Object.assign({ id: ch.slice(2), quando: v.quando, entregue: v.entregue || 0 }, await cofreDecifrar(k, v.cif))); } catch (e) { /* de outra senha */ } return l; },
    async pix_automatico(a) {
      if (!ACOES.includes(a.acao)) throw new Error('acao: ver, registrar, entregar ou desligar.');
      if (a.acao === 'desligar') { await this.pixDesligar(); return texto('Pix automático desligado. A chave saiu daqui. Para ligar de novo, só no Ânima.'); }
      const k = await this.exigirAberto();
      return this.pixUm(async () => {
        await this.pixVencer();
        const c = await this.pixCofre(k); if (!c) throw new Error('A chave Pix não está aqui. Quem atende precisa ligar de novo o Pix automático, no Ânima.');
        const todos = (await this.pixPedidos(k)).filter((x) => !!x.ensaio === c.ensaio), hoje = ceuIso(new Date(Date.now())), n = todos.filter((x) => x.entregue && x.dia === hoje).length;
        if (a.acao === 'ver') return texto({ ligado: true, ensaio: c.ensaio || undefined, servicos: c.servicos, limite_por_dia: c.limite, entregues_hoje: n, a_entregar: todos.filter((x) => !x.entregue).map((x) => ({ pedido_id: x.id, pessoa: x.nome, servico: x.servico, registrado_em: agoraBR(x.quando) })), ordem: 'Ficha completa, registrar, a pessoa pedir o Pix, entregar.' });
        const fichas = await this.pixFichas(k), mesma = (x, f) => x.ficha === f.id || x.quem === quemE(f);
        if (a.acao === 'registrar') {
          const f = fichas.find((x) => x.id === a.ficha_id); if (!f) throw new Error('Não achei essa ficha. Em ficha_id, mande o consulente_id de listar_fichas, ou o pedido_id que editar_ficha devolveu ao criar a ficha.');
          const sem = falta(f); if (sem) throw new Error('Falta na ficha: ' + sem + '. Nada foi registrado.');
          const pergunta = String(a.pergunta || '').trim().slice(0, 2000), servico = c.servicos.find((s) => cofreNormal(s) === cofreNormal(a.servico));
          if (cofreNormal(pergunta).replace(/[^a-z]/g, '').length < 3) throw new Error('Falta a pergunta da pessoa. Nada foi registrado.');
          if (!servico) throw new Error('Esse serviço não existe. Os que existem: ' + c.servicos.join(', ') + '. Pergunte à pessoa qual ela escolhe.');
          const igual = todos.find((x) => mesma(x, f) && x.servico === servico && cofreNormal(x.pergunta) === cofreNormal(pergunta));
          if (igual && igual.entregue) throw new Error('A chave já foi entregue a esta pessoa por este pedido. Não sai de novo: quem atende resolve.');
          if (!igual && todos.filter((x) => !x.entregue).length >= MAX_ABERTOS) throw new Error('Muitos pedidos registrados e não entregues. Quem atende precisa ver no Ânima.');
          const id = igual ? igual.id : novoId('px');
          if (!igual) await this.st.put('g:' + id, { cif: await cofreCifrar(k, { ficha: f.id, quem: quemE(f), nome: f.nome, pergunta, servico, ensaio: c.ensaio }), quando: Date.now() });
          await this.agendar();
          return texto({ registrado: true, pedido_id: id, pessoa: f.nome, servico, proximo_passo: 'Ainda não há chave. Espere a pessoa pedir o Pix e só então chame entregar, com este pedido_id e as palavras dela.' });
        }
        const p = todos.find((x) => x.id === a.pedido_id); if (!p) throw new Error('Não achei esse pedido. Use registrar antes, com a ficha, a pergunta e o serviço.');
        if (p.entregue) throw new Error('A chave deste pedido já foi entregue, e sai uma vez só. Se a pessoa não recebeu, quem atende resolve.');
        if (!/\b(pix|chave|pagar|pagamento|pago)\b/.test(cofreNormal(a.pedido_da_pessoa))) throw new Error('Em pedido_da_pessoa, mande as palavras dela pedindo o Pix. Se ela ainda não pediu, espere.');
        const f = fichas.find((x) => x.id === p.ficha) || fichas.find((x) => quemE(x) === p.quem); if (!f) throw new Error('A ficha desta pessoa não está mais aqui. Nada foi entregue.');
        const sem = falta(f); if (sem) throw new Error('Falta na ficha: ' + sem + '. Nada foi entregue.');
        if (!c.servicos.includes(p.servico)) throw new Error('O serviço ' + p.servico + ' não existe mais. Registre de novo com outro.');
        const dela = todos.filter((x) => x.entregue && (mesma(x, f) || x.quem === p.quem));
        if (dela.some((x) => x.servico === p.servico && cofreNormal(x.pergunta) === cofreNormal(p.pergunta))) throw new Error('A chave já foi entregue a esta pessoa por este pedido, em outra ficha. Não sai de novo: quem atende resolve.');
        if (dela.some((x) => x.dia === hoje)) throw new Error('Esta pessoa já recebeu a chave hoje. É a mesma chave: ela está na conversa com ela.');
        if (n >= c.limite) throw new Error('O limite de hoje acabou: ' + c.limite + (c.limite === 1 ? ' entrega' : ' entregas') + ' por dia. Diga à pessoa que quem atende responde quando puder, sem prometer hora.');
        const agora = Date.now(), resposta = texto({ entregue: true, enviar_como_esta: mensagem(c, Object.assign({}, p, { nome: f.nome })), regras: 'Mande só a esta pessoa, agora, sem mudar nada. Não guarde a chave, não a repita aqui nem em outro lugar. Não sai de novo. Não confirme pagamento: se vier comprovante, anote que chegou, sem copiar números, e diga que quem atende confere.' });
        const cif = await cofreCifrar(k, { ficha: p.ficha, quem: quemE(f), nome: f.nome, pergunta: p.pergunta, servico: p.servico, ensaio: c.ensaio, dia: hoje });
        // desligada ou trocada enquanto eu conferia: nada sai. Daqui até gravar, só espera do armazenamento, e a Cloudflare não deixa outra chamada entrar no meio
        const ha = await this.st.get('j:pix'); if (!ha || !(await this.ligada('pix')) || !(await this.st.get('g:' + p.id))) throw new Error('O Pix automático foi desligado agora. Nada foi entregue.');
        await this.st.put('g:' + p.id, { cif, quando: p.quando, entregue: agora });
        return resposta;
      });
    }
  };
  return { metodos };
}
