package br.leitorbios.app;

import java.util.ArrayList;
import java.util.List;
import java.util.Locale;

/**
 * A calibração: onde ficam as partes da tela, a cor do destaque e as palavras fixas que servem de referência.
 * Os valores de fábrica foram medidos nas telas do guia oficial da placa (ver ANOTACOES.md). Posições de 0 a 1.
 */
final class Perfil {
    /** Palavra que fica sempre no mesmo lugar da tela. */
    static final class Ancora {
        final String texto; final double u, v;
        Ancora(String texto, double u, double v) { this.texto = texto; this.u = u; this.v = v; }
    }

    static final String[] ABAS = {"Main", "Advanced", "Chipset", "Boot", "Security", "O.N.E", "Save & Exit"};
    /** Limites de cada aba, na largura. */
    static final double[] LIMITES_ABAS = {.1016, .208, .3574, .4805, .5732, .6982, .7949, 1};

    boolean aprendido;
    String quando = "";
    double topoAbas = .117, baseAbas = .176;
    double itemIni = .110, itemFim = .501, valorIni = .524, valorFim = .697, painelIni = .795, ajudaTopo = .553;
    double alturaLinha = 19 / 768.0;
    /** Diferença de luz entre a linha destacada e o fundo. A de fábrica é menor que a do guia (130), porque câmera perde contraste. */
    int contraste = 100;
    int corDestaque = 0x8FA5BB, corFundo = 0x242426;
    /** Celular parado no mesmo lugar da calibração: serve quando faltam referências na foto. */
    Mapa fixo;
    List<Ancora> ancoras = deFabrica();

    private static List<Ancora> deFabrica() {
        List<Ancora> l = new ArrayList<>();
        double[] cx = {158, 288, 429, 539, 652, 765};
        for (int i = 0; i < cx.length; i++) l.add(new Ancora(ABAS[i], cx[i] / 1024, 113 / 768.0));
        l.add(new Ancora("Save", 895 / 1024.0, 113 / 768.0));
        l.add(new Ancora("Exit", 955 / 1024.0, 113 / 768.0));
        l.add(new Ancora("Fan", 729 / 1024.0, 58 / 768.0));
        l.add(new Ancora("CPU", 50 / 1024.0, 131 / 768.0));
        l.add(new Ancora("DRAM", 50 / 1024.0, 297 / 768.0));
        l.add(new Ancora("TEMP", 50 / 1024.0, 465 / 768.0));
        // o quadro das teclas: letra de largura fixa, 8 pontos por letra e 19 por linha na tela de 1024 por 768 do guia
        String[] teclas = {"##: Select Screen", "##/Click: Select Item", "Enter/Dbl Click: Select", "+/-: Change Opt.", "F1: General Help",
            "F3: Optimized Defaults", "F10: Save & Exit", "ESC/Right Click: Exit", "F11: BIOS Screen", "Capture", "F12: BIOS Flash"};
        for (int i = 0; i < teclas.length; i++) {
            int p = 0;
            for (String w : teclas[i].split(" ")) {
                if (w.length() >= 4 && !w.startsWith("#")) l.add(new Ancora(w, (825 + 8 * (p + w.length() / 2.0)) / 1024, (157 + 19 * i) / 768.0));
                p += w.length() + 1;
            }
        }
        return l;
    }

    String paraTexto() {
        StringBuilder s = new StringBuilder("leitor-bios-perfil=1\n");
        s.append("aprendido=").append(aprendido).append("\nquando=").append(quando.replace('\n', ' ')).append('\n');
        double[] n = numeros();
        for (int i = 0; i < n.length; i++) s.append(NOMES[i]).append('=').append(String.format(Locale.ROOT, "%.5f", n[i])).append('\n');
        s.append("contraste=").append(contraste).append('\n');
        s.append(String.format(Locale.ROOT, "corDestaque=%06X\ncorFundo=%06X\n", corDestaque & 0xFFFFFF, corFundo & 0xFFFFFF));
        if (fixo != null) s.append("fixo=").append(fixo.texto()).append('\n');
        for (Ancora a : ancoras) s.append(String.format(Locale.ROOT, "ancora=%.5f %.5f %s\n", a.u, a.v, a.texto.replace('\n', ' ')));
        return s.toString();
    }

    private static final String[] NOMES = {"topoAbas", "baseAbas", "itemIni", "itemFim", "valorIni", "valorFim", "painelIni", "ajudaTopo", "alturaLinha"};
    private double[] numeros() { return new double[]{topoAbas, baseAbas, itemIni, itemFim, valorIni, valorFim, painelIni, ajudaTopo, alturaLinha}; }

    /** Texto estragado volta para a calibração de fábrica (null). */
    static Perfil deTexto(String t) {
        if (t == null || !t.startsWith("leitor-bios-perfil=1")) return null;
        try {
            Perfil p = new Perfil();
            double[] n = p.numeros();
            List<Ancora> l = new ArrayList<>();
            for (String linha : t.split("\n")) {
                int i = linha.indexOf('=');
                if (i < 0) continue;
                String c = linha.substring(0, i), v = linha.substring(i + 1).trim();
                switch (c) {
                    case "aprendido": p.aprendido = Boolean.parseBoolean(v); break;
                    case "quando": p.quando = v; break;
                    case "contraste": p.contraste = Integer.parseInt(v); break;
                    case "corDestaque": p.corDestaque = Integer.parseInt(v, 16); break;
                    case "corFundo": p.corFundo = Integer.parseInt(v, 16); break;
                    case "fixo": p.fixo = Mapa.deTexto(v); break;
                    case "ancora": { String[] q = v.split(" ", 3); l.add(new Ancora(q[2], Double.parseDouble(q[0]), Double.parseDouble(q[1]))); break; }
                    default: for (int k = 0; k < NOMES.length; k++) if (NOMES[k].equals(c)) n[k] = Double.parseDouble(v);
                }
            }
            p.topoAbas = n[0]; p.baseAbas = n[1]; p.itemIni = n[2]; p.itemFim = n[3]; p.valorIni = n[4]; p.valorFim = n[5];
            p.painelIni = n[6]; p.ajudaTopo = n[7]; p.alturaLinha = n[8];
            if (l.size() >= 3) p.ancoras = l;
            boolean ok = p.itemIni < p.itemFim && p.itemFim <= p.valorIni + .05 && p.valorIni < p.painelIni && p.contraste > 5 && p.alturaLinha > .005;
            return ok ? p : null;
        } catch (RuntimeException e) { return null; }
    }
}
