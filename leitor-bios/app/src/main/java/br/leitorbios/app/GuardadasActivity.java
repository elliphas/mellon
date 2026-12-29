package br.leitorbios.app;

import android.app.AlertDialog;
import android.os.Bundle;
import android.widget.Button;

import java.util.Collections;
import java.util.List;

/** Telas guardadas em texto. */
public final class GuardadasActivity extends TelaBase {
    private int fixos;

    @Override protected void onCreate(Bundle b) {
        super.onCreate(b);
        montar("Telas guardadas", "Ficam em Download, Leitor de BIOS. Toque para ler, compartilhar ou apagar.");
        c.addView(situacao);
        fixos = c.getChildCount();
        listar();
        mostrar();
    }

    private void listar() {
        c.removeViews(fixos, c.getChildCount() - fixos);
        List<Guardar.Item> l;
        try { l = Guardar.telas(this); } catch (RuntimeException e) { situacao.setText("Não consegui listar: " + e.getMessage() + "."); return; }
        situacao.setText(l.isEmpty() ? "Nenhuma tela guardada." : l.size() == 1 ? "1 tela guardada." : l.size() + " telas guardadas.");
        for (Guardar.Item i : l) { Button k = vi.botao(i.nome.replace(".txt", ""), false, () -> escolher(i)); c.addView(k); }
    }

    private void escolher(Guardar.Item i) {
        new AlertDialog.Builder(this).setTitle(i.nome).setItems(new String[]{"Ler", "Compartilhar", "Apagar"}, (d, q) -> {
            if (q == 0) try { lerTexto(i.nome, Guardar.texto(this, i.uri)); } catch (Exception e) { dizer("Não consegui abrir: " + e.getMessage() + "."); }
            else if (q == 1) compartilhar(i.nome, Collections.singletonList(i.uri));
            else confirmar("Apagar " + i.nome + "?", "Apagar", () -> {
                try { getContentResolver().delete(i.uri, null, null); listar(); fala.falar("Apagada."); focar(situacao); } catch (RuntimeException e) { dizer("Não consegui apagar: " + e.getMessage() + "."); }
            });
        }).setNegativeButton("Cancelar", null).show();
    }
}
