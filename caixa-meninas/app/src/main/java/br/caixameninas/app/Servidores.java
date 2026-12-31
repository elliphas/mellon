package br.caixameninas.app;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.net.ConnectivityManager;
import android.net.NetworkCapabilities;
import android.os.SystemClock;

import org.json.JSONArray;
import org.json.JSONObject;

import java.net.HttpURLConnection;
import java.net.URL;
import java.util.ArrayList;
import java.util.Collections;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.TreeSet;

/** Confere os servidores a partir do celular, sem levar chave nenhuma. Só fora da linha principal. */
class Servidores {
    private static final String API = "https://api.github.com/repos/";
    private static final int AVISO = 2;
    private static final Map<String, Object[]> respostas = new LinkedHashMap<>();

    static String endereco(Context c, String id) {
        if (id.equals("caixa")) return Rede.servidor(c);
        return Rede.pref(c).getString("end_" + id, doCadastro(c, id));
    }
    private static String doCadastro(Context c, String id) { try { return Cadastro.servidor(c, id).optString("endereco"); } catch (Exception e) { return ""; } }
    /** Vazio volta ao endereço do cadastro. */
    static String guardar(Context c, String id, String e) throws Exception {
        if (id.equals("caixa")) return Rede.guardarServidor(c, e);
        String s = e.replaceAll("/+$", "");
        if (s.isEmpty()) Rede.pref(c).edit().remove("end_" + id).apply();
        else Rede.pref(c).edit().putString("end_" + id, Rede.enderecoCerto(s)).apply();
        return endereco(c, id);
    }
    static JSONObject enderecos(Context c) throws Exception { JSONObject o = new JSONObject(); for (String id : Cadastro.servidores(c)) o.put(id, endereco(c, id)); return o; }

    static Object[] buscar(String u, String tipo) throws Exception {
        HttpURLConnection h = (HttpURLConnection) new URL(u).openConnection();
        try {
            h.setConnectTimeout(10000);
            h.setReadTimeout(15000);
            h.setUseCaches(false);
            h.setInstanceFollowRedirects(false);
            h.setRequestProperty("User-Agent", "app");
            h.setRequestProperty("Accept", tipo);
            int r = h.getResponseCode();
            return new Object[]{r, Rede.ler(r < 400 ? h.getInputStream() : h.getErrorStream())};
        } finally { h.disconnect(); }
    }

    /** O Android já confere a internet sozinho: sem ela, a culpa não é do servidor. */
    private static boolean semInternet(Context c) {
        ConnectivityManager m = (ConnectivityManager) c.getSystemService(Context.CONNECTIVITY_SERVICE);
        NetworkCapabilities n = m == null ? null : m.getNetworkCapabilities(m.getActiveNetwork());
        return n == null || !n.hasCapability(NetworkCapabilities.NET_CAPABILITY_VALIDATED);
    }

    static JSONObject conferir(Context c, String id) throws Exception {
        String base = endereco(c, id);
        JSONObject o = new JSONObject().put("id", id), cad = Cadastro.servidor(c, id);
        if (base.isEmpty()) return o.put("ok", false).put("motivo", id.equals("caixa") ? "este app ainda não sabe o endereço da sua caixa" : "falta o endereço dele, no cadastro").put("versao", "").put("ms", 0).put("falta", true);
        long t = SystemClock.elapsedRealtime();
        try {
            Object[] r = buscar(base + cad.optString("porta", "/"), "*/*");
            long ms = SystemClock.elapsedRealtime() - t;
            Sinal s = Sinal.ler(cad.optString("marca"), (Integer) r[0], (String) r[1]);
            o.put("ok", s.ok).put("motivo", s.motivo).put("versao", s.versao).put("ms", ms);
            if (s.ok && cad.optBoolean("loja")) vitrine(base, o);
        } catch (Exception e) {
            o.put("ok", false).put("motivo", Sinal.falha(e)).put("versao", "").put("ms", 0).put("semInternet", semInternet(c));
        }
        return o;
    }
    /** Aberta ou em pausa: é o que a página pública da loja já mostra. */
    private static void vitrine(String base, JSONObject o) {
        try {
            JSONObject v = new JSONObject((String) buscar(base + "/api/loja", "application/json")[1]);
            if (v.has("pausada")) o.put("pausada", v.getBoolean("pausada"));
            if (v.has("pronta")) o.put("pronta", v.getBoolean("pronta"));
        } catch (Exception e) { /* fica não informado */ }
    }

