package br.tarotacessivel.app;

import java.io.BufferedInputStream;
import java.io.EOFException;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.InetSocketAddress;
import java.net.Socket;
import java.net.SocketTimeoutException;
import java.net.URI;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.SecureRandom;

import javax.net.ssl.SSLParameters;
import javax.net.ssl.SSLSocket;
import javax.net.ssl.SSLSocketFactory;

/**
 * Espera novidade numa caixa do conector: uma ligação WebSocket parada, que só recebe {"n": número}. Não leva nem traz dado de ninguém.
 * Java puro, sem nada do Android, para poder ser testada fora do celular. Uma linha por caixa.
 */
class Escuta extends Thread {
    interface Ouvinte { void novidade(String nome, long n); void mudou(); }

    private static final int MAX = 64 * 1024, RESPOSTA = 30000;
    final String nome, url;
    private final String chave;
    private final Ouvinte ouvinte;
    private final SecureRandom sorte = new SecureRandom();
    private final Object espera = new Object();
    private volatile boolean parar, tentarJa;
    private volatile Socket tubo;
    volatile boolean ligada;
    /** De quanto em quanto tempo confere se a ligação vive. Se ela cair parada, o intervalo encurta sozinho. */
    volatile int intervalo = 240000;

    Escuta(String nome, String url, String chave, Ouvinte o) { super("anima-" + nome); setDaemon(true); this.nome = nome; this.url = url; this.chave = chave; ouvinte = o; }

    void fechar() { parar = true; fecharTubo(); synchronized (espera) { espera.notifyAll(); } }

    /** A rede mudou, ou passaram os 15 minutos: confere a ligação, ou tenta já se estava esperando para tentar. */
    void cutucar(boolean refazer) {
        if (refazer) fecharTubo();
        synchronized (espera) { tentarJa = true; espera.notifyAll(); }
        if (!refazer && ligada) new Thread(() -> { try { quadro(9, new byte[0]); } catch (Exception e) { fecharTubo(); } }).start();
    }

    /** Noutra linha: fechar uma ligação cifrada ainda escreve nela, e o Android não deixa fazer isso na linha da tela. */
    private void fecharTubo() { Socket s = tubo; if (s != null) new Thread(() -> { try { s.close(); } catch (Exception e) { /* já fechou */ } }).start(); }

    @Override public void run() {
        long recuo = 2000;
        while (!parar) {
            long desde = System.currentTimeMillis();
            boolean recusada = false;
            try { ligar(); } catch (Recusa e) { recusada = true; } catch (Exception e) { /* sem rede, ou caiu: tenta de novo */ }
            fecharTubo();
            if (ligada) { ligada = false; ouvinte.mudou(); }
            if (parar) break;
            recuo = recusada ? 900000 : System.currentTimeMillis() - desde > 60000 ? 2000 : Math.min(recuo * 2, 600000);
            synchronized (espera) {
                if (!tentarJa) try { espera.wait(recuo / 2 + sorte.nextInt((int) (recuo / 2))); } catch (InterruptedException e) { /* segue */ }
                if (tentarJa) { tentarJa = false; if (!recusada) recuo = 2000; }
            }
        }
    }

    private static class Recusa extends IOException { }

    private void ligar() throws Exception {
        URI u = new URI(url);
        boolean seguro = "https".equals(u.getScheme());
        if (!seguro && !"127.0.0.1".equals(u.getHost())) throw new Recusa(); // sem cifra, só no teste
        int porta = u.getPort() > 0 ? u.getPort() : seguro ? 443 : 80;
        Socket cru = new Socket();
        tubo = cru;
        cru.connect(new InetSocketAddress(u.getHost(), porta), 20000);
        cru.setSoTimeout(RESPOSTA);
        Socket s = cru;
        if (seguro) {
            SSLSocket t = (SSLSocket) ((SSLSocketFactory) SSLSocketFactory.getDefault()).createSocket(cru, u.getHost(), porta, true);
            SSLParameters p = t.getSSLParameters();
            p.setEndpointIdentificationAlgorithm("HTTPS"); // o certificado precisa ser deste endereço
            t.setSSLParameters(p);
            tubo = t;
            t.startHandshake();
            s = t;
        }
        if (parar) return;
        byte[] sal = new byte[16];
        sorte.nextBytes(sal);
        String k = b64(sal);
        OutputStream out = s.getOutputStream();
        out.write(("GET " + u.getRawPath() + " HTTP/1.1\r\nHost: " + u.getHost() + (u.getPort() > 0 ? ":" + u.getPort() : "") + "\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Version: 13\r\nSec-WebSocket-Key: " + k
                + "\r\nAuthorization: Bearer " + chave + "\r\n\r\n").getBytes(StandardCharsets.US_ASCII));
        out.flush();
        InputStream in = new BufferedInputStream(s.getInputStream());
        String linha = linha(in), aceite = "";
        String[] l = linha.split(" ");
        int codigo = l.length > 1 ? Integer.parseInt(l[1]) : 0;
        for (int i = 0; i < 100 && !(linha = linha(in)).isEmpty(); i++) if (linha.toLowerCase(java.util.Locale.ROOT).startsWith("sec-websocket-accept:")) aceite = linha.substring(21).trim();
        if (codigo != 101) { if (codigo >= 400 && codigo < 500 && codigo != 429 && codigo != 408) throw new Recusa(); throw new IOException("resposta " + codigo); }
        String certo = b64(MessageDigest.getInstance("SHA-1").digest((k + "258EAFA5-E914-47DA-95CA-C5AB0DC85B11").getBytes(StandardCharsets.US_ASCII)));
        if (!certo.equals(aceite)) throw new IOException("resposta estranha");
        ligada = true;
        ouvinte.mudou();
        ouvir(s, in);
    }

