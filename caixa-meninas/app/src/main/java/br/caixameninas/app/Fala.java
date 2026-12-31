package br.caixameninas.app;

import android.content.Context;
import android.content.Intent;
import android.content.pm.ResolveInfo;
import android.media.AudioAttributes;
import android.speech.tts.TextToSpeech;
import android.speech.tts.UtteranceProgressListener;
import android.speech.tts.Voice;

import org.json.JSONArray;
import org.json.JSONObject;

import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import java.util.Locale;

/** Lê recados em sequência: um motor de voz à escolha (o do sistema ou outro instalado), uma voz e um tom para cada pessoa. */
class Fala {
    interface Ouvinte { void comecou(int item); void acabou(); /** Um pedaço não saiu. */ default void falhou(boolean ultimo) { if (ultimo) acabou(); } }
    /** Como quem dá uma direção: sai no volume de mídia e só no fone, se houver um. O som de notificação sairia também no alto-falante. */
    static final AudioAttributes DE_AVISO = new AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_ASSISTANCE_NAVIGATION_GUIDANCE).setContentType(AudioAttributes.CONTENT_TYPE_SPEECH).build();
    private static final int PEDACO = 3000;
    private final Context c;
    private final Ouvinte ouvinte;
    private final List<Runnable> espera = new ArrayList<>();
    private TextToSpeech tts;
    private int estado = 1; // 1 abrindo, 0 pronta, -1 falhou
    private volatile String ultimo = "";
    private int leva = 0;
    private String motor = ""; // vazio: o motor do sistema

    Fala(Context c, Ouvinte o) { this.c = c; ouvinte = o; }

    /** Na linha principal. Abre a voz só quando alguém pede. */
    private void pronta(String pedido, Runnable r) {
        // o Android trocaria um motor ausente pelo padrão sem avisar
        String quer = instalado(pedido) ? pedido : "";
        if (!quer.equals(motor) && (estado != 1 || tts == null)) { fechar(); motor = quer; } // sem voz aberta ainda, já abre no motor escolhido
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
                    @Override public void onError(String id) { ouvinte.falhou(id.equals(ultimo)); }
                });
            }
            List<Runnable> l = new ArrayList<>(espera);
            espera.clear();
            for (Runnable x : l) x.run();
        }, motor.isEmpty() ? null : motor);
    }

    private boolean instalado(String pacote) {
        if (pacote.isEmpty()) return true;
        try { c.getPackageManager().getPackageInfo(pacote, 0); return true; } catch (Exception e) { return false; }
    }

    /** Os motores de voz instalados, para a tela Vozes. */
    void motores(Volta v) {
        JSONArray a = new JSONArray();
        try {
            for (ResolveInfo i : c.getPackageManager().queryIntentServices(new Intent(TextToSpeech.Engine.INTENT_ACTION_TTS_SERVICE), 0))
                a.put(new JSONObject().put("pacote", i.serviceInfo.packageName).put("nome", i.loadLabel(c.getPackageManager()).toString()));
        } catch (Exception e) { /* fica só o do sistema */ }
        v.ok(a.toString());
    }

    interface Volta { void ok(String json); void erro(String m); }

    void falar(JSONObject a, Volta v) {
        String pedido = a.optString("motor");
        pronta(pedido, () -> {
            if (estado != 0) { v.erro("A voz não abriu. Confira o motor escolhido em Vozes e o conversor de texto em voz do Android."); return; }
            if (!instalado(pedido)) { v.erro("O motor de voz escolhido não está mais instalado. Escolha outro em Vozes."); return; }
            try {
                boolean aviso = a.optBoolean("aviso");
                if (aviso) tts.setAudioAttributes(DE_AVISO);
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
                    if (!voz(o == null ? "" : o.optString("voz")) && aviso) { tts.stop(); v.erro("O motor de voz não tem português neste celular."); return; }
                    tts.setPitch(o == null ? 1f : (float) o.optDouble("tom", 1));
                    if (tts.speak(p[1], TextToSpeech.QUEUE_ADD, null, p[0]) != TextToSpeech.SUCCESS) { v.erro("O motor de voz recusou o texto. Escolha outro em Vozes."); return; }
                }
                v.ok("{}");
            } catch (Exception e) { v.erro("Não consegui ler em voz alta."); }
        });
    }

    /** Falso: não há essa voz nem outra em português. */
    private boolean voz(String nome) {
        if (!nome.isEmpty()) for (Voice x : lista()) if (x.getName().equals(nome)) { tts.setVoice(x); return true; }
        return tts.setLanguage(new Locale("pt", "BR")) >= TextToSpeech.LANG_AVAILABLE;
    }

    private List<Voice> lista() {
        List<Voice> l = new ArrayList<>();
        try { for (Voice x : tts.getVoices()) if ("pt".equals(x.getLocale().getLanguage()) || "por".equals(x.getLocale().getLanguage())) l.add(x); } catch (Exception e) { /* o motor não lista vozes */ }
        Collections.sort(l, (a, b) -> a.getName().compareTo(b.getName()));
        return l;
    }

    void vozes(JSONObject pedido, Volta v) {
        pronta(pedido.optString("motor"), () -> {
            JSONArray a = new JSONArray();
            if (estado == 0) {
                int n = 0;
                for (Voice x : lista()) {
                    String pais = x.getLocale().getDisplayCountry(new Locale("pt", "BR"));
                    // há motor que dá nome de gente à voz (Kendra: "Meriellen"); código como "pt-br-x-afs-local" vira número
                    String id = x.getName(), quem = id.matches(".*[-_#].*") || id.equals(id.toLowerCase(Locale.ROOT)) ? "Voz " + (++n) : id;
                    try { a.put(new JSONObject().put("nome", id).put("rotulo", quem + (pais.isEmpty() ? "" : ", " + pais) + (x.isNetworkConnectionRequired() ? ", pela internet" : ""))); } catch (Exception e) { /* pula */ }
                }
            }
            v.ok(a.toString());
        });
    }

    void parar() { if (tts != null && estado == 0) tts.stop(); }
    void fechar() { if (tts != null) tts.shutdown(); tts = null; estado = 1; }
}
