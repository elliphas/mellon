package br.somaparte.app;

import android.content.Context;
import android.content.SharedPreferences;

import org.json.JSONArray;
import org.json.JSONObject;

import java.util.ArrayList;
import java.util.List;

/** Ajustes e playlists guardadas, só neste celular. */
final class Dados {
    private Dados() {}
    static final class Lista {
        String nome, endereco, que;
        Lista(String n, String e, String q) { nome = n; endereco = e; que = q; }
    }
    static SharedPreferences prefs(Context c) { return c.getSharedPreferences("som", Context.MODE_PRIVATE); }

    static List<Lista> listas(Context c) {
        List<Lista> r = new ArrayList<>();
        try {
            JSONArray a = new JSONArray(prefs(c).getString("playlists", "[]"));
            for (int i = 0; i < a.length(); i++) { JSONObject o = a.getJSONObject(i); r.add(new Lista(o.getString("nome"), o.getString("endereco"), o.optString("que", "playlist"))); }
        } catch (Exception e) { /* nada guardado */ }
        return r;
    }
    static void guardar(Context c, List<Lista> l) {
        JSONArray a = new JSONArray();
        try { for (Lista x : l) a.put(new JSONObject().put("nome", x.nome).put("endereco", x.endereco).put("que", x.que)); } catch (Exception e) { return; }
        prefs(c).edit().putString("playlists", a.toString()).apply();
    }
    static Lista achar(List<Lista> l, String endereco) { for (Lista x : l) if (x.endereco.equals(endereco)) return x; return null; }
}
