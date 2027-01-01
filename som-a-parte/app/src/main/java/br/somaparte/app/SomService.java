package br.somaparte.app;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.BroadcastReceiver;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.content.pm.ServiceInfo;
import android.os.Build;
import android.os.Handler;
import android.os.IBinder;
import android.os.Looper;
import android.service.quicksettings.TileService;
import android.widget.Toast;

import java.io.BufferedReader;
import java.io.InputStreamReader;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;
import java.text.SimpleDateFormat;
import java.util.ArrayDeque;
import java.util.ArrayList;
import java.util.Date;
import java.util.List;
import java.util.Locale;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

import rikka.shizuku.Shizuku;

/** Abre o auxiliar, conversa com ele e mostra a notificação com Desfazer. O estado vive aqui e vale para a tela, o bloco e a notificação. */
public class SomService extends Service {
    interface Ouvinte { void mudou(); void avisar(String t); }

    private static final Handler H = new Handler(Looper.getMainLooper());
    private static final ArrayDeque<String> registro = new ArrayDeque<>();
    /** Tudo abaixo só muda na linha principal. */
    static String codigo = Regras.DESLIGADO, detalhe = "", volumeOutros = "", volumeLeitor = "";
    static Ouvinte tela;
    static Runnable aoSaberQuem;
    static final List<String[]> tocando = new ArrayList<>();
    private static SomService vivo;

    private Process auxiliar;
    private OutputStream fala;
    private int vez;
    private ExecutorService escrita;
    private BroadcastReceiver apps;
    private boolean fim;
    private int pedido;
    private final Shizuku.OnBinderDeadListener caiu = () -> H.post(() -> acabou(Regras.FALHOU, "o Shizuku caiu ou foi desligado", true));

    // ---------------------------------------------------------------- para a tela e o bloco

    static boolean ligado() { return vivo != null && !vivo.fim; }
    static String frase() { return Regras.estado(codigo, detalhe); }
    /** Vazio se começou; senão o motivo. */
    static String ligar(Context c) {
        if (ligado()) return "";
        String f = Shell.falta(c);
        if (f.isEmpty() && !Shell.instalado(c, Regras.SPOTIFY)) f = "o Spotify não está instalado neste celular";
        if (!f.isEmpty()) return f;
        try { c.startForegroundService(new Intent(c, SomService.class).setAction("ligar")); return ""; }
        catch (Exception e) { return "o Android não me deixou começar agora. Abra o app Som à Parte e tente por ele"; }
    }
    static void desfazer() { if (vivo != null) vivo.acabou(Regras.DESLIGADO, "", true); }
    static void mandar(String comando) { if (vivo != null) vivo.escrever(comando); }

    static void anotar(String t) {
        synchronized (registro) {
            registro.add(new SimpleDateFormat("HH:mm:ss", Locale.ROOT).format(new Date()) + " " + t);
            while (registro.size() > 80) registro.poll();
        }
    }
    static String registro() { synchronized (registro) { return registro.isEmpty() ? "vazio" : String.join("\n", registro); } }

    // ---------------------------------------------------------------- vida

    @Override public IBinder onBind(Intent i) { return null; }
    @Override public int onStartCommand(Intent i, int f, int id) {
        String a = i == null ? null : i.getAction();
        vivo = this;
        pedido = id;
        if ("desfazer".equals(a)) {
            if (auxiliar == null && escrita == null) { mostrarSaida(); stopSelf(id); } else acabou(Regras.DESLIGADO, "", true);
            return START_NOT_STICKY;
        }
        if (escrita != null) return START_NOT_STICKY; // já está ligado
        fim = false;
        try {
            if (Build.VERSION.SDK_INT >= 34) startForeground(1, notificacao(), ServiceInfo.FOREGROUND_SERVICE_TYPE_SPECIAL_USE); else startForeground(1, notificacao());
        } catch (Exception e) { acabou(Regras.FALHOU, "o Android não me deixou ficar ligado em segundo plano", false); return START_NOT_STICKY; }
        mudar(Regras.LIGANDO, "");
        escrita = Executors.newSingleThreadExecutor();
        Shizuku.addBinderDeadListener(caiu);
        apps = new BroadcastReceiver() { @Override public void onReceive(Context c, Intent x) { escrever("apps"); } };
        IntentFilter novo = new IntentFilter(Intent.ACTION_PACKAGE_ADDED);
        novo.addDataScheme("package");
        registerReceiver(apps, novo);
        comecar();
        return START_NOT_STICKY;
    }
    private void mostrarSaida() { try { stopForeground(STOP_FOREGROUND_REMOVE); } catch (Exception e) { /* nem chegou a aparecer */ } }

