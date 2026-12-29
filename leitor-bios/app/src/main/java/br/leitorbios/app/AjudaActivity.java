package br.leitorbios.app;

import android.os.Bundle;

/** Ajuda: cada assunto é um título. O texto fica em assets/ajuda.txt, com "# " antes de cada título. */
public final class AjudaActivity extends TelaBase {
    @Override protected void onCreate(Bundle b) {
        super.onCreate(b);
        montar("Ajuda", "");
        for (String l : Ajustes.arquivo(this, "ajuda.txt").split("\n")) {
            if (l.trim().isEmpty()) continue;
            c.addView(l.startsWith("# ") ? vi.titulo(l.substring(2), 21) : vi.texto(l, 18, vi.letra));
        }
        mostrar();
    }
}
