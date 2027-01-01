package br.tarotacessivel.app;

import android.content.Context;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;

/**
 * As cópias de Desfazer mudanças da conversa (web/desfazer.js), uma por mudança: desfazer/ID.json e, para baralho, desfazer/ID/ com a pasta dele.
 * É um arquivo, e não o localStorage, porque o localStorage só vai para o disco segundos depois: se o sistema fechar o app no meio,
 * é daqui que a página sabe o que voltar ou refazer. Fica fora da cópia do Google e do zip de segurança.
 */
class Registro {
    private final File raiz;
    private final Baralhos baralhos;

    Registro(Context c, Baralhos b) { raiz = new File(c.getNoBackupFilesDir(), "desfazer"); baralhos = b; }

    private static boolean vale(String id) { return id != null && id.matches("[A-Za-z0-9_-]{1,60}"); }
    private File arquivo(String id) { return new File(raiz, id + ".json"); }

    String listar() {
        JSONArray l = new JSONArray();
        File[] fs = raiz.listFiles();
        if (fs != null) for (File f : fs) if (f.getName().endsWith(".json")) l.put(f.getName().substring(0, f.getName().length() - 5));
        return l.toString();
    }

    String ler(String id) {
        try { return vale(id) && arquivo(id).exists() ? Baralhos.ler(arquivo(id)) : ""; } catch (Exception e) { return ""; }
    }

    /** Ou fica o arquivo novo inteiro, ou o antigo. Só diz que sim depois de estar no disco. */
    boolean gravar(String id, String json) {
        return vale(id) && json != null && (raiz.exists() || raiz.mkdirs()) && gravar(arquivo(id), json);
    }

    static boolean gravar(File f, String texto) {
        File t = new File(f.getPath() + ".tmp");
        try (FileOutputStream o = new FileOutputStream(t)) {
            o.write(texto.getBytes(StandardCharsets.UTF_8));
            o.flush();
            o.getFD().sync();
        } catch (Exception e) { t.delete(); return false; }
        return t.renameTo(f);
    }

    boolean apagar(String id) {
        if (!vale(id)) return false;
        arquivo(id).delete();
        Baralhos.apagarTudo(new File(raiz, id));
        return true;
    }

    /** Guarda a pasta do baralho, com as fotos, antes de mexer nele. */
    boolean baralho(String id, String baralho) {
        File de = baralhos.pasta(baralho);
        if (!vale(id) || de == null || !de.isDirectory()) return false;
        File para = new File(raiz, id), t = new File(raiz, id + ".parcial");
        Baralhos.apagarTudo(t);
        if (copiar(de, t, true) && !para.exists() && t.renameTo(para)) return true;
        Baralhos.apagarTudo(t);
        return para.isDirectory(); // já estava guardada, de uma tentativa que o sistema fechou
    }

    /** Devolve o que falta na pasta do baralho. O que está lá agora não é trocado. */
    boolean baralhoVolta(String id, String baralho) {
        File de = new File(raiz, id), para = baralhos.pasta(baralho);
        if (!vale(id) || para == null || !de.isDirectory() || !copiar(de, para, false)) return false;
        synchronized (baralhos) { // o computador não apaga de novo o que voltou
            try {
                JSONObject a = baralhos.apagados(), fica = new JSONObject();
                java.util.Iterator<String> it = a.keys();
                while (it.hasNext()) { String k = it.next(); if (!k.equals(baralho) && !k.startsWith(baralho + "/")) fica.put(k, a.get(k)); }
                baralhos.gravarApagados(fica.toString());
            } catch (Exception e) { /* a marca sai sozinha em 90 dias */ }
        }
        return true;
    }

    private static boolean copiar(File de, File para, boolean troca) {
        File[] fs = de.listFiles();
        if (fs == null || !(para.isDirectory() || para.mkdirs())) return false;
        for (File f : fs) {
            File d = new File(para, f.getName());
            if (!f.isFile() || f.getName().endsWith(".tmp") || (!troca && d.exists())) continue;
            File t = new File(para, f.getName() + ".tmp");
            try (InputStream in = new FileInputStream(f); OutputStream out = new FileOutputStream(t)) {
                byte[] b = new byte[1 << 16];
                int n;
                while ((n = in.read(b)) > 0) out.write(b, 0, n);
            } catch (Exception e) { t.delete(); return false; }
            if (!t.renameTo(d)) return false;
            d.setLastModified(f.lastModified());
        }
        return true;
    }
}
