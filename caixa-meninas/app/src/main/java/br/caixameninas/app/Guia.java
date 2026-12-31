package br.caixameninas.app;

import org.json.JSONArray;
import org.json.JSONObject;

import java.net.URLEncoder;
import java.util.ArrayList;
import java.util.List;

/**
 * A instalação guiada pelo GitHub: os endereços de cada passo e a conferência do que dá para ver sem conta (pessoa, cópia do modelo e publicação).
 * O app não entra no GitHub nem na Cloudflare: quem cria conta, chave e segredo é a pessoa, no navegador.
 */
final class Guia {
    /** O repositório modelo, com o conteúdo de caixa-meninas/modelo. Precisa estar público e marcado como Template repository. */
    static final String MODELO = "elliphas/valfenda-caixa", FLUXO = "publicar.yml";
    private static final String GITHUB = "https://github.com/", CLOUDFLARE = "https://dash.cloudflare.com/";
    static final String CHAVE = CLOUDFLARE + "profile/api-tokens?permissionGroupKeys=%5B%7B%22key%22%3A%22workers_scripts%22%2C%22type%22%3A%22edit%22%7D%5D&accountId=%2A&zoneId=all&name=Valfenda";

    private Guia() { }

    static String pessoa(String p) throws Exception { if (!p.matches("[A-Za-z0-9](?:[A-Za-z0-9-]{0,38})")) throw new Exception("O nome de usuário do GitHub tem só letras, números e traço."); return p; }
    static String nome(String n) throws Exception { if (!n.matches("[A-Za-z0-9._-]{1,100}") || n.matches("\\.+")) throw new Exception("O nome do repositório tem só letras, números, ponto e traço, sem espaço."); return n; }
    private static String repo(JSONObject a) throws Exception { return pessoa(a.optString("pessoa")) + "/" + nome(a.optString("repo")); }

    static String endereco(JSONObject a) throws Exception {
        switch (a.optString("passo")) {
            case "contaGithub": return GITHUB + "signup";
            case "copia": return GITHUB + "new?template_owner=" + MODELO.split("/")[0] + "&template_name=" + MODELO.split("/")[1] + "&owner=" + pessoa(a.optString("pessoa")) + "&name=" + URLEncoder.encode(nome(a.optString("repo")), "UTF-8") + "&visibility=public";
            case "contaCloudflare": return CLOUDFLARE + "sign-up";
            case "workers": return CLOUDFLARE + "?to=/:account/workers-and-pages";
            case "chave": return CHAVE;
            case "segredo": return GITHUB + repo(a) + "/settings/secrets/actions/new";
            case "segredos": return GITHUB + repo(a) + "/settings/secrets/actions";
            case "publicar": return GITHUB + repo(a) + "/actions/workflows/" + FLUXO;
            default: throw new Exception("Pedido desconhecido.");
        }
    }

    /** ok, e o motivo quando não. O GitHub responde 60 perguntas por hora sem conta. */
    static JSONObject conferir(JSONObject a) throws Exception {
        switch (a.optString("passo")) {
            case "contaGithub": {
                Object[] r;
                try { r = Servidores.buscar("https://api.github.com/users/" + pessoa(a.optString("pessoa")), "application/vnd.github+json"); } catch (java.io.IOException e) { throw new Exception("O GitHub não respondeu. Confira a internet."); }
                int c = (Integer) r[0];
                if (c == 403 || c == 429) throw new Exception("O GitHub pediu para esperar até uma hora. Dá para seguir sem conferir.");
                return c == 200 ? sim() : nao(c == 404 ? "O GitHub não conhece esse nome. Confira se é o nome de usuário, e não o e-mail." : "O GitHub respondeu com o erro " + c + ".");
            }
            case "modelo": return ha(MODELO, "servidor/caixa.js") ? sim() : nao("O modelo da caixa ainda não está no GitHub. Sem ele, este caminho não anda: use o outro, direto pelo app.");
            case "copia": return ha(repo(a), "servidor/caixa.js") ? sim() : nao("Não achei a cópia com esse nome. Se você a fez privada, o app não consegue ver: pode seguir sem conferir.");
            case "publicar": return execucao(repo(a));
            default: throw new Exception("Pedido desconhecido.");
        }
    }

    private static boolean ha(String repo, String arquivo) throws Exception {
        try { Servidores.github(repo, "contents/" + arquivo, 0); return true; } catch (Exception e) { if (String.valueOf(e.getMessage()).contains("não mostrou")) return false; throw new Exception(maiuscula(e.getMessage()) + "."); }
    }

    /** A última vez em que o fluxo rodou: estado, motivo da falha e o endereço que ele escreveu. */
    private static JSONObject execucao(String repo) throws Exception {
        JSONObject x, o = new JSONObject().put("ok", false);
        try {
            JSONArray l = new JSONObject(Servidores.github(repo, "actions/workflows/" + FLUXO + "/runs?per_page=1", 0)).getJSONArray("workflow_runs");
            if (l.length() == 0) return o.put("estado", "nenhuma").put("motivo", "O GitHub ainda não mostra nenhuma publicação. Toque em Run workflow na página e espere um pouco.");
            x = l.getJSONObject(0);
        } catch (Exception e) { return o.put("estado", "semver").put("motivo", String.valueOf(e.getMessage()).contains("não mostrou") ? "O GitHub não mostrou o fluxo. Se a sua cópia é privada, o app não consegue ver: leia o endereço no fim da publicação e siga." : maiuscula(e.getMessage()) + "."); }
        if (!"completed".equals(x.optString("status"))) return o.put("estado", "andando").put("motivo", "A publicação está andando. Costuma levar uns dois minutos.");
        String endereco = "", passo = "";
        List<String> erros = new ArrayList<>();
        JSONArray jobs = new JSONObject(Servidores.github(repo, "actions/runs/" + x.getLong("id") + "/jobs?per_page=10", 0)).getJSONArray("jobs");
        for (int i = 0; i < jobs.length(); i++) {
            JSONArray p = jobs.getJSONObject(i).optJSONArray("steps"), n = new JSONArray(Servidores.github(repo, "check-runs/" + jobs.getJSONObject(i).getLong("id") + "/annotations", 0));
            for (int k = 0; p != null && k < p.length() && passo.isEmpty(); k++) if ("failure".equals(p.getJSONObject(k).optString("conclusion"))) passo = p.getJSONObject(k).optString("name");
            for (int k = 0; k < n.length(); k++) {
                String m = n.getJSONObject(k).optString("message").trim();
                if ("failure".equals(n.getJSONObject(k).optString("annotation_level"))) erros.add(m);
                else if (m.matches("https://caixa-meninas\\.[a-z0-9-]+\\.workers\\.dev")) endereco = m;
            }
        }
        if ("success".equals(x.optString("conclusion"))) return o.put("ok", true).put("estado", "certo").put("endereco", endereco);
        return o.put("estado", "falhou").put("motivo", "A publicação falhou. " + Motivo.frase(passo, Motivo.doFluxo(erros)));
    }

    private static JSONObject sim() throws Exception { return new JSONObject().put("ok", true); }
    private static JSONObject nao(String m) throws Exception { return new JSONObject().put("ok", false).put("motivo", m); }
    private static String maiuscula(String s) { return s == null || s.isEmpty() ? "Não consegui conferir" : Character.toUpperCase(s.charAt(0)) + s.substring(1); }
}
