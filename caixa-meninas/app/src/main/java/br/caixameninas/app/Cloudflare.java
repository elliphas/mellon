package br.caixameninas.app;

import org.json.JSONArray;
import org.json.JSONObject;

import java.text.SimpleDateFormat;
import java.util.ArrayList;
import java.util.Date;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.TimeZone;

/**
 * O que o celular sabe fazer na Cloudflare: só as operações da lista Op, com método e caminho fixos. Sem Android, para testar com a API simulada.
 * Endereços, corpos e permissões conferidos em 31/12/2026 na especificação oficial: https://github.com/cloudflare/api-schemas (openapi.json).
 * Publicar a caixa é em CaixaNova.java. Nada aqui apaga domínio, Worker ou dado. Registro de DNS só sai pelo plano do e-mail (Plano), e só MX nulo e SPF que recusa tudo.
 */
final class Cloudflare {
    /** Quem leva o pedido: caminho sempre dentro de https://api.cloudflare.com/client/v4. Devolve o código e o texto. */
    interface Fio { Object[] mandar(String metodo, String caminho, String corpo, String chave) throws Exception; }

    private static final String TRABALHO = "Conta, Workers Scripts, Read", TRABALHO_MUDA = "Conta, Workers Scripts, Edit", DNS = "Zona, DNS, Edit", EMAIL = "Zona, Zone Settings, Edit";
    enum Op {
        CONFERE("GET", "/user/tokens/verify", ""),
        ZONAS("GET", "/zones?per_page=50", "Zona, Zone, Read"),
        DNS_LER("GET", "/zones/{}/dns_records?per_page=100&page={}", DNS),
        DNS_APAGAR("DELETE", "/zones/{}/dns_records/{}", DNS),
        DNS_DEVOLVER("POST", "/zones/{}/dns_records", DNS),
        EMAIL_LER("GET", "/zones/{}/email/routing", EMAIL),
        EMAIL_PRECISA("GET", "/zones/{}/email/routing/dns", EMAIL),
        EMAIL_LIGAR("POST", "/zones/{}/email/routing/dns", EMAIL),
        CACHE("POST", "/zones/{}/purge_cache", "Zona, Cache Purge, Purge"),
        SCRIPTS("GET", "/accounts/{}/workers/scripts", TRABALHO),
        VERSOES("GET", "/accounts/{}/workers/scripts/{}/versions?per_page=100", TRABALHO),
        PUBLICACOES("GET", "/accounts/{}/workers/scripts/{}/deployments?per_page=50", TRABALHO),
        VOLTAR("POST", "/accounts/{}/workers/scripts/{}/deployments", TRABALHO_MUDA),
        CONTAS("GET", "/accounts?per_page=50", "Conta, Workers Scripts, Edit"),
        CASA_LER("GET", "/accounts/{}/workers/subdomain", TRABALHO),
        CASA_CRIAR("PUT", "/accounts/{}/workers/subdomain", TRABALHO_MUDA),
        CAIXA_AJUSTES("GET", "/accounts/{}/workers/scripts/caixa-meninas/settings", TRABALHO),
        CAIXA_PUBLICAR("PUT", "/accounts/{}/workers/scripts/caixa-meninas", TRABALHO_MUDA),
        CAIXA_ENDERECO("POST", "/accounts/{}/workers/scripts/caixa-meninas/subdomain", TRABALHO_MUDA),
        CAIXA_SEGREDO("PUT", "/accounts/{}/workers/scripts/caixa-meninas/secrets", TRABALHO_MUDA),
        NUMEROS("POST", "/graphql", "Conta, Account Analytics, Read");
        final String metodo, caminho, permissao;
        Op(String m, String c, String p) { metodo = m; caminho = c; permissao = p; }
    }
    static final int GRATIS = 100_000;
    private final Fio fio;
    private final String chave;
    private JSONArray zonas;
    Cloudflare(Fio fio, String chave) { this.fio = fio; this.chave = chave; }

