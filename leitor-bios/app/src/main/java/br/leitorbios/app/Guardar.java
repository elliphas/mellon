package br.leitorbios.app;

import android.content.ClipData;
import android.content.ContentResolver;
import android.content.ContentUris;
import android.content.ContentValues;
import android.content.Context;
import android.content.Intent;
import android.database.Cursor;
import android.graphics.Bitmap;
import android.net.Uri;
import android.os.Environment;
import android.provider.MediaStore;

import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;
import java.text.SimpleDateFormat;
import java.util.ArrayList;
import java.util.Date;
import java.util.List;
import java.util.Locale;

/** Arquivos: o que a pessoa guarda vai para Download, Leitor de BIOS; a calibração fica dentro do app. */
final class Guardar {
    static final String PASTA = Environment.DIRECTORY_DOWNLOADS + "/Leitor de BIOS";

    static final class Item { String nome; Uri uri; }

    static String agora() { return new SimpleDateFormat("yyyy-MM-dd HH'h'mm'm'ss", Locale.ROOT).format(new Date()); }

    static Uri emDownload(Context c, String sub, String nome, String tipo, byte[] dados) throws IOException {
        ContentResolver r = c.getContentResolver();
        ContentValues v = new ContentValues();
        v.put(MediaStore.MediaColumns.DISPLAY_NAME, nome);
        v.put(MediaStore.MediaColumns.MIME_TYPE, tipo);
        v.put(MediaStore.MediaColumns.RELATIVE_PATH, sub.isEmpty() ? PASTA : PASTA + "/" + sub);
        v.put(MediaStore.MediaColumns.IS_PENDING, 1);
        Uri u;
        try { u = r.insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, v); } catch (RuntimeException e) { throw new IOException("o Android não deixou criar o arquivo", e); }
        if (u == null) throw new IOException("o Android não criou o arquivo");
        try (OutputStream o = r.openOutputStream(u)) {
            if (o == null) throw new IOException("não abriu para gravar");
            o.write(dados);
        } catch (IOException e) { r.delete(u, null, null); throw e; }
        v.clear(); v.put(MediaStore.MediaColumns.IS_PENDING, 0);
        r.update(u, v, null, null);
        return u;
    }

    static byte[] jpeg(Bitmap b) {
        ByteArrayOutputStream o = new ByteArrayOutputStream();
        b.compress(Bitmap.CompressFormat.JPEG, 90, o);
        return o.toByteArray();
    }

    /** Telas guardadas em texto, da mais nova para a mais velha. */
    static List<Item> telas(Context c) {
        List<Item> l = new ArrayList<>();
        try (Cursor k = c.getContentResolver().query(MediaStore.Downloads.EXTERNAL_CONTENT_URI, new String[]{MediaStore.MediaColumns._ID, MediaStore.MediaColumns.DISPLAY_NAME},
                MediaStore.MediaColumns.RELATIVE_PATH + "=? AND " + MediaStore.MediaColumns.DISPLAY_NAME + " LIKE 'Tela %'", new String[]{PASTA + "/"}, MediaStore.MediaColumns.DATE_ADDED + " DESC")) {
            while (k != null && k.moveToNext()) { Item i = new Item(); i.uri = ContentUris.withAppendedId(MediaStore.Downloads.EXTERNAL_CONTENT_URI, k.getLong(0)); i.nome = k.getString(1); l.add(i); }
        }
        return l;
    }

    static String texto(Context c, Uri u) throws IOException {
        try (InputStream i = c.getContentResolver().openInputStream(u)) { return new String(tudo(i), StandardCharsets.UTF_8); }
    }
    static byte[] tudo(InputStream i) throws IOException {
        if (i == null) throw new IOException("arquivo não encontrado");
        ByteArrayOutputStream o = new ByteArrayOutputStream(); byte[] b = new byte[16384]; int n;
        while ((n = i.read(b)) > 0) o.write(b, 0, n);
        return o.toByteArray();
    }
    static byte[] ler(File f) throws IOException { try (FileInputStream i = new FileInputStream(f)) { return tudo(i); } }
    static void gravar(File f, byte[] d) throws IOException {
        File p = new File(f.getPath() + ".parte");
        try (FileOutputStream o = new FileOutputStream(p)) { o.write(d); }
        if (!p.renameTo(f)) throw new IOException("não consegui trocar o arquivo");
    }

    static void compartilhar(Context c, String titulo, List<Uri> us) {
        Intent i = new Intent(us.size() == 1 ? Intent.ACTION_SEND : Intent.ACTION_SEND_MULTIPLE).setType(us.size() == 1 ? "text/plain" : "*/*").putExtra(Intent.EXTRA_SUBJECT, titulo);
        if (us.size() == 1) i.putExtra(Intent.EXTRA_STREAM, us.get(0)); else i.putParcelableArrayListExtra(Intent.EXTRA_STREAM, new ArrayList<>(us));
        ClipData d = ClipData.newRawUri(titulo, us.get(0));
        for (int k = 1; k < us.size(); k++) d.addItem(new ClipData.Item(us.get(k)));
        i.setClipData(d);
        i.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
        c.startActivity(Intent.createChooser(i, titulo));
    }

    // ---- calibração
    private static File perfil(Context c) { return new File(c.getFilesDir(), "perfil.txt"); }
    static File pastaCalibracao(Context c) { return new File(c.getFilesDir(), "calibracao"); }

    static Perfil abrirPerfil(Context c) {
        Perfil p = null;
        if (perfil(c).exists()) try { p = Perfil.deTexto(new String(ler(perfil(c)), StandardCharsets.UTF_8)); } catch (IOException e) { /* fica a de fábrica */ }
        return p == null ? new Perfil() : p;
    }
    static void guardarPerfil(Context c, Perfil p) throws IOException { gravar(perfil(c), p.paraTexto().getBytes(StandardCharsets.UTF_8)); }

    /** Troca as capturas antigas pelas novas só quando a calibração termina. */
    static void trocarCapturas(Context c, File novas) { apagar(pastaCalibracao(c)); novas.renameTo(pastaCalibracao(c)); }
    static void apagarCalibracao(Context c) { perfil(c).delete(); apagar(pastaCalibracao(c)); }
    static void apagar(File f) {
        File[] l = f.listFiles();
        if (l != null) for (File x : l) apagar(x);
        f.delete();
    }

    /** Copia a calibração e as capturas para Download e devolve o que foi copiado. */
    static List<Uri> exportarCalibracao(Context c) throws IOException {
        List<Uri> l = new ArrayList<>(); String sub = "Calibração " + agora();
        l.add(emDownload(c, sub, "calibracao.txt", "text/plain", abrirPerfil(c).paraTexto().getBytes(StandardCharsets.UTF_8)));
        File[] fs = pastaCalibracao(c).listFiles();
        if (fs != null) for (File f : fs) l.add(emDownload(c, sub, f.getName(), f.getName().endsWith(".jpg") ? "image/jpeg" : "text/plain", ler(f)));
        return l;
    }
}
