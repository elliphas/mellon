package br.leitorbios.app;

/** Os pontos de uma imagem já em pé, sem depender do Android (os testes rodam no PC). */
final class Quadro {
    final int l, a;
    final int[] rgb;

    Quadro(int l, int a, int[] rgb) { this.l = l; this.a = a; this.rgb = rgb; }

    /** -1 fora da imagem. */
    int ponto(double x, double y) {
        int i = (int) Math.round(x), j = (int) Math.round(y);
        return i < 0 || j < 0 || i >= l || j >= a ? -1 : rgb[j * l + i] & 0xFFFFFF;
    }

    static int luz(int c) { return (299 * (c >> 16 & 255) + 587 * (c >> 8 & 255) + 114 * (c & 255)) / 1000; }

    int luzMedia() {
        long s = 0; int n = 0, passo = Math.max(1, rgb.length / 5000);
        for (int i = 0; i < rgb.length; i += passo) { s += luz(rgb[i]); n++; }
        return n == 0 ? 0 : (int) (s / n);
    }

    /**
     * Quanto as bordas das letras são secas, de 0 (tudo borrado) a 1. Olha só dentro das palavras:
     * compara o maior salto entre pontos vizinhos com a diferença entre o claro e o escuro da palavra.
     */
    float nitidez(java.util.List<Palavra> ps) {
        double s = 0; int n = 0;
        for (Palavra p : ps) {
            if (n >= 40) break;
            int y = Math.round(p.cy()), min = 255, max = 0, salto = 0, antes = -1;
            for (int x = Math.max(0, (int) p.esq); x < Math.min(l, p.dir); x++) {
                int c = ponto(x, y);
                if (c < 0) break;
                int z = luz(c);
                min = Math.min(min, z); max = Math.max(max, z);
                if (antes >= 0) salto = Math.max(salto, Math.abs(z - antes));
                antes = z;
            }
            if (max - min > 25) { s += salto / (double) (max - min); n++; }
        }
        return n == 0 ? 0 : (float) (s / n);
    }
}
