package br.somaparte.app;

import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.net.Uri;

import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.lang.reflect.InvocationTargetException;
import java.lang.reflect.Method;
import java.util.concurrent.TimeUnit;

import rikka.shizuku.Shizuku;

/** O Shizuku, oficial ou uma variante como o Shizuku-Next: usam o mesmo pacote e a mesma conversa. */
final class Shell {
    private Shell() {}
    static final String SHIZUKU = "moe.shizuku.privileged.api";
    static final int PEDIDO = 41;

    static boolean instalado(Context c, String pacote) { try { c.getPackageManager().getPackageInfo(pacote, 0); return true; } catch (Exception e) { return false; } }
    static boolean rodando() { try { return Shizuku.pingBinder(); } catch (Throwable t) { return false; } }
    static boolean pronto() {
        try { return rodando() && !Shizuku.isPreV11() && Shizuku.checkSelfPermission() == PackageManager.PERMISSION_GRANTED; } catch (Throwable t) { return false; }
    }
    static String estado(Context c) { return pronto() ? "pronto" : rodando() ? "ligado, falta a permissão" : instalado(c, SHIZUKU) ? "desligado" : "não instalado"; }
    /** Vazio se dá para usar; senão o que fazer. */
    static String falta(Context c) {
        if (pronto()) return "";
        if (rodando()) return "falta dar a permissão do Shizuku a este app. Toque em Shizuku, na tela inicial do app";
        return instalado(c, SHIZUKU) ? "o Shizuku está desligado. Abra o Shizuku, toque em Iniciar e volte aqui" : "não achei o Shizuku neste celular. Ele é quem dá o poder de separar o som";
    }
    static void pedir() { try { Shizuku.requestPermission(PEDIDO); } catch (Throwable t) { /* a tela mostra o estado */ } }
    static boolean abrir(Context c) {
        Intent i = c.getPackageManager().getLaunchIntentForPackage(SHIZUKU);
        if (i == null) i = new Intent(Intent.ACTION_VIEW, Uri.parse("https://shizuku.rikka.app/pt/download/"));
        try { c.startActivity(i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)); return true; } catch (Exception e) { return false; }
    }

    static Process processo(String comando) throws Exception {
        Method m = Shizuku.class.getDeclaredMethod("newProcess", String[].class, String[].class, String.class);
        m.setAccessible(true);
        try { return (Process) m.invoke(null, new String[]{"sh", "-c", comando}, null, null); }
        catch (InvocationTargetException e) { throw e.getCause() instanceof Exception ? (Exception) e.getCause() : e; }
    }
    /** Comando curto, fora da linha principal. O erro vem junto da saída. */
    static String rodar(String comando) {
        Process p = null;
        try {
            p = processo("{ " + comando + "\n} 2>&1");
            final Process q = p; final ByteArrayOutputStream b = new ByteArrayOutputStream();
            Thread l = new Thread(() -> {
                try (InputStream in = q.getInputStream()) { byte[] x = new byte[8192]; int n; while ((n = in.read(x)) > 0) synchronized (b) { if (b.size() < 200_000) b.write(x, 0, n); } } catch (Exception e) { /* acabou */ }
            });
            l.start(); l.join(TimeUnit.SECONDS.toMillis(10));
            synchronized (b) { return b.toString("UTF-8").trim(); }
        } catch (Throwable e) { return "falhou: " + e.getMessage(); }
        finally { if (p != null) try { p.destroy(); } catch (Throwable e) { /* já acabou */ } }
    }
    static String aspas(String s) { return "'" + s.replace("'", "'\\''") + "'"; }
}
