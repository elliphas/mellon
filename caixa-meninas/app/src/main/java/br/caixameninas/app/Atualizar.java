package br.caixameninas.app;

import android.app.PendingIntent;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageInfo;
import android.content.pm.PackageInstaller;
import android.content.pm.PackageManager;
import android.content.pm.Signature;
import android.net.ConnectivityManager;
import android.net.Uri;
import android.os.Build;
import android.provider.Settings;

import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.security.MessageDigest;
import java.util.Arrays;

/**
 * Atualização automática (a mesma do Orfeu e do Lançador). O fluxo do GitHub Actions põe em downloads/ o APK
 * (caixa-meninas.apk) e caixa-meninas.json com versionCode, versionName, tamanho, sha256 e novidades.
 * Serve para este app e para os outros do repositório (Central dos apps); com antiga(...), para uma versão anterior.
 * O pacote e o resumo SHA-256 são conferidos. Se o app já está instalado, a assinatura tem de ser a mesma dele.
 */
class Atualizar {
    private static final String BASE = "https://raw.githubusercontent.com/elliphas/mellon/main/downloads/";
    static final String ACAO_RESULTADO = "br.caixameninas.app.ATUALIZACAO";
    /** Para o resultado da instalação chegar à página aberta. */
    static volatile MainActivity telaAberta;
    private final MainActivity tela;
    /** Pasta do app no repositório, pacote no Android, e se é a cópia de uma versão anterior. */
    final String id, pacote;
    final boolean antiga;
    private final String jsonPadrao;

    /** Respostas para a tela (sempre na linha principal). */
    interface Ouvinte {
        void verificada(Atualizar de, JSONObject j, String erro);
        void progresso(Atualizar de, int pct);
        void baixada(Atualizar de, boolean ok, String erro);
        /** tipo: feita, perguntar, permissao, cancelada ou erro. id é a pasta do app. */
        void resultado(String id, String tipo, String erro);
    }
    static volatile Ouvinte ouvinte;
    private static void naTela(Runnable r) { new android.os.Handler(android.os.Looper.getMainLooper()).post(r); }
    private JSONObject ultima;
    private volatile boolean baixando = false;

    Atualizar(MainActivity tela, String id, String pacote) { this(tela, id, pacote, false); }
    private Atualizar(MainActivity tela, String id, String pacote, boolean antiga) { this.tela = tela; this.id = id; this.pacote = pacote; this.antiga = antiga; jsonPadrao = BASE + id + ".json"; telaAberta = tela; }

    /** Uma versão anterior, tirada de um commit antigo do repositório. */
    static Atualizar antiga(MainActivity tela, String id, String pacote, String commit) throws Exception {
        if (!commit.matches("[a-f0-9]{40}")) throw new Exception("Versão desconhecida.");
        Atualizar a = new Atualizar(tela, id, pacote, true);
        String base = Apps.RAW + commit + "/downloads/" + id, t = Apps.texto(base + ".json", 600);
        if (t == null) throw new Exception("Essa versão não está mais no repositório.");
        JSONObject j = new JSONObject(t);
        j.put("apk", base + ".apk"); // o endereço que estiver no json antigo pode levar para a versão nova
        a.ultima = j;
        return a;
    }
    boolean temArquivo() { return ultima != null && arquivoApk().exists() && ultima.optInt("versionCode") == prefs().getInt("baixada", 0); }

    private static SharedPreferences prefs(Context c, String id, boolean antiga) { return c.getSharedPreferences(id.equals(Apps.MEU) && !antiga ? "atualizar" : "atualizar_" + id + (antiga ? "_antiga" : ""), Context.MODE_PRIVATE); }
    private SharedPreferences prefs() { return prefs(tela, id, antiga); }
    private String enderecoJson() { return prefs().getString("json", jsonPadrao); }
    private static boolean https(String u) { return u != null && u.startsWith("https://") && u.length() < 500; }
    File arquivoApk() {
        // a versão anterior não pode sumir do cache depois de o app ser desinstalado
        File pasta = new File(antiga ? tela.getFilesDir() : tela.getCacheDir(), "atualizacao");
        if (!pasta.exists()) pasta.mkdirs();
        return new File(pasta, id + ".apk");
    }

