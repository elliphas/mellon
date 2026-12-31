package br.caixameninas.app;

import android.content.Context;
import android.content.SharedPreferences;
import android.content.pm.PackageInfo;

import org.json.JSONArray;
import org.json.JSONObject;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * As assistentes, os apps, os servidores e o repositório de quem usa. Quem guarda e confere é a caixa (servidor/cadastro.mjs); aqui fica uma cópia,
 * para o app funcionar sem internet e nas verificações de fundo. O que vira endereço ou nome de arquivo é conferido de novo aqui.
 * em: a hora da última mudança, dada pela caixa. 0 são os valores que eram fixos até a versão 0.8 (web/cadastro-antigo.json); -1, nada ainda.
 */
final class Cadastro {
    /** De onde este app se atualiza. Não muda com o cadastro: é a origem do próprio app. */
    static final String ORIGEM = "elliphas/mellon";
    /** O endereço que vinha de fábrica até a versão 0.8. Só quem atualizou de lá o recebe, uma vez. */
    private static final String SERVIDOR_ANTIGO = "https://caixa-meninas.valfenda-sam.workers.dev";
    private static final String VAZIO = "{\"assistentes\":[{\"id\":\"assistente\",\"nome\":\"Assistente\",\"artigo\":\"\",\"jeito\":\"mcp\",\"sino\":\"\",\"papel\":\"executa\"}],\"apps\":[],\"servidores\":[{\"id\":\"caixa\",\"nome\":\"Caixa de recados\",\"fluxo\":\"\",\"endereco\":\"\",\"porta\":\"/no-ar\",\"marca\":\"caixa-meninas\",\"loja\":false}],\"repositorio\":\"\",\"principal\":\"main\",\"trabalho\":\"\",\"como_publicar\":\"\",\"como_testar\":\"\",\"copia_fluxo\":\"\",\"copia_destino\":\"\",\"outros_fluxos\":[],\"em\":-1}";
    private static volatile JSONObject agora;

    private Cadastro() { }

    /** Uma vez por instalação: quem já usava o app fica com o servidor e o cadastro de antes; instalação nova começa vazia. */
    static synchronized void preparar(Context c) {
        SharedPreferences p = Rede.pref(c);
        if (p.getBoolean("preparado", false)) return;
        SharedPreferences.Editor e = p.edit().putBoolean("preparado", true);
        boolean antes = p.contains("servidor");
        try { PackageInfo i = c.getPackageManager().getPackageInfo(c.getPackageName(), 0); antes |= i.firstInstallTime != i.lastUpdateTime; } catch (Exception x) { /* fica o que as preferências dizem */ }
        if (antes) {
            if (!p.contains("servidor")) e.putString("servidor", SERVIDOR_ANTIGO);
            try { e.putString("cadastro", antigo(c).toString()); } catch (Exception x) { /* a caixa manda na primeira conversa */ }
        }
        e.commit();
    }
    private static JSONObject antigo(Context c) throws Exception { return confere(new JSONObject(Rede.ler(c.getAssets().open("cadastro-antigo.json"))).put("em", 0)); }

    static JSONObject ler(Context c) {
        JSONObject j = agora;
        if (j != null) return j;
        preparar(c);
        try { j = confere(new JSONObject(Rede.pref(c).getString("cadastro", VAZIO))); } catch (Exception e) { try { j = new JSONObject(VAZIO); } catch (Exception x) { throw new IllegalStateException(x); } }
        return agora = j;
    }
    static JSONObject guardar(Context c, JSONObject j) throws Exception {
        confere(j);
        Rede.pref(c).edit().putString("cadastro", j.toString()).apply();
        return agora = j;
    }
    /** O app foi apontado para outra caixa: o que valia para a anterior não vale mais. */
    static void esquecer(Context c) { Rede.pref(c).edit().remove("cadastro").apply(); agora = null; }

