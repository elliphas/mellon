package br.caixameninas.app;

import android.app.Activity;
import android.app.AlertDialog;
import android.app.KeyguardManager;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.res.ColorStateList;
import android.graphics.Color;
import android.graphics.Insets;
import android.graphics.drawable.GradientDrawable;
import android.graphics.drawable.RippleDrawable;
import android.hardware.biometrics.BiometricManager;
import android.hardware.biometrics.BiometricPrompt;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.CancellationSignal;
import android.os.Handler;
import android.os.Looper;
import android.security.keystore.KeyGenParameterSpec;
import android.security.keystore.KeyPermanentlyInvalidatedException;
import android.security.keystore.KeyProperties;
import android.text.Editable;
import android.text.InputType;
import android.text.TextWatcher;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.view.WindowInsets;
import android.view.WindowManager;
import android.view.accessibility.AccessibilityEvent;
import android.view.accessibility.AccessibilityNodeInfo;
import android.view.inputmethod.EditorInfo;
import android.widget.Button;
import android.widget.EditText;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.TextView;

import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.security.KeyStore;
import java.security.SecureRandom;
import java.security.UnrecoverableKeyException;
import java.text.DateFormat;
import java.util.Arrays;
import java.util.Date;
import java.util.List;
import java.util.Locale;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

import javax.crypto.Cipher;
import javax.crypto.KeyGenerator;
import javax.crypto.SecretKey;
import javax.crypto.spec.GCMParameterSpec;

/**
 * O cofre de senhas, numa tela do Android à parte: nada daqui passa pela página, pelo servidor ou por registro.
 * A chave do aparelho só trabalha depois da digital ou de outra biometria forte; o PIN não serve. Entrar digital nova no celular a invalida, de propósito,
 * e aí só a cópia de segurança traz as senhas de volta. Sair da tela tranca. As regras estão em SenhasNucleo.java.
 */
public class Senhas extends Activity {
    private static final String APELIDO = "cofre-senhas";
    private static final int GUARDAR = 41, TRAZER = 42;
    private static final long PARADO = 5 * 60_000L;
    private final Handler h = new Handler(Looper.getMainLooper());
    private final ExecutorService fila = Executors.newSingleThreadExecutor();
    private final Diz diz = new Diz();
    private SenhasNucleo n;
    private LinearLayout corpo;
    private ScrollView rolo;
    private TextView estado;
    private Runnable voltar;              // o que o botão Voltar faz nesta tela; nulo sai do cofre
    private Runnable depois;              // a tela para onde o destrancar leva
    private AlertDialog janela;
    private boolean pedindo;
    private String busca = "";
    // só na memória: o que estava sendo escrito quando o cofre trancou, o código novo ainda não guardado e a cópia já cifrada
    private String[] rascunho, codigoNovo;
    private byte[] copia, trazida;
    private long copiaDe;
    private boolean emCopia;
    private final Runnable tempo = () -> { trancar(); trancada("Trancou sozinho, por ficar parado." + (rascunho == null ? "" : " O que você escrevia volta ao destrancar.")); };

    static SenhasNucleo nucleo(Context c) {
        SharedPreferences p = c.getApplicationContext().getSharedPreferences("senhas", MODE_PRIVATE);
        return new SenhasNucleo(new SenhasNucleo.Guarda() {
            @Override public String ler(String k) { return p.getString(k, null); }
            @Override public void gravar(String... kv) throws Exception {
                SharedPreferences.Editor e = p.edit();
                for (int i = 0; i + 1 < kv.length; i += 2) if (kv[i + 1] == null) e.remove(kv[i]); else e.putString(kv[i], kv[i + 1]);
                if (!e.commit()) throw new Exception("Não consegui gravar neste celular. Veja se há espaço livre.");
            }
        });
    }
    /** O que a página pode saber: se há cofre e se a cópia está em dia. Nem quantas senhas há. */
    static JSONObject resumo(Context c) throws Exception { SenhasNucleo x = nucleo(c); return new JSONObject().put("existe", x.existe()).put("copiou", x.copiou()).put("atrasada", x.existe() && x.copiou() < x.mudou()); }

