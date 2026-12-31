package br.caixameninas.app;

import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.time.format.DateTimeFormatter;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;

/** Monta o texto do resumo e do histórico, e calcula a próxima entrega. Só conta e copia o que veio da caixa: não interpreta nada. Sem Android, para testar no computador. */
final class Relato {
    static final class Recado {
        final int n; final String assunto, titulo, autor, texto; final List<String> para; final long quando;
        Recado(int n, String assunto, String titulo, String autor, List<String> para, String texto, long quando) { this.n = n; this.assunto = assunto; this.titulo = titulo; this.autor = autor; this.para = para; this.texto = texto; this.quando = quando; }
    }
    static final class Consenso {
        final int n; final String titulo, por, estado, proposta, vai, semVolta, resposta; final boolean respondida; final long quando, decidido;
        Consenso(int n, String titulo, String por, String estado, boolean respondida, String proposta, String vai, String semVolta, String resposta, long quando, long decidido) { this.n = n; this.titulo = titulo; this.por = por; this.estado = estado; this.respondida = respondida; this.proposta = proposta; this.vai = vai; this.semVolta = semVolta; this.resposta = resposta; this.quando = quando; this.decidido = decidido; }
        boolean espera() { return estado.equals("esperando") || estado.equals("pergunta"); }
    }
    /** O que a caixa entregou, do mais antigo para o mais novo. fechados: ids dos assuntos fechados; assuntos: todos os ids conhecidos. */
    static final class Caixa {
        final List<Recado> recados = new ArrayList<>(); final List<Consenso> consensos = new ArrayList<>(); final List<String> assuntos = new ArrayList<>(), fechados = new ArrayList<>();
    }

    private static final Locale BR = new Locale("pt", "BR");
    private final ZoneId fuso;
    /** apelido e nome de cada assistente, na ordem do cadastro */
    private final Map<String, String> nomes;
    Relato(ZoneId fuso, Map<String, String> nomes) { this.fuso = fuso; this.nomes = nomes; }

    String data(long t) { return DateTimeFormatter.ofPattern("d 'de' MMMM 'de' yyyy 'às' HH:mm", BR).format(Instant.ofEpochMilli(t).atZone(fuso)); }
    private String nome(String q) { return nomes.containsKey(q) ? nomes.get(q) : q.equals("dono") ? "Você" : q.equals("caixa") ? "A caixa" : q; }
    private static String conta(int n, String um, String varios) { return n + " " + (n == 1 ? um : varios); }
    private static String juntar(List<String> l) { return l.size() < 2 ? String.join("", l) : String.join(", ", l.subList(0, l.size() - 1)) + " e " + l.get(l.size() - 1); }
    private static boolean dentro(long t, long desde, long ate) { return t > desde && t <= ate; }

    /** A caixa apaga os mais antigos. Se o primeiro que ela ainda tem não é o número 1 e já cai dentro do período, falta um pedaço antes dele. */
    String falta(Caixa c, long desde) {
        String s = "";
        if (!c.recados.isEmpty() && c.recados.get(0).n > 1 && c.recados.get(0).quando > desde) s += "Atenção: está incompleto. A caixa já apagou os recados de antes de " + data(c.recados.get(0).quando) + ". ";
        if (!c.consensos.isEmpty() && c.consensos.get(0).n > 1 && c.consensos.get(0).quando > desde) s += "Atenção: faltam consensos. A caixa já apagou os de antes de " + data(c.consensos.get(0).quando) + ".";
        return s.trim();
    }

    private void comeco(List<String> l, String titulo, Caixa c, long desde, long ate) {
        l.add(titulo);
        l.add((desde > 0 ? "De " + data(desde) + " até " : "Tudo o que a caixa guarda, até ") + data(ate) + ".");
        String falta = falta(c, desde);
        if (!falta.isEmpty()) l.add(falta);
        l.add("");
    }

