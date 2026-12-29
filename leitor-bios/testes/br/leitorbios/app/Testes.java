package br.leitorbios.app;

import java.nio.file.Files;
import java.nio.file.Paths;
import java.util.ArrayList;
import java.util.List;

public final class Testes {
    static int feitos, falhas;
    static Analise an; static Dicionario dic; static Frases fr;

    static void ok(boolean c, String o, Object... veio) {
        feitos++;
        if (!c) { falhas++; System.out.println("FALHOU: " + o + (veio.length > 0 ? " | veio: " + veio[0] : "")); }
    }
    static Leitura ler(Tela.Foto f) { return ler(f, new Perfil()); }
    static Leitura ler(Tela.Foto f, Perfil p) { return an.ler(f.q, f.ps, p); }

    static Tela usb(int destaque, String legado) {
        String[][] o = {{"Legacy USB Support", legado}, {"Legacy USB3.0 Support", "Enabled"}, {"XHCI Hand-off", "Enabled"}, {"EHCI Hand-off", "Disabled"}};
        Tela t = new Tela(1).cinza(0, "USB Configuration");
        for (int i = 0; i < 4; i++) t.opcao(9 + i, o[i][0], o[i][1], i == destaque);
        return t.ajuda("Enables Legacy USB", "support. AUTO option", "disables legacy", "support if no USB");
    }
    static Tela sair(int d) {
        return new Tela(6).cinza(0, "Save Options").opcao(1, "Discard Changes and Exit", null, d == 0).opcao(2, "Save Changes and Reset", null, d == 1).opcao(4, "Restore Defaults", null, d == 2);
    }

    static void destaque() {
        for (int d = 0; d < 4; d++) {
            Leitura r = ler(usb(d, "Enabled").foto());
            ok(r.certo() && r.destaque.nome.equals(new String[]{"Legacy USB Support", "Legacy USB3.0 Support", "XHCI Hand-off", "EHCI Hand-off"}[d]), "linha destacada " + d, fr.destaque(r));
            ok(r.destaque != null && r.destaque.valor.equals(d == 3 ? "Disabled" : "Enabled"), "valor da linha " + d);
            ok(r.aba.equals("Advanced") && r.abaCerta, "aba Advanced", r.aba);
            ok(r.ajuda.startsWith("Enables Legacy USB support. AUTO"), "ajuda", r.ajuda);
        }
        for (int a = 0; a < 7; a++) { Leitura r = ler(new Tela(a).cinza(0, "Boot Configuration").opcao(1, "Fast Boot", "Disabled", true).foto()); ok(r.aba.equals(Perfil.ABAS[a]) && r.abaCerta, "aba " + a, r.aba); }
        // torto, longe, de lado, escuro, com ruído
        double[][] fotos = {{1920, 1080, 1500, 6, 60, -30, 0, .8, 6}, {1920, 1080, 1300, -10, -100, 40, 0, .5, 6}, {1920, 1080, 1500, 2, 0, 0, .15, .7, 5}, {1920, 1080, 1500, -3, 0, 0, -.2, 1, 8}, {1080, 1920, 1020, 1, 0, 100, 0, .8, 4}};
        for (double[] f : fotos) for (int d = 0; d < 4; d++) {
            Leitura r = ler(usb(d, "Auto").foto((int) f[0], (int) f[1], f[2], f[3], f[4], f[5], f[6], f[7], (int) f[8]));
            ok(r.certo() && Math.abs(r.destaque.v - (157 + 19 * (9 + d)) / 768.0) < .008, "foto torta giro " + f[3] + " perspectiva " + f[6] + " linha " + d, fr.destaque(r) + " ref " + r.referencias);
        }
    }

