package br.leitorbios.app;

import android.content.Context;
import android.speech.tts.TextToSpeech;
import android.view.View;
import android.view.accessibility.AccessibilityManager;

import java.util.Locale;

/** Fala pelo TalkBack ou pela voz do Android. Com o TalkBack desligado, sempre pela voz do Android. */
final class Fala {
    private final Context c; private final View v; private final boolean preferirVoz;
    private TextToSpeech tts; private boolean pronta; private String espera;

    Fala(Context c, View v) {
        this.c = c; this.v = v;
        preferirVoz = Ajustes.prefs(c).getBoolean("vozAndroid", false);
        if (preferirVoz || !talkback()) abrir();
    }

    private boolean talkback() {
        AccessibilityManager m = c.getSystemService(AccessibilityManager.class);
        return m != null && m.isEnabled() && m.isTouchExplorationEnabled();
    }
    private void abrir() {
        if (tts != null) return;
        tts = new TextToSpeech(c, s -> {
            if (s != TextToSpeech.SUCCESS || tts == null) return;
            tts.setLanguage(new Locale("pt", "BR"));
            pronta = true;
            if (espera != null) { tts.speak(espera, TextToSpeech.QUEUE_FLUSH, null, "f"); espera = null; }
        });
    }

    void falar(String t) {
        if (t.isEmpty()) return;
        if (!preferirVoz && talkback()) { v.announceForAccessibility(t); return; }
        abrir();
        if (pronta) tts.speak(t, TextToSpeech.QUEUE_FLUSH, null, "f"); else espera = t;
    }
    void calar() { if (pronta) tts.stop(); }
    void fechar() { if (tts != null) { tts.shutdown(); tts = null; pronta = false; } }
}
