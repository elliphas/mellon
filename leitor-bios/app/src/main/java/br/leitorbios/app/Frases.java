package br.leitorbios.app;

/** O que é falado. */
final class Frases {
    private final Dicionario dic;
    boolean traduzir = true;
    Frases(Dicionario d) { dic = d; }

    private String com(String nome, String tipos) {
        String t = traduzir ? dic.traduzir(nome, tipos) : "";
        return t.isEmpty() || Dicionario.chave(t).equals(Dicionario.chave(nome)) ? nome : nome + ", " + t;
    }
    String aba(String a) { return "Aba " + com(a, "A") + "."; }
    String nome(Leitura.Linha l) { return com(l.nome, "SIT"); }
    String valor(String v) { return com(v, "V"); }

    String linha(Leitura.Linha l) {
        StringBuilder s = new StringBuilder(l.nome.isEmpty() ? valor(l.valor) : nome(l));
        if (!l.nome.isEmpty() && !l.valor.isEmpty()) s.append(": ").append(valor(l.valor));
        if (l.submenu) s.append(". Abre submenu");
        return s.append('.').toString();
    }

    /** Aviso do que o Enter faz nas linhas perigosas; vazio nas outras. */
    String cuidado(Leitura.Linha l) {
        String k = Dicionario.chave(l.nome);
        if (k.startsWith("savechanges")) return " Cuidado: Enter aqui grava as mudanças.";
        if (k.equals("restoredefaults")) return " Cuidado: Enter aqui troca tudo pelo padrão de fábrica.";
        if (k.equals("resettosetupmode")) return " Cuidado: Enter aqui apaga as chaves da inicialização segura.";
        return "";
    }

    String destaque(Leitura r) {
        if (r.destaque == null) return "Não tenho certeza de qual linha está destacada." + (r.reflexo ? " Parece ter um reflexo na tela." : "");
        if (r.certo()) return linha(r.destaque) + cuidado(r.destaque);
        return (r.certezaDestaque < Leitura.CERTO ? "Não tenho certeza da linha. Talvez: " : "Não tenho certeza das letras. Parece: ") + linha(r.destaque) + (r.reflexo ? " Parece ter um reflexo na tela." : "");
    }

    String tela(Leitura r) {
        StringBuilder s = new StringBuilder();
        if (!r.aba.isEmpty()) s.append(r.abaCerta ? aba(r.aba) : "Não tenho certeza da aba, talvez " + r.aba + ".").append('\n');
        if (!r.pergunta.isEmpty()) s.append("Pergunta na tela: ").append(r.pergunta).append('\n');
        for (Leitura.Linha l : r.linhas) {
            if (l == r.destaque) s.append(r.certo() ? "Destacada: " : "Talvez destacada: ");
            s.append(l.certeza < .5f ? "Não tenho certeza: " : "").append(linha(l)).append('\n');
        }
        if (r.linhas.isEmpty()) s.append("Não li nenhuma linha.\n");
        return s.toString();
    }

    /** Onde o termo aparece na tela de agora, e onde o guia diz que ele fica. */
    String procurar(String termo, Leitura r) {
        String k = Dicionario.chave(termo);
        if (k.length() < 2) return "Escreva pelo menos duas letras.";
        StringBuilder s = new StringBuilder();
        if (r != null) for (Leitura.Linha l : r.linhas) {
            if (!Dicionario.chave(linha(l)).contains(k)) continue;
            s.append(s.length() == 0 ? "Nesta tela: " : " ").append(linha(l));
            if (l == r.destaque) s.append(r.certo() ? " É a linha destacada." : " Talvez seja a destacada.");
            else if (r.certo()) {
                int n = Math.abs(r.linhas.indexOf(l) - r.linhas.indexOf(r.destaque));
                s.append(l.v < r.destaque.v ? " Fica acima" : " Fica abaixo").append(" do destaque, até ").append(n).append(n == 1 ? " linha." : " linhas.");
            }
        }
        if (s.length() == 0) s.append("Não achei nesta tela.");
        int n = 0;
        for (Dicionario.Verbete v : dic.procurar(termo)) {
            if (v.caminho.isEmpty() || n++ >= 4) continue;
            s.append(" No guia, ").append(v.nome).append(" fica em ").append(v.caminho.replace(" (?)", ", mas isso não foi confirmado")).append('.');
        }
        return s.toString();
    }
}
