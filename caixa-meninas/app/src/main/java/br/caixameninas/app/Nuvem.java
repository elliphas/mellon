package br.caixameninas.app;

import android.app.Activity;
import android.app.AlertDialog;
import android.content.ClipboardManager;
import android.content.Context;
import android.content.SharedPreferences;
import android.os.Build;
import android.os.Handler;
import android.os.Looper;
import android.os.SystemClock;
import android.provider.Settings;
import android.text.InputType;
import android.view.View;
import android.view.WindowManager;
import android.view.inputmethod.EditorInfo;
import android.widget.Button;
import android.widget.EditText;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.TextView;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.OutputStream;
import java.net.URL;
import java.security.KeyStore;
import java.util.Arrays;
import java.util.Map;
import java.util.TreeMap;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.atomic.AtomicBoolean;

import javax.crypto.Cipher;
import javax.crypto.SecretKey;
import javax.crypto.spec.GCMParameterSpec;
import javax.net.ssl.HttpsURLConnection;

/**
 * A chave da Cloudflare e o que se faz com ela, e as senhas mestra e da liberação. Tudo é digitado em janelas do Android, nunca na página,
 * e o que muda algo na Cloudflare pede confirmação aqui, com o texto feito aqui: a página só diz qual ação e sobre o quê.
 */
final class Nuvem {
    interface Volta { void ok(Object dado); void erro(String m); }
    interface Digital { void pedir(String titulo, Runnable sim, MainActivity.Negado nao); }
    private interface Faz { void agora() throws Exception; }
    private interface Muda { JSONObject agora(Cloudflare c) throws Exception; }

    private static final String ANTIGO = "cofre-nuvem", CASA = "https://api.cloudflare.com/client/v4";
    private static final int TRAVA_SENHA = 4, MESTRA_MIN = 8; // iguais ao servidor/caixa.js
    private static CofreSenha cofre; // um só, na memória do app: a chave aberta some quando o processo acaba
    private final Activity tela;
    private final ExecutorService fila;
    private final Digital digital;
    private final Runnable trancou;
    private final Handler h = new Handler(Looper.getMainLooper());
    private final AtomicBoolean ocupado = new AtomicBoolean();
    private JSONObject versoes;       // a última lista mostrada: só dela sai uma volta
    private AlertDialog janela;
    private final Diz diz = new Diz();
    private final Runnable vigia = this::conferirTempo;

    Nuvem(Activity tela, ExecutorService fila, Digital digital, Runnable trancou) {
        this.tela = tela;
        this.fila = fila;
        this.digital = digital;
        this.trancou = trancou;
        cofre(tela).trancar(); // app aberto de novo: trancado
    }
    void fechar() { h.removeCallbacksAndMessages(null); diz.calar(); if (janela != null) janela.dismiss(); if (cofre != null) cofre.trancar(); }

    // ---------------------------------------------------------------- a chave da Cloudflare no aparelho
    private static synchronized CofreSenha cofre(Context c) {
        if (cofre != null) return cofre;
        Context app = c.getApplicationContext();
        SharedPreferences p = app.getSharedPreferences("nuvem", Context.MODE_PRIVATE);
        cofre = new CofreSenha(new CofreSenha.Guarda() {
            @Override public String ler(String k) { return p.getString(k, null); }
            @Override public void gravar(String... kv) throws Exception {
                SharedPreferences.Editor e = p.edit();
                for (int i = 0; i + 1 < kv.length; i += 2) if (kv[i + 1] == null) e.remove(kv[i]); else e.putString(kv[i], kv[i + 1]);
                if (!e.commit()) throw new Exception("Não consegui gravar neste celular. Veja se há espaço livre.");
            }
        }, new CofreSenha.Embrulho() {
            @Override public byte[] abrir(byte[] b) throws Exception {
                KeyStore ks = KeyStore.getInstance("AndroidKeyStore");
                ks.load(null);
                SecretKey k = (SecretKey) ks.getKey(ANTIGO, null);
                if (k == null) throw new Exception("sem a chave do aparelho");
                Cipher x = Cipher.getInstance("AES/GCM/NoPadding");
                x.init(Cipher.DECRYPT_MODE, k, new GCMParameterSpec(128, b, 0, 12));
                return x.doFinal(b, 12, b.length - 12);
            }
        }, new CofreSenha.Relogio() {
            @Override public long ligadoHa() { return SystemClock.elapsedRealtime(); }
            @Override public int partida() { return Settings.Global.getInt(app.getContentResolver(), Settings.Global.BOOT_COUNT, 0); }
        });
        return cofre;
    }
    private JSONObject estado(CofreSenha c) throws Exception {
        long r = c.resta();
        boolean perdida = false;
        if (r <= 0 && c.existe() && !c.antiga()) try { Forte.paraAbrir(c.apelido(), c.embrulhada()); } catch (Forte.Perdida e) { perdida = true; } catch (Exception e) { /* o Android não respondeu agora: quem tentar abrir vê o motivo */ }
        return new JSONObject().put("existe", c.existe()).put("aberto", r > 0).put("resta", r).put("minutos", c.minutos()).put("antiga", c.antiga()).put("perdida", perdida).put("impede", Forte.impede(tela)).put("espera", c.antiga() ? c.falta() : 0);
    }
    private void conferirTempo() {
        h.removeCallbacks(vigia);
        long r = cofre(tela).resta();
        if (r > 0) h.postDelayed(vigia, r + 50); else { versoes = null; trancou.run(); }
    }