    /** Busca o da caixa. Servidor de antes do cadastro não tem essa rota: valem os valores que eram fixos. */
    static JSONObject buscar(Context c) throws Exception {
        JSONObject r;
        try { r = Rede.pedir(c, "GET", "/cadastro", null); }
        catch (Exception e) { if ("Não existe.".equals(e.getMessage())) return guardar(c, antigo(c)); throw e; }
        return guardar(c, r.getJSONObject("cadastro"));
    }
    static JSONObject mandar(Context c, JSONObject novo, long em) throws Exception {
        try { return guardar(c, Rede.pedir(c, "PUT", "/cadastro", new JSONObject().put("cadastro", novo).put("em", em)).getJSONObject("cadastro")); }
        catch (Exception e) { if ("Não existe.".equals(e.getMessage())) throw new Exception("O servidor da caixa ainda é o antigo e não guarda o cadastro. Publique a caixa de novo e volte aqui. Nada mudou."); throw e; }
    }
    /** Mudou algo além das assistentes? Isso é do modo deus. */
    static boolean mudaMais(JSONObject a, JSONObject b) {
        for (String k : new String[]{"apps", "servidores", "repositorio", "principal", "trabalho", "como_publicar", "como_testar", "copia_fluxo", "copia_destino", "outros_fluxos"}) if (!String.valueOf(a.opt(k)).equals(String.valueOf(b.opt(k)))) return true;
        return false;
    }

    // ------------------------------------------------------------------ o que vira endereço, arquivo ou pacote
    private static void forma(String v, String regra, boolean vazio) throws Exception { if (!(vazio && v.isEmpty()) && !v.matches(regra)) throw new Exception("O cadastro que veio da caixa não está certo."); }
    private static final String RAMO = "(?!.*(\\.\\.|//))[A-Za-z0-9][A-Za-z0-9._/-]{0,99}", FLUXO = "[A-Za-z0-9][A-Za-z0-9._-]*\\.ya?ml";
    private static JSONObject confere(JSONObject j) throws Exception {
        forma(j.optString("repositorio"), "[A-Za-z0-9-]{1,39}/(?!\\.{1,2}$)[A-Za-z0-9._-]{1,100}", true);
        forma(j.getString("principal"), RAMO, false);
        forma(j.optString("trabalho"), RAMO, true);
        JSONArray q = j.getJSONArray("assistentes"), a = j.getJSONArray("apps"), s = j.getJSONArray("servidores");
        if (q.length() == 0) throw new Exception("O cadastro que veio da caixa não tem assistente.");
        for (int i = 0; i < q.length(); i++) { forma(q.getJSONObject(i).getString("id"), "[a-z][a-z0-9]{1,15}", false); forma(q.getJSONObject(i).getString("jeito"), "mcp|rest", false); }
        for (int i = 0; i < a.length(); i++) { forma(a.getJSONObject(i).getString("pasta"), "[a-z0-9][a-z0-9-]{0,39}", false); forma(a.getJSONObject(i).optString("pacote"), "[A-Za-z][A-Za-z0-9_]*(\\.[A-Za-z][A-Za-z0-9_]*)+", true); }
        for (int i = 0; i < s.length(); i++) {
            JSONObject x = s.getJSONObject(i);
            forma(x.getString("id"), "[a-z][a-z0-9]{1,15}", false);
            forma(x.optString("fluxo"), FLUXO, true);
            forma(x.optString("endereco"), "https://[A-Za-z0-9.-]+(:[0-9]{1,5})?(/[A-Za-z0-9._~/-]*)?", true);
            forma(x.optString("porta", "/"), "/[A-Za-z0-9._~/-]*", false);
        }
        return j;
    }

