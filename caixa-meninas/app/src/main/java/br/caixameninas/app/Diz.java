package br.caixameninas.app;

import android.content.Context;
import android.media.AudioAttributes;
import android.os.Bundle;
import android.speech.tts.TextToSpeech;
import android.speech.tts.Voice;

import java.util.Set;

/** Fala uma senha, só a pedido, com uma voz que funciona sem internet: voz pela rede mandaria a senha para fora do celular. */
final class Diz {
    interface Falha { void motivo(String m); }
    static final String SEM_VOZ = "Este celular não tem voz em português que funcione sem internet, e a senha não vai para a rede. Use Mostrar.";
    private TextToSpeech tts;
    private boolean pronta;

    void falar(Context c, String t, Falha f) {
        if (pronta) { agora(t, f); return; }
        calar();
        tts = new TextToSpeech(c.getApplicationContext(), (s) -> {
            if (tts == null) return;
            if (s != TextToSpeech.SUCCESS) { calar(); f.motivo("A voz do celular não respondeu. Use Mostrar."); return; }
            Voice v = local();
            if (v == null) { calar(); f.motivo(SEM_VOZ); return; }
            tts.setVoice(v);
            tts.setAudioAttributes(new AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_ASSISTANCE_ACCESSIBILITY).setContentType(AudioAttributes.CONTENT_TYPE_SPEECH).build());
            pronta = true;
            agora(t, f);
        });
    }
    private Voice local() {
        try {
            Voice d = tts.getDefaultVoice();
            if (serve(d)) return d;
            Set<Voice> l = tts.getVoices();
            if (l != null) for (Voice v : l) if (serve(v)) return v;
        } catch (Exception e) { /* motor que não lista vozes: melhor não falar */ }
        return null;
    }
    private static boolean serve(Voice v) { return v != null && !v.isNetworkConnectionRequired() && v.getLocale().getLanguage().matches("pt|por") && (v.getFeatures() == null || !v.getFeatures().contains(TextToSpeech.Engine.KEY_FEATURE_NOT_INSTALLED)); }
    private void agora(String t, Falha f) { if (tts.speak(t, TextToSpeech.QUEUE_FLUSH, new Bundle(), "s") != TextToSpeech.SUCCESS) f.motivo("A voz do celular não falou. Use Mostrar."); }
    void calar() { pronta = false; if (tts != null) { try { tts.stop(); tts.shutdown(); } catch (Exception e) { /* já parou */ } tts = null; } }
}
