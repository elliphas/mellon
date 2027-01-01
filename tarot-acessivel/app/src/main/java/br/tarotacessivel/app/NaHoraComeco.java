package br.tarotacessivel.app;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;

/** Depois de ligar o celular (com a tela desbloqueada uma vez) e depois de atualizar o app, Ânima na hora volta a esperar. */
public class NaHoraComeco extends BroadcastReceiver {
    @Override public void onReceive(Context c, Intent i) { if (NaHora.ligada(c)) NaHora.arrumar(c.getApplicationContext()); }
}
