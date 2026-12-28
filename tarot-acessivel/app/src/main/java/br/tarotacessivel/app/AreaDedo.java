package br.tarotacessivel.app;

import android.annotation.SuppressLint;
import android.app.Dialog;
import android.content.Context;
import android.graphics.Canvas;
import android.graphics.Color;
import android.graphics.Paint;
import android.graphics.drawable.GradientDrawable;
import android.os.Handler;
import android.os.Looper;
import android.os.SystemClock;
import android.util.DisplayMetrics;
import android.view.Gravity;
import android.view.MotionEvent;
import android.view.View;
import android.widget.Button;
import android.widget.LinearLayout;
import android.widget.TextView;

/**
 * Mesa radiônica (EXPERIMENTAL), caminho D: uma área grande que lê o dedo apoiado. Só lê; as contas ficam em web/mesa-rad-sensor.js (Dedo).
 *
 * COM O TALKBACK. A região de passagem do Android 11 (setTouchExplorationPassthroughRegion) só pode ser pedida por um serviço de
 * acessibilidade, como o próprio TalkBack: um aplicativo comum não tem essa chamada. O que um aplicativo recebe, em qualquer versão:
 *   1. Dedo apoiado e depois arrastado: o Android entrega a exploração por toque como eventos de "pairar" (hover), com a posição real.
 *      A área é uma peça só: o TalkBack diz o nome dela uma vez e não fala mais enquanto o dedo não sai. É o caminho principal.
 *      Precisa apoiar e esperar antes de mexer: um deslize rápido logo no começo é gesto do TalkBack, e não chega aqui.
 *   2. Se não chegar: tocar duas vezes, segurar no segundo toque e arrastar. Aí o Android entrega toques comuns, também lidos aqui.
 * Nada do TalkBack é desligado nem mudado, então não há o que ficar preso.
 *
 * SAÍDA GARANTIDA, sem depender da página: Voltar, o botão Parar, sair do aplicativo e o tempo limite. Todas são tratadas aqui.
 * É uma janela à parte (Dialog): enquanto está aberta, o leitor de tela não alcança a página por trás.
 *
 * Chamadas para a página:
 *   window.mesaRadDedo([[t,x,y,contato],...])  a cada 50 ms; t em ms, x para a direita e y para cima em cm, contato 1 ou 0
 *   window.mesaRadDedoSaiu(motivo)             fechou por aqui: 'voltar', 'botao', 'tempo' ou 'erro'
 */
class AreaDedo {
    private static final int PASSO_MS = 20, LOTE_MS = 50, PARADO_MS = 40;

    private final MainActivity tela;
    private final Handler maos = new Handler(Looper.getMainLooper());
    // tudo daqui para baixo só na thread da interface
    private Dialog janela;
    private Area area;
    private TextView aviso;
    private long inicio, ultimoPonto, ultimoLote;
    private boolean contato, porToque;
    private int dedo;
    private float px, py;
    private final StringBuilder lote = new StringBuilder();
    private float cmX, cmY; // centímetros por pixel

    AreaDedo(MainActivity tela) { this.tela = tela; }

    void abrir(int limiteMs) {
        fechar(null);
        try { montar(); } catch (RuntimeException e) { janela = null; tela.js("window.mesaRadDedoSaiu && window.mesaRadDedoSaiu('erro')"); return; }
        maos.postDelayed(limite, Math.max(10000, Math.min(600000, limiteMs)));
        maos.postDelayed(batida, PASSO_MS);
    }

    boolean aberta() { return janela != null; }

    /** motivo null: foi a página que pediu, ou o aplicativo saiu da frente. */
    void fechar(String motivo) {
        maos.removeCallbacksAndMessages(null);
        if (janela == null) return;
        Dialog d = janela;
        janela = null; area = null; aviso = null; contato = false; porToque = false; lote.setLength(0);
        d.setOnCancelListener(null);
        try { d.dismiss(); } catch (RuntimeException e) { /* a tela já foi embora */ }
        if (motivo != null) tela.js("window.mesaRadDedoSaiu && window.mesaRadDedoSaiu('" + motivo + "')");
    }

