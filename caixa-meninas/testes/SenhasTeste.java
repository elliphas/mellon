package br.caixameninas.app;

import java.util.Arrays;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;

/** O cofre de senhas, a cópia de segurança e as palavras. Roda por testes/testar_senhas.js. */
public class SenhasTeste {
    static int n = 0;
    static void ok(boolean c, String nome) { if (!c) { System.out.println("FALHOU: " + nome); System.exit(1); } n++; }
    interface Faz { void faz() throws Exception; }
    static String recusa(Faz f, String nome) { try { f.faz(); } catch (Exception e) { n++; return String.valueOf(e.getMessage()); } ok(false, "devia recusar: " + nome); return ""; }
    static final String S1 = "Senha-De-Mentira 1!", S2 = "outra de mentira";
    static boolean cheio = false;
    static SenhasNucleo novo(Map<String, String> m) {
        return new SenhasNucleo(new SenhasNucleo.Guarda() {
            public String ler(String k) { return m.get(k); }
            public void gravar(String... kv) throws Exception { if (cheio) throw new Exception("sem espaço"); for (int i = 0; i < kv.length; i += 2) if (kv[i + 1] == null) m.remove(kv[i]); else m.put(kv[i], kv[i + 1]); }
        });
    }
    static String nomes(List<SenhasNucleo.Item> l) { StringBuilder s = new StringBuilder(); for (SenhasNucleo.Item i : l) s.append(i.nome).append(';'); return s.toString(); }

