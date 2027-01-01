package br.tarotacessivel.app;

import android.Manifest;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.job.JobInfo;
import android.app.job.JobScheduler;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.net.Uri;
import android.os.Build;
import android.os.Handler;
import android.os.Looper;
import android.os.PowerManager;
import android.provider.Settings;
import android.webkit.JavascriptInterface;
import android.webkit.RenderProcessGoneDetail;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebView;
import android.webkit.WebViewClient;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.File;
import java.io.FileInputStream;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

/**
 * Ânima na hora: o que foi confirmado na conversa entra sozinho, também com o app fechado. Desligado de fábrica.
 * Quem espera: NaHoraServico (ligação parada com o conector) e NaHoraTrabalho (de 15 em 15 minutos, a reserva).
 * Quem aplica é sempre a página (web/na-hora.js), e só uma por vez: a da tela, se ela existe; senão, uma página sem tela, que abre, aplica e sai.
 * Aqui não passa dado de ninguém: só contadores. Por isso os avisos também não têm nome nem assunto.
 */
final class NaHora {
    static final String VER = "naHoraVer";
    private static final String FIXO = "nahora", ESPERA = "nahora-espera";
    static final int ID_FIXO = 31, ID_ESPERA = 32, ID_TRABALHO = 31;
    private static final Handler mao = new Handler(Looper.getMainLooper());

    private NaHora() { }

    // ---------- o que fica guardado: ligada, caixas [{nome, url, chave}], vistos {nome: n}, parados {nome: n} (fora da cópia) ----------

    private static JSONObject cfg;
    private static File arquivo(Context c) { return new File(c.getNoBackupFilesDir(), "na-hora.json"); }
    private static synchronized JSONObject cfg(Context c) {
        if (cfg == null) try { cfg = new JSONObject(Baralhos.ler(arquivo(c))); } catch (Exception e) { cfg = new JSONObject(); }
        return cfg;
    }
    private static synchronized void por(Context c, String k, Object v) {
        try { cfg(c).put(k, v); Registro.gravar(arquivo(c), cfg.toString()); } catch (Exception e) { /* fica na memória */ }
    }
    private static synchronized void porNo(Context c, String grupo, String k, long v) {
        try { JSONObject g = cfg(c).optJSONObject(grupo); if (g == null) g = new JSONObject(); g.put(k, v); por(c, grupo, g); } catch (Exception e) { /* nada */ }
    }
    private static synchronized long ver(Context c, String grupo, String k) { JSONObject g = cfg(c).optJSONObject(grupo); return g == null ? -1 : g.optLong(k, -1); }

    static boolean ligada(Context c) { return cfg(c).optBoolean("ligada"); }

    static synchronized List<String[]> caixas(Context c) {
        List<String[]> l = new ArrayList<>();
        JSONArray a = cfg(c).optJSONArray("caixas");
        if (a != null) for (int i = 0; i < a.length(); i++) {
            JSONObject x = a.optJSONObject(i);
            if (x != null && !x.optString("url").isEmpty()) l.add(new String[]{x.optString("nome"), x.optString("url"), x.optString("chave")});
        }
        return l;
    }

    // ---------- pedidos da página ----------

    static String estado(Context c) {
        try {
            JSONObject o = new JSONObject();
            o.put("ligada", ligada(c));
            o.put("esperando", NaHoraServico.esperando());
            o.put("bateria", semEconomia(c));
            o.put("avisos", avisos(c).areNotificationsEnabled());
            String m = (Build.MANUFACTURER + " " + Build.BRAND).toLowerCase(java.util.Locale.ROOT);
            o.put("inicio", m.contains("xiaomi") || m.contains("redmi") || m.contains("poco") ? "xiaomi" : "");
            return o.toString();
        } catch (Exception e) { return "{}"; }
    }

