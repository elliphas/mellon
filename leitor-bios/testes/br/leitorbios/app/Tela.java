package br.leitorbios.app;

import java.awt.Color;
import java.awt.Font;
import java.awt.GradientPaint;
import java.awt.Graphics2D;
import java.awt.RenderingHints;
import java.awt.geom.AffineTransform;
import java.awt.geom.Point2D;
import java.awt.image.BufferedImage;
import java.util.ArrayList;
import java.util.List;
import java.util.Random;

/** Desenha uma tela no estilo da BIOS (medidas do guia oficial, desenho próprio) e uma foto torta dela, com as palavras no lugar certo. */
final class Tela {
    final BufferedImage im = new BufferedImage(1024, 768, BufferedImage.TYPE_INT_RGB);
    private final Graphics2D g = im.createGraphics();
    final List<Palavra> ps = new ArrayList<>();
    static final Font MONO = new Font("DejaVu Sans Mono", Font.PLAIN, 13);
    float certeza = .9f;

    Tela(int aba) {
        g.setRenderingHint(RenderingHints.KEY_TEXT_ANTIALIASING, RenderingHints.VALUE_TEXT_ANTIALIAS_ON);
        g.setColor(new Color(0x242426)); g.fillRect(0, 0, 1024, 768);
        g.setColor(new Color(0xD8AA48)); g.fillRect(0, 84, 1024, 5); g.fillRect(0, 762, 1024, 5);
        String[] a = {"Main", "Advanced", "Chipset", "Boot", "Security", "O.N.E", "Save & Exit"};
        int[] x = {104, 213, 366, 492, 587, 715, 814, 1023}, c = {158, 288, 429, 539, 652, 765, 923};
        for (int i = 0; i < 7; i++) {
            if (i == aba) { g.setPaint(new GradientPaint(0, 90, new Color(0xE6DC50), 0, 134, new Color(0x4A2A10))); g.fillRect(x[i], 90, x[i + 1] - x[i], 44); }
            g.setFont(new Font("DejaVu Sans", Font.BOLD, 15)); g.setColor(i == aba ? new Color(0x201800) : new Color(0x70707A));
            int w = i == 6 ? 97 : g.getFontMetrics().stringWidth(a[i]);
            palavras(a[i], c[i] - w / 2.0, 113, w / (double) a[i].length());
        }
        g.setFont(MONO); g.setColor(Color.WHITE);
        palavras("CPU", 33, 131, 11); palavras("DRAM", 22, 297, 14); palavras("TEMP", 24, 465, 13); palavras("F5 : Fan", 676, 58, 9);
        String[] t = {"++: Select Screen", "++/Click: Select Item", "Enter/Dbl Click: Select", "+/-: Change Opt.", "F1: General Help",
            "F3: Optimized Defaults", "F10: Save & Exit", "ESC/Right Click: Exit", "F11: BIOS Screen", "Capture", "F12: BIOS Flash"};
        for (int i = 0; i < t.length; i++) texto(t[i], 825, i, Color.WHITE);
    }

    private void palavras(String s, double x, double cy, double lc) {
        for (String w : s.split(" ")) {
            if (!w.isEmpty()) {
                for (int i = 0; i < w.length(); i++) g.drawString(w.substring(i, i + 1), (float) (x + i * lc), (float) cy + 5);
                ps.add(new Palavra(w, (float) x, (float) cy - 7, (float) (x + w.length() * lc), (float) cy + 7, certeza));
            }
            x += (w.length() + 1) * lc;
        }
    }
    private void texto(String s, int x, int linha, Color c) { g.setFont(MONO); g.setColor(c); palavras(s, x, 157 + 19 * linha, 8); }

