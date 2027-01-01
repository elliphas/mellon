package br.somaparte.app;

import java.net.URLDecoder;
import java.util.ArrayList;
import java.util.Collection;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/** Só contas e decisões, sem Android: o auxiliar, a tela e os testes usam as mesmas. */
final class Regras {
    private Regras() {}
    static final String SPOTIFY = "com.spotify.music";

    // ---------------------------------------------------------------- quem vai para o celular

    /** O Android aceita 20 uids por mix (os outros são jogados fora sem aviso) e 50 mixes por política. */
    static final int POR_MIX = 20, MIXES = 50;
    /** O uid do próprio Bluetooth: mexer nele não serve para nada e pode atrapalhar a conexão. */
    static final int BLUETOOTH = 1002;

    /** Lê "package:nome uid:10123,99910123" (pm list packages -U). */
    static Map<String, Set<Integer>> lerPacotes(String saida) {
        Map<String, Set<Integer>> m = new LinkedHashMap<>();
        for (String l : saida.split("\n")) {
            Matcher x = Pattern.compile("^package:(\\S+)\\s+uid:([0-9,]+)\\s*$").matcher(l.trim());
            if (!x.find()) continue;
            Set<Integer> u = m.computeIfAbsent(x.group(1), k -> new LinkedHashSet<>());
            for (String s : x.group(2).split(",")) try { u.add(Integer.parseInt(s)); } catch (NumberFormatException e) { /* número fora do comum */ }
        }
        return m;
    }

    /** Todos menos o app da música. Os apps vêm antes dos uids do sistema, que são os menos importantes. Vazio se o app não está instalado. */
    static List<Integer> paraCelular(Map<String, Set<Integer>> pacotes, String musica) {
        Set<Integer> fica = pacotes.get(musica);
        if (fica == null || fica.isEmpty()) return new ArrayList<>();
        Set<Integer> apps = new LinkedHashSet<>(), sistema = new LinkedHashSet<>();
        for (Set<Integer> s : pacotes.values()) for (int u : s) {
            if (fica.contains(u) || u % 100000 == BLUETOOTH) continue;
            (u % 100000 >= 10000 ? apps : sistema).add(u);
        }
        apps.addAll(sistema);
        return new ArrayList<>(apps);
    }

    /** políticas, cada uma com mixes, cada mix com até 20 uids. */
    static List<List<List<Integer>>> dividir(Collection<Integer> uids) {
        List<List<List<Integer>>> r = new ArrayList<>();
        List<List<Integer>> politica = null;
        List<Integer> mix = null;
        for (int u : uids) {
            if (mix == null || mix.size() == POR_MIX) {
                if (politica == null || politica.size() == MIXES) { politica = new ArrayList<>(); r.add(politica); }
                mix = new ArrayList<>();
                politica.add(mix);
            }
            mix.add(u);
        }
        return r;
    }

    static List<Integer> faltam(Collection<Integer> todos, Collection<Integer> ja) {
        List<Integer> r = new ArrayList<>(todos);
        r.removeAll(new LinkedHashSet<>(ja));
        return r;
    }

    // ---------------------------------------------------------------- saídas de som

    static final int ALTO_FALANTE = 2;
    static boolean caixa(int tipo) { return tipo == 8 || tipo == 26 || tipo == 27 || tipo == 30; }
    static boolean celular(int tipo) { return tipo == ALTO_FALANTE || tipo == 24; }
    static String saida(int tipo) {
        switch (tipo) {
            case 1: return "alto-falante de ouvido";
            case 2: case 24: return "alto-falante do celular";
            case 3: case 4: return "fone com fio";
            case 7: return "Bluetooth de chamada";
            case 8: case 26: case 27: case 30: return "caixa Bluetooth";
            case 11: case 22: return "USB";
            case 18: return "telefonia";
            case 23: return "aparelho auditivo";
            default: return "saída tipo " + tipo;
        }
    }

    // ---------------------------------------------------------------- o que o auxiliar deve fazer

    static final String LIGADO = "ligado", SEM_CAIXA = "semcaixa", LIGACAO = "ligacao", FALHOU = "falhou", DESLIGADO = "desligado", LIGANDO = "ligando";
    /** Modo 1 é o telefone tocando: a voz continua no celular. Daí para cima é conversa, e quem manda é o Android. */
    static String querer(boolean caixa, boolean altoFalante, int modo) {
        return !caixa || !altoFalante ? SEM_CAIXA : modo >= 2 ? LIGACAO : LIGADO;
    }
    static final long SEM_CAIXA_MAX = 10 * 60_000L, SINAL_MAX = 60_000L;
    static final int TENTATIVAS = 4;
    static long espera(int falhas) { return falhas <= 0 ? 0 : 1000L << Math.min(falhas - 1, 5); }

    /** Volume mínimo no celular ao separar, para a voz nunca sair muda. -1 = já está bom. */
    static int volumeMinimo(int atual, int min, int max) {
        if (max <= min || (atual - min) * 100 >= 30 * (max - min)) return -1;
        return min + Math.round((max - min) * 0.4f);
    }
    static int volumePasso(int atual, int min, int max, boolean mais) {
        int p = Math.max(1, Math.round((max - min) / 10f));
        // nunca chega a zero pelo botão: a voz ficaria muda
        return Math.max(min + p, Math.min(max, atual + (mais ? p : -p)));
    }
    static int porCento(int atual, int min, int max) { return max <= min ? 0 : Math.round((atual - min) * 100f / (max - min)); }