    // ---------------------------------------------------------------- pedir
    JSONObject pedir(Op op, JSONObject corpo, String... partes) throws Exception { return enviar(op, corpo == null ? null : corpo.toString(), partes); }
    JSONObject enviar(Op op, String corpo, String... partes) throws Exception {
        String c = op.caminho;
        for (String p : partes) {
            if (!p.matches("[A-Za-z0-9_-]{1,64}")) throw new Exception("Pedido desconhecido.");
            c = c.replaceFirst("\\{\\}", p);
        }
        if (c.contains("{}")) throw new Exception("Pedido incompleto.");
        Object[] r = fio.mandar(op.metodo, c, corpo, chave);
        int codigo = (Integer) r[0];
        JSONObject j;
        try { j = new JSONObject((String) r[1]); } catch (Exception e) { throw new Exception("A Cloudflare respondeu " + codigo + ", sem explicar. Tente daqui a pouco."); }
        boolean certo = op == Op.NUMEROS ? j.optJSONArray("errors") == null || j.optJSONArray("errors").length() == 0 : j.optBoolean("success");
        if (codigo < 300 && certo) return j;
        JSONArray er = j.optJSONArray("errors");
        throw new CaixaNova.Falha(motivo(op, codigo, j), codigo, er == null || er.optJSONObject(0) == null ? 0 : er.optJSONObject(0).optInt("code"));
    }
    private String motivo(Op op, int codigo, JSONObject j) {
        JSONArray l = j.optJSONArray("errors");
        JSONObject e = l == null ? null : l.optJSONObject(0);
        String m = e == null ? "" : e.optString("message");
        int n = e == null ? 0 : e.optInt("code");
        if (codigo == 429) return "a Cloudflare pediu para esperar: foram pedidos demais. Tente daqui a 5 minutos.";
        if (codigo >= 500) return "a Cloudflare está com problema agora, código " + codigo + ".";
        if (codigo == 401 && n == 10000 && op != Op.CONFERE) return "a Cloudflare não autorizou: ou a chave venceu ou foi apagada, ou falta nela a permissão " + op.permissao + ".";
        if (op == Op.CONFERE || codigo == 401 || n == 1000 || n == 6003 || m.toLowerCase(Locale.ROOT).contains("invalid access token")) return "a Cloudflare não aceitou a chave. Ela pode ter vencido, sido apagada ou copiada pela metade.";
        if (codigo == 403 || n == 10000 || n == 9109 || m.toLowerCase(Locale.ROOT).contains("not authorized") || m.toLowerCase(Locale.ROOT).contains("does not have access")) return "falta uma permissão na chave: " + op.permissao + ".";
        return "a Cloudflare recusou: " + (m.isEmpty() ? "código " + codigo : limpo(m)) + ".";
    }
    /** Texto que veio de fora: uma linha, curto e sem a chave, mesmo se ela voltasse na resposta. */
    private String limpo(String t) {
        String s = t.replace(chave, "").replaceAll("[\\p{Cntrl}\\p{Cf}]+", " ").trim().replaceAll("[.\\s]+$", "");
        return s.length() > 240 ? s.substring(0, 240) + "…" : s;
    }
    private static String frase(Exception e) { String m = e.getMessage(); return m == null ? "algo falhou." : m; }

    /** Confere a chave antes de guardar. Devolve até quando vale, ou vazio. */
    String confere() throws Exception {
        JSONObject r = pedir(Op.CONFERE, null).optJSONObject("result");
        String s = r == null ? "" : r.optString("status");
        if (!"active".equals(s)) throw new Exception("disabled".equals(s) ? "a chave está desligada na Cloudflare." : "expired".equals(s) ? "a chave já venceu." : "a Cloudflare não disse que a chave está ativa.");
        return r.isNull("expires_on") ? "" : r.optString("expires_on");
    }
    private JSONArray zonas() throws Exception { if (zonas == null) { zonas = pedir(Op.ZONAS, null).optJSONArray("result"); if (zonas == null) zonas = new JSONArray(); } return zonas; }
    private JSONObject zona(String id) throws Exception {
        JSONArray l = zonas();
        for (int i = 0; i < l.length(); i++) if (l.getJSONObject(i).optString("id").equals(id)) return l.getJSONObject(i);
        throw new Exception("Esse domínio não está entre os que a chave enxerga.");
    }
    JSONArray dominios() throws Exception {
        JSONArray l = zonas(), s = new JSONArray();
        for (int i = 0; i < l.length(); i++) s.put(new JSONObject().put("id", l.getJSONObject(i).optString("id")).put("nome", l.getJSONObject(i).optString("name")));
        return s;
    }
    /** Para publicar a caixa: a conta não precisa ter domínio. Se a lista vier vazia, vale a dos domínios. */
    JSONArray minhasContas() throws Exception {
        JSONArray l = pedir(Op.CONTAS, null).optJSONArray("result"), s = new JSONArray();
        for (int i = 0; l != null && i < l.length(); i++) if (l.getJSONObject(i).optString("id").matches("[a-f0-9]{32}")) s.put(new JSONObject().put("id", l.getJSONObject(i).optString("id")).put("nome", limpo(l.getJSONObject(i).optString("name", "sem nome"))));
        if (s.length() == 0) for (String id : contas()) s.put(new JSONObject().put("id", id).put("nome", "conta do domínio"));
        return s;
    }
    /** As contas vêm dos domínios: assim a chave não precisa de permissão para ler a conta. */
    private Set<String> contas() throws Exception {
        Set<String> s = new LinkedHashSet<>();
        JSONArray l = zonas();
        for (int i = 0; i < l.length(); i++) { JSONObject a = l.getJSONObject(i).optJSONObject("account"); if (a != null && a.optString("id").matches("[a-f0-9]{32}")) s.add(a.optString("id")); }
        if (s.isEmpty()) throw new Exception("a chave não enxerga nenhum domínio, e é por ele que o app descobre a conta. Inclua o domínio em Zone Resources, na Cloudflare.");
        return s;
    }

