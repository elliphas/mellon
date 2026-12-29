package br.leitorbios.app;

import java.util.ArrayList;
import java.util.Arrays;
import java.util.Comparator;
import java.util.List;
import java.util.Locale;

/** Junta as palavras lidas com as cores da imagem: acha a tela, a aba, a linha destacada, o valor e a ajuda. */
final class Analise {
    private final Dicionario dic;
    Analise(Dicionario d) { dic = d; }

    /** Uma palavra já na posição da tela do monitor. */
    private static final class P {
        final Palavra p; final double u0, u1, v;
        P(Palavra p, Mapa m) {
            this.p = p;
            double[] a = m.naTela(p.esq, p.cy()), b = m.naTela(p.dir, p.cy());
            u0 = a[0]; u1 = b[0]; v = (a[1] + b[1]) / 2;
        }
    }

    // ---------------------------------------------------------------- onde está a tela

    /** Casa as palavras fixas da BIOS com as lidas. Preenche mapa e referencias. */
    static void localizar(Leitura r, Quadro q, List<Palavra> ps, Perfil pf) {
        List<double[]> pares = new ArrayList<>();
        List<Integer> dona = new ArrayList<>();
        for (int i = 0; i < pf.ancoras.size(); i++) {
            Perfil.Ancora a = pf.ancoras.get(i);
            String k = Dicionario.parecida(Dicionario.chave(a.texto));
            if (k.isEmpty()) continue;
            for (Palavra p : ps) {
                String c = Dicionario.parecida(Dicionario.chave(p.texto));
                if (c.equals(k) || (k.length() >= 6 && Dicionario.distancia(c, k, 1) <= 1)) { pares.add(new double[]{p.cx(), p.cy(), a.u, a.v}); dona.add(i); }
            }
        }
        List<Integer> melhor = new ArrayList<>();
        int n = pares.size(), passo = n > 45 ? 2 : 1;
        for (int i = 0; i < n; i += passo) for (int j = i + 1; j < n; j++) for (int k = j + 1; k < n; k += passo) {
            Mapa m = tres(pares.get(i), pares.get(j), pares.get(k));
            if (m == null || !razoavel(m)) continue;
            List<Integer> d = dentro(m, pares, dona, .03);
            if (d.size() > melhor.size()) melhor = d;
        }
        if (melhor.size() >= 5) {
            Mapa m = null;
            for (int volta = 0; volta < 3 && melhor.size() >= 5; volta++) {
                List<double[]> l = new ArrayList<>();
                double u0 = 1, u1 = 0, v0 = 1, v1 = 0;
                for (int i : melhor) { double[] p = pares.get(i); l.add(p); u0 = Math.min(u0, p[2]); u1 = Math.max(u1, p[2]); v0 = Math.min(v0, p[3]); v1 = Math.max(v1, p[3]); }
                // a perspectiva só com pontos espalhados; senão o canto sem referência sai do lugar
                Mapa novo = Mapa.ajustar(l, l.size() >= 10 && u0 < .3 && u1 > .8 && v1 - v0 > .25);
                if (novo == null || !razoavel(novo)) novo = Mapa.ajustar(l, false);
                if (novo == null || !razoavel(novo)) break;
                m = novo;
                List<Integer> d = dentro(m, pares, dona, .015);
                if (d.size() < 5) break;
                melhor = d;
            }
            if (m != null) { r.mapa = m; r.referencias = melhor.size(); return; }
        }
        r.referencias = melhor.size();
        // calibração com o celular parado: aceita o lugar guardado se ao menos 2 referências concordam
        if (pf.fixo != null && dentro(pf.fixo, pares, dona, .02).size() >= 2) { r.mapa = pf.fixo; r.peloFixo = true; }
    }

    private static Mapa tres(double[] a, double[] b, double[] c) {
        double area = (b[2] - a[2]) * (c[3] - a[3]) - (c[2] - a[2]) * (b[3] - a[3]);
        return Math.abs(area) < .02 ? null : Mapa.ajustar(Arrays.asList(a, b, c), false);
    }

    /** Em pé, sem espelho, inclinação até 30 graus e formato de monitor (de 4:3 a 16:9, com folga para foto de lado). */
    private static boolean razoavel(Mapa m) {
        double[] o = m.naFoto(0, 0), d = m.naFoto(1, 0), b = m.naFoto(0, 1), f = m.naFoto(1, 1);
        if ((d[0] - o[0]) * (b[1] - o[1]) - (d[1] - o[1]) * (b[0] - o[0]) <= 0) return false;
        if ((b[0] - f[0]) * (d[1] - f[1]) - (b[1] - f[1]) * (d[0] - f[0]) <= 0) return false;
        double p = m.proporcao();
        return Math.abs(m.giro()) < 30 && p > .9 && p < 2.6;
    }

