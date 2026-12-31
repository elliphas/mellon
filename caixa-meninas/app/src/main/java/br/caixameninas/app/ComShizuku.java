package br.caixameninas.app;

import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Process;

import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.lang.reflect.Method;

import rikka.shizuku.Shizuku;

/** Instala um APK já conferido, com o poder do adb, sem a confirmação do Android. O Shizuku aqui não faz mais nada: o comando é fixo, em PlanoFila.comando. */
final class ComShizuku {
    private ComShizuku() { }
    static final String PACOTE = "moe.shizuku.privileged.api";
    static final int PEDIDO = 77;

    static boolean rodando() { try { return Shizuku.pingBinder(); } catch (Throwable t) { return false; } }
    static boolean pronto() { try { return rodando() && !Shizuku.isPreV11() && Shizuku.checkSelfPermission() == PackageManager.PERMISSION_GRANTED; } catch (Throwable t) { return false; } }

    /** pronto, permissao (ligado, falta autorizar), desligado ou ausente. */
    static String estado(Context c) {
        if (pronto()) return "pronto";
        if (rodando()) return "permissao";
        try { c.getPackageManager().getPackageInfo(PACOTE, 0); return "desligado"; } catch (Exception e) { return "ausente"; }
    }
    static void pedir() throws Exception {
        if (!rodando()) throw new Exception("O Shizuku está desligado. Abra o Shizuku e toque em Iniciar.");
        Shizuku.requestPermission(PEDIDO);
    }
    static Intent abrir(Context c) {
        Intent i = c.getPackageManager().getLaunchIntentForPackage(PACOTE);
        return i != null ? i : new Intent(Intent.ACTION_VIEW, Uri.parse("https://play.google.com/store/apps/details?id=" + PACOTE));
    }

    /** Fora da linha principal. Devolve o que o pm disse. Quem chama confere antes o arquivo e, depois, a versão que ficou no aparelho. */
    static String instalar(Context c, File apk) {
        if (!pronto()) return PlanoFila.NAO_COMECOU;
        java.lang.Process p;
        try {
            Method m = Shizuku.class.getDeclaredMethod("newProcess", String[].class, String[].class, String.class);
            m.setAccessible(true);
            p = (java.lang.Process) m.invoke(null, PlanoFila.comando(Process.myUid() / 100000, c.getPackageName(), apk.length()), null, null);
        } catch (Throwable t) { return PlanoFila.NAO_COMECOU; }
        try {
            ByteArrayOutputStream dito = new ByteArrayOutputStream();
            Thread a = ler(p.getInputStream(), dito), b = ler(p.getErrorStream(), dito);
            Thread manda = new Thread(() -> {
                try (InputStream in = new FileInputStream(apk); OutputStream out = p.getOutputStream()) {
                    byte[] x = new byte[65536];
                    int n;
                    while ((n = in.read(x)) > 0) out.write(x, 0, n);
                } catch (Exception e) { /* o pm fechou antes: o motivo vem na saída dele */ }
            });
            manda.start();
            long fim = System.currentTimeMillis() + 300_000;
            for (Thread t : new Thread[]{a, b}) t.join(Math.max(1, fim - System.currentTimeMillis()));
            if (a.isAlive() || b.isAlive()) return PlanoFila.DEMOROU;
            synchronized (dito) { return dito.toString("UTF-8").trim(); }
        } catch (Throwable t) { return ""; } finally { try { p.destroy(); } catch (Throwable t) { /* já acabou */ } }
    }
    private static Thread ler(InputStream de, ByteArrayOutputStream para) {
        Thread t = new Thread(() -> {
            try (InputStream in = de) {
                byte[] x = new byte[4096];
                int n;
                while ((n = in.read(x)) > 0) synchronized (para) { if (para.size() < 20_000) para.write(x, 0, n); }
            } catch (Exception e) { /* o processo acabou */ }
        });
        t.start();
        return t;
    }
}
