package br.somaparte.app;

import java.util.*;

public class TestarRegras {
    static int n, ruim;
    static void e(String que, Object certo, Object veio) { n++; if (!Objects.equals(certo, veio)) { ruim++; System.out.println("FALHOU " + que + ": esperava " + certo + ", veio " + veio); } }
    public static void main(String[] a) {
        StringBuilder s = new StringBuilder("package:com.spotify.music uid:10200,99910200\npackage:android uid:1000\npackage:com.android.bluetooth uid:1002\npackage:com.google.android.marvin.talkback uid:10050\npackage:mesmo.uid uid:10200\nlixo qualquer\n");
        for (int i = 0; i < 1100; i++) s.append("package:app.n").append(i).append(" uid:").append(11000 + i).append('\n');
        Map<String, Set<Integer>> p = Regras.lerPacotes(s.toString());
        List<Integer> u = Regras.paraCelular(p, Regras.SPOTIFY);
        e("spotify fica fora", false, u.contains(10200) || u.contains(99910200));
        e("bluetooth fica fora", false, u.contains(1002));
        e("talkback entra primeiro", 10050, u.get(0));
        e("sistema no fim", 1000, u.get(u.size() - 1));
        e("total", 1102, u.size());
        List<List<List<Integer>>> d = Regras.dividir(u);
        e("políticas", 2, d.size());
        Set<Integer> todos = new HashSet<>();
        for (List<List<Integer>> q : d) { e("até 50 mixes", true, q.size() <= 50); for (List<Integer> m : q) { e("até 20 por mix", true, m.size() <= 20 && !m.isEmpty()); todos.addAll(m); } }
        e("nenhum uid perdido", new HashSet<>(u), todos);
        e("sem spotify não separa", 0, Regras.paraCelular(Regras.lerPacotes("package:x uid:10001"), Regras.SPOTIFY).size());
        e("app novo", Arrays.asList(7), Regras.faltam(Arrays.asList(5, 7), Arrays.asList(5, 9)));
        e("lista vazia", 0, Regras.dividir(new ArrayList<>()).size());

        e("com caixa", Regras.LIGADO, Regras.querer(true, true, 0));
        e("tocando o telefone", Regras.LIGADO, Regras.querer(true, true, 1));
        e("ligação", Regras.LIGACAO, Regras.querer(true, true, 2));
        e("chamada de app", Regras.LIGACAO, Regras.querer(true, true, 3));
        e("sem caixa", Regras.SEM_CAIXA, Regras.querer(false, true, 0));
        e("sem alto-falante", Regras.SEM_CAIXA, Regras.querer(true, false, 0));
        e("espera cresce", true, Regras.espera(1) == 1000 && Regras.espera(3) == 4000 && Regras.espera(50) == 32000);

        e("volume zero sobe", 6, Regras.volumeMinimo(0, 0, 15));
        e("volume bom fica", -1, Regras.volumeMinimo(8, 0, 15));
        e("faixa da xiaomi", 60, Regras.volumeMinimo(10, 0, 150));
        e("nunca mudo", true, Regras.volumePasso(1, 0, 15, false) > 0);
        e("teto", 15, Regras.volumePasso(15, 0, 15, true));
        e("por cento", 50, Regras.porCento(75, 0, 150));

        String id = "37i9dQZF1DXcBWIGoYBM5M";
        e("web", "spotify:playlist:" + id, Regras.link("https://open.spotify.com/playlist/" + id + "?si=abc123").endereco);
        e("intl", "spotify:playlist:" + id, Regras.link("https://open.spotify.com/intl-pt/playlist/" + id).endereco);
        e("usuário", "spotify:playlist:" + id, Regras.link("https://open.spotify.com/user/fulano/playlist/" + id).endereco);
        e("uri antiga", "spotify:playlist:" + id, Regras.link("spotify:user:fulano:playlist:" + id).endereco);
        Regras.Link k = Regras.link("Forró da sexta: https://open.spotify.com/album/" + id + "?si=1");
        e("nome sugerido", "Forró da sexta", k.nome); e("álbum", "álbum", k.que);
        k = Regras.link("Bora https://open.spotify.com/socialsession/5sQ0abcdef?si=9 agora");
        e("jam", Regras.Tipo.JAM, k.tipo); e("jam link", "https://open.spotify.com/socialsession/5sQ0abcdef?si=9", k.endereco);
        e("jam uri", Regras.Tipo.JAM, Regras.link("spotify:socialsession:5sQ0abcdef").tipo);
        e("curto", Regras.Tipo.CURTO, Regras.link("https://spotify.link/AbC123xyz").tipo);
        e("curto de jam", Regras.Tipo.JAM, Regras.link("Entre na minha Jam do Spotify: https://spotify.link/AbC123xyz").tipo);
        e("curto com ponto", "https://spotify.link/AbC123xyz", Regras.link("veja https://spotify.link/AbC123xyz.").endereco);
        for (String x : new String[]{"", null, "https://exemplo.com/playlist/" + id, "https://open.spotify.com.golpe.com/playlist/" + id, "https://open.spotify.com/", "spotify:playlist:"}) e("nada: " + x, Regras.Tipo.NADA, Regras.link(x).tipo);

        e("segurança explicada", true, Regras.motivo("SecurityException: x").contains("Configurações de segurança"));
        e("recusa explicada", true, Regras.motivo("Exception: registerAudioPolicy=-1").contains("registerAudioPolicy=-1"));
        e("frase sem ponto dobrado", true, Regras.estado(Regras.FALHOU, "caiu.").endsWith("caiu."));
        e("sinal tem som", true, Sinal.notas().length == 33600 && Sinal.notas()[300] != 0);
        System.out.println((n - ruim) + " de " + n + " certos");
        if (ruim > 0) System.exit(1);
    }
}
