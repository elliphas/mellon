package br.leitorbios.app;

/**
 * Leva um ponto da foto para a posição na tela do monitor (0 a 1 na largura e na altura) e de volta.
 * É uma homografia: aguenta celular torto, longe, perto ou olhando um pouco de lado.
 */
final class Mapa {
    private final double[] m, inv;

    Mapa(double[] nove) { m = nove; inv = inverso(nove); }

    private static double[] aplicar(double[] h, double x, double y) {
        double w = h[6] * x + h[7] * y + h[8];
        return new double[]{(h[0] * x + h[1] * y + h[2]) / w, (h[3] * x + h[4] * y + h[5]) / w};
    }

    double[] naTela(double x, double y) { return aplicar(m, x, y); }
    double[] naFoto(double u, double v) { return aplicar(inv, u, v); }

    /** Largura da tela na foto dividida pela altura, e inclinação em graus (positiva: a tela aparece girada para a direita). */
    double proporcao() {
        double[] a = naFoto(0, .5), b = naFoto(1, .5), c = naFoto(.5, 0), d = naFoto(.5, 1);
        return Math.hypot(b[0] - a[0], b[1] - a[1]) / Math.max(1e-6, Math.hypot(d[0] - c[0], d[1] - c[1]));
    }
    double giro() {
        double[] a = naFoto(0, .5), b = naFoto(1, .5);
        return Math.toDegrees(Math.atan2(b[1] - a[1], b[0] - a[0]));
    }

    private static double[] inverso(double[] h) {
        double a = h[0], b = h[1], c = h[2], d = h[3], e = h[4], f = h[5], g = h[6], i = h[7], j = h[8];
        double det = a * (e * j - f * i) - b * (d * j - f * g) + c * (d * i - e * g);
        if (Math.abs(det) < 1e-18) throw new IllegalArgumentException("mapa sem volta");
        double[] r = {e * j - f * i, c * i - b * j, b * f - c * e, f * g - d * j, a * j - c * g, c * d - a * f, d * i - e * g, b * g - a * i, a * e - b * d};
        for (int k = 0; k < 9; k++) r[k] /= det;
        return r;
    }

    /** Pontos: {x, y, u, v}. Com menos de 8, ou se pedido, só gira, estica e desloca (mais firme com poucos pontos). */
    static Mapa ajustar(java.util.List<double[]> ps, boolean perspectiva) {
        int n = ps.size(), k = perspectiva ? 8 : 6;
        if (n < (perspectiva ? 8 : 3)) return null;
        // centraliza e reduz os números, senão a conta perde precisão
        double mx = 0, my = 0, esc = 0;
        for (double[] p : ps) { mx += p[0] / n; my += p[1] / n; }
        for (double[] p : ps) esc += Math.hypot(p[0] - mx, p[1] - my) / n;
        if (esc < 1e-9) return null;
        double[][] a = new double[k][k + 1];
        for (double[] p : ps) {
            double x = (p[0] - mx) / esc, y = (p[1] - my) / esc, u = p[2], v = p[3];
            double[] l1 = perspectiva ? new double[]{x, y, 1, 0, 0, 0, -u * x, -u * y} : new double[]{x, y, 1, 0, 0, 0};
            double[] l2 = perspectiva ? new double[]{0, 0, 0, x, y, 1, -v * x, -v * y} : new double[]{0, 0, 0, x, y, 1};
            for (int i = 0; i < k; i++) {
                for (int j = 0; j < k; j++) a[i][j] += l1[i] * l1[j] + l2[i] * l2[j];
                a[i][k] += l1[i] * u + l2[i] * v;
            }
        }
        for (int c = 0; c < k; c++) {
            int p = c;
            for (int i = c + 1; i < k; i++) if (Math.abs(a[i][c]) > Math.abs(a[p][c])) p = i;
            if (Math.abs(a[p][c]) < 1e-10) return null;
            double[] t = a[c]; a[c] = a[p]; a[p] = t;
            for (int i = 0; i < k; i++) if (i != c) {
                double f = a[i][c] / a[c][c];
                for (int j = c; j <= k; j++) a[i][j] -= f * a[c][j];
            }
        }
        double[] h = new double[9];
        for (int i = 0; i < k; i++) h[i] = a[i][k] / a[i][i];
        h[8] = 1;
        // desfaz a centralização: x' = (x - mx) / esc
        for (int l = 0; l < 3; l++) {
            double p = h[l * 3] / esc, q = h[l * 3 + 1] / esc;
            h[l * 3] = p; h[l * 3 + 1] = q; h[l * 3 + 2] -= p * mx + q * my;
        }
        try { return new Mapa(h); } catch (IllegalArgumentException e) { return null; }
    }

    String texto() {
        StringBuilder s = new StringBuilder();
        for (double d : m) s.append(s.length() > 0 ? " " : "").append(d);
        return s.toString();
    }
    static Mapa deTexto(String t) {
        try {
            String[] p = t.trim().split(" ");
            if (p.length != 9) return null;
            double[] d = new double[9];
            for (int i = 0; i < 9; i++) d[i] = Double.parseDouble(p[i]);
            return new Mapa(d);
        } catch (IllegalArgumentException e) { return null; }
    }
}
