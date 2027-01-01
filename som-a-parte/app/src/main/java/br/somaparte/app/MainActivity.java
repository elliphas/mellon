package br.somaparte.app;

import android.Manifest;
import android.app.AlertDialog;
import android.content.ClipData;
import android.content.ClipboardManager;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.media.AudioDeviceInfo;
import android.media.AudioManager;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.provider.Settings;
import android.view.Gravity;
import android.view.KeyEvent;
import android.view.View;
import android.view.accessibility.AccessibilityNodeInfo;
import android.view.accessibility.AccessibilityNodeInfo.AccessibilityAction;
import android.widget.Button;
import android.widget.EditText;
import android.widget.ImageView;
import android.widget.LinearLayout;
import android.widget.TextView;

import org.json.JSONObject;

import java.util.ArrayList;
import java.util.List;

import rikka.shizuku.Shizuku;

public class MainActivity extends Tela implements SomService.Ouvinte, Atualizar.Ouvinte {
    private TextView estado, volume;
    private Button principal, mais, menos;
    private Atualizar atualizar;
    private boolean procurando, pediu, testando, testeLigou;
    private Runnable aoLigar;
    private String relatorio = "";

    private final Shizuku.OnRequestPermissionResultListener resposta = (k, r) -> h.post(() -> {
        redesenhar();
        falar(r == PackageManager.PERMISSION_GRANTED ? "Shizuku pronto." : "O Shizuku não deu a permissão.");
    });

    @Override protected void onCreate(Bundle b) {
        setTheme(new Visual(this).escuro ? R.style.Tema : R.style.TemaClaro);
        super.onCreate(b);
        atualizar = new Atualizar(this);
        Shizuku.addRequestPermissionResultListener(resposta);
        abrir("Som à Parte", this::inicioPagina);
        if (b == null) chegou(getIntent());
        String n = atualizar.acabouDeAtualizar();
        if (!n.isEmpty()) try { falar("Atualizado para a versão " + new JSONObject(n).getString("versao") + "."); } catch (Exception e) { /* só um aviso */ }
        else if (Dados.prefs(this).getBoolean("procurar", true) && System.currentTimeMillis() - Dados.prefs(this).getLong("procurou", 0) > 20 * 3600_000L) { procurando = false; atualizar.verificar(); }
    }
    @Override protected void onNewIntent(Intent i) { super.onNewIntent(i); setIntent(i); chegou(i); }
    @Override protected void onResume() { super.onResume(); SomService.tela = this; Atualizar.ouvinte = this; Atualizar.telaAberta = this; mudou(); }
    @Override protected void onPause() { if (SomService.tela == this) SomService.tela = null; super.onPause(); }
    @Override protected void onDestroy() {
        if (testeLigou) SomService.desfazer(); // o teste nunca fica ligado para trás
        if (Atualizar.ouvinte == this) Atualizar.ouvinte = null;
        if (Atualizar.telaAberta == this) Atualizar.telaAberta = null;
        Shizuku.removeRequestPermissionResultListener(resposta);
        super.onDestroy();
    }

    // ---------------------------------------------------------------- início

