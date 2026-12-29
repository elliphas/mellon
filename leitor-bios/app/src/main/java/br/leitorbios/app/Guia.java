package br.leitorbios.app;

/** Decide quando repetir a dica de enquadramento, para guiar sem falar por cima da leitura. */
final class Guia {
    private String candidata = "", falada = "";
    private int vezes;
    private long quando = -100000;

    /** {@code lendo}: a linha destacada já está sendo lida com certeza; aí a dica é rara. Tempo em milissegundos. */
    String nova(String dica, boolean lendo, long agora) {
        if (!dica.equals(candidata)) { candidata = dica; vezes = 1; return ""; }
        if (++vezes < 2) return "";
        boolean bom = dica.equals(Enquadrar.BOM);
        if (dica.equals(falada)) {
            if (bom || agora - quando < (lendo ? 30000 : 7000)) return "";
        } else if (agora - quando < (lendo && !bom ? 8000 : 1800)) return "";
        falada = dica; quando = agora;
        return dica;
    }
    void recomecar() { falada = candidata = ""; vezes = 0; quando = -100000; }
}
