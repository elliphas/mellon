package br.caixameninas.app;

import android.os.Build;
import android.os.Handler;
import android.os.Looper;
import android.service.quicksettings.Tile;
import android.service.quicksettings.TileService;

/** Bloco dos ajustes rápidos: pausa tudo na hora, mesmo com a tela bloqueada. Ligar de novo pede o desbloqueio. */
public class BlocoPausa extends TileService {
    @Override public void onStartListening() {
        desenhar();
        // confirma com o servidor: a pausa pode ter mudado em outro lugar
        new Thread(() -> { try { Rede.pedir(this, "GET", "/estado", null); } catch (Exception e) { return; } new Handler(Looper.getMainLooper()).post(this::desenhar); }).start();
    }

    private void desenhar() {
        Tile t = getQsTile();
        if (t == null) return;
        boolean p = Pausa.ligada(this);
        String estado = p ? "Em pausa" : "Conversando";
        t.setState(p ? Tile.STATE_INACTIVE : Tile.STATE_ACTIVE);
        t.setLabel(getString(R.string.app_name));
        t.setContentDescription("Conversa das assistentes, " + estado.toLowerCase());
        if (Build.VERSION.SDK_INT >= 29) t.setSubtitle(estado);
        if (Build.VERSION.SDK_INT >= 30) t.setStateDescription(estado);
        t.updateTile();
    }

    @Override public void onClick() {
        boolean liga = !Pausa.ligada(this);
        if (!liga && isLocked()) unlockAndRun(() -> mudar(false)); else mudar(liga);
    }

    private void mudar(boolean liga) {
        new Thread(() -> { Pausa.dizer(this, Pausa.mudar(this, liga)); new Handler(Looper.getMainLooper()).post(this::desenhar); }).start();
    }
}
