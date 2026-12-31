package br.caixameninas.app;

import android.content.Context;
import android.content.pm.PackageInfo;
import android.os.Build;
import android.os.SystemClock;

import org.json.JSONArray;
import org.json.JSONObject;

import java.net.HttpURLConnection;
import java.net.URL;
import java.util.HashMap;
import java.util.Map;

/**
 * Os apps do cadastro que têm APK publicado: nome, pacote, versão do aparelho e versões antigas. O APK fica em downloads/<pasta>.apk e a versão em downloads/<pasta>.json, na branch principal.
 * Este app se atualiza sempre da origem dele, e não do repositório do cadastro.
 * O repositório é público: tudo aqui é leitura sem conta. O raw não gasta das 60 perguntas por hora da API do GitHub.
 */
final class Apps {
    static final String MEU = "caixa-meninas", RAW = "https://raw.githubusercontent.com/";
    private static final Map<String, Object[]> guardados = new HashMap<>();

    private Apps() { }

    static String[] achar(Context c, String id) throws Exception { for (String[] a : Cadastro.apps(c)) if (a[0].equals(id)) return a; throw new Exception("App desconhecido."); }
    static String repositorio(Context c, String id) throws Exception { return id.equals(MEU) ? Cadastro.ORIGEM : Cadastro.repositorio(c); }
    static String principal(Context c, String id) { return id.equals(MEU) ? "main" : Cadastro.principal(c); }
    /** A pasta de um commit ou branch do repositório do app, com barra no fim. */
    static String raw(Context c, String id, String onde) throws Exception { return RAW + repositorio(c, id) + "/" + onde + "/"; }
    static String nome(Context c, String[] a) { return a[0].equals(MEU) ? c.getString(R.string.app_name) : a[1]; }

    /** O que está no aparelho, sem internet. */
    static JSONObject local(Context c, String[] a) throws Exception {
        JSONObject o = new JSONObject().put("id", a[0]).put("nome", nome(c, a)).put("meu", a[0].equals(MEU)).put("instalada", "").put("codigo", 0);
        if (a[2].isEmpty()) return o;
        try {
            PackageInfo p = c.getPackageManager().getPackageInfo(a[2], 0);
            o.put("instalada", p.versionName == null ? "sem número" : p.versionName).put("codigo", Build.VERSION.SDK_INT >= 28 ? p.getLongVersionCode() : p.versionCode);
        } catch (android.content.pm.PackageManager.NameNotFoundException e) { /* não instalado */ }
        return o;
    }
    static JSONArray lista(Context c) throws Exception { JSONArray l = new JSONArray(); for (String[] a : Cadastro.apps(c)) l.put(local(c, a)); return l; }

    /** Texto que muda pouco, guardado na memória por alguns minutos. Devolve null se o arquivo não existe. */
    static String texto(String u, long minutos) throws Exception {
        synchronized (guardados) { Object[] g = guardados.get(u); if (g != null && SystemClock.elapsedRealtime() - (Long) g[0] < minutos * 60000) return (String) g[1]; }
        Object[] r = Servidores.buscar(u, "*/*");
        int codigo = (Integer) r[0];
        if (codigo == 429 || codigo == 403) throw new Exception("o GitHub pediu para esperar um pouco");
        if (codigo != 200 && codigo != 404) throw new Exception("o GitHub respondeu com o erro " + codigo);
        String t = codigo == 404 ? null : (String) r[1];
        synchronized (guardados) { guardados.put(u, new Object[]{SystemClock.elapsedRealtime(), t}); }
        return t;
    }

    static String novidades(Context c, String id) { try { String t = texto(raw(c, id, principal(c, id)) + id + "/novidades.txt", 10); return t == null ? "" : t.trim(); } catch (Exception e) { return ""; } }

    /** Até 3 versões anteriores à instalada (ou à publicada, se não há instalada), só as que ainda têm o APK para baixar. Gasta uma pergunta da API. */
    static JSONArray antigas(Context c, String id) throws Exception {
        String[] a = achar(c, id);
        long teto = local(c, a).getLong("codigo");
        JSONArray commits = new JSONArray(Servidores.github(repositorio(c, id), "commits?sha=" + principal(c, id) + "&per_page=15&path=downloads/" + id + ".json", 10)), l = new JSONArray();
        for (int i = 0; i < commits.length() && l.length() < 3; i++) {
            JSONObject x = commits.getJSONObject(i);
            String sha = x.getString("sha"), t = texto(raw(c, id, sha) + "downloads/" + id + ".json", 600);
            JSONObject j;
            try { j = new JSONObject(t); } catch (Exception e) { continue; }
            long codigo = j.optLong("versionCode");
            if (codigo <= 0) continue;
            if (teto == 0) { teto = codigo; continue; } // a mais nova publicada: essa é a da Central
            if (codigo >= teto) continue;
            teto = codigo; // cada versão aparece uma vez, na publicação mais recente dela
            if (!existe(raw(c, id, sha) + "downloads/" + id + ".apk")) continue;
            l.put(new JSONObject().put("commit", sha).put("versao", j.optString("versionName")).put("codigo", codigo).put("tamanho", j.optLong("tamanho"))
                    .put("quando", java.time.Instant.parse(x.getJSONObject("commit").getJSONObject("committer").getString("date")).toEpochMilli()));
        }
        return l;
    }
    private static boolean existe(String u) {
        HttpURLConnection h = null;
        try {
            h = (HttpURLConnection) new URL(u).openConnection();
            h.setRequestMethod("HEAD");
            h.setConnectTimeout(10000);
            h.setReadTimeout(15000);
            return h.getResponseCode() == 200;
        } catch (Exception e) { return false; } finally { if (h != null) h.disconnect(); }
    }

    /** O registro de bugs de cada app, como está na branch de trabalho, que é onde se anota primeiro. */
    static JSONArray bugs(Context c) throws Exception {
        JSONArray l = new JSONArray();
        for (String[] a : Cadastro.apps(c)) {
            if (a[0].equals(MEU) && !Cadastro.ORIGEM.equals(Cadastro.repositorio(c))) continue; // o registro deste app é de quem o faz
            String t = texto(raw(c, a[0], "refs/heads/" + Cadastro.trabalho(c)) + a[0] + "/diagnosticos/BUGS.md", 30);
            if (t != null) l.put(new JSONObject().put("id", a[0]).put("nome", nome(c, a)).put("texto", t));
        }
        return l;
    }
}