    public static void main(String[] x) throws Exception {
        // ---------------------------------------------------------------- palavras
        ok(Palavras.quantas() == 1024, "1024 palavras, 10 bits cada");
        Set<String> v = new HashSet<>();
        for (int i = 0; i < 200; i++) { String s = Palavras.daMuse(); ok(s.matches("[a-z]{3,8}( [a-z]{3,8}){2}"), "senha da Muse: " + s); v.add(s); }
        ok(v.size() > 195, "sorteio que varia");
        for (int i = 0; i < 50; i++) ok(Palavras.paraSite().matches("([A-Z][a-z]{2,7}-){4}[1-9][0-9]"), "senha para site");
        String[] cod = Palavras.sortear(Palavras.DO_CODIGO);
        ok(cod.length == 8 && Arrays.equals(Palavras.ler(String.join(" ", cod), 8), cod), "lê o código");
        StringBuilder feio = new StringBuilder();
        for (int i = 0; i < 8; i++) feio.append(i + 1).append(". ").append(i % 2 == 0 ? cod[i].toUpperCase() : cod[i].substring(0, Math.min(4, cod[i].length()))).append(i % 3 == 0 ? ",\n" : "   ");
        ok(Arrays.equals(Palavras.ler(feio.toString(), 8), cod), "número, vírgula, maiúscula e só o começo");
        ok(recusa(() -> Palavras.ler("casa zzzz", 2), "palavra fora").contains("palavra"), "diz qual palavra");
        ok(recusa(() -> Palavras.ler(cod[0] + " " + cod[1], 8), "faltam palavras").contains("8 palavras, e aqui há 2"), "diz quantas faltam");

        // ---------------------------------------------------------------- guardar, buscar, editar, apagar
        Map<String, String> m = new HashMap<>();
        SenhasNucleo c = novo(m);
        byte[] k = SenhasNucleo.novaChave();
        ok(!c.existe() && !c.aberto(), "começa sem cofre");
        recusa(() -> c.guardar(null, "a", "b", ""), "guardar sem cofre");
        c.criar(k.clone(), new byte[]{1, 2, 3}, null);
        ok(c.existe() && c.aberto() && Arrays.equals(c.embrulhada(), new byte[]{1, 2, 3}), "criado e aberto");
        SenhasNucleo.Item a = c.guardar(null, " E-mail da Açucena ", S1, "conta do trabalho"), b = c.guardar(null, "Banco", S2, "agência em Olinda");
        ok(nomes(c.buscar("")).equals("Banco;E-mail da Açucena;"), "em ordem");
        ok(nomes(c.buscar("ACUCENA")).equals("E-mail da Açucena;") && nomes(c.buscar("olinda ban")).equals("Banco;") && c.buscar("mentira").isEmpty(), "busca sem acento, na observação, em qualquer ordem, e nunca na senha");
        ok(!c.motivo(null, "", "x", "").isEmpty() && !c.motivo(null, "x", "", "").isEmpty() && c.motivo(null, "banco", "x", "").contains("mesmo nome") == false && !c.motivo(null, "banco", "x", "").isEmpty() && c.motivo(b.id, "BANCO", "x", "").isEmpty(), "motivos");
        for (String t : m.values()) ok(!t.contains(S1) && !t.contains("Banco") && !new String(java.util.Base64.getDecoder().decode(t.matches("[0-9]+") ? "" : t), "ISO-8859-1").contains("Banco"), "nada às claras no aparelho");
        String antes = m.get("dados");
        cheio = true;
        recusa(() -> c.guardar(b.id, "Banco", "nova", ""), "sem espaço");
        cheio = false;
        ok(c.achar(b.id).senha.equals(S2) && antes.equals(m.get("dados")), "falha ao gravar não muda nada");
        c.guardar(b.id, "Banco novo", "nova", "");
        ok(c.quantas() == 2 && c.achar(b.id).senha.equals("nova"), "editar troca no lugar");
        c.trancar();
        ok(!c.aberto() && c.quantas() == 0, "trancado");
        recusa(() -> c.buscar(""), "buscar trancado"); recusa(() -> c.achar(a.id), "achar trancado"); recusa(() -> c.tirar(a.id), "apagar trancado"); recusa(() -> c.arquivo(10), "copiar trancado"); recusa(() -> c.trocarCodigo(cod), "código trancado");
        SenhasNucleo d = novo(m);
        recusa(() -> d.abrir(SenhasNucleo.novaChave()), "outra chave");
        ok(!d.aberto(), "outra chave não abre");
        d.abrir(k.clone());
        ok(d.achar(a.id).senha.equals(S1) && d.quantas() == 2, "abre de novo com tudo");

        // ---------------------------------------------------------------- cópia de segurança
        recusa(() -> d.arquivo(10), "cópia sem código");
        ok(d.copiou() == 0 && d.mudou() > 0 && !d.temCodigo(), "sem cópia ainda");
        d.trocarCodigo(cod);
        byte[] arq = d.arquivo(1000);
        String txt = new String(arq, "US-ASCII");
        ok(txt.startsWith("VALFENDA-SENHAS-1\n") && !txt.contains(S1) && !txt.contains(cod[0] + " "), "arquivo cifrado");
        long quando = System.currentTimeMillis();
        d.copiaFeita(quando);
        ok(d.copiou() == quando && d.copiou() >= d.mudou(), "cópia em dia");
        ok(SenhasNucleo.lerArquivo(txt.replace("\n", "\r\n").getBytes("US-ASCII"), cod).itens.size() == 2, "o arquivo aguenta troca de fim de linha");
        String[] errado = cod.clone();
        errado[0] = cod[0].equals("casa") ? "bala" : "abelha".equals(cod[0]) ? "aberto" : "abelha";
        ok(recusa(() -> SenhasNucleo.lerArquivo(arq, errado), "código errado").contains("código não abre"), "código errado");
        recusa(() -> SenhasNucleo.lerArquivo("oi".getBytes(), cod), "outro arquivo");
        ok(recusa(() -> SenhasNucleo.lerArquivo(Arrays.copyOf(arq, 60), cod), "arquivo cortado").contains("estragado"), "arquivo cortado");
        byte[] mexido = arq.clone(); mexido[mexido.length - 20] = (byte) (mexido[mexido.length - 20] == 'A' ? 'B' : 'A');
        recusa(() -> SenhasNucleo.lerArquivo(mexido, cod), "arquivo mexido");

        // celular novo, ou chave invalidada: a cópia vira o cofre e o código segue o mesmo
        Map<String, String> m2 = new HashMap<>(m);
        SenhasNucleo e = novo(m2);
        cheio = true; recusa(() -> e.criar(SenhasNucleo.novaChave(), new byte[]{9}, SenhasNucleo.lerArquivo(arq, cod)), "restaurar sem espaço"); cheio = false;
        ok(m2.equals(m), "restaurar que falha não estraga o cofre antigo");
        e.criar(SenhasNucleo.novaChave(), new byte[]{9}, SenhasNucleo.lerArquivo(arq, cod));
        ok(e.quantas() == 2 && e.achar(a.id).senha.equals(S1) && e.achar(a.id).obs.equals("conta do trabalho") && e.temCodigo() && e.copiou() >= e.mudou(), "restaurado inteiro");

        // juntar: entra o que falta, vale o mais novo, nada some
        Thread.sleep(5);
        d.guardar(a.id, "E-mail da Açucena", "mais nova", "");
        d.tirar(b.id);
        SenhasNucleo.Item so = d.guardar(null, "Só aqui", "z", "");
        ok(d.copiou() < d.mudou(), "mudança depois da cópia aparece");
        ok(d.juntar(SenhasNucleo.lerArquivo(arq, cod)) == 1 && d.quantas() == 3 && d.achar(a.id).senha.equals("mais nova") && d.achar(b.id).senha.equals("nova") && d.achar(so.id) != null, "juntar");
        ok(d.juntar(SenhasNucleo.lerArquivo(arq, cod)) == 0, "juntar de novo não repete");
        d.apagar();
        ok(!d.existe() && m.isEmpty(), "apagar tira tudo");

        ok(SenhasNucleo.soletrar("Ab 1-ç").equals("a maiúsculo, b, espaço, 1, traço, ç"), "soletrar: " + SenhasNucleo.soletrar("Ab 1-ç"));
        for (int i = 33; i < 127; i++) { String t = SenhasNucleo.soletrar("" + (char) i); ok(Character.isLetterOrDigit(i) || t.length() > 1, "sinal sem nome: " + (char) i); }
        System.out.println("Cofre de senhas: " + n + " conferências, tudo certo.");
    }
}
