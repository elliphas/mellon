package br.leitorbios.app;

import android.Manifest;
import android.app.AlertDialog;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Handler;
import android.os.Looper;
import android.provider.Settings;
import android.view.View;
import android.view.WindowManager;
import android.view.accessibility.AccessibilityNodeInfo;
import android.widget.Button;
import android.widget.EditText;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.TextView;

import androidx.activity.ComponentActivity;

import java.util.ArrayList;
import java.util.List;

/** Peças comuns: título, situação, fala, foco, diálogos e, nas telas que usam, a câmera. */
abstract class TelaBase extends ComponentActivity implements Motor.Ouvinte {
    protected Visual vi;
    protected Fala fala;
    protected LinearLayout c;
    protected TextView titulo, situacao;
    protected Frases frases;
    protected Perfil perfil;
    protected final Handler h = new Handler(Looper.getMainLooper());
    /** Última leitura; null antes da primeira. */
    protected Motor.Resultado ultimo;
    private Motor motor;
    private LinearLayout lugarPrevia;
    private boolean comCamera, pediu, aberta;

    protected void montar(String nome, String explica) {
        setTitle(nome);
        vi = new Visual(this);
        c = vi.coluna();
        titulo = vi.titulo(nome, 28);
        c.addView(titulo);
        if (!explica.isEmpty()) c.addView(vi.texto(explica, 17, vi.suave));
        situacao = vi.texto("", 19, vi.letra);
        situacao.setBackground(vi.caixa(vi.cartao, 0));
        situacao.setPadding(vi.dp(16), vi.dp(16), vi.dp(16), vi.dp(16));
        frases = Ajustes.frases(this);
        fala = new Fala(this, titulo);
    }
    protected void mostrar() {
        ScrollView s = new ScrollView(this);
        s.setFillViewport(true);
        s.addView(c);
        vi.mostrar(s);
    }

    protected void dizer(String t) { if (t.isEmpty()) return; situacao.setText(t); fala.falar(t); }

    protected void focar(View v) {
        h.postDelayed(() -> {
            v.requestRectangleOnScreen(new android.graphics.Rect(0, 0, v.getWidth(), v.getHeight()), false);
            v.performAccessibilityAction(AccessibilityNodeInfo.ACTION_ACCESSIBILITY_FOCUS, null);
        }, 200);
    }

    // ---- câmera
    protected void prepararCamera() {
        comCamera = true;
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        lugarPrevia = new LinearLayout(this);
        lugarPrevia.setImportantForAccessibility(View.IMPORTANT_FOR_ACCESSIBILITY_NO_HIDE_DESCENDANTS);
        // a prévia precisa existir para a câmera, mas pode ficar com um pontinho de altura
        int alto = Ajustes.prefs(this).getBoolean("previa", true) ? 180 : 1;
        c.addView(lugarPrevia, new LinearLayout.LayoutParams(-1, vi.dp(alto)));
    }
    @Override protected void onStart() {
        super.onStart();
        aberta = true;
        if (!comCamera) return;
        if (checkSelfPermission(Manifest.permission.CAMERA) == PackageManager.PERMISSION_GRANTED) ligarCamera();
        else if (!pediu) { pediu = true; requestPermissions(new String[]{Manifest.permission.CAMERA}, 1); }
    }
    @Override public void onRequestPermissionsResult(int n, String[] p, int[] r) {
        super.onRequestPermissionsResult(n, p, r);
        if (r.length > 0 && r[0] == PackageManager.PERMISSION_GRANTED) { if (aberta) ligarCamera(); return; }
        if (r.length == 0) return;
        dizer("Sem a câmera não consigo ler a tela. Permita a câmera nas informações do app.");
        Button b = vi.botao("Abrir informações do app", true, () -> startActivity(new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.fromParts("package", getPackageName(), null))));
        c.addView(b, c.indexOfChild(situacao) + 1);
        focar(b);
    }
    private void ligarCamera() {
        if (motor != null) return;
        perfil = Guardar.abrirPerfil(this);
        FonteImagem f = new FonteCamera(this, Ajustes.pontos(this));
        lugarPrevia.removeAllViews();
        if (f.previa() != null) lugarPrevia.addView(f.previa(), new LinearLayout.LayoutParams(-1, -1));
        motor = new Motor(f, new Analise(Ajustes.dicionario(this)), perfilDaCamera(), this);
        motor.ligar();
    }
    /** A calibração usada na leitura; ao calibrar, é a de fábrica. */
    protected Perfil perfilDaCamera() { return perfil; }

    @Override protected void onStop() {
        super.onStop();
        aberta = false;
        fala.calar();
        if (motor != null) { motor.desligar(); motor = null; }
    }
    @Override protected void onDestroy() { h.removeCallbacksAndMessages(null); if (fala != null) fala.fechar(); super.onDestroy(); }
    @Override public void leu(Motor.Resultado r) { ultimo = r; }
    @Override public void falhou(String motivo) { dizer(motivo); }

    // ---- diálogos
    protected void lerTexto(String nome, String texto) {
        TextView t = vi.texto(texto, 18, vi.letra);
        t.setTextIsSelectable(true);
        t.setPadding(vi.dp(20), vi.dp(12), vi.dp(20), vi.dp(12));
        ScrollView s = new ScrollView(this); s.addView(t);
        s.setBackgroundColor(vi.fundo);
        new AlertDialog.Builder(this).setTitle(nome).setView(s).setPositiveButton("Fechar", null).show();
    }
    interface Texto { void veio(String t); }
    protected void pedir(String nome, String rotulo, String botao, Texto ao) {
        EditText e = vi.campo(rotulo);
        e.setSingleLine(true);
        LinearLayout l = new LinearLayout(this);
        l.setPadding(vi.dp(20), vi.dp(8), vi.dp(20), 0);
        l.setBackgroundColor(vi.fundo);
        l.addView(e);
        AlertDialog d = new AlertDialog.Builder(this).setTitle(nome).setView(l).setNegativeButton("Cancelar", null)
            .setPositiveButton(botao, (x, w) -> ao.veio(e.getText().toString().trim())).create();
        d.setOnShowListener(x -> e.requestFocus());
        if (d.getWindow() != null) d.getWindow().setSoftInputMode(WindowManager.LayoutParams.SOFT_INPUT_STATE_VISIBLE);
        d.show();
    }
    protected void confirmar(String pergunta, String sim, Runnable ao) {
        new AlertDialog.Builder(this).setMessage(pergunta).setNegativeButton("Cancelar", null).setPositiveButton(sim, (d, w) -> ao.run()).show();
    }

    /** Grava ou copia fora da linha principal; o texto de volta é falado. */
    interface Tarefa { String fazer() throws Exception; }
    protected void aoLado(Tarefa t) {
        new Thread(() -> {
            String s;
            try { s = t.fazer(); } catch (Exception | OutOfMemoryError e) { s = "Não consegui: " + (e.getMessage() == null ? e.getClass().getSimpleName() : e.getMessage()) + "."; }
            String f = s;
            h.post(() -> { if (!isDestroyed()) dizer(f); });
        }).start();
    }
    protected void compartilhar(String nome, List<Uri> us) {
        List<Uri> l = new ArrayList<>(us);
        h.post(() -> { if (isDestroyed()) return; try { Guardar.compartilhar(this, nome, l); } catch (RuntimeException e) { dizer("Não consegui compartilhar: " + e.getMessage() + "."); } });
    }
    protected static void ver(View v, boolean sim) { v.setVisibility(sim ? View.VISIBLE : View.GONE); }
}
