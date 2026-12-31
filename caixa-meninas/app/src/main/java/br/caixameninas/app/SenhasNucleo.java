package br.caixameninas.app;

import org.json.JSONArray;
import org.json.JSONObject;

import java.nio.ByteBuffer;
import java.nio.charset.StandardCharsets;
import java.security.SecureRandom;
import java.text.Collator;
import java.text.Normalizer;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.Base64;
import java.util.List;
import java.util.Locale;

import javax.crypto.Cipher;
import javax.crypto.spec.GCMParameterSpec;
import javax.crypto.spec.SecretKeySpec;

/**
 * As regras do cofre de senhas, sem Android (testadas por testes/SenhasTeste.java).
 * Uma chave sorteada cifra a lista; essa chave só fica guardada embrulhada pela chave do Android Keystore, que exige a digital (Senhas.java).
 * Aberto, tudo fica só na memória. A cópia de segurança é outro arquivo, cifrado com o código em palavras.
 */
final class SenhasNucleo {
    /** Grava tudo de uma vez e só volta depois de estar em disco. null apaga. */
    interface Guarda { String ler(String k); void gravar(String... kv) throws Exception; }
    static final class Item {
        final String id;
        String nome = "", senha = "", obs = "";
        long quando;
        Item(String id) { this.id = id; }
    }
    static final int NOME_MAX = 100, SENHA_MAX = 500, OBS_MAX = 2000, ITENS_MAX = 2000, ARQUIVO_MAX = 8 << 20;
    private static final String MARCA = "VALFENDA-SENHAS-1\n";
    private final Guarda g;
    private byte[] chave;                 // só com o cofre aberto
    private List<Item> itens;
    private String codigo = "";           // o código das cópias: mora cifrado, junto das senhas

    SenhasNucleo(Guarda g) { this.g = g; }

    // ---------------------------------------------------------------- criar, abrir e trancar
    boolean existe() { return g.ler("dados") != null && g.ler("chave") != null; }
    /** A chave do cofre, embrulhada pelo aparelho: iv de 12 bytes e o resto. */
    byte[] embrulhada() throws Exception { String v = g.ler("chave"); if (v == null) throw new Exception("Ainda não há senhas guardadas aqui."); return Base64.getDecoder().decode(v); }
    static byte[] novaChave() { byte[] k = new byte[32]; new SecureRandom().nextBytes(k); return k; }
    /** Cofre novo, vazio ou com o que veio de uma cópia. Troca o que havia numa gravação só: se ela falhar, o antigo continua inteiro. */
    synchronized void criar(byte[] k, byte[] embrulho, Copia c) throws Exception {
        List<Item> l = c == null ? new ArrayList<>() : new ArrayList<>(c.itens);
        long agora = System.currentTimeMillis();
        String cod = c == null ? "" : c.codigo;
        g.gravar("chave", Base64.getEncoder().encodeToString(embrulho), "dados", fechar(k, l, cod), "mudou", "" + agora, "copiou", c == null ? null : "" + agora);
        trancar();
        chave = k; itens = l; codigo = cod;
    }
    synchronized void abrir(byte[] k) throws Exception {
        JSONObject o;
        try { o = new JSONObject(new String(cifra(Cipher.DECRYPT_MODE, k, Base64.getDecoder().decode(g.ler("dados"))), StandardCharsets.UTF_8)); }
        catch (Exception e) { Arrays.fill(k, (byte) 0); throw new Exception("As senhas deste celular estão estragadas. Traga de uma cópia de segurança."); }
        trancar();
        itens = deJson(o.getJSONArray("itens"));
        codigo = o.optString("codigo");
        chave = k;
    }
    synchronized void trancar() { if (chave != null) Arrays.fill(chave, (byte) 0); chave = null; itens = null; codigo = ""; }
    synchronized boolean aberto() { return chave != null; }
    synchronized void apagar() throws Exception { trancar(); g.gravar("chave", null, "dados", null, "mudou", null, "copiou", null); }
    private void exige() throws Exception { if (chave == null) throw new Exception("As senhas estão trancadas."); }

