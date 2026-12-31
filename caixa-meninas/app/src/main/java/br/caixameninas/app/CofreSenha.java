package br.caixameninas.app;

import java.nio.ByteBuffer;
import java.security.SecureRandom;
import java.util.Arrays;
import java.util.Base64;

import javax.crypto.AEADBadTagException;
import javax.crypto.Cipher;
import javax.crypto.SecretKeyFactory;
import javax.crypto.spec.GCMParameterSpec;
import javax.crypto.spec.PBEKeySpec;
import javax.crypto.spec.SecretKeySpec;

/**
 * As regras da chave da Cloudflare guardada no celular, sem Android (testadas por testes/NuvemTeste.java).
 * O que fica em disco é a chave fechada pelo Android (Forte.java), que só abre com a digital. Aberta, ela fica só na memória, até o tempo acabar ou o app fechar.
 * Até a versão 0.9 ela era fechada com uma senha da pessoa (PBKDF2 e AES-GCM, dentro de um embrulho do aparelho): isso só existe aqui para ser lido uma última vez e trocado.
 * A cifra com senha também serve às cópias de segurança de Minhas senhas (SenhasNucleo.java).
 */
final class CofreSenha {
    interface Guarda { String ler(String k); /** null apaga. Só volta depois de gravado em disco. */ void gravar(String... kv) throws Exception; }
    /** O embrulho antigo, do aparelho. */
    interface Embrulho { byte[] abrir(byte[] b) throws Exception; }
    /** Tempo que não volta nem adianta quando alguém mexe na hora do celular. */
    interface Relogio { long ligadoHa(); int partida(); }

    static final int ITERACOES = 600_000;
    static final int[] MINUTOS = {1, 5, 10, 15, 30};
    private static final int CAB = 1 + 4 + 16 + 12;
    private final Guarda g;
    private final Embrulho e;
    private final Relogio r;
    private byte[] aberta;
    private long fechaEm;

    CofreSenha(Guarda g, Embrulho e, Relogio r) { this.g = g; this.e = e; this.r = r; }

    // ---------------------------------------------------------------- cifra
    private static final String ESTRAGADA = "O que estava guardado se estragou. Cole a chave da Cloudflare de novo.";
    private static byte[] derivar(char[] senha, byte[] sal, int vezes) throws Exception {
        PBEKeySpec s = new PBEKeySpec(senha, sal, vezes, 256);
        try { return SecretKeyFactory.getInstance("PBKDF2WithHmacSHA256").generateSecret(s).getEncoded(); } finally { s.clearPassword(); }
    }
    private static byte[] cifra(int modo, byte[] k, byte[] iv, byte[] cab, byte[] b) throws Exception {
        try {
            Cipher c = Cipher.getInstance("AES/GCM/NoPadding");
            c.init(modo, new SecretKeySpec(k, "AES"), new GCMParameterSpec(128, iv));
            c.updateAAD(cab);
            return c.doFinal(b);
        } finally { Arrays.fill(k, (byte) 0); }
    }
    static byte[] cifrar(char[] senha, byte[] claro, int vezes) throws Exception {
        byte[] sal = new byte[16], iv = new byte[12];
        SecureRandom s = new SecureRandom();
        s.nextBytes(sal);
        s.nextBytes(iv);
        byte[] cab = ByteBuffer.allocate(CAB).put((byte) 1).putInt(vezes).put(sal).put(iv).array();
        byte[] c = cifra(Cipher.ENCRYPT_MODE, derivar(senha, sal, vezes), iv, cab, claro);
        return ByteBuffer.allocate(CAB + c.length).put(cab).put(c).array();
    }
    /** Devolve null se a senha não serve. */
    static byte[] decifrar(char[] senha, byte[] b) throws Exception {
        if (b.length < CAB + 17 || b[0] != 1) throw new Exception(ESTRAGADA);
        byte[] cab = Arrays.copyOf(b, CAB), sal = Arrays.copyOfRange(b, 5, 21), iv = Arrays.copyOfRange(b, 21, CAB);
        int vezes = ByteBuffer.wrap(b, 1, 4).getInt();
        if (vezes < 1 || vezes > 10_000_000) throw new Exception(ESTRAGADA);
        try { return cifra(Cipher.DECRYPT_MODE, derivar(senha, sal, vezes), iv, cab, Arrays.copyOfRange(b, CAB, b.length)); }
        catch (AEADBadTagException x) { return null; }
    }

    // ---------------------------------------------------------------- guardar e apagar
    static boolean pareceChave(String t) { return t.matches("[A-Za-z0-9_-]{30,200}"); }
    synchronized boolean existe() { return g.ler("chave") != null || antiga(); }
    /** Ainda do jeito de antes, com senha: falta passar para a digital. */
    synchronized boolean antiga() { return g.ler("chave") == null && g.ler("cofre") != null; }
    synchronized byte[] embrulhada() throws Exception { String v = g.ler("chave"); if (v == null) throw new Exception(FALTA); return Base64.getDecoder().decode(v); }
    /** Qual chave do Android fecha a guardada. São dois nomes, que se alternam: a troca que não termina não estraga a que está valendo. */
    synchronized String apelido() { return g.ler("apelido"); }
    synchronized String outroApelido() { return "chave-nuvem-a".equals(apelido()) ? "chave-nuvem-b" : "chave-nuvem-a"; }
    /** Numa gravação só: entra a nova, fechada pela digital, e sai o que havia, inclusive a do jeito antigo. Se falhar, nada muda. */
    synchronized void guardar(byte[] emb, String apelido) throws Exception { g.gravar("chave", Base64.getEncoder().encodeToString(emb), "apelido", apelido, "cofre", null, "erros", null, "espera", null, "desde", null, "partida", null, "digital", null); }
    synchronized void apagar() throws Exception { trancar(); g.gravar("chave", null, "apelido", null, "cofre", null, "erros", null, "espera", null, "desde", null, "partida", null, "digital", null); }
    private static final String FALTA = "Ainda não há chave da Cloudflare guardada.";