    static String estado(String codigo, String detalhe) {
        switch (codigo) {
            case LIGANDO: return "Separando o som.";
            case LIGADO: return "Ligado. Só o Spotify sai na caixa. TalkBack e o resto ficam no celular.";
            case SEM_CAIXA: return "Esperando a caixa Bluetooth. Enquanto isso, o som está normal. Desisto depois de 10 minutos sem ela.";
            case LIGACAO: return "Em pausa por causa de uma ligação. Volto a separar quando ela acabar.";
            case FALHOU: return "Desligado, o som está normal. Motivo: " + ponto(detalhe);
            default: return "Desligado. O som está normal." + (detalhe == null || detalhe.isEmpty() ? "" : " " + ponto(detalhe));
        }
    }
    static String ponto(String s) { s = s == null ? "" : s.trim(); return s.isEmpty() || s.matches("(?s).*[.!?]$") ? s : s + "."; }

    /** Erro do Android em português, com o que fazer. */
    static String motivo(String e) {
        e = e == null ? "" : e;
        if (e.contains("SecurityException") || e.contains("Permission") || e.contains("permission")) return "o aparelho não deu ao Shizuku o poder de mudar a saída do som. Nas opções do desenvolvedor, ligue Depuração USB, Configurações de segurança, reinicie o Shizuku e tente de novo";
        if (e.contains("registerAudioPolicy=")) return "o sistema de som do aparelho recusou a separação (" + e.replaceAll("(?s).*(registerAudioPolicy=-?\\d+).*", "$1") + ")";
        if (e.contains("NoSuchMethod") || e.contains("ClassNotFound") || e.contains("NoSuchField")) return "esta versão do Android mudou a parte do som que eu uso (" + curto(e) + ")";
        return e.isEmpty() ? "o aparelho não disse o motivo" : curto(e);
    }
    static String curto(String s) { s = s.replace('\n', ' ').trim(); return s.length() > 200 ? s.substring(0, 200) + "..." : s; }

    // ---------------------------------------------------------------- links do Spotify

    enum Tipo { MUSICA, JAM, CURTO, NADA }
    static final class Link {
        final Tipo tipo; final String endereco, que, nome;
        Link(Tipo t, String e, String q, String n) { tipo = t; endereco = e; que = q; nome = n; }
    }
    private static final String ID = "([A-Za-z0-9]{6,64})", QUE = "(playlist|album|artist|track|show|episode|collection)";
    private static final Pattern WEB = Pattern.compile("https?://(?:open|play)\\.spotify\\.com/([^\\s?#]+)(\\S*)", Pattern.CASE_INSENSITIVE);
    private static final Pattern CURTO = Pattern.compile("https?://(?:spotify\\.link|spotify\\.app\\.link|spoti\\.fi)/[A-Za-z0-9_-]+(?:\\?\\S*)?", Pattern.CASE_INSENSITIVE);
    private static final Pattern URI = Pattern.compile("spotify:(?:user:[^:\\s]+:)?" + QUE + ":" + ID);
    private static final Pattern URI_JAM = Pattern.compile("spotify:socialsession:" + ID);

    /** Acha o primeiro link do Spotify dentro de um texto colado ou compartilhado. */
    static Link link(String texto) {
        String t = texto == null ? "" : texto.trim();
        Matcher m = URI_JAM.matcher(t);
        if (m.find()) return new Link(Tipo.JAM, m.group(), "Jam", "");
        m = URI.matcher(t);
        if (m.find()) return new Link(Tipo.MUSICA, "spotify:" + m.group(1) + ":" + m.group(2), que(m.group(1)), antes(t, m.start()));
        m = WEB.matcher(t);
        while (m.find()) {
            String c = m.group(1);
            try { c = URLDecoder.decode(c, "UTF-8"); } catch (Exception e) { /* fica como veio */ }
            Matcher p = Pattern.compile("(?:^|/)" + QUE + "/" + ID + "/?$").matcher(c);
            if (p.find()) return new Link(Tipo.MUSICA, "spotify:" + p.group(1) + ":" + p.group(2), que(p.group(1)), antes(t, m.start()));
            p = Pattern.compile("(?:^|/)(?:socialsession|jam)/" + ID + "/?$").matcher(c);
            if (p.find()) return new Link(Tipo.JAM, limpo(m.group()), "Jam", "");
        }
        m = CURTO.matcher(t);
        // o link curto não diz o que é; se o texto fala em Jam, é Jam
        if (m.find()) return new Link(Pattern.compile("\\bjam\\b", Pattern.CASE_INSENSITIVE).matcher(t.replace(m.group(), "")).find() ? Tipo.JAM : Tipo.CURTO, limpo(m.group()), "link", antes(t, m.start()));
        return new Link(Tipo.NADA, "", "", "");
    }
    private static String limpo(String u) { return u.replaceAll("[.,;:!)\\]}>\"']+$", ""); }
    private static String que(String q) {
        switch (q) { case "playlist": return "playlist"; case "album": return "álbum"; case "artist": return "artista"; case "track": return "música"; case "show": return "podcast"; case "episode": return "episódio"; default: return "coleção"; }
    }
    /** O texto antes do link vira sugestão de nome, se for curto. */
    private static String antes(String t, int ate) {
        String s = t.substring(0, ate).replace('\n', ' ').replaceAll("\\s+", " ").replaceAll("[\\s:–—-]+$", "").trim();
        return s.length() > 60 ? "" : s;
    }
}