    // ---------------------------------------------------------------- a resposta falada
    static final class Texto {
        final JSONArray partes = new JSONArray();
        final StringBuilder fala = new StringBuilder();
        Texto diz(String t) { if (fala.length() > 0) fala.append(' '); fala.append(t); return this; }
        Texto parte(String titulo, boolean alerta, List<String> itens) throws Exception { partes.put(new JSONObject().put("titulo", titulo).put("alerta", alerta).put("itens", new JSONArray(itens))); return this; }
        JSONObject pronto() throws Exception { return new JSONObject().put("fala", fala.toString()).put("partes", partes); }
    }
    static String plural(long n, String um, String varios) { return numero(n) + " " + (n == 1 ? um : varios); }
    static String numero(long n) { return String.format(new Locale("pt", "BR"), "%,d", n); }

    // ---------------------------------------------------------------- diagnóstico geral
    JSONObject diagnostico() throws Exception {
        Texto t = new Texto();
        List<String> ch = new ArrayList<>();
        String ate = confere();
        ch.add(ate.isEmpty() ? "A chave está ativa, sem data para vencer." : "A chave está ativa e vence em " + dia(ate) + ".");
        t.parte("Chave", false, ch);
        JSONArray l;
        try { l = zonas(); } catch (Exception e) { t.diz("Não consegui ver os domínios: " + frase(e)); t.parte("Domínios", true, um("Não consegui ver: " + frase(e))); return t.pronto(); }
        if (l.length() == 0) { t.diz("A chave não enxerga nenhum domínio."); t.parte("Domínios", true, um("Nenhum. Inclua o domínio em Zone Resources, na Cloudflare.")); }
        for (int i = 0; i < l.length() && i < 10; i++) {
            JSONObject z = l.getJSONObject(i);
            String nome = z.optString("name"), id = z.optString("id");
            List<String> itens = new ArrayList<>();
            boolean alerta = !"active".equals(z.optString("status")) || z.optBoolean("paused");
            itens.add(estadoZona(z));
            if (alerta) t.diz(nome + ": " + estadoZona(z));
            try {
                Plano p = plano(id);
                itens.add(p.resumo);
                for (String s : p.avisos) itens.add(s);
                t.diz(nome + ": " + p.resumo);
                alerta |= !p.pronto;
                itens.add("DNS: " + plural(p.registros.size(), "registro", "registros") + ".");
            } catch (Exception e) { itens.add("Não consegui ver o e-mail e o DNS: " + frase(e)); t.diz("Não consegui ver o e-mail e o DNS de " + nome + "."); alerta = true; }
            t.parte("Domínio " + nome, alerta, itens);
        }
        if (l.length() > 10) t.diz("Há mais domínios: conferi só os 10 primeiros.");
        try { JSONObject n = numeros(24); t.diz(n.getString("fala")); for (int i = 0; i < n.getJSONArray("partes").length(); i++) t.partes.put(n.getJSONArray("partes").get(i)); }
        catch (Exception e) { t.diz("Não consegui ver erros nem uso: " + frase(e)); t.parte("Erros e uso", true, um("Não consegui ver: " + frase(e))); }
        return t.pronto();
    }
    private static List<String> um(String s) { List<String> l = new ArrayList<>(); l.add(s); return l; }
    private static String estadoZona(JSONObject z) {
        if (z.optBoolean("paused")) return "Em pausa na Cloudflare: o domínio não passa por ela.";
        switch (z.optString("status")) {
            case "active": return "Ativo na Cloudflare.";
            case "pending": case "initializing": return "Ainda não está ativo: falta trocar os servidores de nome no lugar onde o domínio foi registrado, ou esperar a troca valer.";
            case "moved": return "Saiu da Cloudflare: os servidores de nome mudaram.";
            default: return "Estado que não conheço.";
        }
    }

