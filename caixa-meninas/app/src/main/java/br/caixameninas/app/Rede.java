package br.caixameninas.app;

import android.content.Context;
import android.content.SharedPreferences;

import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;

/** A conversa com o servidor da caixa (caixa-meninas/servidor), pela porta de quem é dono. Só fora da linha principal. */
class Rede {
    static SharedPreferences pref(Context c) { return c.getSharedPreferences("app", Context.MODE_PRIVATE); }
    static String servidor(Context c) { Cadastro.preparar(c); return pref(c).getString("servidor", ""); }

    static String guardarServidor(Context c, String e) throws Exception {
        String s = e.replaceAll("/+$", "");
        if (s.isEmpty()) throw new Exception("Escreva o endereço da sua caixa.");
        boolean outra = !s.equals(servidor(c));
        pref(c).edit().putString("servidor", enderecoCerto(s)).apply();
        if (outra) Cadastro.esquecer(c);
        return s;
    }
    static String enderecoCerto(String s) throws Exception {
        if (!s.matches("https://[A-Za-z0-9.-]+(:[0-9]{1,5})?")) throw new Exception("O endereço tem de começar com https e ter só o nome do servidor.");
        return s;
    }

    static JSONObject pedir(Context c, String metodo, String caminho, JSONObject corpo) throws Exception {
        String chave = Cofre.dono(c), base = servidor(c);
        if (base.isEmpty()) throw new Exception("Este app ainda não está ligado a uma caixa. Em Mais, Servidor, escreva o endereço dela.");
        HttpURLConnection h = null;
        try {
            h = (HttpURLConnection) new URL(base + "/dono" + caminho).openConnection();
            h.setConnectTimeout(15000);
            h.setReadTimeout(30000);
            h.setUseCaches(false);
            h.setInstanceFollowRedirects(false); // a chave nunca segue para outro endereço
            h.setRequestMethod(metodo);
            h.setRequestProperty("Authorization", "Bearer " + chave);
            if (corpo != null) {
                h.setDoOutput(true);
                h.setRequestProperty("Content-Type", "application/json; charset=utf-8");
                try (OutputStream o = h.getOutputStream()) { o.write(corpo.toString().getBytes("UTF-8")); }
            }
            int r = h.getResponseCode();
            String t = ler(r < 400 ? h.getInputStream() : h.getErrorStream());
            JSONObject j;
            try { j = new JSONObject(t); } catch (Exception e) { throw new Exception("O servidor não respondeu como a caixa. Código " + r + ". Confira o endereço em Mais, Servidor."); }
            if (r == 401) throw new Exception("O servidor não reconheceu a sua chave. Em Mais, Servidor, copie o código, troque o segredo e publique de novo.");
            if (r >= 300) throw new Exception(j.optString("erro", "O servidor respondeu " + r + "."));
            if (j.has("elas")) Pausa.viu(c, j);
            return j;
        } catch (java.net.UnknownHostException e) {
            throw new Exception("Sem internet, ou o endereço do servidor está errado.");
        } catch (java.net.SocketTimeoutException e) {
            throw new Exception("O servidor demorou demais.");
        } catch (java.io.IOException e) {
            throw new Exception("A conexão com o servidor falhou.");
        } finally {
            if (h != null) h.disconnect();
        }
    }

    static String ler(InputStream in) throws Exception {
        if (in == null) return "";
        ByteArrayOutputStream o = new ByteArrayOutputStream();
        byte[] b = new byte[16384];
        int n;
        try (InputStream i = in) { while ((n = i.read(b)) > 0) { o.write(b, 0, n); if (o.size() > 40_000_000) throw new Exception("A resposta do servidor é grande demais."); } }
        return o.toString("UTF-8");
    }
}