    private void ouvir(Socket s, InputStream in) throws Exception {
        boolean perguntei = false;
        long ouviu = System.currentTimeMillis();
        StringBuilder texto = new StringBuilder();
        while (!parar) {
            s.setSoTimeout(perguntei ? RESPOSTA : intervalo);
            int a;
            try { a = in.read(); } catch (SocketTimeoutException e) {
                if (perguntei) { encurtar(); throw new IOException("parou de responder"); }
                quadro(9, new byte[0]);
                perguntei = true;
                continue;
            }
            if (a < 0) { if (System.currentTimeMillis() - ouviu > 30000) encurtar(); throw new EOFException(); }
            s.setSoTimeout(RESPOSTA); // o resto do quadro vem logo
            int b = um(in);
            long tam = b & 127;
            if (tam == 126) tam = (um(in) << 8) | um(in); else if (tam == 127) { tam = 0; for (int i = 0; i < 8; i++) tam = (tam << 8) | um(in); }
            if ((b & 128) != 0 || tam < 0 || tam > MAX) throw new IOException("quadro estranho");
            byte[] d = new byte[(int) tam];
            for (int i = 0; i < d.length; ) { int n = in.read(d, i, d.length - i); if (n < 0) throw new EOFException(); i += n; }
            perguntei = false;
            ouviu = System.currentTimeMillis();
            int tipo = a & 15;
            if (tipo == 8) { try { quadro(8, d.length >= 2 ? new byte[]{d[0], d[1]} : new byte[0]); } catch (Exception e) { /* indo embora */ } return; }
            if (tipo == 9) { quadro(10, d); continue; }
            if (tipo > 2) continue;
            if (texto.length() + d.length > MAX) throw new IOException("mensagem grande");
            texto.append(new String(d, StandardCharsets.UTF_8));
            if ((a & 128) == 0) continue;
            java.util.regex.Matcher m = java.util.regex.Pattern.compile("^\\{\"n\":(\\d{1,15})\\}$").matcher(texto);
            if (m.find()) ouvinte.novidade(nome, Long.parseLong(m.group(1)));
            texto.setLength(0);
        }
    }

    private void encurtar() { intervalo = Math.max(50000, intervalo / 2); }
    /** Base64 à mão: a do Java só existe do Android 8 em diante, e a do Android não roda no teste. */
    private static String b64(byte[] d) {
        String t = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
        StringBuilder s = new StringBuilder();
        for (int i = 0; i < d.length; i += 3) {
            int v = (d[i] & 255) << 16 | (i + 1 < d.length ? (d[i + 1] & 255) << 8 : 0) | (i + 2 < d.length ? d[i + 2] & 255 : 0);
            s.append(t.charAt(v >> 18)).append(t.charAt(v >> 12 & 63)).append(i + 1 < d.length ? t.charAt(v >> 6 & 63) : '=').append(i + 2 < d.length ? t.charAt(v & 63) : '=');
        }
        return s.toString();
    }
    private static int um(InputStream in) throws IOException { int b = in.read(); if (b < 0) throw new EOFException(); return b; }
    private static String linha(InputStream in) throws IOException {
        StringBuilder s = new StringBuilder();
        int c;
        while ((c = um(in)) != '\n') { if (c != '\r') s.append((char) c); if (s.length() > 8192) throw new IOException("cabeçalho grande"); }
        return s.toString();
    }

    private synchronized void quadro(int tipo, byte[] d) throws IOException {
        Socket s = tubo;
        if (s == null || d.length > 125) throw new IOException("fechada");
        byte[] q = new byte[6 + d.length], m = new byte[4];
        sorte.nextBytes(m);
        q[0] = (byte) (128 | tipo);
        q[1] = (byte) (128 | d.length);
        System.arraycopy(m, 0, q, 2, 4);
        for (int i = 0; i < d.length; i++) q[6 + i] = (byte) (d[i] ^ m[i & 3]);
        s.getOutputStream().write(q);
        s.getOutputStream().flush();
    }
}
