package br.leitorbios.app;

import java.util.ArrayList;
import java.util.List;

/** O que foi entendido de uma imagem. */
final class Leitura {
    static final class Linha {
        String nome = "", valor = "";
        double v;
        /** Certeza das letras, de 0 a 1 (a pior das palavras, corrigida quando o nome é conhecido). */
        float certeza = 1;
        boolean submenu;
        String inteira() { return valor.isEmpty() ? nome : nome.isEmpty() ? valor : nome + ": " + valor; }
    }

    /** Achou o monitor na foto e sabe onde fica cada parte? */
    Mapa mapa;
    /** Referências encontradas. */
    int referencias;
    boolean peloFixo;
    String aba = "";
    boolean abaCerta;
    final List<Linha> linhas = new ArrayList<>();
    /** A linha destacada; null se não achou. */
    Linha destaque;
    /** Certeza de que ESTA é a linha destacada, de 0 a 1. */
    float certezaDestaque;
    /** Centro da faixa destacada na altura da tela; menor que 0 se não há faixa. */
    double faixa = -1;
    float certezaFaixa;
    boolean reflexo;
    String ajuda = "";
    /** Pergunta na tela, como a de salvar antes de sair. Vazio se não há. */
    String pergunta = "";

    static final float CERTO = .6f;
    boolean certo() { return destaque != null && certezaDestaque >= CERTO && destaque.certeza >= .5f; }

    boolean telaDeSair() {
        String p = pergunta.toLowerCase(java.util.Locale.ROOT);
        return aba.equals("Save & Exit") || p.contains("save") || p.contains("exit") || p.contains("reset") || p.contains("quit");
    }
}