    String resumo(Caixa c, long desde, long ate) {
        List<String> l = new ArrayList<>();
        comeco(l, "Caixa das Meninas, resumo da conversa", c, desde, ate);
        Map<String, List<Recado>> porAssunto = new LinkedHashMap<>();
        Map<String, Integer> porAutor = new LinkedHashMap<>();
        for (String q : nomes.keySet()) porAutor.put(q, 0);
        porAutor.put("dono", 0);
        int n = 0;
        for (Recado r : c.recados) {
            if (!dentro(r.quando, desde, ate)) continue;
            n++;
            porAutor.merge(r.autor, 1, Integer::sum);
            List<Recado> a = porAssunto.remove(r.assunto); // sai e volta: quem falou por último fica no fim
            if (a == null) a = new ArrayList<>();
            a.add(r);
            porAssunto.put(r.assunto, a);
        }
        if (n == 0) l.add("Nenhum recado neste período.");
        else {
            List<String> quem = new ArrayList<>();
            for (Map.Entry<String, Integer> e : porAutor.entrySet()) if (e.getValue() > 0) quem.add(e.getKey().equals("dono") ? conta(e.getValue(), "seu", "seus") : e.getValue() + (e.getKey().equals("caixa") ? " da caixa" : " de " + nome(e.getKey())));
            l.add(conta(n, "recado", "recados") + ", em " + conta(porAssunto.size(), "assunto", "assuntos") + ": " + juntar(quem) + ".");
            l.add("");
            l.add("ASSUNTOS, do mais recente para o mais antigo");
            l.add("");
            List<List<Recado>> v = new ArrayList<>(porAssunto.values());
            for (int i = v.size() - 1; i >= 0; i--) {
                List<Recado> a = v.get(i);
                Recado u = a.get(a.size() - 1);
                l.add(u.titulo + ". " + conta(a.size(), "recado", "recados") + ". Quem falou por último: " + nome(u.autor) + ", em " + data(u.quando) + "." + (c.fechados.contains(u.assunto) ? " Assunto fechado." : c.assuntos.contains(u.assunto) ? " Assunto aberto." : ""));
                l.add("");
            }
        }
        List<String> aprovados = new ArrayList<>(), recusados = new ArrayList<>(), esperando = new ArrayList<>(), publicar = new ArrayList<>();
        for (Consenso k : c.consensos) {
            if (k.espera()) esperando.add(k.titulo + ", de " + nome(k.por) + ", desde " + data(k.quando) + (k.estado.equals("esperando") ? "" : k.respondida ? ". Responderam a sua pergunta" : ". Você perguntou, e ainda não responderam"));
            else if (!dentro(k.decidido, desde, ate)) continue;
            else if (k.por.equals("dono")) publicar.add(k.titulo + ", em " + data(k.decidido));
            else if (k.estado.equals("aprovado")) aprovados.add(k.titulo + ", em " + data(k.decidido));
            else if (k.estado.equals("recusado")) recusados.add(k.titulo + ", em " + data(k.decidido));
        }
        if (n == 0) l.add("");
        l.add("CONSENSOS");
        l.add("");
        parte(l, "Aprovados no período", aprovados);
        parte(l, "Recusados no período", recusados);
        parte(l, "Esperando você, na hora deste resumo", esperando);
        if (!publicar.isEmpty()) parte(l, "Pedidos seus de publicar", publicar);
        return String.join("\r\n", l).trim() + "\r\n";
    }
    private static String estado(Consenso x) { return x.estado.equals("substituido") ? "trocado por outro mais novo" : x.estado.equals("esperando") ? "esperando você" : x.estado.equals("pergunta") ? "você perguntou, e " + (x.respondida ? "responderam" : "ainda não responderam") : x.estado; }
    private static void parte(List<String> l, String nome, List<String> itens) {
        l.add(nome + ": " + (itens.isEmpty() ? "nenhum." : itens.size() + "."));
        for (String i : itens) l.add(i + ".");
        l.add("");
    }

    String historico(Caixa c, long desde, long ate) {
        List<String> l = new ArrayList<>(), r = new ArrayList<>(), k = new ArrayList<>();
        int nr = 0, nk = 0;
        for (Recado x : c.recados) {
            if (!dentro(x.quando, desde, ate)) continue;
            nr++;
            List<String> para = new ArrayList<>();
            for (String q : x.para) para.add(q.equals("dono") ? "você" : nome(q));
            r.add(data(x.quando) + ". " + nome(x.autor) + " para " + juntar(para) + ". Assunto: " + x.titulo + ".");
            r.add(x.texto);
            r.add("");
        }
        for (Consenso x : c.consensos) {
            if (!x.espera() && !dentro(x.quando, desde, ate) && !dentro(x.decidido, desde, ate)) continue;
            nk++;
            k.add(x.titulo + ". Estado: " + estado(x) + (x.decidido > 0 ? ", em " + data(x.decidido) : "") + ".");
            k.add("Proposta: " + x.proposta);
            k.add("Vai ao ar: " + x.vai);
            k.add("Não tem volta: " + x.semVolta);
            if (!x.resposta.isEmpty()) k.add("Sua resposta: " + x.resposta);
            k.add("");
        }
        comeco(l, "Caixa das Meninas, histórico", c, desde, ate);
        l.add(conta(nr, "recado", "recados") + ", " + conta(nk, "consenso", "consensos") + ". Os que ainda esperam você entram mesmo se forem mais antigos.");
        l.add("");
        l.add("RECADOS");
        l.add("");
        l.addAll(r);
        l.add("CONSENSOS");
        l.add("");
        l.addAll(k);
        return String.join("\r\n", l).trim() + "\r\n";
    }

    // ------------------------------------------------------------------ quando
    /**
     * A entrega depois de base. semana: 0 é qualquer dia; de 1 (segunda) a 7 (domingo), espera chegar esse dia.
     * Na primeira, com dia da semana escolhido, vai no primeiro que vier, sem esperar o intervalo inteiro.
     */
    long proxima(long base, int dias, int semana, int hora, boolean primeira) {
        LocalDate d = Instant.ofEpochMilli(base).atZone(fuso).toLocalDate().plusDays(primeira && semana > 0 ? 1 : dias);
        while (semana > 0 && d.getDayOfWeek().getValue() != semana) d = d.plusDays(1);
        return d.atTime(hora, 0).atZone(fuso).toInstant().toEpochMilli();
    }
    /** A última hora marcada que já passou. Celular desligado por várias: conta uma só, e o ritmo continua o mesmo. */
    long marcada(long base, int dias, int semana, int hora, boolean primeira, long agora) {
        for (long p; (p = proxima(base, dias, semana, hora, primeira)) <= agora; primeira = false) base = p;
        return base;
    }
}
