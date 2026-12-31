package br.caixameninas.app;

import android.Manifest;
import android.app.Activity;
import android.app.KeyguardManager;
import android.content.ClipData;
import android.content.ClipDescription;
import android.content.ClipboardManager;
import android.content.ContentValues;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.graphics.Color;
import android.graphics.Insets;
import android.hardware.biometrics.BiometricManager;
import android.hardware.biometrics.BiometricPrompt;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.CancellationSignal;
import android.os.Environment;
import android.os.Handler;
import android.os.Looper;
import android.os.PersistableBundle;
import android.provider.MediaStore;
import android.speech.RecognizerIntent;
import android.view.View;
import android.view.WindowInsets;
import android.view.WindowInsetsController;
import android.view.WindowManager;
import android.webkit.JavascriptInterface;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;

import org.json.JSONObject;

import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.OutputStream;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.Map;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

import rikka.shizuku.Shizuku;

/**
 * A página de web/ num WebView. A página pede por Caixa.pedir(id, ação, json) e recebe em caixaVolta(id, ok, json).
 * Aprovar, recusar e pedir publicação só saem por decidir e publicar, depois da digital ou da senha do aparelho: a rota comum da página recusa esses pedidos.
 */
public class MainActivity extends Activity {
    private static final int DITAR = 21, SENHA = 22, AVISOS = 23;
    private static final String GITHUB = "https://github.com/";
    private final Handler h = new Handler(Looper.getMainLooper());
    private final ExecutorService fila = Executors.newFixedThreadPool(6);
    private FrameLayout moldura;
    private WebView web;
    private Fala fala;
    private Atualizar atualizador;
    private Nuvem nuvem;
    private String idDitar, idAvisos, abrir = "";
    private JSONObject pedidoAvisos, pedidoEntrega;
    private Runnable depoisDaSenha, senhaNegada;
    private final Map<String, Atualizar> dosApps = new HashMap<>(), antigas = new HashMap<>();
    private static final int TEXTO_MAX = 3000;
    private String compartilhado = "";
    private boolean saiuParaDesinstalar;
    /** Este app está na frente: só assim o Android deixa abrir a confirmação dele. */
    volatile boolean naFrente;
    private Atualizar noSistema; // foi para a tela de instalação do sistema, que não conta o resultado
    private int antesDoSistema;
    // o Shizuku ligou, parou ou respondeu à permissão: a tela da fila muda na hora
    private final Shizuku.OnBinderReceivedListener shizukuVeio = () -> shizuku("");
    private final Shizuku.OnBinderDeadListener shizukuFoi = () -> h.postDelayed(() -> shizuku(""), 300);
    private final Shizuku.OnRequestPermissionResultListener shizukuDisse = (cod, r) -> { if (cod == ComShizuku.PEDIDO) shizuku(r == PackageManager.PERMISSION_GRANTED ? "sim" : "nao"); };
    private void shizuku(String permissao) { evento("shizuku", obj("estado", ComShizuku.estado(this), "permissao", permissao)); }
    /** Tela acesa durante a fila: com ela apagada, a pergunta do Android não aparece. */
    void acordada(boolean liga) { h.post(() -> { if (liga) getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON); else getWindow().clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON); }); }

    @Override
    protected void onCreate(Bundle b) {
        super.onCreate(b);
        abrir = telaPedida(getIntent());
        // só na primeira vez: girar a tela ou voltar pelos recentes não repete o envio
        if (b == null && (getIntent().getFlags() & Intent.FLAG_ACTIVITY_LAUNCHED_FROM_HISTORY) == 0 && recebeu(getIntent())) abrir = "erro";
        moldura = new FrameLayout(this);
        web = new WebView(this);
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setAllowFileAccess(false);
        s.setAllowContentAccess(false);
        float escala = getResources().getConfiguration().fontScale;
        if (s.getTextZoom() == 100 && Math.abs(escala - 1f) > 0.01f) s.setTextZoom(Math.round(escala * 100));
        nuvem = new Nuvem(this, fila, this::confirmar, () -> evento("cofre", obj("aberto", false)));
        web.setWebViewClient(new WebViewClient() {
            // a página é só a do app: nada de fora abre aqui dentro
            @Override public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) { return true; }
        });
        web.addJavascriptInterface(new Ponte(), "Caixa");
        web.setBackgroundColor(Color.rgb(23, 18, 31));
        moldura.setBackgroundColor(Color.rgb(36, 26, 51));
        moldura.addView(web, new FrameLayout.LayoutParams(-1, -1));
        setContentView(moldura);
        if (Build.VERSION.SDK_INT >= 30) {
            getWindow().setDecorFitsSystemWindows(false);
            getWindow().setStatusBarContrastEnforced(false);
            getWindow().setNavigationBarContrastEnforced(false);
            getWindow().setStatusBarColor(Color.TRANSPARENT);
            getWindow().setNavigationBarColor(Color.TRANSPARENT);
            moldura.setOnApplyWindowInsetsListener((v, ins) -> {
                Insets i = ins.getInsets(WindowInsets.Type.systemBars() | WindowInsets.Type.displayCutout() | WindowInsets.Type.ime());
                v.setPadding(i.left, i.top, i.right, i.bottom);
                return WindowInsets.CONSUMED;
            });
        }
        fala = new Fala(getApplicationContext(), new Fala.Ouvinte() {
            @Override public void comecou(int item) { evento("fala", obj("i", item)); }
            @Override public void acabou() { evento("falaFim", obj()); }
        });
        web.loadUrl("file:///android_asset/index.html");
        Vigia.agendar(this);
        if (Entregas.ligada(this)) fila.execute(() -> Entregas.vigiar(getApplicationContext())); // o que ficou atrasado sai agora
        atualizador = new Atualizar(this, Apps.MEU, getPackageName());
        Atualizar.ouvinte = ouvinte;
        h.postDelayed(atualizador::verificar, 4000);
        Shizuku.addBinderReceivedListenerSticky(shizukuVeio);
        Shizuku.addBinderDeadListener(shizukuFoi);
        Shizuku.addRequestPermissionResultListener(shizukuDisse);
    }

    private static String telaPedida(Intent i) { String t = i == null ? null : i.getStringExtra("tela"); return t != null && t.matches("[a-z]{3,12}") ? t : ""; }

    @Override protected void onNewIntent(Intent i) { super.onNewIntent(i); if (recebeu(i)) { evento("abrir", obj("tela", "erro")); return; } String t = telaPedida(i); if (!t.isEmpty()) evento("abrir", obj("tela", t)); }
    @Override protected void onResume() {
        super.onResume();
        naFrente = true;
        Atualizar.telaAberta = this;
        Atualizar.ouvinte = ouvinte;
        Atualizar.abrirConfirmacao(this);
        if (noSistema != null) {
            Atualizar x = noSistema;
            noSistema = null;
            h.postDelayed(() -> {
                boolean mudou = x.versaoInstalada() != antesDoSistema;
                if (mudou) { ouvinte.resultado(x.id, x.antiga, "feita", ""); x.limpar(); }
                else instalacao(x.id, x.antiga, "fase", "igual");
            }, 2500);
        }
        if (web != null) shizuku(""); // pode ter sido instalado ou aberto lá fora
        if (saiuParaDesinstalar) { saiuParaDesinstalar = false; h.postDelayed(() -> evento("voltar", obj("voltou", true)), 700); } // o Android ainda está tirando o app
    }

    @Override protected void onPause() { naFrente = false; super.onPause(); }

    /** Texto vindo do Compartilhar do Android: fica aqui até a tela Enviar erro buscar. Nada é mandado sozinho. */
    private boolean recebeu(Intent i) {
        if (i == null || !Intent.ACTION_SEND.equals(i.getAction()) || !"text/plain".equals(i.getType())) return false;
        CharSequence t = i.getCharSequenceExtra(Intent.EXTRA_TEXT), s = i.getCharSequenceExtra(Intent.EXTRA_SUBJECT);
        String junto = ((s == null || (t != null && t.toString().contains(s)) ? "" : s + "\n") + (t == null ? "" : t)).trim();
        compartilhado = junto;
        return true;
    }
    @Override protected void onDestroy() {
        if (Atualizar.telaAberta == this) { Atualizar.telaAberta = null; Atualizar.ouvinte = null; }
        Fila.cancelar();
        Shizuku.removeBinderReceivedListener(shizukuVeio);
        Shizuku.removeBinderDeadListener(shizukuFoi);
        Shizuku.removeRequestPermissionResultListener(shizukuDisse);
        fala.fechar();
        nuvem.fechar();
        fila.shutdown();
        moldura.removeAllViews();
        web.destroy();
        web = null;
        super.onDestroy();
    }
    @SuppressWarnings("deprecation")
    @Override public void onBackPressed() { web.evaluateJavascript("window.caixaVoltar ? caixaVoltar() : false", r -> { if (!"true".equals(r)) super.onBackPressed(); }); }

    private final Atualizar.Ouvinte ouvinte = new Atualizar.Ouvinte() {
        @Override public void verificada(Atualizar de, JSONObject j, String erro) { if (j != null && j.optInt("versionCode") > j.optInt("instalada")) evento("atualizacao", obj("versao", j.optString("versionName"), "novidades", j.optString("novidades"))); }
        @Override public void progresso(Atualizar de, int pct) { if (Fila.progresso(de, pct)) return; if (de == atualizador) evento("atualizacao", obj("progresso", pct / 10 * 10)); else evento(de.antiga ? "voltar" : "app", obj("id", de.id, "progresso", pct / 10 * 10)); }
        @Override public void baixada(Atualizar de, boolean ok, String erro) {
            if (ok && !de.antiga) { instalacao(de.id, false, "fase", "pedindo"); de.instalar(); }
            else if (de == atualizador) evento("atualizacao", obj("erro", erro));
            else evento(de.antiga ? "voltar" : "app", ok ? obj("id", de.id, "baixada", true) : obj("id", de.id, "erro", erro));
        }
        @Override public void resultado(String id, boolean antiga, String tipo, String erro) {
            if ("perguntar".equals(tipo)) { instalacao(id, antiga, "fase", "confirme"); return; }
            String m = "permissao".equals(tipo) ? "permita instalar por este app, volte e toque de novo." : "cancelada".equals(tipo) ? "você não confirmou, ou o Android barrou. Nada mudou." : "não instalou: " + erro;
            if (tipo.matches("cancelada|erro|prazo")) { // com os outros caminhos na tela
                evento("app", obj("id", id, "erro", m, "calado", true));
                instalacao(id, antiga, "fase", "falhou", "motivo", "cancelada".equals(tipo) ? "você não confirmou, ou o Android barrou" : erro, "espera", "prazo".equals(tipo));
                return;
            }
            if ("feita".equals(tipo)) { antigas.remove(id); evento("app", obj("id", id, "feita", true)); }
            else if (id.equals(Apps.MEU)) evento("atualizacao", obj("erro", m));
            else evento("app", obj("id", id, "erro", m));
        }
    };

    private void instalacao(String id, boolean antiga, Object... mais) {
        try {
            String[] app = Apps.achar(this, id);
            evento("instalacao", obj(mais).put("id", id).put("nome", Apps.nome(this, app)).put("meu", id.equals(Apps.MEU)).put("antiga", antiga).put("versao", Apps.local(this, app).optString("instalada")));
        } catch (Exception e) { evento("atualizacao", obj("erro", "não consegui contar o resultado. Confira a versão em Central dos apps.")); }
    }

    // ------------------------------------------------------------------ a página
    static JSONObject obj(Object... kv) {
        JSONObject o = new JSONObject();
        try { for (int i = 0; i + 1 < kv.length; i += 2) o.put((String) kv[i], kv[i + 1]); } catch (Exception e) { /* nada */ }
        return o;
    }
    private void js(String t) { h.post(() -> { if (web != null) web.evaluateJavascript(t, null); }); }
    void evento(String tipo, JSONObject d) { js("window.caixaEvento && caixaEvento(" + JSONObject.quote(tipo) + "," + d + ")"); }
    private void ok(String id, Object dado) { js("caixaVolta(" + JSONObject.quote(id) + ",true," + JSONObject.quote(String.valueOf(dado)) + ")"); }
    private void falhou(String id, String m) { js("caixaVolta(" + JSONObject.quote(id) + ",false," + JSONObject.quote(m == null ? "Não deu certo." : m) + ")"); }
    private Fala.Volta volta(String id) { return new Fala.Volta() { @Override public void ok(String j) { MainActivity.this.ok(id, j); } @Override public void erro(String m) { falhou(id, m); } }; }

    class Ponte {
        @JavascriptInterface
        public void pedir(String id, String acao, String args) {
            fila.execute(() -> { try { fazer(id, acao, new JSONObject(args)); } catch (Exception e) { falhou(id, e.getMessage()); } });
        }
    }

    private void fazer(String id, String acao, JSONObject a) throws Exception {
        SharedPreferences p = Rede.pref(this);
        if (ModoDeus.precisa(acao, a.optString("id"), a.optString("alcance")) && !Nuvem.deus(this)) throw new Exception(ModoDeus.FECHADO);
        if (acao.startsWith("cofre") || acao.startsWith("nuvem") || acao.equals("travaLigar") || acao.startsWith("mestra") || acao.startsWith("deus")) {
            nuvem.fazer(acao, a, new Nuvem.Volta() { @Override public void ok(Object d) { MainActivity.this.ok(id, d); } @Override public void erro(String m) { falhou(id, m); } });
            return;
        }
        switch (acao) {
            case "estadoApp": {
                String tela = abrir;
                abrir = "";
                String resumo;
                try { resumo = Cofre.resumo(Cofre.dono(this)); } catch (Exception e) { resumo = ""; }
                ok(id, obj("servidor", Rede.servidor(this), "resumoDono", resumo, "versao", getPackageManager().getPackageInfo(getPackageName(), 0).versionName,
                        "vigia", p.getBoolean("vigia", false), "vigiaRecado", p.getBoolean("vigiaRecado", false), "vigiaServidor", p.getBoolean("vigiaServidor", false), "vigiaFalha", p.getBoolean("vigiaFalha", false), "enderecos", Servidores.enderecos(this), "deus", Nuvem.deus(this), "cadastro", Cadastro.ler(this), "abrir", tela, "atualizou", atualizador.aoAbrir()));
                return;
            }
            case "rede": {
                String metodo = a.getString("metodo"), caminho = a.getString("caminho");
                if (!metodo.matches("GET|POST|PUT|DELETE") || !caminho.startsWith("/") || caminho.contains("..")) throw new Exception("Pedido desconhecido.");
                if (!metodo.equals("GET") && (caminho.contains("consenso") || caminho.contains("mestra") || caminho.contains("publicar") || caminho.contains("cadastro") || caminho.contains("%") || ((caminho.contains("chave") || caminho.contains("trava")) && !metodo.equals("DELETE")))) throw new Exception("Isto só sai com a sua confirmação.");
                JSONObject r = Rede.pedir(this, metodo, caminho, a.optJSONObject("corpo"));
                if (r.has("elas")) Vigia.viu(this, r);
                ok(id, r);
                return;
            }
            case "decidir": {
                String cons = a.getString("id"), oque = a.getString("acao");
                if (!cons.matches("c[0-9]{1,9}") || !oque.matches("aprovar|recusar|perguntar")) throw new Exception("Pedido desconhecido.");
                Runnable manda = () -> fila.execute(() -> { try { ok(id, Rede.pedir(this, "POST", "/consenso/" + cons, obj("acao", oque, "texto", a.optString("texto")))); } catch (Exception e) { falhou(id, e.getMessage()); } });
                if (oque.equals("aprovar") && a.optBoolean("critico")) nuvem.fazer("mestraAprovar", a, new Nuvem.Volta() { @Override public void ok(Object d) { MainActivity.this.ok(id, d); } @Override public void erro(String m) { falhou(id, m); } }); // se a página não disser que é crítico, o servidor recusa
                else if (oque.equals("perguntar")) manda.run();
                else h.post(() -> confirmar((oque.equals("aprovar") ? "Aprovar: " : "Recusar: ") + a.optString("titulo"), manda, m -> falhou(id, m)));
                return;
            }
            case "conferir": {
                JSONObject r = Servidores.conferir(this, servidor(a));
                Servidores.viu(this, r);
                ok(id, r);
                return;
            }
            case "publicacao": ok(id, Servidores.publicacao(this, servidor(a))); return;
            case "endereco": ok(id, obj("endereco", Servidores.guardar(this, servidor(a), a.getString("endereco")))); return;
            case "publicar": {
                String qual = servidor(a);
                Runnable manda = () -> fila.execute(() -> { try { ok(id, Rede.pedir(this, "POST", "/publicar", obj("servidor", qual))); } catch (Exception e) { falhou(id, e.getMessage()); } });
                h.post(() -> confirmar("Pedir para publicar: " + Cadastro.nomeServidor(this, qual), manda, m -> falhou(id, m)));
                return;
            }
            case "confirmarCompilar": {
                String nome = Apps.nome(this, Apps.achar(this, a.getString("id")));
                h.post(() -> confirmar("Pedir para compilar e publicar: " + nome, () -> ok(id, "{}"), m -> falhou(id, m)));
                return;
            }
            case "guiaConferir": ok(id, Guia.conferir(a)); return;
            case "cadastroBuscar": { JSONObject c = Cadastro.buscar(this); synchronized (dosApps) { dosApps.clear(); } ok(id, c); return; }
            case "cadastroGuardar": {
                JSONObject novo = a.getJSONObject("cadastro");
                if (Cadastro.mudaMais(Cadastro.ler(this), novo) && !Nuvem.deus(this)) throw new Exception(ModoDeus.FECHADO);
                h.post(() -> confirmar("Mudar o cadastro: " + a.optString("oque"), () -> fila.execute(() -> { try { JSONObject c = Cadastro.mandar(this, novo, a.getLong("em")); synchronized (dosApps) { dosApps.clear(); } ok(id, c); } catch (Exception e) { falhou(id, e.getMessage()); } }), m -> falhou(id, m)));
                return;
            }
            case "senhasEstado": ok(id, Senhas.resumo(this)); return;
            case "senhasAbrir": { // só as cores vão da página para Minhas senhas; de lá não volta nada
                Intent i = new Intent(this, Senhas.class).putExtra("claro", a.optBoolean("claro"));
                JSONObject c = a.optJSONObject("cores");
                for (String k : new String[]{"fundo", "cartao", "borda", "texto", "suave", "destaque", "sobre", "perigo", "campo"}) if (c != null && c.optString(k).matches("#[0-9a-fA-F]{6}")) i.putExtra("cor-" + k, c.optString(k));
                h.post(() -> { startActivity(i); ok(id, "{}"); });
                return;
            }
            case "novaChave": {
                String quem = a.getString("quem");
                boolean noEndereco = Cadastro.assistente(this, quem).getString("jeito").equals("mcp"); // o conector só tem onde pôr o endereço: a chave vai nele
                String k = Cofre.sortear(quem);
                Rede.pedir(this, "PUT", "/chave/" + quem, obj("resumo", Cofre.resumo(k)));
                ok(id, obj("texto", noEndereco ? Rede.servidor(this) + "/mcp/" + k : k));
                return;
            }
            case "chaveDonoNova": Cofre.trocar(this); ok(id, "{}"); return;
            case "servidor": ok(id, obj("servidor", Rede.guardarServidor(this, a.getString("endereco")))); return;
            case "copiar": h.post(() -> { copiar(a.optString("texto"), a.optBoolean("segredo")); ok(id, "{}"); }); return;
            case "falar": h.post(() -> fala.falar(a, volta(id))); return;
            case "vozes": h.post(() -> fala.vozes(a, volta(id))); return;
            case "motores": h.post(() -> fala.motores(volta(id))); return;
            case "parar": h.post(() -> { fala.parar(); ok(id, "{}"); }); return;
            case "ditar": h.post(() -> ditar(id)); return;
            case "vigia": h.post(() -> avisos(id, a)); return;
            case "falaEstado": ok(id, Falado.estado(this)); return;
            case "falaAjustar": ok(id, Falado.ajustar(this, a)); return;
            case "falaVozes": Falado.vozes(this, a); ok(id, "{}"); return;
            case "falaTestar": { // com as mesmas regras de um aviso de verdade
                java.util.List<String[]> l = new ArrayList<>();
                l.add(new String[]{Dito.APP, "Este é um teste. Assim falam os avisos do app."});
                for (Map.Entry<String, String> x : Cadastro.nomes(this).entrySet()) if (l.size() < 3) l.add(new String[]{x.getKey(), x.getValue() + ": um recado de teste."});
                ok(id, obj("motivo", Falado.falar(this, l)));
                return;
            }
            case "salvar": Entregas.downloads(this, a.getString("nome").replaceAll("[^A-Za-z0-9._-]", "-"), a.getString("conteudo")); ok(id, "{}"); return;
            case "entregas": ok(id, Entregas.estado(this)); return;
            case "entregaAjustar": h.post(() -> ajustarEntrega(id, a)); return;
            case "entregaAgora": ok(id, obj("nome", Entregas.agora(this, a.getString("tipo")))); return;
            case "entregaLer": ok(id, obj("texto", Entregas.ler(this, a.getString("nome")))); return;
            case "entregaApagar": Entregas.apagar(this, a.getString("nome")); ok(id, "{}"); return;
            case "entregaCompartilhar": {
                Intent i = Entregas.compartilhar(this, a.getString("nome"));
                h.post(() -> { try { startActivity(i); ok(id, "{}"); } catch (Exception e) { falhou(id, "O Android não abriu o Compartilhar."); } });
                return;
            }
            case "tema": h.post(() -> { tema(a); ok(id, "{}"); }); return;
            case "atualizar": Fila.livre(); atualizador.baixar(); ok(id, "{}"); return;
            case "apps": ok(id, Apps.lista(this)); return;
            case "appNovo": {
                String[] app = Apps.achar(this, a.getString("id"));
                JSONObject j = doApp(app).consultar(), o = Apps.local(this, app);
                String nov = j.optString("novidades");
                ok(id, o.put("nova", j.optString("versionName")).put("codigoNovo", j.optInt("versionCode")).put("tamanho", j.optLong("tamanho")).put("novidades", nov.isEmpty() ? Apps.novidades(this, app[0]) : nov));
                return;
            }
            case "filaComecar": {
                org.json.JSONArray l = a.getJSONArray("ids");
                ArrayList<String> ids = new ArrayList<>();
                for (int i = 0; i < l.length(); i++) ids.add(Apps.achar(this, l.getString(i))[0]); // só pasta conhecida
                Fila.comecar(this, ids);
                ok(id, "{}");
                return;
            }
            case "filaCancelar": Fila.cancelar(); ok(id, "{}"); return;
            case "filaEstado": ok(id, Fila.estado(this)); return;
            case "shizuku": ok(id, obj("estado", ComShizuku.estado(this))); return;
            case "shizukuPedir": ComShizuku.pedir(); ok(id, "{}"); return;
            case "shizukuAbrir": h.post(() -> { try { startActivity(ComShizuku.abrir(this)); ok(id, "{}"); } catch (Exception e) { falhou(id, "Não consegui abrir. Procure por Shizuku na Play Store."); } }); return;
            case "appInstalar": Fila.livre(); doApp(Apps.achar(this, a.getString("id"))).baixar(); ok(id, "{}"); return;
            case "apkNoSistema": {
                Fila.livre();
                String[] app = Apps.achar(this, a.getString("id"));
                Atualizar x = null;
                if (a.optBoolean("antiga")) { synchronized (antigas) { x = antigas.get(app[0]); } if (x == null) throw new Exception("Baixe antes a versão anterior."); }
                Atualizar de = x == null ? doApp(app) : x;
                if (de.ocupado()) throw new Exception("Ainda estou baixando.");
                Intent i = de.noSistema();
                h.post(() -> { try { antesDoSistema = de.versaoInstalada(); startActivity(i); noSistema = de; ok(id, "{}"); } catch (Exception e) { falhou(id, "O Android não abriu a tela de instalação. Use Baixar pelo navegador."); } });
                return;
            }
            case "antigas": ok(id, Apps.antigas(this, a.getString("id"))); return;
            case "antigaBaixar": {
                Fila.livre();
                String[] app = Apps.achar(this, a.getString("id"));
                if (app[0].equals(Apps.MEU)) throw new Exception("Este app não pode se desinstalar. Baixe pelo navegador.");
                Atualizar x = Atualizar.antiga(this, app[0], app[2], a.getString("commit"));
                synchronized (antigas) { antigas.put(app[0], x); }
                x.baixar();
                ok(id, "{}");
                return;
            }
            case "desinstalar": {
                Fila.livre();
                String[] app = Apps.achar(this, a.getString("id"));
                Atualizar x;
                synchronized (antigas) { x = antigas.get(app[0]); }
                if (app[0].equals(Apps.MEU) || x == null || !x.temArquivo()) throw new Exception("Baixe antes a versão anterior. Nada foi apagado.");
                h.post(() -> {
                    try { startActivity(new Intent(Intent.ACTION_DELETE, Uri.parse("package:" + app[2]))); saiuParaDesinstalar = true; ok(id, "{}"); }
                    catch (Exception e) { falhou(id, "O Android não abriu a desinstalação. Desinstale pelos ajustes do celular e volte aqui."); }
                });
                return;
            }
            case "antigaInstalar": {
                Fila.livre();
                Atualizar x;
                synchronized (antigas) { x = antigas.get(a.getString("id")); }
                if (x == null || !x.temArquivo()) throw new Exception("Baixe antes a versão anterior.");
                x.instalar();
                ok(id, "{}");
                return;
            }
            case "falhas": { JSONObject r = Compilacoes.falhas(this); if (a.optBoolean("viu")) Compilacoes.viu(this, r); ok(id, r); return; }
            case "semana": ok(id, Compilacoes.semana(this)); return;
            case "bugs": ok(id, Apps.bugs(this)); return;
            case "compartilhado": {
                String t = compartilhado;
                compartilhado = "";
                ok(id, obj("texto", t.length() > TEXTO_MAX ? t.substring(0, TEXTO_MAX) : t, "cortado", t.length() > TEXTO_MAX));
                return;
            }
            case "abrir": {
                String qual = a.getString("qual");
                if (qual.equals("anima")) {
                    Intent i = getPackageManager().getLaunchIntentForPackage("br.tarotacessivel.app");
                    if (i == null) throw new Exception("O Ânima não está instalado neste celular.");
                    h.post(() -> { startActivity(i); ok(id, "{}"); });
                    return;
                }
                if (qual.equals("chaves")) { // onde se cria e se apaga a chave da Cloudflare
                    h.post(() -> { try { startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse("https://dash.cloudflare.com/profile/api-tokens"))); ok(id, "{}"); } catch (Exception e) { falhou(id, "Não achei um navegador."); } });
                    return;
                }
                if (qual.equals("execucao") && !a.optString("id").matches("[0-9]{1,20}")) throw new Exception("Execução desconhecida.");
                if (qual.equals("apkantigo") && !a.optString("commit").matches("[a-f0-9]{40}")) throw new Exception("Versão desconhecida.");
                String u = endereco(qual, a);
                h.post(() -> { try { startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse(u))); ok(id, "{}"); } catch (Exception e) { falhou(id, "Não achei um navegador."); } });
                return;
            }
            default: throw new Exception("Pedido desconhecido.");
        }
    }

    /** Os endereços que o app abre no navegador: todos montados aqui, nunca pela página. */
    private String endereco(String qual, JSONObject a) throws Exception {
        if (qual.equals("guia")) return Guia.endereco(a);
        if (qual.equals("apknovo") || qual.equals("apkantigo")) {
            String app = Apps.achar(this, a.getString("id"))[0];
            return qual.equals("apkantigo") ? Apps.raw(this, app, a.getString("commit")) + "downloads/" + app + ".apk" : GITHUB + Apps.repositorio(this, app) + "/raw/" + Apps.principal(this, app) + "/downloads/" + app + ".apk";
        }
        String repo = GITHUB + Cadastro.repositorio(this) + "/";
        if (qual.equals("execucao")) return repo + "actions/runs/" + a.optString("id");
        if (qual.equals("segredos")) return repo + "settings/secrets/actions";
        String fluxo = Cadastro.servidor(this, qual.equals("fluxo") ? servidor(a) : "caixa").optString("fluxo");
        return repo + (fluxo.isEmpty() ? "actions" : "actions/workflows/" + fluxo);
    }

    /** Um atualizador para cada app, com a versão que ele já consultou. O deste app é o de sempre. */
    Atualizar doApp(String[] app) throws Exception {
        if (app[2].isEmpty()) throw new Exception("O cadastro não diz o pacote deste app, e sem ele não dá para conferir o que foi baixado.");
        if (app[0].equals(Apps.MEU)) return atualizador;
        synchronized (dosApps) { Atualizar x = dosApps.get(app[0]); if (x == null) dosApps.put(app[0], x = new Atualizar(this, app[0], app[2])); return x; }
    }

    private String servidor(JSONObject a) throws Exception { return Cadastro.servidor(this, a.getString("id")).getString("id"); }

    // ------------------------------------------------------------------ digital, ou a senha do aparelho
    interface Negado { void motivo(String m); }

    @SuppressWarnings("deprecation")
    private void confirmar(String titulo, Runnable sim, Negado nao) {
        KeyguardManager km = (KeyguardManager) getSystemService(KEYGUARD_SERVICE);
        if (km == null || !km.isDeviceSecure()) { nao.motivo("Para decidir, o celular precisa ter bloqueio de tela, com digital, rosto ou senha."); return; }
        if (Build.VERSION.SDK_INT < 28) {
            depoisDaSenha = sim;
            senhaNegada = () -> nao.motivo("Não confirmado. Nada mudou.");
            startActivityForResult(km.createConfirmDeviceCredentialIntent(getString(R.string.app_name), titulo), SENHA);
            return;
        }
        BiometricPrompt.Builder b = new BiometricPrompt.Builder(this).setTitle(getString(R.string.app_name)).setSubtitle(titulo);
        if (Build.VERSION.SDK_INT >= 30) b.setAllowedAuthenticators(BiometricManager.Authenticators.BIOMETRIC_STRONG | BiometricManager.Authenticators.DEVICE_CREDENTIAL);
        else if (Build.VERSION.SDK_INT == 29) b.setDeviceCredentialAllowed(true);
        else b.setNegativeButton("Cancelar", getMainExecutor(), (d, w) -> nao.motivo("Não confirmado. Nada mudou."));
        b.build().authenticate(new CancellationSignal(), getMainExecutor(), new BiometricPrompt.AuthenticationCallback() {
            @Override public void onAuthenticationSucceeded(BiometricPrompt.AuthenticationResult r) { sim.run(); }
            @Override public void onAuthenticationError(int codigo, CharSequence m) {
                boolean desistiu = codigo == BiometricPrompt.BIOMETRIC_ERROR_USER_CANCELED || codigo == BiometricPrompt.BIOMETRIC_ERROR_CANCELED;
                nao.motivo("Não confirmado. Nada mudou." + (desistiu || m == null ? "" : " " + m));
            }
        });
    }

    // ------------------------------------------------------------------ ditado, avisos, cópia, arquivo, cores
    private void ditar(String id) {
        if (idDitar != null) { falhou(id, "O ditado já está aberto."); return; }
        fala.parar();
        idDitar = id;
        try {
            startActivityForResult(new Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH).putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM)
                    .putExtra(RecognizerIntent.EXTRA_LANGUAGE, "pt-BR").putExtra(RecognizerIntent.EXTRA_PROMPT, "Dite o recado"), DITAR);
        } catch (Exception e) { idDitar = null; falhou(id, "Este celular não tem ditado por voz. Use o microfone do teclado."); }
    }

    @Override protected void onActivityResult(int pedido, int resultado, Intent d) {
        if (pedido == DITAR && idDitar != null) {
            String id = idDitar;
            idDitar = null;
            ArrayList<String> l = resultado == RESULT_OK && d != null ? d.getStringArrayListExtra(RecognizerIntent.EXTRA_RESULTS) : null;
            if (l == null || l.isEmpty()) falhou(id, "Não ouvi nada."); else ok(id, JSONObject.quote(l.get(0)));
        } else if (pedido == SENHA) {
            Runnable r = resultado == RESULT_OK ? depoisDaSenha : senhaNegada;
            depoisDaSenha = senhaNegada = null;
            if (r != null) r.run();
        }
    }

    private void avisos(String id, JSONObject a) {
        boolean liga = a.optBoolean("vigia") || a.optBoolean("vigiaRecado") || a.optBoolean("vigiaServidor") || a.optBoolean("vigiaFalha");
        if (liga && Build.VERSION.SDK_INT >= 33 && checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED) {
            idAvisos = id;
            pedidoAvisos = a;
            requestPermissions(new String[]{Manifest.permission.POST_NOTIFICATIONS}, AVISOS);
            return;
        }
        if (a.optBoolean("vigiaFalha")) Compilacoes.comecar(this);
        SharedPreferences.Editor e = Rede.pref(this).edit();
        for (String k : new String[]{"vigia", "vigiaRecado", "vigiaServidor", "vigiaFalha"}) if (a.has(k)) e.putBoolean(k, a.optBoolean(k));
        e.apply();
        Vigia.agendar(this);
        SharedPreferences p = Rede.pref(this);
        ok(id, obj("vigia", p.getBoolean("vigia", false), "vigiaRecado", p.getBoolean("vigiaRecado", false), "vigiaServidor", p.getBoolean("vigiaServidor", false), "vigiaFalha", p.getBoolean("vigiaFalha", false)));
    }

    /** Pede a permissão de avisar ao ligar, mas a entrega funciona sem ela: a tela diz que não haverá aviso. */
    private void ajustarEntrega(String id, JSONObject a) {
        if (a.optBoolean("liga") && idAvisos == null && Build.VERSION.SDK_INT >= 33 && checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED) {
            idAvisos = id;
            pedidoEntrega = a;
            requestPermissions(new String[]{Manifest.permission.POST_NOTIFICATIONS}, AVISOS);
            return;
        }
        guardarEntrega(id, a);
    }
    private void guardarEntrega(String id, JSONObject a) { fila.execute(() -> { try { ok(id, Entregas.ajustar(this, a)); } catch (Exception e) { falhou(id, e.getMessage()); } }); }

    @Override public void onRequestPermissionsResult(int pedido, String[] nomes, int[] r) {
        if (pedido != AVISOS || idAvisos == null) return;
        String id = idAvisos;
        idAvisos = null;
        if (pedidoEntrega != null) { JSONObject a = pedidoEntrega; pedidoEntrega = null; guardarEntrega(id, a); return; }
        if (r.length > 0 && r[0] == PackageManager.PERMISSION_GRANTED) avisos(id, pedidoAvisos);
        else falhou(id, "Sem a permissão de notificação, não dá para avisar. Ligue nos ajustes do Android, em Aplicativos, " + getString(R.string.app_name) + ".");
    }

    private void copiar(String t, boolean segredo) {
        ClipData c = ClipData.newPlainText(getString(R.string.app_name), t);
        if (segredo && Build.VERSION.SDK_INT >= 24) {
            PersistableBundle x = new PersistableBundle();
            x.putBoolean(Build.VERSION.SDK_INT >= 33 ? ClipDescription.EXTRA_IS_SENSITIVE : "android.content.extra.IS_SENSITIVE", true);
            c.getDescription().setExtras(x);
        }
        ((ClipboardManager) getSystemService(CLIPBOARD_SERVICE)).setPrimaryClip(c);
    }

    private static int cor(String t, int padrao) { try { return Color.parseColor(t.length() == 4 ? "#" + t.charAt(1) + t.charAt(1) + t.charAt(2) + t.charAt(2) + t.charAt(3) + t.charAt(3) : t); } catch (Exception e) { return padrao; } }

    /** As barras do sistema são transparentes; atrás delas fica a cor da página. */
    @SuppressWarnings("deprecation")
    private void tema(JSONObject a) {
        int baixo = cor(a.optString("baixo"), Color.BLACK);
        boolean claro = a.optBoolean("claro");
        moldura.setBackgroundColor(baixo);
        web.setBackgroundColor(cor(a.optString("fundo"), Color.BLACK));
        if (Build.VERSION.SDK_INT >= 30) {
            int m = WindowInsetsController.APPEARANCE_LIGHT_STATUS_BARS | WindowInsetsController.APPEARANCE_LIGHT_NAVIGATION_BARS;
            WindowInsetsController c = getWindow().getInsetsController();
            if (c != null) c.setSystemBarsAppearance(claro ? m : 0, m);
        } else {
            getWindow().setStatusBarColor(baixo);
            getWindow().setNavigationBarColor(baixo);
            getWindow().getDecorView().setSystemUiVisibility(claro ? View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR | View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR : 0);
        }
    }
}