    /** Lê o json do caminho guardado; se esse caminho novo falhar, tenta o caminho de fábrica (e volta a usá-lo se der certo). */
    private JSONObject lerJson() throws Exception {
        String u = enderecoJson();
        try {
            return lerJsonDe(u);
        } catch (Exception e) {
            if (u.equals(jsonPadrao)) throw e;
            JSONObject j = lerJsonDe(jsonPadrao);
            if (!https(j.optString("proximo", ""))) prefs().edit().remove("json").apply();
            return j;
        }
    }
    private JSONObject lerJsonDe(String u) throws Exception {
        JSONObject j = new JSONObject(new String(ler(u + (u.contains("?") ? "&" : "?") + "t=" + System.currentTimeMillis(), 200_000), "UTF-8"));
        String prox = j.optString("proximo", "");
        if (https(prox) && !prox.equals(u)) prefs().edit().putString("json", prox).apply();
        j.put("_de", u);
        return j;
    }
    private String enderecoApk(JSONObject j) {
        String a = j.optString("apk", "");
        if (https(a)) return a;
        String u = j.optString("_de", enderecoJson()); // ao lado do json que respondeu
        return u.substring(0, u.lastIndexOf('/') + 1) + id + ".apk?v=" + j.optInt("versionCode");
    }

    int versaoInstalada() {
        try {
            PackageInfo p = tela.getPackageManager().getPackageInfo(pacote, 0);
            return Build.VERSION.SDK_INT >= 28 ? (int) p.getLongVersionCode() : p.versionCode;
        } catch (Exception e) { return 0; }
    }

    /** Wi-Fi ou outra rede sem cobrança por dado. */
    boolean redeLivre() {
        try {
            ConnectivityManager cm = (ConnectivityManager) tela.getSystemService(Context.CONNECTIVITY_SERVICE);
            return cm != null && cm.getActiveNetwork() != null && !cm.isActiveNetworkMetered();
        } catch (Exception e) { return false; }
    }

    /** Já instala sem perguntar? (Android 12 ou mais novo e este app foi quem instalou a versão atual) */
    boolean semPerguntar() {
        if (Build.VERSION.SDK_INT < 31) return false;
        try {
            String quem = tela.getPackageManager().getInstallSourceInfo(pacote).getInstallingPackageName();
            return tela.getPackageName().equals(quem);
        } catch (Exception e) { return false; }
    }

    boolean podeInstalar() {
        return Build.VERSION.SDK_INT < 26 || tela.getPackageManager().canRequestPackageInstalls();
    }

    /** O que está publicado agora, com espera. Só fora da linha principal. */
    JSONObject consultar() throws Exception {
        try { return ultima = lerJson(); } catch (Exception e) { throw new Exception(msg(e).replaceAll("\\.$", "")); }
    }

    void verificar() {
        new Thread(() -> {
            try {
                JSONObject j = lerJson();
                j.put("instalada", versaoInstalada());
                j.put("redeLivre", redeLivre());
                j.put("semPerguntar", semPerguntar());
                j.put("podeInstalar", podeInstalar());
                // um APK já baixado e conferido desta mesma versão?
                File apk = arquivoApk();
                j.put("baixada", apk.exists() && j.optInt("versionCode") == prefs().getInt("baixada", 0));
                ultima = j;
                naTela(() -> { if (ouvinte != null) ouvinte.verificada(this, j, ""); });
            } catch (Exception e) {
                String m = msg(e);
                naTela(() -> { if (ouvinte != null) ouvinte.verificada(this, null, m); });
            }
        }).start();
    }

    boolean ocupado() { return baixando; }

    void baixar() {
        if (baixando) return;
        baixando = true;
        new Thread(() -> {
            try {
                if (ultima == null) {
                    ultima = lerJson();
                }
                obter(ultima, null);
                naTela(() -> { if (ouvinte != null) ouvinte.baixada(this, true, ""); });
            } catch (Exception e) {
                String m = msg(e);
                naTela(() -> { if (ouvinte != null) ouvinte.baixada(this, false, m); });
            } finally {
                baixando = false;
            }
        }).start();
    }

    /** Baixa e confere a versão de j, com espera. Se ela já está baixada e conferida, não baixa de novo. parar pode ser nulo. */
    void obter(JSONObject j, java.util.function.BooleanSupplier parar) throws Exception {
        int codigo = j.optInt("versionCode");
        File apk = arquivoApk();
        if (apk.exists() && codigo == prefs().getInt("baixada", 0)) return;
        prefs().edit().remove("baixada").apply();
        File parcial = new File(apk.getPath() + ".parte");
        baixarArquivo(enderecoApk(j), parcial, j.optLong("tamanho", 0), parar);
        String esperado = j.optString("sha256", "");
        if (!esperado.isEmpty() && !esperado.equalsIgnoreCase(sha256(parcial))) { parcial.delete(); throw new Exception("o arquivo baixado veio diferente do esperado. Tento de novo depois."); }
        if (!mesmaAssinatura(parcial)) { parcial.delete(); throw new Exception("o arquivo não tem a assinatura do app instalado. Não instalei."); }
        apk.delete();
        if (!parcial.renameTo(apk)) throw new Exception("não consegui guardar o arquivo baixado.");
        prefs().edit().putInt("baixada", codigo).putString("baixadaNome", j.optString("versionName"))
                .putString("novidades", j.optString("novidades", "")).apply();
    }

