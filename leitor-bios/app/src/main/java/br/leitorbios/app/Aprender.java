package br.leitorbios.app;

import java.util.ArrayList;
import java.util.List;

/** Tira a calibração das imagens que a pessoa captou. */
final class Aprender {
    /** Uma captura do passo a passo. */
    static final class Captura {
        final Quadro q; final List<Palavra> ps; final Leitura r;
        Captura(Quadro q, List<Palavra> ps, Leitura r) { this.q = q; this.ps = ps; this.r = r; }
    }

    private final Perfil p = new Perfil();
    private int destaques;

    /**
     * Duas imagens da mesma tela, com uma seta para baixo no meio: a linha que acendeu é o destaque, a que apagou era o anterior.
     * Devolve null se aprendeu, ou o motivo de não ter aprendido.
     */
    String destaque(Captura antes, Captura depois) {
        if (antes.r.mapa == null || depois.r.mapa == null) return "Não reconheci a tela da BIOS nas duas imagens.";
        int[] a = Analise.coluna(antes.q, antes.r.mapa, p), b = Analise.coluna(depois.q, depois.r.mapa, p);
        double[] sobe = trecho(a, b), desce = trecho(b, a);
        if (sobe == null || desce == null) return "Não vi o destaque andar. Aperte a seta para baixo uma vez e tente de novo.";
        if (sobe[0] <= desce[0]) return "O destaque subiu ou deu a volta na lista. Escolha uma linha do meio e tente de novo.";
        int i = (int) sobe[1], cor = b[i], fundo = a[i];
        int contraste = Quadro.luz(cor) - Quadro.luz(fundo);
        // onde a barra começa e termina: anda na largura enquanto a cor for a do destaque
        double v = p.baseAbas + .008 + i * Analise.PASSO;
        double ini = -1, fim = -1, vIni = -1, vFim = -1;
        for (double u = .02; u < .98; u += .004) {
            int c = Analise.cor(depois.q, depois.r.mapa, u, u + .012, v), z = Analise.cor(antes.q, antes.r.mapa, u, u + .012, v);
            boolean acesa = c >= 0 && z >= 0 && Quadro.luz(c) - Quadro.luz(z) > contraste * .4;
            if (!acesa) continue;
            if (ini < 0) { ini = u; fim = u + .012; }
            else if (vIni < 0 && u - fim < .012) fim = u + .012;
            else if (vIni < 0) { vIni = u; vFim = u + .012; }
            else if (u - vFim < .012) vFim = u + .012;
        }
        if (ini < 0 || fim - ini < .12) return "Vi algo mudar, mas não uma linha inteira. Confira o enquadramento e tente de novo.";
        double peso = 1.0 / ++destaques;
        p.contraste = (int) Math.round(p.contraste * (destaques == 1 ? 0 : 1 - peso) + contraste * (destaques == 1 ? 1 : peso));
        p.corDestaque = cor; p.corFundo = fundo;
        p.alturaLinha = Math.max(.012, Math.min(.05, sobe[2] * Analise.PASSO));
        p.itemIni = ini; p.itemFim = Math.min(fim, vIni > 0 ? vIni : 1);
        if (vIni > 0 && vFim - vIni > .04) { p.valorIni = vIni; p.valorFim = vFim; }
        else if (p.valorIni < p.itemFim) p.valorIni = p.itemFim + .01;
        return null;
    }

    /** {posição do centro, índice do centro, altura em passos} do maior trecho que clareou de x para y. */
    private static double[] trecho(int[] x, int[] y) {
        int max = 0;
        for (int i = 0; i < Math.min(x.length, y.length); i++) if (x[i] >= 0 && y[i] >= 0) max = Math.max(max, Quadro.luz(y[i]) - Quadro.luz(x[i]));
        if (max < 18) return null;
        int melhorI = -1, melhorN = 0;
        for (int i = 0; i < Math.min(x.length, y.length); ) {
            int f = i;
            while (f < Math.min(x.length, y.length) && x[f] >= 0 && y[f] >= 0 && Quadro.luz(y[f]) - Quadro.luz(x[f]) > max * .5) f++;
            if (f - i > melhorN) { melhorN = f - i; melhorI = i; }
            i = Math.max(f, i + 1);
        }
        if (melhorN < 2) return null;
        int c = melhorI + (melhorN - 1) / 2;
        return new double[]{c, c, melhorN};
    }

    /** Junta tudo: palavras que ficam no mesmo lugar em várias abas viram referência, e guarda o lugar do celular. */
    Perfil terminar(List<Captura> cs, String quando) {
        List<Captura> bons = new ArrayList<>();
        for (Captura c : cs) if (c.r.mapa != null) bons.add(c);
        if (bons.isEmpty() || destaques == 0) return null;
        p.fixo = bons.get(bons.size() - 1).r.mapa;
        int minimo = Math.max(3, (bons.size() + 1) / 2);
        List<Perfil.Ancora> achadas = new ArrayList<>();
        if (bons.size() >= 3) for (int k = 0; k <= bons.size() - minimo; k++) for (Palavra w : bons.get(k).ps) {
            if (Dicionario.chave(w.texto).length() < 3 || w.certeza < .5f) continue;
            double[] t = bons.get(k).r.mapa.naTela(w.cx(), w.cy());
            if (t[0] < 0 || t[0] > 1 || t[1] < 0 || t[1] > 1) continue;
            boolean ja = false;
            for (Perfil.Ancora a : achadas) ja |= a.texto.equals(w.texto) && Math.hypot(a.u - t[0], a.v - t[1]) < .03;
            if (ja) continue;
            double su = 0, sv = 0; int n = 0;
            for (Captura c : bons) for (Palavra z : c.ps) if (z.texto.equals(w.texto)) {
                double[] o = c.r.mapa.naTela(z.cx(), z.cy());
                if (Math.hypot(o[0] - t[0], o[1] - t[1]) < .015) { su += o[0]; sv += o[1]; n++; break; }
            }
            if (n >= minimo) achadas.add(new Perfil.Ancora(w.texto, su / n, sv / n));
        }
        // as de fábrica continuam valendo onde as aprendidas não dizem nada
        if (achadas.size() >= 6) {
            for (Perfil.Ancora a : p.ancoras) {
                boolean ja = false;
                for (Perfil.Ancora b : achadas) ja |= Dicionario.chave(b.texto).equals(Dicionario.chave(a.texto)) && Math.hypot(a.u - b.u, a.v - b.v) < .03;
                if (!ja) achadas.add(a);
            }
            p.ancoras = achadas;
        }
        p.aprendido = true;
        p.quando = quando;
        return p;
    }
    int destaquesAprendidos() { return destaques; }
}
