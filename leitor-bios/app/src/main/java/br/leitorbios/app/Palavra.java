package br.leitorbios.app;

/** Uma palavra lida pelo reconhecimento de texto, na posição da imagem (em pixels). */
final class Palavra {
    final String texto;
    final float esq, topo, dir, base;
    /** De 0 a 1. */
    final float certeza;

    Palavra(String texto, float esq, float topo, float dir, float base, float certeza) {
        this.texto = texto; this.esq = esq; this.topo = topo; this.dir = dir; this.base = base;
        this.certeza = Float.isNaN(certeza) ? 0 : Math.max(0, Math.min(1, certeza));
    }

    float cx() { return (esq + dir) / 2; }
    float cy() { return (topo + base) / 2; }
}
