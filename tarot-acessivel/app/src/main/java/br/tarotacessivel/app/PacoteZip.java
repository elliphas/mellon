package br.tarotacessivel.app;

import java.io.EOFException;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;
import java.util.zip.ZipEntry;
import java.util.zip.ZipException;
import java.util.zip.ZipInputStream;
import java.util.zip.ZipOutputStream;

/**
 * Abrir e fazer os .zip de baralho e de mesa. Só Java puro, para rodar também no teste (ferramentas/testar_pacote_zip.js).
 * O arquivo vem de fora: o caminho de dentro do zip é jogado fora (fica só o nome), só entra o que `Nomes` aceita,
 * e há limite de tamanho já aberto e de itens, para um zip pequeno que incha não encher o celular.
 */
final class PacoteZip {
    /** Recebe o nome sem pastas; devolve com que nome guardar, ou null para deixar de fora. */
    interface Nomes { String guardar(String nome); }

    private static final long MAX_FORA = 2000L * 1024 * 1024;
    private PacoteZip() { }

    static final String IMAGEM = "[a-z0-9-]{1,60}\\.(jpg|jpeg|png|webp)";
    /** Nome montado à mão: minúsculas, e hífen no lugar de espaço e sublinhado. Só o json pedido e imagens; o resto, null. */
    static String jsonOuImagem(String n, String json) {
        n = n.toLowerCase(java.util.Locale.ROOT).replace(' ', '-').replace('_', '-');
        return n.equals(json) || n.matches(IMAGEM) ? n : null;
    }

    static void abrir(InputStream de, File pasta, long max, int maxItens, Nomes nomes) throws Exception {
        long dentro = 0, fora = 0;
        int itens = 0;
        byte[] buf = new byte[1 << 16];
        // o zip feito no Windows pode trazer nome com acento fora do UTF-8, e a leitura em UTF-8 pararia ali
        try (ZipInputStream z = new ZipInputStream(de, StandardCharsets.ISO_8859_1)) {
            ZipEntry e;
            while ((e = z.getNextEntry()) != null) {
                if (++itens > maxItens) throw new Exception("o arquivo tem itens demais");
                String n = e.getName().replace('\\', '/');
                n = n.substring(n.lastIndexOf('/') + 1);
                String nome = e.isDirectory() || n.isEmpty() ? null : nomes.guardar(n);
                int k;
                if (nome == null) {
                    while ((k = z.read(buf)) > 0) if ((fora += k) > MAX_FORA) throw new Exception("arquivo grande demais");
                    continue;
                }
                try (OutputStream out = new FileOutputStream(new File(pasta, nome))) {
                    while ((k = z.read(buf)) > 0) {
                        if ((dentro += k) > max) throw new Exception("arquivo grande demais");
                        out.write(buf, 0, k);
                    }
                }
            }
        } catch (ZipException | EOFException | IllegalArgumentException e) {
            throw new Exception("o arquivo zip está estragado ou incompleto");
        }
    }

    /** Os arquivos da pasta, sem subpastas, num .zip. */
    static void fazer(File pasta, File zip, Nomes nomes) throws Exception {
        byte[] buf = new byte[1 << 16];
        try (ZipOutputStream z = new ZipOutputStream(new FileOutputStream(zip))) {
            File[] arqs = pasta.listFiles();
            if (arqs != null) for (File f : arqs) {
                String nome = f.isFile() ? nomes.guardar(f.getName()) : null;
                if (nome == null) continue;
                z.putNextEntry(new ZipEntry(nome));
                try (InputStream in = new FileInputStream(f)) {
                    int k;
                    while ((k = in.read(buf)) > 0) z.write(buf, 0, k);
                }
                z.closeEntry();
            }
        }
    }
}
