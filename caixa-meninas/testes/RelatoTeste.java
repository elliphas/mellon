package br.caixameninas.app;

import java.time.LocalDateTime;
import java.time.ZoneId;
import java.util.List;

/** Roda pelo testar_tela.js, junto com app/.../Relato.java. */
public class RelatoTeste {
    static final ZoneId Z = ZoneId.of("America/Recife");
    static int n = 0;
    static void ok(boolean c, String nome) { if (!c) { System.out.println("FALHOU: " + nome); System.exit(1); } n++; }
    static void tem(String t, String parte) { ok(t.contains(parte), "falta: " + parte + "\n" + t); }
    static void naoTem(String t, String parte) { ok(!t.contains(parte), "sobra: " + parte + "\n" + t); }
    static long em(int mes, int dia, int hora) { return LocalDateTime.of(2027, mes, dia, hora, 0).atZone(Z).toInstant().toEpochMilli(); }
    static Relato.Recado rec(int n, String s, String autor, String para, long q) { return new Relato.Recado(n, "s" + s, "Assunto " + s, autor, List.of(para.split(",")), "texto " + n, q); }
    static Relato.Consenso con(int n, String por, String estado, boolean resp, long quando, long decidido) { return new Relato.Consenso(n, "Consenso " + n, por, estado, resp, "p", "v", "s", "", quando, decidido); }
    static java.util.Map<String, String> nomes() { java.util.Map<String, String> m = new java.util.LinkedHashMap<>(); m.put("claude", "Claude"); m.put("muse", "Muse"); return m; }
    public static void main(String[] a) {
        Relato r = new Relato(Z, nomes());
        Relato.Caixa c = new Relato.Caixa();
        c.recados.add(rec(1, "1", "claude", "muse", em(1, 1, 8)));
        c.recados.add(rec(2, "2", "claude", "muse,dono", em(1, 9, 8)));
        c.recados.add(rec(3, "1", "claude", "muse", em(1, 10, 8)));
        c.recados.add(rec(4, "2", "muse", "claude", em(1, 11, 8)));
        c.recados.add(rec(5, "3", "dono", "claude,muse", em(1, 11, 9)));
        c.assuntos.addAll(List.of("s1", "s2"));
        c.fechados.add("s2");
        c.consensos.add(con(1, "claude", "aprovado", false, em(1, 1, 8), em(1, 9, 8)));
        c.consensos.add(con(2, "claude", "aprovado", false, em(1, 1, 8), em(1, 2, 8)));
        c.consensos.add(con(3, "muse", "recusado", false, em(1, 9, 8), em(1, 10, 8)));
        c.consensos.add(con(4, "muse", "esperando", false, em(1, 1, 8), 0));
        c.consensos.add(con(5, "claude", "pergunta", true, em(1, 9, 8), 0));
        c.consensos.add(con(6, "dono", "aprovado", false, em(1, 10, 8), em(1, 10, 8)));
        c.consensos.add(con(7, "claude", "substituido", false, em(1, 10, 8), 0));
        String t = r.resumo(c, em(1, 8, 9), em(1, 12, 9));
        tem(t, "De 8 de janeiro de 2027 às 09:00 até 12 de janeiro de 2027 às 09:00.");
        tem(t, "4 recados, em 3 assuntos: 2 de Claude, 1 de Muse e 1 seu.");
        tem(t, "Assunto 2. 2 recados. Quem falou por último: Muse, em 11 de janeiro de 2027 às 08:00. Assunto fechado.");
        tem(t, "Assunto 1. 1 recado. Quem falou por último: Claude, em 10 de janeiro de 2027 às 08:00. Assunto aberto.");
        ok(t.indexOf("Assunto 3.") < t.indexOf("Assunto 2.") && t.indexOf("Assunto 2.") < t.indexOf("Assunto 1."), "do mais recente para o mais antigo");
        tem(t, "Aprovados no período: 1.\r\nConsenso 1, em 9 de janeiro");
        tem(t, "Recusados no período: 1.\r\nConsenso 3");
        tem(t, "na hora deste resumo: 2.\r\nConsenso 4, de Muse, desde 1 de janeiro");
        tem(t, "Responderam a sua pergunta.");
        tem(t, "Pedidos seus de publicar: 1.\r\nConsenso 6");
        for (String x : new String[]{"Consenso 2", "Consenso 7", "texto", "incompleto", ".."}) naoTem(t, x);
        t = r.resumo(c, em(1, 20, 9), em(1, 27, 9));
        tem(t, "Nenhum recado neste período.");
        tem(t, "Aprovados no período: nenhum.");
        t = r.historico(c, em(1, 8, 9), em(1, 12, 9));
        tem(t, "4 recados, 6 consensos.");
        tem(t, "Consenso 7. Estado: trocado por outro mais novo.");
        naoTem(t, "Consenso 2.");
        tem(t, "9 de janeiro de 2027 às 08:00. Claude para Muse e você. Assunto: Assunto 2.\r\ntexto 2\r\n");
        naoTem(t, "texto 1\r");
        ok(t.indexOf("texto 2") < t.indexOf("texto 5"), "histórico em ordem");
        tem(r.historico(c, 0, em(1, 12, 9)), "Tudo o que a caixa guarda, até 12 de janeiro");
        // a caixa já apagou os mais antigos
        c.recados.remove(0);
        naoTem(r.resumo(c, em(1, 9, 9), em(1, 12, 9)), "incompleto");
        tem(r.resumo(c, em(1, 8, 9), em(1, 12, 9)), "está incompleto. A caixa já apagou os recados de antes de 9 de janeiro");
        tem(r.historico(c, 0, em(1, 12, 9)), "está incompleto");
        c.consensos.remove(0);
        tem(r.historico(c, 0, em(1, 12, 9)), "faltam consensos");
        ok(r.resumo(new Relato.Caixa(), 0, em(1, 1, 9)).contains("Nenhum recado"), "caixa vazia");

        // quando: 1 de janeiro de 2027 é sexta
        ok(r.proxima(em(1, 1, 15), 7, 0, 9, true) == em(1, 8, 9), "sete dias depois, na hora");
        ok(r.proxima(em(1, 1, 15), 7, 1, 9, true) == em(1, 4, 9), "a primeira vai na primeira segunda");
        ok(r.proxima(em(1, 4, 9), 7, 1, 9, false) == em(1, 11, 9), "depois, toda segunda");
        ok(r.proxima(em(1, 4, 9), 30, 1, 9, false) == em(2, 8, 9), "trinta dias e a segunda seguinte");
        ok(r.proxima(em(1, 1, 23), 1, 0, 0, false) == em(1, 2, 0), "todo dia à meia-noite");
        ok(r.marcada(em(1, 4, 9), 7, 1, 9, false, em(1, 11, 8)) == em(1, 4, 9), "antes da hora, nada");
        long m = r.marcada(em(1, 4, 9), 7, 1, 9, false, em(2, 3, 20));
        ok(m == em(2, 1, 9) && r.proxima(m, 7, 1, 9, false) == em(2, 8, 9), "um mês desligado: conta uma vez, e o ritmo continua");
        System.out.println("Resumo e histórico: " + n + " conferências, tudo certo.");
    }
}
