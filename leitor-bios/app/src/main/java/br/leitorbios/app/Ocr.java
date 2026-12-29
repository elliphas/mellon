package br.leitorbios.app;

import android.graphics.Bitmap;
import android.graphics.Rect;

import com.google.android.gms.tasks.Tasks;
import com.google.mlkit.vision.common.InputImage;
import com.google.mlkit.vision.text.Text;
import com.google.mlkit.vision.text.TextRecognition;
import com.google.mlkit.vision.text.TextRecognizer;
import com.google.mlkit.vision.text.latin.TextRecognizerOptions;

import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.TimeUnit;

/** Reconhecimento de texto no próprio aparelho (ML Kit, modelo embutido no APK). Chamar fora da linha principal. */
final class Ocr {
    private final TextRecognizer r = TextRecognition.getClient(TextRecognizerOptions.DEFAULT_OPTIONS);

    List<Palavra> ler(Bitmap b) throws Exception {
        Text t = Tasks.await(r.process(InputImage.fromBitmap(b, 0)), 15, TimeUnit.SECONDS);
        List<Palavra> l = new ArrayList<>();
        for (Text.TextBlock bl : t.getTextBlocks()) for (Text.Line li : bl.getLines()) for (Text.Element e : li.getElements()) {
            Rect c = e.getBoundingBox();
            if (c != null && !e.getText().isEmpty()) l.add(new Palavra(e.getText(), c.left, c.top, c.right, c.bottom, e.getConfidence()));
        }
        return l;
    }

    /** Segunda leitura só da faixa destacada: letra branca em fundo claro ganha contraste e tamanho. Devolve na posição da imagem inteira. */
    List<Palavra> faixa(Bitmap b, Quadro q, Leitura le, Perfil p) throws Exception {
        double meia = p.alturaLinha * .95;
        double x0 = b.getWidth(), y0 = b.getHeight(), x1 = 0, y1 = 0;
        for (double u : new double[]{p.itemIni, p.painelIni - .01}) for (double v : new double[]{le.faixa - meia, le.faixa + meia}) {
            double[] f = le.mapa.naFoto(u, v);
            x0 = Math.min(x0, f[0]); x1 = Math.max(x1, f[0]); y0 = Math.min(y0, f[1]); y1 = Math.max(y1, f[1]);
        }
        int x = (int) Math.max(0, x0), y = (int) Math.max(0, y0), l = (int) Math.min(b.getWidth(), x1) - x, a = (int) Math.min(b.getHeight(), y1) - y;
        if (l < 40 || a < 8) return new ArrayList<>();
        int fundo = Quadro.luz(Math.max(0, Analise.cor(q, le.mapa, p.itemIni + .006, p.itemFim - .006, le.faixa)));
        int[] px = new int[l * a];
        double fator = 255.0 / Math.max(20, 255 - fundo);
        // mais escuro que a barra vira branco também: sobram só as letras, em preto
        for (int j = 0; j < a; j++) for (int i = 0; i < l; i++) {
            int z = 255 - (int) Math.max(0, Math.min(255, (Quadro.luz(q.rgb[(y + j) * q.l + x + i]) - fundo) * fator));
            px[j * l + i] = 0xFF000000 | z << 16 | z << 8 | z;
        }
        int vezes = a < 60 ? 3 : 2;
        Bitmap g = Bitmap.createScaledBitmap(Bitmap.createBitmap(px, l, a, Bitmap.Config.ARGB_8888), l * vezes, a * vezes, true);
        List<Palavra> r = new ArrayList<>();
        for (Palavra w : ler(g)) r.add(new Palavra(w.texto, w.esq / vezes + x, w.topo / vezes + y, w.dir / vezes + x, w.base / vezes + y, w.certeza));
        return r;
    }

    void fechar() { r.close(); }
}
