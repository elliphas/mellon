package br.leitorbios.app;

import android.os.Bundle;
import android.os.SystemClock;
import android.widget.Button;
import android.widget.LinearLayout;

/** A leitura ao vivo: fala a linha destacada e só o que muda. */
public final class LeituraActivity extends TelaBase {
    private Acompanha segue;
    private final Guia guia = new Guia();
    private Button pausa;
    private boolean pausada;
    /** Última leitura com a tela da BIOS reconhecida, e a hora dela. */
    private Motor.Resultado boa; private long quandoBoa;

    @Override protected void onCreate(Bundle b) {
        super.onCreate(b);
        montar("Leitura", "");
        segue = new Acompanha(frases);
        situacao.setText("Aponte para o monitor.");
        c.addView(situacao);
        prepararCamera();
        dupla(vi.botao("Repetir", true, () -> dizer(ultimo == null ? "Ainda não li nada." : atual() ? frases.aba(boa.leitura.aba) + " " + (boa.leitura.pergunta.isEmpty() ? frases.destaque(boa.leitura) : "Pergunta na tela: " + boa.leitura.pergunta) : ultimo.dica)),
            vi.botao("Ler ajuda da opção", false, this::ajuda));
        dupla(vi.botao("Ler tela toda", false, () -> { if (temos()) lerTexto("Tela da BIOS", frases.tela(boa.leitura)); }),
            vi.botao("Procurar palavra", false, this::procurar));
        dupla(vi.botao("Mudanças que vi", false, () -> dizer(segue.resumo())),
            vi.botao("Guardar tela em texto", false, this::guardar));
        pausa = vi.botao("Pausar fala", false, this::pausar);
        dupla(pausa, vi.botao("Esquecer mudanças", false, () -> { segue.esquecer(); dizer("Esqueci as mudanças. Começo a contar de agora."); }));
        mostrar();
    }

    private void dupla(Button x, Button y) {
        LinearLayout l = new LinearLayout(this);
        for (Button k : new Button[]{x, y}) {
            LinearLayout.LayoutParams p = new LinearLayout.LayoutParams(0, -1, 1);
            p.setMargins(k == x ? 0 : vi.dp(5), vi.dp(10), k == x ? vi.dp(5) : 0, 0);
            k.setMinHeight(vi.dp(76));
            l.addView(k, p);
        }
        c.addView(l);
    }

    private boolean atual() { return boa != null && SystemClock.elapsedRealtime() - quandoBoa < 5000; }
    private boolean temos() {
        if (atual()) return true;
        dizer("Não estou vendo a tela da BIOS agora. " + (ultimo == null ? "" : ultimo.dica));
        return false;
    }

    @Override public void leu(Motor.Resultado r) {
        ultimo = r;
        if (r.leitura.mapa != null) { boa = r; quandoBoa = SystemClock.elapsedRealtime(); }
        else if (!atual()) boa = null;
        String s = segue.nova(r.leitura);
        String d = guia.nova(r.dica, r.leitura.certo(), SystemClock.elapsedRealtime());
        if (pausada) return;
        if (!s.isEmpty()) dizer(s.trim()); else if (!d.isEmpty() && r.leitura.pergunta.isEmpty()) dizer(d);
    }

    private void ajuda() {
        if (!temos()) return;
        String a = boa.leitura.ajuda;
        if (a.isEmpty()) { dizer("Não li nenhuma ajuda nesta tela."); return; }
        Leitura.Linha l = boa.leitura.certo() ? boa.leitura.destaque : null;
        dizer((l == null ? "" : frases.nome(l) + ". ") + "Ajuda, em inglês: " + a);
    }

    private void procurar() {
        pedir("Procurar palavra", "Nome em inglês ou português", "Procurar", t -> {
            segue.procurada = t;
            dizer(frases.procurar(t, atual() ? boa.leitura : null) + (Dicionario.chave(t).length() < 2 ? "" : " Aviso quando o destaque chegar nela."));
        });
    }

    private void guardar() {
        if (!temos()) return;
        String t = "Tela da BIOS, " + Guardar.agora() + "\n\n" + frases.tela(boa.leitura) + (boa.leitura.ajuda.isEmpty() ? "" : "\nAjuda: " + boa.leitura.ajuda + "\n") + "\n" + segue.resumo() + "\n";
        String aba = boa.leitura.aba.replaceAll("[^A-Za-z0-9 &.]", "");
        aoLado(() -> { Guardar.emDownload(this, "", "Tela " + Guardar.agora() + " " + aba + ".txt", "text/plain", t.getBytes("UTF-8")); return "Tela guardada em Download, Leitor de BIOS."; });
    }

    private void pausar() {
        pausada = !pausada;
        pausa.setText(pausada ? "Voltar a falar" : "Pausar fala");
        if (!pausada) { segue.recomecar(); guia.recomecar(); }
        dizer(pausada ? "Fala em pausa. As mudanças continuam sendo anotadas." : "Voltei a falar.");
    }
}
