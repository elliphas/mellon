package br.caixameninas.app;

import org.json.JSONArray;
import org.json.JSONObject;

import java.util.ArrayList;
import java.util.Arrays;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/** O cofre e as ações na Cloudflare, com a API simulada. Roda por testes/testar_nuvem.js, com o org.json de testes/json. */
public class NuvemTeste {
    static int n = 0;
    static void ok(boolean c, String nome) { if (!c) { System.out.println("FALHOU: " + nome); System.exit(1); } n++; }
    static void tem(String t, String parte) { ok(t.contains(parte), "falta: " + parte + "\n" + t); }
    static void naoTem(String t, String parte) { ok(!t.contains(parte), "sobra: " + parte + "\n" + t); }
    interface Faz { Object faz() throws Exception; }
    static String recusa(Faz f, String nome) { try { f.faz(); } catch (Exception e) { n++; naoTem(String.valueOf(e.getMessage()), CHAVE); return e.getMessage(); } ok(false, "devia recusar: " + nome); return ""; }

    // ---------------------------------------------------------------- cofre
    static final String CHAVE = "Chave-De-Mentira_" + "x".repeat(23), SENHA = "abacaxi roxo 7";
    static long agora = 1_000_000;
    static int partida = 5;
    static boolean aparelho = true;
    static CofreSenha novo(Map<String, String> m) {
        return new CofreSenha(new CofreSenha.Guarda() {
            public String ler(String k) { return m.get(k); }
            public void gravar(String... kv) { for (int i = 0; i < kv.length; i += 2) if (kv[i + 1] == null) m.remove(kv[i]); else m.put(kv[i], kv[i + 1]); }
        }, new CofreSenha.Embrulho() { // faz as vezes do Keystore
            public byte[] abrir(byte[] b) throws Exception { if (!aparelho) throw new Exception("invalidada"); return embrulho(b); }
        }, new CofreSenha.Relogio() { public long ligadoHa() { return agora; } public int partida() { return partida; } });
    }
    static byte[] embrulho(byte[] b) { byte[] s = b.clone(); for (int i = 0; i < s.length; i++) s[i] ^= 0x5a; return s; }
    /** O que o app gravava até a versão 0.9. */
    static void comoAntes(Map<String, String> m) throws Exception { m.put("cofre", java.util.Base64.getEncoder().encodeToString(embrulho(CofreSenha.cifrar(SENHA.toCharArray(), CHAVE.getBytes("US-ASCII"), 1000)))); m.put("digital", "1"); m.put("minutos", "15"); }
    static void cofre() throws Exception {
        Map<String, String> m = new HashMap<>();
        CofreSenha c = novo(m);
        ok(!c.existe() && c.resta() == 0, "começa sem cofre");
        recusa(() -> c.conferir(SENHA.toCharArray()), "abrir sem cofre");
        ok(CofreSenha.pareceChave(CHAVE) && !CofreSenha.pareceChave("tem espaço no meio da chave e isso não pode") && !CofreSenha.pareceChave("curta"), "cara de chave");
        recusa(c::embrulhada, "ler sem chave");
        // a troca, da senha antiga para a digital: tudo ou nada
        comoAntes(m);
        Map<String, String> era = new HashMap<>(m);
        ok(c.existe() && c.antiga() && c.minutos() == 15, "reconhece a guardada com senha");
        byte[] k = c.conferir(SENHA.toCharArray());
        ok(new String(k).equals(CHAVE) && m.equals(era), "conferir a senha antiga não muda o que está guardado");
        CofreSenha cheio = new CofreSenha(new CofreSenha.Guarda() { public String ler(String x) { return m.get(x); } public void gravar(String... kv) throws Exception { throw new Exception("sem espaço"); } }, null, null);
        recusa(() -> { cheio.guardar(new byte[40], "chave-nuvem-a"); return 0; }, "gravar sem espaço");
        ok(m.equals(era) && c.antiga(), "a troca que falha não perde a chave antiga");
        String a = c.outroApelido();
        c.guardar(new byte[]{1, 2, 3}, a);
        ok(!c.antiga() && c.existe() && !m.containsKey("cofre") && !m.containsKey("digital") && c.minutos() == 15 && c.apelido().equals(a) && Arrays.equals(c.embrulhada(), new byte[]{1, 2, 3}), "trocou: a da senha saiu e a da digital entrou");
        ok(!c.outroApelido().equals(a), "a próxima troca usa outra chave do Android: a que vale não se estraga no meio");
        c.guardar(new byte[]{4}, c.outroApelido());
        ok(c.outroApelido().equals(a) && c.resta() == 0, "os dois nomes se alternam, e guardar não abre");
        recusa(() -> c.conferir(SENHA.toCharArray()), "a senha antiga não serve mais");
        c.apagar();
        ok(!c.existe() && c.apelido() == null, "apagar");
        m.clear();
        comoAntes(m);
        m.remove("minutos");
        naoTem(m.toString(), CHAVE);
        naoTem(m.toString(), SENHA);
        naoTem(new String(novoAberto(m), "ISO-8859-1"), CHAVE);
        ok(!Arrays.equals(CofreSenha.cifrar(SENHA.toCharArray(), new byte[40], 10), CofreSenha.cifrar(SENHA.toCharArray(), new byte[40], 10)), "sal e iv novos a cada vez");
        ok(CofreSenha.ITERACOES >= 600_000, "iterações");

        // guardar não abre; trancado não entrega nada
        ok(c.resta() == 0, "criar não abre sozinho");
        tem(recusa(c::chave, "chave trancada"), "trancada");
        c.abrir(c.conferir(SENHA.toCharArray()));
        ok(c.chave().equals(CHAVE) && c.minutos() == 5 && c.resta() == 300_000, "abre por 5 minutos");
        agora += 299_999;
        ok(c.chave().equals(CHAVE), "ainda aberto");
        agora += 1;
        tem(recusa(c::chave, "tempo esgotado"), "trancada");
        recusa(() -> { c.ajustar(30); return 0; }, "ajustar trancado");
        c.abrir(c.conferir(SENHA.toCharArray()));
        c.ajustar(1);
        ok(c.resta() == 60_000, "tempo novo já vale");
        recusa(() -> { c.ajustar(600); return 0; }, "tempo fora da lista");
        ok(c.trancar() && c.resta() == 0 && !c.trancar(), "trancar agora");
        c.abrir(c.conferir(SENHA.toCharArray()));
        ok(novo(m).resta() == 0, "app reiniciado volta trancado");

        // senha errada: espera que cresce, continua depois de fechar o app e não some com o relógio
        c.trancar();
        tem(recusa(() -> c.conferir("errada 1".toCharArray()), "1"), "Senha errada.");
        tem(recusa(() -> c.conferir("errada 1".toCharArray()), "2"), "outra vez");
        tem(recusa(() -> c.conferir("errada 1".toCharArray()), "3"), "Espere 30 segundos");
        tem(recusa(() -> c.conferir(SENHA.toCharArray()), "certa, na espera"), "Espere 30 segundos");
        CofreSenha d = novo(m);
        ok(d.falta() == 30_000 && d.erros() == 3, "a espera sobrevive a fechar o app");
        partida++; agora = 10_000;
        ok(d.falta() == 20_000, "reiniciar o celular não encurta");
        agora += 20_000;
        tem(recusa(() -> d.conferir("errada 1".toCharArray()), "4"), "Espere 1 minuto");
        agora += 60_000;
        tem(recusa(() -> d.conferir("errada 1".toCharArray()), "5"), "Espere 5 minutos");
        long antes = 0;
        for (int i = 1; i < 12; i++) { ok(CofreSenha.espera(i) >= antes, "cresce"); antes = CofreSenha.espera(i); }
        agora += 300_000;
        ok(new String(d.conferir(SENHA.toCharArray())).equals(CHAVE) && d.erros() == 0 && d.falta() == 0, "a senha certa zera a conta");

        // estragado, adulterado, aparelho que perdeu a chave
        aparelho = false;
        tem(recusa(() -> d.conferir(SENHA.toCharArray()), "keystore"), "não depende da senha");
        ok(d.erros() == 0, "falha do aparelho não conta como senha errada");
        aparelho = true;
        byte[] b = novoAberto(m);
        b[4] ^= 1; // iterações
        ok(CofreSenha.decifrar(SENHA.toCharArray(), b) == null, "cabeçalho adulterado não abre");
        d.apagar();
        ok(!d.existe() && !m.containsKey("cofre"), "apagar a antiga");
    }
    static byte[] novoAberto(Map<String, String> m) { byte[] s = java.util.Base64.getDecoder().decode(m.get("cofre")); for (int i = 0; i < s.length; i++) s[i] ^= 0x5a; return s; }