    private void comecar() {
        final int minha = ++vez;
        final String cmd = "export CLASSPATH=" + Shell.aspas(getApplicationInfo().sourceDir) + "; exec app_process /system/bin " + Auxiliar.class.getName() + " " + Regras.SPOTIFY + " 2>&1";
        new Thread(() -> {
            String erro = "o auxiliar parou sozinho";
            Process p = null;
            try {
                p = Shell.processo(cmd);
                final Process q = p; final OutputStream o = p.getOutputStream();
                H.post(() -> { if (minha != vez || fim) { matar(q, o); return; } auxiliar = q; fala = o; H.post(sinal); });
                try (BufferedReader r = new BufferedReader(new InputStreamReader(p.getInputStream(), StandardCharsets.UTF_8))) {
                    for (String l; (l = r.readLine()) != null; ) { final String x = l; H.post(() -> { if (minha == vez && !fim) linha(x); }); }
                }
            } catch (Throwable e) { erro = "não consegui abrir o auxiliar pelo Shizuku: " + Regras.curto("" + e.getMessage()); }
            final String m = erro;
            H.post(() -> { if (minha == vez && !fim) acabou(Regras.FALHOU, m, true); });
        }, "auxiliar").start();
        // app_process que trava antes da primeira palavra
        H.postDelayed(() -> { if (minha == vez && !fim && codigo.equals(Regras.LIGANDO)) acabou(Regras.FALHOU, "o aparelho demorou demais para responder", true); }, 25_000);
    }
    /** Sinal de vida. Sem ele por um minuto, o auxiliar se encerra e o som volta ao normal. */
    private final Runnable sinal = new Runnable() { @Override public void run() { if (fim || auxiliar == null) return; escrever("v"); H.removeCallbacks(this); H.postDelayed(this, 5000); } };

    private void escrever(String t) {
        final OutputStream o = fala;
        if (o == null || escrita == null || escrita.isShutdown()) return;
        escrita.execute(() -> { try { o.write((t + "\n").getBytes(StandardCharsets.UTF_8)); o.flush(); } catch (Exception e) { /* quem lê percebe que acabou */ } });
    }

    private void linha(String l) {
        String[] p = l.split("\\|", -1);
        String a = p.length > 1 ? p[1] : "", b = p.length > 2 ? p[2] : "";
        switch (p[0]) {
            case "estado":
                anotar(l);
                if (a.equals(Regras.FALHOU) || a.equals(Regras.DESLIGADO)) { acabou(a, b, true); return; }
                String antes = codigo;
                mudar(a, b);
                if (a.equals(Regras.LIGADO) && !antes.equals(Regras.LIGACAO)) conferir(); else if (!antes.equals(a)) avisar(frase());
                break;
            case "volume": volumeOutros = a; volumeLeitor = b; if (tela != null) tela.mudou(); break;
            case "toca":
                if (a.equals("fim")) { Runnable r = aoSaberQuem; aoSaberQuem = null; if (r != null) r.run(); } else tocando.add(new String[]{a, b});
                break;
            case "aviso": anotar(a); avisar(Regras.ponto(a)); break;
            default: anotar(l.startsWith("log|") ? l.substring(4) : Regras.curto(l));
        }
    }