    // ---------------------------------------------------------------- DNS
    private List<JSONObject> registros(String zona) throws Exception {
        List<JSONObject> s = new ArrayList<>();
        for (int pag = 1; pag <= 20; pag++) {
            JSONObject r = pedir(Op.DNS_LER, null, zona, "" + pag);
            JSONArray l = r.optJSONArray("result");
            for (int i = 0; l != null && i < l.length(); i++) s.add(l.getJSONObject(i));
            JSONObject inf = r.optJSONObject("result_info");
            if (l == null || l.length() == 0 || inf == null || pag >= inf.optInt("total_pages", 1)) return s;
        }
        throw new Exception("O domínio tem registros demais para ler aqui.");
    }
    JSONObject dns(String zona) throws Exception {
        String nome = zona(zona).optString("name");
        List<JSONObject> l = registros(zona);
        Map<String, List<String>> g = new LinkedHashMap<>();
        for (String k : new String[]{"Endereços do site e dos serviços", "E-mail", "Provas e outros textos", "Servidores de nome e outros"}) g.put(k, new ArrayList<>());
        for (JSONObject x : l) g.get(grupo(x, nome)).add(simples(x, nome));
        Texto t = new Texto();
        int email = g.get("E-mail").size();
        t.diz(nome + " tem " + plural(l.size(), "registro", "registros") + " de DNS" + (l.isEmpty() ? "." : ", " + (email == 0 ? "nenhum" : numero(email)) + " de e-mail."));
        for (Map.Entry<String, List<String>> x : g.entrySet()) if (!x.getValue().isEmpty()) t.parte(x.getKey(), false, x.getValue());
        return t.pronto();
    }
    static String conteudo(JSONObject x) { return x.optString("content").trim().replaceAll("^\"|\"$", "").replaceAll("\"\\s+\"", "").replaceAll("\\s+", " ").trim(); }
    private static String semPonto(String s) { return s.replaceAll("\\.$", "").toLowerCase(Locale.ROOT); }
    private static boolean raiz(JSONObject x, String zona) { return semPonto(x.optString("name")).equals(semPonto(zona)); }
    private static boolean spf(JSONObject x) { return "TXT".equals(x.optString("type")) && conteudo(x).toLowerCase(Locale.ROOT).matches("v=spf1(\\s.*)?"); }
    /** MX nulo: um ponto no lugar do servidor. Quer dizer "este domínio não recebe e-mail" (RFC 7505). */
    static boolean mxNulo(JSONObject x) { String c = x.optString("content").trim(); return "MX".equals(x.optString("type")) && (c.equals(".") || c.isEmpty()); }
    /** Só o SPF que recusa todo mundo, sem mais nada dentro. */
    static boolean spfRecusaTudo(JSONObject x) { return "TXT".equals(x.optString("type")) && conteudo(x).equalsIgnoreCase("v=spf1 -all"); }
    private static String grupo(JSONObject x, String zona) {
        String t = x.optString("type"), n = semPonto(x.optString("name")), c = conteudo(x).toLowerCase(Locale.ROOT);
        if (t.equals("MX") || spf(x) || n.startsWith("_dmarc.") || n.contains("._domainkey") || c.startsWith("v=dkim1") || c.startsWith("v=dmarc1")) return "E-mail";
        return t.equals("A") || t.equals("AAAA") || t.equals("CNAME") ? "Endereços do site e dos serviços" : t.equals("TXT") ? "Provas e outros textos" : "Servidores de nome e outros";
    }
    static String simples(JSONObject x, String zona) {
        String t = x.optString("type"), n = raiz(x, zona) ? "O domínio inteiro" : x.optString("name"), c = conteudo(x), b = c.toLowerCase(Locale.ROOT), v = x.optBoolean("proxied") ? ", passando pela proteção da Cloudflare" : "";
        if (c.length() > 120) c = c.substring(0, 120) + "…";
        switch (t) {
            case "A": case "AAAA": return n + " aponta para o endereço " + c + v + ".";
            case "CNAME": return n + (n.contains("._domainkey") ? ": assinatura de e-mail, guardada em " : " é um apelido de ") + c + v + ".";
            case "MX": return mxNulo(x) ? n + " diz que não recebe e-mail." : n + " recebe e-mail por " + c + ", prioridade " + x.optInt("priority") + ".";
            case "TXT":
                if (spfRecusaTudo(x)) return n + " diz que ninguém pode mandar e-mail em nome dele.";
                if (spf(x)) return n + ": lista de quem pode mandar e-mail em nome dele, " + c + ".";
                if (b.startsWith("v=dmarc1")) return n + ": o que fazer com e-mail falso, " + (b.contains("p=reject") ? "recusar" : b.contains("p=quarantine") ? "mandar para o spam" : "só observar") + ".";
                if (b.startsWith("v=dkim1") || n.contains("._domainkey")) return n + ": assinatura dos e-mails.";
                return n + ": texto, " + c + ".";
            case "NS": return n + " usa o servidor de nome " + c + ".";
            default: return n + ": registro do tipo " + t + (c.isEmpty() ? "." : ", " + c + ".");
        }
    }

