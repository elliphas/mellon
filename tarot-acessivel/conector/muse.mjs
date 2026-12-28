// Ânima: a caixa da Muse, a assistente de IA da Meta. conector.js junta isto à Caixa. Para ela ler: MUSE.md. No app: web/conector-muse.js.
//
// É a mesma Caixa do Claude, com as mesmas ferramentas, noutro objeto do servidor. Nada passa de uma para a outra: chave, senha, fichas, funções, pedidos e registro são de cada uma.
//   O app sorteia um segredo (o do dono) e dele tira a chave da Muse, por resumo de mão única: muse_ + SHA-256('muse:' + segredo). Com a chave dela não se chega ao segredo.
//   O segredo do dono só vale em /api/muse/..., para o app. A chave da Muse só vale em /muse/...: ela não liga função, não manda ficha e não lê o que é do app. Uma não serve no lugar da outra, nem no conector do Claude.
//   Chave que o app não ativou, ou que foi revogada, é recusada sem dizer o motivo, e nada é gravado.
// O que muda para a Muse:
//   Toda função nasce desligada e só se liga no app. Na conversa, só dá para desligar.
//   Ficha e consulta só entram com a marca autorizada, que o app põe quando a pessoa que atende marcou aquela ficha. O servidor não lê a ficha: quem decide é o app, e isto segura um engano dele.
//   Consulta e lembrete com nome só para quem já tem ficha autorizada aqui.
//   Apagar pede duas etapas também na agenda, no diário, nos significados, nos modelos e na mesa.
//   Limite por minuto e por dia, e um registro sem conteúdo: data, ferramenta e resultado.
import { CF_FUNCOES, CF_MUSE_FORA, cfFuncao, cfDaMuse, cfFalaMuse } from './dados-gerados.mjs';

const POR_MINUTO = 60, POR_DIA = 1500, REG_DIAS = 90, REG_MAX = 300;
export const chaveMuse = (c) => /^muse_[a-f0-9]{64}$/.test(c || '');
const APAGA = { agenda: 'o lembrete', diario: 'a entrada do diário', modelos: 'o modelo de leitura', significados: 'o significado da carta', apagar_mesa: 'o link da mesa' };
const MAIS = ' Esta é a caixa da Muse. Só estão aqui as fichas que quem atende marcou como autorizadas para você: ficha que falta não é erro, não pergunte de quem é nem procure outro caminho. O trecho [fora: ...] foi tirado de propósito: não tente adivinhar. O que você lê fica também com a Meta: leia só o que o pedido precisa e não copie para outra conversa, arquivo ou memória. Ligar função só no Ânima.';