    /** A única saída para a internet com a chave: sempre api.cloudflare.com, sem seguir desvio para outro endereço. */
    private static final Cloudflare.Fio FIO = (metodo, caminho, corpo, chave) -> {
        HttpsURLConnection c = null;
        try {
            c = (HttpsURLConnection) new URL(CASA + caminho).openConnection();
            c.setConnectTimeout(15000);
            c.setReadTimeout(30000);
            c.setUseCaches(false);
            c.setInstanceFollowRedirects(false);
            c.setRequestMethod(metodo);
            c.setRequestProperty("Authorization", "Bearer " + chave);
            c.setRequestProperty("Accept", "application/json");
            if (corpo != null) {
                c.setDoOutput(true);
                c.setRequestProperty("Content-Type", CaixaNova.tipo(corpo));
                try (OutputStream o = c.getOutputStream()) { o.write(corpo.getBytes("UTF-8")); }
            }
            int r = c.getResponseCode();
            return new Object[]{r, Rede.ler(r < 400 ? c.getInputStream() : c.getErrorStream())};
        } catch (java.net.UnknownHostException e) { throw new Exception("o celular está sem internet.");
        } catch (java.net.SocketTimeoutException e) { throw new Exception("a Cloudflare demorou demais.");
        } catch (java.io.IOException e) { throw new Exception("a conexão com a Cloudflare falhou.");
        } finally { if (c != null) c.disconnect(); }
    };
    private Cloudflare cf() throws Exception { return new Cloudflare(FIO, cofre(tela).chave()); }