    /** Uma pergunta à página pública do GitHub. Sem conta, ele aceita 60 por hora: a resposta fica guardada pelos minutos pedidos. */
    static String github(Context c, String caminho, int minutos) throws Exception { return github(Cadastro.repositorio(c), caminho, minutos); }
    static String github(String repositorio, String oque, int minutos) throws Exception {
        String caminho = repositorio + "/" + oque;
        synchronized (respostas) { Object[] g = respostas.get(caminho); if (g != null && SystemClock.elapsedRealtime() - (Long) g[0] < minutos * 60000L) return (String) g[1]; }
        Object[] r;
        try { r = buscar(API + caminho, "application/vnd.github+json"); } catch (Exception e) { throw new Exception("o GitHub não respondeu"); }
        int codigo = (Integer) r[0];
        if (codigo == 403 || codigo == 429) throw new Exception("o GitHub pediu para esperar até uma hora");
        if (codigo == 404) throw new Exception("o GitHub não mostrou isto");
        if (codigo != 200) throw new Exception("o GitHub respondeu com o erro " + codigo);
        synchronized (respostas) { if (respostas.size() > 60) respostas.clear(); respostas.put(caminho, new Object[]{SystemClock.elapsedRealtime(), r[1]}); }
        return (String) r[1];
    }

    /** As últimas vezes em que o fluxo de publicar rodou. */
    static JSONObject publicacao(Context c, String id) throws Exception {
        JSONArray l = new JSONObject(github(c, "actions/workflows/" + Cadastro.fluxo(c, id) + "/runs?per_page=5", 3)).getJSONArray("workflow_runs"), s = new JSONArray();
        for (int i = 0; i < l.length(); i++) {
            JSONObject x = l.getJSONObject(i);
            s.put(new JSONObject().put("quando", java.time.Instant.parse(x.getString("created_at")).toEpochMilli()).put("estado", x.optString("status")).put("fim", x.isNull("conclusion") ? "" : x.optString("conclusion")));
        }
        return new JSONObject().put("vezes", s);
    }

    // ------------------------------------------------------------------ aviso
    private static Set<String> caidos(Context c) { return new TreeSet<>(Rede.pref(c).getStringSet("caidos", new TreeSet<>())); }

    /** A pessoa viu na tela: não precisa mais do aviso. */
    static synchronized void viu(Context c, JSONObject o) {
        if (o.optBoolean("semInternet") || o.optBoolean("falta")) return;
        Set<String> s = caidos(c);
        if (o.optBoolean("ok")) s.remove(o.optString("id")); else s.add(o.optString("id"));
        Rede.pref(c).edit().putStringSet("caidos", s).apply();
        ((NotificationManager) c.getSystemService(Context.NOTIFICATION_SERVICE)).cancel(AVISO);
    }

    /** Avisa uma vez quando cai e uma vez quando volta. Confere duas vezes antes de dizer que caiu. */
    static void vigiar(Context c) throws Exception {
        if (Rede.pref(c).getLong("silencio", 0) > System.currentTimeMillis()) return; // não marca: avisa quando acabar
        Map<String, String> fora = new LinkedHashMap<>();
        boolean esperou = false;
        for (String id : Cadastro.servidores(c)) {
            JSONObject o = conferir(c, id);
            if (o.optBoolean("falta")) continue;
            if (!o.optBoolean("ok") && !o.optBoolean("semInternet")) { if (!esperou) { Thread.sleep(20000); esperou = true; } o = conferir(c, id); }
            if (o.optBoolean("semInternet")) return;
            if (!o.optBoolean("ok")) fora.put(id, o.optString("motivo"));
        }
        StringBuilder caiu = new StringBuilder(), voltou = new StringBuilder();
        Map<String, String> cairam = new LinkedHashMap<>();
        List<String> voltaram = new ArrayList<>();
        synchronized (Servidores.class) {
            Set<String> antes = caidos(c);
            for (Map.Entry<String, String> e : fora.entrySet()) if (!antes.contains(e.getKey())) { cairam.put(Cadastro.nomeServidor(c, e.getKey()), e.getValue()); caiu.append(Cadastro.nomeServidor(c, e.getKey())).append(": ").append(e.getValue()).append(". "); }
            for (String id : antes) if (!fora.containsKey(id)) { voltaram.add(Cadastro.nomeServidor(c, id)); voltou.append(voltou.length() > 0 ? ", " : "").append(Cadastro.nomeServidor(c, id)); }
            Rede.pref(c).edit().putStringSet("caidos", new TreeSet<>(fora.keySet())).apply();
        }
        if (caiu.length() == 0 && voltou.length() == 0) return;
        String texto = (caiu + (voltou.length() > 0 ? "De volta: " + voltou + "." : "")).trim();
        Intent i = new Intent(c, MainActivity.class).putExtra("tela", "servidores").addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        Falado.avisar(c, AVISO, new NotificationChannel("servidores", "Servidores fora do ar", NotificationManager.IMPORTANCE_HIGH), new Notification.Builder(c, "servidores").setSmallIcon(R.drawable.ic_caixa).setContentTitle(caiu.length() > 0 ? "Servidor fora do ar" : "Servidor de volta")
                .setContentText(texto).setStyle(new Notification.BigTextStyle().bigText(texto)).setAutoCancel(true)
                .setContentIntent(PendingIntent.getActivity(c, 3, i, PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT)), Collections.singletonList(Dito.servidores(cairam, voltaram, Falado.ler(c))));
    }
}