    private void inicioPagina() {
        LinearLayout cartao = new LinearLayout(this);
        cartao.setOrientation(LinearLayout.VERTICAL);
        cartao.setGravity(Gravity.CENTER_HORIZONTAL);
        cartao.setBackground(v.caixa(v.cartao, 0));
        cartao.setPadding(v.dp(20), v.dp(18), v.dp(20), v.dp(14));
        ImageView figura = new ImageView(this);
        figura.setImageResource(R.drawable.bloco);
        figura.setColorFilter(android.graphics.Color.parseColor(v.escuro ? "#3FC1D3" : "#0B6E7F"));
        figura.setImportantForAccessibility(View.IMPORTANT_FOR_ACCESSIBILITY_NO);
        cartao.addView(figura, new LinearLayout.LayoutParams(v.dp(64), v.dp(64)));
        estado = v.texto("", 19, v.letra);
        estado.setGravity(Gravity.CENTER);
        cartao.addView(estado, new LinearLayout.LayoutParams(-1, -2));
        corpo.addView(cartao, new LinearLayout.LayoutParams(-1, -2));

        principal = botao("Só o Spotify na caixa", true, this::trocar);
        volume = texto("");
        mais = botao("Aumentar o volume do celular", () -> SomService.mandar("volume mais"));
        menos = botao("Diminuir o volume do celular", () -> SomService.mandar("volume menos"));
        botao("Testar", this::testar);

        secao("Música");
        botao("Tocar ou pausar", () -> falar(Spotify.tecla(this, KeyEvent.KEYCODE_MEDIA_PLAY_PAUSE)));
        botao("Próxima", () -> falar(Spotify.tecla(this, KeyEvent.KEYCODE_MEDIA_NEXT)));
        botao("Anterior", () -> falar(Spotify.tecla(this, KeyEvent.KEYCODE_MEDIA_PREVIOUS)));
        entrada("Playlists", "" + Dados.listas(this).size(), () -> abrir("Playlists", this::playlists));
        botao("Entrar numa Jam", () -> abrir("Entrar numa Jam", this::jam));

        secao("Preparar");
        entrada("Caixa Bluetooth", temCaixa() ? "conectada" : "não conectada", () -> {
            try { startActivity(new Intent(Settings.ACTION_BLUETOOTH_SETTINGS)); } catch (Exception e) { falar("Não consegui abrir os ajustes do Bluetooth."); }
        });
        entrada("Shizuku", Shell.estado(this), () -> abrir("Shizuku", this::shizuku));
        botao("Ajustes", () -> abrir("Ajustes", this::ajustes));
        botao("Ajuda", () -> abrir("Ajuda", this::ajuda));
        mudou();
    }
    /** Muda no lugar, sem refazer a tela: o foco do leitor fica onde está. */
    @Override public void mudou() {
        if (principal != null && principal.isAttachedToWindow() || estado != null && estado.getText().length() == 0) {
            estado.setText(SomService.frase());
            boolean on = SomService.ligado(), sep = on && SomService.codigo.equals(Regras.LIGADO);
            principal.setText(on ? "Desfazer, voltar ao normal" : "Só o Spotify na caixa");
            for (View x : new View[]{mais, menos}) x.setVisibility(sep ? View.VISIBLE : View.GONE);
            volume.setVisibility(sep && !fraseVolume().isEmpty() ? View.VISIBLE : View.GONE);
            String f = fraseVolume(), antes = volume.getText().toString();
            volume.setText(f);
            if (sep && !antes.isEmpty() && !antes.equals(f)) falar(f);
        }
        Runnable r = aoLigar;
        if (r != null && !SomService.codigo.equals(Regras.LIGANDO)) r.run();
    }
    private static String fraseVolume() {
        String o = SomService.volumeOutros, l = SomService.volumeLeitor;
        if (o.isEmpty() && l.isEmpty()) return "";
        return "No celular: " + (l.isEmpty() ? "" : "leitor de tela " + l + " por cento") + (o.isEmpty() || l.isEmpty() ? "" : ", ") + (o.isEmpty() ? "" : "outros sons " + o + " por cento") + ".";
    }
    @Override public void avisar(String t) { if (!testando) falar(t); }

