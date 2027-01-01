package br.somaparte.app;

import android.os.Build;
import android.service.quicksettings.Tile;
import android.service.quicksettings.TileService;
import android.widget.Toast;

/** Bloco das Configurações rápidas: liga e desfaz. */
public class Bloco extends TileService {
    @Override public void onStartListening() { mostrar(); }
    @Override public void onClick() {
        if (SomService.ligado()) SomService.desfazer();
        else { String e = SomService.ligar(this); if (!e.isEmpty()) Toast.makeText(getApplicationContext(), "Não liguei: " + Regras.ponto(e), Toast.LENGTH_LONG).show(); }
        mostrar();
    }
    private void mostrar() {
        Tile t = getQsTile();
        if (t == null) return;
        t.setState(SomService.ligado() ? Tile.STATE_ACTIVE : Tile.STATE_INACTIVE);
        t.setLabel(getString(R.string.bloco));
        String c = SomService.codigo;
        t.setSubtitle(c.equals(Regras.LIGADO) ? "Ligado" : c.equals(Regras.LIGANDO) ? "Separando" : c.equals(Regras.SEM_CAIXA) ? "Esperando a caixa" : c.equals(Regras.LIGACAO) ? "Pausa na ligação" : "Desligado");
        if (Build.VERSION.SDK_INT >= 30) t.setStateDescription(t.getSubtitle());
        t.updateTile();
    }
}