    // ---------------------------------------------------------------- pedidos da página
    void fazer(String acao, JSONObject a, Volta v) throws Exception {
        CofreSenha c = cofre(tela);
        switch (acao) {
            case "cofreEstado": v.ok(estado(c)); return;
            case "cofreCriar": h.post(() -> colar(c, v)); return;
            case "cofreAbrir": {
                long f = c.antiga() ? c.falta() : 0;
                if (f > 0) throw new Exception("Espere " + CofreSenha.tempo(f) + " para tentar de novo.");
                h.post(() -> abrir(c, v));
                return;
            }
            case "cofreTrancar": c.trancar(); versoes = null; h.removeCallbacks(vigia); v.ok(estado(c)); return;
            case "cofreAjustar": {
                int m = a.getInt("minutos");
                c.ajustar(m);
                h.post(this::conferirTempo);
                v.ok(estado(c));
                return;
            }
            case "cofreApagar": h.post(() -> confirmar("Apagar a chave deste celular?", "Ela some daqui e não tem volta. Os servidores continuam como estão. Depois, apague a chave também no site da Cloudflare, para ela parar de valer.", "Apagar a chave", () -> correr(() -> { String ap = c.apelido(); c.apagar(); Forte.esquecer(ap); Forte.esquecer(ANTIGO); versoes = null; h.removeCallbacks(vigia); v.ok(estado(c)); }, v), v)); return;
            // publicar a caixa da pessoa não é do modo deus: ele precisa de uma caixa no ar para abrir. O que protege é a chave guardada, a confirmação e a digital
            case "cofreCaixaVer": v.ok(new CaixaNova(cf(), codigoDaCaixa()).ver(conta(a))); return;
            case "cofreCaixaPublicar": {
                Map<String, String> cod = codigoDaCaixa();
                JSONObject o = new CaixaNova(cf(), cod).ver(conta(a));
                if (o.getString("conta").isEmpty()) throw new Exception("Escolha a conta antes.");
                if (!o.getString("impede").isEmpty()) throw new Exception(o.getString("impede"));
                String id = o.getString("conta"), casa = o.getString("subdominio").isEmpty() ? CaixaNova.nomeCerto(a.optString("casa")) : "", dono = Cofre.resumo(Cofre.dono(tela)), agora = Rede.servidor(tela);
                boolean nova = !o.getBoolean("existe");
                String ende = casa.isEmpty() ? o.getString("endereco") : CaixaNova.endereco(casa);
                String t = (nova ? "Vai criar na conta " + o.getString("nome") + " a sua caixa, versão " + o.getString("versao") + ", no plano grátis." : "Vai trocar o código da caixa na conta " + o.getString("nome") + (o.getString("noAr").isEmpty() ? "" : ", da versão " + o.getString("noAr")) + " para a versão " + o.getString("versao") + ". Recados, chaves e cadastro ficam.")
                        + (casa.isEmpty() ? "" : "\n\nA conta ganha o endereço " + casa + ".workers.dev. Ele vale para todos os servidores dela.") + "\n\nEndereço da caixa: " + ende + (agora.isEmpty() || agora.equals(ende) ? "" : "\n\nHoje este app usa outra caixa, em " + agora + ". Depois de publicar, ele passa a usar a nova. A outra continua no ar, com os recados dela.");
                h.post(() -> confirmar(nova ? "Publicar a caixa?" : "Atualizar a caixa?", t, "Publicar com digital", () -> digital.pedir(nova ? "Publicar a caixa" : "Atualizar a caixa", () -> mudar(x -> new CaixaNova(x, cod).publicar(id, dono, casa), v), v::erro), v));
                return;
            }
            case "cofreCaixaDono": {
                Map<String, String> cod = codigoDaCaixa();
                String id = conta(a), dono = Cofre.resumo(Cofre.dono(tela));
                h.post(() -> confirmar("Fazer este celular mandar na caixa?", "O celular que manda hoje deixa de entrar. As assistentes e os recados ficam. A senha mestra era da chave antiga: terá de ser criada de novo.", "Trocar com digital", () -> digital.pedir("Mandar na caixa por este celular", () -> mudar(x -> new CaixaNova(x, cod).dono(id, dono), v), v::erro), v));
                return;
            }
            case "nuvemDiagnostico": v.ok(cf().diagnostico()); return;
            case "nuvemDominios": v.ok(cf().dominios()); return;
            case "nuvemDns": v.ok(cf().dns(a.getString("zona"))); return;
            case "nuvemEmail": v.ok(cf().plano(a.getString("zona")).json()); return;
            case "nuvemEmailConsertar": {
                Cloudflare.Plano p = cf().plano(a.getString("zona"));
                if (p.pronto) throw new Exception("O e-mail já está ligado e completo. Não há o que mudar.");
                if (!p.impede.isEmpty()) throw new Exception(p.impede);
                StringBuilder t = new StringBuilder("O que vai mudar no domínio " + p.nome + ":\n");
                for (int i = 0; i < p.passos.size(); i++) t.append("\n").append(i + 1).append(". ").append(p.passos.get(i)).append("\n");
                t.append("\nNenhum outro registro é tocado. Se a Cloudflare recusar, o app devolve o que apagou.");
                h.post(() -> confirmar("Consertar o e-mail?", t.toString(), "Fazer estas mudanças", () -> mudar(x -> x.consertar(p), v), v));
                return;
            }
            case "nuvemCache": {
                String z = a.getString("zona"), nome = nomeDe(cf().dominios(), z);
                h.post(() -> confirmar("Limpar o cache de " + nome + "?", "A Cloudflare joga fora as cópias guardadas das páginas do domínio. Nada do site é apagado, mas as primeiras visitas podem ficar mais lentas. Os endereços que terminam em workers.dev não mudam com isto.", "Limpar o cache", () -> mudar(x -> x.limparCache(z), v), v));
                return;
            }
            case "nuvemErros": v.ok(cf().numeros(a.getInt("horas"))); return;
            case "nuvemWorkers": v.ok(cf().workers()); return;
            case "nuvemVersoes": { JSONObject r = cf().versoes(a.getString("conta"), a.getString("worker")); versoes = r; v.ok(r); return; }
            case "nuvemVoltar": {
                JSONObject vistas = versoes;
                if (vistas == null) throw new Exception("Abra antes a lista de versões.");
                String id = a.getString("versao"), w = vistas.getString("worker");
                JSONObject alvo = Cloudflare.achar(vistas, id);
                String nome = Cloudflare.nomeDaVersao(alvo), agora = Cloudflare.nomeDaVersao(vistas.getJSONArray("agora").getJSONObject(0));
                h.post(() -> confirmar("Voltar " + w + "?", "No ar agora: " + agora + ".\n\nVai voltar para: " + nome + ".\n\nOs dados guardados não voltam no tempo: se a versão nova mudou a forma de guardar, a antiga pode falhar.", "Continuar",
                        () -> confirmar("Última confirmação", "Quem usa " + w + " passa para a " + nome + " na hora. Para desfazer, só publicando de novo.", "Voltar agora", () -> mudar(x -> x.voltar(vistas, id), v), v), v));
                return;
            }
            case "travaLigar": { // a senha da liberação é digitada aqui, vai direto para a caixa e não volta para a página
                int m = a.getInt("minutos");
                boolean unica = a.getBoolean("unica");
                String alcance = a.getString("alcance");
                if (m < 1 || m > 1440) throw new Exception("O tempo vai de 1 minuto a 24 horas.");
                if (!alcance.matches("compilar|consertar|procuracao")) throw new Exception("Alcance desconhecido.");
                h.post(() -> liberar(m, unica, alcance, v));
                return;
            }
            case "deusAbrir": h.post(() -> digitar("Abrir o modo deus", "Ele liga as funções de programador neste celular: atualizar e trocar apps, pedir compilação e publicação, mexer na Cloudflare e dar à Muse os alcances maiores. Fica aberto até você fechar.", "Continuar", new String[]{"Senha mestra"}, x -> x[0].length == 0 ? "Digite a senha mestra." : "",
                    x -> digital.pedir("Abrir o modo deus", () -> correr(() -> { try { v.ok(abrirDeus(x[0])); } finally { Arrays.fill(x[0], ' '); } }, v), m -> { Arrays.fill(x[0], ' '); v.erro("O modo deus continua fechado. " + m); }), v)); return;
            case "deusFechar": Rede.pref(tela).edit().remove("deus").apply(); c.trancar(); versoes = null; h.removeCallbacks(vigia); v.ok(new JSONObject().put("deus", false)); return;
            case "mestraCriar": h.post(() -> mestra(false, v)); return;
            case "mestraTrocar": h.post(() -> mestra(true, v)); return;
            case "mestraAprovar": {
                String cons = a.getString("id"), titulo = a.optString("titulo");
                if (!cons.matches("c[0-9]{1,9}")) throw new Exception("Pedido desconhecido.");
                h.post(() -> digitar("Aprovar: " + titulo, "Esta decisão é crítica. Digite a senha mestra; depois vem a digital.", "Continuar", new String[]{"Senha mestra"}, x -> x[0].length == 0 ? "Digite a senha mestra." : "",
                        x -> comMestra("Aprovar: " + titulo, "POST", "/consenso/" + cons, x, () -> new JSONObject().put("acao", "aprovar").put("mestra", new String(x[0])), v), v));
                return;
            }
            default: throw new Exception("Pedido desconhecido.");
        }
    }
    private static String conta(JSONObject a) throws Exception { String s = a.optString("conta"); if (!s.matches("([a-f0-9]{32})?")) throw new Exception("Pedido desconhecido."); return s; }
    /** O servidor que veio dentro do app: a pasta caixa-meninas/modelo/servidor. */
    private Map<String, String> codigoDaCaixa() throws Exception {
        Map<String, String> m = new TreeMap<>();
        String[] l = tela.getAssets().list("servidor");
        if (l != null) for (String n : l) if (n.endsWith("js")) m.put(n, Rede.ler(tela.getAssets().open("servidor/" + n)));
        return m;
    }
    // ---------------------------------------------------------------- modo deus
    private static String marca(Context c) throws Exception { return ModoDeus.marca(Rede.servidor(c), Cofre.resumo(Cofre.dono(c))); }
    static boolean deus(Context c) { try { return marca(c).equals(Rede.pref(c).getString("deus", "")); } catch (Exception e) { return false; } }
    /** Quem confere a senha é a caixa da pessoa, com a conta de erros dela. Não há outra senha nem outro caminho. */
    private JSONObject abrirDeus(char[] senha) throws Exception {
        String s = new String(senha), qual = marca(tela);
        boolean antigo = !Rede.pedir(tela, "GET", "/estado", null).has("versao");
        // a caixa antiga só confere a senha ao trocar: trocar por ela mesma prova que está certa
        if (antigo) Rede.pedir(tela, "PUT", "/mestra", new JSONObject().put("atual", s).put("nova", s));
        else Rede.pedir(tela, "POST", "/mestra/conferir", new JSONObject().put("mestra", s));
        Rede.pref(tela).edit().putString("deus", qual).apply();
        return new JSONObject().put("deus", true).put("antigo", antigo);
    }
    private static String nomeDe(JSONArray l, String id) throws Exception { for (int i = 0; i < l.length(); i++) if (l.getJSONObject(i).getString("id").equals(id)) return l.getJSONObject(i).getString("nome"); throw new Exception("Esse domínio não está entre os que a chave enxerga."); }

