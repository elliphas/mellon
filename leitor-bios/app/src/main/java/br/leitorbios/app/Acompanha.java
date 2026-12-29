package br.leitorbios.app;

import java.util.LinkedHashMap;
import java.util.Map;

/** Compara uma leitura com a anterior: fala só o que mudou e guarda as mudanças de valor vistas. */
final class Acompanha {
    static final class Mudanca {
        final String item, aba, antes; String depois;
        Mudanca(String item, String aba, String antes, String depois) { this.item = item; this.aba = aba; this.antes = antes; this.depois = depois; }
    }

    private final Frases f;
    /** Aba e opção, com o primeiro valor visto. */
    private final Map<String, String> primeiro = new LinkedHashMap<>();
    final Map<String, Mudanca> mudancas = new LinkedHashMap<>();

    private String candidata = "", faladaAba = "", faladaItem = "", faladoValor = "", faladaPergunta = "";
    private int vezes, semCerteza;
    private boolean avisouDuvida, avisouSaida;
    /** Palavra que a pessoa procura: avisa quando o destaque chega nela. */
    String procurada = "";

    Acompanha(Frases f) { this.f = f; }

    /** O que falar agora; vazio se nada mudou. Só acredita no que se repete em duas imagens seguidas. */
    String nova(Leitura r) {
        if (r.mapa == null && r.pergunta.isEmpty()) return "";
        if (!r.pergunta.isEmpty()) return pergunta(r);
        if (!r.certo()) {
            vezes = 0; candidata = "";
            if (++semCerteza < 4 || avisouDuvida) return "";
            avisouDuvida = true;
            faladaItem = ""; faladoValor = "";
            return aba(r) + f.destaque(r);
        }
        Leitura.Linha d = r.destaque;
        String agora = r.aba + "\n" + d.nome + "\n" + (relogio(d) ? "" : d.valor);
        if (!agora.equals(candidata)) { candidata = agora; vezes = 1; return ""; }
        if (++vezes < 2) return "";
        semCerteza = 0; avisouDuvida = false; faladaPergunta = "";
        anotar(r.aba, d);
        String s = aba(r);
        String v = relogio(d) ? "" : d.valor;
        if (!s.isEmpty() || !d.nome.equals(faladaItem)) {
            s += f.linha(d) + f.cuidado(d);
            if (!procurada.isEmpty() && Dicionario.chave(f.linha(d)).contains(Dicionario.chave(procurada))) { s = "Chegou em " + procurada + ". " + s; procurada = ""; }
        } else if (!v.equals(faladoValor)) s += "Agora " + (v.isEmpty() ? "sem valor" : f.valor(v)) + ".";
        faladaItem = d.nome; faladoValor = v;
        return s;
    }

    /** Relógio andando sozinho não é mudança da pessoa. */
    private static boolean relogio(Leitura.Linha d) { return d.valor.matches(".*\\d{1,2}:\\d{2}:\\d{2}.*"); }

    private String aba(Leitura r) {
        String s = "";
        if (r.abaCerta && !r.aba.equals(faladaAba)) { faladaAba = r.aba; s = f.aba(r.aba) + " "; if (!r.telaDeSair()) avisouSaida = false; }
        if (r.telaDeSair() && r.abaCerta && !avisouSaida) { avisouSaida = true; s += resumo() + " "; }
        return s;
    }

    private String pergunta(Leitura r) {
        if (!r.pergunta.equals(candidata)) { candidata = r.pergunta; vezes = 1; return ""; }
        if (++vezes < 2 || r.pergunta.equals(faladaPergunta)) return "";
        faladaPergunta = r.pergunta; faladaItem = "";
        return (r.telaDeSair() ? resumo() + " " : "") + "Pergunta na tela: " + r.pergunta + " As respostas são Yes, sim, e No, não. Não sei dizer qual está marcada.";
    }

    private void anotar(String aba, Leitura.Linha d) {
        if (d.valor.isEmpty() || d.nome.isEmpty() || relogio(d)) return;
        String k = aba + "\n" + d.nome, antes = primeiro.get(k);
        if (antes == null) { primeiro.put(k, d.valor); return; }
        if (antes.equals(d.valor)) mudancas.remove(k);
        else { Mudanca m = mudancas.get(k); if (m == null) mudancas.put(k, new Mudanca(d.nome, aba, antes, d.valor)); else m.depois = d.valor; }
    }

    void esquecer() { primeiro.clear(); mudancas.clear(); }
    /** Volta a falar tudo na próxima leitura. */
    void recomecar() { candidata = faladaAba = faladaItem = faladoValor = faladaPergunta = ""; vezes = semCerteza = 0; avisouDuvida = avisouSaida = false; }

    String resumo() {
        if (mudancas.isEmpty()) return "Não vi nenhuma mudança, mas posso ter perdido alguma.";
        StringBuilder s = new StringBuilder(mudancas.size() == 1 ? "Vi 1 mudança." : "Vi " + mudancas.size() + " mudanças.");
        for (Mudanca m : mudancas.values()) s.append(' ').append(m.item).append(", em ").append(m.aba).append(": de ").append(f.valor(m.antes)).append(" para ").append(f.valor(m.depois)).append('.');
        return s.append(" Posso ter perdido alguma. Confira antes de decidir.").toString();
    }
}
