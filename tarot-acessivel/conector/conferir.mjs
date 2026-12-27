// Confere o cofre e a sinastria num servidor de verdade: node conferir.mjs https://endereco-do-conector
// Usa uma chave sorteada na hora e dados inventados, e zera tudo no fim. Rode preparar.js antes.
import { LJ_REGRAS, LJ_PADRAO, cofreDerivar, cofreCifrar, cofreDecifrar } from './dados-gerados.mjs';
const url = process.argv[2].replace(/\/$/, '');
const hex = (n) => Array.from(crypto.getRandomValues(new Uint8Array(n)), (x) => x.toString(16).padStart(2, '0')).join('');
const chave = hex(32), senha = 'conferir ' + hex(8);
const api = async (metodo, caminho, corpo) => {
  const r = await fetch(url + '/api' + caminho, { method: metodo, headers: { Authorization: 'Bearer ' + chave, 'Content-Type': 'application/json' }, body: corpo ? JSON.stringify(corpo) : undefined });
  if (!r.ok) throw new Error(metodo + ' ' + caminho + ' respondeu ' + r.status + ': ' + (await r.text()).slice(0, 200));
  return r.json();
};
const mcp = async (name, args) => {
  const r = await (await fetch(url + '/mcp/' + chave, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name, arguments: args } }) })).json();
  if (!r.result || r.result.isError) throw new Error(name + ': ' + (r.result ? r.result.content[0].text : JSON.stringify(r.error)));
  return r.result.content[0].text;
};
let falha = null;
try {
  const sal = btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(16)))), k = await cofreDerivar(senha, sal);
  await api('PUT', '/cofre', { sal, prova: await cofreCifrar(k, 'anima'), k });
  await mcp('destrancar', { senha });
  const c = JSON.parse(await mcp('criar_consulta', { consulente: 'Pessoa Inventada', pergunta: 'teste', tiragens: [{ quantidade: 3 }, { baralho: 'lenormand', tiragem: 'celta', apoio: true }] }));
  const s = await mcp('calcular', { calculo: 'sinastria', pessoa: { nome: 'Um', nascimento: '1990-03-25', hora: '14:30', lugar: 'Porto Alegre RS' }, pessoa2: { nome: 'Dois', nascimento: '1992-11-03', lugar: 'Campinas SP' } });
  if (!/Resumo da relação/.test(s)) throw new Error('a sinastria não saiu');
  const { novas } = await api('GET', '/novas');
  const n = await cofreDecifrar(k, novas[0].cif);
  if (novas[0].id !== c.consulta_id || n.itens.length !== 2 || n.itens[1].cartas.length !== 10) throw new Error('a consulta não voltou como foi criada');
  // funções ligadas e desligadas, agenda cifrada, comparação e esclarecedora
  await mcp('mudar_funcoes', { desligar: ['sorteio'], senha });
  let passou = false; try { await mcp('sortear_cartas', { quantidade: 1 }); passou = true; } catch (e) { if (!/desligada/.test(e.message)) throw e; }
  if (passou) throw new Error('função desligada foi aceita');
  await mcp('mudar_funcoes', { ligar: ['sorteio'], senha });
  await mcp('agenda', { acao: 'marcar', texto: 'lembrete inventado', em_dias: 15 });
  if (JSON.parse(await mcp('agenda', { acao: 'listar' })).lembretes.length !== 1) throw new Error('o lembrete não voltou');
  const { itens } = await api('GET', '/memoria');
  if (itens.length !== 1 || !itens[0].cif || itens[0].v) throw new Error('a agenda não está cifrada');
  await mcp('tirar_esclarecedora', { consulta_id: c.consulta_id, resultado_id: c.resultados[0].id, posicao: 1 });
  // pedidos: a primeira chamada só mostra, a segunda guarda cifrado para o app
  const novo = { novo: true, nome: 'Outra Pessoa Inventada' }, previa = JSON.parse(await mcp('editar_ficha', novo));
  if (!previa.nada_mudou_ainda || (await api('GET', '/novas')).pedidos.length) throw new Error('mudou sem confirmar');
  await mcp('editar_ficha', Object.assign({ confirmar: previa.codigo }, novo));
  const { pedidos } = await api('GET', '/novas');
  if (pedidos.length !== 1 || (await cofreDecifrar(k, pedidos[0].cif)).valores.nome !== novo.nome) throw new Error('o pedido não voltou');
  // os pedidos da loja: só com a função ligada pelo app, cifrados, e o rascunho volta como pedido
  let sem = false; try { await api('PUT', '/loja', { cif: await cofreCifrar(k, { pedidos: [] }) }); } catch (e) { sem = /desligados/.test(e.message); }
  if (!sem) throw new Error('aceitou pedidos da loja com a função desligada');
  await api('PUT', '/funcoes', { ligadas: { loja: true } });
  await api('PUT', '/loja', { cif: await cofreCifrar(k, { pedidos: [{ id: 'abc123', nome: 'Pessoa Inventada', servico: 'Uma pergunta', pergunta: 'teste?' }], fora_daqui: 0 }) });
  if (!/teste\?/.test(await mcp('pedidos_loja', { acao: 'ler', id: 'abc123' }))) throw new Error('o pedido da loja não voltou');
  const rasc = { id: 'abc123', texto: 'rascunho inventado' }, prova = JSON.parse(await mcp('rascunho_loja', rasc));
  await mcp('rascunho_loja', Object.assign({ confirmar: prova.codigo }, rasc));
  if ((await api('GET', '/novas')).pedidos.length !== 2) throw new Error('o rascunho da loja não voltou');
  // publicar na loja: desligado, o conector não recebe a permissão nem publica
  sem = false; try { await api('PUT', '/loja/publicar', { cif: await cofreCifrar(k, { chave: 'x' }) }); } catch (e) { sem = /desligado/.test(e.message); }
  if (!sem) throw new Error('aceitou a permissão de publicar com a função desligada');
  let nao = false; try { nao = !/publicado"/.test(await mcp('publicar_resposta_loja', rasc)); } catch (e) { nao = /desligada/.test(e.message); }
  if (!nao) throw new Error('publicou com a função desligada');
  // os ajustes da loja: a primeira chamada só mostra, e a mudança volta conferida
  await api('PUT', '/funcoes', { ligadas: { loja: true, loja_ajustes: true } });
  await api('PUT', '/loja/ajustes', { cif: await cofreCifrar(k, LJ_REGRAS.paraClaude(LJ_PADRAO)) });
  const muda = { acao: 'mudar', mudar: { servicos: [{ id: 'runas', preco: 15 }] } }, mostra = JSON.parse(await mcp('editar_loja', muda));
  await mcp('editar_loja', Object.assign({ confirmar: mostra.codigo }, muda));
  const ultimo = (await api('GET', '/novas')).pedidos; let achou = false;
  for (const x of ultimo) { const p = await cofreDecifrar(k, x.cif); if (p.op === 'loja.mudar' && p.valores['servicos/runas/preco'] === 15) achou = true; }
  if (!achou) throw new Error('a mudança da loja não voltou');
  // a foto vem do servidor da mesa
  const v = await (await fetch(url + '/mcp/' + chave, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name: 'ver_cartas', arguments: { cartas: ['m00'] } } }) })).json();
  if (!v.result || !v.result.content.some((x) => x.type === 'image')) throw new Error('a foto da carta não veio');
  await mcp('trancar', {});
} catch (e) { falha = e; }
try { await api('DELETE', '/cofre'); } catch (e) { falha = falha || e; }
if (falha) { console.error('O cofre falhou: ' + falha.message); process.exit(1); }
console.log('Cofre conferido: senha, consulta criada, sinastria, busca, funções, agenda, esclarecedora, pedidos, loja, ajustes da loja, foto, trancar e zerar.');