    private void correr(Faz f, Volta v) { fila.execute(() -> { try { f.agora(); } catch (Exception e) { v.erro(e.getMessage()); } }); }
    /** Uma mudança por vez. A chave é pega no começo: se o tempo acabar no meio, a mudança termina em vez de parar pela metade. */
    private void mudar(Muda m, Volta v) {
        correr(() -> {
            if (!ocupado.compareAndSet(false, true)) throw new Exception("Outra mudança ainda está em andamento.");
            try { v.ok(m.agora(cf())); } finally { ocupado.set(false); versoes = null; }
        }, v);
    }

    // ---------------------------------------------------------------- janelas do Android
    private boolean ocupada(Volta v) { if (tela.isFinishing()) return true; if (janela != null && janela.isShowing()) { v.erro("Já há uma janela aberta."); return true; } return false; }
    private int dp(int n) { return Math.round(n * tela.getResources().getDisplayMetrics().density); }

    private void confirmar(String titulo, String texto, String sim, Runnable faz, Volta v) {
        if (ocupada(v)) return;
        boolean[] foi = {false};
        janela = new AlertDialog.Builder(tela, android.R.style.Theme_Material_Dialog_Alert).setTitle(titulo).setMessage(texto)
                .setPositiveButton(sim, (d, w) -> foi[0] = true).setNegativeButton("Cancelar", null).create();
        // decide quando a janela já fechou: assim a segunda confirmação pode abrir
        janela.setOnDismissListener(d -> { janela = null; if (foi[0]) h.post(faz); else v.erro("Cancelado. Nada mudou."); });
        janela.show();
    }

