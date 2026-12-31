package br.caixameninas.app;

import java.util.regex.Matcher;
import java.util.regex.Pattern;

/** Traduz a resposta de um servidor em "no ar" ou no motivo da queda. Sem nada do Android, para testar no computador (testes/SinalTeste.java). */
final class Sinal {
    final boolean ok;
    final String motivo, versao;

    private Sinal(boolean ok, String motivo, String versao) { this.ok = ok; this.motivo = motivo; this.versao = versao; }
    private static Sinal caiu(String motivo) { return new Sinal(false, motivo, ""); }

    /** marca é o texto que só este servidor responde, do cadastro. Vazia: basta responder. */
    static Sinal ler(String marca, int codigo, String corpo) {
        String t = corpo == null ? "" : corpo;
        if (codigo == 200) {
            if (!t.contains(marca)) return caiu("o endereço respondeu, mas não é este servidor. Confira o endereço");
            if (Pattern.compile("\"restaurando\"\\s*:\\s*true").matcher(t).find()) return caiu("está voltando de uma cópia de segurança");
            Matcher m = Pattern.compile("\"versao\"\\s*:\\s*\"([^\"\\\\]{1,40})\"").matcher(t);
            return new Sinal(true, "", m.find() ? m.group(1) : "");
        }
        if (Pattern.compile("(?<!\\d)1027(?!\\d)").matcher(t).find() && codigo >= 400) return caiu("acabou o limite do plano grátis de hoje, que zera às 21 horas de Brasília");
        if (Pattern.compile("(?<!\\d)1101(?!\\d)").matcher(t).find() && codigo >= 500) return caiu("o programa do servidor falhou por dentro");
        if (codigo >= 300 && codigo < 400) return caiu("o endereço leva para outro lugar. Confira o endereço");
        if (codigo == 404) return caiu("não há servidor publicado neste endereço, ou ele é antigo demais para esta pergunta");
        if (codigo == 401 || codigo == 403) return caiu("o acesso foi bloqueado, código " + codigo);
        if (codigo == 429) return caiu("recebeu pedidos demais agora");
        if (codigo == 503) return caiu("está publicado, mas o armazenamento não respondeu");
        return caiu("respondeu com o erro " + codigo);
    }

    static String falha(Exception e) {
        if (e instanceof java.net.UnknownHostException) return "o endereço não existe. Confira o endereço";
        if (e instanceof java.net.SocketTimeoutException) return "não respondeu a tempo";
        if (e instanceof javax.net.ssl.SSLException) return "a conexão segura falhou";
        return "a conexão caiu";
    }
}
