package br.caixameninas.app;

import java.util.ArrayList;
import java.util.LinkedHashSet;
import java.util.List;

/** As regras da fila de atualização e do instalador do Shizuku. Sem nada do Android, para testar no computador (testes/SinalTeste.java). */
final class PlanoFila {
    private PlanoFila() { }
    static final String NAO_COMECOU = "NAO_COMECOU", DEMOROU = "DEMOROU";

    /** Sem repetir, e com este app por último: ele fecha ao se atualizar. */
    static List<String> ordem(List<String> ids, String meu) {
        LinkedHashSet<String> l = new LinkedHashSet<>(ids);
        boolean tem = l.remove(meu);
        List<String> r = new ArrayList<>(l);
        if (tem) r.add(meu);
        return r;
    }

    /** O único comando que sai daqui para o Shizuku. O APK entra pela entrada padrão: não há caminho, nem sh, nem opção de versão menor (-d) ou de app de teste (-t). */
    static String[] comando(int usuario, String eu, long tamanho) {
        return new String[]{"/system/bin/pm", "install", "-r", "-i", eu, "--user", String.valueOf(usuario), "-S", String.valueOf(tamanho)};
    }

    /** Vazio se dá para instalar; senão, o motivo. Só instala versão maior que a do aparelho, e só a que foi publicada. */
    static String versao(long publicada, long noArquivo, long instalada) {
        if (noArquivo != publicada) return "o arquivo é de outra versão, não da publicada. Não instalei";
        return noArquivo <= instalada ? "a versão publicada não é maior que a instalada" : "";
    }

    /** O Shizuku nem começou, ou o HyperOS barrou o instalador dele: vale o caminho comum, com a confirmação do Android. */
    static boolean caiParaAndroid(String saida) { return saida.startsWith(NAO_COMECOU) || saida.contains("USER_RESTRICTED"); }

    /**
     * Enquanto o Android não diz o resultado: vazio para continuar esperando, ou o motivo para falar.
     * total: segundos desde a entrega, ou desde que o Android pediu a confirmação. foco: segundos seguidos com este app na frente. saiu: a janela do Android chegou a cobrir este app.
     */
    static String vigia(boolean perguntou, boolean saiu, int foco, int total) {
        if (!perguntou) return total < 120 ? "" : "o Android recebeu o arquivo e não respondeu em 2 minutos";
        if (!saiu && foco >= 8) return "o Android pediu a sua confirmação, mas a janela dele não abriu";
        if (saiu && foco >= 40) return "a janela do Android fechou e ele não disse o resultado. Pode ter sido fechada sem confirmar, ou barrada na verificação";
        return total < 300 ? "" : "ninguém confirmou em 5 minutos";
    }

    static String motivo(String saida) {
        if (saida.startsWith(DEMOROU)) return "a instalação não terminou em 5 minutos. Confira a versão daqui a pouco";
        int a = saida.indexOf("Failure ["), b = saida.indexOf(']', a + 9);
        String t = (a >= 0 && b > a ? saida.substring(a + 9, b) : saida).trim();
        if (t.isEmpty()) return "o Shizuku parou no meio, sem dizer o motivo";
        t = Motivo.instalar(1, t.split("\n")[0]);
        return t.length() > 200 ? t.substring(0, 200) : t;
    }
}