    static void duvida() {
        Leitura r = ler(usb(-1, "Enabled").foto());
        ok(!r.certo() && r.destaque == null, "sem destaque não chuta", fr.destaque(r));
        ok(fr.destaque(r).startsWith("Não tenho certeza"), "fala a dúvida");
        r = ler(usb(1, "Enabled").opcao(16, "Fast Boot", "Disabled", true).foto());
        ok(!r.certo(), "duas linhas destacadas: dúvida", fr.destaque(r));
        r = ler(usb(-1, "Enabled").clarao().foto());
        ok(!r.certo() && r.reflexo, "clarão não é destaque", fr.destaque(r));
        // letras ruins numa opção desconhecida
        Tela t = new Tela(3); t.certeza = .2f; t.opcao(3, "Xpto qwerty", "zzz", true);
        r = ler(t.foto());
        ok(!r.certo() && fr.destaque(r).contains("certeza das letras"), "letras ruins: dúvida", fr.destaque(r));
        // foto de outra coisa
        List<Palavra> ps = new ArrayList<>();
        for (int i = 0; i < 30; i++) ps.add(new Palavra("palavra" + i, i * 40, 100 + i * 20, i * 40 + 35, 115 + i * 20, .9f));
        r = an.ler(new Quadro(1920, 1080, new int[1920 * 1080]), ps, new Perfil());
        ok(r.mapa == null && r.linhas.isEmpty(), "outra coisa não vira BIOS");
        // a linha destacada não foi lida, e a segunda leitura completa
        Tela.Foto f = usb(2, "Auto").foto(); List<Palavra> faixa = new ArrayList<>();
        Leitura inteira = ler(f);
        for (Palavra p : new ArrayList<>(f.ps)) if (Math.abs(inteira.mapa.naTela(p.cx(), p.cy())[1] - inteira.destaque.v) < .01 && inteira.mapa.naTela(p.cx(), p.cy())[0] < .75) { f.ps.remove(p); faixa.add(p); }
        r = ler(f);
        ok(r.faixa > 0 && r.destaque == null && !r.certo(), "faixa sem letras: dúvida");
        an.completar(r, faixa, new Perfil());
        ok(r.certo() && r.destaque.nome.equals("XHCI Hand-off") && r.destaque.valor.equals("Enabled"), "segunda leitura da faixa", fr.destaque(r));
        r = new Leitura(); r.faixa = -1; an.completar(r, faixa, new Perfil());
        ok(r.destaque == null, "sem faixa não completa");
    }

    static void dicionario() {
        String[][] certos = {{"SVM Mcde", "SVM Mode"}, {"Fast Bo0t", "Fast Boot"}, {"Legacy U5B Support", "Legacy USB Support"}, {"Restore Defau1ts", "Restore Defaults"}, {"lOMMU", "IOMMU"}};
        for (String[] c : certos) { Dicionario.Achado a = dic.achar(c[0], "I"); ok(a != null && a.verbete.nome.equals(c[1]), "corrige " + c[0], a == null ? null : a.verbete.nome); }
        ok(dic.achar("IPv5 PXE Support", "I") == null, "número diferente não corrige");
        ok(dic.achar("Boot Option #4", "I") == null, "opção 4 não vira 3");
        ok(dic.achar("Enabled", "V").verbete.nome.equals("Enabled") && dic.achar("Disabled", "V").verbete.nome.equals("Disabled"), "ligado e desligado não se misturam");
        for (String x : new String[]{"Dnabled", "Eisabled", "abled"}) { Dicionario.Achado a = dic.achar(x, "V"); ok(a == null || x.equals("Dnabled") && a.verbete.nome.equals("Enabled") || x.equals("Eisabled") && a.verbete.nome.equals("Disabled"), "não troca ligado por desligado: " + x, a == null ? null : a.verbete.nome); }
        ok(dic.procurar("virtualização").get(0).caminho.equals("Advanced, CPU Configuration"), "procura em português");
        java.util.Set<String> ja = new java.util.HashSet<>();
        for (Dicionario.Verbete v : dic.tudo) { ok("ASIVT".indexOf(v.tipo) >= 0 && ja.add(v.tipo + v.nome), "verbete repetido ou tipo errado: " + v.nome); ok(dic.achar(v.nome, "" + v.tipo) != null, "verbete se acha: " + v.nome); }
    }

    static String duas(Acompanha a, Tela.Foto f) { String s = a.nova(ler(f)); return s + a.nova(ler(f)); }

