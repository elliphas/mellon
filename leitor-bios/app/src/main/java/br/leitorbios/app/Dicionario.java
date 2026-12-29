package br.leitorbios.app;

import java.util.ArrayList;
import java.util.List;
import java.util.Locale;

/** Nomes conhecidos da BIOS: corrige erro pequeno de leitura, traduz e diz o caminho. Na dúvida, não corrige. */
final class Dicionario {
    static final class Verbete {
        /** A aba, S submenu, I opção, V valor, T texto fixo. */
        final char tipo; final String nome, traducao, caminho;
        Verbete(char tipo, String nome, String traducao, String caminho) { this.tipo = tipo; this.nome = nome; this.traducao = traducao; this.caminho = caminho; }
    }
    static final class Achado {
        final Verbete verbete; final int erros;
        Achado(Verbete v, int erros) { verbete = v; this.erros = erros; }
    }

    final List<Verbete> tudo = new ArrayList<>();

    /** Uma linha por verbete: tipo;nome;tradução;caminho. Linha com # é comentário. */
    Dicionario(String arquivo) {
        for (String l : arquivo.split("\n")) {
            if (l.trim().isEmpty() || l.startsWith("#")) continue;
            String[] p = l.trim().split(";", -1);
            if (p.length >= 2) tudo.add(new Verbete(p[0].charAt(0), p[1], p.length > 2 ? p[2] : "", p.length > 3 ? p[3] : ""));
        }
    }

    /** Tira acento, sinais e espaços. */
    static String chave(String s) {
        String t = java.text.Normalizer.normalize(s, java.text.Normalizer.Form.NFD).replaceAll("\\p{M}", "").toLowerCase(Locale.ROOT);
        return t.replaceAll("[^a-z0-9#+]", "");
    }
    /** Junta letras e números que a câmera troca: 0 e o, 1 e l e i, 5 e s, 8 e b. */
    static String parecida(String chave) {
        return chave.replace('0', 'o').replace('1', 'l').replace('i', 'l').replace('5', 's').replace('8', 'b');
    }

    static int distancia(String a, String b, int limite) {
        if (Math.abs(a.length() - b.length()) > limite) return limite + 1;
        int[] ant = new int[b.length() + 1], at = new int[b.length() + 1];
        for (int j = 0; j <= b.length(); j++) ant[j] = j;
        for (int i = 1; i <= a.length(); i++) {
            at[0] = i;
            for (int j = 1; j <= b.length(); j++)
                at[j] = Math.min(Math.min(at[j - 1], ant[j]) + 1, ant[j - 1] + (a.charAt(i - 1) == b.charAt(j - 1) ? 0 : 1));
            int[] t = ant; ant = at; at = t;
        }
        return ant[b.length()];
    }

    /** Null se nada parecido, ou se dois nomes empatam. {@code tipos} vazio vale para todos. */
    Achado achar(String lido, String tipos) {
        String c = chave(lido);
        if (c.isEmpty()) return null;
        String p = parecida(c), numeros = c.replaceAll("[^0-9]", "");
        Verbete melhor = null; int menor = 99; boolean empate = false;
        for (Verbete v : tudo) {
            if (!tipos.isEmpty() && tipos.indexOf(v.tipo) < 0) continue;
            String k = chave(v.nome);
            int d;
            if (k.equals(c)) d = 0;
            else if (parecida(k).equals(p)) d = 1;
            else {
                // número diferente é outra opção (S3 e S5, IPv4 e IPv6): nunca "corrige" para o vizinho
                if (!numeros.equals(k.replaceAll("[^0-9]", ""))) continue;
                int limite = Math.max(c.length(), k.length()) / 6;
                if (limite == 0) continue;
                d = distancia(p, parecida(k), limite);
                if (d > limite) continue;
                d++;
            }
            if (d < menor) { menor = d; melhor = v; empate = false; }
            else if (d == menor && !chave(melhor.nome).equals(k)) empate = true;
        }
        return melhor == null || empate ? null : new Achado(melhor, menor);
    }

    String traduzir(String nome, String tipos) {
        Achado a = achar(nome, tipos);
        return a == null ? "" : a.verbete.traducao;
    }

    /** Busca por nome em inglês ou pela tradução, para dizer onde a opção fica. */
    List<Verbete> procurar(String termo) {
        List<Verbete> r = new ArrayList<>();
        String c = chave(termo);
        if (c.length() < 2) return r;
        for (Verbete v : tudo) if ("ISA".indexOf(v.tipo) >= 0 && (chave(v.nome).contains(c) || chave(v.traducao).contains(c))) r.add(v);
        return r;
    }
}