    static void ligar(MainActivity t, boolean sim) {
        por(t, "ligada", sim);
        mao.post(() -> {
            arrumar(t.getApplicationContext());
            if (sim && Build.VERSION.SDK_INT >= 33) t.comPermissao(Manifest.permission.POST_NOTIFICATIONS, () -> { arrumar(t.getApplicationContext()); mudou(); }, NaHora::mudou);
        });
        if (!sim) avisos(t).cancel(ID_ESPERA);
    }

    static void caixas(Context c, String json) {
        try {
            JSONArray nova = new JSONArray(json);
            JSONArray velha = cfg(c).optJSONArray("caixas");
            if (velha != null && velha.toString().equals(nova.toString())) return;
            por(c, "caixas", nova);
            por(c, "vistos", new JSONObject());
            por(c, "parados", new JSONObject());
            Context app = c.getApplicationContext();
            mao.post(() -> arrumar(app));
        } catch (Exception e) { /* a página manda de novo ao abrir */ }
    }

    static void abrirAjuste(MainActivity t, String oque) {
        t.runOnUiThread(() -> {
            Uri nos = Uri.parse("package:" + t.getPackageName());
            Intent geral = new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, nos);
            if ("bateria".equals(oque)) tentar(t, new Intent(Settings.ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS, nos), new Intent(Settings.ACTION_IGNORE_BATTERY_OPTIMIZATION_SETTINGS), geral);
            else if ("inicio".equals(oque)) tentar(t, new Intent().setComponent(new ComponentName("com.miui.securitycenter", "com.miui.permcenter.autostart.AutoStartManagementActivity")), new Intent("miui.intent.action.OP_AUTO_START").addCategory(Intent.CATEGORY_DEFAULT), geral);
            else if ("avisos".equals(oque)) tentar(t, Build.VERSION.SDK_INT >= 26 ? new Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS).putExtra(Settings.EXTRA_APP_PACKAGE, t.getPackageName()) : geral, geral);
        });
    }
    private static void tentar(MainActivity t, Intent... l) { for (Intent i : l) try { t.startActivity(i); return; } catch (Exception e) { /* tenta a próxima */ } }

    private static boolean semEconomia(Context c) { PowerManager p = (PowerManager) c.getSystemService(Context.POWER_SERVICE); return p != null && p.isIgnoringBatteryOptimizations(c.getPackageName()); }
    static void mudou() { mao.post(() -> { if (tela != null && tela.paginaPronta) tela.js("window.naHoraMudou && window.naHoraMudou()"); }); }

    // ---------- ligar e desligar o serviço e o trabalho de 15 minutos ----------

    static void arrumar(Context c) {
        boolean sim = ligada(c) && !caixas(c).isEmpty();
        JobScheduler js = (JobScheduler) c.getSystemService(Context.JOB_SCHEDULER_SERVICE);
        Intent s = new Intent(c, NaHoraServico.class);
        if (!sim) { if (js != null) js.cancel(ID_TRABALHO); c.stopService(s); return; }
        try {
            if (js != null && !agendado(js)) js.schedule(new JobInfo.Builder(ID_TRABALHO, new ComponentName(c, NaHoraTrabalho.class)).setPeriodic(15 * 60000L).setRequiredNetworkType(JobInfo.NETWORK_TYPE_ANY).setPersisted(true).build());
        } catch (Exception e) { /* fica só o serviço */ }
        try { if (Build.VERSION.SDK_INT >= 26) c.startForegroundService(s); else c.startService(s); }
        catch (Exception e) { /* o Android não deixa começar com o app fechado e a bateria presa: fica o trabalho de 15 minutos */ }
    }
    private static boolean agendado(JobScheduler js) { for (JobInfo j : js.getAllPendingJobs()) if (j.getId() == ID_TRABALHO) return true; return false; }

    // ---------- avisos ----------

    private static NotificationManager avisos(Context c) { return (NotificationManager) c.getSystemService(Context.NOTIFICATION_SERVICE); }

    private static Notification.Builder aviso(Context c, String canal, String nome, int peso) {
        if (Build.VERSION.SDK_INT >= 26 && avisos(c).getNotificationChannel(canal) == null) {
            NotificationChannel ch = new NotificationChannel(canal, nome, peso);
            if (peso == NotificationManager.IMPORTANCE_LOW) ch.setSound(null, null);
            avisos(c).createNotificationChannel(ch);
        }
        Intent abrir = new Intent(c, MainActivity.class).addFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP).putExtra(VER, true);
        return (Build.VERSION.SDK_INT >= 26 ? new Notification.Builder(c, canal) : new Notification.Builder(c)).setSmallIcon(R.drawable.ic_roda)
                .setContentIntent(PendingIntent.getActivity(c, 31, abrir, PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT));
    }

    static Notification fixo(Context c) {
        return aviso(c, FIXO, "Ânima na hora ligado", NotificationManager.IMPORTANCE_LOW)
                .setContentTitle("Ânima na hora").setContentText("Esperando o que você confirmar na conversa.").setOngoing(true).setShowWhen(false).build();
    }

    private static void avisarEspera(Context c, String texto) {
        try {
            avisos(c).notify(ID_ESPERA, aviso(c, ESPERA, "Mudança esperando você", NotificationManager.IMPORTANCE_DEFAULT)
                    .setContentTitle("Ânima").setContentText(texto).setStyle(new Notification.BigTextStyle().bigText(texto)).setAutoCancel(true).build());
        } catch (Exception e) { /* avisos desligados: a tela Ânima na hora diz */ }
    }

    // ---------- chegou novidade ----------

    /** Na ligação parada: o número mudou. */
    static void novidade(Context c, String nome, long n) { mao.post(() -> { chegou.put(nome, n); if (falta(c, nome, n)) rodar(c); }); }
    private static final Map<String, Long> chegou = new HashMap<>();
    private static boolean falta(Context c, String nome, long n) { return n != ver(c, "vistos", nome) && (tela != null || n != ver(c, "parados", nome)); }

    /** O trabalho de 15 minutos. Fora da linha da tela: pergunta só o número de cada caixa, e só abre a página se mudou. */
    static boolean conferir(Context c) {
        boolean precisa = false;
        for (String[] x : caixas(c)) {
            HttpURLConnection h = null;
            try {
                h = (HttpURLConnection) new URL(x[1]).openConnection();
                h.setConnectTimeout(20000);
                h.setReadTimeout(20000);
                h.setInstanceFollowRedirects(false);
                h.setRequestProperty("Authorization", "Bearer " + x[2]);
                int codigo = h.getResponseCode();
                if (codigo == 404) { precisa = true; continue; } // conector que ainda não sabe avisar
                if (codigo != 200) continue;
                long n = new JSONObject(new String(Baralhos.ler(h.getInputStream()), "UTF-8")).getLong("n");
                mao.post(() -> chegou.put(x[0], n));
                if (falta(c, x[0], n)) precisa = true;
            } catch (Exception e) { /* sem rede: na próxima */ } finally { if (h != null) h.disconnect(); }
        }
        return precisa;
    }

    // ---------- aplicar: sempre na linha da tela, sempre uma página só ----------

    static MainActivity tela;
    private static WebView fundo;
    private static boolean rodando, denovo;
    private static Runnable aoLivrar;
    private static final List<Runnable> aoFim = new ArrayList<>();
    private static PowerManager.WakeLock acordado;
    private static final Runnable demorou = () -> terminar(null);

    static boolean aplicando() { return rodando && fundo == null; }

    static void rodar(Context contexto) { rodar(contexto, null); }
    /** fim: avisa o trabalho de 15 minutos que já pode acabar. */
    static void rodar(Context contexto, Runnable fim) {
        Context c = contexto.getApplicationContext();
        if (fim != null) aoFim.add(fim);
        if (!ligada(c)) { soltar(); return; }
        if (rodando) { denovo = true; return; }
        if (tela != null && !tela.paginaPronta) { soltar(); return; } // abrindo: a página busca sozinha quando fica pronta
        rodando = true;
        denovo = false;
        try {
            acordado = ((PowerManager) c.getSystemService(Context.POWER_SERVICE)).newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "anima:nahora");
            acordado.setReferenceCounted(false);
            acordado.acquire(120000);
        } catch (Exception e) { acordado = null; }
        if (tela != null) {
            if (!tela.aVista) tela.web.onResume(); // escondida, a página anda devagar
            tela.js("window.naHoraAgora && window.naHoraAgora()");
            mao.postDelayed(demorou, 360000); // com uma janela aberta na tela, a página espera até 5 minutos
            return;
        }
        try { abrirFundo(c); mao.postDelayed(demorou, 100000); } catch (Throwable e) { terminar(null); } // sem WebView neste momento
    }

    @SuppressWarnings("SetJavaScriptEnabled")
    private static void abrirFundo(Context c) {
        Baralhos baralhos = new Baralhos(c);
        WebView w = new WebView(c);
        fundo = w;
        w.getSettings().setJavaScriptEnabled(true);
        w.getSettings().setDomStorageEnabled(true);
        w.getSettings().setAllowFileAccess(false);
        w.getSettings().setMediaPlaybackRequiresUserGesture(true);
        w.setWebViewClient(new WebViewClient() {
            @Override public WebResourceResponse shouldInterceptRequest(WebView v, WebResourceRequest req) {
                Uri u = req.getUrl();
                if (!"tarot.local".equals(u.getHost())) return null;
                String p = u.getPath();
                try {
                    InputStream in;
                    if (p != null && p.startsWith("/meus/")) in = new FileInputStream(baralhos.arquivo(p.substring(6)));
                    else if (p == null || p.startsWith("/perfil/") || p.startsWith("/solo/")) throw new Exception("não serve aqui");
                    else in = c.getAssets().open(p.substring(1));
                    return new WebResourceResponse(MainActivity.tipo(p), "utf-8", in);
                } catch (Exception e) { return new WebResourceResponse("text/plain", "utf-8", 404, "Not Found", null, null); }
            }
            @Override public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest req) { return !"tarot.local".equals(req.getUrl().getHost()); }
            @Override public boolean onRenderProcessGone(WebView v, RenderProcessGoneDetail d) { mao.post(() -> { if (fundo == v) terminar(null); }); return true; }
        });
        w.addJavascriptInterface(new PonteFundo(c, baralhos, w), "Android");
        w.onResume();
        w.loadUrl("https://tarot.local/index.html?fundo=1");
    }

    /** A página terminou. de: a página sem tela que respondeu, ou null quando foi a da tela. */
    static void fim(Context c, String json, WebView de) {
        Context app = c.getApplicationContext();
        mao.post(() -> {
            if (de != fundo) return; // resposta atrasada de uma página que já saiu
            JSONObject r = null;
            try { r = new JSONObject(json); } catch (Exception e) { /* conta como falha: tenta de novo em 15 minutos */ }
            if (r != null) {
                JSONObject v = r.optJSONObject("vistos");
                if (v != null) for (java.util.Iterator<String> i = v.keys(); i.hasNext(); ) { String k = i.next(); porNo(app, "vistos", k, v.optLong(k)); }
                if (r.optBoolean("trancado") && de != null) {
                    boolean nova = false;
                    for (Map.Entry<String, Long> x : chegou.entrySet()) if (falta(app, x.getKey(), x.getValue())) { porNo(app, "parados", x.getKey(), x.getValue()); nova = true; }
                    if (nova) avisarEspera(app, "Chegou mudança da conversa. Abra o Ânima e escreva a sua senha para ela entrar.");
                } else if (r.optBoolean("nova") && !(tela != null && tela.aVista)) avisarEspera(app, "Uma mudança da conversa está esperando você no Ânima.");
                else if (r.optInt("espera") == 0 && !r.optBoolean("trancado") && !r.optBoolean("tentar")) avisos(app).cancel(ID_ESPERA);
            }
            if (rodando) terminar(app);
        });
    }

    private static void terminar(Context c) {
        mao.removeCallbacks(demorou);
        WebView w = fundo;
        fundo = null;
        if (w != null) try { w.stopLoading(); w.destroy(); } catch (Exception e) { /* já saiu */ }
        rodando = false;
        if (tela != null && tela.web != null && !tela.aVista && !tela.emChamada && w == null) tela.web.onPause();
        if (acordado != null) { try { if (acordado.isHeld()) acordado.release(); } catch (Exception e) { /* já soltou */ } acordado = null; }
        soltar();
        Runnable r = aoLivrar;
        aoLivrar = null;
        if (r != null) { mao.postDelayed(r, 150); return; } // a tela que esperava carrega agora, e busca sozinha
        boolean mais = false;
        if (denovo && c != null) for (Map.Entry<String, Long> x : chegou.entrySet()) if (falta(c, x.getKey(), x.getValue())) mais = true;
        denovo = false;
        if (mais) rodar(c);
    }
    private static void soltar() { List<Runnable> l = new ArrayList<>(aoFim); aoFim.clear(); for (Runnable r : l) r.run(); }

    /** A tela vai abrir. Se a página sem tela estiver no meio de algo, espera até 12 segundos; o que ela não terminou volta ao que era e entra de novo. */
    static void abrindo(MainActivity t, Runnable carregar) {
        tela = t;
        if (fundo == null) { carregar.run(); return; }
        aoLivrar = () -> { if (tela == t) carregar.run(); };
        mao.postDelayed(() -> { if (fundo != null && tela == t) terminar(null); }, 12000);
    }

    static void fechou(MainActivity t) {
        if (tela != t) return;
        tela = null;
        if (rodando && fundo == null) terminar(t.getApplicationContext());
    }

    /** O que a página sem tela pode: baralhos, as cópias de desfazer e dizer que terminou. Nada de som, câmera, arquivo de fora ou janela. */
    static final class PonteFundo {
        private final Context c;
        private final Baralhos baralhos;
        private final Registro registro;
        private final WebView de;
        PonteFundo(Context c, Baralhos b, WebView de) { this.c = c; baralhos = b; registro = new Registro(c, b); this.de = de; }
        @JavascriptInterface public String versao() { try { return c.getPackageManager().getPackageInfo(c.getPackageName(), 0).versionName; } catch (Exception e) { return ""; } }
        @JavascriptInterface public String listarBaralhos() { return baralhos.listar(); }
        @JavascriptInterface public boolean salvarBaralho(String id, String json) { return baralhos.salvar(id, json); }
        @JavascriptInterface public boolean apagarBaralho(String id) { return baralhos.apagar(id); }
        @JavascriptInterface public boolean apagarFoto(String id, String carta) { return baralhos.apagarFoto(id, carta); }
        @JavascriptInterface public String regListar() { return registro.listar(); }
        @JavascriptInterface public String regLer(String id) { return registro.ler(id); }
        @JavascriptInterface public boolean regGravar(String id, String json) { return registro.gravar(id, json); }
        @JavascriptInterface public boolean regApagar(String id) { return registro.apagar(id); }
        @JavascriptInterface public boolean regBaralho(String id, String baralho) { return registro.baralho(id, baralho); }
        @JavascriptInterface public boolean regBaralhoVolta(String id, String baralho) { return registro.baralhoVolta(id, baralho); }
        @JavascriptInterface public String naHoraEstado() { return estado(c); }
        @JavascriptInterface public void naHoraCaixas(String json) { caixas(c, json); }
        @JavascriptInterface public void naHoraFim(String json) { fim(c, json, de); }
    }
}
