package br.caixameninas.app;

import org.json.JSONArray;
import org.json.JSONObject;

import java.security.SecureRandom;
import java.util.Locale;
import java.util.Map;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * Publica a caixa na conta da pessoa, direto do celular, sem o GitHub: o servidor, o Durable Object, o código de dono e o endereço workers.dev. Sem Android, para testar com a API simulada.
 * Formato conferido em 31/12/2026: https://developers.cloudflare.com/workers/configuration/multipart-upload-metadata/ e a especificação oficial da API. O plano grátis aceita Durable Object com SQLite, que é o usado aqui.
 * Só mexe na caixa que este caminho publicou (PUBLICADA_POR). A que veio do GitHub, ou de outro lugar, é recusada.
 */
final class CaixaNova {
    static final String NOME = "caixa-meninas", MARCA = "app", MIGRACAO = "v1", PRINCIPAL = "caixa.js";
    private static final String DATA = "2024-11-01"; // a mesma do servidor/wrangler.toml
    /** Falha com o código da Cloudflare, para distinguir "não existe" de "não deu". */
    static final class Falha extends Exception { final int http, codigo; Falha(String m, int http, int codigo) { super(m); this.http = http; this.codigo = codigo; } }

    private final Cloudflare c;
    private final Map<String, String> codigo;
    CaixaNova(Cloudflare c, Map<String, String> codigo) throws Exception {
        if (!codigo.containsKey(PRINCIPAL)) throw new Exception("Este app veio sem o código da caixa.");
        for (String n : codigo.keySet()) if (!n.matches("[a-z][a-z-]{0,40}\\.m?js")) throw new Exception("Arquivo da caixa com nome estranho.");
        this.c = c;
        this.codigo = codigo;
    }
    static String endereco(String sub) { return "https://" + NOME + "." + sub + ".workers.dev"; }
    static String versao(String fonte) { Matcher m = Pattern.compile("VERSAO = '([0-9]+\\.[0-9]+\\.[0-9]+)'").matcher(fonte); return m.find() ? m.group(1) : ""; }
    /** Negativo se a é mais velha que b. */
    static int compara(String a, String b) { String[] x = a.split("\\."), y = b.split("\\."); for (int i = 0; i < 3; i++) { int d = Integer.parseInt(x[i]) - Integer.parseInt(y[i]); if (d != 0) return d; } return 0; }

    // ---------------------------------------------------------------- olhar
    /** O que existe hoje, sem mudar nada. conta vazia: usa a única; com mais de uma, devolve a lista para escolher. */
    JSONObject ver(String conta) throws Exception {
        JSONArray l = c.minhasContas();
        String id = conta, nome = "";
        if (id.isEmpty() && l.length() > 1) return new JSONObject().put("contas", l).put("conta", "");
        if (id.isEmpty()) id = l.getJSONObject(0).getString("id");
        for (int i = 0; i < l.length(); i++) if (l.getJSONObject(i).getString("id").equals(id)) nome = l.getJSONObject(i).getString("nome");
        if (nome.isEmpty()) throw new Exception("Essa conta não está entre as que a chave enxerga.");
        JSONObject o = new JSONObject().put("contas", l).put("conta", id).put("nome", nome).put("versao", versao(codigo.get(PRINCIPAL))).put("existe", false).put("minha", false).put("noAr", "").put("subdominio", subdominio(id));
        JSONArray s = c.pedir(Cloudflare.Op.SCRIPTS, null, id).optJSONArray("result");
        for (int i = 0; s != null && i < s.length(); i++) {
            if (!NOME.equals(s.getJSONObject(i).optString("id"))) continue;
            o.put("existe", true).put("migracao", s.getJSONObject(i).optString("migration_tag"));
            JSONObject r = c.pedir(Cloudflare.Op.CAIXA_AJUSTES, null, id).optJSONObject("result");
            JSONArray b = r == null ? null : r.optJSONArray("bindings");
            for (int k = 0; b != null && k < b.length(); k++) {
                JSONObject x = b.getJSONObject(k);
                if ("PUBLICADA_POR".equals(x.optString("name"))) o.put("minha", MARCA.equals(x.optString("text")));
                if ("VERSAO_PUBLICADA".equals(x.optString("name")) && x.optString("text").matches("[0-9]{1,4}\\.[0-9]{1,4}\\.[0-9]{1,4}")) o.put("noAr", x.optString("text"));
            }
        }
        String sub = o.getString("subdominio");
        return o.put("endereco", sub.isEmpty() ? "" : endereco(sub)).put("impede", impede(o));
    }
    private static String impede(JSONObject o) throws Exception {
        if (!o.optBoolean("existe")) return "";
        if (!o.optBoolean("minha")) return "Já existe nesta conta uma caixa publicada por outro caminho, como o GitHub. O app não troca essa: atualize pelo mesmo caminho de antes. Nada foi mudado.";
        if (!MIGRACAO.equals(o.optString("migracao"))) return "A caixa que está no ar guarda os dados de um jeito que esta versão do app não conhece. Atualize o app antes. Nada foi mudado.";
        if (!o.getString("noAr").isEmpty() && compara(o.getString("versao"), o.getString("noAr")) < 0) return "A caixa que está no ar é mais nova, versão " + o.getString("noAr") + ", que a deste app, " + o.getString("versao") + ". Atualize o app antes.";
        return "";
    }
    private String subdominio(String conta) throws Exception {
        try { JSONObject r = c.pedir(Cloudflare.Op.CASA_LER, null, conta).optJSONObject("result"); String s = r == null ? "" : r.optString("subdomain"); return s.matches("[a-z0-9][a-z0-9-]{0,62}") ? s : ""; }
        catch (Falha e) { if (e.codigo == 10007 || e.http == 404) return ""; throw e; }
    }
    static String nomeCerto(String n) throws Exception { String s = n.trim().toLowerCase(Locale.ROOT); if (!s.matches("[a-z0-9](?:[a-z0-9-]{1,61}[a-z0-9])")) throw new Exception("O nome tem de 3 a 63 letras sem acento, números ou traço, e não começa nem termina com traço."); return s; }

