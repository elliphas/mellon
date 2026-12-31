package br.caixameninas.app;

import java.util.List;

/** Transforma o que o GitHub mostra sem conta em uma frase. Sem nada do Android, para testar no computador (testes/SinalTeste.java). */
final class Motivo {
    private Motivo() { }

    /** O primeiro erro que o próprio fluxo escreveu; "saiu com código 1" não explica nada e não conta. */
    static String doFluxo(List<String> erros) {
        for (String e : erros) {
            String t = e == null ? "" : e.replaceAll("\\s+", " ").trim();
            if (t.isEmpty() || t.matches("(?i)process completed with exit code \\d+\\.?")) continue;
            if (t.length() > 220) { int k = t.lastIndexOf(' ', 220); t = t.substring(0, k < 1 ? 220 : k); }
            return t.replaceAll("[.;: ]+$", "");
        }
        return "";
    }

    static String etapa(String passo) {
        String p = passo == null ? "" : passo.trim();
        if (p.contains("gradlew")) return "montar o APK";
        return p.replaceFirst("^Run ", "");
    }

    static String frase(String passo, String erro) {
        String e = etapa(passo);
        if (e.isEmpty()) return erro.isEmpty() ? "O GitHub não mostrou o passo nem o motivo." : "Motivo: " + erro + ".";
        return "Parou no passo " + e + (erro.isEmpty() ? ". O fluxo não escreveu o motivo em lugar público." : ": " + erro + ".");
    }

    /** O erro do instalador do Android, em português. */
    static String instalar(int estado, String m) {
        String t = m == null ? "" : m;
        if (t.contains("VERSION_DOWNGRADE")) return "o Android não aceita uma versão menor por cima da instalada";
        if (t.contains("UPDATE_INCOMPATIBLE") || t.contains("INCONSISTENT_CERTIFICATES")) return "o app instalado foi assinado com outra chave. Só dá para trocar desinstalando, o que apaga os dados dele";
        if (t.contains("INSUFFICIENT_STORAGE") || estado == 6) return "falta espaço no celular";
        if (t.contains("DEVELOPER_VERIFICATION") || t.toLowerCase(java.util.Locale.ROOT).contains("developer verification")) return "o Android só aceita app de quem se registrou no Google, e este não é registrado";
        if (t.contains("VERIFICATION_FAILURE") || t.contains("VERIFICATION_TIMEOUT")) return "a verificação do Android, que é o Play Protect, barrou o app";
        if (t.contains("USER_RESTRICTED")) return "o HyperOS barrou a instalação por este caminho";
        if (estado == 2) return "o Android bloqueou a instalação" + (t.isEmpty() ? "" : ": " + t);
        if (estado == 7) return "este app não serve para este celular";
        if (estado == 5) return "o app instalado entra em conflito com este";
        return t.isEmpty() ? "o Android não disse o motivo" : t;
    }
}
