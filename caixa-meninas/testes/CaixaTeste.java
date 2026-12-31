package br.caixameninas.app;

import org.json.JSONArray;
import org.json.JSONObject;

import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.TreeMap;

/** Publicar a caixa pelo app, com a Cloudflare simulada. Roda por testes/testar_caixa.js: argumentos, a pasta do servidor e onde gravar os corpos para o Node conferir. */
public class CaixaTeste {
    static int n = 0;
    static final String CHAVE = "Chave-De-Mentira_" + "x".repeat(23), A = "a".repeat(32), B = "b".repeat(32), DONO = "d".repeat(64), OUTRO = "e".repeat(64);
    static void ok(boolean c, String nome) { if (!c) { System.out.println("FALHOU: " + nome); System.exit(1); } n++; }
    interface Faz { Object faz() throws Exception; }
    static String recusa(Faz f) { try { f.faz(); } catch (Exception e) { n++; ok(!String.valueOf(e.getMessage()).contains(CHAVE), "a chave não aparece no erro"); return e.getMessage(); } ok(false, "devia recusar"); return ""; }

    /** Uma conta de mentira, com as regras que importam: binding que some se não for mantido, migração uma vez só, nome tomado. */
    static class Conta implements Cloudflare.Fio {
        final List<String> pedidos = new ArrayList<>();
        JSONArray contas = new JSONArray();
        String sub = "", migracao = "", cai = "", enviado = "", tipo = "";
        JSONArray liga = null;
        boolean aberto = false, some = false;
        Conta() { contas.put(new JSONObject().put("id", A).put("name", "Minha conta")); }
        Object[] bom(Object r) { return new Object[]{200, new JSONObject().put("success", true).put("errors", new JSONArray()).put("result", r).toString()}; }
        Object[] mau(int http, int cod, String m) { return new Object[]{http, new JSONObject().put("success", false).put("errors", new JSONArray().put(new JSONObject().put("code", cod).put("message", m))).toString()}; }
        JSONObject acha(String nome) throws Exception { for (int i = 0; liga != null && i < liga.length(); i++) if (liga.getJSONObject(i).optString("name").equals(nome)) return liga.getJSONObject(i); return null; }
        String mudancas() { StringBuilder s = new StringBuilder(); for (String p : pedidos) if (!p.startsWith("GET")) s.append(p.replaceAll("[ab]{32}", "X")).append('\n'); return s.toString(); }
        @Override public Object[] mandar(String metodo, String caminho, String corpo, String chave) throws Exception {
            ok(chave.equals(CHAVE) && caminho.startsWith("/") && !caminho.contains("{") && (corpo == null || !corpo.contains(CHAVE)), "a chave só vai no cabeçalho");
            String p = metodo + " " + caminho, s = "/accounts/" + A + "/workers";
            pedidos.add(p);
            if (!cai.isEmpty() && p.contains(cai)) return mau(403, 10000, "Authentication error " + CHAVE);
            if (p.equals("GET /accounts?per_page=50")) return bom(contas);
            if (p.startsWith("GET /zones?")) return bom(new JSONArray());
            if (p.equals("GET " + s + "/subdomain")) return sub.isEmpty() ? mau(404, 10007, "not found") : bom(new JSONObject().put("subdomain", sub));
            if (p.equals("PUT " + s + "/subdomain")) { String q = new JSONObject(corpo).getString("subdomain"); if (q.equals("tomado")) return mau(409, 10031, "subdomain is unavailable"); sub = q; return bom(new JSONObject().put("subdomain", q)); }
            if (p.equals("GET " + s + "/scripts")) { JSONArray l = new JSONArray().put(new JSONObject().put("id", "outro")); if (liga != null) l.put(new JSONObject().put("id", "caixa-meninas").put("migration_tag", migracao)); return bom(l); }
            if (p.equals("GET " + s + "/scripts/caixa-meninas/settings")) return liga == null ? mau(404, 10007, "nope") : bom(new JSONObject().put("bindings", liga));
            if (p.equals("PUT " + s + "/scripts/caixa-meninas")) {
                enviado = corpo; tipo = CaixaNova.tipo(corpo);
                JSONObject m = new JSONObject(corpo.substring(corpo.indexOf("\r\n\r\n") + 4, corpo.indexOf("\r\n--", 10)));
                if (m.has("migrations")) { if (!migracao.isEmpty()) return mau(412, 10079, "migration tag precondition failed"); migracao = m.getJSONObject("migrations").getString("new_tag"); }
                else if (migracao.isEmpty()) return mau(400, 10061, "Cannot create binding for class Caixa");
                JSONArray novo = new JSONArray(), velho = liga;
                for (int i = 0; i < m.getJSONArray("bindings").length(); i++) novo.put(m.getJSONArray("bindings").getJSONObject(i));
                String fica = String.valueOf(m.optJSONArray("keep_bindings"));
                for (int i = 0; velho != null && i < velho.length(); i++) if (fica.contains("\"" + velho.getJSONObject(i).getString("type") + "\"")) novo.put(velho.getJSONObject(i));
                liga = novo;
                return bom(new JSONObject());
            }
            if (p.equals("POST " + s + "/scripts/caixa-meninas/subdomain")) { aberto = new JSONObject(corpo).optBoolean("enabled"); return bom(new JSONObject()); }
            if (p.equals("PUT " + s + "/scripts/caixa-meninas/secrets")) { JSONObject x = new JSONObject(corpo); acha(x.getString("name")).put("text", x.getString("text")); return bom(new JSONObject()); }
            ok(false, "pedido que não devia existir: " + p);
            return null;
        }
    }
    static CaixaNova nova(Conta c, Map<String, String> cod) throws Exception { return new CaixaNova(new Cloudflare(c, CHAVE), cod); }