    // ---------------------------------------------------------------- a tela
    @Override protected void onCreate(Bundle b) {
        super.onCreate(null); // nada volta de um estado guardado
        getWindow().setFlags(WindowManager.LayoutParams.FLAG_SECURE, WindowManager.LayoutParams.FLAG_SECURE);
        n = nucleo(this);
        setTitle("Cofre de senhas");
        rolo = new ScrollView(this);
        rolo.setFillViewport(true);
        rolo.setBackgroundColor(cor("fundo", "#17121f"));
        corpo = new LinearLayout(this);
        corpo.setOrientation(LinearLayout.VERTICAL);
        corpo.setPadding(dp(18), dp(18), dp(18), dp(40));
        rolo.addView(corpo, new ScrollView.LayoutParams(-1, -2));
        // o leitor de tela não toca na tela do jeito comum: o foco dele também conta como alguém usando
        corpo.setAccessibilityDelegate(new View.AccessibilityDelegate() {
            @Override public boolean onRequestSendAccessibilityEvent(ViewGroup v, View filho, AccessibilityEvent e) { if (e.getEventType() == AccessibilityEvent.TYPE_VIEW_ACCESSIBILITY_FOCUSED) mexeu(); return super.onRequestSendAccessibilityEvent(v, filho, e); }
        });
        setContentView(rolo);
        if (Build.VERSION.SDK_INT >= 30) {
            getWindow().setDecorFitsSystemWindows(false);
            getWindow().setStatusBarColor(Color.TRANSPARENT);
            getWindow().setNavigationBarColor(Color.TRANSPARENT);
            if (getIntent().getBooleanExtra("claro", false) && getWindow().getInsetsController() != null) {
                int m = android.view.WindowInsetsController.APPEARANCE_LIGHT_STATUS_BARS | android.view.WindowInsetsController.APPEARANCE_LIGHT_NAVIGATION_BARS;
                getWindow().getInsetsController().setSystemBarsAppearance(m, m);
            }
            rolo.setOnApplyWindowInsetsListener((v, ins) -> { Insets i = ins.getInsets(WindowInsets.Type.systemBars() | WindowInsets.Type.displayCutout() | WindowInsets.Type.ime()); v.setPadding(i.left, i.top, i.right, i.bottom); return WindowInsets.CONSUMED; });
        }
        trancada("");
        if (n.existe() && podeDigital().isEmpty()) h.postDelayed(this::destrancar, 700); // abrir o cofre já pede a digital
    }
    @Override public void onUserInteraction() { super.onUserInteraction(); mexeu(); }
    private void mexeu() { h.removeCallbacks(tempo); if (n.aberto()) h.postDelayed(tempo, PARADO); }
    @Override protected void onStop() {
        super.onStop();
        boolean estava = n.aberto();
        trancar();
        if (estava) trancada("");
    }
    @Override protected void onDestroy() { trancar(); rascunho = null; codigoNovo = null; h.removeCallbacksAndMessages(null); fila.shutdown(); super.onDestroy(); }
    private void trancar() { h.removeCallbacks(tempo); diz.calar(); n.trancar(); if (janela != null) { janela.dismiss(); janela = null; } }
    @SuppressWarnings("deprecation")
    @Override public void onBackPressed() { if (voltar != null) voltar.run(); else finish(); }

    private int dp(int x) { return Math.round(x * getResources().getDisplayMetrics().density); }
    private int cor(String k, String padrao) { try { return Color.parseColor(getIntent().getStringExtra("cor-" + k)); } catch (Exception e) { return Color.parseColor(padrao); } }

