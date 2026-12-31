// Os três conectores andam por igual: node tarot-acessivel/ferramentas/testar_conector_igual.js
// Acusa ferramenta, campo ou função que esteja em um (Claude, Muse, ChatGPT) e falte em outro. Rápido, sem navegador.
// Diferença só com motivo de proteção, escrita em DE_PROPOSITO, e quem decide é a pessoa dona do app. Exceção que deixou de existir também é acusada.
const assert = require('assert'), { montar, montarConector } = require('./loja_de_teste.js');
const LOJA_GPT = 'ChatGPT sem loja: o texto que o cliente aceita na página fala do Claude e da Muse, e não do ChatGPT';
const DE_PROPOSITO = {
  // ferramenta ou função: { quem não tem: motivo }
  pedidos_loja: { gpt: LOJA_GPT }, rascunho_loja: { gpt: LOJA_GPT }, publicar_resposta_loja: { gpt: LOJA_GPT }, editar_loja: { gpt: LOJA_GPT }, 'função loja': { gpt: LOJA_GPT }, 'função loja_ajustes': { gpt: LOJA_GPT }, 'função loja_publicar': { gpt: LOJA_GPT },
  // só da Muse, à espera de decisão: tocam dados de clientes ou a página da loja
  numeros_loja: { claude: 'contas da loja', gpt: LOJA_GPT }, relatos_loja: { claude: 'texto de clientes', gpt: LOJA_GPT }, audio_loja: { claude: 'voz na resposta ao cliente', gpt: LOJA_GPT }, flyer_loja: { claude: 'publica na página da loja', gpt: LOJA_GPT }, 'função loja_numeros': { claude: 'contas da loja', gpt: LOJA_GPT }, 'função loja_relatos': { claude: 'texto de clientes', gpt: LOJA_GPT },
  // a Muse e o ChatGPT só desligam função pela conversa, e apagam em duas etapas (confirmar)
  'mudar_funcoes.ligar': { muse: 'ligar só no aparelho', gpt: 'ligar só no aparelho' },
  ...Object.fromEntries(['agenda', 'diario', 'modelos', 'significados', 'apagar_mesa'].map((n) => [n + '.confirmar', { claude: 'lá, apagar vai numa etapa só (agenda e diario já têm confirmar, para mudar)' }])),
  'rascunho_loja.audio': { claude: 'vem com audio_loja' }, 'publicar_resposta_loja.audio': { claude: 'vem com audio_loja' },
  // são só telas do aplicativo: nenhum assistente faz nada com elas
  ...Object.fromEntries(['livro', 'audio', 'copia'].map((n) => ['função ' + n, { muse: 'é do aplicativo', gpt: 'é do aplicativo' }]))
};
['agenda.confirmar', 'diario.confirmar'].forEach((n) => delete DE_PROPOSITO[n]);
(async () => {
  const t = await montar(), con = await montarConector(t.guarda.constructor, t.atender);
  try {
    const dona = 'ab'.repeat(32), sha = async (x) => Buffer.from(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(x))).toString('hex'), tem = { claude: new Set(), muse: new Set(), gpt: new Set() };
    for (const q of Object.keys(tem)) {
      const chave = q === 'claude' ? dona : q + '_' + await sha(q + ':' + dona), url = con.base + (q === 'claude' ? '/mcp/' : '/' + q + '/mcp/') + chave;
      if (q !== 'claude') assert((await fetch(con.base + '/api/' + q + '/ligar', { method: 'PUT', headers: { Authorization: 'Bearer ' + dona }, body: '{"noEndereco":true}' })).ok);
      const rpc = async (method, params) => (await (await fetch(url, { method: 'POST', body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }) })).json()).result;
      for (const f of (await rpc('tools/list')).tools) { tem[q].add(f.name); Object.keys(f.inputSchema.properties || {}).forEach((c) => tem[q].add(f.name + '.' + c)); }
      const f = JSON.parse((await rpc('tools/call', { name: 'listar_funcoes', arguments: {} })).content[0].text); f.ligadas.concat(f.desligadas).forEach((x) => tem[q].add('função ' + x.id));
    }
    const erros = [], todos = [...new Set(Object.values(tem).flatMap((s) => [...s]))], NOME = { claude: 'Claude', muse: 'Muse', gpt: 'ChatGPT' };
    for (const x of todos) for (const q of Object.keys(tem)) {
      const mae = x.includes('.') && x.split('.')[0]; if (mae && !tem[q].has(mae)) continue; // a ferramenta inteira já foi acusada
      const motivo = (DE_PROPOSITO[x] || {})[q]; if (!tem[q].has(x) && !motivo) erros.push(x + ' falta em ' + NOME[q]); if (tem[q].has(x) && motivo) erros.push(x + ' já existe em ' + NOME[q] + ': tire de DE_PROPOSITO');
    }
    Object.keys(DE_PROPOSITO).filter((x) => !todos.includes(x)).forEach((x) => erros.push(x + ' não existe mais em nenhum: tire de DE_PROPOSITO'));
    if (erros.length) throw new Error('os conectores não estão iguais:\n' + erros.join('\n') + '\nPonha nos três no mesmo trabalho. Se a diferença for de proteção, pergunte à pessoa dona antes de escrever em DE_PROPOSITO.');
    const n = (q) => [...tem[q]].filter((x) => !/[ .]/.test(x)).length; console.log('Conectores iguais, fora as exceções de propósito. Ferramentas: Claude ' + n('claude') + ', Muse ' + n('muse') + ', ChatGPT ' + n('gpt') + '.');
  } finally { con.fechar(); t.fechar(); }
})().catch((e) => { console.log('FALHOU: ' + e.message); process.exit(1); });