    public static void main(String[] a) throws Exception {
        Map<String, String> cod = new TreeMap<>();
        try (java.util.stream.Stream<Path> l = Files.list(Path.of(a[0]))) { for (Path f : (Iterable<Path>) l::iterator) if (f.toString().endsWith("js")) cod.put(f.getFileName().toString(), Files.readString(f)); }
        String v = CaixaNova.versao(cod.get("caixa.js"));
        ok(v.matches("[0-9.]+") && cod.size() == 6, "o código da caixa vem inteiro");

        // conta nova, sem endereço workers.dev
        Conta c = new Conta();
        JSONObject o = nova(c, cod).ver("");
        ok(!o.optBoolean("existe") && o.getString("subdominio").isEmpty() && o.getString("impede").isEmpty() && o.getString("nome").equals("Minha conta") && c.mudancas().isEmpty(), "olhar não muda nada");
        ok(recusa(() -> nova(c, cod).publicar(A, DONO, "")).contains("3 a 63"), "falta o nome do endereço");
        ok(recusa(() -> nova(c, cod).publicar(A, DONO, "tomado")).contains("unavailable") && c.liga == null, "nome tomado: nada é publicado");
        ok(recusa(() -> nova(c, cod).publicar(A, "x", "fulano")).contains("sua chave") && c.liga == null, "sem o código de dono, não publica");
        c.pedidos.clear();
        o = nova(c, cod).publicar(A, DONO, " Fulano ");
        ok(o.getString("endereco").equals("https://caixa-meninas.fulano.workers.dev") && o.optBoolean("primeira") && c.aberto, "publicou e abriu o endereço");
        ok(c.mudancas().equals("PUT /accounts/X/workers/subdomain\nPUT /accounts/X/workers/scripts/caixa-meninas\nPOST /accounts/X/workers/scripts/caixa-meninas/subdomain\n"), "só estes três pedidos mudam algo: " + c.mudancas());
        ok(c.acha("RESUMO_DONO").getString("text").equals(DONO) && c.migracao.equals("v1"), "código de dono e migração");
        ok(c.tipo.startsWith("multipart/form-data; boundary=caixa") && CaixaNova.tipo("{}").equals("application/json"), "tipo do pedido");
        Files.writeString(Path.of(a[1], "primeira.txt"), c.tipo + "\n" + c.enviado, StandardCharsets.UTF_8);

        // atualizar: segredos ficam, migração não se repete, o código de dono não é trocado sozinho
        c.liga.put(new JSONObject().put("type", "secret_text").put("name", "ROTINA_ID").put("text", "r"));
        o = nova(c, cod).publicar(A, OUTRO, "");
        ok(!o.optBoolean("primeira") && c.acha("RESUMO_DONO").getString("text").equals(DONO) && c.acha("ROTINA_ID") != null && !c.enviado.contains("migrations") && !c.enviado.contains(OUTRO), "atualizar não mexe em segredo nem em dado");
        Files.writeString(Path.of(a[1], "segunda.txt"), c.tipo + "\n" + c.enviado, StandardCharsets.UTF_8);
        ok(nova(c, cod).ver("").getString("noAr").equals(v), "sabe a versão do ar");
        nova(c, cod).dono(A, OUTRO);
        ok(c.acha("RESUMO_DONO").getString("text").equals(OUTRO), "outro celular passa a mandar, só quando a pessoa pede");

        // o que não pode ser trocado
        c.acha("VERSAO_PUBLICADA").put("text", "99.0.0"); c.pedidos.clear();
        ok(recusa(() -> nova(c, cod).publicar(A, DONO, "")).contains("mais nova") && c.mudancas().isEmpty(), "não volta para trás");
        c.acha("VERSAO_PUBLICADA").put("text", "0.1.0"); c.migracao = "v2";
        ok(recusa(() -> nova(c, cod).publicar(A, DONO, "")).contains("não conhece") && c.mudancas().isEmpty(), "dados de outro jeito");
        c.migracao = "v1"; c.acha("PUBLICADA_POR").put("text", "github-123");
        ok(recusa(() -> nova(c, cod).publicar(A, DONO, "")).contains("outro caminho") && recusa(() -> nova(c, cod).dono(A, DONO)).contains("outro caminho") && c.mudancas().isEmpty(), "caixa do GitHub, recusada");
        Conta velha = new Conta(); velha.sub = "fulano"; velha.migracao = "v1"; velha.liga = new JSONArray().put(new JSONObject().put("type", "secret_text").put("name", "RESUMO_DONO"));
        ok(recusa(() -> nova(velha, cod).publicar(A, DONO, "")).contains("outro caminho") && velha.mudancas().isEmpty(), "caixa sem marca nenhuma, recusada");

        // contas e permissões
        Conta duas = new Conta(); duas.contas.put(new JSONObject().put("id", B).put("name", "Outra"));
        o = nova(duas, cod).ver(""); ok(o.getString("conta").isEmpty() && o.getJSONArray("contas").length() == 2 && duas.pedidos.size() == 1, "com duas contas, pergunta");
        ok(nova(duas, cod).ver(A).getString("nome").equals("Minha conta"), "e usa a escolhida"); ok(recusa(() -> nova(duas, cod).ver("c".repeat(32))).contains("não está entre"), "conta inventada");
        Conta nada = new Conta(); nada.contas = new JSONArray(); recusa(() -> nova(nada, cod).ver(""));
        Conta so = new Conta(); so.sub = "fulano"; so.cai = "PUT /accounts/" + A + "/workers/scripts";
        ok(recusa(() -> nova(so, cod).publicar(A, DONO, "")).contains("Workers Scripts, Edit"), "diz a permissão que falta");
        Conta meio = new Conta(); meio.sub = "fulano"; meio.cai = "POST ";
        ok(recusa(() -> nova(meio, cod).publicar(A, DONO, "")).contains("nada se perde"), "publicou e o endereço não ligou"); meio.cai = "";
        ok(!nova(meio, cod).publicar(A, DONO, "").optBoolean("primeira") && meio.aberto, "repetir termina o que faltou");
        for (String x : new String[]{"ab", "-abc", "abc-", "a b c", "ação", "a.b.c", "../x"}) recusa(() -> CaixaNova.nomeCerto(x));
        ok(CaixaNova.compara("0.10.0", "0.9.9") > 0 && CaixaNova.compara("1.0.0", "1.0.0") == 0, "compara versões");
        System.out.println("Publicar a caixa pelo app, com a Cloudflare simulada: " + n + " conferências, tudo certo.");
    }
}
