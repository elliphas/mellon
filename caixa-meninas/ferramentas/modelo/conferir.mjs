// Confere o básico antes de publicar, no Node, com armazenamento de mentira. node testes/conferir.mjs
import assert from 'node:assert'; import module from 'node:module'; import { createHash } from 'node:crypto';
module.registerHooks({ resolve: (s, c, n) => (s === 'cloudflare:email' ? { url: 'data:text/javascript,export class EmailMessage{}', shortCircuit: true } : n(s, c)) });
const { default: w, Caixa } = await import('../servidor/caixa.js'), sha = (t) => createHash('sha256').update(t).digest('hex');
class Guarda {
  m = new Map();
  async get(k) { return structuredClone(this.m.get(k)); } async put(k, v) { this.m.set(k, structuredClone(v)); } async delete(k) { this.m.delete(k); } async setAlarm() {} async deleteAlarm() {}
  async list({ prefix = '', reverse, limit = Infinity, start = '', end = '\uffff' } = {}) { const l = [...this.m].filter(([k]) => k.startsWith(prefix) && k >= start && k < end).sort(([a], [b]) => (a < b ? -1 : 1)); if (reverse) l.reverse(); return new Map(structuredClone(l.slice(0, limit))); }
}
const DONO = 'dono_' + 'a'.repeat(64), ELA = 'assistente_' + 'b'.repeat(64), env = { RESUMO_DONO: sha(DONO) }, caixa = new Caixa({ storage: new Guarda(), waitUntil() {} }, env); env.CAIXA = { idFromName: (n) => n, get: () => caixa };
const http = async (metodo, p, k, corpo) => { const r = await w.fetch(new Request('https://x' + p, { method: metodo, headers: k ? { Authorization: 'Bearer ' + k } : {}, body: corpo && JSON.stringify(corpo) }), env), t = await r.text(); return { s: r.status, j: t.startsWith('{') ? JSON.parse(t) : t }; };
assert.equal((await http('GET', '/no-ar')).s, 200, 'a página pública responde');
assert.equal((await http('GET', '/dono/estado', 'dono_' + 'c'.repeat(64))).s, 401, 'chave inventada não entra');
const cad = (await http('GET', '/dono/cadastro', DONO)).j.cadastro; assert.deepEqual([cad.assistentes.length, cad.apps.length, cad.repositorio, cad.servidores.map((x) => x.id).join()], [1, 0, '', 'caixa'], 'a caixa nasce vazia e genérica');
assert.equal((await http('PUT', '/dono/chave/assistente', DONO, { resumo: sha(ELA) })).s, 200, 'cria a chave da assistente');
assert.equal((await http('POST', '/dono/recados', DONO, { para: ['assistente'], titulo: 'Olá', texto: 'Primeiro recado.' })).s, 200, 'escreve');
const r = await http('POST', '/mcp/' + ELA, null, { jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name: 'ler_novos', arguments: {} } }); assert(JSON.stringify(r.j).includes('Primeiro recado.'), 'e a assistente lê');
console.log('O servidor da caixa passou no teste.');