    private static List<Integer> dentro(Mapa m, List<double[]> pares, List<Integer> dona, double folga) {
        List<Integer> r = new ArrayList<>();
        int ultima = -1; double erro = 9;
        for (int i = 0; i < pares.size(); i++) {
            double[] p = pares.get(i), t = m.naTela(p[0], p[1]);
            double e = Math.hypot(t[0] - p[2], t[1] - p[3]);
            if (e > folga) continue;
            if (dona.get(i) == ultima) { if (e < erro) { r.set(r.size() - 1, i); erro = e; } } // a mesma referência não conta duas vezes
            else { r.add(i); ultima = dona.get(i); erro = e; }
        }
        return r;
    }

    // ---------------------------------------------------------------- cores

    /** Cor do meio (mediana de cada canal) numa fileira da tela. */
    static int cor(Quadro q, Mapa m, double u0, double u1, double v) {
        int n = 48; int[][] c = new int[3][n]; int k = 0;
        for (int i = 0; i < n; i++) {
            double[] p = m.naFoto(u0 + (u1 - u0) * (i + .5) / n, v);
            int x = q.ponto(p[0], p[1]);
            if (x < 0) continue;
            c[0][k] = x >> 16; c[1][k] = x >> 8 & 255; c[2][k++] = x & 255;
        }
        if (k < n / 2) return -1;
        for (int[] z : c) Arrays.sort(z, 0, k);
        return c[0][k / 2] << 16 | c[1][k / 2] << 8 | c[2][k / 2];
    }

    static final double PASSO = .003;
    /** Cor de cada altura da coluna das opções, de cima para baixo. */
    static int[] coluna(Quadro q, Mapa m, Perfil p) {
        int n = (int) ((.985 - p.baseAbas - .008) / PASSO);
        int[] r = new int[n];
        for (int i = 0; i < n; i++) r[i] = cor(q, m, p.itemIni + .006, p.itemFim - .006, p.baseAbas + .008 + i * PASSO);
        return r;
    }

    /** {altura do centro, certeza} da faixa destacada, ou null. Marca reflexo se há um clarão alto demais para ser linha. */
    static double[] faixa(Quadro q, Mapa m, Perfil p, Leitura r) {
        int[] c = coluna(q, m, p);
        int[] luz = new int[c.length]; int k = 0;
        for (int x : c) if (x >= 0) luz[k++] = Quadro.luz(x);
        if (k < c.length * 2 / 3) return null;
        Arrays.sort(luz, 0, k);
        int fundo = luz[k * 3 / 10]; // não a do meio: um clarão grande pode cobrir mais da metade
        double corte = Math.max(22, p.contraste * .4);
        double melhor = 0, segunda = 0, centro = -1;
        for (int i = 0; i < c.length; ) {
            if (c[i] < 0 || Quadro.luz(c[i]) - fundo < corte) { i++; continue; }
            int f = i; double soma = 0;
            long red = 0, blue = 0;
            while (f < c.length && c[f] >= 0 && Quadro.luz(c[f]) - fundo >= corte) { soma += Quadro.luz(c[f]) - fundo; red += c[f] >> 16; blue += c[f] & 255; f++; }
            double alto = (f - i) * PASSO, forca = soma / (f - i);
            double azul = (blue - red) / (double) (f - i);
            if (alto > p.alturaLinha * 2.2) r.reflexo = true;
            else if (alto >= p.alturaLinha * .35) {
                int esperado = (p.corDestaque & 255) - (p.corDestaque >> 16 & 255);
                // cor bem diferente da esperada (lâmpada amarela refletida, por exemplo) vale menos
                double nota = forca * (Math.abs(azul - esperado) > 70 ? .5 : 1);
                if (nota > melhor) { segunda = melhor; melhor = nota; centro = p.baseAbas + .008 + (i + f - 1) / 2.0 * PASSO; }
                else segunda = Math.max(segunda, nota);
            }
            i = f;
        }
        if (centro < 0) return null;
        double certeza = Math.min(1, .45 + .55 * melhor / p.contraste);
        if (segunda > melhor * .6) certeza = Math.min(certeza, .4); // duas faixas parecidas: não dá para escolher
        if (r.reflexo) certeza *= .75;
        return new double[]{centro, certeza};
    }

