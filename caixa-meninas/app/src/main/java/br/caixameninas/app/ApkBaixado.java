package br.caixameninas.app;

import android.content.ContentProvider;
import android.content.ContentValues;
import android.content.Context;
import android.database.Cursor;
import android.database.MatrixCursor;
import android.net.Uri;
import android.os.ParcelFileDescriptor;
import android.provider.OpenableColumns;

import java.io.File;
import java.io.FileNotFoundException;
import java.util.List;

/** Mostra ao instalador do sistema o APK já baixado e conferido, só para ler e só com a permissão dada na hora. Nada mais sai por aqui. */
public class ApkBaixado extends ContentProvider {
    static final String TIPO = "application/vnd.android.package-archive";

    static Uri endereco(Context c, String id, boolean antiga) {
        return new Uri.Builder().scheme("content").authority(c.getPackageName() + ".apk").appendPath(antiga ? "antiga" : "nova").appendPath(id + ".apk").build();
    }
    private File arquivo(Uri u) throws FileNotFoundException {
        List<String> p = u.getPathSegments();
        if (p.size() != 2 || !p.get(0).matches("nova|antiga") || !p.get(1).endsWith(".apk")) throw new FileNotFoundException("Não existe.");
        String id = p.get(1).substring(0, p.get(1).length() - 4);
        try { Apps.achar(getContext(), id); } catch (Exception e) { throw new FileNotFoundException("Não existe."); } // só pasta conhecida: não há caminho a escolher
        File f = new File(new File(p.get(0).equals("antiga") ? getContext().getFilesDir() : getContext().getCacheDir(), "atualizacao"), id + ".apk");
        if (!f.exists()) throw new FileNotFoundException("O arquivo não está mais guardado.");
        return f;
    }
    @Override public boolean onCreate() { return true; }
    @Override public String getType(Uri u) { return TIPO; }
    @Override public ParcelFileDescriptor openFile(Uri u, String modo) throws FileNotFoundException {
        if (!"r".equals(modo)) throw new FileNotFoundException("Só para ler.");
        return ParcelFileDescriptor.open(arquivo(u), ParcelFileDescriptor.MODE_READ_ONLY);
    }
    @Override public Cursor query(Uri u, String[] colunas, String s, String[] a, String o) {
        File f;
        try { f = arquivo(u); } catch (FileNotFoundException e) { return null; }
        String[] c = colunas == null ? new String[]{OpenableColumns.DISPLAY_NAME, OpenableColumns.SIZE} : colunas;
        Object[] v = new Object[c.length];
        for (int i = 0; i < c.length; i++) v[i] = OpenableColumns.DISPLAY_NAME.equals(c[i]) ? f.getName() : OpenableColumns.SIZE.equals(c[i]) ? (Object) f.length() : null;
        MatrixCursor m = new MatrixCursor(c, 1);
        m.addRow(v);
        return m;
    }
    @Override public Uri insert(Uri u, ContentValues v) { throw new UnsupportedOperationException(); }
    @Override public int delete(Uri u, String s, String[] a) { throw new UnsupportedOperationException(); }
    @Override public int update(Uri u, ContentValues v, String s, String[] a) { throw new UnsupportedOperationException(); }
}
