package br.caixameninas.app;

/** Roda pelo testar_tela.js, junto com app/.../Sinal.java. */
public class SinalTeste {
    static int n = 0;
    static void ok(boolean c, String nome) { if (!c) { System.out.println("FALHOU: " + nome); System.exit(1); } n++; }
    static void caiu(String id, int codigo, String corpo, String parte) { Sinal s = Sinal.ler(id, codigo, corpo); ok(!s.ok && s.motivo.contains(parte) && s.versao.isEmpty(), id + " " + codigo + ": " + s.motivo); }
    public static void main(String[] a) {
        ok(Sinal.ler("conector", 200, "anima-conector: conector do app").ok && Sinal.ler("conector", 200, "anima-conector: x").versao.isEmpty(), "conector no ar, sem inventar versão");
        ok(Sinal.ler("loja", 200, "{\"servidor\":\"anima-loja\",\"restaurando\":false}").ok, "loja no ar");
        ok(Sinal.ler("caixa", 200, "{\"servidor\":\"caixa-meninas\",\"versao\":\"0.2.0\"}").versao.equals("0.2.0"), "versão informada");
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
        for (String id : Sinal.IDS) ok(Sinal.existe(id) && !Sinal.nome(id).isEmpty() && new java.io.File(a[0], Sinal.fluxo(id)).isFile(), "o fluxo existe: " + id);
        ok(!Sinal.existe("voz"), "servidor desconhecido");
        System.out.println("Leitura dos servidores: " + n + " conferências, tudo certo.");
    }
}