    Tela cinza(int linha, String s) { texto(s, 129, linha, new Color(0x808080)); return this; }
    Tela opcao(int linha, String nome, String valor, boolean destaque) {
        int y = 157 + 19 * linha - 10;
        if (destaque) { g.setPaint(new GradientPaint(0, y, new Color(0xA4CDE6), 0, y + 19, new Color(0x7C8FA5))); g.fillRect(113, y, 400, 19); }
        if (valor != null) {
            g.setPaint(destaque ? new GradientPaint(0, y, new Color(0x62B4D2), 0, y + 19, new Color(0x3C78A0)) : new GradientPaint(0, y, new Color(0x080808), 0, y + 19, new Color(0x181818)));
            g.fillRect(537, y, 176, 19);
        }
        texto(nome, 129, linha, Color.WHITE);
        if (valor != null) texto(valor, 625 - valor.length() * 4, linha, Color.WHITE);
        return this;
    }
    Tela ajuda(String... l) { for (int i = 0; i < l.length; i++) texto(l[i], 825, 15 + i, Color.WHITE); return this; }
    Tela solto(int linha, int x, String s) { texto(s, x, linha, Color.WHITE); return this; }
    Tela clarao() { g.setColor(new Color(255, 240, 200, 210)); g.fillOval(60, 380, 520, 330); return this; }

    static final class Foto { Quadro q; List<Palavra> ps = new ArrayList<>(); }

    /** Foto de l por a pontos; tela com esta largura, girada, deslocada, e com perspectiva (0 = de frente). */
    Foto foto(int l, int a, double larg, double giro, double dx, double dy, double persp, double brilho, int ruido) {
        double alto = larg * 9 / 16, cosv = Math.cos(Math.toRadians(giro)), senv = Math.sin(Math.toRadians(giro));
        List<double[]> pontos = new ArrayList<>();
        for (int i = 0; i < 25; i++) { // homografia pelos próprios pontos: u,v -> foto
            double u = (i % 5) / 4.0, v = (i / 5) / 4.0;
            double w = 1 + persp * (u - .5), x = (u - .5) * larg / w, y = (v - .5) * alto / w;
            pontos.add(new double[]{x * cosv - y * senv + l / 2.0 + dx, x * senv + y * cosv + a / 2.0 + dy, u, v});
        }
        Mapa m = Mapa.ajustar(pontos, true);
        Foto f = new Foto();
        int[] rgb = new int[l * a];
        Random r = new Random(7);
        for (int y = 0; y < a; y++) for (int x = 0; x < l; x++) {
            double[] t = m.naTela(x, y);
            double sx = t[0] * 1023, sy = t[1] * 767;
            int c = 0x504840;
            if (sx >= 0 && sy >= 0 && sx < 1022 && sy < 766) {
                int i = (int) sx, j = (int) sy; double fx = sx - i, fy = sy - j;
                int p = im.getRGB(i, j), q = im.getRGB(i + 1, j), s = im.getRGB(i, j + 1), z = im.getRGB(i + 1, j + 1);
                c = 0;
                for (int k = 16; k >= 0; k -= 8) {
                    double v = (p >> k & 255) * (1 - fx) * (1 - fy) + (q >> k & 255) * fx * (1 - fy) + (s >> k & 255) * (1 - fx) * fy + (z >> k & 255) * fx * fy;
                    c |= Math.max(0, Math.min(255, (int) (v * brilho + 12 + r.nextGaussian() * ruido))) << k;
                }
            }
            rgb[y * l + x] = c;
        }
        f.q = new Quadro(l, a, rgb);
        for (Palavra p : ps) {
            double[] e = m.naFoto(p.esq / 1024, p.cy() / 768), d = m.naFoto(p.dir / 1024, p.cy() / 768);
            double h = 7 / 768.0 * alto;
            if (e[0] < 0 || d[0] > l || e[1] < 5 || e[1] > a - 5) continue; // fora da foto não é lida
            double t = 1.2;
            f.ps.add(new Palavra(p.texto, (float) (e[0] + r.nextGaussian() * t), (float) (Math.min(e[1], d[1]) - h), (float) (d[0] + r.nextGaussian() * t), (float) (Math.max(e[1], d[1]) + h), p.certeza));
        }
        return f;
    }
    Foto foto() { return foto(1920, 1080, 1700, 0, 0, 0, 0, .8, 4); }
}