    private void aba(Leitura r, Quadro q, Perfil p, List<P> ps) {
        double melhor = -1, segundo = -1; int qual = -1;
        for (int i = 0; i < Perfil.ABAS.length; i++) {
            double u0 = Perfil.LIMITES_ABAS[i] + .008, u1 = Perfil.LIMITES_ABAS[i + 1] - .008;
            int c = cor(q, r.mapa, u0, u1, p.topoAbas + (p.baseAbas - p.topoAbas) * .2);
            if (c < 0) continue;
            // a aba aberta é amarela no guia; se a cor mudar, ainda é a mais clara
            double nota = Quadro.luz(c) + ((c >> 16) + (c >> 8 & 255)) / 2.0 - (c & 255);
            if (nota > melhor) { segundo = melhor; melhor = nota; qual = i; } else segundo = Math.max(segundo, nota);
        }
        if (qual < 0) return;
        r.abaCerta = melhor - segundo > 40;
        StringBuilder lida = new StringBuilder();
        List<P> l = new ArrayList<>();
        for (P w : ps) if (w.v > p.topoAbas && w.v < p.baseAbas && (w.u0 + w.u1) / 2 > Perfil.LIMITES_ABAS[qual] && (w.u0 + w.u1) / 2 < Perfil.LIMITES_ABAS[qual + 1]) l.add(w);
        l.sort(Comparator.comparingDouble(w -> w.u0));
        for (P w : l) lida.append(lida.length() > 0 ? " " : "").append(w.p.texto);
        Dicionario.Achado a = dic.achar(lida.toString(), "A");
        // versão mais nova pode ter aba com outro nome: vale o que está escrito, se foi lido com firmeza
        r.aba = a != null ? a.verbete.nome : lida.length() > 2 && l.get(0).p.certeza > .8 ? lida.toString() : Perfil.ABAS[qual];
    }

    // ---------------------------------------------------------------- tudo junto

    Leitura ler(Quadro q, List<Palavra> ps, Perfil pf) {
        Leitura r = new Leitura();
        localizar(r, q, ps, pf);
        if (r.mapa == null) { r.pergunta = pergunta(solto(ps)); return r; }
        List<P> ws = new ArrayList<>();
        for (Palavra p : ps) ws.add(new P(p, r.mapa));
        aba(r, q, pf, ws);

        List<P> meio = new ArrayList<>(), ajuda = new ArrayList<>();
        for (P w : ws) {
            if (w.v < pf.baseAbas || w.v > .99) continue;
            if (w.u0 >= pf.painelIni - .005) { if (w.v > pf.ajudaTopo) ajuda.add(w); }
            else if (w.u0 > pf.itemIni - .012) meio.add(w);
        }
        for (List<P> l : fileiras(meio, pf)) { Leitura.Linha x = linha(l, pf); if (!x.inteira().isEmpty()) r.linhas.add(x); }
        StringBuilder s = new StringBuilder();
        for (List<P> l : fileiras(ajuda, pf)) for (P w : l) s.append(s.length() > 0 ? " " : "").append(w.p.texto);
        r.ajuda = s.toString();

        StringBuilder tudo = new StringBuilder();
        for (Leitura.Linha l : r.linhas) tudo.append(l.nome).append(' ').append(l.valor).append('\n');
        r.pergunta = pergunta(tudo.toString());

        double[] f = faixa(q, r.mapa, pf, r);
        if (f != null) {
            r.faixa = f[0]; r.certezaFaixa = (float) f[1];
            for (Leitura.Linha l : r.linhas) if (Math.abs(l.v - f[0]) < pf.alturaLinha * .6 && (r.destaque == null || Math.abs(l.v - f[0]) < Math.abs(r.destaque.v - f[0]))) r.destaque = l;
            r.certezaDestaque = r.destaque == null ? 0 : (float) f[1];
        } else porLinha(r, q, pf);
        if (r.peloFixo) r.certezaDestaque *= .85f;
        return r;
    }

    /** Lista de escolha em janela pequena: a faixa não atravessa a coluna, então compara o fundo de cada linha. Nunca passa de "talvez". */
    private void porLinha(Leitura r, Quadro q, Perfil p) {
        int n = r.linhas.size();
        if (n < 3) return;
        int[] luz = new int[n];
        for (int i = 0; i < n; i++) {
            Leitura.Linha l = r.linhas.get(i);
            double fora = p.alturaLinha * .42; // logo acima e abaixo das letras, para pegar o fundo
            int a = cor(q, r.mapa, p.valorIni - .05, p.valorFim, l.v - fora), b = cor(q, r.mapa, p.valorIni - .05, p.valorFim, l.v + fora);
            luz[i] = a < 0 || b < 0 ? 0 : (Quadro.luz(a) + Quadro.luz(b)) / 2;
        }
        int[] o = luz.clone(); Arrays.sort(o);
        if (o[n - 1] - o[n / 2] < p.contraste * .4 || o[n - 1] - o[n - 2] < 15) return;
        for (int i = 0; i < n; i++) if (luz[i] == o[n - 1]) { r.destaque = r.linhas.get(i); r.faixa = r.destaque.v; r.certezaDestaque = .45f; }
    }