    /** iv de 12 bytes e o cifrado. Um iv novo a cada gravação. */
    private static byte[] cifra(int modo, byte[] k, byte[] b) throws Exception {
        Cipher c = Cipher.getInstance("AES/GCM/NoPadding");
        if (modo == Cipher.DECRYPT_MODE) { c.init(modo, new SecretKeySpec(k, "AES"), new GCMParameterSpec(128, b, 0, 12)); return c.doFinal(b, 12, b.length - 12); }
        byte[] iv = new byte[12];
        new SecureRandom().nextBytes(iv);
        c.init(modo, new SecretKeySpec(k, "AES"), new GCMParameterSpec(128, iv));
        byte[] d = c.doFinal(b);
        return ByteBuffer.allocate(12 + d.length).put(iv).put(d).array();
    }
    private static String fechar(byte[] k, List<Item> l, String codigo) throws Exception {
        byte[] b = new JSONObject().put("itens", paraJson(l)).put("codigo", codigo).toString().getBytes(StandardCharsets.UTF_8);
        try { return Base64.getEncoder().encodeToString(cifra(Cipher.ENCRYPT_MODE, k, b)); } finally { Arrays.fill(b, (byte) 0); }
    }
    /** Grava primeiro e só depois muda a memória: o que aparece na tela é o que está guardado. */
    private void gravar(List<Item> l, String cod) throws Exception {
        g.gravar("dados", fechar(chave, l, cod), "mudou", "" + System.currentTimeMillis());
        itens = l; codigo = cod;
    }
    private static JSONArray paraJson(List<Item> l) throws Exception {
        JSONArray a = new JSONArray();
        for (Item i : l) a.put(new JSONObject().put("id", i.id).put("nome", i.nome).put("senha", i.senha).put("obs", i.obs).put("quando", i.quando));
        return a;
    }
    private static List<Item> deJson(JSONArray a) throws Exception {
        List<Item> l = new ArrayList<>();
        for (int n = 0; n < a.length(); n++) {
            JSONObject o = a.getJSONObject(n);
            Item i = new Item(o.getString("id"));
            i.nome = o.getString("nome"); i.senha = o.getString("senha"); i.obs = o.optString("obs"); i.quando = o.optLong("quando");
            l.add(i);
        }
        return l;
    }

    // ---------------------------------------------------------------- as senhas
    private static String simples(String t) { return Normalizer.normalize(t, Normalizer.Form.NFD).replaceAll("\\p{M}", "").toLowerCase(Locale.ROOT).trim(); }
    /** Procura no nome e na observação, nunca na senha. Acento e maiúscula não contam; vale cada palavra, em qualquer ordem. */
    synchronized List<Item> buscar(String t) throws Exception {
        exige();
        String[] ps = simples(t).split("\\s+");
        List<Item> r = new ArrayList<>();
        for (Item i : itens) {
            String onde = simples(i.nome + " " + i.obs);
            boolean tem = true;
            for (String p : ps) if (!onde.contains(p)) { tem = false; break; }
            if (tem) r.add(i);
        }
        Collator c = Collator.getInstance(new Locale("pt", "BR"));
        r.sort((a, b) -> c.compare(a.nome, b.nome));
        return r;
    }
    synchronized Item achar(String id) throws Exception { exige(); for (Item i : itens) if (i.id.equals(id)) return i; throw new Exception("Essa senha não está mais guardada."); }
    synchronized int quantas() { return itens == null ? 0 : itens.size(); }
    /** O motivo de não servir, ou vazio. */
    synchronized String motivo(String id, String nome, String senha, String obs) {
        String n = nome.trim();
        if (n.isEmpty()) return "Escreva o nome, para achar depois.";
        if (senha.isEmpty()) return "Escreva a senha.";
        if (n.length() > NOME_MAX || senha.length() > SENHA_MAX || obs.length() > OBS_MAX) return "Texto comprido demais.";
        for (Item i : itens) if (!i.id.equals(id) && simples(i.nome).equals(simples(n))) return "Já há uma senha com esse nome. Ponha algo que diferencie, como o e-mail ou o lugar.";
        return id == null && itens.size() >= ITENS_MAX ? "Já há senhas demais guardadas." : "";
    }
    /** id nulo cria. Devolve o que ficou guardado. */
    synchronized Item guardar(String id, String nome, String senha, String obs) throws Exception {
        exige();
        String m = motivo(id, nome, senha, obs);
        if (!m.isEmpty()) throw new Exception(m);
        Item novo = new Item(id == null ? Long.toHexString(new SecureRandom().nextLong()) + Long.toHexString(System.currentTimeMillis()) : achar(id).id);
        novo.nome = nome.trim(); novo.senha = senha; novo.obs = obs.trim(); novo.quando = System.currentTimeMillis();
        List<Item> l = new ArrayList<>(itens);
        l.removeIf((x) -> x.id.equals(novo.id));
        l.add(novo);
        gravar(l, codigo);
        return novo;
    }
    synchronized void tirar(String id) throws Exception {
        achar(id);
        List<Item> l = new ArrayList<>(itens);
        l.removeIf((x) -> x.id.equals(id));
        gravar(l, codigo);
    }