    /** Uma tela nova: o foco do leitor vai para o título. */
    private void tela(String titulo, Runnable volta) {
        voltar = volta;
        diz.calar();
        corpo.removeAllViews();
        TextView t = texto(titulo, 26, "texto", "#f7f2ff");
        t.setTypeface(null, android.graphics.Typeface.BOLD);
        cabeca(t);
        t.setFocusable(true);
        estado = texto("", 18, "destaque", "#ffc46b");
        estado.setAccessibilityLiveRegion(View.ACCESSIBILITY_LIVE_REGION_POLITE);
        estado.setVisibility(View.GONE);
        rolo.scrollTo(0, 0);
        t.postDelayed(() -> t.performAccessibilityAction(AccessibilityNodeInfo.AccessibilityAction.ACTION_ACCESSIBILITY_FOCUS.getId(), null), 350);
    }
    private static void cabeca(TextView t) { if (Build.VERSION.SDK_INT >= 28) t.setAccessibilityHeading(true); }
    /** Aparece logo abaixo do título e é falado. */
    private void dizer(String t) { TextView e = estado; if (t == null || t.isEmpty()) return; e.setVisibility(View.VISIBLE); e.setText(""); h.postDelayed(() -> { e.setText(t); }, 120); }
    private TextView texto(String t, int tamanho, String qual, String padrao) {
        TextView v = new TextView(this);
        v.setText(t);
        v.setTextSize(tamanho);
        v.setTextColor(cor(qual, padrao));
        v.setLineSpacing(0, 1.25f);
        v.setPadding(0, dp(6), 0, dp(10));
        corpo.addView(v, new LinearLayout.LayoutParams(-1, -2));
        return v;
    }
    private TextView nota(String t) { return texto(t, 17, "suave", "#cfc3e2"); }
    private TextView cartao(String t) {
        TextView v = texto(t, 20, "texto", "#f7f2ff");
        v.setPadding(dp(18), dp(16), dp(18), dp(16));
        v.setBackground(fundo(cor("cartao", "#2a2039"), cor("borda", "#5a4a75"), 22));
        margem(v);
        return v;
    }
    private GradientDrawable fundo(int dentro, int borda, int canto) { GradientDrawable g = new GradientDrawable(); g.setColor(dentro); g.setCornerRadius(dp(canto)); g.setStroke(dp(2), borda); return g; }
    private void margem(View v) { LinearLayout.LayoutParams l = new LinearLayout.LayoutParams(-1, -2); l.setMargins(0, dp(5), 0, dp(7)); v.setLayoutParams(l); }
    private Button botao(String t, String jeito, Runnable ao) {
        Button b = new Button(this);
        boolean principal = jeito.equals("principal"), perigo = jeito.equals("perigo");
        b.setText(t);
        b.setAllCaps(false);
        b.setTextSize(19);
        b.setMinHeight(dp(60));
        b.setGravity(jeito.equals("item") ? Gravity.START | Gravity.CENTER_VERTICAL : Gravity.CENTER);
        b.setPadding(dp(18), dp(12), dp(18), dp(12));
        b.setStateListAnimator(null);
        b.setTextColor(principal ? cor("sobre", "#241500") : perigo ? cor("perigo", "#ffa9a9") : cor("texto", "#f7f2ff"));
        b.setBackground(new RippleDrawable(ColorStateList.valueOf(cor("borda", "#5a4a75")), fundo(principal ? cor("destaque", "#ffc46b") : cor("cartao", "#2a2039"), principal ? cor("destaque", "#ffc46b") : perigo ? cor("perigo", "#ffa9a9") : cor("borda", "#5a4a75"), 18), null));
        b.setOnClickListener(v -> { mexeu(); ao.run(); });
        corpo.addView(b);
        margem(b);
        return b;
    }
    private EditText campo(String rotulo, String valor, int tipo, int max) {
        TextView t = texto(rotulo, 18, "texto", "#f7f2ff");
        EditText e = new EditText(this);
        e.setId(View.generateViewId());
        t.setLabelFor(e.getId());
        e.setInputType(tipo);
        e.setTextSize(19);
        e.setTextColor(cor("texto", "#f7f2ff"));
        e.setImeOptions(EditorInfo.IME_FLAG_NO_PERSONALIZED_LEARNING | EditorInfo.IME_FLAG_NO_EXTRACT_UI);
        e.setImportantForAutofill(View.IMPORTANT_FOR_AUTOFILL_NO);
        e.setSaveEnabled(false);
        e.setMinHeight(dp(60));
        e.setPadding(dp(14), dp(10), dp(14), dp(10));
        e.setBackground(fundo(cor("campo", "#1c1528"), cor("borda", "#5a4a75"), 14));
        e.setFilters(new android.text.InputFilter[]{new android.text.InputFilter.LengthFilter(max)});
        e.setText(valor);
        corpo.addView(e);
        margem(e);
        return e;
    }
    private void aoEscrever(EditText e, Runnable r) {
        e.addTextChangedListener(new TextWatcher() {
            @Override public void beforeTextChanged(CharSequence s, int a, int b, int c) { }
            @Override public void onTextChanged(CharSequence s, int a, int b, int c) { }
            @Override public void afterTextChanged(Editable s) { mexeu(); r.run(); }
        });
    }
    private static final int LIVRE = InputType.TYPE_CLASS_TEXT | InputType.TYPE_TEXT_FLAG_NO_SUGGESTIONS, SECRETO = InputType.TYPE_CLASS_TEXT | InputType.TYPE_TEXT_VARIATION_PASSWORD, VISIVEL = InputType.TYPE_CLASS_TEXT | InputType.TYPE_TEXT_VARIATION_VISIBLE_PASSWORD;
    private void perguntar(String titulo, String t, String sim, Runnable faz) {
        AlertDialog j = janela = new AlertDialog.Builder(this, android.R.style.Theme_Material_Dialog_Alert).setTitle(titulo).setMessage(t).setPositiveButton(sim, (d, w) -> h.post(faz)).setNegativeButton("Cancelar", null).create();
        j.getWindow().setFlags(WindowManager.LayoutParams.FLAG_SECURE, WindowManager.LayoutParams.FLAG_SECURE);
        j.setOnDismissListener(d -> { if (janela == j) janela = null; });
        j.show();
    }
    private interface Faz { void agora() throws Exception; }
    /** Conta demorada, fora da linha principal; o erro volta falado na tela. */
    private void correr(Faz f) { try { fila.execute(() -> { try { f.agora(); } catch (Exception e) { h.post(() -> dizer(motivo(e))); } }); } catch (java.util.concurrent.RejectedExecutionException e) { /* a tela fechou */ } }
    private static String motivo(Exception e) { return e.getMessage() == null ? "Não deu certo." : e.getMessage(); }