    /** Antes de instalar pela fila: pacote, assinatura e versão, lidos do próprio arquivo. */
    @SuppressWarnings("deprecation")
    void conferir(JSONObject j) throws Exception {
        File apk = arquivoApk();
        PackageInfo p = tela.getPackageManager().getPackageArchiveInfo(apk.getPath(), 0);
        String m = p == null ? "o arquivo baixado não é um app válido" : !mesmaAssinatura(apk) ? "o arquivo não tem a assinatura do app instalado. Não instalei"
                : PlanoFila.versao(j.optInt("versionCode"), Build.VERSION.SDK_INT >= 28 ? p.getLongVersionCode() : p.versionCode, versaoInstalada());
        if (m.isEmpty()) return;
        limpar();
        throw new Exception(m);
    }
    /** Sem a pergunta do Android, a conferência é mais dura: o resumo do arquivo tem de existir e bater, e app novo tem de ter a assinatura deste app. */
    boolean semConfirmacao(JSONObject j) {
        try { return j.optString("sha256").equalsIgnoreCase(sha256(arquivoApk())) && mesmaAssinatura(arquivoApk(), versaoInstalada() == 0 ? tela.getPackageName() : pacote); }
        catch (Exception e) { return false; }
    }
    void limpar() { prefs().edit().remove("instalando").remove("baixada").apply(); arquivoApk().delete(); }

