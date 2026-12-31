package br.caixameninas.app;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;

import org.json.JSONArray;
import org.json.JSONObject;

import java.time.Instant;
import java.util.ArrayList;
import java.util.Collections;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * As execuções do GitHub Actions na branch principal, pela página pública e sem conta (60 perguntas por hora para todo o app).
 * O que já se sabe de cada execução fica guardado, para não perguntar de novo. Só fora da linha principal.
 */
final class Compilacoes {
    private static final int AVISO = 3, NO_MAXIMO = 6;
    private static final long DIA = 86400000L, JANELA = 14 * DIA;

    private Compilacoes() { }

    private static SharedPreferences guarda(Context c) { return c.getSharedPreferences("compilacoes", Context.MODE_PRIVATE); }
    private static long quando(JSONObject x) { return Instant.parse(x.optString("created_at")).toEpochMilli(); }
    private static String arquivo(JSONObject x) { String p = x.optString("path"); return p.substring(p.lastIndexOf('/') + 1).replaceAll("@.*$", ""); }

    /** As falhas dos últimos 14 dias, da mais nova à mais velha, sem as de pull request nem as do fluxo que explica falhas. */
    private static List<JSONObject> cruas(Context c, int minutos) throws Exception {
        JSONArray l = new JSONObject(Servidores.github(c, "actions/runs?branch=" + Cadastro.principal(c) + "&status=failure&per_page=15", minutos)).getJSONArray("workflow_runs");
        List<JSONObject> s = new ArrayList<>();
        for (int i = 0; i < l.length(); i++) {
            JSONObject x = l.getJSONObject(i);
            if (x.optString("event").startsWith("pull_request") || arquivo(x).equals("motivo-da-falha.yml") || quando(x) < System.currentTimeMillis() - JANELA) continue;
            s.add(x);
        }
        return s;
    }

    /** O mesmo fluxo deu certo depois? Se deu, não muda mais e fica guardado. */
    private static boolean resolvida(Context c, JSONObject x) throws Exception {
        String k = "ok_" + x.getLong("id");
        if (guarda(c).getBoolean(k, false)) return true;
        JSONArray l = new JSONObject(Servidores.github(c, "actions/workflows/" + arquivo(x) + "/runs?branch=" + Cadastro.principal(c) + "&status=success&per_page=1", 5)).getJSONArray("workflow_runs");
        // uma repetição da mesma execução some da lista de falhas; aqui só conta a que veio depois
        boolean sim = l.length() > 0 && quando(l.getJSONObject(0)) > quando(x);
        if (sim) guarda(c).edit().putBoolean(k, true).apply();
        return sim;
    }

    /** Uma frase: o passo, e o erro que o fluxo escreveu. O log inteiro o GitHub só mostra com conta. */
    private static String motivo(Context c, JSONObject x) {
        String k = "motivo_" + x.optLong("id") + "_" + x.optInt("run_attempt", 1), pronto = guarda(c).getString(k, "");
        if (!pronto.isEmpty()) return pronto;
        try {
            JSONArray jobs = new JSONObject(Servidores.github(c, "actions/runs/" + x.getLong("id") + "/jobs?per_page=50", 5)).getJSONArray("jobs");
            for (int i = 0; i < jobs.length(); i++) {
                JSONObject j = jobs.getJSONObject(i);
                if (!"failure".equals(j.optString("conclusion"))) continue;
                String passo = "";
                JSONArray p = j.optJSONArray("steps");
                for (int n = 0; p != null && n < p.length() && passo.isEmpty(); n++) if ("failure".equals(p.getJSONObject(n).optString("conclusion"))) passo = p.getJSONObject(n).optString("name");
                List<String> erros = new ArrayList<>();
                JSONArray a = new JSONArray(Servidores.github(c, "check-runs/" + j.getLong("id") + "/annotations", 5));
                for (int n = 0; n < a.length(); n++) if ("failure".equals(a.getJSONObject(n).optString("annotation_level"))) erros.add(a.getJSONObject(n).optString("message"));
                String f = Motivo.frase(passo, Motivo.doFluxo(erros));
                guarda(c).edit().putString(k, f).apply();
                return f;
            }
            return Motivo.frase("", "");
        } catch (Exception e) { return "Não consegui saber o motivo: " + e.getMessage() + "."; }
    }

    private static JSONObject limpa(JSONObject x) throws Exception { return new JSONObject().put("id", x.getLong("id")).put("nome", x.optString("name")).put("quando", quando(x)); }