    /** Não basta o Android aceitar: um sinal curto do próprio app mostra por onde o som sai de verdade. */
    private void conferir() {
        final int minha = vez;
        Sinal.tocar(tipo -> {
            if (minha != vez || fim || !codigo.equals(Regras.LIGADO)) return;
            anotar("sinal de conferência saiu por: " + (tipo == 0 ? "não sei" : Regras.saida(tipo)));
            if (Regras.caixa(tipo)) acabou(Regras.FALHOU, "o aparelho aceitou a ordem, mas não obedeceu: o som continuou saindo na caixa", true);
            else avisar(frase() + (Regras.celular(tipo) ? "" : " Não consegui conferir sozinho por onde o som sai; confira ouvindo."));
        });
    }

    private static void matar(Process p, OutputStream o) {
        new Thread(() -> {
            try { o.write("sair\n".getBytes()); o.flush(); } catch (Exception e) { /* já foi */ }
            try { Thread.sleep(400); } catch (InterruptedException e) { /* segue */ }
            try { o.close(); } catch (Exception e) { /* já foi */ }
            try { p.destroy(); } catch (Throwable e) { /* já foi */ }
        }).start();
    }
    private void acabou(String cod, String motivo, boolean dizer) {
        if (fim) return;
        fim = true; vez++;
        if (auxiliar != null) matar(auxiliar, fala);
        auxiliar = null; fala = null;
        mudar(cod, motivo);
        anotar(frase());
        if (dizer) avisar(frase());
        H.removeCallbacks(sinal);
        try { Shizuku.removeBinderDeadListener(caiu); } catch (Throwable e) { /* nem foi posto */ }
        if (apps != null) { unregisterReceiver(apps); apps = null; }
        if (escrita != null) { escrita.shutdown(); escrita = null; }
        mostrarSaida();
        stopSelf(pedido);
    }
    @Override public void onDestroy() {
        if (!fim) acabou(Regras.DESLIGADO, "", false);
        if (vivo == this) vivo = null;
        super.onDestroy();
    }

    // ---------------------------------------------------------------- contar para a pessoa

    private void mudar(String c, String d) {
        codigo = c; detalhe = d;
        if (!fim) { NotificationManager n = getSystemService(NotificationManager.class); if (n != null) n.notify(1, notificacao()); }
        try { TileService.requestListeningState(this, new ComponentName(this, Bloco.class)); } catch (Exception e) { /* o bloco não está no painel */ }
        if (tela != null) tela.mudou();
    }
    /** Com a tela aberta, ela fala. Fora dela, um aviso do Android, que o leitor de tela lê. */
    private void avisar(String t) { if (tela != null) tela.avisar(t); else Toast.makeText(getApplicationContext(), t, Toast.LENGTH_LONG).show(); }

    private Notification notificacao() {
        NotificationManager n = getSystemService(NotificationManager.class);
        n.createNotificationChannel(new NotificationChannel("som", "Som separado", NotificationManager.IMPORTANCE_LOW));
        PendingIntent parar = PendingIntent.getService(this, 1, new Intent(this, SomService.class).setAction("desfazer"), PendingIntent.FLAG_IMMUTABLE);
        PendingIntent abrir = PendingIntent.getActivity(this, 2, new Intent(this, MainActivity.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK), PendingIntent.FLAG_IMMUTABLE);
        String t = codigo.equals(Regras.LIGADO) ? "Só o Spotify na caixa" : codigo.equals(Regras.SEM_CAIXA) ? "Esperando a caixa" : codigo.equals(Regras.LIGACAO) ? "Em pausa pela ligação" : "Separando o som";
        Notification.Builder b = new Notification.Builder(this, "som").setSmallIcon(R.drawable.bloco).setContentTitle(t)
                .setContentText(codigo.equals(Regras.LIGADO) ? "TalkBack e o resto ficam no celular." : "Toque em Desfazer para parar.")
                .setContentIntent(abrir).setOngoing(true).setOnlyAlertOnce(true).setShowWhen(false).setCategory(Notification.CATEGORY_SERVICE)
                .addAction(new Notification.Action.Builder(null, "Desfazer", parar).build());
        b.setForegroundServiceBehavior(Notification.FOREGROUND_SERVICE_IMMEDIATE);
        return b.build();
    }
}
