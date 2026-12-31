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
 * As regras do cofre da nuvem, sem Android (testadas por testes/NuvemTeste.java).
 * Por dentro, a chave cifrada com a senha da pessoa (PBKDF2 e AES-GCM); por fora, o embrulho do aparelho (Android Keystore).
 * A senha nunca é guardada. Aberto, a chave fica só na memória, até o tempo acabar ou o app fechar.
 */
final class CofreSenha {
    interface Guarda { String ler(String k); /** null apaga. Só volta depois de gravado em disco. */ void gravar(String... kv) throws Exception; }
    interface Embrulho { byte[] fechar(byte[] b) throws Exception; byte[] abrir(byte[] b) throws Exception; }
    /** Tempo que não volta nem adianta quando alguém mexe na hora do celular. */
    interface Relogio { long ligadoHa(); int partida(); }

    static final int ITERACOES = 600_000, SENHA_MIN = 8, SENHA_MAX = 200;
    static final int[] MINUTOS = {1, 5, 10, 15, 30};
    private static final int CAB = 1 + 4 + 16 + 12;
    private final Guarda g;
    private final Embrulho e;
    private final Relogio r;
    private final int iteracoes;
    private byte[] aberta;
    private long fechaEm;

    CofreSenha(Guarda g, Embrulho e, Relogio r, int iteracoes) { this.g = g; this.e = e; this.r = r; this.iteracoes = iteracoes; }

    // ---------------------------------------------------------------- cifra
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
        if (b.length < CAB + 17 || b[0] != 1) throw new Exception("O cofre guardado está estragado. Apague o cofre e crie outra chave na Cloudflare.");
        byte[] cab = Arrays.copyOf(b, CAB), sal = Arrays.copyOfRange(b, 5, 21), iv = Arrays.copyOfRange(b, 21, CAB);
        int vezes = ByteBuffer.wrap(b, 1, 4).getInt();
        if (vezes < 1 || vezes > 10_000_000) throw new Exception("O cofre guardado está estragado. Apague o cofre e crie outra chave na Cloudflare.");
        try { return cifra(Cipher.DECRYPT_MODE, derivar(senha, sal, vezes), iv, cab, Arrays.copyOfRange(b, CAB, b.length)); }
        catch (AEADBadTagException x) { return null; }
    }

    // ---------------------------------------------------------------- criar e apagar
    static boolean pareceChave(String t) { return t.matches("[A-Za-z0-9_-]{30,200}"); }
    /** O motivo de a senha não servir, ou vazio. */
    static String motivoDaSenha(char[] a, char[] b) {
        if (a.length < SENHA_MIN) return "A senha precisa de pelo menos " + SENHA_MIN + " letras ou números.";
        if (a.length > SENHA_MAX) return "A senha é comprida demais.";
        boolean iguais = true;
        for (char c : a) if (c != a[0]) { iguais = false; break; }
        if (iguais) return "A senha não pode ser um caractere só, repetido.";
        return Arrays.equals(a, b) ? "" : "As duas senhas estão diferentes.";
    }
    synchronized void criar(char[] senha, byte[] chave) throws Exception {
        if (existe()) throw new Exception("Já existe um cofre. Apague antes de criar outro.");
        g.gravar("cofre", Base64.getEncoder().encodeToString(e.fechar(cifrar(senha, chave, iteracoes))), "erros", null, "espera", null, "desde", null, "partida", null);
    }
    synchronized void apagar() throws Exception { trancar(); g.gravar("cofre", null, "erros", null, "espera", null, "desde", null, "partida", null, "digital", null); }
    synchronized boolean existe() { return g.ler("cofre") != null; }

    // ---------------------------------------------------------------- espera depois de senha errada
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
    /** Confere a senha e devolve a chave, sem abrir ainda: quem chama pode pedir a digital antes. O erro é contado antes da conta, para fechar o app no meio não escapar. */
    synchronized byte[] conferir(char[] senha) throws Exception {
        String v = g.ler("cofre");
        if (v == null) throw new Exception("Ainda não há cofre.");
        long f = falta();
        if (f > 0) throw new Exception("Espere " + tempo(f) + " para tentar de novo.");
        int n = erros() + 1;
        long pena = espera(n);
        g.gravar("erros", "" + n, "espera", "" + pena, "desde", "" + r.ligadoHa(), "partida", "" + r.partida());
        byte[] dentro;
        try { dentro = e.abrir(Base64.getDecoder().decode(v)); }
        catch (Exception x) {
            g.gravar("erros", "" + (n - 1), "espera", null, "desde", null, "partida", null); // não foi a senha
            throw new Exception("Este celular não abre mais o cofre, e isso não depende da senha. Apague o cofre e crie outra chave na Cloudflare.");
        }
        byte[] c = decifrar(senha, dentro);
        if (c == null) {
            g.gravar("desde", "" + r.ligadoHa()); // a espera começa depois da conta
            throw new Exception("Senha errada." + (pena > 0 ? " Espere " + tempo(pena) + " para tentar de novo." : n == 2 ? " Se errar outra vez, vai precisar esperar." : ""));
        }
        g.gravar("erros", null, "espera", null, "desde", null, "partida", null);
        return c;
    }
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
        if (resta() <= 0) throw new Exception("O cofre está trancado. Destranque para continuar.");
        return new String(aberta, "US-ASCII");
    }

    // ---------------------------------------------------------------- ajustes
    int minutos() { long m = num("minutos"); for (int x : MINUTOS) if (x == m) return x; return 5; }
    boolean digital() { return "1".equals(g.ler("digital")); }
    /** Mudar qualquer ajuste pede o cofre aberto: quem pega o celular trancado não afrouxa nada. O tempo novo já vale agora. */
    synchronized void ajustar(int minutos, boolean digital) throws Exception {
        if (resta() <= 0) throw new Exception("Destranque o cofre para mudar os ajustes.");
        boolean vale = false;
        for (int x : MINUTOS) if (x == minutos) vale = true;
        if (!vale) throw new Exception("Tempo fora do permitido.");
        g.gravar("minutos", "" + minutos, "digital", digital ? "1" : "0");
        fechaEm = r.ligadoHa() + minutos * 60_000L;
    }
}