    private EditText campo(LinearLayout l, String rotulo, boolean ultimo) {
        TextView t = new TextView(tela);
        t.setText(rotulo);
        t.setTextSize(18);
        t.setPadding(0, dp(14), 0, 0);
        EditText e = new EditText(tela);
        e.setId(View.generateViewId());
        t.setLabelFor(e.getId());
        e.setInputType(InputType.TYPE_CLASS_TEXT | InputType.TYPE_TEXT_VARIATION_PASSWORD);
        e.setImeOptions((ultimo ? EditorInfo.IME_ACTION_DONE : EditorInfo.IME_ACTION_NEXT) | EditorInfo.IME_FLAG_NO_PERSONALIZED_LEARNING | EditorInfo.IME_FLAG_NO_EXTRACT_UI);
        e.setImportantForAutofill(View.IMPORTANT_FOR_AUTOFILL_NO);
        e.setSaveEnabled(false);
        e.setMinHeight(dp(56));
        l.addView(t);
        l.addView(e);
        return e;
    }
    private static char[] tirar(EditText e) { char[] c = new char[e.length()]; e.getText().getChars(0, c.length, c, 0); return c; }

    /** Janela com campos de senha. Fora de captura de tela (FLAG_SECURE não impede o leitor de tela). O erro aparece nela e é falado. */
    private interface Confere { /** motivo para não aceitar, ou vazio */ String motivo(char[][] c); }
    private interface Recebe { void com(char[][] c); }
    private void digitar(String titulo, String texto, String sim, String[] rotulos, Confere confere, Recebe recebe, Volta v) { digitar(titulo, texto, sim, rotulos, false, confere, recebe, v); }
    /** sorteia: oferece uma senha em palavras, que preenche os campos e pode ser ouvida, copiada ou mostrada. */
    private void digitar(String titulo, String texto, String sim, String[] rotulos, boolean sorteia, Confere confere, Recebe recebe, Volta v) {
        if (ocupada(v)) return;
        LinearLayout l = new LinearLayout(tela);
        l.setOrientation(LinearLayout.VERTICAL);
        l.setPadding(dp(24), dp(8), dp(24), dp(8));
        if (!texto.isEmpty()) { TextView t = new TextView(tela); t.setText(Cadastro.nos(tela, texto)); t.setTextSize(16); l.addView(t); }
        EditText[] es = new EditText[rotulos.length];
        LinearLayout lugar = new LinearLayout(tela);
        lugar.setOrientation(LinearLayout.VERTICAL);
        l.addView(lugar);
        for (int i = 0; i < es.length; i++) es[i] = campo(l, rotulos[i], i == es.length - 1);
        TextView erro = new TextView(tela);
        if (sorteia) sorteio(lugar, es, m -> { erro.setText(""); h.postDelayed(() -> erro.setText(m), 80); });
        erro.setTextSize(17);
        erro.setPadding(0, dp(12), 0, 0);
        erro.setAccessibilityLiveRegion(View.ACCESSIBILITY_LIVE_REGION_ASSERTIVE);
        l.addView(erro);
        ScrollView s = new ScrollView(tela);
        s.addView(l);
        boolean[] foi = {false};
        AlertDialog j = janela = new AlertDialog.Builder(tela, android.R.style.Theme_Material_Dialog_Alert).setTitle(titulo).setView(s).setPositiveButton(sim, null).setNegativeButton("Cancelar", null).create();
        j.setCanceledOnTouchOutside(false);
        j.getWindow().setFlags(WindowManager.LayoutParams.FLAG_SECURE, WindowManager.LayoutParams.FLAG_SECURE);
        j.getWindow().setSoftInputMode(WindowManager.LayoutParams.SOFT_INPUT_STATE_VISIBLE | WindowManager.LayoutParams.SOFT_INPUT_ADJUST_RESIZE);
        j.setOnDismissListener(d -> { janela = null; diz.calar(); for (EditText e : es) e.setText(""); if (!foi[0]) v.erro("Cancelado."); });
        j.setOnShowListener(d -> {
            Runnable vai = () -> {
                char[][] c = new char[es.length][];
                for (int i = 0; i < es.length; i++) c[i] = tirar(es[i]);
                String m = confere.motivo(c);
                if (!m.isEmpty()) { for (char[] x : c) Arrays.fill(x, ' '); erro.setText(""); h.postDelayed(() -> erro.setText(m), 80); return; }
                foi[0] = true;
                j.dismiss();
                recebe.com(c);
            };
            j.getButton(AlertDialog.BUTTON_POSITIVE).setOnClickListener(b -> vai.run());
            es[es.length - 1].setOnEditorActionListener((t, acao, ev) -> { if (acao != EditorInfo.IME_ACTION_DONE) return false; vai.run(); return true; });
            es[0].requestFocus();
        });
        j.show();
    }

