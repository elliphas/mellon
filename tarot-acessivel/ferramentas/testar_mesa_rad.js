// Teste da mesa radiônica (experimental): node tarot-acessivel/ferramentas/testar_mesa_rad.js [captura.jpg]
// Parte 1, contas: calibração, filtro, classificação e teste comparativo, com as gravações SINTÉTICAS de mesa-rad-gravacoes.
// Parte 2, tela: Chromium sem janela, com a ponte do sensor imitada, dez vezes mais rápida que o tempo real.
// Parte 3, zip: PacoteZip.java de verdade, no Java do computador, com arquivos malformados (pula se não houver javac).
// NÃO cobre: sensor e dedo de verdade, MesaRadionica.java, MesaArquivos.java, AreaDedo.java, vibração, TalkBack no aparelho.
const fs = require('fs'), path = require('path'), assert = require('assert');
const M = require('../web/mesa-rad-sensor.js'), D = require('../web/mesa-rad-dados.js'), P0 = require('../web/mesa-rad-prontas.js');
const FONTES_DA_MESA = ['mesa-rad.js', 'mesa-rad-sensor.js', 'mesa-rad-dados.js', 'mesa-rad-mesas.js'];
const { TODAS, gravar, PASTA, DEDOS } = require('./gerar_mesa_rad.js');
const WEB = path.join(__dirname, '..', 'web');
let feitos = 0;
const ok = async (nome, fn) => { try { await fn(); feitos++; } catch (e) { console.log('FALHOU: ' + nome + '\n  ' + (e && e.message)); process.exitCode = 1; } };
const fita = (n) => JSON.parse(fs.readFileSync(path.join(PASTA, n + '.json'), 'utf8')).leituras;
const calibrar = (n, cfg) => { const c = new M.Calibrador(cfg || M.FABRICA); (Array.isArray(n) ? n : fita(n)).forEach((l) => c.entrar(l)); return c.resultado; };
function ler(n, op) {
  op = op || {}; const cfg = op.cfg || M.FABRICA, L = new M.Leitor(cfg, op.base || calibrar(op.em || 'repouso').base);
  const s = (Array.isArray(n) ? n : fita(n)).map((l) => L.entrar(l)).filter(Boolean);
  return { L, s, respostas: s.filter((r) => r.resposta).map((r) => r.resposta.direcao), quais: new Set(s.map((r) => r.qualidade)) };
}
const mudar = (fn) => { const c = M.copia(M.FABRICA); fn(c); return c; };