    private boolean temCaixa() {
        for (AudioDeviceInfo d : getSystemService(AudioManager.class).getDevices(AudioManager.GET_DEVICES_OUTPUTS)) if (Regras.caixa(d.getType())) return true;
        return false;
    }
    private void trocar() {
        if (SomService.ligado()) { SomService.desfazer(); return; }
        pedirAviso();
        if (Shell.rodando() && !Shell.pronto()) { Shell.pedir(); falar("Permita no Shizuku e toque de novo."); return; }
        String e = SomService.ligar(this);
        falar(e.isEmpty() ? "Separando o som." : "Não liguei: " + Regras.ponto(e));
    }
    /** Uma vez por abertura: sem a permissão tudo funciona, só a notificação com Desfazer não aparece. */
    private void pedirAviso() {
        if (pediu || Build.VERSION.SDK_INT < 33 || checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) == PackageManager.PERMISSION_GRANTED) return;
        pediu = true;
        requestPermissions(new String[]{Manifest.permission.POST_NOTIFICATIONS}, 1);
    }

    // ---------------------------------------------------------------- testar

    private void testar() {
        if (testando) { falar("O teste ainda está em andamento."); return; }
        String f = Shell.falta(this);
        if (f.isEmpty() && !Shell.instalado(this, Regras.SPOTIFY)) f = "o Spotify não está instalado neste celular";
        if (f.isEmpty() && !temCaixa()) f = "não há caixa Bluetooth conectada. Conecte a caixa e teste de novo";
        if (!f.isEmpty()) { mostrarTeste("Não deu para testar: " + Regras.ponto(f)); return; }
        final boolean jaEstava = SomService.ligado();
        testando = true;
        testeLigou = !jaEstava;
        falar("Testando. Você vai ouvir duas notas curtas no celular.");
        if (!jaEstava) { String e = SomService.ligar(this); if (!e.isEmpty()) { testando = testeLigou = false; mostrarTeste("Não deu para testar: " + Regras.ponto(e)); return; } }
        final Runnable[] passo = new Runnable[1];
        final boolean[] foi = {false};
        passo[0] = () -> {
            if (foi[0]) return;
            foi[0] = true;
            aoLigar = null;
            if (!SomService.codigo.equals(Regras.LIGADO)) { terminar(jaEstava, "Não funcionou. " + SomService.frase()); return; }
            SomService.tocando.clear();
            Sinal.tocar(tipo -> {
                final Runnable fim = () -> {
                    SomService.aoSaberQuem = null;
                    if (!SomService.ligado()) { terminar(jaEstava, "Não funcionou. " + SomService.frase()); return; }
                    String r = Regras.celular(tipo) ? "Funcionou. O aparelho aceitou, e as notas do teste saíram no celular com a caixa conectada."
                            : Regras.caixa(tipo) ? "Não funcionou. O aparelho aceitou a ordem, mas as notas saíram na caixa."
                            : "O aparelho aceitou a ordem, mas não contou por onde o som saiu. Se você ouviu as notas no celular, funcionou.";
                    for (String[] q : SomService.tocando) if (q[0].equals(Regras.SPOTIFY)) { int s = numero(q[1]); r += s == 0 ? "" : " O Spotify está tocando em: " + Regras.saida(s) + "."; break; }
                    if (SomService.tocando.stream().noneMatch(q -> q[0].equals(Regras.SPOTIFY))) r += " O Spotify não estava tocando; para conferir o outro lado, toque uma música e teste de novo.";
                    terminar(jaEstava, r);
                };
                final boolean[] uma = {false};
                Runnable so = () -> { if (!uma[0]) { uma[0] = true; fim.run(); } };
                SomService.aoSaberQuem = so;
                SomService.mandar("quem");
                h.postDelayed(so, 4000);
            });
        };
        aoLigar = () -> { aoLigar = null; h.postDelayed(passo[0], 1500); }; // espera o sinal de conferência do serviço acabar
        if (jaEstava) mudou();
        h.postDelayed(passo[0], 28_000);
    }
    private static int numero(String s) { try { return Integer.parseInt(s); } catch (Exception e) { return 0; } }
    private void terminar(boolean jaEstava, String r) {
        StringBuilder q = new StringBuilder();
        for (String[] x : SomService.tocando) q.append("\n").append(x[0]).append(": ").append(numero(x[1]) == 0 ? "saída desconhecida" : Regras.saida(numero(x[1])));
        final String quem = q.toString();
        if (!jaEstava) SomService.desfazer();
        testeLigou = false;
        h.postDelayed(() -> { testando = false; mostrarTeste(r + (jaEstava || !r.startsWith("Funcionou") ? "" : " O som já voltou ao normal; para usar, toque em Só o Spotify na caixa."), quem); }, 600);
    }
    private void mostrarTeste(String r) { mostrarTeste(r, ""); }
    private void mostrarTeste(String r, String quem) {
        new Thread(() -> {
            String d = diagnostico(r, quem);
            h.post(() -> {
                relatorio = d;
                abrir("Resultado do teste", () -> {
                    texto(r).setTextColor(v.letra);
                    botao("Copiar o diagnóstico", true, () -> copiar(relatorio));
                    botao("Compartilhar o diagnóstico", () -> compartilhar(relatorio));
                    botao("Testar de novo", () -> { voltarPagina(); testar(); });
                    secao("Diagnóstico");
                    texto("Leva o modelo do celular e os apps que tocavam som. Não leva o nome da caixa, conta nem playlists.");
                    for (String p : relatorio.split("\n\n")) texto(p);
                });
                falar(r);
            });
        }).start();
    }
    private String diagnostico(String r, String quem) {
        StringBuilder b = new StringBuilder("Som à Parte " + versao() + "\nResultado: " + r);
        b.append("\n\nAparelho: ").append(Build.MANUFACTURER).append(' ').append(Build.MODEL).append(", ").append(Build.HARDWARE).append("\nAndroid ").append(Build.VERSION.RELEASE).append(", API ").append(Build.VERSION.SDK_INT).append("\nSistema: ").append(Build.DISPLAY);
        b.append("\n\nShizuku: ").append(Shell.estado(this));
        if (Shell.pronto()) try {
            b.append(", versão ").append(Shizuku.getVersion()).append(", usuário ").append(Shizuku.getUid());
            b.append("\nHyperOS: ").append(Regras.curto(Shell.rodar("getprop ro.mi.os.version.incremental")));
            b.append("\nPermissão de rota: ").append(Shell.rodar("dumpsys package com.android.shell | grep -m1 MODIFY_AUDIO_ROUTING.*granted").contains("granted=true") ? "sim" : "não confirmada");
        } catch (Throwable e) { b.append("\nShizuku não respondeu: ").append(e.getMessage()); }
        b.append("\n\nSaídas ligadas:");
        for (AudioDeviceInfo d : getSystemService(AudioManager.class).getDevices(AudioManager.GET_DEVICES_OUTPUTS)) b.append("\n").append(Regras.saida(d.getType()));
        if (!quem.isEmpty()) b.append("\n\nTocando durante o teste:").append(quem);
        b.append("\n\nSpotify: ").append(Shell.instalado(this, Regras.SPOTIFY) ? "instalado" : "não instalado").append("\nControle da música: ").append(Spotify.acesso(this) ? "com acesso" : "sem acesso");
        return b.append("\n\nRegistro:\n").append(SomService.registro()).toString();
    }

    // ---------------------------------------------------------------- playlists e Jam

    private void playlists() {
        botao("Guardar uma playlist", true, () -> nova("", ""));
        List<Dados.Lista> l = Dados.listas(this);
        if (l.isEmpty()) { texto("Nenhuma guardada. No Spotify, abra a playlist, toque em Compartilhar e escolha Som à Parte, ou copie o link e use o botão acima."); return; }
        texto("Toque para tocar. Segure, ou use as ações do leitor de tela, para mudar o nome, a ordem ou apagar.");
        for (Dados.Lista x : l) item(x);
    }
    private void item(Dados.Lista x) {
        final Object[][] as = {
                {"Tocar", (Runnable) () -> tocar(x)},
                {"Abrir no Spotify", (Runnable) () -> { String e = Spotify.abrir(this, x.endereco); if (!e.isEmpty()) falar("Não deu: " + Regras.ponto(e)); }},
                {"Mudar o nome", (Runnable) () -> perguntar("Nome da playlist", x.nome, false, n -> { List<Dados.Lista> l = Dados.listas(this); Dados.Lista y = Dados.achar(l, x.endereco); if (y == null) return; y.nome = n; Dados.guardar(this, l); focoEm(x.endereco); falar("Agora se chama " + n + "."); })},
                {"Subir na lista", (Runnable) () -> mover(x, -1)},
                {"Descer na lista", (Runnable) () -> mover(x, 1)},
                {"Apagar", (Runnable) () -> confirmar("Apagar " + x.nome + " daqui? No Spotify ela continua.", "Apagar", () -> { List<Dados.Lista> l = Dados.listas(this); l.removeIf(y -> y.endereco.equals(x.endereco)); Dados.guardar(this, l); focoEm("Guardar uma playlist"); falar("Apagada."); })}};
        Button b = entrada(x.nome, x.que.equals("playlist") ? "" : x.que, () -> tocar(x));
        b.setTag(x.endereco);
        b.setOnClickListener(w -> { pilha.peek().foco = x.endereco; tocar(x); });
        b.setOnLongClickListener(w -> {
            String[] n = new String[as.length];
            for (int i = 0; i < n.length; i++) n[i] = (String) as[i][0];
            escolher(x.nome, n, i -> ((Runnable) as[i][1]).run());
            return true;
        });
        b.setAccessibilityDelegate(new View.AccessibilityDelegate() {
            @Override public void onInitializeAccessibilityNodeInfo(View host, AccessibilityNodeInfo info) {
                super.onInitializeAccessibilityNodeInfo(host, info);
                info.addAction(new AccessibilityAction(AccessibilityNodeInfo.ACTION_CLICK, "tocar"));
                info.addAction(new AccessibilityAction(AccessibilityNodeInfo.ACTION_LONG_CLICK, "ver todas as ações"));
                for (int i = 1; i < as.length; i++) info.addAction(new AccessibilityAction(0x01000000 + i, (String) as[i][0]));
            }
            @Override public boolean performAccessibilityAction(View host, int a, Bundle args) {
                int i = a - 0x01000000;
                if (i >= 1 && i < as.length) { ((Runnable) as[i][1]).run(); return true; }
                return super.performAccessibilityAction(host, a, args);
            }
        });
    }
    private void focoEm(String marca) { if (pilha.peek() != null) pilha.peek().foco = marca; redesenhar(); }
    private void mover(Dados.Lista x, int passo) {
        List<Dados.Lista> l = Dados.listas(this);
        int i = l.indexOf(Dados.achar(l, x.endereco)), j = i + passo;
        if (i < 0 || j < 0 || j >= l.size()) { falar(passo < 0 ? "Já é a primeira." : "Já é a última."); return; }
        l.add(j, l.remove(i));
        Dados.guardar(this, l);
        focoEm(x.endereco);
        falar(x.nome + ", posição " + (j + 1) + " de " + l.size() + ".");
    }
    private void tocar(Dados.Lista x) { falar("Abrindo " + x.nome + "."); Spotify.tocar(this, x.endereco, this::falar); }

    private String colado() {
        ClipData c = getSystemService(ClipboardManager.class).getPrimaryClip();
        CharSequence t = c == null || c.getItemCount() == 0 ? null : c.getItemAt(0).coerceToText(this);
        return t == null ? "" : t.toString();
    }
    private void nova(String texto, String nome) {
        final String[] val = {texto, nome};
        abrir("Guardar playlist", () -> {
            EditText e = campo("Link do Spotify", val[0], false);
            botao("Colar o link copiado", () -> {
                Regras.Link k = Regras.link(colado());
                if (k.tipo == Regras.Tipo.NADA) { falar("O que está copiado não é um link do Spotify."); return; }
                e.setText(k.endereco); falar("Colado. É " + k.que + ".");
            });
            EditText n = campo("Nome", val[1], false);
            botao("Guardar", true, () -> {
                Regras.Link k = Regras.link(e.getText().toString());
                if (k.tipo == Regras.Tipo.NADA) { falar("Falta um link do Spotify no primeiro campo."); focar(e); return; }
                if (k.tipo == Regras.Tipo.JAM) { falar("Este link é de uma Jam, que acaba. Use Entrar numa Jam."); return; }
                String nm = n.getText().toString().trim();
                if (nm.isEmpty()) nm = k.nome;
                if (nm.isEmpty()) { falar("Falta o nome."); focar(n); return; }
                List<Dados.Lista> l = Dados.listas(this);
                Dados.Lista ja = Dados.achar(l, k.endereco);
                if (ja != null) { falar("Esta já está guardada com o nome " + ja.nome + "."); return; }
                l.add(new Dados.Lista(nm, k.endereco, k.tipo == Regras.Tipo.CURTO ? "playlist" : k.que));
                Dados.guardar(this, l);
                final String dito = nm;
                voltarPagina();
                falar(dito + " guardada.");
            });
        });
    }
    private void jam() {
        texto("Cole o link do convite. O Spotify abre e pergunta se você quer entrar. Para criar uma Jam, só pelo próprio Spotify: ele não deixa outros apps criarem.");
        botao("Entrar com o link copiado", true, () -> entrar(colado()));
        EditText e = campo("Ou escreva o link aqui", "", false);
        botao("Entrar com o link escrito", () -> entrar(e.getText().toString()));
    }
    private void entrar(String t) {
        Regras.Link k = Regras.link(t);
        if (k.tipo == Regras.Tipo.NADA) { falar("Não achei um link do Spotify."); return; }
        if (k.tipo == Regras.Tipo.MUSICA) { falar("Este link é de " + k.que + ", não de Jam. Guarde em Playlists."); return; }
        String e = Spotify.abrir(this, k.endereco);
        falar(e.isEmpty() ? "Abrindo a Jam no Spotify." : "Não deu: " + Regras.ponto(e));
    }
    /** Link compartilhado de outro app. */
    private void chegou(Intent i) {
        if (i == null || !Intent.ACTION_SEND.equals(i.getAction())) return;
        String t = i.getStringExtra(Intent.EXTRA_TEXT), s = i.getStringExtra(Intent.EXTRA_SUBJECT);
        i.setAction(Intent.ACTION_MAIN);
        Regras.Link k = Regras.link(t);
        String nome = !k.nome.isEmpty() ? k.nome : s == null || s.length() > 60 ? "" : s;
        if (k.tipo == Regras.Tipo.NADA) falar("O que você compartilhou não tem link do Spotify.");
        else if (k.tipo == Regras.Tipo.MUSICA) nova(k.endereco, nome);
        else if (k.tipo == Regras.Tipo.JAM) confirmar("Entrar nesta Jam do Spotify?", "Entrar", () -> entrar(k.endereco));
        else escolher("O que é este link?", new String[]{"Jam, entrar agora", "Playlist, guardar"}, q -> { if (q == 0) entrar(k.endereco); else nova(k.endereco, nome); });
    }

    // ---------------------------------------------------------------- preparar

    private void shizuku() {
        texto("Situação: " + Shell.estado(this) + ".");
        texto("O Shizuku empresta a este app o poder de mudar por onde cada app solta o som. Serve o oficial ou o Shizuku-Next. Depois de reiniciar o celular, ele precisa ser iniciado de novo.");
        if (Shell.rodando() && !Shell.pronto()) botao("Permitir no Shizuku", true, Shell::pedir);
        botao(Shell.instalado(this, Shell.SHIZUKU) ? "Abrir o Shizuku" : "Baixar o Shizuku", () -> { if (!Shell.abrir(this)) falar("Não consegui abrir."); });
        botao("Conferir de novo", () -> { redesenhar(); falar("Shizuku " + Shell.estado(this) + "."); });
    }
    private void ajustes() {
        secao("Aparência");
        opcoes(new String[]{"Igual ao celular", "Clara", "Escura"}, Dados.prefs(this).getInt("tema", 0), k -> { Dados.prefs(this).edit().putInt("tema", k).apply(); recreate(); });
        secao("Controle da música");
        texto(Spotify.acesso(this) ? "Com acesso: os botões falam direto com o Spotify, e as playlists podem tocar sem sair daqui." : "Opcional. Com o acesso, os botões falam direto com o Spotify, e as playlists podem tocar sem sair daqui. O Android chama isso de acesso às notificações; este app não lê nenhuma.");
        if (!Spotify.acesso(this)) {
            if (Shell.pronto()) botao("Dar o acesso pelo Shizuku", () -> {
                falar("Dando o acesso.");
                new Thread(() -> { Shell.rodar("cmd notification allow_listener " + getPackageName() + "/" + Ouvido.class.getName()); h.postDelayed(() -> { redesenhar(); falar(Spotify.acesso(this) ? "Acesso dado." : "O aparelho não deixou. Tente pelos ajustes do Android."); }, 700); }).start();
            });
        }
        botao(Spotify.acesso(this) ? "Tirar o acesso nos ajustes do Android" : "Dar o acesso nos ajustes do Android", () -> { try { startActivity(new Intent(Settings.ACTION_NOTIFICATION_LISTENER_SETTINGS)); } catch (Exception e) { falar("Não consegui abrir."); } });
        secao("Atualização");
        texto("Versão " + versao() + ".");
        marca("Procurar versão nova ao abrir", Dados.prefs(this).getBoolean("procurar", true), l -> Dados.prefs(this).edit().putBoolean("procurar", l).apply());
        botao("Procurar agora", () -> { procurando = true; falar("Procurando."); atualizar.verificar(); });
    }
    private void ajuda() {
        String[][] a = {
                {"Como usar", "Conecte a caixa pelo Bluetooth, inicie o Shizuku e toque em Só o Spotify na caixa. Ouça duas notas no celular: é a prova de que separou. Para parar, toque em Desfazer aqui, na notificação ou no bloco das Configurações rápidas."},
                {"Volume", "Com o som separado, os botões do aparelho costumam mexer só no volume da caixa. Para a voz e os sons do celular, use os botões de volume desta tela. Ao separar, se o volume do celular estiver quase no zero, eu aumento, para a voz não sumir."},
                {"Se algo cair", "Se o app, o Shizuku ou a caixa cair, o som volta ao normal sozinho. Se a caixa voltar em até 10 minutos, separo de novo. Numa ligação, a separação para e volta depois."},
                {"A música baixa quando o TalkBack fala", "Isso é ajuste do TalkBack: Configurações do TalkBack, Som e vibração, Abaixar o volume do áudio. Outro app que toque áudio pode pausar o Spotify; quem decide é o Spotify."},
                {"Bloco rápido", "Abra as Configurações rápidas, toque em Editar e acrescente Só Spotify na caixa."},
                {"HyperOS", "Se a separação parar sozinha, abra as informações do app, Economia de bateria, e escolha Sem restrições. Vale para este app e para o Shizuku."},
                {"Créditos", "A técnica de separar o som vem do SplitAudio, de gitdpi, com licença MIT. Este app não é do Spotify nem do Shizuku."}};
        for (String[] x : a) { secao(x[0]); texto(x[1]); }
        botao("Informações do app no Android", () -> { try { startActivity(new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.parse("package:" + getPackageName()))); } catch (Exception e) { falar("Não consegui abrir."); } });
    }
    private String versao() { try { return getPackageManager().getPackageInfo(getPackageName(), 0).versionName; } catch (Exception e) { return ""; } }

    // ---------------------------------------------------------------- atualização

    @Override public void verificada(JSONObject j, String erro) {
        if (j == null) { if (procurando) falar("Não deu para procurar: " + Regras.ponto(erro)); return; }
        Dados.prefs(this).edit().putLong("procurou", System.currentTimeMillis()).apply();
        if (j.optInt("versionCode") <= Atualizar.versaoInstalada(this)) { if (procurando) falar("Você já tem a versão mais nova."); return; }
        new AlertDialog.Builder(this).setTitle("Há a versão " + j.optString("versionName")).setMessage(j.optString("novidades") + "\n\nAo atualizar, o som volta ao normal; depois é só separar de novo.")
                .setPositiveButton("Atualizar", (d, w) -> { falar("Baixando."); atualizar.baixar(); }).setNegativeButton("Agora não", null).show();
    }
    @Override public void progresso(int pct) { if (pct >= 50 && pct < 60) falar("Metade."); }
    @Override public void baixada(boolean ok, String erro) { if (ok) { falar("Baixei. Instalando."); atualizar.instalar(); } else falar("Não deu: " + Regras.ponto(erro)); }
    @Override public void resultado(String tipo, String erro) {
        if (tipo.equals("permissao")) falar("Permita que este app instale atualizações, volte e procure de novo.");
        else if (tipo.equals("cancelada")) falar("Atualização cancelada.");
        else if (tipo.equals("erro")) falar("Não instalei: " + Regras.ponto(erro));
    }
}
