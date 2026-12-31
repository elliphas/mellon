package br.caixameninas.app;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.Arrays;
import java.util.HashSet;
import java.util.Set;

/**
 * O que só funciona com o modo deus aberto, sem Android (testado por testes/testar_deus.js). A página esconde; quem recusa é o Java.
 * Trancar, decidir, recados e o que está em Cofre (senhas, senha mestra e chave da Cloudflare) nunca entram nesta lista: ela só tem funções de programador.
 */
final class ModoDeus {
    static final String FECHADO = "Isto é do modo deus, e ele está fechado. Abra em Mais, Modo deus, com a senha mestra e a digital.";
    private static final Set<String> ACOES = new HashSet<>(Arrays.asList("publicar", "confirmarCompilar", "apps", "antigas", "antigaBaixar", "antigaInstalar", "desinstalar", "filaComecar", "shizukuPedir", "shizukuAbrir", "semana", "bugs"));
    /** Destes, só o próprio app continua atualizando com o modo fechado. */
    private static final Set<String> DE_APP = new HashSet<>(Arrays.asList("appNovo", "appInstalar", "apkNoSistema"));

    static boolean precisa(String acao, String id, String alcance) {
        if (acao.equals("travaLigar")) return !"compilar".equals(alcance);
        return ACOES.contains(acao) || acao.startsWith("nuvem") || (DE_APP.contains(acao) && !"caixa-meninas".equals(id));
    }
    /** O modo vale para um servidor e uma chave de dono: apontar o app para outra caixa, com outra senha mestra, não abre o desta. */
    static String marca(String servidor, String resumoDono) {
        try {
            StringBuilder s = new StringBuilder();
            for (byte b : MessageDigest.getInstance("SHA-256").digest((servidor + "|" + resumoDono).getBytes(StandardCharsets.UTF_8))) s.append(String.format("%02x", b));
            return s.toString();
        } catch (Exception e) { throw new IllegalStateException(e); }
    }
}
