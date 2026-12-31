package br.caixameninas.app;

import java.util.Arrays;
import java.util.Collections;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/** O que os avisos falados dizem, e o que nunca dizem. Roda por testes/testar_fala.js. */
public class DitoTeste {
    static int n = 0;
    static void ok(boolean c, String nome) { if (!c) { System.out.println("FALHOU: " + nome); System.exit(1); } n++; }
    static void igual(String a, String b) { ok(a.equals(b), "\n  veio: " + a + "\n  era:  " + b); }
    static String[] r(String de, String nome, String assunto, String texto) { return new String[]{de, nome, assunto, texto}; }

    public static void main(String[] a) {
        ok(Dito.noSilencio(23, 22, 7) && Dito.noSilencio(0, 22, 7) && Dito.noSilencio(6, 22, 7) && !Dito.noSilencio(7, 22, 7) && !Dito.noSilencio(21, 22, 7) && Dito.noSilencio(22, 22, 7), "silêncio que passa da meia-noite");
        ok(Dito.noSilencio(13, 13, 15) && !Dito.noSilencio(15, 13, 15) && !Dito.noSilencio(3, 5, 5) && !Dito.noSilencio(3, -1, 7), "silêncio de dia, e nenhum");

        igual(Dito.decisoes(Collections.singletonList(new String[]{"Claude", "Tela de abertura"}), false)[1], "Uma decisão espera você, de Claude.");
        String[] d = Dito.decisoes(Arrays.asList(new String[]{"Claude", "Tela"}, new String[]{"Ana", "Som"}, new String[]{"Ana", "Cor"}), true);
        ok(d[0].equals(Dito.APP), "decisão sai na voz do app"); igual(d[1], "3 decisões esperam você, de Claude e Ana. Sobre Tela, Som e Cor.");
        igual(Dito.decisoes(Collections.singletonList(new String[]{"Claude", "Trocar o token da loja"}), true)[1], "Uma decisão espera você, de Claude." + Dito.NAO_LEIO);

        List<String[]> l = Dito.recados(Arrays.asList(r("muse", "Muse", "Almoço", "Já saiu"), r("claude", "Claude", "Testes", "Passaram todos."), r("muse", "Muse", "Compras", "Falta pão")), false, false);
        ok(l.size() == 2 && l.get(0)[0].equals("muse") && l.get(1)[0].equals("claude"), "uma fala por assistente, na voz dela");
        igual(l.get(0)[1], "Muse: 2 recados para você."); igual(l.get(1)[1], "Claude: um recado para você.");
        l = Dito.recados(Arrays.asList(r("muse", "Muse", "Almoço", "Já saiu"), r("claude", "Claude", "Testes", "Passaram todos."), r("muse", "Muse", "Compras", "Falta pão")), true, true);
        igual(l.get(0)[1], "Muse: 2 recados para você. O último, sobre Compras. Falta pão."); igual(l.get(1)[1], "Claude: um recado para você. Sobre Testes. Passaram todos.");
        ok(l.get(2)[0].equals(Dito.APP) && !l.get(2)[1].matches("(?i).*(caixa|trava|senha).*"), "o aviso da caixa não diz o que é");
        ok(Dito.recados(Collections.emptyList(), true, true).isEmpty(), "só aviso da caixa: nada é falado");
        String longo = Dito.recados(Collections.singletonList(r("muse", "Muse", "Longo", "palavra ".repeat(400))), false, true).get(0)[1];
        ok(longo.length() < 330 && longo.endsWith("Continua no app."), "texto longo é cortado");

        // na dúvida, cala
        for (String t : new String[]{"A senha é lua verde", "a SENHA mestra", "Minha Senhá", "chaves novas", "Token novo", "está no cofre", "a trava ligou", "Liberação aberta", "procuração", "o código é três sóis", "PIN 1234", "ligue 11 98765-4321", "use abc123def456", "sk_live-9f8e7d6c5b", "Cloudflare"})
            { ok(Dito.reservado(t), "devia calar: " + t); String f = Dito.recados(Collections.singletonList(r("muse", "Muse", "Oi", t)), false, true).get(0)[1]; igual(f, "Muse: um recado para você." + Dito.NAO_LEIO); }
        for (String t : new String[]{"Os testes passaram.", "Publiquei a versão 0.10 às 18:30", "Faltam 3 apps", "O rapina voou", "https://exemplo.test"}) ok(!Dito.reservado(t), "devia ler: " + t);

        Map<String, String> c = new LinkedHashMap<>(); c.put("Loja", "não respondeu a tempo");
        igual(Dito.servidores(c, Collections.emptyList(), false)[1], "Fora do ar: Loja."); igual(Dito.servidores(c, Collections.singletonList("Mesa"), true)[1], "Fora do ar: Loja. Motivo: não respondeu a tempo. De volta ao ar: Mesa.");
        igual(Dito.servidores(Collections.emptyMap(), Arrays.asList("Loja", "Mesa"), false)[1], "De volta ao ar: Loja e Mesa.");
        c.clear(); c.put("Gerar APK do Orfeu", "Parou no passo Testar: faltou um arquivo");
        igual(Dito.compilacoes(c, false)[1], "Uma compilação falhou: Gerar APK do Orfeu."); igual(Dito.compilacoes(c, true)[1], "Uma compilação falhou: Gerar APK do Orfeu. Parou no passo Testar: faltou um arquivo.");
        c.put("Loja", "Falta o segredo CLOUDFLARE_API_TOKEN no repositório."); ok(!Dito.compilacoes(c, true)[1].contains("CLOUDFLARE"), "motivo com segredo não é lido");
        System.out.println("Frases dos avisos falados: " + n + " conferências, tudo certo.");
    }
}
