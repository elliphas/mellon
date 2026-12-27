// O conector do Poco de Bolso num servidor local, com armazenamento de mentira, para o teste do Andrew. Diz a porta na primeira linha.
import http from 'node:http'; import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'andrew-')), arq = path.join(tmp, 'c.mjs');
fs.copyFileSync(path.join(path.dirname(fileURLToPath(import.meta.url)), '../../poco-de-bolso/conector/conector.js'), arq);
const { default: w, Caixa } = await import(arq); fs.rmSync(tmp, { recursive: true });
class Guarda { m = new Map(); async get(k) { return structuredClone(this.m.get(k)); } async put(k, v) { this.m.set(k, structuredClone(v)); } async delete(k) { this.m.delete(k); } async deleteAll() { this.m.clear(); } async list({ prefix }) { return new Map([...this.m].filter(([k]) => k.startsWith(prefix))); } async getAlarm() { return 1; } async setAlarm() {} }
const cx = {}, env = { CAIXA: { idFromName: (n) => n, get: (n) => (cx[n] ??= new Caixa({ storage: new Guarda() })) } };
const s = http.createServer(async (q, r) => {
  const p = []; for await (const x of q) p.push(x);
  const x = await w.fetch(new Request('http://x' + q.url, { method: q.method, headers: q.headers, body: p.length ? Buffer.concat(p) : undefined }), env);
  r.writeHead(x.status, Object.fromEntries(x.headers)); r.end(Buffer.from(await x.arrayBuffer()));
}).listen(0, '127.0.0.1', () => console.log(s.address().port));