    static void mudancas() {
        Acompanha a = new Acompanha(fr);
        ok(a.nova(ler(usb(0, "Enabled").foto())).isEmpty(), "uma imagem só não fala");
        String s = a.nova(ler(usb(0, "Enabled").foto()));
        ok(s.contains("Aba Advanced") && s.contains("Legacy USB Support") && s.contains("ligado"), "fala aba e linha", s);
        ok(duas(a, usb(0, "Enabled").foto()).isEmpty(), "igual não repete");
        s = duas(a, usb(0, "Disabled").foto());
        ok(s.equals("Agora Disabled, desligado."), "só o valor novo", s);
        s = duas(a, usb(1, "Disabled").foto());
        ok(!s.contains("Aba") && s.startsWith("Legacy USB3.0"), "só a linha nova", s);
        a.nova(ler(usb(2, "Disabled").foto()));
        ok(duas(a, usb(1, "Disabled").foto()).isEmpty(), "piscada de uma imagem não fala");
        s = duas(a, sair(1).foto());
        ok(s.indexOf("Vi 1 mudança") > 0 && s.indexOf("de Enabled, ligado para Disabled, desligado") > 0 && s.indexOf("Vi 1 mudança") < s.indexOf("Save Changes"), "ao sair, mudanças antes da linha", s);
        ok(s.contains("Cuidado") && !s.toLowerCase().contains("pressione") && !s.toLowerCase().contains("aperte"), "avisa do Enter e não manda salvar", s);
        ok(!duas(a, sair(2).foto()).contains("mudança"), "resumo uma vez só");
        duas(a, usb(0, "Enabled").foto());
        ok(a.mudancas.isEmpty(), "voltou ao valor antigo: não é mudança");
        ok(duas(a, sair(0).foto()).contains("Não vi nenhuma mudança, mas posso"), "sem mudança, sem promessa");
        // dúvida é dita uma vez, e só depois de insistir
        Leitura d = ler(usb(-1, "Enabled").foto()); StringBuilder t = new StringBuilder(); int n = 0;
        for (int i = 0; i < 9; i++) { String x = a.nova(d); if (!x.isEmpty()) { n++; t.append(x); } }
        ok(n == 1 && t.toString().contains("Não tenho certeza"), "dúvida uma vez", n + " " + t);
        // relógio andando
        a = new Acompanha(fr);
        for (int i = 0; i < 6; i++) { s = a.nova(ler(new Tela(0).opcao(15, "System Time", "[00:00:2" + i + "]", true).foto())); ok(s.isEmpty() || i == 1, "relógio não fala sozinho " + i, s); }
        ok(a.mudancas.isEmpty(), "relógio não é mudança");
        // pergunta de salvar
        a = new Acompanha(fr); duas(a, usb(0, "Enabled").foto()); duas(a, usb(0, "Auto").foto());
        s = duas(a, usb(0, "Auto").solto(17, 300, "Save configuration and reset?").solto(19, 300, "Yes").solto(19, 420, "No").foto());
        ok(s.startsWith("Vi 1 mudança") && s.contains("Save configuration and reset?") && s.contains("Não sei dizer qual"), "pergunta: mudanças antes", s);
        // procurada
        a.procurada = "xhci"; s = duas(a, usb(2, "Auto").foto());
        ok(s.startsWith("Chegou em xhci"), "avisa ao chegar", s);
        s = fr.procurar("ehci", ler(usb(0, "Auto").foto()));
        ok(s.contains("Nesta tela") && s.contains("abaixo do destaque, até 3") && s.contains("Advanced, USB Configuration"), "procurar", s);
    }

    static void enquadrar() {
        Object[][] c = {{1700, 0, 0, 0, Enquadrar.BOM}, {1700, 0, -300, 0, "Mais para a esquerda."}, {1700, 0, 300, 0, "Mais para a direita."}, {1700, 0, 0, 200, "Mais para baixo."}, {1700, 0, 0, -120, "Mais para cima."},
            {2300, 0, 0, 0, "Afaste um pouco."}, {900, 0, 0, 0, "Aproxime um pouco."}, {1400, 12, 0, 0, "Gire o celular para a direita, como um volante."}, {1400, -12, 0, 0, "Gire o celular para a esquerda, como um volante."}};
        for (Object[] x : c) {
            Tela.Foto f = usb(0, "Auto").foto(1920, 1080, (int) x[0], (int) x[1], (int) x[2], (int) x[3], 0, .8, 3);
            String d = Enquadrar.dica(f.q, f.ps, ler(f));
            ok(d.equals(x[4]), "enquadrar: " + x[4], d);
        }
        ok(Enquadrar.dica(new Quadro(1920, 1080, new int[1920 * 1080]), new ArrayList<>(), new Leitura()).startsWith("Está tudo escuro"), "escuro");
    }

    static void guia() {
        Guia g = new Guia();
        ok(g.nova("Afaste um pouco.", false, 0).isEmpty() && g.nova("Afaste um pouco.", false, 300).equals("Afaste um pouco."), "dica só quando se repete");
        ok(g.nova("Afaste um pouco.", false, 3000).isEmpty() && !g.nova("Afaste um pouco.", false, 7400).isEmpty(), "repete depois de 7 segundos");
        g.nova(Enquadrar.BOM, false, 9500);
        ok(g.nova(Enquadrar.BOM, false, 9800).equals(Enquadrar.BOM) && g.nova(Enquadrar.BOM, false, 90000).isEmpty(), "tela inteira é dito uma vez");
        g.nova("Mais para cima.", true, 90300);
        ok(!g.nova("Mais para cima.", true, 90600).isEmpty() && g.nova("Mais para cima.", true, 110000).isEmpty(), "lendo bem, a dica é rara");
    }