    /** Falhas para a tela: as que ainda valem, com o motivo, e as que já se resolveram. De cada fluxo conta só a mais nova. */
    static JSONObject falhas(Context c) throws Exception {
        JSONArray valem = new JSONArray(), foram = new JSONArray();
        List<String> vistos = new ArrayList<>();
        int mais = 0;
        for (JSONObject x : cruas(c, 2)) {
            if (vistos.contains(arquivo(x))) continue;
            vistos.add(arquivo(x));
            if (resolvida(c, x)) foram.put(limpa(x));
            else if (valem.length() < NO_MAXIMO) valem.put(limpa(x).put("motivo", motivo(c, x)));
            else mais++;
        }
        return new JSONObject().put("falhas", valem).put("resolvidas", foram).put("mais", mais);
    }

    /** A pessoa viu a tela: não precisa mais do aviso. */
    static void viu(Context c, JSONObject o) {
        JSONArray l = o.optJSONArray("falhas");
        long novo = guarda(c).getLong("vista", 0);
        for (int i = 0; l != null && i < l.length(); i++) novo = Math.max(novo, l.optJSONObject(i).optLong("quando"));
        guarda(c).edit().putLong("vista", novo).apply();
        ((NotificationManager) c.getSystemService(Context.NOTIFICATION_SERVICE)).cancel(AVISO);
    }
    /** Ao ligar o aviso: as falhas antigas não avisam. */
    static void comecar(Context c) { guarda(c).edit().putLong("vista", System.currentTimeMillis()).apply(); }

    /** Avisa uma vez de cada falha nova. */
    static void vigiar(Context c) throws Exception {
        if (Rede.pref(c).getLong("silencio", 0) > System.currentTimeMillis()) return; // não marca: avisa quando acabar
        long vista = guarda(c).getLong("vista", 0), nova = vista;
        Map<String, String> falhas = new LinkedHashMap<>();
        List<String> linhas = new ArrayList<>(), vistos = new ArrayList<>();
        for (JSONObject x : cruas(c, 0)) {
            if (quando(x) <= vista) continue;
            nova = Math.max(nova, quando(x));
            if (vistos.contains(arquivo(x))) continue;
            vistos.add(arquivo(x));
            if (linhas.size() < 3 && !resolvida(c, x)) { String m = motivo(c, x); falhas.put(x.optString("name"), m); linhas.add(x.optString("name") + ". " + m); }
        }
        guarda(c).edit().putLong("vista", nova).apply();
        if (linhas.isEmpty()) return;
        String texto = String.join("\n", linhas);
        Intent i = new Intent(c, MainActivity.class).putExtra("tela", "falhas").addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        Falado.avisar(c, AVISO, new NotificationChannel("compilacoes", "Compilação que falhou", NotificationManager.IMPORTANCE_HIGH), new Notification.Builder(c, "compilacoes").setSmallIcon(R.drawable.ic_caixa).setContentTitle(linhas.size() == 1 ? "Uma compilação falhou" : linhas.size() + " compilações falharam")
                .setContentText(texto).setStyle(new Notification.BigTextStyle().bigText(texto)).setAutoCancel(true)
                .setContentIntent(PendingIntent.getActivity(c, 4, i, PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT)), Collections.singletonList(Dito.compilacoes(falhas, Falado.ler(c))));
    }

    /** O que rodou e deu certo na main nos últimos 7 dias, por fluxo. Cada página traz 100; para em 3 e diz se faltou. */
    static JSONObject semana(Context c) throws Exception {
        long desde = System.currentTimeMillis() - 7 * DIA;
        JSONObject por = new JSONObject();
        int lidos = 0, total = 0;
        for (int pagina = 1; pagina <= 3; pagina++) {
            JSONObject r = new JSONObject(Servidores.github(c, "actions/runs?branch=" + Cadastro.principal(c) + "&status=success&created=%3E%3D" + Instant.ofEpochMilli(desde).toString().substring(0, 10) + "&per_page=100&page=" + pagina, 30));
            JSONArray l = r.getJSONArray("workflow_runs");
            total = r.optInt("total_count");
            for (int i = 0; i < l.length(); i++) {
                JSONObject x = l.getJSONObject(i);
                lidos++;
                if (quando(x) < desde || x.optString("event").startsWith("pull_request")) continue;
                String f = arquivo(x);
                if (!por.has(f)) por.put(f, new JSONObject().put("fluxo", f).put("nome", x.optString("name")).put("vezes", 0).put("ultima", quando(x)));
                por.getJSONObject(f).put("vezes", por.getJSONObject(f).getInt("vezes") + 1);
            }
            if (l.length() == 0 || lidos >= total) break;
        }
        JSONArray s = new JSONArray();
        for (java.util.Iterator<String> i = por.keys(); i.hasNext(); ) s.put(por.get(i.next()));
        return new JSONObject().put("fluxos", s).put("inteiro", lidos >= total);
    }
}
