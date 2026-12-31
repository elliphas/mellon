package br.caixameninas.app;

/** Roda pelo testar_tela.js, junto com app/.../Sinal.java. */
public class SinalTeste {
    static int n = 0;
    static void ok(boolean c, String nome) { if (!c) { System.out.println("FALHOU: " + nome); System.exit(1); } n++; }
    static void caiu(String id, int codigo, String corpo, String parte) { Sinal s = Sinal.ler(marca(id), codigo, corpo); ok(!s.ok && s.motivo.contains(parte) && s.versao.isEmpty(), id + " " + codigo + ": " + s.motivo); }
    static String marca(String id) { return id.equals("caixa") ? "caixa-meninas" : "anima-" + id; }
    public static void main(String[] a) {
        ok(Sinal.ler(marca("conector"), 200, "anima-conector: conector do app").ok && Sinal.ler(marca("conector"), 200, "anima-conector: x").versao.isEmpty(), "conector no ar, sem inventar versão");
        ok(Sinal.ler(marca("loja"), 200, "{\"servidor\":\"anima-loja\",\"restaurando\":false}").ok, "loja no ar");
        ok(Sinal.ler(marca("caixa"), 200, "{\"servidor\":\"caixa-meninas\",\"versao\":\"0.2.0\"}").versao.equals("0.2.0"), "versão informada");
        caiu("loja", 200, "{\"servidor\":\"anima-loja\",\"restaurando\":true}", "cópia");
        caiu("mesa", 200, "anima-conector: x", "não é este servidor");
        caiu("mesa", 200, null, "não é este servidor");
        caiu("mesa", 429, "error code: 1027", "plano grátis");
        caiu("mesa", 429, "calma", "demais");
        caiu("loja", 500, "error code: 1101", "por dentro");
        caiu("loja", 503, "não responde", "armazenamento");
        caiu("caixa", 404, "There is nothing here yet", "não há servidor");
        caiu("caixa", 308, "", "outro lugar");
        caiu("caixa", 502, "", "502");
        ok(Sinal.falha(new java.net.SocketTimeoutException()).contains("a tempo") && Sinal.falha(new java.net.UnknownHostException()).contains("não existe") && Sinal.falha(new java.io.IOException("segredo")).equals("a conexão caiu"), "falhas de rede");
        ok(Motivo.doFluxo(java.util.List.of("Process completed with exit code 1.", "A  loja não\nrespondeu.")).equals("A loja não respondeu") && Motivo.doFluxo(java.util.List.of("Process completed with exit code 1.")).isEmpty(), "motivo do fluxo, sem o código que não explica");
        ok(Motivo.doFluxo(java.util.List.of("palavra ".repeat(60))).length() <= 220, "motivo comprido é cortado");
        ok(Motivo.frase("Publicar", "faltou o segredo").equals("Parou no passo Publicar: faltou o segredo.") && Motivo.frase("Run chmod +x gradlew && ./gradlew assembleRelease", "").contains("montar o APK. O fluxo não escreveu o motivo") && Motivo.frase("", "").contains("não mostrou"), "frase da falha");
        ok(Motivo.instalar(1, "INSTALL_FAILED_VERSION_DOWNGRADE").contains("versão menor") && Motivo.instalar(5, "INSTALL_FAILED_UPDATE_INCOMPATIBLE: x").contains("outra chave") && Motivo.instalar(1, null).contains("não disse"), "erro do instalador");
        ok(PlanoFila.ordem(java.util.List.of("eu", "b", "a", "b"), "eu").equals(java.util.List.of("b", "a", "eu")) && PlanoFila.ordem(java.util.List.of("b"), "eu").equals(java.util.List.of("b")), "fila sem repetir, com este app por último");
        ok(String.join(" ", PlanoFila.comando(0, "br.x", 9)).equals("/system/bin/pm install -r -i br.x --user 0 -S 9"), "comando fixo do Shizuku, sem versão menor e sem caminho");
        ok(PlanoFila.versao(7, 7, 6).isEmpty() && PlanoFila.versao(7, 7, 0).isEmpty() && PlanoFila.versao(7, 7, 7).contains("não é maior") && PlanoFila.versao(5, 5, 6).contains("não é maior") && PlanoFila.versao(7, 6, 5).contains("outra versão"), "a fila nunca volta versão");
        ok(PlanoFila.vigia(false, false, 119, 119).isEmpty() && PlanoFila.vigia(false, false, 0, 120).contains("não respondeu"), "o Android calado não passa de 2 minutos");
        ok(PlanoFila.vigia(true, false, 7, 7).isEmpty() && PlanoFila.vigia(true, false, 8, 8).contains("não abriu") && PlanoFila.vigia(true, true, 39, 200).isEmpty() && PlanoFila.vigia(true, true, 40, 200).contains("fechou") && PlanoFila.vigia(true, true, 0, 299).isEmpty() && PlanoFila.vigia(true, true, 0, 300).contains("5 minutos"), "a janela que não abriu, a que fechou e a que ficou esquecida");
        ok(Motivo.instalar(2, "INSTALL_FAILED_VERIFICATION_FAILURE: x").contains("Play Protect") && Motivo.instalar(2, "").equals("o Android bloqueou a instalação") && Motivo.instalar(1, "INSTALL_FAILED_USER_RESTRICTED: x").contains("HyperOS"), "barrado, com o motivo");
        ok(PlanoFila.caiParaAndroid(PlanoFila.NAO_COMECOU) && PlanoFila.caiParaAndroid("Failure [INSTALL_FAILED_USER_RESTRICTED: Install canceled by user]") && !PlanoFila.caiParaAndroid("Failure [INSTALL_FAILED_INSUFFICIENT_STORAGE]") && !PlanoFila.caiParaAndroid(""), "quando a fila usa o caminho comum");
        ok(PlanoFila.motivo("Failure [INSTALL_FAILED_VERSION_DOWNGRADE: x]").contains("versão menor") && PlanoFila.motivo("Failure [INSTALL_FAILED_X: y]").equals("INSTALL_FAILED_X: y") && PlanoFila.motivo("").contains("sem dizer") && PlanoFila.motivo("Failure [").equals("Failure [") && PlanoFila.motivo(PlanoFila.DEMOROU).contains("5 minutos"), "motivo do Shizuku");
        ok(Sinal.ler("", 200, "qualquer coisa").ok && !Sinal.ler("", 500, "x").ok, "sem marca no cadastro, basta responder");
        System.out.println("Leitura dos servidores: " + n + " conferências, tudo certo.");
    }
}
