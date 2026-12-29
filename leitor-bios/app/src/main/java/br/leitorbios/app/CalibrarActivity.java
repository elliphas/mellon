package br.leitorbios.app;

import android.os.Bundle;
import android.os.SystemClock;
import android.widget.Button;

import java.io.File;
import java.text.SimpleDateFormat;
import java.util.ArrayList;
import java.util.Date;
import java.util.List;
import java.util.Locale;

/** Passo a passo falado: enquadrar, captar cada aba e aprender o destaque com a seta para baixo. A calibração antiga só sai no fim. */
public final class CalibrarActivity extends TelaBase {
    /** 0 enquadrar; 1 a 7 abas; 8 e 9 primeira seta (antes e depois); 10 segunda seta; 11 fim. */
    private int passo;
    private final Captador captador = new Captador();
    private final Guia guia = new Guia();
    private final Aprender aprender = new Aprender();
    private final List<Aprender.Captura> abas = new ArrayList<>();
    private Aprender.Captura antes, espera;
    private Motor.Resultado esperaR;
    private boolean bom;
    private File novas;
    private Button captar, certo, denovo, pular;

    @Override protected void onCreate(Bundle b) {
        super.onCreate(b);
        montar("Calibrar", "Com o PC na BIOS, prenda ou apoie o celular deitado de frente para o monitor. São sete abas e duas setas para baixo. Só ande com as setas: não aperte Enter nem F10.");
        novas = new File(getCacheDir(), "calibracao");
        Guardar.apagar(novas); novas.mkdirs();
        c.addView(situacao);
        prepararCamera();
        captar = vi.botao("Captar", true, this::captar);
        certo = vi.botao("Está certo, continuar", true, this::confirmar);
        denovo = vi.botao("Captar de novo", false, () -> { espera = null; botoes(); captar(); });
        pular = vi.botao("Pular", false, this::pular);
        c.addView(captar); c.addView(certo); c.addView(denovo); c.addView(pular);
        c.addView(vi.botao("Repetir a instrução", false, () -> dizer(instrucao())));
        c.addView(vi.botao("Cancelar", false, () -> confirmar("Sair sem terminar? A calibração anterior continua valendo.", "Sair", this::finish)));
        mostrar();
        botoes();
        h.postDelayed(() -> { if (passo == 0) dizer(instrucao()); }, 900);
    }

    @Override protected Perfil perfilDaCamera() { return new Perfil(); }

    private String instrucao() {
        switch (passo) {
            case 0: return "Passo 1: enquadrar. Mova o celular até ouvir: tela inteira, não mexa. Depois toque em Continuar.";
            case 8: return "Agora o destaque. Vá para uma tela com várias opções seguidas, como a aba Boot, e suba até a primeira. Toque em Captar.";
            case 9: return "Aperte a seta para baixo uma vez no teclado do PC. Depois toque em Captar.";
            case 10: return "Só mais uma. Aperte a seta para baixo mais uma vez e toque em Captar.";
            case 11: return "Calibração pronta.";
            default: return "Aba " + passo + " de 7. No teclado do PC, use as setas para o lado até a aba " + Perfil.ABAS[passo - 1] + ". Depois toque em Captar.";
        }
    }

    private void botoes() {
        boolean conferindo = espera != null;
        captar.setText(passo == 0 ? "Continuar" : passo == 11 ? "Terminar" : "Captar");
        ver(captar, !conferindo); ver(certo, conferindo); ver(denovo, conferindo);
        ver(pular, !conferindo && passo >= 1 && passo <= 7);
        pular.setText(passo >= 1 && passo <= 7 ? "Pular a aba " + Perfil.ABAS[passo - 1] : "Pular");
    }
    private void ir(int p) { passo = p; espera = null; esperaR = null; botoes(); dizer(instrucao()); focar(captar); }

    private void captar() {
        if (captador.ocupado()) return;
        if (passo == 0) {
            if (bom) ir(1); else dizer("Ainda não está bom. " + (ultimo == null ? "A câmera ainda não mandou imagem." : ultimo.dica));
            return;
        }
        if (passo == 11) { finish(); return; }
        dizer("Solte o celular. Captando.");
        captador.pedir(this::captei);
    }

