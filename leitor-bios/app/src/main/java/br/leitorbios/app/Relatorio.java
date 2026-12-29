package br.leitorbios.app;

import java.util.Locale;

/** Texto que acompanha cada imagem captada: serve para ajustar a calibração depois. */
final class Relatorio {
    static String de(Quadro q, java.util.List<Palavra> ps, Leitura r, String dica, long demorou, Frases f, String versao) {
        StringBuilder s = new StringBuilder("Leitor de BIOS " + versao + "\n\nO que o app entendeu:\n").append(f.tela(r));
        if (!r.ajuda.isEmpty()) s.append("Ajuda: ").append(r.ajuda).append('\n');
        s.append("\nDados técnicos\nimagem=").append(q.l).append('x').append(q.a).append("\ndica=").append(dica).append("\ndemorou_ms=").append(demorou)
            .append("\nreferencias=").append(r.referencias).append("\naba=").append(r.aba).append(" certa=").append(r.abaCerta)
            .append(String.format(Locale.ROOT, "\nfaixa=%.4f certeza=%.2f reflexo=%b\n", r.faixa, r.certezaDestaque, r.reflexo));
        if (r.mapa != null) {
            s.append("mapa=").append(r.mapa.texto()).append("\ncores_da_coluna=");
            int[] c = Analise.coluna(q, r.mapa, new Perfil());
            for (int i = 0; i < c.length; i += 2) s.append(c[i] < 0 ? "-" : String.format(Locale.ROOT, "%06X", c[i])).append(' ');
            s.append('\n');
        }
        s.append("\nPalavras (esquerda topo direita base certeza texto)\n");
        for (Palavra p : ps) s.append(String.format(Locale.ROOT, "%.0f %.0f %.0f %.0f %.2f %s\n", p.esq, p.topo, p.dir, p.base, p.certeza, p.texto));
        return s.toString();
    }
}