    // ---------------------------------------------------------------- e-mail do domínio
    /** O que falta e o que vai mudar. Nasce de uma leitura da Cloudflare; a página nunca monta nem altera um plano. */
    static final class Plano {
        String zona, nome, resumo = "", impede = "";
        boolean pronto;
        List<JSONObject> registros = new ArrayList<>();
        final List<JSONObject> tirar = new ArrayList<>();
        final List<String> avisos = new ArrayList<>(), passos = new ArrayList<>();
        /** Os registros que atrapalham e os passos têm de ser os mesmos que a pessoa ouviu. */
        String marca() { StringBuilder s = new StringBuilder(zona); for (JSONObject x : tirar) s.append('|').append(x.optString("id")).append(x.optString("content")); for (String p : passos) s.append('|').append(p); return s.toString(); }
        JSONObject json() throws Exception { return new JSONObject().put("fala", resumo + (impede.isEmpty() ? "" : " " + impede)).put("pronto", pronto).put("impede", impede).put("passos", new JSONArray(passos)).put("avisos", new JSONArray(avisos)); }
    }
    Plano plano(String zona) throws Exception {
        Plano p = new Plano();
        p.zona = zona;
        p.nome = zona(zona).optString("name");
        JSONObject e = pedir(Op.EMAIL_LER, null, zona).optJSONObject("result");
        if (e == null) e = new JSONObject();
        boolean ligado = e.optBoolean("enabled");
        String estado = e.optString("status");
        Object cru = pedir(Op.EMAIL_PRECISA, null, zona).opt("result");
        // com registro faltando, a Cloudflare pode responder {record: [...], errors: [...]} em vez da lista
        JSONArray precisa = cru instanceof JSONArray ? (JSONArray) cru : cru instanceof JSONObject ? ((JSONObject) cru).optJSONArray("record") : null;
        p.registros = registros(zona);
        List<JSONObject> outroMx = new ArrayList<>(), outroSpf = new ArrayList<>(), faltam = new ArrayList<>();
        for (JSONObject x : p.registros) {
            if (semPonto(x.optString("name")).equals("_dmarc." + semPonto(p.nome)) && conteudo(x).toLowerCase(Locale.ROOT).contains("p=reject")) p.avisos.add("O domínio manda recusar e-mail falso (DMARC). Isso é bom e não muda aqui.");
            if (!raiz(x, p.nome)) continue;
            if (mxNulo(x) || spfRecusaTudo(x)) p.tirar.add(x);
            else if ("MX".equals(x.optString("type")) && !semPonto(conteudo(x)).endsWith(".mx.cloudflare.net")) outroMx.add(x);
            else if (spf(x) && !conteudo(x).toLowerCase(Locale.ROOT).contains("_spf.mx.cloudflare.net")) outroSpf.add(x);
        }
        for (int i = 0; precisa != null && i < precisa.length(); i++) {
            JSONObject q = precisa.optJSONObject(i);
            if (q == null) continue;
            boolean tem = false;
            for (JSONObject x : p.registros) if (x.optString("type").equals(q.optString("type")) && semPonto(x.optString("name")).equals(semPonto(q.optString("name", p.nome))) && semPonto(conteudo(x)).equals(semPonto(conteudo(q)))) tem = true;
            // lista própria de quem pode mandar e-mail, que já inclui a Cloudflare: serve
            if (spf(q)) for (JSONObject x : p.registros) if (raiz(x, p.nome) && spf(x) && conteudo(x).toLowerCase(Locale.ROOT).contains("_spf.mx.cloudflare.net")) tem = true;
            if (!tem) faltam.add(q);
        }
        p.pronto = ligado && p.tirar.isEmpty() && faltam.isEmpty() && outroMx.isEmpty() && outroSpf.isEmpty() && (estado.isEmpty() || estado.equals("ready") || estado.equals("unlocked"));
        if (p.pronto) { p.resumo = "O e-mail do domínio está ligado e completo."; return p; }
        List<String> oque = new ArrayList<>();
        if (!ligado) oque.add("está desligado");
        if (!p.tirar.isEmpty()) oque.add("há " + plural(p.tirar.size(), "registro que diz não ao e-mail", "registros que dizem não ao e-mail"));
        if (!faltam.isEmpty()) oque.add(faltam.size() == 1 ? "falta 1 registro da Cloudflare" : "faltam " + faltam.size() + " registros da Cloudflare");
        if (!outroMx.isEmpty()) oque.add("há outro serviço de e-mail");
        if (!outroSpf.isEmpty()) oque.add("há outra lista de quem pode mandar e-mail");
        if (oque.isEmpty()) oque.add("a Cloudflare diz que a configuração está errada");
        p.resumo = "O e-mail do domínio não está pronto: " + juntar(oque) + ".";
        if (!outroMx.isEmpty() || !outroSpf.isEmpty()) {
            p.impede = "Não mexo: " + (outroMx.isEmpty() ? "já existe outra lista de quem pode mandar e-mail, e duas ao mesmo tempo quebram o envio" : "o domínio já recebe e-mail por outro serviço, e ligar o da Cloudflare poderia parar o que funciona") + ". Resolva no site da Cloudflare.";
            for (JSONObject x : outroMx) p.avisos.add(simples(x, p.nome));
            for (JSONObject x : outroSpf) p.avisos.add(simples(x, p.nome));
            p.tirar.clear();
            return p;
        }
        for (JSONObject x : p.tirar) p.passos.add("Apagar: " + simples(x, p.nome) + (mxNulo(x) ? " É o MX nulo." : " É o SPF que recusa tudo: " + conteudo(x) + "."));
        p.passos.add(ligado ? "Pedir à Cloudflare para refazer os registros do e-mail." : "Ligar o e-mail do domínio na Cloudflare (Email Routing).");
        for (JSONObject x : faltam) p.passos.add("A Cloudflare cria: " + simples(x, p.nome));
        if (faltam.isEmpty()) p.passos.add("A Cloudflare cria e protege os registros que ela usa para receber e-mail.");
        return p;
    }
    static String juntar(List<String> l) { return l.size() < 2 ? String.join("", l) : String.join(", ", l.subList(0, l.size() - 1)) + " e " + l.get(l.size() - 1); }

