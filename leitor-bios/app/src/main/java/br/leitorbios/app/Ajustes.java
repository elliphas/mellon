package br.leitorbios.app;

import android.content.Context;
import android.content.SharedPreferences;

import java.io.IOException;
import java.io.InputStream;
import java.nio.charset.StandardCharsets;

/** Escolhas guardadas e peças que todas as telas usam. */
final class Ajustes {
    static final String[] BRILHOS = {"Automático", "Um pouco mais escuro", "Bem mais escuro", "Mais claro"};
    private static final float[] PONTOS = {0, -1, -2, 1};
    private static Dicionario dic;

    static SharedPreferences prefs(Context c) { return c.getSharedPreferences("leitor", Context.MODE_PRIVATE); }
    static int brilho(Context c) { return prefs(c).getInt("brilho", 1); }
    static float pontos(Context c) { return PONTOS[brilho(c)]; }

    static String arquivo(Context c, String nome) {
        try (InputStream i = c.getAssets().open(nome)) { return new String(Guardar.tudo(i), StandardCharsets.UTF_8); }
        catch (IOException e) { return ""; }
    }
    static synchronized Dicionario dicionario(Context c) {
        if (dic == null) dic = new Dicionario(arquivo(c, "dicionario.txt"));
        return dic;
    }
    static Frases frases(Context c) {
        Frases f = new Frases(dicionario(c));
        f.traduzir = prefs(c).getBoolean("traduzir", true);
        return f;
    }
    static String versao(Context c) {
        try { return c.getPackageManager().getPackageInfo(c.getPackageName(), 0).versionName; } catch (Exception e) { return "?"; }
    }
}
