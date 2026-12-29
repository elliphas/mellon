package br.leitorbios.app;

import android.graphics.Bitmap;
import android.os.Handler;
import android.os.Looper;
import android.os.SystemClock;

import java.util.List;

/** Liga a fonte de imagem à leitura e entrega o resultado na linha principal. */
final class Motor implements FonteImagem.Ouvinte {
    static final class Resultado {
        Bitmap imagem; Quadro q; List<Palavra> palavras; Leitura leitura; String dica; long demorou;
    }
    interface Ouvinte { void leu(Resultado r); void falhou(String motivo); }

    private final FonteImagem fonte; private final Analise analise; private final Perfil perfil; private final Ouvinte o;
    private final Ocr ocr = new Ocr();
    private final Handler tela = new Handler(Looper.getMainLooper());
    private volatile boolean ligado;
    private boolean usando, avisou;

    Motor(FonteImagem f, Analise a, Perfil p, Ouvinte o) { fonte = f; analise = a; perfil = p; this.o = o; }

    void ligar() { ligado = true; fonte.ligar(this); }
    void desligar() {
        ligado = false;
        fonte.desligar();
        synchronized (this) { if (!usando) ocr.fechar(); }
    }

    @Override public void falhou(String motivo) { tela.post(() -> { if (ligado) o.falhou(motivo); }); }

    @Override public void imagem(Bitmap b) {
        synchronized (this) { if (!ligado) return; usando = true; }
        try {
            long t = SystemClock.elapsedRealtime();
            Resultado r = new Resultado();
            r.imagem = b;
            int l = b.getWidth(), a = b.getHeight();
            int[] px = new int[l * a];
            b.getPixels(px, 0, l, 0, 0, l, a);
            r.q = new Quadro(l, a, px);
            r.palavras = ocr.ler(b);
            r.leitura = analise.ler(r.q, r.palavras, perfil);
            Leitura le = r.leitura;
            if (le.faixa >= 0 && le.pergunta.isEmpty() && (le.destaque == null || le.destaque.certeza < .7f)) analise.completar(le, ocr.faixa(b, r.q, le, perfil), perfil);
            r.dica = Enquadrar.dica(r.q, r.palavras, le);
            r.demorou = SystemClock.elapsedRealtime() - t;
            tela.post(() -> { if (ligado) o.leu(r); });
        } catch (Exception | OutOfMemoryError e) {
            if (!avisou) falhou("O reconhecimento de texto falhou: " + (e.getMessage() == null ? e.getClass().getSimpleName() : e.getMessage()));
            avisou = true;
        } finally {
            synchronized (this) { usando = false; if (!ligado) ocr.fechar(); }
        }
    }
}