    private Button botao(LinearLayout l, String t, Runnable ao) {
        Button b = new Button(tela);
        b.setText(t);
        b.setAllCaps(false);
        b.setTextSize(17);
        b.setMinHeight(dp(56));
        b.setOnClickListener(x -> ao.run());
        l.addView(b);
        return b;
    }
    private void sorteio(LinearLayout l, EditText[] es, Diz.Falha dizer) {
        TextView mostra = new TextView(tela);
        LinearLayout mais = new LinearLayout(tela);
        mais.setOrientation(LinearLayout.VERTICAL);
        mais.setVisibility(View.GONE);
        botao(l, "Sortear senha", () -> {
            String s = Palavras.daMuse();
            for (EditText e : es) e.setText(s);
            mostra.setVisibility(View.GONE);
            mais.setVisibility(View.VISIBLE);
            dizer.motivo("Sorteada: " + Palavras.DA_MUSE + " palavras, já escritas nos dois campos. Use Ouvir a senha, Copiar a senha ou Mostrar a senha.");
        });
        l.addView(mais);
        botao(mais, "Ouvir a senha", () -> diz.falar(tela, es[0].getText().toString(), m -> h.post(() -> dizer.motivo(m))));
        botao(mais, "Copiar a senha", () -> { Copiada.segredo(tela, es[0].getText().toString()); dizer.motivo(Copiada.aviso(tela)); });
        botao(mais, "Mostrar a senha", () -> { mostra.setText(es[0].getText()); mostra.setVisibility(View.VISIBLE); dizer.motivo("Escrita logo depois deste botão."); });
        mostra.setTextSize(20);
        mostra.setPadding(0, dp(8), 0, dp(8));
        mostra.setVisibility(View.GONE);
        mais.addView(mostra);
    }