    /** Faz o plano que a pessoa confirmou. Se a Cloudflare não ligar o e-mail, devolve os registros apagados. */
    JSONObject consertar(Plano visto) throws Exception {
        zonas = null;
        Plano p = plano(visto.zona);
        if (p.pronto) return new JSONObject().put("fala", "Não precisou mudar nada: o e-mail já está ligado e completo.");
        if (!p.impede.isEmpty()) throw new Exception(p.impede);
        if (!p.marca().equals(visto.marca())) throw new Exception("Os registros mudaram depois que você confirmou. Nada foi alterado. Veja de novo o que vai mudar.");
        List<JSONObject> foram = new ArrayList<>();
        try {
            for (JSONObject x : p.tirar) {
                if (!mxNulo(x) && !spfRecusaTudo(x)) throw new Exception("Pedido desconhecido.");
                foram.add(x); // antes do pedido: se a resposta se perder, pode ter sido apagado
                pedir(Op.DNS_APAGAR, null, p.zona, x.optString("id"));
            }
            pedir(Op.EMAIL_LIGAR, new JSONObject(), p.zona);
        } catch (Exception e) { throw new Exception("O e-mail não foi ligado: " + frase(e) + devolver(p, foram)); }
        try { Plano d = plano(p.zona); return new JSONObject().put("fala", d.pronto ? "Pronto. Conferi na Cloudflare: o e-mail do domínio está ligado e completo." : "A Cloudflare aceitou, mas ainda não aparece completo. " + d.resumo + " Confira de novo daqui a alguns minutos."); }
        catch (Exception e) { return new JSONObject().put("fala", "A Cloudflare aceitou ligar o e-mail, mas não consegui conferir depois: " + frase(e)); }
    }
    private String devolver(Plano p, List<JSONObject> foram) {
        if (foram.isEmpty()) return " Nada foi alterado.";
        List<JSONObject> agora;
        try { agora = registros(p.zona); } catch (Exception e) { return " Não consegui conferir se " + (foram.size() == 1 ? "o registro apagado voltou" : "os registros apagados voltaram") + ". Veja a lista de DNS."; }
        // a resposta pode ter se perdido depois de ligar: aí, devolver o "não" quebraria o e-mail
        for (JSONObject y : agora) if ("MX".equals(y.optString("type")) && raiz(y, p.nome) && semPonto(conteudo(y)).endsWith(".mx.cloudflare.net")) return " Mas os registros da Cloudflare já aparecem no domínio. Confira o e-mail de novo daqui a pouco.";
        int falhou = 0;
        for (JSONObject x : foram) {
            boolean tem = false;
            for (JSONObject y : agora) if (y.optString("type").equals(x.optString("type")) && raiz(y, p.nome) && conteudo(y).equals(conteudo(x))) tem = true;
            if (tem) continue;
            try {
                JSONObject c = new JSONObject().put("type", x.optString("type")).put("name", x.optString("name")).put("content", x.optString("content")).put("ttl", x.optInt("ttl", 1));
                if (mxNulo(x)) c.put("priority", x.optInt("priority"));
                pedir(Op.DNS_DEVOLVER, c, p.zona);
            } catch (Exception e) { falhou++; }
        }
        return falhou == 0 ? " Os registros de antes continuam no lugar: nada mudou." : " E " + plural(falhou, "registro apagado não voltou", "registros apagados não voltaram") + ". Veja a lista de DNS.";
    }

    /** Só a cópia guardada pela Cloudflare. O site busca de novo na próxima visita. */
    JSONObject limparCache(String zona) throws Exception {
        String nome = zona(zona).optString("name");
        pedir(Op.CACHE, new JSONObject().put("purge_everything", true), zona);
        return new JSONObject().put("fala", "A Cloudflare aceitou limpar as cópias guardadas de " + nome + ".");
    }