    // ---------------------------------------------------------------- a senha antiga: espera depois de errar
    /** Milissegundos de espera depois de tantos erros seguidos. */
    static long espera(int erros) {
        long m = 60_000;
        return erros < 3 ? 0 : erros == 3 ? m / 2 : erros == 4 ? m : erros == 5 ? 5 * m : erros == 6 ? 15 * m : 60 * m;
    }
    private long num(String k) { try { String v = g.ler(k); return v == null ? 0 : Long.parseLong(v); } catch (NumberFormatException x) { return 0; } }
    int erros() { return (int) num("erros"); }
    /** Se o celular reiniciou, a espera conta de novo desde que ele ligou: reiniciar não encurta nada. */
    synchronized long falta() {
        long e = num("espera");
        if (e <= 0) return 0;
        long passou = num("partida") == r.partida() ? r.ligadoHa() - num("desde") : r.ligadoHa();
        return Math.max(0, e - Math.max(0, passou));
    }
    static String tempo(long ms) {
        long s = (ms + 999) / 1000;
        if (s < 60) return s == 1 ? "1 segundo" : s + " segundos";
        long m = (s + 59) / 60;
        return m == 1 ? "1 minuto" : m + " minutos";
    }

    // ---------------------------------------------------------------- abrir e trancar
    /** Confere a senha antiga e devolve a chave, sem mudar o que está guardado: quem chama pede a digital e só então troca. O erro é contado antes da conta, para fechar o app no meio não escapar. */
    synchronized byte[] conferir(char[] senha) throws Exception {
        String v = g.ler("cofre");
        if (v == null) throw new Exception(FALTA);
        long f = falta();
        if (f > 0) throw new Exception("Espere " + tempo(f) + " para tentar de novo.");
        int n = erros() + 1;
        long pena = espera(n);
        g.gravar("erros", "" + n, "espera", "" + pena, "desde", "" + r.ligadoHa(), "partida", "" + r.partida());
        byte[] dentro;
        try { dentro = e.abrir(Base64.getDecoder().decode(v)); }
        catch (Exception x) {
            g.gravar("erros", "" + (n - 1), "espera", null, "desde", null, "partida", null); // não foi a senha
            throw new Exception("Este celular não abre mais a chave guardada, e isso não depende da senha. Cole a chave da Cloudflare de novo.");
        }
        byte[] c = decifrar(senha, dentro);
        if (c == null) {
            g.gravar("desde", "" + r.ligadoHa()); // a espera começa depois da conta
            throw new Exception("Senha errada." + (pena > 0 ? " Espere " + tempo(pena) + " para tentar de novo." : n == 2 ? " Se errar outra vez, vai precisar esperar." : ""));
        }
        g.gravar("erros", null, "espera", null, "desde", null, "partida", null);
        return c;
    }
    static final String TRANCADA = "A chave da Cloudflare está trancada. Abra com a digital para continuar.";
    synchronized void abrir(byte[] chave) { trancar(); aberta = chave; fechaEm = r.ligadoHa() + minutos() * 60_000L; }
    synchronized boolean trancar() { boolean estava = aberta != null; if (estava) Arrays.fill(aberta, (byte) 0); aberta = null; fechaEm = 0; return estava; }
    /** Quanto falta para trancar sozinho; 0 se está trancado. */
    synchronized long resta() {
        if (aberta == null) return 0;
        long f = fechaEm - r.ligadoHa();
        if (f <= 0) { trancar(); return 0; }
        return f;
    }
    /** Só para as chamadas à Cloudflare, dentro do Java. Nunca vai para a página, aviso, arquivo ou registro. */
    synchronized String chave() throws Exception {
        if (resta() <= 0) throw new Exception(TRANCADA);
        return new String(aberta, "US-ASCII");
    }

    // ---------------------------------------------------------------- ajustes
    int minutos() { long m = num("minutos"); for (int x : MINUTOS) if (x == m) return x; return 5; }
    /** Mudar o tempo pede a chave aberta: quem pega o celular trancado não afrouxa nada. O tempo novo já vale agora. */
    synchronized void ajustar(int minutos) throws Exception {
        if (resta() <= 0) throw new Exception(TRANCADA);
        boolean vale = false;
        for (int x : MINUTOS) if (x == minutos) vale = true;
        if (!vale) throw new Exception("Tempo fora do permitido.");
        g.gravar("minutos", "" + minutos);
        fechaEm = r.ligadoHa() + minutos * 60_000L;
    }
}