    // ------------------------------------------------------------------ perguntas
    static String principal(Context c) { return ler(c).optString("principal", "main"); }
    /** Onde se anota primeiro: a branch de trabalho, ou a principal se não há outra. */
    static String trabalho(Context c) { String t = ler(c).optString("trabalho"); return t.isEmpty() ? principal(c) : t; }
    static String repositorio(Context c) throws Exception {
        String r = ler(c).optString("repositorio");
        if (r.isEmpty()) throw new Exception("falta dizer qual é o seu repositório do GitHub, em Mais, Cadastro");
        return r;
    }
    /** pasta, nome, pacote. O próprio app sempre está na lista. */
    static List<String[]> apps(Context c) {
        List<String[]> l = new ArrayList<>();
        JSONArray a = ler(c).optJSONArray("apps");
        boolean meu = false;
        for (int i = 0; a != null && i < a.length(); i++) {
            JSONObject x = a.optJSONObject(i);
            boolean este = x.optString("pasta").equals(Apps.MEU);
            meu |= este;
            l.add(new String[]{x.optString("pasta"), x.optString("nome"), este ? c.getPackageName() : x.optString("pacote")});
        }
        if (!meu) l.add(new String[]{Apps.MEU, "", c.getPackageName()});
        return l;
    }
    private static JSONObject achar(Context c, String lista, String id) {
        JSONArray a = ler(c).optJSONArray(lista);
        for (int i = 0; a != null && i < a.length(); i++) if (a.optJSONObject(i).optString("id").equals(id)) return a.optJSONObject(i);
        return null;
    }
    static JSONObject servidor(Context c, String id) throws Exception { JSONObject o = achar(c, "servidores", id); if (o == null) throw new Exception("Servidor desconhecido."); return o; }
    static List<String> servidores(Context c) { List<String> l = new ArrayList<>(); JSONArray a = ler(c).optJSONArray("servidores"); for (int i = 0; a != null && i < a.length(); i++) l.add(a.optJSONObject(i).optString("id")); return l; }
    static String nomeServidor(Context c, String id) { JSONObject o = achar(c, "servidores", id); return o == null ? id : o.optString("nome", id); }
    static String fluxo(Context c, String id) throws Exception { String f = servidor(c, id).optString("fluxo"); if (f.isEmpty()) throw new Exception("o cadastro não diz qual fluxo do GitHub publica este servidor"); return f; }
    static JSONObject assistente(Context c, String id) throws Exception { JSONObject o = achar(c, "assistentes", id); if (o == null) throw new Exception("Assistente desconhecida."); return o; }
    static JSONObject papel(Context c, String papel) { JSONArray a = ler(c).optJSONArray("assistentes"); for (int i = 0; a != null && i < a.length(); i++) if (a.optJSONObject(i).optString("papel").equals(papel)) return a.optJSONObject(i); return null; }
    static Map<String, String> nomes(Context c) { Map<String, String> m = new LinkedHashMap<>(); JSONArray a = ler(c).optJSONArray("assistentes"); for (int i = 0; a != null && i < a.length(); i++) m.put(a.optJSONObject(i).optString("id"), a.optJSONObject(i).optString("nome")); return m; }
    /** Troca, nas frases das janelas, Claude e Muse pelos nomes de quem faz e de quem pede. O artigo é o que a pessoa escolheu; sem ele, nada se supõe. */
    static String nos(Context c, String t) {
        JSONObject f = papel(c, "executa"), p = papel(c, "pede");
        String faz = f == null ? "a assistente que faz os pedidos" : f.optString("nome"), n = p == null ? "assistente que pede" : p.optString("nome"), a = p == null ? "a" : p.optString("artigo");
        String e = a.isEmpty() ? "" : a + " ";
        return t.replace("Claude", "\u0001").replace("da Muse", "d" + (a.isEmpty() ? "e " : e) + "\u0002").replace("à Muse", (a.equals("a") ? "à " : a.equals("o") ? "ao " : "a ") + "\u0002").replace("a Muse", e + "\u0002")
                .replace("A Muse", (a.isEmpty() ? "" : a.toUpperCase() + " ") + "\u0002").replace("Muse", "\u0002").replace("\u0001", faz).replace("\u0002", n);
    }
}