    // ---------------------------------------------------------------- mudar
    /** Olha de novo, publica, liga o endereço. Recados, chaves e segredos que já existem ficam: o código entra por cima e o Durable Object é o mesmo. */
    JSONObject publicar(String conta, String resumoDono, String subNovo) throws Exception {
        if (!resumoDono.matches("[a-f0-9]{64}")) throw new Exception("Não achei a sua chave neste celular.");
        JSONObject o = ver(conta);
        if (!o.getString("impede").isEmpty()) throw new Exception(o.getString("impede"));
        String id = o.getString("conta"), sub = o.getString("subdominio");
        if (sub.isEmpty()) {
            sub = nomeCerto(subNovo);
            c.pedir(Cloudflare.Op.CASA_CRIAR, new JSONObject().put("subdomain", sub), id);
        }
        boolean primeira = !o.optBoolean("existe");
        c.enviar(Cloudflare.Op.CAIXA_PUBLICAR, corpo(primeira, resumoDono), id);
        try { c.pedir(Cloudflare.Op.CAIXA_ENDERECO, new JSONObject().put("enabled", true).put("previews_enabled", false), id); }
        catch (Exception e) { throw new Exception("A caixa foi publicada, mas o endereço dela não ligou: " + e.getMessage() + " Toque de novo em publicar: nada se perde."); }
        return new JSONObject().put("primeira", primeira).put("versao", o.getString("versao")).put("endereco", endereco(sub));
    }
    /** Troca o código de dono: este celular passa a mandar, e o outro deixa de entrar. */
    JSONObject dono(String conta, String resumoDono) throws Exception {
        if (!resumoDono.matches("[a-f0-9]{64}")) throw new Exception("Não achei a sua chave neste celular.");
        JSONObject o = ver(conta);
        if (!o.optBoolean("existe")) throw new Exception("Ainda não há caixa nesta conta.");
        if (!o.getString("impede").isEmpty()) throw new Exception(o.getString("impede"));
        c.pedir(Cloudflare.Op.CAIXA_SEGREDO, new JSONObject().put("name", "RESUMO_DONO").put("text", resumoDono).put("type", "secret_text"), o.getString("conta"));
        return new JSONObject().put("endereco", o.getString("endereco"));
    }
    private static JSONObject liga(String tipo, String nome) throws Exception { return new JSONObject().put("type", tipo).put("name", nome); }
    /** multipart/form-data: a primeira parte é o metadata; depois, um módulo por parte, com o nome que o import usa. */
    String corpo(boolean primeira, String resumoDono) throws Exception {
        String v = versao(codigo.get(PRINCIPAL));
        JSONArray b = new JSONArray().put(liga("durable_object_namespace", "CAIXA").put("class_name", "Caixa")).put(liga("plain_text", "PUBLICADA_POR").put("text", MARCA)).put(liga("plain_text", "VERSAO_PUBLICADA").put("text", v));
        JSONObject m = new JSONObject().put("main_module", PRINCIPAL).put("compatibility_date", DATA).put("bindings", b).put("annotations", new JSONObject().put("workers/message", "Publicada pelo app, versão " + v));
        if (primeira) {
            b.put(liga("secret_text", "RESUMO_DONO").put("text", resumoDono));
            m.put("migrations", new JSONObject().put("new_tag", MIGRACAO).put("new_sqlite_classes", new JSONArray().put("Caixa")));
        } else m.put("keep_bindings", new JSONArray().put("secret_text").put("send_email"));
        StringBuilder s = new StringBuilder();
        String limite;
        do { byte[] r = new byte[16]; new SecureRandom().nextBytes(r); StringBuilder x = new StringBuilder("caixa"); for (byte y : r) x.append(String.format("%02x", y)); limite = x.toString(); } while (String.join("", codigo.values()).contains(limite));
        s.append("--").append(limite).append("\r\nContent-Disposition: form-data; name=\"metadata\"; filename=\"metadata.json\"\r\nContent-Type: application/json\r\n\r\n").append(m).append("\r\n");
        for (Map.Entry<String, String> e : codigo.entrySet()) s.append("--").append(limite).append("\r\nContent-Disposition: form-data; name=\"").append(e.getKey()).append("\"; filename=\"").append(e.getKey()).append("\"\r\nContent-Type: application/javascript+module\r\n\r\n").append(e.getValue()).append("\r\n");
        return s.append("--").append(limite).append("--\r\n").toString();
    }
    /** O tipo que vai no cabeçalho: o corpo em partes começa pelo próprio limite; JSON nunca começa com traço. */
    static String tipo(String corpo) { return corpo.startsWith("--caixa") ? "multipart/form-data; boundary=" + corpo.substring(2, corpo.indexOf('\r')) : "application/json"; }
}