    private static List<List<P>> fileiras(List<P> ps, Perfil pf) {
        ps.sort(Comparator.comparingDouble(w -> w.v));
        List<List<P>> r = new ArrayList<>();
        double v = -9; int n = 0;
        for (P w : ps) {
            if (Math.abs(w.v - v) < pf.alturaLinha * .5) { r.get(r.size() - 1).add(w); v = (v * n + w.v) / (n + 1); n++; }
            else { List<P> l = new ArrayList<>(); l.add(w); r.add(l); v = w.v; n = 1; }
        }
        for (List<P> l : r) l.sort(Comparator.comparingDouble(w -> w.u0));
        return r;
    }

    private Leitura.Linha linha(List<P> l, Perfil pf) {
        Leitura.Linha r = new Leitura.Linha();
        StringBuilder nome = new StringBuilder(), valor = new StringBuilder();
        float cn = 1, cv = 1; double soma = 0, fim = -1;
        for (P w : l) {
            soma += w.v / l.size();
            String t = w.p.texto;
            if (nome.length() == 0 && valor.length() == 0 && w.u0 < pf.itemIni + .02 && t.matches("[>\\u25B6\\u25BA\\u25B8\\u2023\\u203A»•]+")) { r.submenu = true; continue; }
            boolean ehValor = valor.length() > 0 || (w.u0 >= pf.valorIni - .012 && (fim < 0 || w.u0 - fim > .02));
            if (ehValor) { valor.append(valor.length() > 0 ? " " : "").append(t); cv = Math.min(cv, w.p.certeza); }
            else { nome.append(nome.length() > 0 ? " " : "").append(t); cn = Math.min(cn, w.p.certeza); }
            fim = w.u1;
        }
        r.v = soma;
        r.nome = nome.toString();
        r.valor = valor.toString().replaceAll("^\\[|\\]$", "").trim();
        if (r.nome.startsWith(">")) { r.submenu = true; r.nome = r.nome.substring(1).trim(); }
        Dicionario.Achado a = dic.achar(r.nome, "SIT"), b = dic.achar(r.valor, "V");
        if (a != null) { r.nome = a.verbete.nome; r.submenu |= a.verbete.tipo == 'S'; cn = certeza(cn, a.erros); }
        if (b != null) { r.valor = b.verbete.nome; cv = certeza(cv, b.erros); }
        r.certeza = Math.min(r.nome.isEmpty() ? 1 : cn, r.valor.isEmpty() ? 1 : cv);
        return r;
    }

    /** Nome conhecido e lido inteiro merece confiança mesmo com nota baixa; corrigido, um pouco menos. */
    private static float certeza(float c, int erros) { return Math.max(c, erros == 0 ? .8f : erros == 1 ? .7f : .55f); }

    private static String solto(List<Palavra> ps) {
        StringBuilder s = new StringBuilder();
        for (Palavra p : ps) s.append(p.texto).append(' ');
        return s.toString();
    }

    /** A pergunta da janela "Yes / No". Só o texto: qual dos dois está marcado não foi confirmado em nenhuma fonte. */
    private static String pergunta(String t) {
        String b = " " + t.toLowerCase(Locale.ROOT).replaceAll("[^a-z?]+", " ") + " ";
        if (!t.contains("?") || !b.contains(" yes ") || !b.contains(" no ")) return "";
        int fim = t.indexOf('?'), ini = t.lastIndexOf('\n', fim) + 1;
        return t.substring(ini, fim + 1).trim();
    }

    /** Linha destacada que o reconhecimento pulou (letra branca em faixa clara): recebe a segunda leitura, feita só na faixa. */
    void completar(Leitura r, List<Palavra> ps, Perfil pf) {
        if (r.mapa == null || r.faixa < 0) return;
        List<P> l = new ArrayList<>();
        for (Palavra p : ps) {
            P w = new P(p, r.mapa);
            if (Math.abs(w.v - r.faixa) < pf.alturaLinha * .6 && w.u0 > pf.itemIni - .012 && w.u0 < pf.painelIni - .005) l.add(w);
        }
        if (l.isEmpty()) return;
        l.sort(Comparator.comparingDouble(w -> w.u0));
        Leitura.Linha nova = linha(l, pf), velha = r.destaque;
        if (nova.nome.isEmpty() || (velha != null && nova.certeza <= velha.certeza)) return;
        if (velha != null) { if (nova.valor.isEmpty()) nova.valor = velha.valor; r.linhas.remove(velha); }
        nova.v = r.faixa;
        int i = 0;
        while (i < r.linhas.size() && r.linhas.get(i).v < nova.v) i++;
        r.linhas.add(i, nova);
        if (velha == null) r.certezaDestaque = r.certezaFaixa;
        r.destaque = nova;
    }
}