    // ---------------------------------------------------------------- erros e uso
    private static String data(long ms, String f) { SimpleDateFormat s = new SimpleDateFormat(f, Locale.ROOT); s.setTimeZone(TimeZone.getTimeZone("UTC")); return s.format(new Date(ms)); }
    private static final String PERGUNTA = "query($c: string, $de: string, $ate: string) { viewer { accounts(filter: {accountTag: $c}) { workersInvocationsAdaptive(limit: 1000, filter: {datetime_geq: $de, datetime_leq: $ate}) { sum { requests errors } dimensions { scriptName status } } } } }";
    /** Por Worker: total, erros e o tipo de cada erro. */
    private Map<String, Map<String, Long>> contar(String conta, long de, long ate) throws Exception {
        JSONObject v = new JSONObject().put("c", conta).put("de", data(de, "yyyy-MM-dd'T'HH:mm:ss'Z'")).put("ate", data(ate, "yyyy-MM-dd'T'HH:mm:ss'Z'"));
        JSONObject d = pedir(Op.NUMEROS, new JSONObject().put("query", PERGUNTA).put("variables", v)).optJSONObject("data");
        JSONObject viewer = d == null ? null : d.optJSONObject("viewer");
        JSONArray contas = viewer == null ? null : viewer.optJSONArray("accounts");
        if (contas == null || contas.length() == 0) throw new Exception("a Cloudflare não devolveu números desta conta. Confira a permissão " + Op.NUMEROS.permissao + ".");
        JSONArray l = contas.getJSONObject(0).optJSONArray("workersInvocationsAdaptive");
        if (l == null) throw new Exception("a Cloudflare não devolveu números desta conta.");
        Map<String, Map<String, Long>> s = new LinkedHashMap<>();
        for (int i = 0; i < l.length(); i++) {
            JSONObject x = l.getJSONObject(i), soma = x.getJSONObject("sum"), dim = x.getJSONObject("dimensions");
            Map<String, Long> m = s.computeIfAbsent(dim.optString("scriptName"), k -> new LinkedHashMap<>());
            m.merge("total", soma.optLong("requests"), Long::sum);
            m.merge("erros", soma.optLong("errors"), Long::sum);
            String st = dim.optString("status");
            if (soma.optLong("errors") > 0) m.merge("=" + st, soma.optLong("errors"), Long::sum);
        }
        if (l.length() >= 1000) s.computeIfAbsent("", k -> new LinkedHashMap<>()).put("cortado", 1L);
        return s;
    }
    private static String tipoDeErro(String s) {
        switch (s) {
            case "scriptThrewException": return "erro no código";
            case "exceededResources": case "exceededCpu": case "exceededMemory": return "passou do limite de tempo ou de memória";
            case "internalError": return "erro da própria Cloudflare";
            case "clientDisconnected": return "a pessoa saiu antes da resposta";
            case "scriptNotFound": return "código não encontrado";
            default: return "tipo " + s;
        }
    }
    JSONObject numeros(int horas) throws Exception {
        if (horas != 1 && horas != 6 && horas != 24) throw new Exception("Período fora do permitido.");
        long agora = System.currentTimeMillis(), meiaNoite = agora - agora % 86_400_000L;
        long hoje = 0, erros = 0, total = 0;
        boolean cortado = false, varias = contas().size() > 1;
        long maior = 0;
        List<String> le = new ArrayList<>(), lu = new ArrayList<>();
        for (String conta : contas()) {
            long nesta = 0;
            for (Map.Entry<String, Map<String, Long>> x : contar(conta, agora - horas * 3_600_000L, agora).entrySet()) {
                Map<String, Long> m = x.getValue();
                cortado |= m.containsKey("cortado");
                if (x.getKey().isEmpty()) continue;
                long n = m.getOrDefault("erros", 0L);
                erros += n;
                total += m.getOrDefault("total", 0L);
                List<String> tipos = new ArrayList<>();
                for (Map.Entry<String, Long> y : m.entrySet()) if (y.getKey().startsWith("=")) tipos.add(tipoDeErro(y.getKey().substring(1)) + ", " + numero(y.getValue()));
                if (n > 0) le.add(x.getKey() + ": " + plural(n, "erro", "erros") + " em " + plural(m.getOrDefault("total", 0L), "pedido", "pedidos") + ". " + String.join("; ", tipos) + ".");
            }
            for (Map.Entry<String, Map<String, Long>> x : contar(conta, meiaNoite, agora).entrySet()) {
                cortado |= x.getValue().containsKey("cortado");
                if (x.getKey().isEmpty()) continue;
                long n = x.getValue().getOrDefault("total", 0L);
                nesta += n;
                lu.add(x.getKey() + ": " + plural(n, "pedido", "pedidos") + " hoje.");
            }
            maior = Math.max(maior, nesta);
            hoje += nesta;
        }
        String periodo = horas == 1 ? "na última hora" : "nas últimas " + horas + " horas";
        Texto t = new Texto();
        String fe = erros == 0 ? (total == 0 ? "Nenhum pedido e nenhum erro " + periodo + "." : "Nenhum erro " + periodo + ", em " + plural(total, "pedido", "pedidos") + ".") : plural(erros, "erro", "erros") + " " + periodo + ", em " + plural(total, "pedido", "pedidos") + ".";
        long pct = maior * 100 / GRATIS;
        String fu = "Hoje os servidores receberam " + plural(hoje, "pedido", "pedidos") + (varias ? ", somando as contas." : ".") + " O plano grátis dá " + numero(GRATIS) + " por dia para cada conta: " + (varias ? "a mais usada gastou " : "foi usado ") + (pct == 0 && maior > 0 ? "menos de 1" : "" + pct) + " por cento.";
        if (cortado) fu += " Houve pedidos demais para contar de uma vez: o total pode ser maior.";
        t.diz(fe).diz(fu);
        le.add(0, fe);
        le.add("A Cloudflare dá a quantidade e o tipo, não o texto de cada erro.");
        t.parte("Erros", erros > 0, le);
        lu.add(0, fu);
        lu.add("O dia da Cloudflare vira à meia-noite no horário de Londres, sem horário de verão. Se a conta tiver plano pago, este limite não vale.");
        lu.add("Fora daqui: espaço guardado, leituras e gravações do banco, e tempo de processamento. O espaço da caixa aparece em Servidores.");
        t.parte("Uso do plano grátis", maior * 100 / GRATIS >= 80, lu);
        return t.pronto();
    }