    // ---------------------------------------------------------------- a chave do aparelho e a digital
    /** Por que a digital não serve agora, ou vazio. */
    private String podeDigital() {
        if (Build.VERSION.SDK_INT < 28) return "O cofre de senhas precisa do Android 9 ou mais novo.";
        KeyguardManager km = (KeyguardManager) getSystemService(KEYGUARD_SERVICE);
        String falta = "Cadastre a sua digital nos ajustes do Android. O cofre de senhas só abre com ela, e não com o PIN.";
        if (km == null || !km.isDeviceSecure()) return falta;
        if (Build.VERSION.SDK_INT < 29) return "";
        BiometricManager m = getSystemService(BiometricManager.class);
        int r = Build.VERSION.SDK_INT >= 30 ? m.canAuthenticate(BiometricManager.Authenticators.BIOMETRIC_STRONG) : biometria(m);
        return r == BiometricManager.BIOMETRIC_SUCCESS ? "" : r == BiometricManager.BIOMETRIC_ERROR_NONE_ENROLLED ? falta : r == BiometricManager.BIOMETRIC_ERROR_NO_HARDWARE ? "Este celular não tem leitor de digital que o Android considere forte." : "O leitor de digital não está respondendo agora. Tente de novo daqui a pouco.";
    }
    @SuppressWarnings("deprecation") private static int biometria(BiometricManager m) { return m.canAuthenticate(); }