    // ---------------------------------------------------------------- a Cloudflare de mentira
    static final String Z = "a".repeat(32), Z2 = "b".repeat(32), C = "c".repeat(32), V1 = "11111111-1111-1111-1111-111111111111", V2 = "22222222-2222-2222-2222-222222222222", V3 = "33333333-3333-3333-3333-333333333333";
    static class Api implements Cloudflare.Fio {
        final List<String> pedidos = new ArrayList<>(), corpos = new ArrayList<>();
        final Map<String, JSONObject> dns = new LinkedHashMap<>();
        boolean email = false, ligarFalha = false, ligaMasCai = false, semEmail = false;
        String noAr = V3, cai = "";
        int novo = 100;
        void rec(String id, String tipo, String nome, String cont) throws Exception { dns.put(id, new JSONObject().put("id", id).put("type", tipo).put("name", nome).put("content", cont).put("priority", 0).put("ttl", 1).put("proxied", tipo.equals("A"))); }
        String mudancas() { StringBuilder s = new StringBuilder(); for (String p : pedidos) if (!p.startsWith("GET") && !p.contains("graphql")) s.append(p).append('\n'); return s.toString(); }
        Object[] bom(Object r) throws Exception { return new Object[]{200, new JSONObject().put("success", true).put("errors", new JSONArray()).put("result", r).toString()}; }
        Object[] mau(int cod, int num, String m) throws Exception { return new Object[]{cod, new JSONObject().put("success", false).put("errors", new JSONArray().put(new JSONObject().put("code", num).put("message", m))).toString()}; }
        JSONArray precisa() throws Exception {
            JSONArray a = new JSONArray();
            for (int i = 1; i < 4; i++) a.put(new JSONObject().put("type", "MX").put("name", "exemplo.test").put("content", "route" + i + ".mx.cloudflare.net").put("priority", i));
            return a.put(new JSONObject().put("type", "TXT").put("name", "exemplo.test").put("content", "v=spf1 include:_spf.mx.cloudflare.net ~all"));
        }
        public Object[] mandar(String metodo, String caminho, String corpo, String chave) throws Exception {
            ok(chave.equals(CHAVE) && caminho.startsWith("/") && !caminho.contains("{") && !caminho.contains(CHAVE) && (corpo == null || !corpo.contains(CHAVE)), "a chave só vai no cabeçalho");
            String p = metodo + " " + caminho;
            pedidos.add(p);
            corpos.add(String.valueOf(corpo));
            if (!cai.isEmpty() && p.contains(cai)) return mau(403, 10000, "Authentication error " + CHAVE);
            if (p.equals("GET /user/tokens/verify")) return bom(new JSONObject().put("status", "active").put("expires_on", "2027-06-30T00:00:00Z"));
            if (p.startsWith("GET /zones?")) return bom(new JSONArray().put(new JSONObject().put("id", Z).put("name", "exemplo.test").put("status", "active").put("paused", false).put("account", new JSONObject().put("id", C))));
            if (p.startsWith("GET /zones/" + Z + "/dns_records?")) return new Object[]{200, new JSONObject().put("success", true).put("result", new JSONArray(dns.values())).put("result_info", new JSONObject().put("total_pages", 1)).toString()};
            if (p.startsWith("DELETE /zones/" + Z + "/dns_records/")) { dns.remove(caminho.substring(caminho.lastIndexOf('/') + 1)); return bom(new JSONObject()); }
            if (p.equals("POST /zones/" + Z + "/dns_records")) { JSONObject x = new JSONObject(corpo); String id = "n" + novo++; dns.put(id, x.put("id", id)); return bom(x); }
            if (p.equals("GET /zones/" + Z + "/email/routing")) return bom(new JSONObject().put("enabled", email).put("status", email ? "ready" : "unconfigured"));
            if (p.equals("GET /zones/" + Z + "/email/routing/dns")) return bom(semEmail ? new JSONObject().put("record", precisa()) : precisa());
            if (p.equals("POST /zones/" + Z + "/email/routing/dns")) {
                if (ligarFalha) return mau(409, 2008, "zone has conflicting records");
                email = true;
                JSONArray q = precisa();
                for (int i = 0; i < q.length(); i++) rec("e" + i, q.getJSONObject(i).getString("type"), "exemplo.test", q.getJSONObject(i).getString("content"));
                if (ligaMasCai) throw new Exception("a Cloudflare demorou demais.");
                return bom(new JSONObject());
            }
            if (p.equals("POST /zones/" + Z + "/purge_cache")) return bom(new JSONObject());
            if (p.equals("GET /accounts/" + C + "/workers/scripts")) return bom(new JSONArray().put(new JSONObject().put("id", "caixa-meninas")).put(new JSONObject().put("id", "loja")));
            if (p.contains("/versions?")) return bom(new JSONObject().put("items", new JSONArray().put(ver(V3, 3)).put(ver(V1, 1)).put(ver("44444444-4444-4444-4444-444444444444", 4))));
            if (p.contains("/deployments?")) return bom(new JSONObject().put("deployments", new JSONArray().put(pub(noAr, "2026-12-31T10:00:00Z")).put(pub(V3, "2026-12-30T10:00:00Z")).put(pub(V2, "2026-12-29T10:00:00Z")).put(pub(V1, "2026-12-28T10:00:00Z"))));
            if (p.endsWith("/scripts/caixa-meninas/deployments")) { noAr = new JSONObject(corpo).getJSONArray("versions").getJSONObject(0).getString("version_id"); return bom(new JSONObject()); }
            if (p.equals("POST /graphql")) return new Object[]{200, "{\"data\":{\"viewer\":{\"accounts\":[{\"workersInvocationsAdaptive\":[" + num("loja", "success", 900, 0) + "," + num("loja", "scriptThrewException", 3, 3) + "," + num("caixa-meninas", "success", 1500, 0) + "]}]}},\"errors\":null}"};
            throw new Exception("pedido que o teste não esperava: " + p);
        }
        static String num(String s, String st, int r, int e) { return "{\"sum\":{\"requests\":" + r + ",\"errors\":" + e + "},\"dimensions\":{\"scriptName\":\"" + s + "\",\"status\":\"" + st + "\"}}"; }
        static JSONObject ver(String id, int num) throws Exception { return new JSONObject().put("id", id).put("number", num); }
        static JSONObject pub(String id, String quando) throws Exception { return new JSONObject().put("id", "d").put("created_on", quando).put("versions", new JSONArray().put(new JSONObject().put("percentage", 100).put("version_id", id))); }
    }
    static Api doPadrao() throws Exception {
        Api a = new Api();
        a.rec("r1", "A", "exemplo.test", "192.0.2.1");
        a.rec("r2", "MX", "exemplo.test", ".");
        a.rec("r3", "TXT", "exemplo.test", "\"v=spf1 -all\"");
        a.rec("r4", "TXT", "_dmarc.exemplo.test", "\"v=DMARC1; p=reject;\"");
        a.rec("r5", "TXT", "exemplo.test", "\"google-site-verification=abc\"");
        a.rec("r6", "TXT", "outro.exemplo.test", "v=spf1 -all");
        return a;
    }
    static void nuvem() throws Exception {
        Api a = doPadrao();
        Cloudflare c = new Cloudflare(a, CHAVE);
        String t = c.diagnostico().toString();
        tem(t, "vence em 30/06/2027"); tem(t, "exemplo.test"); tem(t, "está desligado"); tem(t, "há 2 registros que dizem não"); tem(t, "faltam 4 registros"); tem(t, "3 erros nas últimas 24 horas"); tem(t, "loja: 3 erros em 903 pedidos. erro no código, 3"); tem(t, "2.403 pedidos"); tem(t, "foi usado 2 por cento"); tem(t, "não o texto de cada erro"); naoTem(t, CHAVE);
        ok(a.mudancas().isEmpty(), "diagnóstico só lê: " + a.mudancas());
        t = c.dns(Z).toString();
        tem(t, "O domínio inteiro aponta para o endereço 192.0.2.1, passando pela proteção"); tem(t, "diz que não recebe e-mail"); tem(t, "ninguém pode mandar e-mail"); tem(t, "e-mail falso, recusar"); tem(t, "texto, google-site-verification=abc"); tem(t, "6 registros de DNS, 4 de e-mail");
        recusa(() -> c.dns(Z2), "domínio que a chave não enxerga"); recusa(() -> c.dns("../user"), "caminho inventado");
        recusa(() -> c.numeros(9999), "período inventado");

        // conserto do e-mail: mostra antes, e só mexe no que mostrou
        Cloudflare.Plano p = c.plano(Z);
        ok(!p.pronto && p.impede.isEmpty() && p.tirar.size() == 2 && a.mudancas().isEmpty(), "plano não muda nada");
        tem(String.join("\n", p.passos), "MX nulo"); tem(String.join("\n", p.passos), "v=spf1 -all"); tem(String.join("\n", p.passos), "A Cloudflare cria: O domínio inteiro recebe e-mail por route1.mx.cloudflare.net");
        tem(c.consertar(p).toString(), "ligado e completo");
        ok(a.mudancas().equals("DELETE /zones/" + Z + "/dns_records/r2\nDELETE /zones/" + Z + "/dns_records/r3\nPOST /zones/" + Z + "/email/routing/dns\n"), "só os três pedidos: " + a.mudancas());
        ok(a.dns.containsKey("r1") && a.dns.containsKey("r4") && a.dns.containsKey("r5") && a.dns.containsKey("r6"), "os outros registros ficam, até o SPF igual de um subdomínio");
        ok(c.plano(Z).pronto, "depois, completo"); int q = a.pedidos.size(); tem(c.consertar(p).toString(), "Não precisou"); naoTem(String.join("\n", a.pedidos.subList(q, a.pedidos.size())), "DELETE");

        Api b = doPadrao(); Cloudflare cb = new Cloudflare(b, CHAVE); Cloudflare.Plano velho = cb.plano(Z);
        b.dns.remove("r2"); tem(recusa(() -> cb.consertar(velho), "mudou no meio"), "Nada foi alterado"); ok(b.mudancas().isEmpty(), "mudou no meio, não mexe");
        b = doPadrao(); b.ligarFalha = true; Cloudflare cf = new Cloudflare(b, CHAVE); t = recusa(() -> cf.consertar(cf.plano(Z)), "não ligou"); tem(t, "conflicting"); tem(t, "nada mudou");
        int mx = 0, spf = 0; for (JSONObject x : b.dns.values()) { if (Cloudflare.mxNulo(x)) mx++; if (Cloudflare.spfRecusaTudo(x) && x.optString("name").equals("exemplo.test")) spf++; } ok(mx == 1 && spf == 1 && b.dns.size() == 6, "não ligou: devolve o que apagou");
        b = doPadrao(); b.ligaMasCai = true; Cloudflare cq = new Cloudflare(b, CHAVE); t = recusa(() -> cq.consertar(cq.plano(Z)), "caiu depois de ligar"); tem(t, "já aparecem"); naoTem(b.mudancas(), "POST /zones/" + Z + "/dns_records\n");
        for (String[] x : new String[][]{{"MX", "mail.outro.test"}, {"TXT", "v=spf1 include:outro.test -all"}}) {
            Api o = doPadrao(); o.rec("x", x[0], "exemplo.test", x[1]); Cloudflare co = new Cloudflare(o, CHAVE); Cloudflare.Plano po = co.plano(Z);
            tem(po.impede, "Não mexo"); ok(po.tirar.isEmpty() && po.passos.isEmpty(), "outro serviço: sem passos"); recusa(() -> co.consertar(po), "outro serviço"); ok(o.mudancas().isEmpty(), "outro serviço: não mexe");
        }
        b = doPadrao(); b.semEmail = true; ok(new Cloudflare(b, CHAVE).plano(Z).passos.size() == 7, "aceita a outra forma da resposta");

        // versões
        JSONObject v = c.versoes(C, "caixa-meninas");
        ok(v.getJSONArray("agora").getJSONObject(0).optInt("numero") == 3 && v.getJSONArray("antes").length() == 1 && v.getJSONArray("antes").getJSONObject(0).optString("id").equals(V1), "só as que já estiveram no ar e ainda existem: " + v);
        recusa(() -> c.versoes(C, "inventado"), "worker inventado"); recusa(() -> c.voltar(v, V2), "versão que não existe mais"); recusa(() -> c.voltar(v, V3), "a que já está no ar");
        int m0 = a.pedidos.size(); tem(c.voltar(v, V1).toString(), "A Cloudflare confirma: caixa-meninas está na versão 1"); String ult = "";
        for (int i = m0; i < a.pedidos.size(); i++) if (a.pedidos.get(i).startsWith("POST")) { ok(ult.isEmpty(), "um pedido só"); ult = a.pedidos.get(i); JSONObject x = new JSONObject(a.corpos.get(i)); ok(x.getString("strategy").equals("percentage") && x.getJSONArray("versions").length() == 1 && x.getJSONArray("versions").getJSONObject(0).optInt("percentage") == 100, "corpo da volta"); }
        ok(ult.equals("POST /accounts/" + C + "/workers/scripts/caixa-meninas/deployments"), "sem forçar"); tem(recusa(() -> c.voltar(v, V1), "lista velha"), "Nada");

        tem(c.limparCache(Z).toString(), "aceitou limpar"); tem(a.corpos.get(a.corpos.size() - 1), "purge_everything");

        // falta de permissão: diz qual, segue com o resto e nunca repete a chave
        String[][] faltas = {{"/dns_records", "Zona, DNS, Edit"}, {"/email/routing", "Zona, Zone Settings, Edit"}, {"/graphql", "Conta, Account Analytics, Read"}, {"/zones?", "Zona, Zone, Read"}};
        for (String[] f : faltas) { Api x = doPadrao(); x.cai = f[0]; t = new Cloudflare(x, CHAVE).diagnostico().toString(); tem(t, "falta uma permissão na chave: " + f[1]); naoTem(t, CHAVE); }
        Api x = doPadrao(); x.cai = "/user/tokens"; tem(recusa(() -> new Cloudflare(x, CHAVE).diagnostico(), "chave morta"), "não aceitou a chave");
        for (Cloudflare.Op op : Cloudflare.Op.values()) ok(!op.metodo.equals("DELETE") || op == Cloudflare.Op.DNS_APAGAR, "só um pedido de apagar existe");
    }
    public static void main(String[] a) throws Exception { cofre(); nuvem(); System.out.println("Cofre e Cloudflare simulada: " + n + " conferências, tudo certo."); }
}
