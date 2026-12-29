package br.leitorbios.app;

import android.content.res.ColorStateList;
import android.os.Bundle;
import android.widget.RadioButton;
import android.widget.RadioGroup;
import android.widget.Switch;

/** Ajustes. */
public final class AjustesActivity extends TelaBase {
    @Override protected void onCreate(Bundle b) {
        super.onCreate(b);
        montar("Ajustes", "");
        opcoes("Quem fala a leitura", new String[]{"TalkBack", "Voz do Android"}, Ajustes.prefs(this).getBoolean("vozAndroid", false) ? 1 : 0, i -> Ajustes.prefs(this).edit().putBoolean("vozAndroid", i == 1).apply());
        chave("Falar também a tradução", "traduzir", true, false);
        opcoes("Brilho da câmera", Ajustes.BRILHOS, Ajustes.brilho(this), i -> Ajustes.prefs(this).edit().putInt("brilho", i).apply());
        c.addView(vi.texto("Se a linha destacada não for lida, experimente outro brilho.", 15, vi.suave));
        opcoes("Cores do app", new String[]{"Igual ao sistema", "Claras", "Escuras"}, Ajustes.prefs(this).getInt("tema", 0), i -> { Ajustes.prefs(this).edit().putInt("tema", i).putBoolean("refazer", true).apply(); recreate(); });
        chave("Mostrar a imagem da câmera", "previa", true, false);
        chave("Esconder as barras do sistema", "esconderBarras", false, true);
        mostrar();
    }

    interface Escolha { void foi(int i); }
    private void opcoes(String nome, String[] o, int atual, Escolha ao) {
        c.addView(vi.titulo(nome, 20));
        RadioGroup g = new RadioGroup(this);
        for (int i = 0; i < o.length; i++) {
            RadioButton r = new RadioButton(this);
            r.setId(android.view.View.generateViewId());
            r.setText(o[i]); r.setTextSize(18); r.setTextColor(vi.letra); r.setMinHeight(vi.dp(52));
            r.setButtonTintList(ColorStateList.valueOf(vi.escuro ? vi.suave : vi.destaque));
            r.setChecked(i == atual);
            int k = i;
            r.setOnClickListener(v -> ao.foi(k));
            g.addView(r, new RadioGroup.LayoutParams(-1, -2));
        }
        c.addView(g);
    }
    private void chave(String nome, String qual, boolean padrao, boolean refaz) {
        Switch s = new Switch(this);
        s.setText(nome); s.setTextSize(18); s.setTextColor(vi.letra); s.setMinHeight(vi.dp(60));
        s.setChecked(Ajustes.prefs(this).getBoolean(qual, padrao));
        s.setOnCheckedChangeListener((v, sim) -> { Ajustes.prefs(this).edit().putBoolean(qual, sim).putBoolean("refazer", refaz || Ajustes.prefs(this).getBoolean("refazer", false)).apply(); if (refaz) recreate(); });
        c.addView(s);
    }
}
