package br.leitorbios.app;

import android.net.Uri;
import android.os.Bundle;
import android.os.SystemClock;
import android.widget.Button;

import java.util.ArrayList;
import java.util.List;

/** Capta telas da BIOS da pessoa e exporta imagem e texto lido, para ajustar o app. */
public final class EnsinarActivity extends TelaBase {
    private final Captador captador = new Captador();
    private final Guia guia = new Guia();
    private final List<Uri> arquivos = new ArrayList<>();
    private final String pasta = "Ensino " + Guardar.agora();
    private Button mandar;
    private int n;

    @Override protected void onCreate(Bundle b) {
        super.onCreate(b);
        montar("Ensinar telas", "Deixe a tela da BIOS no monitor e toque em Captar. Repita em cada aba e submenu, e também com uma lista de valores aberta e com a pergunta de sair. Cada tela vira uma imagem e um texto em Download, Leitor de BIOS. Não capte telas com senha nem número de série.");
        c.addView(situacao);
        situacao.setText("Nenhuma tela captada.");
        prepararCamera();
        c.addView(vi.botao("Captar esta tela", true, this::captar));
        mandar = vi.botao("Compartilhar o que captei", false, () -> compartilhar("Telas da BIOS", arquivos));
        c.addView(mandar);
        ver(mandar, false);
        mostrar();
    }

    private void captar() {
        if (captador.ocupado()) return;
        dizer("Solte o celular. Captando.");
        captador.pedir(r -> {
            String aba = r.leitura.aba.isEmpty() ? "sem aba" : r.leitura.aba.replaceAll("[^A-Za-z0-9 .]", "e");
            String nome = String.format(java.util.Locale.ROOT, "%02d %s", ++n, aba);
            String txt = Relatorio.de(r.q, r.palavras, r.leitura, r.dica, r.demorou, frases, Ajustes.versao(this));
            int numero = n;
            aoLado(() -> {
                Uri i = Guardar.emDownload(this, pasta, nome + ".jpg", "image/jpeg", Guardar.jpeg(r.imagem));
                Uri t = Guardar.emDownload(this, pasta, nome + ".txt", "text/plain", txt.getBytes("UTF-8"));
                h.post(() -> { arquivos.add(i); arquivos.add(t); ver(mandar, true); });
                String aviso = r.dica.equals(Enquadrar.BOM) ? "" : " Atenção: " + r.dica;
                return "Tela " + numero + " captada. " + (r.leitura.mapa == null ? "Não reconheci a BIOS, mas a imagem foi guardada." : frases.aba(r.leitura.aba) + " " + frases.destaque(r.leitura)) + aviso;
            });
        });
    }

    @Override public void leu(Motor.Resultado r) {
        super.leu(r);
        if (captador.ocupado()) { captador.leu(r); return; }
        String d = guia.nova(r.dica, false, SystemClock.elapsedRealtime());
        if (!d.isEmpty()) dizer(d);
    }
    @Override protected void onStop() { super.onStop(); captador.cancelar(); }
}