    /** Escreve e fala. A região viva só fala quando o texto muda: por isso esvazia antes. */
    void dizer(String texto, boolean urgente) {
        if (janela == null) return;
        maos.removeCallbacksAndMessages(FALA);
        aviso.setAccessibilityLiveRegion(urgente ? View.ACCESSIBILITY_LIVE_REGION_ASSERTIVE : View.ACCESSIBILITY_LIVE_REGION_POLITE);
        aviso.setText("");
        long abriu = SystemClock.uptimeMillis() - inicio; // espera o leitor de tela terminar de anunciar a janela
        maos.postAtTime(() -> { if (aviso != null) aviso.setText(texto); }, FALA, SystemClock.uptimeMillis() + Math.max(60, 700 - abriu));
    }
    private static final Object FALA = new Object();

    private final Runnable limite = () -> fechar("tempo");

    /** O Android não manda nada com o dedo parado: aqui saem as leituras de dedo parado e o sinal de que está tudo vivo. */
    private final Runnable batida = new Runnable() {
        @Override public void run() {
            if (janela == null) return;
            long t = SystemClock.uptimeMillis();
            if (!contato) por(t);
            else if (t - ultimoPonto >= PARADO_MS) por(t - PASSO_MS); // um pouco atrás, para não passar na frente de um evento a caminho
            if (t - ultimoLote >= LOTE_MS) mandar(t);
            maos.postDelayed(this, PASSO_MS);
        }
    };

    private void por(long t) {
        if (t <= ultimoPonto) return; // fora de ordem ou repetido
        ultimoPonto = t;
        lote.append(lote.length() == 0 ? '[' : ',').append('[').append(t - inicio).append(',')
            .append(Math.round(px * cmX * 1e4) / 1e4).append(',').append(Math.round(-py * cmY * 1e4) / 1e4).append(',').append(contato ? 1 : 0).append(']');
    }

    private void mandar(long t) {
        ultimoLote = t;
        if (lote.length() == 0) return;
        String j = lote.append(']').toString();
        lote.setLength(0);
        tela.js("window.mesaRadDedo && window.mesaRadDedo(" + j + ")");
    }

    private void comeca(MotionEvent e, int qual, boolean toque) {
        if (contato) solta(e.getEventTime()); // trocou de jeito: o salto entre os dois não é movimento
        porToque = toque; dedo = e.getPointerId(qual);
        px = e.getX(qual); py = e.getY(qual);
        contato = true;
        por(e.getEventTime());
        area.ponto(px, py, true);
    }
    private void anda(MotionEvent e) {
        int i = e.findPointerIndex(dedo);
        if (!contato || i < 0) return;
        for (int h = 0; h < e.getHistorySize(); h++) { px = e.getHistoricalX(i, h); py = e.getHistoricalY(i, h); por(e.getHistoricalEventTime(h)); }
        px = e.getX(i); py = e.getY(i); por(e.getEventTime());
        area.ponto(px, py, true);
    }
    private void solta(long t) {
        contato = false; porToque = false;
        por(Math.max(t, ultimoPonto + 1));
        if (area != null) area.ponto(px, py, false);
    }

    private int dp(int v) { return Math.round(v * tela.getResources().getDisplayMetrics().density); }

    private void montar() {
        DisplayMetrics m = tela.getResources().getDisplayMetrics();
        // alguns aparelhos informam a densidade física errada: longe demais da normal, vale a normal
        float dx = Math.abs(m.xdpi / m.densityDpi - 1) < 0.5f ? m.xdpi : m.densityDpi, dy = Math.abs(m.ydpi / m.densityDpi - 1) < 0.5f ? m.ydpi : m.densityDpi;
        cmX = 2.54f / dx; cmY = 2.54f / dy;
        inicio = SystemClock.uptimeMillis(); ultimoPonto = inicio; ultimoLote = inicio;

        LinearLayout tudo = new LinearLayout(tela);
        tudo.setOrientation(LinearLayout.VERTICAL);
        tudo.setBackgroundColor(Color.rgb(20, 16, 38));
        tudo.setFitsSystemWindows(true); // fora das barras do sistema, também no Android 15
        tudo.setKeepScreenOn(true);

        aviso = new TextView(tela);
        aviso.setTextColor(Color.WHITE); aviso.setTextSize(18); aviso.setGravity(Gravity.CENTER);
        aviso.setMinLines(3); aviso.setMaxLines(5);
        aviso.setPadding(dp(16), dp(8), dp(16), dp(8));
        tudo.addView(aviso, new LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT));