    // ---------------------------------------------------------------- cópia de segurança
    static final class Copia { final List<Item> itens; final String codigo; Copia(List<Item> i, String c) { itens = i; codigo = c; } }
    synchronized boolean temCodigo() { return !codigo.isEmpty(); }
    /** As duas datas ficam fora da cifra: não contam nada das senhas, e a tela avisa da cópia atrasada sem abrir o cofre. */
    private long num(String k) { try { String v = g.ler(k); return v == null ? 0 : Long.parseLong(v); } catch (NumberFormatException e) { return 0; } }
    long mudou() { return num("mudou"); }
    long copiou() { return num("copiou"); }
    /** Vale só depois que a pessoa provou que anotou. As cópias antigas continuam abrindo com o código antigo. */
    synchronized void trocarCodigo(String[] palavras) throws Exception { exige(); gravar(itens, String.join(" ", palavras)); }
    /** O arquivo inteiro, já cifrado. Conferido: ele abre de volta com o mesmo código antes de ser entregue. */
    byte[] arquivo(int vezes) throws Exception {
        String cod;
        byte[] claro;
        int n;
        synchronized (this) {
            exige();
            if (codigo.isEmpty()) throw new Exception("Falta o código da cópia.");
            cod = codigo; n = itens.size();
            claro = new JSONObject().put("itens", paraJson(itens)).toString().getBytes(StandardCharsets.UTF_8);
        }
        byte[] a;
        try { a = (MARCA + Base64.getMimeEncoder().encodeToString(CofreSenha.cifrar(cod.toCharArray(), claro, vezes))).getBytes(StandardCharsets.US_ASCII); } finally { Arrays.fill(claro, (byte) 0); }
        if (lerArquivo(a, cod.split(" ")).itens.size() != n) throw new Exception("A cópia não passou na conferência. Nada foi guardado.");
        return a;
    }
    /** quando: a hora em que a cópia foi preparada, para uma mudança feita depois continuar aparecendo como sem cópia. */
    void copiaFeita(long quando) throws Exception { g.gravar("copiou", "" + Math.max(copiou(), quando)); }
    static Copia lerArquivo(byte[] a, String[] palavras) throws Exception {
        String t = new String(a, StandardCharsets.US_ASCII).replace("\r\n", "\n"), cod = String.join(" ", palavras);
        if (!t.startsWith(MARCA)) throw new Exception("Este arquivo não é uma cópia das suas senhas.");
        byte[] c;
        try { c = Base64.getMimeDecoder().decode(t.substring(MARCA.length()).trim()); } catch (IllegalArgumentException e) { throw new Exception("O arquivo da cópia está estragado."); }
        byte[] claro;
        try { claro = CofreSenha.decifrar(cod.toCharArray(), c); } catch (Exception e) { throw new Exception("O arquivo da cópia está estragado."); }
        if (claro == null) throw new Exception("O código não abre este arquivo. Confira as palavras e a ordem delas, e se o arquivo é o dessa época.");
        try { return new Copia(deJson(new JSONObject(new String(claro, StandardCharsets.UTF_8)).getJSONArray("itens")), cod); } finally { Arrays.fill(claro, (byte) 0); }
    }
    /** Junta a cópia ao cofre aberto: entra o que falta, e o que existe dos dois lados fica com o mais novo. Nada é apagado. Devolve quantas entraram ou mudaram. */
    synchronized int juntar(Copia c) throws Exception {
        exige();
        List<Item> l = new ArrayList<>(itens);
        int n = 0;
        for (Item i : c.itens) {
            Item aqui = null;
            for (Item x : l) if (x.id.equals(i.id)) aqui = x;
            if (aqui != null && aqui.quando >= i.quando) continue;
            if (aqui != null) l.remove(aqui);
            l.add(i);
            n++;
        }
        if (n > 0) gravar(l, codigo.isEmpty() ? c.codigo : codigo);
        return n;
    }

    /** Uma letra por vez, para ouvir sem dúvida. */
    static String soletrar(String s) {
        StringBuilder r = new StringBuilder();
        s.codePoints().forEach((c) -> {
            String t = new String(Character.toChars(c)), nome = SINAIS.indexOf(t) >= 0 ? NOMES[SINAIS.indexOf(t)] : null;
            r.append(r.length() == 0 ? "" : ", ").append(nome != null ? nome : Character.isUpperCase(c) ? t.toLowerCase(Locale.ROOT) + " maiúsculo" : t);
        });
        return r.toString();
    }
    private static final String SINAIS = " .,-_@#$%&*!?/\\+=()[]{}:;'\"<>|~^`";
    private static final String[] NOMES = {"espaço", "ponto", "vírgula", "traço", "sublinhado", "arroba", "cerquilha", "cifrão", "por cento", "e comercial", "asterisco", "exclamação", "interrogação", "barra", "barra invertida", "mais", "igual", "abre parêntese", "fecha parêntese", "abre colchete", "fecha colchete", "abre chave", "fecha chave", "dois pontos", "ponto e vírgula", "apóstrofo", "aspas", "menor que", "maior que", "barra em pé", "til", "circunflexo", "crase"};
}