    // ---------------------------------------------------------------- versões de um Worker
    JSONArray workers() throws Exception {
        JSONArray s = new JSONArray();
        for (String c : contas()) { JSONArray l = pedir(Op.SCRIPTS, null, c).optJSONArray("result"); for (int i = 0; l != null && i < l.length(); i++) s.put(new JSONObject().put("conta", c).put("nome", l.getJSONObject(i).optString("id"))); }
        return s;
    }
    private String conta(String conta, String worker) throws Exception {
        JSONArray l = workers();
        for (int i = 0; i < l.length(); i++) if (l.getJSONObject(i).optString("nome").equals(worker) && l.getJSONObject(i).optString("conta").equals(conta)) return conta;
        throw new Exception("Esse servidor não está entre os que a chave enxerga.");
    }
    static String dia(String iso) { return iso.length() < 16 ? "data desconhecida" : iso.substring(8, 10) + "/" + iso.substring(5, 7) + "/" + iso.substring(0, 4); }
    /** A versão de agora e as que já estiveram no ar, da mais nova para a mais velha. Só entra o que já foi publicado e ainda existe. */
    JSONObject versoes(String deConta, String worker) throws Exception {
        String c = conta(deConta, worker);
        JSONObject pub = pedir(Op.PUBLICACOES, null, c, worker).optJSONObject("result"), ver = pedir(Op.VERSOES, null, c, worker).optJSONObject("result");
        JSONArray d = pub == null ? null : pub.optJSONArray("deployments"), itens = ver == null ? null : ver.optJSONArray("items");
        Map<String, JSONObject> existe = new LinkedHashMap<>();
        for (int i = 0; itens != null && i < itens.length(); i++) existe.put(itens.getJSONObject(i).optString("id"), itens.getJSONObject(i));
        JSONArray agora = new JSONArray(), antes = new JSONArray();
        Set<String> vistas = new LinkedHashSet<>();
        for (int i = 0; d != null && i < d.length(); i++) {
            JSONArray vs = d.getJSONObject(i).optJSONArray("versions");
            for (int k = 0; vs != null && k < vs.length(); k++) {
                String id = vs.getJSONObject(k).optString("version_id");
                if (!vistas.add(id)) continue;
                JSONObject x = existe.get(id), o = new JSONObject().put("id", id).put("numero", x == null ? 0 : x.optInt("number")).put("quando", d.getJSONObject(i).optString("created_on"));
                if (i == 0) agora.put(o.put("parte", vs.getJSONObject(k).optInt("percentage")));
                else if (x != null && antes.length() < 10) antes.put(o);
            }
        }
        if (agora.length() == 0) throw new Exception("A Cloudflare não disse qual versão está no ar.");
        return new JSONObject().put("worker", worker).put("conta", c).put("agora", agora).put("antes", antes);
    }
    static JSONObject achar(JSONObject versoes, String id) throws Exception {
        JSONArray l = versoes.getJSONArray("antes");
        for (int i = 0; i < l.length(); i++) if (l.getJSONObject(i).optString("id").equals(id)) return l.getJSONObject(i);
        throw new Exception("Essa versão não está entre as anteriores. Nada mudou.");
    }
    static String nomeDaVersao(JSONObject v) { return (v.optInt("numero") > 0 ? "versão " + v.optInt("numero") + ", " : "versão ") + "publicada em " + dia(v.optString("quando")); }
    /** Relê antes: se alguém publicou depois da confirmação, para. Sem forçar: o que a Cloudflare achar arriscado, ela recusa. */
    JSONObject voltar(JSONObject visto, String versao) throws Exception {
        String worker = visto.getString("worker"), c = visto.getString("conta");
        JSONObject a = versoes(c, worker), alvo = achar(a, versao);
        if (!a.getJSONArray("agora").toString().equals(visto.getJSONArray("agora").toString())) throw new Exception("O servidor mudou depois que você abriu a lista. Nada foi feito. Veja as versões de novo.");
        JSONObject corpo = new JSONObject().put("strategy", "percentage").put("versions", new JSONArray().put(new JSONObject().put("percentage", 100).put("version_id", versao))).put("annotations", new JSONObject().put("workers/message", "Voltar para uma versão anterior, pelo celular"));
        pedir(Op.VOLTAR, corpo, c, worker);
        try {
            JSONArray l = versoes(c, worker).getJSONArray("agora");
            if (l.length() == 1 && l.getJSONObject(0).optString("id").equals(versao)) return new JSONObject().put("fala", "Voltou. A Cloudflare confirma: " + worker + " está na " + nomeDaVersao(alvo) + ". Pode levar um minuto para valer em todo lugar.");
        } catch (Exception e) { /* cai na frase de baixo */ }
        return new JSONObject().put("fala", "A Cloudflare aceitou voltar, mas ainda não consegui confirmar. Veja as versões de novo.");
    }
}
