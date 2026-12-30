package br.tarotacessivel.app;

import android.content.ContentUris;
import android.content.Intent;
import android.database.Cursor;
import android.net.Uri;
import android.os.Build;
import android.os.Environment;
import android.provider.MediaStore;
import android.util.Base64;

import androidx.core.content.FileProvider;

import org.json.JSONObject;

import java.io.File;
import java.io.RandomAccessFile;

/**
 * O arquivo da cópia da loja (web/loja-copia.js): a página manda já cifrado, em partes, lê de volta para conferir e só
 * então manda guardar. Fica no cache até lá. Resposta de fim: window.lojaCopiaPronta(ok, mensagem).
 */
class LojaCopia {
    private static final String SEMANAL = "Loja do Ânima semanal ";
    private static final int FICAM = 4; // cópias semanais guardadas
    private final MainActivity tela;
    private File arq;
    private RandomAccessFile f;

    LojaCopia(MainActivity tela) { this.tela = tela; }

    synchronized boolean comecar(String nome) {
        try {
            fechar();
            if (nome == null || !nome.matches("Loja do Ânima (semanal )?\\d{4}-\\d{2}-\\d{2}\\.anima")) return false;
            File pasta = new File(tela.getCacheDir(), "compartilhar");
            if (!pasta.exists()) pasta.mkdirs();
            File[] velhas = pasta.listFiles();
            if (velhas != null) for (File v : velhas) if (v.getName().endsWith(".anima")) v.delete();
            arq = new File(pasta, nome);
            f = new RandomAccessFile(arq, "rw");
            f.setLength(0);
            return true;
        } catch (Exception e) { f = null; return false; }
    }

    synchronized boolean parte(String base64) {
        try {
            if (f == null) return false;
            f.seek(f.length());
            f.write(Base64.decode(base64, Base64.DEFAULT));
            return true;
        } catch (Exception e) { return false; }
    }

    synchronized String ler(long pos, int n) {
        try {
            if (f == null || pos < 0 || n < 1 || n > 2_000_000 || pos >= f.length()) return "";
            byte[] b = new byte[(int) Math.min(n, f.length() - pos)];
            f.seek(pos);
            f.readFully(b);
            return Base64.encodeToString(b, Base64.NO_WRAP);
        } catch (Exception e) { return ""; }
    }

    private void fechar() { if (f != null) try { f.close(); } catch (Exception e) { /* nada */ } f = null; }

    /** acao: guardar, semanal, mandar ou desistir. */
    synchronized void fim(String acao) {
        final boolean havia = f != null;
        fechar();
        final File a = arq;
        if ("desistir".equals(acao) || !havia || a == null) {
            if (a != null) a.delete();
            if (!"desistir".equals(acao)) pronta(false, "o arquivo não foi começado");
            return;
        }
        Baralhos.fila.execute(() -> {
            try {
                if ("mandar".equals(acao)) {
                    Uri u = FileProvider.getUriForFile(tela, MainActivity.AUTORIDADE, a);
                    Intent i = new Intent(Intent.ACTION_SEND).setType("application/octet-stream").putExtra(Intent.EXTRA_STREAM, u)
                            .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
                    i.setClipData(android.content.ClipData.newRawUri(a.getName(), u));
                    tela.runOnUiThread(() -> {
                        try { tela.startActivity(Intent.createChooser(i, "Mandar a cópia da loja")); pronta(true, "Escolha para onde mandar."); }
                        catch (Exception e) { pronta(false, "não achei app para mandar o arquivo"); }
                    });
                    return;
                }
                tela.baralhos.guardarEmDownload(a, a.getName(), "application/octet-stream");
                a.delete();
                if ("semanal".equals(acao)) tirarVelhas();
                pronta(true, "Guardei " + a.getName() + " na pasta Download.");
            } catch (Exception e) { pronta(false, String.valueOf(e.getMessage())); }
        });
    }

    private void pronta(boolean ok, String msg) { tela.js("window.lojaCopiaPronta && window.lojaCopiaPronta(" + ok + "," + JSONObject.quote(msg) + ")"); }

    /** Só as semanais, e só as que este aplicativo fez: o Android não mostra as outras. */
    private void tirarVelhas() {
        try {
            if (Build.VERSION.SDK_INT >= 29) {
                String[] cols = {MediaStore.Downloads._ID, MediaStore.Downloads.DISPLAY_NAME};
                try (Cursor c = tela.getContentResolver().query(MediaStore.Downloads.EXTERNAL_CONTENT_URI, cols, MediaStore.Downloads.DISPLAY_NAME + " LIKE ? AND " + MediaStore.Downloads.OWNER_PACKAGE_NAME + " = ?",
                        new String[]{SEMANAL + "%", tela.getPackageName()}, MediaStore.Downloads.DATE_ADDED + " DESC")) {
                    for (int n = 0; c != null && c.moveToNext(); n++)
                        if (n >= FICAM) tela.getContentResolver().delete(ContentUris.withAppendedId(MediaStore.Downloads.EXTERNAL_CONTENT_URI, c.getLong(0)), null, null);
                }
            } else {
                File[] l = Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_DOWNLOADS).listFiles((d, n) -> n.startsWith(SEMANAL) && n.endsWith(".anima"));
                if (l == null) return;
                java.util.Arrays.sort(l, (x, y) -> y.getName().compareTo(x.getName()));
                for (int n = FICAM; n < l.length; n++) l[n].delete();
            }
        } catch (Exception e) { /* sobra uma cópia velha: não faz mal */ }
    }
}
