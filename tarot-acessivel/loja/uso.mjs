// Ânima, loja: quanto do plano grátis da Cloudflare já foi, e o aviso pelo bot quando está perto do limite ou quando o token vai vencer.
//   Contado aqui: os pedidos que chegam à loja (de 25 em 25, para não gastar gravações à toa) e o espaço ocupado.
//   Medido pela Cloudflare, se quem atende guardar um token só de leitura: a conta inteira, com a mesa e o conector.
//   O token fica só neste servidor. Nunca volta para o app, não vai na cópia da loja e some ao encerrar.
import { DIA, HORA, Problema, plural, dia as diaDe } from './contas.mjs';

// plano grátis, em https://developers.cloudflare.com/durable-objects/platform/pricing/ (conferido em 29/12/2026). Os do dia zeram à meia-noite de Greenwich
export const LIMITES = { pedidos: 100000, linhasLidas: 5000000, linhasGravadas: 100000, espaco: 5000000000 };
const NOMES = { pedidos: 'pedidos do dia', linhasLidas: 'leituras do dia', linhasGravadas: 'gravações do dia', espaco: 'espaço' };
const API = 'https://api.cloudflare.com/client/v4', LOTE = 25, dUtc = (t) => new Date(t).toISOString().slice(0, 10);

/** Conta um pedido na memória e grava de vez em quando. Se o servidor adormecer antes, perde no máximo 24. */
export function contarUso(loja) { const d = dUtc(loja.agora()); if (!loja.uso || loja.uso.dia !== d) loja.uso = { dia: d, n: 0 }; loja.uso.n++; return loja.uso.n >= LOTE; }
export async function guardarUso(loja) {
  const u = loja.uso; if (!u || !u.n) return 0;
  const n = u.n; u.n = 0; const v = await loja.st.get('uso'), t = v && v.dia === u.dia ? v.n + n : n;
  await loja.st.put('uso', { dia: u.dia, n: t }); return t;
}
const pedidosHoje = async (loja) => { const v = await loja.st.get('uso'), d = dUtc(loja.agora()); return (v && v.dia === d ? v.n : 0) + (loja.uso && loja.uso.dia === d ? loja.uso.n : 0); };
const espaco = async (loja) => { const s = loja.st.sql && loja.st.sql.databaseSize; return typeof s === 'number' ? s : (await loja.st.get('cota')) || 0; };

