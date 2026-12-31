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
 * Os apps do repositório que têm APK publicado: nome, pacote, versão do aparelho e versões antigas.
 * App novo no repositório: uma linha em APPS e o pacote em queries, no AndroidManifest (o testar_tela.js confere os dois).
 * O repositório é público: tudo aqui é leitura sem conta. O raw não gasta das 60 perguntas por hora da API do GitHub.
 */
final class Apps {
    static final String MEU = "caixa-meninas", RAW = "https://raw.githubusercontent.com/elliphas/mellon/";
    /** pasta no repositório, nome falado, pacote */
    static final String[][] APPS = {
            {"tarot-acessivel", "Ânima", "br.tarotacessivel.app"},
            {"argus", "Argus", "br.argus.app"},
            {"atendente", "Atendente", "br.atendente.app"},
            {"aventuras", "Aventuras", "br.aventuras.app"},
            {"brinca", "Brinca", "br.brinca.app"},
            {"dobi", "Dobi", "br.dobi.app"},
            {"figurinhas", "Figurinhas Acessíveis", "br.figurinhas.app"},
            {"lancador", "Lançador Acessível", "br.lancador.app"},
            {"leitor-bios", "Leitor de BIOS", "br.leitorbios.app"},
            {"cena-falada", "Linear Video", "br.cenafalada.app"},
            {"orfeu", "Orfeu", "br.orfeu.app"},
            {"radio-uv5r", "Rádio Acessível", "br.radiouv5r.app"},
            {"recado-falado", "Recado Falado", "br.recadofalado.app"},
            {"poco-de-bolso", "Sam, o Poco de Bolso", "br.pocodebolso.app"},
            {"caixa-meninas", "", "br.caixameninas.app"},
            {"voz-dosvox", "Voz do DOSVOX", "br.vozdosvox.app"},
    };
    private static final Map<String, Object[]> guardados = new HashMap<>();

    private Apps() { }

    static String[] achar(String id) throws Exception { for (String[] a : APPS) if (a[0].equals(id)) return a; throw new Exception("App desconhecido."); }
    static String nome(Context c, String[] a) { return a[0].equals(MEU) ? c.getString(R.string.app_name) : a[1]; }

    /** O que está no aparelho, sem internet. */
    static JSONObject local(Context c, String[] a) throws Exception {
        JSONObject o = new JSONObject().put("id", a[0]).put("nome", nome(c, a)).put("meu", a[0].equals(MEU)).put("instalada", "").put("codigo", 0);
        try {
            PackageInfo p = c.getPackageManager().getPackageInfo(a[2], 0);
            o.put("instalada", p.versionName == null ? "sem número" : p.versionName).put("codigo", Build.VERSION.SDK_INT >= 28 ? p.getLongVersionCode() : p.versionCode);
        } catch (android.content.pm.PackageManager.NameNotFoundException e) { /* não instalado */ }
        return o;
    }
    static JSONArray lista(Context c) throws Exception { JSONArray l = new JSONArray(); for (String[] a : APPS) l.put(local(c, a)); return l; }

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

    static String novidades(String id) { try { String t = texto(RAW + "main/" + id + "/novidades.txt", 10); return t == null ? "" : t.trim(); } catch (Exception e) { return ""; } }

    /** Até 3 versões anteriores à instalada (ou à publicada, se não há instalada), só as que ainda têm o APK para baixar. Gasta uma pergunta da API. */
    static JSONArray antigas(Context c, String id) throws Exception {
        String[] a = achar(id);
        long teto = local(c, a).getLong("codigo");
        JSONArray commits = new JSONArray(Servidores.github("commits?sha=main&per_page=15&path=downloads/" + id + ".json", 10)), l = new JSONArray();
        for (int i = 0; i < commits.length() && l.length() < 3; i++) {
            JSONObject x = commits.getJSONObject(i);
            String sha = x.getString("sha"), t = texto(RAW + sha + "/downloads/" + id + ".json", 600);
            JSONObject j;
            try { j = new JSONObject(t); } catch (Exception e) { continue; }
            long codigo = j.optLong("versionCode");
            if (codigo <= 0) continue;
            if (teto == 0) { teto = codigo; continue; } // a mais nova publicada: essa é a da Central
            if (codigo >= teto) continue;
            teto = codigo; // cada versão aparece uma vez, na publicação mais recente dela
            if (!existe(RAW + sha + "/downloads/" + id + ".apk")) continue;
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
        for (String[] a : APPS) {
            String t = texto(RAW + "refs/heads/claude/valfenda/" + a[0] + "/diagnosticos/BUGS.md", 30);
            if (t != null) l.put(new JSONObject().put("id", a[0]).put("nome", nome(c, a)).put("texto", t));
        }
        return l;
    }
}