    private static SecretKey doAparelho() throws Exception { KeyStore ks = KeyStore.getInstance("AndroidKeyStore"); ks.load(null); return (SecretKey) ks.getKey(APELIDO, null); }
    @SuppressWarnings("deprecation")
    private static SecretKey chaveNova() throws Exception {
        KeyStore ks = KeyStore.getInstance("AndroidKeyStore");
        ks.load(null);
        ks.deleteEntry(APELIDO);
        KeyGenerator g = KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, "AndroidKeyStore");
        KeyGenParameterSpec.Builder b = new KeyGenParameterSpec.Builder(APELIDO, KeyProperties.PURPOSE_ENCRYPT | KeyProperties.PURPOSE_DECRYPT)
                .setBlockModes(KeyProperties.BLOCK_MODE_GCM).setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE).setKeySize(256)
                .setUserAuthenticationRequired(true).setInvalidatedByBiometricEnrollment(true);
        // uma digital por uso, e só biometria forte: sem prazo e sem PIN
        if (Build.VERSION.SDK_INT >= 30) b.setUserAuthenticationParameters(0, KeyProperties.AUTH_BIOMETRIC_STRONG); else b.setUserAuthenticationValidityDurationSeconds(-1);
        g.init(b.build());
        return g.generateKey();
    }
    /** A chave do aparelho morreu: só a cópia traz as senhas de volta. */
    private static final class Perdida extends Exception { }
    private static Cipher paraAbrir(byte[] emb) throws Exception {
        try {
            SecretKey k = doAparelho();
            if (k == null) throw new Perdida();
            Cipher c = Cipher.getInstance("AES/GCM/NoPadding");
            c.init(Cipher.DECRYPT_MODE, k, new GCMParameterSpec(128, emb, 0, 12));
            return c;
        } catch (KeyPermanentlyInvalidatedException | UnrecoverableKeyException e) { throw new Perdida(); }
    }
    private interface ComCifra { void usar(Cipher c) throws Exception; }
    private void digital(String titulo, Cipher c, ComCifra sim, Runnable nao) {
        if (pedindo || Build.VERSION.SDK_INT < 28) return;
        pedindo = true;
        BiometricPrompt.Builder b = new BiometricPrompt.Builder(this).setTitle("Cofre de senhas").setSubtitle(titulo).setNegativeButton("Cancelar", getMainExecutor(), (d, w) -> { pedindo = false; nao.run(); });
        if (Build.VERSION.SDK_INT >= 30) b.setAllowedAuthenticators(BiometricManager.Authenticators.BIOMETRIC_STRONG);
        b.build().authenticate(new BiometricPrompt.CryptoObject(c), new CancellationSignal(), getMainExecutor(), new BiometricPrompt.AuthenticationCallback() {
            @Override public void onAuthenticationSucceeded(BiometricPrompt.AuthenticationResult r) {
                pedindo = false;
                if (isFinishing()) return;
                try { sim.usar(r.getCryptoObject().getCipher()); } catch (Exception e) { nao.run(); dizer(motivo(e)); }
            }
            @Override public void onAuthenticationError(int codigo, CharSequence m) {
                pedindo = false;
                nao.run();
                if (codigo != BiometricPrompt.BIOMETRIC_ERROR_USER_CANCELED && codigo != BiometricPrompt.BIOMETRIC_ERROR_CANCELED && m != null) dizer(m.toString());
            }
        });
    }

    // ---------------------------------------------------------------- trancado
    private void trancada(String aviso) {
        String falta = podeDigital();
        tela("Cofre de senhas", null);
        if (n.existe()) {
            cartao("Trancado.");
            if (falta.isEmpty()) botao("Destrancar com a digital", "principal", this::destrancar); else nota(falta);
            nota("Sair desta tela tranca o cofre.");
        } else {
            cartao("Suas senhas ficam só neste celular, cifradas, e só abrem com a sua digital.");
            nota("Nada vai para a internet, nem para as assistentes. O PIN do celular não abre o cofre.");
            nota("Se alguém cadastrar outra digital neste celular, o cofre deixa de abrir, por segurança. Aí só a cópia de segurança traz as senhas de volta. Por isso, faça a cópia logo depois de guardar as primeiras.");
            if (falta.isEmpty()) botao("Criar o cofre", "principal", () -> novoCofre(null)); else nota(falta);
            if (falta.isEmpty()) botao("Trazer de uma cópia de segurança", "", this::escolherArquivo);
        }
        botao("Sair", "", this::finish);
        dizer(aviso);
    }
    private void destrancar() {
        if (n.aberto() || isFinishing()) return;
        try {
            byte[] emb = n.embrulhada();
            digital("Destrancar", paraAbrir(emb), c -> { n.abrir(c.doFinal(emb, 12, emb.length - 12)); mexeu(); Runnable d = depois; depois = null; if (d != null) d.run(); else if (rascunho != null) editar(rascunho[0]); else if (codigoNovo != null) mostrarCodigo(); else lista(""); }, () -> dizer("Continua trancado."));
        } catch (Perdida e) { perdida();
        } catch (Exception e) { dizer("O Android não abriu a chave do cofre agora. Tente de novo. " + motivo(e)); }
    }
    /** A digital do celular mudou, ou o Android perdeu a chave. */
    private void perdida() {
        tela("O cofre não abre mais", this::finish);
        cartao("As digitais deste celular mudaram, ou o Android apagou a chave. Por segurança, ninguém abre mais este cofre, nem você.");
        nota("As senhas voltam da cópia de segurança, com o código em palavras.");
        botao("Trazer da cópia de segurança", "principal", this::escolherArquivo);
        botao("Começar um cofre vazio", "perigo", () -> perguntar("Começar um cofre vazio?", "As senhas do cofre antigo somem deste celular. Se você tem a cópia de segurança, dá para trazer depois.", "Começar vazio", () -> novoCofre(null)));
        botao("Sair", "", this::finish);
    }
    private void novoCofre(SenhasNucleo.Copia c) {
        try {
            byte[] k = SenhasNucleo.novaChave();
            Cipher x = Cipher.getInstance("AES/GCM/NoPadding");
            x.init(Cipher.ENCRYPT_MODE, chaveNova());
            digital("Criar o cofre de senhas", x, z -> {
                byte[] iv = z.getIV(), d = z.doFinal(k), emb = Arrays.copyOf(iv, iv.length + d.length);
                System.arraycopy(d, 0, emb, iv.length, d.length);
                n.criar(k, emb, c);
                trazida = null;
                mexeu();
                lista(c == null ? "Cofre criado e aberto. Guarde a primeira senha." : "Pronto. " + quantas(c.itens.size()) + " de volta.");
            }, () -> dizer("Não criei o cofre."));
        } catch (Exception e) { dizer("O Android não criou a chave do cofre. " + motivo(e)); }
    }
    private static String quantas(int q) { return q == 1 ? "1 senha" : q + " senhas"; }

    // ---------------------------------------------------------------- aberto
    private void lista(String aviso) {
        tela("Suas senhas", this::finish);
        boolean falta = n.copiou() < n.mudou() && n.quantas() > 0;
        if (falta) nota(n.copiou() == 0 ? "Ainda sem cópia de segurança." : "Há mudanças que não estão na última cópia de segurança.");
        EditText b = campo("Buscar pelo nome ou pela observação", busca, LIVRE, 60);
        TextView total = nota("");
        total.setAccessibilityLiveRegion(View.ACCESSIBILITY_LIVE_REGION_POLITE);
        LinearLayout cada = new LinearLayout(this), tudo = corpo;
        cada.setOrientation(LinearLayout.VERTICAL);
        tudo.addView(cada, new LinearLayout.LayoutParams(-1, -2));
        Runnable mostra = () -> {
            busca = b.getText().toString();
            cada.removeAllViews();
            try {
                List<SenhasNucleo.Item> l = n.buscar(busca);
                total.setText(l.isEmpty() ? (n.quantas() == 0 ? "Nenhuma senha guardada." : "Nada com essas palavras.") : quantas(l.size()) + (busca.trim().isEmpty() ? "." : l.size() == 1 ? " encontrada." : " encontradas."));
                corpo = cada;
                for (SenhasNucleo.Item i : l) botao(i.nome, "item", () -> ver(i.id, ""));
            } catch (Exception e) { total.setText(motivo(e)); } finally { corpo = tudo; }
        };
        mostra.run();
        aoEscrever(b, mostra);
        botao("Guardar uma senha", "principal", () -> { rascunho = null; editar(null); });
        botao("Cópia de segurança", falta ? "principal" : "", this::copias);
        botao("Apagar o que foi copiado depois de " + Copiada.tempo(Copiada.minutos(this)), "", this::tempoCopiado);
        botao("Trancar e sair", "", this::finish);
        dizer(aviso);
    }
    /** Vale para as senhas copiadas daqui, para as palavras da cópia e para a senha sorteada da liberação. */
    private void tempoCopiado() {
        String[] nomes = new String[Copiada.TEMPOS.length];
        int marcado = 0;
        for (int i = 0; i < nomes.length; i++) {
            nomes[i] = Copiada.tempo(Copiada.TEMPOS[i]);
            if (Copiada.TEMPOS[i] == Copiada.minutos(this)) marcado = i;
        }
        new android.app.AlertDialog.Builder(this).setTitle("Apagar o que foi copiado depois de")
            .setSingleChoiceItems(nomes, marcado, (d, i) -> {
                d.dismiss();
                Copiada.escolher(this, Copiada.TEMPOS[i]);
                lista("Agora o que for copiado é apagado depois de " + nomes[i] + ". Vale para as próximas cópias.");
            })
            .setNegativeButton("Cancelar", null).show();
    }
    private void ver(String id, String aviso) {
        SenhasNucleo.Item i;
        try { i = n.achar(id); } catch (Exception e) { lista(motivo(e)); return; }
        tela(i.nome, () -> lista(""));
        botao("Copiar a senha", "principal", () -> { Copiada.segredo(this, i.senha); dizer(Copiada.aviso(this)); });
        botao("Falar a senha em voz alta", "", () -> diz.falar(this, i.senha, m -> h.post(() -> dizer(m))));
        botao("Soletrar em voz alta", "", () -> diz.falar(this, SenhasNucleo.soletrar(i.senha), m -> h.post(() -> dizer(m))));
        TextView[] t = {null};
        Button[] m = {null};
        m[0] = botao("Mostrar a senha na tela", "", () -> {
            boolean mostra = t[0].getVisibility() != View.VISIBLE;
            t[0].setText(mostra ? i.senha : "");
            t[0].setVisibility(mostra ? View.VISIBLE : View.GONE);
            m[0].setText(mostra ? "Esconder a senha" : "Mostrar a senha na tela");
            dizer(mostra ? "A senha está logo depois deste botão." : "Escondida.");
        });
        t[0] = cartao("");
        t[0].setTypeface(android.graphics.Typeface.MONOSPACE);
        t[0].setVisibility(View.GONE);
        if (!i.obs.isEmpty()) { TextView o = texto("Observação", 20, "texto", "#f7f2ff"); cabeca(o); cartao(i.obs); }
        nota("Mudou em " + data(i.quando) + ".");
        botao("Editar", "", () -> { rascunho = null; editar(id); });
        botao("Apagar", "perigo", () -> perguntar("Apagar " + i.nome + "?", "A senha some do cofre deste celular. Uma cópia de segurança antiga ainda pode ter ela.", "Apagar", () -> { try { n.tirar(id); lista("Apagada: " + i.nome + "."); } catch (Exception e) { dizer(motivo(e)); } }));
        botao("Voltar para a lista", "", () -> lista(""));
        dizer(aviso);
    }
    private static String data(long t) { return DateFormat.getDateInstance(DateFormat.LONG, new Locale("pt", "BR")).format(new Date(t)); }

    private void editar(String id) {
        String[] r = rascunho;
        SenhasNucleo.Item i = null;
        try { if (id != null) i = n.achar(id); } catch (Exception e) { rascunho = null; lista(motivo(e)); return; }
        String nome0 = i == null ? "" : i.nome, senha0 = i == null ? "" : i.senha, obs0 = i == null ? "" : i.obs;
        Runnable sai = () -> { rascunho = null; if (id == null) lista(""); else ver(id, ""); };
        Runnable desiste = () -> { String[] a = rascunho; if (a == null || (a[1].equals(nome0) && a[2].equals(senha0) && a[3].equals(obs0))) sai.run(); else perguntar("Sair sem guardar?", "O que você escreveu some.", "Sair sem guardar", sai); };
        tela(id == null ? "Guardar uma senha" : "Editar " + nome0, desiste);
        if (r != null) dizer("O que você escrevia está de volta.");
        EditText nome = campo("Nome, como o do site ou do app", r == null ? nome0 : r[1], InputType.TYPE_CLASS_TEXT | InputType.TYPE_TEXT_FLAG_CAP_SENTENCES, SenhasNucleo.NOME_MAX);
        EditText senha = campo("Senha", r == null ? senha0 : r[2], SECRETO, SenhasNucleo.SENHA_MAX);
        boolean[] ve = {false};
        Button[] m = {null};
        m[0] = botao("Mostrar o que está escrito", "", () -> {
            ve[0] = !ve[0];
            senha.setInputType(ve[0] ? VISIVEL : SECRETO);
            senha.setSelection(senha.length());
            m[0].setText(ve[0] ? "Esconder o que está escrito" : "Mostrar o que está escrito");
            dizer(ve[0] ? "O campo da senha agora mostra as letras." : "Escondido.");
        });
        botao("Sortear uma senha forte", "", () -> {
            Runnable sorteia = () -> { senha.setText(Palavras.paraSite()); dizer("Sorteada: quatro palavras e um número. Ela já está no campo. Depois de guardar, dá para copiar, ouvir ou mostrar."); };
            if (senha.length() == 0) sorteia.run(); else perguntar("Trocar a senha escrita?", "A que está no campo sai.", "Sortear outra", sorteia);
        });
        EditText obs = campo("Observação, se quiser", r == null ? obs0 : r[3], InputType.TYPE_CLASS_TEXT | InputType.TYPE_TEXT_FLAG_MULTI_LINE | InputType.TYPE_TEXT_FLAG_CAP_SENTENCES, SenhasNucleo.OBS_MAX);
        Runnable anota = () -> rascunho = new String[]{id, nome.getText().toString(), senha.getText().toString(), obs.getText().toString()};
        anota.run();
        for (EditText e : new EditText[]{nome, senha, obs}) aoEscrever(e, anota);
        botao("Guardar", "principal", () -> {
            String f = n.motivo(id, nome.getText().toString(), senha.getText().toString(), obs.getText().toString());
            if (!f.isEmpty()) { dizer(f); (nome.getText().toString().trim().isEmpty() || !f.contains("senha.") ? nome : senha).requestFocus(); return; }
            try { SenhasNucleo.Item g = n.guardar(id, nome.getText().toString(), senha.getText().toString(), obs.getText().toString()); rascunho = null; Copiada.limpar(this); ver(g.id, "Guardada."); } catch (Exception e) { dizer(motivo(e)); }
        });
        botao("Cancelar", "", desiste);
    }

    // ---------------------------------------------------------------- cópia de segurança
    private void copias() {
        tela("Cópia de segurança", () -> lista(""));
        cartao(n.copiou() == 0 ? "Ainda não há cópia." : "Última cópia em " + data(n.copiou()) + "." + (n.copiou() < n.mudou() ? " Há mudanças depois dela." : ""));
        nota("A cópia é um arquivo cifrado, que você guarda onde quiser. Ele só abre com um código de " + Palavras.DO_CODIGO + " palavras. Sem o arquivo ou sem o código, não há como recuperar.");
        if (n.temCodigo()) {
            nota("Vale o mesmo código das cópias anteriores.");
            botao("Fazer uma cópia agora", "principal", this::fazerCopia);
            botao("Criar outro código", "", () -> perguntar("Criar outro código?", "As próximas cópias vão usar o código novo. As antigas continuam abrindo só com o antigo.", "Criar outro", () -> { codigoNovo = Palavras.sortear(Palavras.DO_CODIGO); mostrarCodigo(); }));
        } else botao("Criar o código e fazer a cópia", "principal", () -> { codigoNovo = Palavras.sortear(Palavras.DO_CODIGO); mostrarCodigo(); });
        botao("Trazer senhas de uma cópia", "", this::escolherArquivo);
        botao("Voltar para a lista", "", () -> lista(""));
    }
    private void mostrarCodigo() {
        String[] c = codigoNovo;
        tela("Seu código de recuperação", () -> { codigoNovo = null; lista("O código não foi guardado. Nada mudou."); });
        nota("Ele só aparece agora. Anote as " + c.length + " palavras, na ordem, fora deste celular: em papel, em braille ou com alguém de confiança. Depois vou perguntar duas delas.");
        for (int i = 0; i < c.length; i++) cartao((i + 1) + ". " + c[i]);
        StringBuilder t = new StringBuilder();
        for (int i = 0; i < c.length; i++) t.append(i + 1).append(", ").append(c[i]).append(". ");
        botao("Falar as palavras em voz alta", "", () -> diz.falar(this, t.toString(), m -> h.post(() -> dizer(m))));
        botao("Copiar as palavras", "", () -> { Copiada.segredo(this, String.join(" ", c)); dizer(Copiada.aviso(this)); });
        botao("Já anotei, continuar", "principal", this::provarCodigo);
    }
    private void provarCodigo() {
        String[] c = codigoNovo;
        int a = new SecureRandom().nextInt(c.length / 2), b = c.length / 2 + new SecureRandom().nextInt(c.length / 2);
        tela("Conferir o que você anotou", this::mostrarCodigo);
        EditText x = campo("Palavra número " + (a + 1), "", LIVRE, 20), y = campo("Palavra número " + (b + 1), "", LIVRE, 20);
        botao("Conferir e fazer a cópia", "principal", () -> {
            try {
                String[] l = Palavras.ler(x.getText() + " " + y.getText(), 2);
                if (!l[0].equals(c[a]) || !l[1].equals(c[b])) throw new Exception("Não confere. Veja o que anotou, ou volte para ouvir as palavras de novo.");
                n.trocarCodigo(c);
                codigoNovo = null;
                fazerCopia();
            } catch (Exception e) { dizer(motivo(e)); }
        });
        botao("Ouvir as palavras de novo", "", this::mostrarCodigo);
    }
    private void fazerCopia() {
        if (emCopia) return;
        emCopia = true;
        tela("Preparando a cópia", () -> { });
        dizer("Cifrando. Leva alguns segundos.");
        long de = System.currentTimeMillis();
        correr(() -> {
            byte[] a;
            try { a = n.arquivo(CofreSenha.ITERACOES); } catch (Exception e) { emCopia = false; h.post(() -> { if (n.aberto()) { copias(); dizer(motivo(e)); } }); return; }
            emCopia = false;
            h.post(() -> {
                if (isFinishing()) return;
                copia = a;
                copiaDe = de;
                depois = null;
                try { startActivityForResult(new Intent(Intent.ACTION_CREATE_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType("text/plain").putExtra(Intent.EXTRA_TITLE, "copia-do-cofre-" + new java.text.SimpleDateFormat("yyyy-MM-dd", Locale.ROOT).format(new Date()) + ".txt"), GUARDAR); }
                catch (Exception e) { copia = null; copias(); dizer("Este celular não abriu a escolha da pasta."); }
            });
        });
    }
    private void escolherArquivo() {
        try { startActivityForResult(new Intent(Intent.ACTION_OPEN_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType("*/*"), TRAZER); }
        catch (Exception e) { dizer("Este celular não abriu a escolha do arquivo."); }
    }
    @Override protected void onActivityResult(int pedido, int resultado, Intent d) {
        Uri u = resultado == RESULT_OK && d != null ? d.getData() : null;
        if (pedido == GUARDAR) {
            byte[] a = copia;
            copia = null;
            if (u == null || a == null) { h.postDelayed(() -> dizer(a == null ? "A cópia não foi guardada: o Android fechou o app no meio. Faça de novo." : "A cópia não foi guardada, porque você não escolheu o lugar."), 500); return; }
            correr(() -> {
                try (OutputStream o = getContentResolver().openOutputStream(u, "wt")) { o.write(a); }
                byte[] volta;
                try (InputStream i = getContentResolver().openInputStream(u)) { volta = ler(i); }
                if (!Arrays.equals(a, volta)) throw new Exception("A cópia não foi gravada inteira. Escolha outro lugar e faça de novo.");
                n.copiaFeita(copiaDe);
                h.post(() -> dizer("Cópia guardada e conferida. O cofre trancou. Guarde o código longe do arquivo."));
            });
        } else if (pedido == TRAZER && u != null) correr(() -> {
            byte[] a;
            try (InputStream i = getContentResolver().openInputStream(u)) { a = ler(i); }
            h.post(() -> { trazida = a; pedirCodigo(); });
        });
    }
    private static byte[] ler(InputStream i) throws Exception {
        ByteArrayOutputStream o = new ByteArrayOutputStream();
        byte[] b = new byte[16384];
        for (int q; (q = i.read(b)) > 0; ) { o.write(b, 0, q); if (o.size() > SenhasNucleo.ARQUIVO_MAX) throw new Exception("Este arquivo não é uma cópia do cofre de senhas."); }
        return o.toByteArray();
    }
    private void pedirCodigo() {
        tela("Código da cópia", () -> { trazida = null; if (n.aberto()) lista(""); else trancada(""); });
        nota("Escreva as " + Palavras.DO_CODIGO + " palavras, na ordem, com espaço entre elas. Maiúscula e acento não contam, e as 4 primeiras letras de cada uma já bastam.");
        EditText c = campo("Código de recuperação", "", LIVRE | InputType.TYPE_TEXT_FLAG_MULTI_LINE, 300);
        botao("Abrir a cópia", "principal", () -> {
            byte[] a = trazida;
            if (a == null) { dizer("Escolha o arquivo de novo."); return; }
            String[] p;
            try { p = Palavras.ler(c.getText().toString(), Palavras.DO_CODIGO); } catch (Exception e) { dizer(motivo(e)); return; }
            dizer("Conferindo o código. Leva alguns segundos.");
            correr(() -> { SenhasNucleo.Copia x = SenhasNucleo.lerArquivo(a, p); h.post(() -> { if (!isFinishing()) receber(x); }); });
        });
        botao("Cancelar", "", () -> voltar.run());
    }
    /** Cofre que funciona recebe a cópia por cima, sem perder nada; sem cofre, ou com ele perdido, a cópia vira o cofre. */
    private void receber(SenhasNucleo.Copia c) {
        Runnable junta = () -> { try { int q = n.juntar(c); trazida = null; lista(q == 0 ? "A cópia não tinha nada novo." : quantas(q) + (q == 1 ? " veio da cópia." : " vieram da cópia.")); } catch (Exception e) { dizer(motivo(e)); } };
        if (n.aberto()) { junta.run(); return; }
        boolean serve = false;
        if (n.existe()) try { paraAbrir(n.embrulhada()); serve = true; } catch (Perdida e) { /* só a cópia resta */ } catch (Exception e) { dizer("O Android não abriu a chave do cofre agora. Tente de novo. " + motivo(e)); return; }
        if (serve) { depois = junta; destrancar(); return; }
        tela("Cópia aberta", () -> { trazida = null; trancada(""); });
        cartao("Ela tem " + quantas(c.itens.size()) + ".");
        botao("Trazer para este celular, com a digital", "principal", () -> novoCofre(c));
        botao("Cancelar", "", () -> voltar.run());
    }
}