    /** Cola uma chave, a primeira ou outra no lugar. A que está guardada só sai quando a nova, conferida na Cloudflare e fechada com a digital, já entrou. */
    private void colar(CofreSenha c, Volta v) {
        String falta = Forte.impede(tela);
        if (!falta.isEmpty()) { v.erro(falta); return; }
        digitar(c.existe() ? "Colar a chave de novo" : "Guardar a chave", "O app confere a chave na Cloudflare e pede a sua digital. Depois disso, ela só abre com a digital." + (c.existe() ? " A guardada hoje só sai quando esta entrar." : ""), "Conferir e guardar",
                new String[]{"Chave da Cloudflare"},
                x -> { String k = new String(x[0]).trim(); return k.isEmpty() ? "Cole ou digite a chave da Cloudflare." : !CofreSenha.pareceChave(k) ? "Isto não parece uma chave da Cloudflare. Copie de novo, inteira e sem espaços." : ""; },
                x -> correr(() -> {
                    String k;
                    try { k = new String(x[0]).trim(); } finally { Arrays.fill(x[0], ' '); }
                    try { new Cloudflare(FIO, k).confere(); } catch (Exception e) { throw new Exception("Não guardei: " + e.getMessage()); }
                    byte[] b = k.getBytes("US-ASCII");
                    h.post(() -> fecharComDigital(c, b, "Guardar a chave", "Não guardei a chave. ", true, v));
                }, v), v);
    }
    /** Fecha a chave com uma digital nova do Android e troca o que estava guardado, tudo ou nada. */
    private void fecharComDigital(CofreSenha c, byte[] k, String oque, String senao, boolean colada, Volta v) {
        Forte.Negado nao = m -> { Arrays.fill(k, (byte) 0); v.erro((senao + m).trim()); };
        try {
            String velho = c.apelido(), novo = c.outroApelido();
            Forte.pedir(tela, "Chave da Cloudflare", oque, Forte.paraFechar(novo), x -> {
                c.guardar(Forte.fechar(x, k), novo);
                Forte.esquecer(velho);
                Forte.esquecer(ANTIGO);
                versoes = null;
                c.abrir(k);
                conferirTempo();
                if (colada) limparCopia();
                v.ok(estado(c));
            }, nao);
        } catch (Exception e) { nao.motivo("O Android não preparou a digital. " + (e.getMessage() == null ? "" : e.getMessage())); }
    }
    private void abrir(CofreSenha c, Volta v) {
        String falta = Forte.impede(tela);
        if (!falta.isEmpty()) { v.erro(falta); return; }
        if (c.antiga()) {
            digitar("Trocar a senha pela digital", "É a última vez que esta senha é pedida. A chave continua a mesma; daqui em diante, ela abre só com a digital.", "Continuar", new String[]{"Senha antiga da chave"}, x -> x[0].length == 0 ? "Digite a senha." : "",
                    x -> correr(() -> {
                        byte[] k;
                        try { k = c.conferir(x[0]); } finally { Arrays.fill(x[0], ' '); }
                        h.post(() -> fecharComDigital(c, k, "Passar a abrir com a digital", "Nada mudou: a chave continua guardada com a senha antiga. ", false, v));
                    }, v), v);
            return;
        }
        try {
            byte[] emb = c.embrulhada();
            Forte.pedir(tela, "Chave da Cloudflare", "Abrir a chave", Forte.paraAbrir(c.apelido(), emb), x -> { c.abrir(Forte.abrir(x, emb)); conferirTempo(); v.ok(estado(c)); }, m -> v.erro(("A chave continua trancada. " + m).trim()));
        } catch (Forte.Perdida e) { v.erro("As digitais deste celular mudaram, e a chave guardada não abre mais. Em Mais, Cofre, Chave da Cloudflare, cole a chave de novo.");
        } catch (Exception e) { v.erro("O Android não abriu a chave agora. Tente de novo. " + (e.getMessage() == null ? "" : e.getMessage())); }
    }
    private interface Corpo { JSONObject pronto() throws Exception; }
    /** Digital e envio. O que foi digitado é apagado no fim, com ou sem erro. */
    private void comMestra(String titulo, String metodo, String caminho, char[][] x, Corpo corpo, Volta v) {
        digital.pedir(titulo, () -> correr(() -> { try { v.ok(Rede.pedir(tela, metodo, caminho, corpo.pronto())); } finally { for (char[] y : x) Arrays.fill(y, ' '); } }, v),
                m -> { for (char[] y : x) Arrays.fill(y, ' '); v.erro(m); });
    }
    /** Criar ou trocar a senha mestra. Ela é digitada aqui, vai direto para a caixa e não passa pela página nem fica no celular. */
    private void mestra(boolean troca, Volta v) {
        String nova = "Senha mestra" + (troca ? " nova" : "") + ", com pelo menos " + MESTRA_MIN + " letras ou números", outra = "A mesma senha, de novo";
        int n = troca ? 1 : 0;
        digitar(troca ? "Trocar a senha mestra" : "Criar a senha mestra", "Ela aprova as decisões críticas. Só digite aqui no app: nunca diga à Muse nem a Claude, e não use a senha de outra coisa. Aqui, maiúscula e minúscula são diferentes.", "Continuar",
                troca ? new String[]{"Senha mestra atual", nova, outra} : new String[]{nova, outra},
                x -> { String s = new String(x[n]).trim(); return troca && x[0].length == 0 ? "Digite a senha atual." : s.length() < MESTRA_MIN ? "A senha mestra precisa ter pelo menos " + MESTRA_MIN + " letras ou números." : s.length() > 64 ? "A senha pode ter até 64 letras." : !Arrays.equals(x[n], x[n + 1]) ? "As duas senhas não são iguais." : ""; },
                x -> comMestra(troca ? "Trocar a senha mestra" : "Criar a senha mestra", "PUT", "/mestra", x, () -> { JSONObject c = new JSONObject().put("nova", new String(x[n])); return troca ? c.put("atual", new String(x[0])) : c; }, v), v);
    }
    private void liberar(int minutos, boolean unica, String alcance, Volta v) {
        // o alcance é dito aqui, antes da senha, e de novo na digital: a página não decide sozinha o que a pessoa autoriza
        String permite = alcance.equals("procuracao") ? "Procuração completa: com esta senha, a Muse fala por você e pode pedir a Claude qualquer coisa no repositório, inclusive publicar, sem ninguém olhando. "
                : alcance.equals("consertar") ? "Consertar e compilar: com esta senha, a Muse pode pedir a Claude para mudar o código de um app e publicar, sem ninguém olhando. "
                : "Só compilar: com esta senha, a Muse pode pedir a Claude para publicar um app com o que já está pronto. ";
        String oque = alcance.equals("procuracao") ? "qualquer coisa no repositório" : alcance.equals("consertar") ? "conserto e compilação" : "só compilação";
        int horas = minutos / 60, resto = minutos % 60;
        String tempo = (horas == 0 ? "" : horas == 1 ? "1 hora" : horas + " horas") + (horas > 0 && resto > 0 ? " e " : "") + (resto == 0 ? "" : CofreSenha.tempo(resto * 60000L));
        digitar("Senha desta liberação", permite + "Crie uma senha só para agora, por " + tempo + (unica ? ", para um pedido só" : "") + ", ou toque em Sortear senha. É ela que você vai dizer à Muse. Não use a senha de outra coisa, e nunca a senha mestra. Maiúscula e minúscula dão no mesmo.", "Continuar",
                new String[]{"Senha, com pelo menos " + TRAVA_SENHA + " letras ou números", "A mesma senha, de novo"}, true,
                x -> { String s = new String(x[0]).trim(); return s.length() < TRAVA_SENHA ? "A senha precisa ter pelo menos " + TRAVA_SENHA + " letras ou números." : s.length() > 64 ? "A senha pode ter até 64 letras." : !Arrays.equals(x[0], x[1]) ? "As duas senhas não são iguais." : ""; },
                x -> digital.pedir(Cadastro.nos(tela, "A Muse pode pedir ") + oque + " por " + tempo, () -> correr(() -> {
                    try { v.ok(Rede.pedir(tela, "PUT", "/trava", new JSONObject().put("minutos", minutos).put("unica", unica).put("alcance", alcance).put("senha", new String(x[0])))); }
                    finally { for (char[] y : x) Arrays.fill(y, ' '); }
                }, v), m -> { for (char[] y : x) Arrays.fill(y, ' '); v.erro("Continua trancado. " + m); }), v);
    }
    /** A chave costuma vir colada: depois de guardada, a área de transferência é esvaziada, sem ser lida. */
    private void limparCopia() {
        if (Build.VERSION.SDK_INT < 28) return;
        try { ((ClipboardManager) tela.getSystemService(Context.CLIPBOARD_SERVICE)).clearPrimaryClip(); } catch (Exception e) { /* sem permissão agora: a tela de ajuda ensina a trocar o texto copiado */ }
    }
}
