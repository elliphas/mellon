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
    static final String ACAO_RESULTADO = "br.caixameninas.app.ATUALIZACAO";
    /** Para o resultado da instalação chegar à página aberta. */
    static volatile MainActivity telaAberta;
    private final MainActivity tela;
    /** Pasta do app no repositório, pacote no Android, e se é a cópia de uma versão anterior. */
    final String id, pacote;
    final boolean antiga;

    /** Respostas para a tela (sempre na linha principal). */
    interface Ouvinte {
        void verificada(Atualizar de, JSONObject j, String erro);
        void progresso(Atualizar de, int pct);
        void baixada(Atualizar de, boolean ok, String erro);
        /** tipo: feita, perguntar, permissao, cancelada, prazo (o Android ainda não disse nada) ou erro. id é a pasta do app. */
        void resultado(String id, boolean antiga, String tipo, String erro);
    }
    static volatile Ouvinte ouvinte;
    private static void naTela(Runnable r) { new android.os.Handler(android.os.Looper.getMainLooper()).post(r); }
    private JSONObject ultima;
    private volatile boolean baixando = false;

    Atualizar(MainActivity tela, String id, String pacote) { this(tela, id, pacote, false); }
    private Atualizar(MainActivity tela, String id, String pacote, boolean antiga) { this.tela = tela; this.id = id; this.pacote = pacote; this.antiga = antiga; telaAberta = tela; }

    /** Uma versão anterior, tirada de um commit antigo do repositório. */
    static Atualizar antiga(MainActivity tela, String id, String pacote, String commit) throws Exception {
        if (!commit.matches("[a-f0-9]{40}")) throw new Exception("Versão desconhecida.");
        Atualizar a = new Atualizar(tela, id, pacote, true);
        String base = Apps.raw(tela, id, commit) + "downloads/" + id, t = Apps.texto(base + ".json", 600);
        if (t == null) throw new Exception("Essa versão não está mais no repositório.");
        JSONObject j = new JSONObject(t);
        j.put("apk", base + ".apk"); // o endereço que estiver no json antigo pode levar para a versão nova
        a.ultima = j;
        return a;
    }
    boolean temArquivo() { return ultima != null && arquivoApk().exists() && ultima.optInt("versionCode") == prefs().getInt("baixada", 0); }

    private static SharedPreferences prefs(Context c, String id, boolean antiga) { return c.getSharedPreferences(id.equals(Apps.MEU) && !antiga ? "atualizar" : "atualizar_" + id + (antiga ? "_antiga" : ""), Context.MODE_PRIVATE); }
    private SharedPreferences prefs() { return prefs(tela, id, antiga); }
    private String jsonPadrao() throws Exception { return Apps.raw(tela, id, Apps.principal(tela, id)) + "downloads/" + id + ".json"; }
    /** O caminho que o próprio json mandou usar. Vale só para o repositório em que foi lido: se o cadastro mudou, volta ao de fábrica. */
    private String enderecoJson() throws Exception { String p = jsonPadrao(); return p.equals(prefs().getString("json_de", Apps.RAW + Cadastro.ORIGEM + "/main/downloads/" + id + ".json")) ? prefs().getString("json", p) : p; }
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
            if (u.equals(jsonPadrao())) throw e;
            JSONObject j = lerJsonDe(jsonPadrao());
            if (!https(j.optString("proximo", ""))) prefs().edit().remove("json").apply();
            return j;
        }
    }
    private JSONObject lerJsonDe(String u) throws Exception {
        JSONObject j = new JSONObject(new String(ler(u + (u.contains("?") ? "&" : "?") + "t=" + System.currentTimeMillis(), 200_000), "UTF-8"));
        String prox = j.optString("proximo", "");
        if (https(prox) && !prox.equals(u)) prefs().edit().putString("json", prox).putString("json_de", jsonPadrao()).apply();
        j.put("_de", u);
        return j;
    }
    private String enderecoApk(JSONObject j) throws Exception {
        String a = j.optString("apk", "");
        if (https(a)) return a;
        String u = j.has("_de") ? j.getString("_de") : enderecoJson(); // ao lado do json que respondeu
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
        new Thread(() -> {
            try {
                if (peloShizuku()) return;
                if (podeInstalar()) { instalarAgora(false, x -> { }); return; }
                pedirPermissao();
                naTela(() -> { if (ouvinte != null) ouvinte.resultado(id, antiga, "permissao", ""); });
            } catch (Exception e) {
                String m = msg(e);
                naTela(() -> { if (ouvinte != null) ouvinte.resultado(id, antiga, "erro", m); });
            }
        }).start();
    }

    /** Atualizar um app já instalado, com o Shizuku pronto: sem a janela do Android. Falso para seguir pelo caminho comum. */
    private boolean peloShizuku() throws Exception {
        if (antiga || ultima == null || versaoInstalada() == 0 || !ComShizuku.pronto()) return false;
        conferir(ultima);
        if (!semConfirmacao(ultima)) return false;
        int nova = ultima.optInt("versionCode");
        marcar(nova);
        String s = ComShizuku.instalar(tela.getApplicationContext(), arquivoApk());
        if (versaoInstalada() >= nova) {
            limpar();
            naTela(() -> { if (ouvinte != null) ouvinte.resultado(id, false, "feita", ""); });
            return true;
        }
        prefs().edit().remove("instalando").commit();
        if (PlanoFila.caiParaAndroid(s)) return false;
        throw new Exception(PlanoFila.motivo(s));
    }
    /** commit, e não apply: o Android encerra este app no meio da própria atualização. */
    private void marcar(int codigo) { prefs().edit().putInt("instalando", codigo).remove("falha").commit(); }

    /** O outro caminho: abre o arquivo já baixado na tela de instalação do próprio sistema. */
    Intent noSistema() throws Exception {
        File apk = arquivoApk();
        int guardada = prefs().getInt("baixada", 0);
        if (!apk.exists() || guardada == 0) throw new Exception("O arquivo não está mais guardado. Toque em Tentar de novo, que eu baixo outra vez.");
        if (!mesmaAssinatura(apk)) { limpar(); throw new Exception("O arquivo não tem a assinatura do app instalado. Não abri."); }
        soltar(tela.getPackageManager().getPackageInstaller());
        marcar(guardada);
        prefs().edit().putString("falha", "a tela de instalação do sistema abriu, mas a versão não mudou").commit();
        return new Intent(Intent.ACTION_VIEW).setDataAndType(ApkBaixado.endereco(tela, id, antiga), ApkBaixado.TIPO).addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
    }
    /** Pedido que ficou parado no Android (a janela fechou sem resposta) não pode atrapalhar o próximo. */
    private void soltar(PackageInstaller pi) {
        vigiada = 0;
        confirmacao = null;
        for (PackageInstaller.SessionInfo x : pi.getMySessions()) if (pacote.equals(x.getAppPackageName())) try { pi.abandonSession(x.getSessionId()); } catch (Exception e) { /* já acabou */ }
    }

    // ---------------------------------------------------------------- o Android pode não responder: este relógio garante que a pessoa saiba
    private static volatile int vigiada;
    private static volatile boolean perguntou, saiu;
    private static int foco, total;
    /** A janela do Android que ainda não pôde abrir, porque este app não estava na frente. */
    private static volatile Intent confirmacao;
    private static void vigiar(int sessao, int daFila, String id, boolean antiga) {
        vigiada = sessao;
        perguntou = saiu = false;
        naTela(() -> { foco = total = 0; passo(sessao, daFila, id, antiga); });
    }
    private static void passo(int sessao, int daFila, String id, boolean antiga) {
        if (vigiada != sessao) return;
        MainActivity t = telaAberta;
        boolean aqui = t != null && t.naFrente && t.hasWindowFocus();
        total++;
        foco = aqui ? foco + 1 : 0;
        if (perguntou && !aqui) saiu = true;
        String m = PlanoFila.vigia(perguntou, saiu, foco, total);
        if (!m.isEmpty()) { responder(daFila, id, antiga, "prazo", m); return; } // o resultado que ainda chegar é falado
        new android.os.Handler(android.os.Looper.getMainLooper()).postDelayed(() -> passo(sessao, daFila, id, antiga), 1000);
    }
    /** Ao voltar para este app: abre a janela do Android que esperava. */
    static void abrirConfirmacao(MainActivity t) {
        Intent i = confirmacao;
        if (i == null) return;
        confirmacao = null;
        saiu = false;
        foco = total = 0;
        try { t.startActivity(i); } catch (Exception e) { /* o relógio diz que ela não abriu */ }
    }

    /** Entrega o arquivo ao instalador do Android. O número da sessão sai antes da entrega; a resposta chega em Resultado. */
    void instalarAgora(boolean daFila, java.util.function.IntConsumer comSessao) throws Exception {
        PackageInstaller.Session s = null;
        try {
            File apk = arquivoApk();
            if (!apk.exists()) throw new Exception("o arquivo da atualização sumiu. Vou baixar de novo.");
            if (!mesmaAssinatura(apk)) { apk.delete(); throw new Exception("o arquivo não tem a assinatura do app instalado. Não instalei."); }
            PackageInstaller pi = tela.getPackageManager().getPackageInstaller();
            soltar(pi);
            PackageInstaller.SessionParams p = new PackageInstaller.SessionParams(PackageInstaller.SessionParams.MODE_FULL_INSTALL);
            p.setAppPackageName(pacote);
            p.setSize(apk.length());
            // para este app, a janela do Android sempre aparece: sem ela, ele só sumiria da tela, sem ninguém saber se atualizou
            if (Build.VERSION.SDK_INT >= 31) p.setRequireUserAction(pacote.equals(tela.getPackageName()) ? PackageInstaller.SessionParams.USER_ACTION_REQUIRED : PackageInstaller.SessionParams.USER_ACTION_NOT_REQUIRED);
            int sessao = pi.createSession(p);
            s = pi.openSession(sessao);
            try (InputStream in = new FileInputStream(apk); OutputStream out = s.openWrite("base.apk", 0, apk.length())) {
                byte[] b = new byte[65536];
                int n;
                while ((n = in.read(b)) > 0) out.write(b, 0, n);
                s.fsync(out);
            }
            marcar(prefs().getInt("baixada", 0));
            comSessao.accept(sessao);
            Intent i = new Intent(tela, Resultado.class).setAction(ACAO_RESULTADO).putExtra("app", id).putExtra("antiga", antiga).putExtra("fila", daFila ? sessao : -1).putExtra("sessao", sessao);
            int flags = PendingIntent.FLAG_UPDATE_CURRENT | (Build.VERSION.SDK_INT >= 31 ? PendingIntent.FLAG_MUTABLE : 0);
            PendingIntent pend = PendingIntent.getBroadcast(tela, sessao, i, flags);
            vigiar(sessao, daFila ? sessao : -1, id, antiga);
            s.commit(pend.getIntentSender());
            s.close();
        } catch (Exception e) {
            vigiada = 0;
            prefs().edit().remove("instalando").apply();
            if (s != null) try { s.abandon(); } catch (Exception x) { /* nada */ }
            throw e;
        }
    }

    /** Ao abrir: conta uma vez o que houve com a atualização deste app, que fecha no meio dela. Nulo se não há o que contar. */
    JSONObject aoAbrir() {
        SharedPreferences pr = prefs();
        int esperando = pr.getInt("instalando", 0);
        if (esperando == 0 || vigiada != 0 || Fila.rodando()) return null; // só girou a tela: ainda está instalando
        boolean foi = versaoInstalada() >= esperando;
        String nome = "", falha = pr.getString("falha", "");
        try { nome = tela.getPackageManager().getPackageInfo(pacote, 0).versionName; } catch (Exception e) { /* nada */ }
        pr.edit().remove("instalando").remove("falha").apply();
        if (foi) limpar();
        return MainActivity.obj("foi", foi, "versao", nome, "motivo", foi ? "" : falha.isEmpty() ? "este app fechou antes de o Android dizer o resultado" : falha);
    }

    /** Resposta do PackageInstaller: pedir confirmação na primeira vez, ou contar o erro à página. */
    public static class Resultado extends BroadcastReceiver {
        @Override public void onReceive(Context c, Intent i) {
            int st = i.getIntExtra(PackageInstaller.EXTRA_STATUS, PackageInstaller.STATUS_FAILURE);
            MainActivity t = telaAberta;
            String id = i.getStringExtra("app") == null ? Apps.MEU : i.getStringExtra("app");
            boolean antiga = i.getBooleanExtra("antiga", false);
            int daFila = i.getIntExtra("fila", -1), sessao = i.getIntExtra("sessao", 0);
            if (st != PackageInstaller.STATUS_SUCCESS && vigiada != sessao) { // pedido velho, largado por um novo; ou este app fechou e reabriu no meio
                if (st != PackageInstaller.STATUS_PENDING_USER_ACTION && vigiada == 0 && t == null) prefs(c, id, antiga).edit().putString("falha", Motivo.instalar(st, i.getStringExtra(PackageInstaller.EXTRA_STATUS_MESSAGE))).apply();
                return;
            }
            if (st == PackageInstaller.STATUS_PENDING_USER_ACTION) {
                Intent confirmar = Build.VERSION.SDK_INT >= 33 ? i.getParcelableExtra(Intent.EXTRA_INTENT, Intent.class) : i.getParcelableExtra(Intent.EXTRA_INTENT);
                if (confirmar == null) { vigiada = 0; responder(daFila, id, antiga, "erro", "o Android pediu a confirmação, mas não mandou a janela dela"); return; }
                foco = total = 0;
                saiu = false;
                perguntou = true;
                confirmacao = confirmar;
                responder(daFila, id, antiga, "perguntar", "");
                // fora da frente, o Android 14 e 15 barram a janela calados, sem erro: ela espera a volta
                if (t != null && t.naFrente) abrirConfirmacao(t);
                else avisar(c, 8, c.getString(R.string.app_name) + ": falta confirmar a instalação", "Toque para abrir a confirmação do Android.");
                return;
            }
            if (vigiada == sessao) vigiada = 0;
            confirmacao = null;
            if (st == PackageInstaller.STATUS_SUCCESS) {
                SharedPreferences.Editor e = prefs(c, id, antiga).edit().remove("baixada");
                if (!id.equals(Apps.MEU)) e.remove("instalando"); // o deste app fica: é ele que faz a versão nova contar que entrou
                e.apply();
                new File(new File(antiga ? c.getFilesDir() : c.getCacheDir(), "atualizacao"), id + ".apk").delete();
                responder(daFila, id, antiga, "feita", "");
            } else {
                String m = i.getStringExtra(PackageInstaller.EXTRA_STATUS_MESSAGE);
                prefs(c, id, antiga).edit().remove("instalando").apply();
                responder(daFila, id, antiga, st == PackageInstaller.STATUS_FAILURE_ABORTED ? "cancelada" : "erro", Motivo.instalar(st, m));
            }
        }
    }

    private static void responder(int daFila, String id, boolean antiga, String tipo, String erro) {
        if (daFila >= 0) Fila.recebeu(daFila, tipo, erro);
        else naTela(() -> { if (ouvinte != null) ouvinte.resultado(id, antiga, tipo, erro); });
    }

    private static void avisar(Context c, int numero, String titulo, String texto) {
        try {
            android.app.NotificationManager nm = (android.app.NotificationManager) c.getSystemService(Context.NOTIFICATION_SERVICE);
            if (nm == null) return;
            nm.createNotificationChannel(new android.app.NotificationChannel("atualizacao", "Atualizações", android.app.NotificationManager.IMPORTANCE_DEFAULT));
            Intent abrir = new Intent(c, MainActivity.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            PendingIntent pi = PendingIntent.getActivity(c, 0, abrir, PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
            nm.notify(numero, new android.app.Notification.Builder(c, "atualizacao").setSmallIcon(android.R.drawable.stat_sys_download_done)
                    .setContentTitle(titulo).setContentText(texto).setContentIntent(pi).setAutoCancel(true).build());
        } catch (Exception e) { /* sem permissão de notificação: o app avisa ao abrir */ }
    }

    /** Depois de atualizar o app fecha; a notificação chama de volta. */
    public static class Instalado extends BroadcastReceiver {
        @Override public void onReceive(Context c, Intent i) {
            if (!Intent.ACTION_MY_PACKAGE_REPLACED.equals(i.getAction())) return;
            String nome = "";
            try { nome = c.getPackageManager().getPackageInfo(c.getPackageName(), 0).versionName; } catch (Exception e) { /* nada */ }
            avisar(c, 7, c.getString(R.string.app_name) + ": versão nova instalada", "Agora na versão " + nome + ". Toque para abrir.");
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