async function contas() {
  await ok('as gravações guardadas são as do gerador', () => TODAS.forEach(([n, s, sem, o]) => assert.deepStrictEqual(fita(n), gravar(n, s, sem, o).leituras.map((l) => l.map((v) => v + 0)), n)));
  await ok('nenhum sorteio no código da mesa', () => FONTES_DA_MESA.forEach((f) => assert(!/Math\.random|getRandomValues|aleatorio\(|moeda\(/.test(fs.readFileSync(path.join(WEB, f), 'utf8')), f)));
  await ok('calibração em repouso: base, gravidade e limite', () => {
    const r = calibrar('repouso'); assert(r.ok && !r.solto); assert(r.base.mov > 0.005 && r.base.mov < 0.03, r.base.mov);
    assert(Math.abs(r.base.grav[2] - 9.81) < 0.05); assert(calibrar('repouso-em-pe').base.grav[1] > 9.5);
  });
  await ok('calibração com a mão mexendo é recusada, com motivo', () => { const r = calibrar('mexeu-na-calibracao'); assert(!r.ok && /mexeu/.test(r.motivo)); });
  await ok('calibração com poucas leituras é recusada', () => { const r = calibrar([0, 3000, 7000].map((t) => [t, 0, 0, 0, 0, 0, 9.8])); assert(!r.ok && /poucas/.test(r.motivo)); });
  await ok('celular largado na mesa é percebido', () => assert(calibrar(fita('repouso').map((l) => [l[0], 0.01, 0.01, 0.01, 0, 0, 9.81])).solto));
  await ok('filtro: tremor de 9 Hz cai para menos de 15 por cento, 1 Hz passa em mais de 80', () => {
    const ganho = (hz) => { const f = new M.Filtro(M.FABRICA); let e = 0, s = 0; for (let i = 0; i < 2000; i++) { const v = Math.sin(2 * Math.PI * hz * i / 100), x = f.passar([i * 10, v, 0, 0, 0, 0, 9.8]); if (i > 1000) { e += v * v; s += x.mov[0] * x.mov[0]; } } return Math.sqrt(s / e); };
    assert(ganho(9) < 0.15, ganho(9)); assert(ganho(1) > 0.8, ganho(1));
  });
  await ok('filtro: desvio fixo do giroscópio some; leitura repetida ou quebrada é desprezada', () => {
    const f = new M.Filtro(M.FABRICA); let x; for (let i = 0; i < 1000; i++) x = f.passar([i * 10, 0.05, 0, 0, 0, 0, 9.8]);
    assert(Math.abs(x.mov[0]) < 0.001); assert.strictEqual(f.passar([9990, 1, 1, 1, 0, 0, 9.8]), null); assert.strictEqual(f.passar([10010, NaN, 1, 1, 0, 0, 9.8]), null);
  });
  await ok('mão parada não muda a leitura', () => { const r = ler('parada'); assert.deepStrictEqual(r.respostas, []); assert(r.s.every((x) => x.direcao === 'parada')); });
  await ok('mão parada com tremor maior, calibrada nele, também não', () => { const f = fita('parada-tremor-forte'); const r = ler(f, { base: calibrar(f).base }); assert(r.s.every((x) => x.direcao === 'parada')); });
  for (const d of M.RESPONDEM) await ok('direção: ' + d, () => { const r = ler(d); assert.deepStrictEqual(r.respostas, [d]); assert(r.quais.has('bom')); assert(r.s.find((x) => x.resposta).resposta.clareza >= 90); });
  await ok('com o celular em pé, a frente continua sendo a frente', () => assert.deepStrictEqual(ler('frente-em-pe', { em: 'repouso-em-pe' }).respostas, ['frente']));
  await ok('diagonal, torção, solavanco e empurrão não viram resposta', () => ['diagonal', 'torcao', 'solavanco', 'empurrao'].forEach((n) => assert.deepStrictEqual(ler(n).respostas, [], n)));
  await ok('qualidade: confuso, solavanco, mão cansada, posição', () => { assert(ler('diagonal').quais.has('confuso')); assert(ler('solavanco').quais.has('solavanco')); assert(ler('cansada').quais.has('cansada')); assert(!ler('parada').quais.has('cansada')); assert(ler('mudou-posicao').quais.has('posicao')); });
  await ok('qualidade: buraco nas leituras é irregular', () => assert(ler(fita('parada').filter((l) => l[0] < 5000 || l[0] > 6000)).quais.has('irregular')));
  await ok('toda qualidade tem texto', () => TODAS.forEach(([n]) => ler(n).quais.forEach((q) => assert(M.QUALIDADE[q], q))));
  await ok('mesma gravação, mesma saída', () => assert.deepStrictEqual(ler('lado').s, ler('lado').s));
  await ok('limiares mudam o resultado: piso alto cala, firmeza maior demora mais', () => {
    assert.deepStrictEqual(ler('frente', { cfg: mudar((c) => { c.classificar.piso = 0.5; }) }).respostas, []);
    assert(ler('frente', { cfg: mudar((c) => { c.classificar.firmeMs = 1800; }) }).s.find((x) => x.resposta).t > ler('frente').s.find((x) => x.resposta).t);
  });
  await ok('leituras logo depois da vibração não contam', () => { const L = new M.Leitor(M.FABRICA, calibrar('repouso').base); L.ignorar(20000); assert(fita('frente').map((l) => L.entrar(l)).filter(Boolean).every((r) => r.direcao === 'parada' && !r.resposta)); });
  await ok('medidor: estabilidade, tempo, clareza e resposta errada', () => {
    const med = (pede, n) => { const m = new M.Medidor(M.FABRICA, { pede }); ler(n).s.forEach((r) => m.entrar(r)); return m; };
    const p = med('parada', 'parada'); assert(p.pronto); assert.strictEqual(p.resultado().estabilidade, 100); assert.strictEqual(p.resultado().falsas, 0);
    const f = med('frente', 'frente').resultado(); assert(f.certo && f.tempoMs > 1000 && f.tempoMs < 4000 && f.clareza > 90);
    const e = med('lado', 'frente').resultado(); assert(!e.certo && e.leu === 'frente');
    const t = M.textoDoTeste({ quando: 'hoje', caminho: 'A', base: calibrar('repouso').base, limite: 0.05, passos: [p.resultado(), f, e] }, M.FABRICA);
    assert(/estabilidade de 100 por cento/.test(t) && /1 de 2 direções certas/.test(t) && !/undefined|NaN|[*#|]/.test(t), t);
  });
  await ok('caminhos A e D feitos; B e C previstos e desligados', () => assert.deepStrictEqual(Object.values(M.FABRICA.caminhos).map((c) => c.feito), [true, false, false, true]));

  // ---- caminho D, o dedo na tela
  const cd = M.noCaminho(mudar((c) => { c.caminho = 'D'; })), doDedo = (pontos) => { const d = new M.Dedo(cd); return pontos.flatMap((p) => d.entrar(p)); };
  const bd = calibrar(doDedo(DEDOS.parada()), cd), lerD = (n) => ler(doDedo(Array.isArray(n) ? n : DEDOS[n]()), { cfg: cd, base: bd.base });
  await ok('dedo: os limiares mudam só no caminho D, e a fábrica fica como era', () => { assert(cd.classificar.piso < 0.02 && M.FABRICA.classificar.piso === 0.05); assert.strictEqual(M.noCaminho(M.FABRICA), M.FABRICA); });
  await ok('dedo parado calibra o tremor; mexendo ou saindo da tela, recusa e diz por quê', () => {
    assert(bd.ok && !bd.solto && bd.base.mov < 0.01, JSON.stringify(bd)); assert(/dedo se mexeu/.test(calibrar(doDedo(DEDOS.frente()), cd).motivo)); assert(/saiu da área/.test(calibrar(doDedo(DEDOS.solta()), cd).motivo));
  });
  await ok('dedo parado não responde; cada direção responde só ela, também com atrito e círculo cortado na borda', () => {
    assert.deepStrictEqual(lerD('parada').respostas, []); M.RESPONDEM.forEach((n) => assert.deepStrictEqual(lerD(n).respostas, [n], n));
    assert.deepStrictEqual(lerD('atrito').respostas, ['frente']); assert.deepStrictEqual(lerD('borda').respostas, ['horario']);
  });
  await ok('dedo: a velocidade sai em centímetros por segundo', () => { const v = lerD('frente').s.find((r) => r.resposta).resposta.velocidade * 180 / Math.PI; assert(v > 4 && v < 9, v); }); // 1,5 cm a 1 Hz: 6,7 na média quadrática
  await ok('tirar o dedo, ou tocar aos poucos, não vira resposta', () => { ['solta', 'toques'].forEach((n) => { const r = lerD(n); assert.deepStrictEqual(r.respostas, [], n); assert(r.quais.has('semdedo'), n); }); });
  await ok('dedo: ponto atrasado, repetido ou quebrado não muda nada, e buraco vira leitura irregular', () => {
    const p = DEDOS.frente(), sujo = p.flatMap((q, i) => (i % 5 ? [q] : [q, [q[0] - 3, 99, 99, 1], q, [NaN, 0, 0, 1], null]));
    assert.deepStrictEqual(doDedo(sujo), doDedo(p)); assert(lerD(p.filter((q) => q[0] < 3000 || q[0] > 3900)).quais.has('irregular'));
  });
  await ok('mesmas leituras, mesma resposta: não há sorteio', () => { assert.deepStrictEqual(lerD('lado').s, lerD('lado').s); FONTES_DA_MESA.forEach((f) => assert(!/Math\.random|getRandomValues/.test(fs.readFileSync(path.join(WEB, f), 'utf8')), f)); });
  await ok('comparação: só com os dois caminhos, com o último de cada um', () => {
    const r = (certas) => ({ certas, total: 4, tempoMs: 2000, clareza: 90, estabilidade: 100, falsas: 0 }), t = M.textoDaComparacao([{ caminho: 'A', resumo: r(1) }, { caminho: 'D', resumo: r(4) }, { caminho: 'A', resumo: r(3) }, { caminho: 'A', texto: 'antigo, sem resumo' }], M.FABRICA);
    assert.strictEqual(M.textoDaComparacao([{ caminho: 'A', resumo: r(1) }], M.FABRICA), ''); assert(/mão leve: 3 de 4/.test(t) && /Dedo na tela: 4 de 4/.test(t) && !/undefined|NaN|null/.test(t), t);
    assert(!/undefined|NaN|null/.test(M.textoDaComparacao([{ caminho: 'A', resumo: M.resumoDoTeste([]) }, { caminho: 'D', resumo: M.resumoDoTeste([{ pede: 'lado', leu: '', certo: false }]) }], M.FABRICA)));
  });
}

async function dados() {
  const nova = () => D.mesaNova('Mesa de teste'), ler1 = (fn) => { const o = nova(); fn(o); return D.validar(JSON.stringify(o)); }, recusa = (t, re) => assert.throws(() => D.validar(t), re);
  await ok('mesa de fábrica: três movimentos, 27 cartas, nada inventado, e vai e volta igual', () => {
    const m = nova(); assert.deepStrictEqual(m.movimentos.map((v) => [v.nome, v.cartas.length, v.tiragem, v.toques]), [['Proteger', 9, 3, 1], ['Limpar', 9, 3, 2], ['Fortalecer', 9, 3, 3]]);
    assert(D.todasAsCartas(m).every((c) => !c.comando && c.emissao === null && !c.imagem)); assert.strictEqual(m.preco, ''); assert.strictEqual(m.limpeza.dias, 21);
    const r = D.validar(JSON.stringify(m)); assert.deepStrictEqual(r, { mesa: m, avisos: [] }); assert.strictEqual(new Set(D.todasAsCartas(m).map((c) => c.id)).size, 27);
  });
  await ok('mesa.json ruim é recusado com motivo', () => {
    recusa('', /vazio/); recusa('{"formato":', /erro de escrita/); recusa('[]', /não é de uma mesa/); recusa('null', /não é de uma mesa/); recusa('{"nome":"x"}', /não é de uma mesa/); recusa('x'.repeat(D.MAX.json + 1), /1 megabyte/);
    [[(o) => { o.versao = 2; }, /mais nova/], [(o) => { o.nome = ' '; }, /sem nome/], [(o) => { delete o.movimentos; }, /movimentos está sem lista/], [(o) => { o.movimentos = Array(10).fill(o.movimentos[0]); }, /limite é 9/], [(o) => { o.movimentos[1].cartas = []; }, /cartas do movimento 2/], [(o) => { o.movimentos[0].cartas = Array(31).fill({}); }, /limite é 30/], [(o) => { o.movimentos[0].cartas[2] = 'x'; }, /não é um bloco/]].forEach(([fn, re]) => assert.throws(() => ler1(fn), re));
  });
  await ok('valor errado entra em branco com aviso; campo desconhecido fica de fora; id repetido é trocado', () => {
    const r = ler1((o) => { o.estranho = 1; o.__proto__x = {}; const c = o.movimentos[0].cartas; c[0].emissao = -5; c[1].emissao = '30'; c[2].comando = { a: 1 }; c[3].imagem = '../../etc/x.png'; c[4].imagem = 'foto.svg'; c[5].id = c[6].id; c[7].nome = 'a\u202Eb\u0000'; o.movimentos[1].tiragem = 99; o.descricao = 'x'.repeat(5000); }), c = r.mesa.movimentos[0].cartas;
    assert.deepStrictEqual([c[0].emissao, c[1].emissao, c[2].comando, c[3].imagem, c[4].imagem, c[7].nome], [null, null, '', 'x.png', '', 'a b']); assert(!('estranho' in r.mesa)); assert.strictEqual(r.mesa.movimentos[1].tiragem, 3); assert.strictEqual(r.mesa.descricao.length, 4000);
    assert.strictEqual(new Set(D.todasAsCartas(r.mesa).map((x) => x.id)).size, 27); assert.strictEqual(r.avisos.length, 6, r.avisos.join('\n'));
  });
  await ok('arquivo do Bloco de Notas (BOM) e só com o obrigatório também serve', () => { const r = D.validar('\uFEFF{"formato":"anima-mesa-radionica","nome":"M","movimentos":[{"cartas":[{}]}]}'); assert.strictEqual(r.mesa.movimentos[0].cartas[0].nome, 'Movimento 1 1'); assert.deepStrictEqual(r.avisos, []); });
  const mexer = (n, fim) => { const b = calibrar('repouso').base, L = new M.Leitor(M.FABRICA, b), e = new D.Embaralhador(9); let t = 0; const usar = (f) => f.forEach((l) => { const x = [t += 10].concat(l.slice(1)); e.entrar(x, L.entrar(x)); }); usar(fita(n)); if (fim !== false) usar(fita('parada')); return e; };
  await ok('cartas: o movimento decide, e a mesma gravação dá a mesma ordem; parada não mexe em nada', () => {
    const a = mexer('frente'), b = mexer('frente'), c = mexer('lado'), z = mexer('parada'); assert(a.pronto && a.trocas > 10); assert.deepStrictEqual(a.ordem, b.ordem); assert.notDeepStrictEqual(a.ordem, c.ordem);
    assert.deepStrictEqual(a.ordem.slice().sort(), [0, 1, 2, 3, 4, 5, 6, 7, 8]); assert(!z.pronto && !z.trocas); assert.deepStrictEqual(z.ordem, [0, 1, 2, 3, 4, 5, 6, 7, 8]);
  });
  await ok('cartas: nenhuma posição fica com vantagem grande entre movimentos parecidos', () => {
    const vezes = Array(9).fill(0), N = 1800; for (let k = 0; k < N; k++) { const e = new D.Embaralhador(9); for (let i = 0; i <= 160; i++) e.entrar([i * 10, Math.sin(i / 9 + k * 0.01) * 0.3, 0.001 * (k % 7), 0, 0, 0, 9.8], i % 10 ? null : { t: i * 10, estado: 'mexendo' }); vezes[e.ordem[0]]++; }
    vezes.forEach((v) => assert(v > N / 9 * 0.7 && v < N / 9 * 1.3, vezes.join(' ')));
  });
  await ok('medida: toda resposta de 0 a 100 é alcançável, no número certo de perguntas', () => [[10, 4], [5, 5], [1, 7]].forEach(([passo, max]) => { for (let q = 0; q <= 100; q += passo) { const m = new D.Medida(passo); while (!m.pronta) m.responder(q >= m.meio * passo); assert.strictEqual(m.valor, q); assert(m.feitas <= max, passo + ' ' + m.feitas); } }));
  await ok('limpeza: dia de hoje, atrasados, virada de mês, antes e depois do prazo', () => {
    const l = { inicio: '2026-12-29', dias: 21, feitos: { 1: 'x', 2: 'x' }, notas: {} }; assert.deepStrictEqual(D.situacaoLimpeza(l, '2027-01-02'), { hoje: 5, feitos: 2, atrasados: 2, acabou: false }); assert.strictEqual(D.somarDias(l.inicio, 20), '2027-01-18');
    assert.strictEqual(D.situacaoLimpeza(l, '2026-12-01').hoje, 0); assert(/prazo de 21 dias passou/.test(D.textoLimpeza(l, '2027-03-01'))); for (let d = 1; d <= 21; d++) l.feitos[d] = 'x'; assert(/completa/.test(D.textoLimpeza(l, '2027-01-18')));
  });
}

async function zip() {
  const { execFileSync } = require('child_process'), os = require('os');
  try { execFileSync('javac', ['-version'], { stdio: 'ignore' }); } catch (e) { console.log('Sem javac: a parte do zip não foi testada.'); return; }
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'mesa-zip-')), src = path.join(__dirname, '..', 'app/src/main/java/br/tarotacessivel/app/PacoteZip.java');
  fs.writeFileSync(path.join(d, 'T.java'), `package br.tarotacessivel.app;
import java.io.*; import java.util.*; import java.util.zip.*; import java.nio.charset.*;
class T {
  static byte[] zip(Charset cs, Object... p) throws Exception { ByteArrayOutputStream b = new ByteArrayOutputStream(); ZipOutputStream z = new ZipOutputStream(b, cs); for (int i = 0; i < p.length; i += 2) { z.putNextEntry(new ZipEntry((String) p[i])); z.write((byte[]) p[i + 1]); z.closeEntry(); } z.close(); return b.toByteArray(); }
  static int n = 0;
  static void caso(String nome, byte[] z, long max, int itens) throws Exception { File d = new File(System.getProperty("d"), "c" + n++); d.mkdirs(); String r = "";
    try { PacoteZip.abrir(new ByteArrayInputStream(z), d, max, itens, x -> PacoteZip.jsonOuImagem(x, "mesa.json")); } catch (Exception e) { r = e.getMessage(); }
    String[] l = d.list(); Arrays.sort(l); System.out.println(nome + "|" + r + "|" + String.join(",", l)); }
  public static void main(String[] a) throws Exception {
    Charset u = StandardCharsets.UTF_8; byte[] j = "{}".getBytes(), g = new byte[300000]; new Random(1).nextBytes(g); byte[] bom = zip(u, "Minha Mesa/mesa.json", j, "Minha Mesa/Proteger_1.PNG", j, "Minha Mesa/leia.txt", j);
    caso("bom", bom, 1000, 10); caso("fuga", zip(u, "../../fora.jpg", j, "..\\\\..\\\\mesa.json", j, "/etc/x.png", j, "a.sh", j), 1000, 10);
    caso("naozip", "isto não é um zip".getBytes(), 1000, 10); caso("vazio", new byte[0], 1000, 10);
    byte[] c = zip(u, "mesa.json", g); caso("cortado", Arrays.copyOf(c, c.length / 2), 1 << 20, 10); byte[] s = c.clone(); for (int i = 200; i < 4000; i++) s[i] = (byte) 0xFF; caso("estragado", s, 1 << 20, 10);
    caso("incha", zip(u, "mesa.json", new byte[50 << 20]), 1 << 20, 10); Object[] m = new Object[60]; for (int i = 0; i < 30; i++) { m[2 * i] = i + ".txt"; m[2 * i + 1] = j; } caso("itens", zip(u, m), 1000, 10);
    caso("acento", zip(StandardCharsets.ISO_8859_1, "Proteção/mesa.json", j, "Proteção/proteção.jpg", j), 1000, 10);
    File d = new File(System.getProperty("d"), "c0"), z = new File(System.getProperty("d"), "volta.zip"); PacoteZip.fazer(d, z, x -> PacoteZip.jsonOuImagem(x, "mesa.json")); caso("volta", java.nio.file.Files.readAllBytes(z.toPath()), 1000, 10);
  } }`);
  execFileSync('javac', ['-encoding', 'UTF-8', '-d', d, src, path.join(d, 'T.java')], { stdio: 'pipe' });
  const r = Object.fromEntries(execFileSync('java', ['-Dfile.encoding=UTF-8', '-Dstdout.encoding=UTF-8', '-Dd=' + d, '-cp', d, 'br.tarotacessivel.app.T'], { encoding: 'utf8', stdio: 'pipe' }).trim().split('\n').map((l) => { const [n, e, f] = l.split('|'); return [n, { e, f }]; }));
  await ok('zip: entra só o mesa.json e as imagens, sem as pastas de dentro', () => { assert.deepStrictEqual(r.bom, { e: '', f: 'mesa.json,proteger-1.png' }); assert.deepStrictEqual(r.volta, r.bom); assert.deepStrictEqual(r.acento, { e: '', f: 'mesa.json' }); });
  await ok('zip: caminho que tenta sair da pasta não sai', () => { assert.deepStrictEqual(r.fuga, { e: '', f: 'fora.jpg,mesa.json,x.png' }); assert(!fs.existsSync(path.join(d, 'fora.jpg')) && !fs.existsSync(path.join(d, '..', 'fora.jpg'))); });
  await ok('zip: o que não é zip não traz nada; cortado e estragado dizem o motivo', () => { assert.strictEqual(r.naozip.f, ''); assert.strictEqual(r.vazio.f, ''); assert(/estragado ou incompleto/.test(r.cortado.e), r.cortado.e); assert(/estragado ou incompleto/.test(r.estragado.e), r.estragado.e); });
  await ok('zip que incha, ou com itens demais, é cortado no limite', () => { assert(/grande demais/.test(r.incha.e)); assert(/itens demais/.test(r.itens.e)); });
  fs.rmSync(d, { recursive: true, force: true });
}

// Roda na página antes do app: a ponte do sensor, imitada. `__fita` diz qual gravação toca.
function ponteDeMentira({ fitas, dedos }) {
  let t = 0, i = 0, qual = '', r = 0, rd = 0; const guardado = window.__guardado || '';
  window.__mr = { guardado, falta: '', fita: 'parada', ligado: false, mudo: false, copiado: '', area: 0, dedo: '', naArea: [] };
  window.AndroidMesaRad = {
    falta: () => __mr.falta, ler: () => __mr.guardado, guardar: (j) => { __mr.guardado = j; return true; },
    ligar: () => { __mr.ligado = true; t = 0; clearInterval(r); r = setInterval(() => {
      if (__mr.mudo) return;
      if (qual !== __mr.fita) { qual = __mr.fita; i = 0; }
      const f = fitas[qual], lote = [];
      for (let k = 0; k < 10; k++) { lote.push([t].concat(f[i].slice(1))); t += 20; i++; if (i >= f.length) i = 60; }
      if (window.mesaRadLeituras) window.mesaRadLeituras(lote);
    }, 20); return ''; },
    desligar: () => { __mr.ligado = false; clearInterval(r); },
    // a área do dedo, imitada: pontos dez vezes mais rápidos. `dedo` diz o movimento, '' é sem dedo na tela
    dedoAbrir: (ms) => { __mr.area = ms; let td = 0, j = 0, q = ''; clearInterval(rd); rd = setInterval(() => {
      const lote = [], ate = td + 200; if (q !== __mr.dedo) { q = __mr.dedo; j = 0; }
      if (!q) for (; td < ate; td += 20) lote.push([td, 0, 0, 0]);
      else { const f = dedos[q]; while (td < ate) { const a = f[j], b = f[j + 1]; lote.push([td, a[1], a[2], a[3]]); if (b) { td += b[0] - a[0]; j++; } else { j = f.findIndex((x) => x[0] >= 2000); td += 8; } } }
      if (window.mesaRadDedo) window.mesaRadDedo(lote);
    }, 20); return ''; },
    dedoFechar: () => { __mr.area = 0; clearInterval(rd); },
    dedoDizer: (x) => { __mr.naArea.push(x); },
    sairDaArea: (motivo) => { __mr.area = 0; clearInterval(rd); window.mesaRadDedoSaiu(motivo); }
  };
}

// As mesas, do começo ao relato, com os arquivos na memória
async function telasDaMesa(p, { ate, auditoria }) {
  const bot = (t) => p.locator('section.tela:not([hidden]) button', { hasText: t }).first(), corpo = () => p.innerText('section.tela:not([hidden])'), foto = async (n) => { if (process.argv[2]) await p.screenshot({ path: process.argv[2].replace(/(\.\w+)$/, '-' + n + '$1'), type: 'jpeg', quality: 70 }); };
  const dlg = async (t) => { await p.waitForSelector('#dialogo[open]'); if (t !== undefined) await p.fill('#dlg-campo', t); await p.click('#dlg-sim'); await p.waitForTimeout(60); }, tela = () => p.evaluate(() => telaAtual), dito = (re) => ate(p, (r) => __ditos.some((t) => new RegExp(r).test(t)), re);
  const volta = async () => { await p.locator('section.tela:not([hidden]) > .voltar').click(); await p.waitForTimeout(60); }, campo = (t) => p.locator('section.tela:not([hidden])').getByLabel(t, { exact: false }).first();
  const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');
  await ok('primeira vez: as duas mesas de fábrica já existem, com desenho descrito e sem comando inventado', async () => {
    await p.click('#mr-liga'); await p.click('#mr-abrir'); await p.waitForTimeout(150); assert.strictEqual(await p.evaluate(() => document.activeElement.textContent), 'Mesas radiônicas'); await auditoria(p, 'mesas', 'tela-mr-mesas');
    await bot('Tranca-Rua').click(); assert(/26 cartas sem comando/.test(await corpo())); assert(/portão de ferro/.test(await p.getAttribute('#tela-mr-mesa .mr-img', 'alt'))); await foto('tranca'); await auditoria(p, 'Tranca-Rua', 'tela-mr-mesa'); await volta();
    await bot('Mesa do Arcanjo Miguel').click(); assert(/espada dourada/.test(await p.getAttribute('#tela-mr-mesa .mr-img', 'alt'))); assert(/27 cartas sem comando; 27 cartas sem tempo/.test(await corpo())); await bot('Proteger, 9').click(); assert.strictEqual(await bot('Proteger, 9').getAttribute('aria-expanded'), 'true'); assert(await p.locator('.mr-carta:visible').count() === 9); await foto('mesa'); await auditoria(p, 'uma mesa', 'tela-mr-mesa');
  });
  await ok('editar: nome, comando, tempo, desenho com descrição; tudo guardado', async () => {
    await bot('Editar esta mesa').click(); await campo('Preço').fill('combinar'); await p.locator('#tela-mr-editar input[type=file]').first().setInputFiles({ name: 'a.png', mimeType: 'image/png', buffer: png }); await dito('Desenho da mesa: imagem guardada'); await campo('Desenho da mesa: descrição').fill('um círculo'); await auditoria(p, 'editar', 'tela-mr-editar');
    await p.locator('#tela-mr-editar input[type=file]').nth(1).setInputFiles({ name: 'b.png', mimeType: 'image/png', buffer: Buffer.from('nada') }); await dito('não consegui abrir a imagem');
    await bot('Proteger, 9').click(); await auditoria(p, 'movimento', 'tela-mr-mov'); await bot('Usar o mesmo tempo').click(); await dlg('9999'); await dito('Use de 1 a 3600'); await bot('Usar o mesmo tempo').click(); await dlg('2');
    await bot('Proteger 1').click(); await campo('Comando').fill('Comando <b>de teste</b>'); await auditoria(p, 'carta', 'tela-mr-carta'); await campo('Tempo de emissão').fill('0'); await campo('Tempo de emissão').blur(); assert.strictEqual(await campo('Tempo de emissão').inputValue(), '2');
    await bot('Próxima carta').click(); assert(/Carta 2 de 9/.test(await corpo())); await volta(); await volta(); await volta(); assert.strictEqual(await tela(), 'mr-mesa');
    const m = await p.evaluate(() => { const x = __mesasRadTeste.pastas.mpronta1; return { j: JSON.parse(x['mesa.json']), n: Object.keys(x).length }; }); assert.strictEqual(m.j.movimentos[0].cartas[0].comando, 'Comando <b>de teste</b>'); assert.strictEqual(m.j.preco, 'combinar'); assert.strictEqual(m.j.movimentos[0].cartas[8].emissao, 2); assert.strictEqual(m.n, 2); assert.strictEqual(await p.getAttribute('#tela-mr-mesa .mr-img', 'alt'), 'um círculo');
  });
  await ok('duplicar, mandar e apagar: a primeira não muda', async () => {
    await bot('Duplicar').click(); assert(/, cópia/.test(await corpo())); await bot('Mandar esta mesa').click(); await bot('Editar esta mesa').click(); await bot('Fortalecer').click(); await bot('Apagar este movimento').click(); await dlg(); await volta();
    assert.strictEqual(await p.evaluate(() => __mesasRadTeste.exportadas.length), 1); await bot('Apagar esta mesa').click(); await dlg(); assert.strictEqual(await tela(), 'mr-mesas'); assert.deepStrictEqual(await p.evaluate(() => Object.values(__mesasRadTeste.pastas).map((x) => JSON.parse(x['mesa.json']).movimentos.length)), [3, 3]);
  });
  await ok('importar: ruim é recusada e não fica; boa entra com avisos, sem HTML, e a imagem que falta é dita', async () => {
    const entra = (id, json, im) => p.evaluate(([i, j, m]) => { __ditos.length = 0; __mesasRadTeste.pastas[i] = Object.assign({ 'mesa.json': j }, m); return mesaRadImportada(i, ''); }, [id, json, im || {}]), n = () => p.evaluate(() => Object.keys(__mesasRadTeste.pastas).length);
    for (const j of ['{', '[]', '{"formato":"outro"}', JSON.stringify(Object.assign(D.mesaNova('x'), { movimentos: [] }))]) { await entra('mruim', j); await dito('Não consegui importar a mesa: .*Nada mudou'); assert.strictEqual(await n(), 2); assert.strictEqual(await tela(), 'mr-mesas'); }
    const o = D.mesaNova('Boa <img src=x onerror=window.__xss=1>'); o.desenho.imagem = 'Desenho.PNG'; o.movimentos[0].cartas[0].imagem = 'falta.jpg'; o.movimentos[0].cartas[1].imagem = 'quebrada.png'; o.pulso = 'x';
    await entra('mboa', JSON.stringify(o), { 'desenho.png': png.toString('base64'), 'quebrada.png': 'bmFkYQ==', 'sobra.png': png.toString('base64') }); await dito('recebida, com 3 movimentos e 27 cartas. Há 2 avisos'); assert.strictEqual(await tela(), 'mr-mesa'); assert(/2 imagens não vieram ou não abriram/.test(await corpo()));
    assert.deepStrictEqual(await p.evaluate(() => [Object.keys(__mesasRadTeste.pastas.mboa).sort(), window.__xss, document.querySelectorAll('#tela-mr-mesa img').length]), [['i-desenho.jpg', 'mesa.json'], null, 1].map((x) => (x === null ? undefined : x))); await auditoria(p, 'mesa importada', 'tela-mr-mesa');
    await bot('Apagar esta mesa').click(); await dlg(); await p.evaluate(() => { __ditos.length = 0; }); await bot('Importar uma mesa').click(); await p.evaluate(() => baralhoImportado('', 'este arquivo não é um baralho do app Ânima')); await dito('o arquivo não tem um mesa.json');
    await p.waitForTimeout(80); await bot('Como montar').click(); await auditoria(p, 'formato', 'tela-mr-formato'); await bot('Copiar um mesa.json').click(); assert.deepStrictEqual(D.validar(await p.evaluate(() => window.__teste.copiado)).avisos, []); await volta();
  });
  await ok('começar: pede nome e data, cria a ficha do Ânima e não repete ficha com outra data', async () => {
    await bot('Mesa do Arcanjo Miguel').click(); await bot('Começar um atendimento').click(); await auditoria(p, 'novo', 'tela-mr-novo'); await bot('Começar').click(); await dito('Escreva o nome'); await p.fill('#mr-nome', 'Pessoa Teste'); await p.fill('#mr-nasc', '31/02/1990'); await bot('Começar').click(); await dito('Não entendi a data');
    await p.fill('#mr-nasc', '25/03/1990'); await bot('Começar').click(); await p.waitForTimeout(120); assert.strictEqual(await tela(), 'mr-at'); assert.deepStrictEqual(await p.evaluate(() => consulentes.map((c) => [c.nome, c.nasc])), [['Pessoa Teste', '1990-03-25']]); await auditoria(p, 'atendimento', 'tela-mr-at');
    await volta(); await bot('Começar um atendimento').click(); await p.fill('#mr-nome', 'pessoa teste'); await p.fill('#mr-nasc', '01/01/1980'); await bot('Começar').click(); await dito('Já existe uma ficha'); await volta(); await volta(); await bot('Pessoa Teste, Mesa').click();
  });
  await ok('medir pelo movimento: sim, não, talvez, e a medida certa', async () => {
    // responde como quem pensa em 70: "É X ou mais?", com a mão parada entre as perguntas
    await p.evaluate(() => { __mr.fita = 'parada'; window.__alvo = 70; window.__resp = setInterval(() => { const e = document.getElementById('mr-at-estado'), m = e && /É (\d+) ou mais/.exec(e.textContent); if (!m) { __mr.fita = 'parada'; window.__q = ''; return; } if (window.__q !== e.textContent) { window.__q = e.textContent; __mr.fita = 'parada'; setTimeout(() => { __mr.fita = Number(m[1]) <= __alvo ? 'frente' : 'lado'; }, 450); } }, 20); });
    await bot('Medir antes').click(); assert.strictEqual(await bot('Parar').count(), 1); await ate(p, () => /Medida antes: \d+ de 100/.test((document.getElementById('mr-med-antes') || {}).textContent)); await p.evaluate(() => clearInterval(__resp)); assert.strictEqual(await p.textContent('#mr-med-antes'), 'Medida antes: 70 de 100.'); assert(!(await p.evaluate(() => __mr.ligado))); await p.waitForTimeout(150); assert.strictEqual(await p.evaluate(() => document.activeElement.id), 'mr-h-antes');
    await bot('Escrever a medida depois').click(); await dlg('150'); await dito('de 0 a 100. Nada mudou'); await bot('Escrever a medida depois').click(); await dlg('90'); assert(/Medida depois: 90/.test(await corpo()));
  });
  await ok('embaralhar com a mão: parada não tira nada; mexeu e parou, saem 3; Parar cancela', async () => {
    await p.evaluate(() => { __mr.fita = 'parada'; }); await bot('Embaralhar com a mão: Proteger').click(); await p.waitForTimeout(1500); assert.strictEqual(await p.evaluate(() => Object.keys(JSON.parse(__mr.guardado).atendimentos[0].tirados).length), 0);
    await bot('Parar').click(); assert(/Leitura parada/.test(await p.textContent('#mr-at-estado'))); await bot('Embaralhar com a mão: Proteger').click(); await p.waitForTimeout(600); await p.evaluate(() => { __mr.fita = 'frente'; }); await p.waitForTimeout(1200); await p.evaluate(() => { __mr.fita = 'parada'; }); await dito('Proteger. Saíram: ');
    assert.strictEqual(await p.evaluate(() => JSON.parse(__mr.guardado).atendimentos[0].tirados.v1.cartas.length), 3);
  });
  await ok('mesas prontas: apagada não volta, editada não muda, a em branco antiga ganha o desenho', async () => {
    const r = await p.evaluate(() => { const g = MesaRadMotor.g, P = __mesasRadTeste.pastas, copia = JSON.parse(JSON.stringify(P)), pr = g.prontas, D = MesaRadDados, le = (id) => JSON.parse(P[id]['mesa.json']), limpa = () => { Object.keys(P).forEach((k) => delete P[k]); }, abre = () => PREPARAR['mr-mesas'](), o = {};
      const antes = JSON.stringify(P.mpronta1); delete P.mpronta2; abre(); o.naoVolta = !P.mpronta2 && JSON.stringify(P.mpronta1) === antes;
      limpa(); g.prontas = {}; P.mvelha = { 'mesa.json': JSON.stringify(D.mesaNova('Mesa do Arcanjo Miguel')) }; abre(); o.branca = [Object.keys(P).sort().join(), le('mvelha').desenho.imagem];
      limpa(); g.prontas = {}; const e = D.mesaNova('Mesa do Arcanjo Miguel'); e.movimentos[0].cartas[0].comando = 'meu'; const t = JSON.stringify(e); P.mvelha = { 'mesa.json': t }; abre(); o.editada = [P.mvelha['mesa.json'] === t, le('mpronta1').nome];
      limpa(); Object.assign(P, copia); g.prontas = pr; abre(); return o; });
    assert.deepStrictEqual(r, { naoVolta: true, branca: ['mpronta2,mvelha', 'pronta-miguel.jpg'], editada: [true, 'Mesa do Arcanjo Miguel, pronta'] });
    const nomes = P0.TRANCA, t = P0.LISTA[1].mesa(); assert.deepStrictEqual(t.movimentos.map((m) => m.nome), Object.keys(nomes)); assert(t.movimentos.every((m) => m.cartas.length === 9)); assert.deepStrictEqual(D.validar(JSON.stringify(t)).avisos, []);
    assert.strictEqual(D.comNome(P0.COMANDO, 'Ana $& Teste').slice(0, 53), 'Tranca-Rua das Almas, fecha a porta de Ana $& Teste p'); assert.strictEqual(P0.LISTA[0].mesa().movimentos.flatMap((m) => m.cartas).filter((c) => c.comando).length, 0);
  });
  await ok('escolher na lista, na ordem marcada', async () => { await bot('Escolher na lista: Limpar').click(); await auditoria(p, 'escolher', 'tela-mr-escolher'); await campo('Limpar 4').check(); await campo('Limpar 2').check(); await volta(); assert(/1\. Limpar 4, falta emitir\s+2\. Limpar 2, falta emitir/.test(await corpo())); await auditoria(p, 'atendimento com cartas', 'tela-mr-at'); await foto('atendimento'); });
  await ok('emitir: lê nome e comando e confirma antes, vibra o ritmo da etapa, conta o tempo e marca; sem comando não trava', async () => {
    const abre = async () => { await p.click('#mr-em-botao'); await p.waitForSelector('#dialogo[open]'); return p.innerText('#dlg-texto'); };
    await p.evaluate(() => { __ditos.length = 0; window.__ritmos = []; Android_ritmo = A.vibrarRitmo; A.vibrarRitmo = (r) => __ritmos.push(r); }); await bot('1. Proteger').click(); await auditoria(p, 'emitir', 'tela-mr-emitir'); await foto('emitir');
    assert(/^Proteger \d\. (Comando: |Esta carta está sem comando\.).* Emitir agora\?$/.test(await abre())); await p.click('#dlg-nao'); await dito('Não emiti'); assert(!(await p.evaluate(() => __ritmos.length)));
    await abre(); await dlg(); await dito('^Emitindo'); await dito('Emissão encerrada. Faltam 4');
    assert.deepStrictEqual(await p.evaluate(() => [__ritmos[0], __ritmos[__ritmos.length - 1]]), ['0,260', '0,700']); await abre(); await dlg(); await p.click('#mr-em-botao'); await dito('interrompida antes do tempo');
    for (let i = 0; i < 3; i++) await bot('Próxima carta').click(); assert(/Limpar, carta 1 de 2/.test(await corpo()) && /até você encerrar/.test(await corpo())); await p.evaluate(() => { __ritmos.length = 0; }); assert(/sem comando\. Emitir agora/.test(await abre())); await dlg(); assert.strictEqual(await p.evaluate(() => __ritmos[0]), '0,260,140,260'); await p.click('#mr-em-botao'); assert(/já emitida/.test(await corpo()));
    await volta(); await p.evaluate(() => { A.vibrarRitmo = Android_ritmo; });
  });
  await ok('limpeza de 21 dias: marca, desmarca, anota', async () => {
    await bot('Começar a limpeza de 21 dias').click(); assert(/Hoje é o dia 1 de 21/.test(await corpo())); assert.strictEqual(await p.locator('.mr-dias button').count(), 21); await p.click('#mr-lim-hoje'); await dito('Dia 1 feito. Feitos: 1 de 21'); await campo('Anotação de hoje').fill('nota particular'); await auditoria(p, 'limpeza', 'tela-mr-limpeza'); await p.click('#mr-dia-2'); await p.click('#mr-dia-2'); await dito('Dia 2 desmarcado'); await volta(); assert(/Feitos: 1/.test(await corpo()));
  });
  await ok('relato: texto simples, sem preço, nascimento nem anotação', async () => {
    await bot('Relato para mandar').click(); await campo('Recado').fill('Um recado.'); await auditoria(p, 'relato', 'tela-mr-relato'); await foto('relato'); await bot('Copiar o relato').click(); const t = await p.evaluate(() => window.__teste.copiado);
    assert(/Atendimento de Pessoa Teste/.test(t) && /Antes: 70\nDepois: 90/.test(t) && /Limpar 4\nLimpar 2 \(não emitida\)/.test(t) && /Limpeza de 21 dias/.test(t) && /Um recado\./.test(t) && /não substitui cuidado médico/.test(t), t); assert(!/combinar|1990|nota particular|undefined|null|NaN|[*#|<]/.test(t), t); await bot('Mandar o relato').click(); assert.strictEqual(await p.evaluate(() => window.__teste.texto), t); await volta();
  });
  await ok('foto da pessoa guarda à parte, troca sem deixar sobra e some com a ficha', async () => {
    for (let i = 0; i < 2; i++) { await p.locator('#tela-mr-at input[type=file]').setInputFiles({ name: 'a.png', mimeType: 'image/png', buffer: png }); await p.waitForTimeout(250); } assert.strictEqual(await p.evaluate(() => Object.keys(__mesasRadTeste.pastas.pessoas).length), 1); assert.strictEqual(await p.getAttribute('#tela-mr-at .mr-img', 'alt'), 'Foto de Pessoa Teste');
    await p.evaluate(() => { csApagarConsulente(consulentes[0]); ir('aj-lab'); }); await p.click('#mr-liga'); await p.click('#mr-liga'); assert.strictEqual(await p.evaluate(() => Object.keys(__mesasRadTeste.pastas.pessoas).length), 0); await p.click('#mr-abrir'); await bot('ficha apagada').click(); await bot('Apagar este atendimento').click(); await dlg(); await volta(); await p.waitForTimeout(50); assert.strictEqual(await tela(), 'aj-lab');
  });
}

async function tela() {
  const { chromium } = require('playwright');
  const { servir, auditar, auditarDocumento } = require('../../_padroes/a11y/auditar.js');
  const srv = await servir(WEB), url = 'http://127.0.0.1:' + srv.address().port + '/index.html', b = await chromium.launch();
  const fitas = {}; ['parada'].concat(M.RESPONDEM).forEach((n) => { fitas[n] = fita(n); });
  const abrir = async (antes) => {
    const ctx = await b.newContext({ viewport: { width: 412, height: 915 }, deviceScaleFactor: 1, locale: 'pt-BR' }), p = await ctx.newPage();
    p.setDefaultTimeout(5000); p.erros = []; p.on('pageerror', (e) => p.erros.push(String(e).split('\n')[0]));
    if (antes) await antes(p);
    await p.goto(url); await p.waitForTimeout(1000);
    await p.evaluate(() => { const f = MesaRad.FABRICA; f.espera.letraMs = 0; f.espera.antesMs = 300; f.vibraMs = 50; window.__ditos = []; const a = window.falar; window.falar = (t, u) => { __ditos.push(t); return a(t, u); }; });
    await p.addScriptTag({ content: auditar.toString() + '\n' + auditarDocumento.toString() });
    return p;
  };
  const texto = (p, id) => p.textContent('#' + id);
  const ate = (p, fn, arg) => p.waitForFunction(fn, arg, { timeout: 15000 });
  const auditoria = async (p, rotulo, t) => { const r = await p.evaluate((x) => { const a = auditar(x); return a.falhas.concat(a.avisos, auditarDocumento()); }, t); assert.deepStrictEqual(r, [], rotulo); };

  const p = await abrir((x) => x.addInitScript(ponteDeMentira, { fitas, dedos: Object.fromEntries(Object.keys(DEDOS).map((k) => [k, DEDOS[k](20)])) }));
  await ok('desligada de fábrica: sem tela, só a chave em Experimentos', async () => {
    assert(!(await p.$('#tela-mesa-rad')) && !(await p.$('[id^=tela-mr-]'))); await p.evaluate(() => ir('aj-lab')); assert(!(await p.isVisible('#mr-abrir'))); await auditoria(p, 'experimentos', 'tela-aj-lab');
  });
  await telasDaMesa(p, { ate, texto, auditoria });
  await ok('ligar mostra o botão, e a tela abre com o foco no título', async () => {
    await p.click('#mr-abrir'); await p.click('text=Leitura do movimento: caminho'); await p.waitForTimeout(200);
    assert.strictEqual(await p.evaluate(() => document.activeElement.textContent), 'Leitura do movimento');
    assert(/prontos/.test(await texto(p, 'mr-estado'))); assert(!(await p.evaluate(() => __mr.ligado))); await auditoria(p, 'mesa', 'tela-mesa-rad');
  });
  await ok('calibrar com a mão parada: diz que ficou pronta e solta o sensor', async () => {
    await p.click('#mr-calibrar'); await ate(p, () => /Calibração pronta/.test(document.getElementById('mr-estado').textContent));
    assert(!(await p.evaluate(() => __mr.ligado))); assert.strictEqual(await texto(p, 'mr-calibrar'), 'Recalibrar');
  });
  await ok('leitura: parada não responde; cada direção responde certo', async () => {
    await p.click('#mr-ler'); await p.waitForTimeout(1500); assert(/Nenhuma/.test(await texto(p, 'mr-resposta')));
    for (const [d, re] of [['frente', 'Sim, para a frente'], ['parada'], ['lado', 'Não, de um lado'], ['parada'], ['horario', 'Giro no sentido']]) {
      await p.evaluate((x) => { __mr.fita = x; }, d);
      if (re) { await ate(p, (r) => document.getElementById('mr-resposta').textContent.includes(r), re); assert(await p.evaluate((r) => __ditos.some((t) => t.startsWith(r)), re)); } else await p.waitForTimeout(500);
    }
  });
  await ok('recalibrar no meio da leitura volta a ler', async () => {
    await p.evaluate(() => { __mr.fita = 'parada'; }); await p.click('#mr-calibrar'); await ate(p, () => /Lendo/.test(document.getElementById('mr-estado').textContent));
    await p.click('#mr-ler'); assert(!(await p.evaluate(() => __mr.ligado)));
  });
  await ok('recalibrar mexendo é recusado e mantém a anterior', async () => {
    await p.evaluate(() => { __mr.fita = 'frente'; }); await p.click('#mr-calibrar');
    await ate(p, () => /anterior continua valendo/.test(document.getElementById('mr-estado').textContent)); await p.evaluate(() => { __mr.fita = 'parada'; });
  });
  await ok('teste comparativo inteiro, recalibrando no meio: resultado com foco e em texto simples', async () => {
    await p.evaluate(() => { const e = document.getElementById('mr-estado'), F = { 'Mão parada.': 'parada', 'Balance para a frente': 'frente', 'Balance de um lado': 'lado', 'no sentido do relógio': 'horario', 'contra o relógio': 'antihorario' }; let foi = false;
      new MutationObserver(() => { const t = e.textContent; __mr.fita = 'parada'; if (/^Já/.test(t)) Object.keys(F).forEach((k) => { if (t.includes(k)) __mr.fita = F[k]; });
        if (!foi && /^Movimento 3/.test(t)) { foi = true; setTimeout(() => document.getElementById('mr-calibrar').click(), 20); } }).observe(e, { childList: true, characterData: true, subtree: true }); });
    await p.click('#mr-testar'); await ate(p, () => !document.getElementById('mr-res').hidden);
    const t = await p.evaluate(() => { document.getElementById('mr-copiar').click(); return window.__teste.copiado; });
    assert(/4 de 4 direções certas/.test(t) && /estabilidade de 100/.test(t), t); assert.strictEqual(await p.evaluate(() => document.activeElement.id), 'mr-res-titulo');
    await auditoria(p, 'mesa com resultado', 'tela-mesa-rad');
    if (process.argv[2]) await p.screenshot({ path: process.argv[2], type: 'jpeg', quality: 70, fullPage: true });
  });
  await ok('escolher o dedo: explica o TalkBack e as saídas, e pede calibração própria', async () => {
    await p.selectOption('#mr-caminho', 'D'); const t = await p.innerText('#tela-mesa-rad'); assert(/só então mexa/.test(t) && /segure no segundo toque/.test(t) && /Para sair: Voltar/.test(t) && !/Segure o celular baixo/.test(t), t);
    assert.strictEqual(await texto(p, 'mr-calibrar'), 'Calibrar'); assert(/Área do dedo pronta/.test(await texto(p, 'mr-estado'))); assert.strictEqual(await p.evaluate(() => JSON.parse(__mr.guardado).caminho), 'D'); await auditoria(p, 'mesa, caminho do dedo', 'tela-mesa-rad');
  });
  await ok('dedo: sem dedo na área não calibra e chama; com o dedo, calibra e fecha a área', async () => {
    await p.evaluate(() => { MesaRad.FABRICA.dedo.chamaMs = 400; }); await p.click('#mr-calibrar'); await ate(p, () => __mr.naArea.some((x) => /Ainda não sinto o dedo/.test(x))); assert.strictEqual(await p.evaluate(() => __mr.area), 180000);
    await p.evaluate(() => { __mr.dedo = 'parada'; }); await ate(p, () => /Calibração pronta. Tremor do dedo/.test(document.getElementById('mr-estado').textContent)); assert.strictEqual(await p.evaluate(() => __mr.area), 0);
    assert(await p.evaluate(() => __mr.naArea.some((x) => /Dedo parado/.test(x)) && !__ditos.some((x) => /Dedo parado/.test(x)))); // com a área aberta, a fala sai por ela
    await ate(p, () => __ditos.some((x) => /Tremor do dedo/.test(x)));
  });
  await ok('dedo: lê direção com velocidade; Voltar, Parar e tempo limite saem com aviso e soltam tudo', async () => {
    await p.click('#mr-ler'); await p.waitForTimeout(400); await p.evaluate(() => { __mr.dedo = 'lado'; }); await ate(p, () => /Não, de um lado para o outro.*centímetros por segundo/.test(document.getElementById('mr-resposta').textContent)); assert(await p.evaluate(() => __mr.naArea.some((x) => /^Não, de um lado/.test(x))));
    for (const [m, re] of [['voltar', /fechada pelo Voltar/], ['botao', /Área do dedo fechada\./], ['tempo', /pelo tempo limite/], ['erro', /Use o outro caminho/]]) { if (m !== 'voltar') await p.click('#mr-ler'); await p.evaluate((x) => AndroidMesaRad.sairDaArea(x), m); assert(re.test(await texto(p, 'mr-estado')), m); assert.strictEqual(await texto(p, 'mr-ler'), 'Começar a leitura'); assert.strictEqual(await p.evaluate(() => typeof window.mesaRadDedo), 'object'); }
  });
  await ok('dedo: o teste comparativo inteiro, e os dois caminhos lado a lado', async () => {
    await p.evaluate(() => { __mr.dedo = 'parada'; const e = document.getElementById('mr-estado'), F = { 'Deslize para cima': 'frente', 'Deslize de um lado': 'lado', 'no sentido do relógio': 'horario', 'contra o relógio': 'antihorario' };
      new MutationObserver(() => { if (JSON.parse(__mr.guardado).caminho !== 'D') return; const t = e.textContent; __mr.dedo = 'parada'; if (/^Já/.test(t)) Object.keys(F).forEach((k) => { if (t.includes(k)) __mr.dedo = F[k]; }); }).observe(e, { childList: true, characterData: true, subtree: true }); });
    await p.click('#mr-testar'); await ate(p, () => /Caminho: D|Dedo na tela/.test(document.getElementById('mr-texto').textContent)); const t = await p.innerText('#mr-texto'), l = await p.innerText('#mr-lado');
    assert(/4 de 4 direções certas/.test(t) && /Dedo parado: estabilidade de 100/.test(t) && /cm por segundo/.test(t) && !/rad\/s/.test(t), t); assert(/mão leve: 4 de 4/.test(l) && /Dedo na tela: 4 de 4/.test(l), l);
    await auditoria(p, 'mesa com os dois resultados', 'tela-mesa-rad'); if (process.argv[2]) await p.screenshot({ path: process.argv[2].replace(/(\.\w+)$/, '-dedo$1'), type: 'jpeg', quality: 70, fullPage: true });
    await p.click('#mr-testar'); await p.waitForTimeout(300); await p.evaluate(() => AndroidMesaRad.sairDaArea('voltar')); assert(/teste foi cancelado, e nada foi guardado/.test(await texto(p, 'mr-estado'))); assert.strictEqual(await p.evaluate(() => JSON.parse(__mr.guardado).testes.length), 2);
    await p.selectOption('#mr-caminho', 'A'); await p.evaluate(() => { __mr.fita = 'parada'; });
  });
  await ok('ajuste fora do limite volta; dentro, guarda; fábrica desfaz', async () => {
    await p.fill('#mr-c0', '99'); await p.dispatchEvent('#mr-c0', 'change'); assert.strictEqual(await p.inputValue('#mr-c0'), '3');
    await p.fill('#mr-c0', '5'); await p.dispatchEvent('#mr-c0', 'change'); assert.strictEqual(await p.evaluate(() => JSON.parse(__mr.guardado).ajustes['classificar.vezesTremor']), 5);
    await p.click('#mr-fabrica'); assert.strictEqual(await p.inputValue('#mr-c0'), '3');
  });
  await ok('sensor mudo: avisa em vez de travar', async () => { await p.click('#mr-ler'); await p.evaluate(() => { __mr.mudo = true; }); await ate(p, () => /parou de mandar/.test(document.getElementById('mr-estado').textContent)); await p.evaluate(() => { __mr.mudo = false; }); });
  await ok('app fora da frente: avisa; sair da tela solta o sensor', async () => {
    await p.click('#mr-ler'); await p.evaluate(() => window.mesaRadParou()); assert(/saiu da frente/.test(await texto(p, 'mr-estado')));
    await p.click('#mr-ler'); await p.click('#tela-mesa-rad .voltar'); await p.waitForTimeout(50); assert(!(await p.evaluate(() => __mr.ligado))); assert.strictEqual(await p.evaluate(() => telaAtual), 'mr-mesas'); await p.click('#tela-mr-mesas .voltar'); assert.strictEqual(await p.evaluate(() => telaAtual), 'aj-lab');
  });
  await ok('nada no localStorage, em CFG nem na cópia de segurança', async () => assert(!/mesa-?rad|mr-|Arcanjo|anima-mesa/i.test(await p.evaluate(() => JSON.stringify(localStorage) + JSON.stringify(CFG) + ajustesParaCopia()))));
  await ok('desligar tira a tela', async () => { await p.click('#mr-liga'); assert(!(await p.$('#tela-mesa-rad'))); assert(!(await p.evaluate(() => 'mesa-rad' in PREPARAR))); });
  await ok('sem erro de JavaScript', () => assert.deepStrictEqual(p.erros, []));

  const s = await abrir();
  await ok('sem sensor: aviso claro, sem botões de leitura', async () => {
    await s.evaluate(() => ir('aj-lab')); await s.click('#mr-liga'); await s.click('#mr-abrir'); await s.click('text=Leitura do movimento: caminho'); assert(/Não achei sensor/.test(await texto(s, 'mr-estado'))); assert(!(await s.isVisible('#mr-ler'))); await s.selectOption('#mr-caminho', 'D'); assert(/só existe no aplicativo/.test(await texto(s, 'mr-estado'))); assert(!(await s.isVisible('#mr-ler'))); await auditoria(s, 'sem sensor', 'tela-mesa-rad');
  });
  const c = await abrir(async (x) => { await x.route('**/app.js', async (r) => { const f = await r.fetch(); await r.fulfill({ response: f, body: (await f.text()) + '\nA.pc = true;' }); }); });
  await ok('no computador não existe', async () => { assert(!(await c.$('#mr-liga'))); assert(!(await c.evaluate(() => 'MesaRadMotor' in window || 'mesaRadImportada' in window))); });
  await b.close(); srv.close();
}

(async () => { await contas(); await dados(); await zip(); await tela(); console.log(feitos + ' verificações passaram.' + (process.exitCode ? ' Houve falha.' : '')); })().catch((e) => { console.log('O teste quebrou: ' + e.stack); process.exit(2); });