    /** Abre o ajuste "Permitir desta fonte" do Android para este app. */
    void pedirPermissao() {
        tela.runOnUiThread(() -> {
            try { tela.startActivity(new Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES, Uri.parse("package:" + tela.getPackageName()))); }
            catch (Exception e) { /* nada */ }
        });
    }

    void instalar() {
        if (!podeInstalar()) {
            pedirPermissao();
            naTela(() -> { if (ouvinte != null) ouvinte.resultado(id, "permissao", ""); });
            return;
        }
        new Thread(() -> {
            try { instalarAgora(false, x -> { }); } catch (Exception e) {
                String m = msg(e);
                naTela(() -> { if (ouvinte != null) ouvinte.resultado(id, "erro", m); });
            }
        }).start();
    }

    /** Entrega o arquivo ao instalador do Android. O número da sessão sai antes da entrega; a resposta chega em Resultado. */
    void instalarAgora(boolean daFila, java.util.function.IntConsumer comSessao) throws Exception {
        PackageInstaller.Session s = null;
        try {
            File apk = arquivoApk();
            if (!apk.exists()) throw new Exception("o arquivo da atualização sumiu. Vou baixar de novo.");
            if (!mesmaAssinatura(apk)) { apk.delete(); throw new Exception("o arquivo não tem a assinatura do app instalado. Não instalei."); }
            PackageInstaller pi = tela.getPackageManager().getPackageInstaller();
            PackageInstaller.SessionParams p = new PackageInstaller.SessionParams(PackageInstaller.SessionParams.MODE_FULL_INSTALL);
            p.setAppPackageName(pacote);
            p.setSize(apk.length());
            if (Build.VERSION.SDK_INT >= 31) p.setRequireUserAction(PackageInstaller.SessionParams.USER_ACTION_NOT_REQUIRED);
            int sessao = pi.createSession(p);
            s = pi.openSession(sessao);
            try (InputStream in = new FileInputStream(apk); OutputStream out = s.openWrite("base.apk", 0, apk.length())) {
                byte[] b = new byte[65536];
                int n;
                while ((n = in.read(b)) > 0) out.write(b, 0, n);
                s.fsync(out);
            }
            prefs().edit().putInt("instalando", prefs().getInt("baixada", 0)).apply();
            comSessao.accept(sessao);
            Intent i = new Intent(tela, Resultado.class).setAction(ACAO_RESULTADO).putExtra("app", id).putExtra("antiga", antiga).putExtra("fila", daFila ? sessao : -1);
            int flags = PendingIntent.FLAG_UPDATE_CURRENT | (Build.VERSION.SDK_INT >= 31 ? PendingIntent.FLAG_MUTABLE : 0);
            PendingIntent pend = PendingIntent.getBroadcast(tela, sessao, i, flags);
            s.commit(pend.getIntentSender());
            s.close();
        } catch (Exception e) {
            if (s != null) try { s.abandon(); } catch (Exception x) { /* nada */ }
            throw e;
        }
    }

    /** Ao abrir: se a versão que estava sendo instalada é a de agora, avisa a página uma vez e limpa o arquivo. */
    String acabouDeAtualizar() {
        SharedPreferences pr = prefs();
        int esperando = pr.getInt("instalando", 0);
        if (esperando == 0 || versaoInstalada() < esperando) return "";
        String r = "";
        try { r = new JSONObject().put("versao", pr.getString("baixadaNome", "")).put("novidades", pr.getString("novidades", "")).toString(); }
        catch (Exception e) { /* nada */ }
        pr.edit().remove("instalando").remove("baixada").apply();
        arquivoApk().delete();
        return r;
    }

    /** Resposta do PackageInstaller: pedir confirmação na primeira vez, ou contar o erro à página. */
    public static class Resultado extends BroadcastReceiver {
        @Override public void onReceive(Context c, Intent i) {
            int st = i.getIntExtra(PackageInstaller.EXTRA_STATUS, PackageInstaller.STATUS_FAILURE);
            MainActivity t = telaAberta;
            String id = i.getStringExtra("app") == null ? Apps.MEU : i.getStringExtra("app");
            boolean antiga = i.getBooleanExtra("antiga", false);
            int daFila = i.getIntExtra("fila", -1);
            if (st == PackageInstaller.STATUS_PENDING_USER_ACTION) {
                Intent confirmar = Build.VERSION.SDK_INT >= 33 ? i.getParcelableExtra(Intent.EXTRA_INTENT, Intent.class) : i.getParcelableExtra(Intent.EXTRA_INTENT);
                if (confirmar != null) {
                    confirmar.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                    try { (t != null ? t : c).startActivity(confirmar); } catch (Exception e) { /* nada */ }
                }
                responder(daFila, id, "perguntar", "");
            } else if (st == PackageInstaller.STATUS_SUCCESS) {
                prefs(c, id, antiga).edit().remove("instalando").remove("baixada").apply();
                new File(new File(antiga ? c.getFilesDir() : c.getCacheDir(), "atualizacao"), id + ".apk").delete();
                responder(daFila, id, "feita", "");
            } else {
                prefs(c, id, antiga).edit().remove("instalando").apply();
                String m = i.getStringExtra(PackageInstaller.EXTRA_STATUS_MESSAGE);
                String tipo = st == PackageInstaller.STATUS_FAILURE_ABORTED ? "cancelada" : "erro";
                String mm = Motivo.instalar(st, m);
                responder(daFila, id, tipo, mm);
            }
        }
    }

    private static void responder(int daFila, String id, String tipo, String erro) {
        if (daFila >= 0) Fila.recebeu(daFila, tipo, erro);
        else naTela(() -> { if (ouvinte != null) ouvinte.resultado(id, tipo, erro); });
    }

    /** Depois de atualizar o app fecha; a notificação chama de volta. */
    public static class Instalado extends BroadcastReceiver {
        @Override public void onReceive(Context c, Intent i) {
            if (!Intent.ACTION_MY_PACKAGE_REPLACED.equals(i.getAction())) return;
            try {
                android.app.NotificationManager nm = (android.app.NotificationManager) c.getSystemService(Context.NOTIFICATION_SERVICE);
                if (nm == null) return;
                if (Build.VERSION.SDK_INT >= 26) nm.createNotificationChannel(new android.app.NotificationChannel("atualizacao", "Atualizações", android.app.NotificationManager.IMPORTANCE_DEFAULT));
                String nome = "";
                try { nome = c.getPackageManager().getPackageInfo(c.getPackageName(), 0).versionName; } catch (Exception e) { /* nada */ }
                Intent abrir = new Intent(c, MainActivity.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                PendingIntent pi = PendingIntent.getActivity(c, 0, abrir, PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
                android.app.Notification.Builder b = Build.VERSION.SDK_INT >= 26 ? new android.app.Notification.Builder(c, "atualizacao") : new android.app.Notification.Builder(c);
                b.setSmallIcon(android.R.drawable.stat_sys_download_done)
                        .setContentTitle(c.getString(R.string.app_name) + ": versão nova instalada")
                        .setContentText("Agora na versão " + nome + ". Toque para abrir.")
                        .setContentIntent(pi).setAutoCancel(true);
                nm.notify(7, b.build());
            } catch (Exception e) { /* sem permissão de notificação: o app avisa ao abrir */ }
        }
    }

    static String msg(Exception e) {
        String m = e.getMessage();
        if (e instanceof java.net.UnknownHostException) return "sem internet.";
        if (e instanceof java.net.SocketTimeoutException) return "a internet demorou demais.";
        return m == null || m.isEmpty() ? e.getClass().getSimpleName() : m;
    }

    private HttpURLConnection abrir(String url) throws Exception {
        HttpURLConnection c = (HttpURLConnection) new URL(url).openConnection();
        c.setConnectTimeout(15000);
        c.setReadTimeout(30000);
        c.setUseCaches(false);
        c.setRequestProperty("Cache-Control", "no-cache");
        c.setInstanceFollowRedirects(true);
        int r = c.getResponseCode();
        if (r == 404) throw new Exception("ainda não há informação de versão no site.");
        if (r != 200) throw new Exception("o site respondeu " + r + ".");
        return c;
    }

    private byte[] ler(String url, int max) throws Exception {
        HttpURLConnection c = abrir(url);
        try (InputStream in = c.getInputStream()) {
            ByteArrayOutputStream out = new ByteArrayOutputStream();
            byte[] b = new byte[8192];
            int n;
            while ((n = in.read(b)) > 0) { out.write(b, 0, n); if (out.size() > max) throw new Exception("resposta grande demais."); }
            return out.toByteArray();
        } finally { c.disconnect(); }
    }

    private void baixarArquivo(String url, File destino, long tamanhoEsperado, java.util.function.BooleanSupplier parar) throws Exception {
        HttpURLConnection c = abrir(url);
        long total = c.getContentLengthLong();
        if (total <= 0) total = tamanhoEsperado;
        long feito = 0;
        int ultimoPct = -1;
        try (InputStream in = c.getInputStream(); FileOutputStream out = new FileOutputStream(destino)) {
            byte[] b = new byte[65536];
            int n;
            while ((n = in.read(b)) > 0) {
                if (parar != null && parar.getAsBoolean()) throw new Exception("cancelado");
                out.write(b, 0, n);
                feito += n;
                if (total > 0) {
                    int pct = (int) (feito * 100 / total);
                    if (pct / 10 != ultimoPct / 10) { ultimoPct = pct; final int p = pct; naTela(() -> { if (ouvinte != null) ouvinte.progresso(this, p); }); }
                }
            }
        } finally { c.disconnect(); }
        if (tamanhoEsperado > 0 && feito != tamanhoEsperado) throw new Exception("o download parou no meio. Tento de novo depois.");
    }

    private static String sha256(File f) throws Exception {
        MessageDigest md = MessageDigest.getInstance("SHA-256");
        try (InputStream in = new FileInputStream(f)) {
            byte[] b = new byte[65536];
            int n;
            while ((n = in.read(b)) > 0) md.update(b, 0, n);
        }
        StringBuilder s = new StringBuilder();
        for (byte x : md.digest()) s.append(String.format("%02x", x));
        return s.toString();
    }

    private boolean mesmaAssinatura(File apk) { return mesmaAssinatura(apk, pacote); }
    /** O pacote é o esperado, e a assinatura é a do app instalado em comQuem. */
    @SuppressWarnings("deprecation")
    private boolean mesmaAssinatura(File apk, String comQuem) {
        try {
            PackageManager pm = tela.getPackageManager();
            if (comQuem.equals(pacote) && versaoInstalada() == 0) { // app novo no aparelho: não há com quem comparar a assinatura
                PackageInfo a = pm.getPackageArchiveInfo(apk.getPath(), 0);
                return a != null && pacote.equals(a.packageName);
            }
            Signature[] nova, minha;
            if (Build.VERSION.SDK_INT >= 28) {
                PackageInfo a = pm.getPackageArchiveInfo(apk.getPath(), PackageManager.GET_SIGNING_CERTIFICATES);
                PackageInfo b = pm.getPackageInfo(comQuem, PackageManager.GET_SIGNING_CERTIFICATES);
                if (a == null || a.signingInfo == null || !pacote.equals(a.packageName)) return false;
                nova = a.signingInfo.getApkContentsSigners();
                minha = b.signingInfo.getApkContentsSigners();
            } else {
                PackageInfo a = pm.getPackageArchiveInfo(apk.getPath(), PackageManager.GET_SIGNATURES);
                PackageInfo b = pm.getPackageInfo(comQuem, PackageManager.GET_SIGNATURES);
                if (a == null || !pacote.equals(a.packageName)) return false;
                nova = a.signatures;
                minha = b.signatures;
            }
            return nova != null && minha != null && Arrays.equals(nova, minha);
        } catch (Exception e) { return false; }
    }
}
