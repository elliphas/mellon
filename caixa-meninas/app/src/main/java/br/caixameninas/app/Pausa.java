package br.caixameninas.app;

import android.content.ComponentName;
import android.content.Context;
import android.os.Handler;
import android.os.Looper;
import android.service.quicksettings.TileService;
import android.widget.Toast;

import org.json.JSONObject;

/** Pausar tudo, por qualquer caminho: página, bloco dos ajustes rápidos e widget. Guarda o último estado visto. */
class Pausa {
    static boolean ligada(Context c) { return Rede.pref(c).getBoolean("pausada", false); }

    /** Chega a cada resposta de estado do servidor. */
    static void viu(Context c, JSONObject estado) {
        JSONObject p = estado.optJSONObject("pausa");
        boolean agora = p != null && p.optBoolean("tudo");
        boolean mudou = agora != ligada(c) || !Rede.pref(c).contains("pausada");
        Rede.pref(c).edit().putBoolean("pausada", agora).putLong("silencio", estado.optLong("silencio")).apply(); // o silêncio vale também para o aviso dos servidores
        if (!mudou) return;
        WidgetPausa.desenhar(c);
        try { TileService.requestListeningState(c, new ComponentName(c, BlocoPausa.class)); } catch (Exception e) { /* o bloco não está nos ajustes rápidos */ }
    }

    /** Fora da linha principal. Devolve a frase para falar. */
    static String mudar(Context c, boolean liga) {
        try {
            Rede.pedir(c, "PUT", "/ajustes", new JSONObject().put("pausa", new JSONObject().put("tudo", liga)));
            return liga ? "Conversa das assistentes em pausa." : "Conversa das assistentes ligada de novo.";
        } catch (Exception e) { return "Não mudou. " + e.getMessage(); }
    }

    static void dizer(Context c, String t) { new Handler(Looper.getMainLooper()).post(() -> Toast.makeText(c.getApplicationContext(), t, Toast.LENGTH_LONG).show()); }
}
