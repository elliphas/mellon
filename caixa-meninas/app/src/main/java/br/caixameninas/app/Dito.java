package br.caixameninas.app;

import java.text.Normalizer;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.regex.Pattern;

/**
 * O que um aviso falado diz, sem Android (testado por testes/DitoTeste.java). Cada fala é {de quem é a voz, frase}.
 * Curto: quem e o quê. O conteúdo só entra se a pessoa ligou, e nunca quando parece ter segredo.
 */
final class Dito {
    /** A voz dos avisos do próprio app, em Vozes. O traço baixo não cabe em apelido de assistente. */
    static final String APP = "_avisos";
    static final String NAO_LEIO = " Este conteúdo eu não leio em voz alta: veja no app.";
    private static final int TRECHO = 240;
    private Dito() { }

    /** De uma hora até a outra, podendo passar da meia-noite. Horas iguais, ou fora do relógio: sem silêncio. */
    static boolean noSilencio(int hora, int de, int ate) {
        if (de == ate || de < 0 || ate < 0) return false;
        return de < ate ? hora >= de && hora < ate : hora >= de || hora < ate;
    }

    private static final Pattern RESERVADO = Pattern.compile("senha|chave|token|cofre|trava|trancad|destranc|liberacao|procuracao|password|credencia|segredo|digital|\\bpin\\b|\\bcodigos?\\b|\\bcvv\\b|cloudflare|bearer"),
            COMPRIDO = Pattern.compile("\\d[\\d .-]{4,}\\d|(?=\\S*\\d)(?=\\S*[a-z])[a-z0-9_+/=-]{10,}");
    /** Na dúvida, é segredo: melhor calar um recado comum do que falar uma senha. */
    static boolean reservado(String t) {
        String s = Normalizer.normalize(t, Normalizer.Form.NFD).replaceAll("\\p{M}", "").toLowerCase(java.util.Locale.ROOT);
        return RESERVADO.matcher(s).find() || COMPRIDO.matcher(s).find();
    }
    private static String trecho(String t) {
        String s = t.trim().replaceAll("\\s+", " ");
        if (s.length() <= TRECHO) return s;
        int f = s.lastIndexOf(' ', TRECHO);
        return s.substring(0, f < 1 ? TRECHO : f) + ". Continua no app.";
    }
    private static String fim(String t) { String s = t.trim(); return s.isEmpty() || s.matches("(?s).*[.!?]") ? s : s + "."; }
    static String juntar(List<String> l) { return l.size() < 2 ? String.join("", l) : String.join(", ", l.subList(0, l.size() - 1)) + " e " + l.get(l.size() - 1); }

    /** novas: {nome de quem trouxe, assunto}. */
    static String[] decisoes(List<String[]> novas, boolean ler) {
        List<String> nomes = new ArrayList<>(), assuntos = new ArrayList<>();
        for (String[] d : novas) { if (!nomes.contains(d[0])) nomes.add(d[0]); assuntos.add(d[1]); }
        String t = novas.size() == 1 ? "Uma decisão espera você, de " + nomes.get(0) + "." : novas.size() + " decisões esperam você, de " + juntar(nomes) + ".";
        if (ler) { String a = juntar(assuntos); t += reservado(a) ? NAO_LEIO : " Sobre " + fim(trecho(a)); }
        return new String[]{APP, t};
    }
    /** novos, do mais antigo ao mais novo: {apelido, nome, assunto, texto}. Uma fala por assistente, na voz dela. outros: há mais no app, que não se diz o que é. */
    static List<String[]> recados(List<String[]> novos, boolean outros, boolean ler) {
        Map<String, List<String[]>> por = new LinkedHashMap<>();
        for (String[] r : novos) por.computeIfAbsent(r[0], k -> new ArrayList<>()).add(r);
        List<String[]> l = new ArrayList<>();
        for (List<String[]> x : por.values()) {
            String[] r = x.get(x.size() - 1);
            String t = r[1] + ": " + (x.size() == 1 ? "um recado para você." : x.size() + " recados para você.");
            if (ler) t += reservado(r[2] + " " + r[3]) ? NAO_LEIO : (x.size() == 1 ? " Sobre " : " O último, sobre ") + fim(trecho(r[2])) + " " + fim(trecho(r[3]));
            l.add(new String[]{r[0], t});
        }
        if (outros && !l.isEmpty()) l.add(new String[]{APP, "Há outro aviso no app."});
        return l;
    }
    /** cairam: nome e motivo. */
    static String[] servidores(Map<String, String> cairam, List<String> voltaram, boolean ler) {
        StringBuilder t = new StringBuilder();
        if (!cairam.isEmpty()) {
            t.append("Fora do ar: ").append(juntar(new ArrayList<>(cairam.keySet()))).append(".");
            if (ler) for (Map.Entry<String, String> e : cairam.entrySet()) if (!reservado(e.getValue())) t.append(" ").append(cairam.size() == 1 ? "Motivo" : e.getKey()).append(": ").append(fim(e.getValue()));
        }
        if (!voltaram.isEmpty()) t.append(t.length() > 0 ? " " : "").append("De volta ao ar: ").append(juntar(voltaram)).append(".");
        return new String[]{APP, t.toString()};
    }
    /** falhas: nome e motivo. */
    static String[] compilacoes(Map<String, String> falhas, boolean ler) {
        StringBuilder t = new StringBuilder(falhas.size() == 1 ? "Uma compilação falhou: " : falhas.size() + " compilações falharam: ").append(juntar(new ArrayList<>(falhas.keySet()))).append(".");
        if (ler) for (Map.Entry<String, String> e : falhas.entrySet()) if (!reservado(e.getValue())) t.append(" ").append(falhas.size() == 1 ? "" : e.getKey() + ": ").append(fim(trecho(e.getValue())));
        return new String[]{APP, t.toString()};
    }
}