async function cloudflare(loja, token, caminho, corpo) {
  let r; try { r = await fetch((loja.env.CLOUDFLARE_API || API) + caminho, { method: corpo ? 'POST' : 'GET', headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' }, body: corpo ? JSON.stringify(corpo) : undefined, signal: AbortSignal.timeout(15000) }); } catch (e) { throw new Problema('A Cloudflare não respondeu. Tente de novo.', 502); }
  const j = await r.json().catch(() => ({}));
  if (r.status === 401 || r.status === 403) throw new Problema('A Cloudflare recusou o token. Confira se ele foi copiado inteiro e se tem as duas permissões.', 409);
  if (!r.ok) throw new Problema('A Cloudflare respondeu com erro ' + r.status + '.', 502);
  return j;
}
/** Cada medida é uma pergunta à parte: se a Cloudflare mudar o nome de uma, as outras continuam. */
async function medir(loja, c) {
  const d = dUtc(loja.agora()), pede = async (dentro, tira) => { const j = await cloudflare(loja, c.token, '/graphql', { query: `query($conta:string!,$dia:Date!,$desde:Time!){viewer{accounts(filter:{accountTag:$conta}){${dentro}}}}`, variables: { conta: c.conta, dia: d, desde: d + 'T00:00:00Z' } }), a = j.data && j.data.viewer && j.data.viewer.accounts[0]; if ((j.errors && j.errors.length) || !a) throw new Error('sem resposta'); return tira(a); };
  const soma = (l, k) => (l || []).reduce((s, x) => s + (Number(x.sum && x.sum[k]) || 0), 0);
  const l = [
    ['pedidos', 'x:workersInvocationsAdaptive(limit:1000,filter:{datetime_geq:$desde}){sum{requests}}', (a) => soma(a.x, 'requests')],
    ['objetos', 'x:durableObjectsInvocationsAdaptiveGroups(limit:1000,filter:{date_geq:$dia}){sum{requests}}', (a) => soma(a.x, 'requests')],
    ['linhasLidas', 'x:durableObjectsPeriodicGroups(limit:1000,filter:{date_geq:$dia}){sum{rowsRead}}', (a) => soma(a.x, 'rowsRead')],
    ['linhasGravadas', 'x:durableObjectsPeriodicGroups(limit:1000,filter:{date_geq:$dia}){sum{rowsWritten}}', (a) => soma(a.x, 'rowsWritten')]
  ], o = { quando: loja.agora(), dia: d };
  const r = await Promise.allSettled(l.map(([, q, f]) => pede(q, f))); r.forEach((x, i) => { if (x.status === 'fulfilled') o[l[i][0]] = x.value; });
  const mal = r.filter((x) => x.status === 'rejected'); if (mal.length === l.length) throw mal[0].reason instanceof Problema ? mal[0].reason : new Problema('A Cloudflare não disse o consumo desta conta.', 502);
  return o;
}
/** O consumo oficial, buscado no máximo a cada 30 minutos. */
async function oficial(loja, ja) {
  const c = await loja.st.get('cfToken'); if (!c) return null;
  if (!ja && c.medida && loja.agora() - c.medida.quando < 30 * 60000) return c;
  try { c.medida = await medir(loja, c); c.erro = ''; } catch (e) { c.erro = e.message; }
  await loja.st.put('cfToken', c); return c;
}

export async function verUso(loja, ja) {
  const c = await oficial(loja, ja), n = async (pre) => { let q = 0, ult = ''; for (;;) { const l = [...(await loja.st.list(Object.assign({ prefix: pre, limit: 500 }, ult ? { startAfter: ult } : {}))).keys()]; q += l.length; if (l.length < 500) return q; ult = l[l.length - 1]; } };
  return { limites: LIMITES, hoje: await pedidosHoje(loja), espaco: await espaco(loja), arquivos: (await loja.st.get('cota')) || 0, clientes: await n('c:'), pedidos: await n('p:'), compras: await n('o:'), abertos: await n('i:'), oficial: c ? { medida: c.medida || null, erro: c.erro || '', vence: c.vence || 0 } : null };
}
export async function porToken(loja, corpo) {
  const token = String(corpo.token || '').trim(); if (!/^[A-Za-z0-9_-]{30,200}$/.test(token)) throw new Problema('Isso não parece um token da Cloudflare. Copie de novo.');
  const v = await cloudflare(loja, token, '/user/tokens/verify'); if (!v.result || v.result.status !== 'active') throw new Problema('Este token não está ativo.', 409);
  let conta = String(corpo.conta || '').trim(); if (conta && !/^[a-f0-9]{32}$/.test(conta)) throw new Problema('O código da conta tem 32 letras e números.');
  if (!conta) { const l = (await cloudflare(loja, token, '/accounts?per_page=5')).result || []; if (l.length !== 1) throw new Problema(l.length ? 'Este token vê mais de uma conta. Escreva o código da conta.' : 'Este token não mostra a conta. Escreva o código da conta.', 409); conta = l[0].id; }
  const c = { token, conta, vence: Date.parse(v.result.expires_on || '') || 0 }; c.medida = await medir(loja, c); // só guarda se funcionar
  await loja.st.put('cfToken', c); return verUso(loja);
}

/** 'espaço: 82 por cento'. O que já passou de 80 por cento. */
async function perto(loja, c) {
  const m = c && c.medida && c.medida.dia === dUtc(loja.agora()) ? c.medida : {}, v = { pedidos: Math.max(await pedidosHoje(loja), m.pedidos || 0, m.objetos || 0), linhasLidas: m.linhasLidas || 0, linhasGravadas: m.linhasGravadas || 0, espaco: await espaco(loja) };
  return Object.entries(v).map(([k, x]) => ({ k, p: Math.floor(x / LIMITES[k] * 100) })).filter((x) => x.p >= 80);
}
export async function falaDoUso(loja) { const l = await perto(loja, await loja.st.get('cfToken')); return l.length ? 'Perto do limite do plano grátis: ' + l.map((x) => NOMES[x.k] + ' em ' + x.p + ' por cento').join(', ') + '.' : ''; }
/** Avisa quem atende: uma vez aos 80 e outra aos 95 por cento, por dia (o espaço, uma vez por nível). E 14 e 2 dias antes de o token vencer. */
export async function avisarUso(loja, buscar) {
  const c = buscar ? await oficial(loja) : await loja.st.get('cfToken'), t = loja.agora(), foi = (await loja.st.get('usoAviso')) || {}, d = dUtc(t), falas = [], agora = await perto(loja, c);
  for (const x of agora) { const nivel = x.p >= 95 ? 95 : 80, marca = (x.k === 'espaco' ? '' : d + ' ') + nivel; if (foi[x.k] === marca || (foi[x.k] === (x.k === 'espaco' ? '' : d + ' ') + 95)) continue; foi[x.k] = marca; falas.push('O servidor está em ' + x.p + ' por cento do limite grátis: ' + NOMES[x.k] + '.' + (x.k === 'espaco' ? ' Apague respostas antigas ou diminua os dias que o arquivo fica na página.' : ' Se chegar a 100, a loja para até as 21 horas, no horário de Brasília.')); }
  if (foi.espaco && !agora.some((x) => x.k === 'espaco')) delete foi.espaco;
  if (c && c.vence) { const falta = Math.ceil((c.vence - t) / DIA), nivel = falta <= 0 ? 'fim' : falta <= 2 ? '2' : falta <= 14 ? '14' : ''; const m = nivel && c.vence + ' ' + nivel; if (m && foi.token !== m) { foi.token = m; falas.push(falta <= 0 ? 'O token de leitura da Cloudflare venceu. A loja continua; só o consumo oficial parou.' : 'O token de leitura da Cloudflare vence em ' + plural(falta, 'dia', 'dias') + ', em ' + diaDe(c.vence) + '. Depois disso, a loja continua, mas o consumo oficial para. Crie outro e troque em Uso do servidor.'); } }
  if (!falas.length) return; await loja.st.put('usoAviso', foi); for (const f of falas) await loja.avisar('dono', f);
}
/** Quando olhar de novo. Sem token, basta a limpeza diária e a conta de cada pedido. */
export const proximaConferida = (c, t) => (c ? Math.max(t + HORA, ((c.medida && c.medida.quando) || t) + 3 * HORA) : 0);