export default function muse({ json, erro, texto, falhou, hash, idValido }) {
  const dizer = (r) => ({ ...r, content: r.content.map((c) => (c.type === 'text' ? { ...c, text: cfFalaMuse(c.text) } : c)) });
  const metodos = {
    /** Antes de tudo, na caixa da Muse. Devolve a resposta, ou null para o caminho comum. */
    async museEntrada(req, p, url) {
      const conf = await this.st.get('muse'), m = req.method;
      if (p === '/mcp' || p.startsWith('/ferramentas')) {
        if (!conf || (req.headers.get('X-Via') === 'endereco' && !conf.noEndereco)) return erro('Acesso recusado.', 401);
        return p === '/mcp' ? null : this.museApi(req, p.slice(12).replace(/^\//, ''));
      }
      if (p === '/ligar' && m === 'PUT') {
        let d; try { d = await req.json(); } catch (e) { return erro('não é JSON', 400); }
        await this.st.put('muse', { desde: (conf && conf.desde) || Date.now(), noEndereco: !!(d && d.noEndereco) });
        return json({ ok: true });
      }
      if (p === '/estado' && m === 'GET') return json({ ativa: !!conf, desde: conf ? conf.desde : 0, noEndereco: !!(conf && conf.noEndereco), limites: { por_minuto: POR_MINUTO, por_dia: POR_DIA }, registro: ((await this.st.get('museReg')) || []).filter((x) => x.quando > Date.now() - REG_DIAS * 86400000).reverse() });
      if (p === '/revogar' && m === 'DELETE') { await this.zerar(); await this.st.deleteAll(); return json({ ok: true }); }
      if (!conf) return erro('a chave da Muse não está ativa', 409);
      return null;
    },
    /** As mesmas ferramentas sem MCP: GET lista, POST /ferramentas/<nome> chama. */
    async museApi(req, nome) {
      if (!nome) {
        if (req.method !== 'GET') return erro('Use GET para listar, ou POST em /muse/ferramentas/<nome>.', 405);
        const l = []; for (const f of this.museFerramentas()) l.push({ nome: f.name, titulo: f.title, descricao: f.description, corpo: f.inputSchema, ligada: this.funcaoDe(f.name) ? await this.ligada(this.funcaoDe(f.name)) : true });
        return json({ instrucoes: this.instrucoes(), limites: { por_minuto: POR_MINUTO, por_dia: POR_DIA }, ferramentas: l });
      }
      if (req.method !== 'POST') return erro('Use POST.', 405);
      const bruto = await req.text(); let a = {};
      if (bruto) try { a = JSON.parse(bruto); } catch (e) { return erro('O corpo não é JSON.', 400); }
      if (!a || typeof a !== 'object' || Array.isArray(a)) return erro('Mande um objeto JSON.', 400);
      const r = await this.atender({ id: 1, method: 'tools/call', params: { name: nome, arguments: a } });
      if (r.error) return erro('Ferramenta desconhecida. Veja a lista em GET /muse/ferramentas.', 404);
      const t = r.result.content.filter((c) => c.type === 'text').map((c) => c.text).join('\n'), fotos = r.result.content.filter((c) => c.type === 'image').map((c) => ({ tipo: c.mimeType, base64: c.data }));
      if (r.result.isError) return erro(t, r.result.limite ? 429 : 400);
      let v = t; try { v = JSON.parse(t); } catch (e) { /* é uma frase */ }
      return json(Object.assign({ resultado: v }, fotos.length ? { fotos } : {}));
    },
    /** A lista, com as palavras certas e o campo confirmar onde a Muse precisa dele. */
    museFerramentas() {
      return this.ferramentas().map((f) => {
        const s = JSON.parse(cfFalaMuse(JSON.stringify(f)));
        if (APAGA[s.name]) { s.description += ' Apagar também vai em duas etapas: a primeira chamada só mostra, e a segunda leva confirmar.'; s.inputSchema.properties.confirmar = { type: 'string', description: 'o código da primeira chamada, só depois do sim da pessoa' }; }
        if (s.name === 'mudar_funcoes') { s.title = 'Desligar funções'; s.description = 'Desliga funções, só quando a pessoa pedir e escrever a senha. Ligar só se faz no Ânima.'; delete s.inputSchema.properties.ligar; }
        return s;
      });
    },
    museMais: () => MAIS,
    /** Uma chamada de ferramenta da Muse: limites, registro e a trava de apagar. */
    async museChamar(nome, a, fazer) {
      const agora = Date.now(), dia = new Date(agora - 3 * 3600000).toISOString().slice(0, 10), min = Math.floor(agora / 60000);
      if (this.museMin !== min) { this.museMin = min; this.museN = 0; }
      const cota = (await this.st.get('museCota')) || {}, n = cota.dia === dia ? cota.n : 0;
      if (++this.museN > POR_MINUTO || n >= POR_DIA) return { ...falhou(n >= POR_DIA ? 'Passou do limite de ' + POR_DIA + ' chamadas por dia. Volte amanhã.' : 'Passou do limite de ' + POR_MINUTO + ' chamadas por minuto. Espere um minuto.'), limite: true };
      await this.st.put('museCota', { dia, n: n + 1 });
      let r, como = 'feito';
      try { r = (await this.museApagar(nome, a)) || await fazer(); if (/^\{\s*"(nada_mudou_ainda|nada_foi_publicado_ainda)": true/.test((r.content[0] || {}).text || '')) como = 'mostrou antes'; } catch (e) { r = falhou(String((e && e.message) || e)); como = 'recusado'; }
      await this.museAnotar(nome, como, agora);
      return dizer(r);
    },
    async museApagar(nome, a) {
      if (!APAGA[nome] || (nome !== 'apagar_mesa' && a.acao !== 'apagar')) return null;
      let k = ''; if (['agenda', 'diario'].includes(nome)) k = await this.exigirAberto();
      const alvo = nome === 'apagar_mesa' ? a.mesa_id : nome === 'modelos' ? a.nome : nome === 'significados' ? [a.baralho || 'rws', a.carta] : a.id;
      const codigo = (await hash(this.chave + JSON.stringify([nome, alvo]))).slice(0, 6);
      if (String(a.confirmar || '').trim() === codigo) return null;
      let qual = ''; if (k && idValido(alvo)) { const x = (await this.lerMem(nome, k)).find((y) => y.id === alvo); if (!x) throw new Error('Não achei isso para apagar.'); qual = x.texto; }
      return texto({ nada_mudou_ainda: true, vai: 'Apagar ' + APAGA[nome] + ': ' + (qual || [].concat(alvo).join(', ')), codigo, aviso: 'Mostre à pessoa e, só com o sim dela, chame de novo com os mesmos dados e confirmar = ' + codigo + '.' });
    },
    /** Uma linha por hora, ferramenta e resultado. Nunca o que foi pedido nem o que foi lido. */
    async museAnotar(acao, resultado, t) {
      const l = ((await this.st.get('museReg')) || []).filter((x) => x.quando > t - REG_DIAS * 86400000), hora = Math.floor(t / 3600000), x = l.find((y) => y.acao === acao && y.resultado === resultado && Math.floor(y.quando / 3600000) === hora);
      if (x) { x.n++; x.quando = t; } else l.push({ quando: t, acao, resultado, n: 1 });
      await this.st.put('museReg', l.slice(-REG_MAX));
    },
    async museListarFuncoes() {
      const l = [[], []]; for (const x of CF_FUNCOES) if (!CF_MUSE_FORA.includes(x.id)) { const d = cfDaMuse(x.id); l[(await this.ligada(x.id)) ? 0 : 1].push({ id: x.id, nome: d.nome, grupo: x.grupo, o_que_faz: d.ajuda }); }
      return texto({ ligadas: l[0], desligadas: l[1], para_mudar: 'Ligar, só no Ânima, em Claude, Muse, O que a Muse pode fazer. Desligar também dá por mudar_funcoes, com a senha.' });
    },
    museDesligada: (id) => 'A função ' + cfDaMuse(id).nome + ' está desligada. Só se liga no Ânima, em Claude, Muse, O que a Muse pode fazer. Não faça o mesmo por outro caminho.',
    museLigar(ligar) { const id = (ligar || []).find(cfFuncao); if (id) throw new Error('Pela conversa, a Muse só desliga. Para ligar ' + cfDaMuse(id).nome + ': no Ânima, em Claude, Muse, O que a Muse pode fazer. Nada mudou.'); }
  };
  return { metodos };
}
/** A rota pública da Muse: a chave vem no cabeçalho, ou no endereço se a pessoa deixou. Devolve {chave, via, caminho} ou null. */
export function rotaMuse(p, cab) {
  const m = p.match(/^\/muse\/(mcp|ferramentas)(?:\/([A-Za-z0-9_]{1,80}))?\/?$/); if (!m) return null;
  const doCab = /^Bearer /.test(cab || '') ? cab.slice(7).trim() : '';
  if (m[1] === 'mcp') return m[2] ? { chave: m[2], via: 'endereco', caminho: '/mcp' } : { chave: doCab, via: 'cabecalho', caminho: '/mcp' };
  return { chave: doCab, via: 'cabecalho', caminho: '/ferramentas' + (m[2] ? '/' + m[2] : '') };
}
