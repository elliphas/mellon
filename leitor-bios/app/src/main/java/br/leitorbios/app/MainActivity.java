package br.leitorbios.app;

import android.content.Intent;
import android.net.Uri;
import android.os.Bundle;
import android.widget.Button;
import android.widget.ImageView;
import android.widget.LinearLayout;
import android.view.View;

import java.util.List;

/** Tela inicial. */
public final class MainActivity extends TelaBase {
    private Button calibrar, exportar, apagar;

    @Override protected void onCreate(Bundle b) {
        super.onCreate(b);
        montar("Leitor de BIOS", "Aponte a câmera para o monitor e ouça a linha destacada da BIOS. Tudo é feito no celular, sem internet.");
        ImageView i = new ImageView(this);
        i.setImageResource(R.drawable.icone_frente);
        i.setImportantForAccessibility(View.IMPORTANT_FOR_ACCESSIBILITY_NO);
        i.setBackground(vi.caixa(vi.destaque, 0));
        LinearLayout.LayoutParams p = new LinearLayout.LayoutParams(vi.dp(72), vi.dp(72));
        c.addView(i, 0, p);
        c.addView(vi.botao("Começar a leitura", true, () -> abrir(LeituraActivity.class)));
        c.addView(vi.titulo("Calibração", 22));
        c.addView(situacao);
        calibrar = vi.botao("Calibrar", false, () -> abrir(CalibrarActivity.class));
        exportar = vi.botao("Exportar calibração", false, this::exportar);
        apagar = vi.botao("Apagar calibração", false, () -> confirmar("Apagar a sua calibração e voltar para a de fábrica?", "Apagar", () -> {
            Guardar.apagarCalibracao(this); atualizar(); fala.falar("Calibração apagada. Voltou a de fábrica."); focar(calibrar);
        }));
        c.addView(calibrar); c.addView(exportar); c.addView(apagar);
        c.addView(vi.titulo("Mais", 22));
        c.addView(vi.botao("Ensinar telas", false, () -> abrir(EnsinarActivity.class)));
        c.addView(vi.botao("Telas guardadas", false, () -> abrir(GuardadasActivity.class)));
        c.addView(vi.botao("Ajustes", false, () -> abrir(AjustesActivity.class)));
        c.addView(vi.botao("Ajuda", false, () -> abrir(AjudaActivity.class)));
        c.addView(vi.botao("Baixar versão nova, no navegador", false, () -> {
            try { startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse("https://github.com/elliphas/mellon/raw/main/downloads/leitor-bios.apk"))); }
            catch (RuntimeException e) { fala.falar("Não achei um navegador."); }
        }));
        c.addView(vi.texto("Versão " + Ajustes.versao(this) + ".", 15, vi.suave));
        mostrar();
    }

    private void abrir(Class<?> t) { startActivity(new Intent(this, t)); }

    @Override protected void onResume() {
        super.onResume();
        if (Ajustes.prefs(this).getBoolean("refazer", false)) { Ajustes.prefs(this).edit().remove("refazer").apply(); recreate(); return; }
        atualizar();
    }
    private void atualizar() {
        Perfil p = Guardar.abrirPerfil(this);
        situacao.setText(p.aprendido ? "Calibração sua, feita em " + p.quando + "." : "Calibração de fábrica, feita pelas telas do guia oficial da placa. A sua BIOS pode ser um pouco diferente: calibre para ficar certo.");
        calibrar.setText(p.aprendido ? "Refazer calibração" : "Calibrar");
        ver(exportar, p.aprendido); ver(apagar, p.aprendido);
    }

    private void exportar() {
        fala.falar("Copiando.");
        new Thread(() -> {
            try {
                List<Uri> l = Guardar.exportarCalibracao(this);
                h.post(() -> fala.falar("Copiei para Download, Leitor de BIOS."));
                compartilhar("Calibração do Leitor de BIOS", l);
            } catch (Exception e) { h.post(() -> fala.falar("Não consegui exportar: " + e.getMessage() + ".")); }
        }).start();
    }
}