    private void captei(Motor.Resultado r) {
        if (r.leitura.mapa == null) { dizer("Não reconheci a tela da BIOS. " + r.dica + " Tente de novo. Se não der certo, use Ensinar telas e mande as imagens."); return; }
        Aprender.Captura k = new Aprender.Captura(passo >= 8 ? r.q : null, r.palavras, r.leitura);
        if (passo <= 7) {
            espera = k; esperaR = r;
            String pedida = Perfil.ABAS[passo - 1], lida = r.leitura.aba;
            String s = !r.leitura.abaCerta ? "Não tenho certeza da aba. Parece " + lida + "." : lida.equals(pedida) ? "Captei a aba " + lida + "." : "Atenção: parece a aba " + lida + ", e não " + pedida + ".";
            botoes();
            dizer(s + " " + frases.destaque(r.leitura) + " Está certo?");
            focar(certo);
            return;
        }
        if (passo == 8) { antes = k; gravar("seta-1", r); ir(9); return; }
        String erro = aprender.destaque(antes, k);
        if (erro != null) {
            passo = 8; antes = null; botoes();
            dizer(erro + " Voltei um passo: deixe o destaque na linha de cima e toque em Captar.");
            focar(captar);
            return;
        }
        espera = k; esperaR = r;
        botoes();
        dizer("Vi o destaque descer. " + (r.leitura.destaque == null ? "Não consegui ler o nome da linha." : "A linha destacada agora é: " + frases.linha(r.leitura.destaque)) + " Está certo?");
        focar(certo);
    }

    private void confirmar() {
        if (espera == null) return;
        if (passo <= 7) { abas.add(espera); gravar("aba-" + passo, esperaR); ir(passo + 1); return; }
        antes = espera;
        gravar("seta-" + (passo - 7), esperaR);
        if (passo == 9) { ir(10); return; }
        abas.add(espera);
        Perfil p = aprender.terminar(abas, new SimpleDateFormat("dd/MM/yyyy", Locale.ROOT).format(new Date()));
        if (p == null) { dizer("Não consegui juntar as telas. Refaça a calibração."); return; }
        try {
            Guardar.guardarPerfil(this, p);
        } catch (Exception e) { dizer("Não consegui guardar: " + e.getMessage() + "."); return; }
        passo = 11; espera = null; esperaR = null; botoes();
        dizer("Calibração pronta e guardada, com " + abas.size() + " telas. Deixe o celular neste mesmo lugar para ler melhor. Dá para refazer, exportar ou apagar na tela inicial.");
        focar(captar);
        fila.execute(() -> Guardar.trocarCapturas(getApplicationContext(), novas));
    }

    private void pular() { if (passo >= 1 && passo <= 7) { captador.cancelar(); ir(passo + 1); } }

    /** Uma por vez, na ordem: a troca das capturas no fim espera as gravações. */
    private final java.util.concurrent.ExecutorService fila = java.util.concurrent.Executors.newSingleThreadExecutor();
    private void gravar(String nome, Motor.Resultado r) {
        String t = Relatorio.de(r.q, r.palavras, r.leitura, r.dica, r.demorou, frases, Ajustes.versao(this));
        fila.execute(() -> {
            try {
                Guardar.gravar(new File(novas, nome + ".jpg"), Guardar.jpeg(r.imagem));
                Guardar.gravar(new File(novas, nome + ".txt"), t.getBytes("UTF-8"));
            } catch (Exception e) { h.post(() -> dizer("Não consegui guardar a imagem desta tela: " + e.getMessage() + ".")); }
        });
    }

    @Override public void leu(Motor.Resultado r) {
        super.leu(r);
        bom = r.leitura.mapa != null && r.dica.equals(Enquadrar.BOM);
        if (captador.ocupado()) { captador.leu(r); return; }
        if (passo == 11 || espera != null) return;
        String d = guia.nova(r.dica, passo > 0, SystemClock.elapsedRealtime());
        if (!d.isEmpty() && !(passo > 0 && d.equals(Enquadrar.BOM))) dizer(d);
    }
    @Override protected void onStop() { super.onStop(); captador.cancelar(); }
    @Override protected void onDestroy() { fila.shutdown(); super.onDestroy(); }
}
