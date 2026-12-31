package br.tarotacessivel.app;

import android.graphics.BitmapFactory;
import android.util.Base64;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;

/**
 * MESA-RAD (EXPERIMENTAL): as mesas radiônicas em files/mesas-rad/ID (mesa.json e as imagens .jpg), e as fotos das pessoas
 * em mesa-rad-pessoas, fora da cópia de segurança. Aqui só se guarda e se limita o tamanho; quem confere o conteúdo do
 * mesa.json é a página (web/mesa-rad-dados.js, validar), toda vez que lê. Para tirar: ver web/mesa-rad.js.
 */
class MesaArquivos {
    static final String JSON = "mesa.json";
    static final String ID = "m[a-z0-9]{1,40}";
    static final String IMAGEM = PacoteZip.IMAGEM;
    private static final long MAX_JSON = 1024 * 1024, MAX_JSON_IMPORTADO = 30L * 1024 * 1024, MAX_IMAGEM = 12L * 1024 * 1024, MAX_PONTOS = 60_000_000L;
    private static final int MAX_IMAGENS = 150;
    private final MainActivity tela;

    MesaArquivos(MainActivity tela) { this.tela = tela; }

    static File raiz(MainActivity tela) {
        File r = new File(tela.getFilesDir(), "mesas-rad");
        if (!r.exists()) r.mkdirs();
        return r;
    }

    static String nomeNoZip(String n) { return PacoteZip.jsonOuImagem(n, JSON); }

    private File pasta(String id) {
        if ("pessoas".equals(id)) {
            File p = new File(tela.getNoBackupFilesDir(), "mesa-rad-pessoas");
            if (!p.exists()) p.mkdirs();
            return p;
        }
        return id != null && id.matches(ID) ? new File(raiz(tela), id) : null;
    }

    private File imagem(String id, String nome) {
        File d = pasta(id);
        return d == null || nome == null || !nome.matches(IMAGEM) ? null : new File(d, nome);
    }

    private static void gravar(File f, byte[] b) throws Exception {
        File tmp = new File(f.getPath() + ".tmp");
        try (OutputStream out = new FileOutputStream(tmp)) { out.write(b); }
        if (!tmp.renameTo(f)) throw new Exception("não consegui guardar");
    }

    synchronized String ids() {
        JSONArray l = new JSONArray();
        File[] ds = raiz(tela).listFiles();
        if (ds != null) for (File d : ds) if (d.getName().matches(ID) && new File(d, JSON).exists()) l.put(d.getName());
        return l.toString();
    }

    /** {"json": "...", "imagens": ["a.jpg", ...]}; "" se não existe ou passa do tamanho. */
    synchronized String ler(String id) {
        File d = pasta(id);
        if (d == null) return "";
        File j = new File(d, JSON);
        if (!j.exists() || j.length() > MAX_JSON_IMPORTADO) return ""; // acima de 1 MB, só a que está sendo importada, com imagens embutidas
        try {
            JSONArray im = new JSONArray();
            File[] fs = d.listFiles();
            if (fs != null) for (File f : fs) if (f.getName().matches(IMAGEM)) im.put(f.getName());
            return new JSONObject().put("json", Baralhos.ler(j)).put("imagens", im).toString();
        } catch (Exception | OutOfMemoryError e) { return ""; }
    }

    synchronized boolean salvar(String id, String json) {
        File d = pasta(id);
        if (d == null || "pessoas".equals(id)) return false;
        byte[] b = json.getBytes(StandardCharsets.UTF_8);
        if (b.length > MAX_JSON) return false;
        try { d.mkdirs(); gravar(new File(d, JSON), b); return true; } catch (Exception e) { return false; }
    }

    synchronized boolean apagar(String id) {
        File d = pasta(id);
        if (d == null || "pessoas".equals(id) || !d.exists()) return false;
        Baralhos.apagarTudo(d);
        return !d.exists();
    }

    synchronized boolean duplicar(String de, String para) {
        File a = pasta(de), b = pasta(para);
        if (a == null || b == null || b.exists() || !b.mkdirs()) return false;
        File[] fs = a.listFiles();
        try {
            if (fs != null) for (File f : fs) {
                if (nomeNoZip(f.getName()) == null) continue;
                try (InputStream in = new FileInputStream(f); OutputStream out = new FileOutputStream(new File(b, f.getName()))) { Perfis.copiar(in, out, Long.MAX_VALUE); }
            }
            return true;
        } catch (Exception e) { Baralhos.apagarTudo(b); return false; }
    }

    /** A imagem em base64, ou "". */
    synchronized String imagemLer(String id, String nome) {
        File f = imagem(id, nome);
        if (f == null || !f.exists() || f.length() > MAX_IMAGEM) return "";
        try (InputStream in = new FileInputStream(f)) { return Base64.encodeToString(Baralhos.ler(in), Base64.NO_WRAP); } catch (Exception e) { return ""; }
    }

    synchronized boolean imagemGuardar(String id, String nome, String b64) {
        File f = imagem(id, nome);
        if (f == null || !f.getParentFile().exists() || b64.length() > MAX_IMAGEM * 4 / 3) return false;
        try { gravar(f, Base64.decode(b64, Base64.DEFAULT)); return true; } catch (Exception e) { return false; }
    }

    synchronized boolean imagemApagar(String id, String nome) { File f = imagem(id, nome); return f != null && f.delete(); }

    /** modo: "mandar" ou "guardar", como nos baralhos. Resposta: window.mesaRadExportada(ok, mensagem). */
    void exportar(String id, String nome, String modo) {
        Baralhos.fila.execute(() -> {
            try {
                File d = pasta(id);
                if (d == null || "pessoas".equals(id) || !new File(d, JSON).exists()) throw new Exception("mesa não encontrada");
                String msg = tela.baralhos.entregar(d, "Mesa " + nome, modo, "Mandar a mesa", MesaArquivos::nomeNoZip);
                tela.js("window.mesaRadExportada && window.mesaRadExportada(true," + JSONObject.quote(msg) + ")");
            } catch (Exception e) {
                tela.js("window.mesaRadExportada && window.mesaRadExportada(false," + JSONObject.quote(String.valueOf(e.getMessage())) + ")");
            }
        });
    }

    /** Pasta já desempacotada de um .zip com mesa.json (Baralhos.importar). Resposta: window.mesaRadImportada(id, ''). */
    static void importarPasta(MainActivity tela, File tmp) throws Exception {
        if (new File(tmp, JSON).length() > MAX_JSON_IMPORTADO) throw new Exception("o mesa.json passa de 30 megabytes");
        int imagens = 0;
        File[] fs = tmp.listFiles();
        if (fs != null) for (File f : fs) {
            if (f.getName().equals(JSON)) continue;
            BitmapFactory.Options o = new BitmapFactory.Options();
            o.inJustDecodeBounds = true;
            if (f.getName().matches(IMAGEM) && f.length() <= MAX_IMAGEM) BitmapFactory.decodeFile(f.getPath(), o);
            if (o.outWidth <= 0 || o.outHeight <= 0 || (long) o.outWidth * o.outHeight > MAX_PONTOS) { f.delete(); continue; }
            if (++imagens > MAX_IMAGENS) throw new Exception("a mesa tem imagens demais. O limite é " + MAX_IMAGENS);
        }
        String id = "m" + Long.toString(System.currentTimeMillis(), 36);
        if (!tmp.renameTo(new File(raiz(tela), id))) throw new Exception("não consegui guardar a mesa");
        tela.js("window.mesaRadImportada && window.mesaRadImportada(" + JSONObject.quote(id) + ",'')");
    }
}