        area = new Area(tela);
        area.setContentDescription("Área do dedo");
        area.setFocusable(true);
        area.setImportantForAccessibility(View.IMPORTANT_FOR_ACCESSIBILITY_YES);
        GradientDrawable fundo = new GradientDrawable();
        fundo.setColor(Color.rgb(38, 30, 66)); fundo.setCornerRadius(dp(24)); fundo.setStroke(dp(2), Color.rgb(230, 196, 110));
        area.setBackground(fundo);
        LinearLayout.LayoutParams la = new LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, 0, 1);
        la.setMargins(dp(28), 0, dp(28), dp(12)); // longe da borda, onde o deslize para o lado é o Voltar do sistema
        tudo.addView(area, la);

        Button parar = new Button(tela);
        parar.setText("Parar"); parar.setAllCaps(false); parar.setTextSize(20); parar.setTextColor(Color.rgb(20, 16, 38));
        GradientDrawable fb = new GradientDrawable(); fb.setColor(Color.rgb(230, 196, 110)); fb.setCornerRadius(dp(16));
        parar.setBackground(fb);
        parar.setOnClickListener(v -> fechar("botao"));
        LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, dp(64));
        lp.setMargins(dp(28), 0, dp(28), dp(16));
        tudo.addView(parar, lp);

        Dialog d = new Dialog(tela, android.R.style.Theme_Material_NoActionBar);
        d.setTitle("Mesa do Arcanjo Miguel");
        d.setContentView(tudo);
        d.setCanceledOnTouchOutside(false);
        d.setOnCancelListener(x -> fechar("voltar")); // o Voltar do Android ou o gesto de voltar do TalkBack
        janela = d;
        d.show();
    }

    /** A área: lê toques comuns e, com o leitor de tela explorando, os eventos de pairar. O ponto que segue o dedo é só para quem enxerga. */
    @SuppressLint({"ViewConstructor", "ClickableViewAccessibility"})
    private class Area extends View {
        private final Paint tinta = new Paint(Paint.ANTI_ALIAS_FLAG);
        private float x, y;
        private boolean ha;

        Area(Context c) { super(c); }

        void ponto(float x, float y, boolean ha) { this.x = x; this.y = y; this.ha = ha; invalidate(); }

        @Override protected void onDraw(Canvas c) {
            super.onDraw(c);
            float mx = getWidth() / 2f, my = getHeight() / 2f, r = Math.min(mx, my);
            tinta.setStyle(Paint.Style.STROKE); tinta.setStrokeWidth(dp(1)); tinta.setColor(Color.argb(110, 230, 196, 110));
            c.drawCircle(mx, my, r * 0.7f, tinta); c.drawCircle(mx, my, r * 0.35f, tinta);
            c.drawLine(mx, my - r * 0.7f, mx, my + r * 0.7f, tinta); c.drawLine(mx - r * 0.7f, my, mx + r * 0.7f, my, tinta);
            if (!ha) return;
            tinta.setStyle(Paint.Style.FILL); tinta.setColor(Color.argb(90, 230, 196, 110)); c.drawCircle(x, y, dp(44), tinta);
            tinta.setColor(Color.rgb(230, 196, 110)); c.drawCircle(x, y, dp(14), tinta);
        }

        @Override public boolean onTouchEvent(MotionEvent e) {
            if (janela == null) return true;
            switch (e.getActionMasked()) {
                case MotionEvent.ACTION_DOWN: requestUnbufferedDispatch(e); comeca(e, 0, true); break;
                case MotionEvent.ACTION_MOVE: anda(e); break;
                case MotionEvent.ACTION_POINTER_UP: if (contato && e.getPointerId(e.getActionIndex()) == dedo) solta(e.getEventTime()); break;
                case MotionEvent.ACTION_UP: case MotionEvent.ACTION_CANCEL: if (contato) solta(e.getEventTime()); break;
                default: break; // outros dedos não contam
            }
            return true;
        }

        @Override public boolean onHoverEvent(MotionEvent e) {
            super.onHoverEvent(e); // é o que faz o leitor de tela dizer o nome da área
            if (janela == null || porToque || !tela.leitorLigado()) return true; // sem leitor de tela, pairar é só o mouse
            switch (e.getActionMasked()) {
                case MotionEvent.ACTION_HOVER_ENTER: comeca(e, 0, false); break;
                case MotionEvent.ACTION_HOVER_MOVE: if (contato) anda(e); else comeca(e, 0, false); break;
                case MotionEvent.ACTION_HOVER_EXIT: if (contato) solta(e.getEventTime()); break;
                default: break;
            }
            return true;
        }
    }
}
