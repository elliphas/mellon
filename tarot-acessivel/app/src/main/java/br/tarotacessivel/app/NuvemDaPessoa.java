package br.tarotacessivel.app;

import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/**
 * Criar meu servidor: a página pede, o Java conversa com a API da Cloudflare (a WebView não pode, por CORS).
 * Só fala com api.cloudflare.com, só nos caminhos da instalação, com o token de quem usa, e nunca apaga nada lá.
 * Resposta: window.cfResposta(pedido, status, texto).
 */
class NuvemDaPessoa {
    private static final ExecutorService fila = Executors.newSingleThreadExecutor();
    static final String CAMINHOS = "/(accounts\\?per_page=\\d{1,2}|user/tokens/verify|accounts/[a-f0-9]{32}/workers/(subdomain|scripts|scripts/anima-(loja|conector|mesa)(/(subdomain|settings))?))";

    static void pedir(MainActivity tela, String pedido, String metodo, String caminho, String tipo, String corpo, String token) {
        fila.execute(() -> {
            int status = 0;
            String texto;
            HttpURLConnection c = null;
            try {
                if (caminho == null || !caminho.matches(CAMINHOS)) throw new Exception("caminho não permitido");
                if (!"GET".equals(metodo) && !"PUT".equals(metodo) && !"POST".equals(metodo)) throw new Exception("método não permitido");
                if (token == null || !token.matches("[A-Za-z0-9_-]{30,200}")) throw new Exception("falta o token da Cloudflare");
                c = (HttpURLConnection) new URL("https://api.cloudflare.com/client/v4" + caminho).openConnection();
                c.setInstanceFollowRedirects(false);
                c.setConnectTimeout(20000);
                c.setReadTimeout(120000);
                c.setRequestMethod(metodo);
                c.setRequestProperty("Authorization", "Bearer " + token);
                c.setRequestProperty("Accept", "application/json");
                if (!"GET".equals(metodo)) {
                    if (tipo == null || !tipo.matches("application/json|multipart/form-data; boundary=[A-Za-z0-9]{8,60}")) throw new Exception("tipo não permitido");
                    byte[] b = (corpo == null ? "{}" : corpo).getBytes(StandardCharsets.UTF_8);
                    c.setDoOutput(true);
                    c.setFixedLengthStreamingMode(b.length);
                    c.setRequestProperty("Content-Type", tipo);
                    try (OutputStream o = c.getOutputStream()) { o.write(b); }
                }
                status = c.getResponseCode();
                InputStream in = status >= 400 ? c.getErrorStream() : c.getInputStream();
                ByteArrayOutputStream out = new ByteArrayOutputStream();
                if (in != null) try (InputStream i = in) {
                    byte[] buf = new byte[8192];
                    int n;
                    while ((n = i.read(buf)) > 0) { out.write(buf, 0, n); if (out.size() > 4_000_000) break; }
                }
                texto = out.toString("UTF-8");
            } catch (java.net.UnknownHostException e) {
                texto = "sem internet";
            } catch (java.net.SocketTimeoutException e) {
                texto = "a internet demorou demais";
            } catch (Exception e) {
                texto = String.valueOf(e.getMessage());
            } finally {
                if (c != null) c.disconnect();
            }
            tela.js("window.cfResposta && window.cfResposta(" + JSONObject.quote(pedido) + "," + status + "," + JSONObject.quote(texto) + ")");
        });
    }
}
