package br.leitorbios.app;

import java.util.List;

/** Diz como mexer o celular para o monitor caber inteiro. As direções são para onde levar o celular. */
final class Enquadrar {
    static final String BOM = "Tela inteira. Não mexa.";

    /** {@code BOM} quando está certo. */
    static String dica(Quadro q, List<Palavra> ps, Leitura r) {
        if (r.mapa == null) {
            if (ps.isEmpty()) return q.luzMedia() < 12 ? "Está tudo escuro. O monitor está ligado? A lente está livre?" : "Não vejo letras. Aponte para o monitor.";
            if (ps.size() >= 6 && q.nitidez(ps) < .22f) return "Imagem borrada. Apoie o celular e espere.";
            // há letras, mas não reconhece a tela: usa onde elas estão na foto
            double x0 = q.l, x1 = 0, y0 = q.a, y1 = 0;
            for (Palavra p : ps) { x0 = Math.min(x0, p.esq); x1 = Math.max(x1, p.dir); y0 = Math.min(y0, p.topo); y1 = Math.max(y1, p.base); }
            double cx = (x0 + x1) / 2 / q.l, cy = (y0 + y1) / 2 / q.a, larg = (x1 - x0) / q.l;
            if (x0 < q.l * .02 && x1 > q.l * .98) return "Afaste um pouco.";
            if (larg < .4) { if (cx < .35) return "Mais para a esquerda."; if (cx > .65) return "Mais para a direita."; if (cy < .3) return "Mais para cima."; if (cy > .7) return "Mais para baixo."; return "Aproxime um pouco."; }
            return "Vejo letras, mas não reconheço a tela da BIOS.";
        }
        double[][] c = {r.mapa.naFoto(0, 0), r.mapa.naFoto(1, 0), r.mapa.naFoto(0, 1), r.mapa.naFoto(1, 1)};
        double f = .01 * q.l;
        double esq = Math.min(c[0][0], c[2][0]), dir = Math.max(c[1][0], c[3][0]), topo = Math.min(c[0][1], c[1][1]), base = Math.max(c[2][1], c[3][1]);
        boolean le = esq < -f, ld = dir > q.l + f, lt = topo < -f, lb = base > q.a + f;
        if ((le && ld) || (lt && lb)) return "Afaste um pouco.";
        String lado = le ? "a esquerda" : ld ? "a direita" : "", alt = lt ? "cima" : lb ? "baixo" : "";
        if (!lado.isEmpty() && !alt.isEmpty()) return "Mais para " + lado + " e para " + alt + ".";
        if (!lado.isEmpty()) return "Mais para " + lado + ".";
        if (!alt.isEmpty()) return "Mais para " + alt + ".";
        double g = r.mapa.giro();
        // tela aparece girada para um lado: o celular é que está girado para o outro
        if (g > 7) return "Gire o celular para a direita, como um volante.";
        if (g < -7) return "Gire o celular para a esquerda, como um volante.";
        if (dir - esq < q.l * .55 && base - topo < q.a * .6) return "Aproxime um pouco.";
        if (q.nitidez(ps) < .22f) return "Imagem borrada. Apoie o celular e espere.";
        return BOM;
    }
}
