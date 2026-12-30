package br.caixameninas.app;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.widget.RemoteViews;

/** Widget de um botão só: pausar tudo, ou ligar de novo. O botão faz sempre o que está escrito nele. */
public class WidgetPausa extends AppWidgetProvider {
    private static final String PAUSAR = "br.caixameninas.app.PAUSAR", LIGAR = "br.caixameninas.app.LIGAR";

    static void desenhar(Context c) {
        AppWidgetManager m = AppWidgetManager.getInstance(c);
        if (m == null) return;
        int[] ids = m.getAppWidgetIds(new ComponentName(c, WidgetPausa.class));
        if (ids.length == 0) return;
        boolean p = Pausa.ligada(c);
        RemoteViews v = new RemoteViews(c.getPackageName(), R.layout.widget_pausa);
        v.setTextViewText(R.id.pausa, p ? "Ligar a conversa" : "Pausar as meninas");
        v.setContentDescription(R.id.pausa, p ? "Caixa das Meninas em pausa. Ligar a conversa" : "Caixa das Meninas conversando. Pausar tudo");
        Intent i = new Intent(c, WidgetPausa.class).setAction(p ? LIGAR : PAUSAR);
        v.setOnClickPendingIntent(R.id.pausa, PendingIntent.getBroadcast(c, 1, i, PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT));
        m.updateAppWidget(ids, v);
    }

    @Override public void onUpdate(Context c, AppWidgetManager m, int[] ids) { desenhar(c); }

    @Override public void onReceive(Context c, Intent i) {
        String a = i.getAction();
        if (!PAUSAR.equals(a) && !LIGAR.equals(a)) { super.onReceive(c, i); return; }
        PendingResult r = goAsync();
        new Thread(() -> { try { Pausa.dizer(c, Pausa.mudar(c, PAUSAR.equals(a))); desenhar(c); } finally { r.finish(); } }).start();
    }
}