    static void aprender() {
        Aprender ap = new Aprender(); List<Aprender.Captura> cs = new ArrayList<>();
        // monitor com outras cores e contraste menor, celular parado e um pouco torto
        double[] p = {1500, 3, 20, 10, .05, .55, 4};
        java.util.function.Function<Tela, Aprender.Captura> cap = t -> { Tela.Foto f = t.foto(1920, 1080, p[0], p[1], p[2], p[3], p[4], p[5], (int) p[6]); return new Aprender.Captura(f.q, f.ps, ler(f)); };
        for (int i = 0; i < 7; i++) cs.add(cap.apply(new Tela(i).opcao(3, "Fast Boot", "Auto", true)));
        ok(ap.terminar(cs, "x") == null, "sem destaque aprendido não termina");
        ok(ap.destaque(cap.apply(usb(1, "Auto")), cap.apply(usb(1, "Auto"))) != null, "destaque parado é recusado");
        ok(ap.destaque(cap.apply(usb(2, "Auto")), cap.apply(usb(1, "Auto"))) != null, "destaque subindo é recusado");
        String m = ap.destaque(cap.apply(usb(0, "Auto")), cap.apply(usb(1, "Auto")));
        ok(m == null, "aprende o destaque", m);
        m = ap.destaque(cap.apply(usb(1, "Auto")), cap.apply(usb(2, "Auto")));
        ok(m == null && ap.destaquesAprendidos() == 2, "segunda vez", m);
        Perfil f = ap.terminar(cs, "29/12/2026");
        ok(f != null && Math.abs(f.itemIni - .110) < .01 && Math.abs(f.itemFim - .501) < .015, "coluna das opções", f == null ? null : f.itemIni + " " + f.itemFim);
        ok(Math.abs(f.valorIni - .524) < .012 && Math.abs(f.valorFim - .697) < .015, "coluna dos valores", f.valorIni + " " + f.valorFim);
        ok(f.contraste > 40 && f.contraste < 95 && Math.abs(f.alturaLinha - .0247) < .008, "contraste e altura", f.contraste + " " + f.alturaLinha);
        ok(f.ancoras.size() >= 20 && f.fixo != null && f.aprendido, "referências", f.ancoras.size());
        Perfil g = Perfil.deTexto(f.paraTexto());
        ok(g != null && g.paraTexto().equals(f.paraTexto()), "guardar e abrir");
        for (int d = 0; d < 4; d++) { Leitura r = ler(usb(d, "Auto").foto(1920, 1080, 1500, 3, 20, 10, .05, .55, 4), g); ok(r.certo() && Math.abs(r.destaque.v - (157 + 19 * (9 + d)) / 768.0) < .008, "lê com a calibração " + d, fr.destaque(r)); }
        // quase sem referências, celular no mesmo lugar
        Tela.Foto z = usb(1, "Auto").foto(1920, 1080, 1500, 3, 20, 10, .05, .55, 4);
        Leitura cheia = ler(z, g);
        int[] n = {0}; z.ps.removeIf(w -> { double u = cheia.mapa.naTela(w.cx(), 0)[0], v = cheia.mapa.naTela(w.cx(), w.cy())[1]; return (v < .19 || u > .79 || u < .1) && n[0]++ > 2; });
        Leitura r = ler(z, g);
        ok(r.peloFixo && r.destaque != null && r.destaque.nome.equals("Legacy USB3.0 Support"), "usa o lugar guardado", r.peloFixo + " " + fr.destaque(r));
        ok(Perfil.deTexto("lixo") == null && Perfil.deTexto(f.paraTexto().replace("contraste=", "contraste=x")) == null, "arquivo estragado");
        ok(Perfil.deTexto(new Perfil().paraTexto()) != null, "de fábrica vai e volta");
    }

    public static void main(String[] a) throws Exception {
        dic = new Dicionario(new String(Files.readAllBytes(Paths.get(a[0])), "UTF-8"));
        an = new Analise(dic); fr = new Frases(dic);
        long t = System.nanoTime();
        destaque(); duvida(); dicionario(); mudancas(); enquadrar(); guia(); aprender();
        System.out.println(feitos + " conferências, " + falhas + " falhas, " + (System.nanoTime() - t) / 1000000 + " ms");
        System.exit(falhas == 0 ? 0 : 1);
    }
}
