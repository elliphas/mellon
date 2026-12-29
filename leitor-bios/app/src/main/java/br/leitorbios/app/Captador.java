package br.leitorbios.app;

import android.os.SystemClock;

/** Espera a mão sair do celular e pega a imagem mais nítida dos instantes seguintes. */
final class Captador {
    interface Pronto { void captei(Motor.Resultado r); }
    private Pronto ao; private long de, ate; private Motor.Resultado melhor; private float nota;

    boolean ocupado() { return ao != null; }
    void pedir(Pronto p) { ao = p; de = SystemClock.elapsedRealtime() + 1200; ate = de + 2500; melhor = null; nota = -1; }
    void cancelar() { ao = null; melhor = null; }
    void leu(Motor.Resultado r) {
        long t = SystemClock.elapsedRealtime();
        if (ao == null || t < de + r.demorou) return; // imagem de antes da espera não serve
        float n = r.q.nitidez(r.palavras) + r.leitura.referencias / 20f + (r.dica.equals(Enquadrar.BOM) ? 1 : 0);
        if (n > nota) { nota = n; melhor = r; }
        if (t < ate) return;
        Pronto p = ao; Motor.Resultado m = melhor; cancelar();
        p.captei(m);
    }
}
