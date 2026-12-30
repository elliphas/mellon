package br.caixameninas.app;

import android.content.Context;
import android.speech.tts.TextToSpeech;
import android.speech.tts.UtteranceProgressListener;
import android.speech.tts.Voice;

import org.json.JSONArray;
import org.json.JSONObject;

import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import java.util.Locale;

/** Lê recados em sequência com a voz do sistema: uma voz e um tom para cada pessoa. */
class Fala {
    interface Ouvinte { void comecou(int item); void acabou(); }
    private static final int PEDACO = 3000;
    private final Context c;
    private final Ouvinte ouvinte;
    private final List<Runnable> espera = new ArrayList<>();
    private TextToSpeech tts;
    private int estado = 1; // 1 abrindo, 0 pronta, -1 falhou
    private volatile String ultimo = "";
    private int leva = 0;

    Fala(Context c, Ouvinte o) { this.c = c; ouvinte = o; }

    /** Na linha principal. Abre a voz só quando alguém pede. */
    private void pronta(Runnable r) {
        if (tts != null && estado != 1) { r.run(); return; }
        espera.add(r);
        if (tts != null) return;
        tts = new TextToSpeech(c, s -> {
            estado = s == TextToSpeech.SUCCESS ? 0 : -1;
            if (estado == 0) {
                tts.setLanguage(new Locale("pt", "BR"));
                tts.setOnUtteranceProgressListener(new UtteranceProgressListener() {
                    @Override public void onStart(String id) { String[] p = id.split(":"); if (p[2].equals("0")) ouvinte.comecou(Integer.parseInt(p[1])); }
                    @Override public void onDone(String id) { if (id.equals(ultimo)) ouvinte.acabou(); }
                    @Override public void onError(String id) { if (id.equals(ultimo)) ouvinte.acabou(); }
                });
            }
            List<Runnable> l = new ArrayList<>(espera);
            espera.clear();
            for (Runnable x : l) x.run();
        });
    }

    interface Volta { void ok(String json); void erro(String m); }

    void falar(JSONObject a, Volta v) {
        pronta(() -> {
            if (estado != 0) { v.erro("A voz do sistema não abriu. Confira o conversor de texto em voz do Android."); return; }
            try {
                tts.stop();
                JSONArray itens = a.getJSONArray("itens");
                JSONObject vozes = a.optJSONObject("vozes");
                tts.setSpeechRate((float) a.optDouble("ritmo", 1));
                leva++;
                List<String[]> pedacos = new ArrayList<>(); // {id, texto, quem}
                for (int i = 0; i < itens.length(); i++) {
                    String t = itens.getJSONObject(i).getString("texto"), quem = itens.getJSONObject(i).getString("quem");
                    int k = 0;
                    while (!t.isEmpty()) {
                        int fim = t.length();
                        if (fim > PEDACO) { fim = t.lastIndexOf(' ', PEDACO); if (fim < 1) fim = PEDACO; }
                        pedacos.add(new String[]{leva + ":" + i + ":" + k++, t.substring(0, fim), quem});
                        t = t.substring(fim).trim();
                    }
                }
                if (pedacos.isEmpty()) { v.ok("{}"); return; }
                ultimo = pedacos.get(pedacos.size() - 1)[0];
                for (String[] p : pedacos) {
                    JSONObject o = vozes == null ? null : vozes.optJSONObject(p[2]);
                    voz(o == null ? "" : o.optString("voz"));
                    tts.setPitch(o == null ? 1f : (float) o.optDouble("tom", 1));
                    tts.speak(p[1], TextToSpeech.QUEUE_ADD, null, p[0]);
                }
                v.ok("{}");
            } catch (Exception e) { v.erro("Não consegui ler em voz alta."); }
        });
    }

    private void voz(String nome) {
        if (!nome.isEmpty()) for (Voice x : lista()) if (x.getName().equals(nome)) { tts.setVoice(x); return; }
        tts.setLanguage(new Locale("pt", "BR"));
    }

    private List<Voice> lista() {
        List<Voice> l = new ArrayList<>();
        try { for (Voice x : tts.getVoices()) if ("pt".equals(x.getLocale().getLanguage()) || "por".equals(x.getLocale().getLanguage())) l.add(x); } catch (Exception e) { /* o motor não lista vozes */ }
        Collections.sort(l, (a, b) -> a.getName().compareTo(b.getName()));
        return l;
    }

    void vozes(Volta v) {
        pronta(() -> {
            JSONArray a = new JSONArray();
            if (estado == 0) {
                int n = 0;
                for (Voice x : lista()) {
                    String pais = x.getLocale().getDisplayCountry(new Locale("pt", "BR"));
                    try { a.put(new JSONObject().put("nome", x.getName()).put("rotulo", "Voz " + (++n) + (pais.isEmpty() ? "" : ", " + pais) + (x.isNetworkConnectionRequired() ? ", pela internet" : ""))); } catch (Exception e) { /* pula */ }
                }
            }
            v.ok(a.toString());
        });
    }

    void parar() { if (tts != null && estado == 0) tts.stop(); }
    void fechar() { if (tts != null) tts.shutdown(); tts = null; estado = 1; }
}
