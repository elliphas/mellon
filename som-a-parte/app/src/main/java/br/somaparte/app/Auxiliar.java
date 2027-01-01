package br.somaparte.app;

import android.media.AudioDeviceInfo;
import android.media.AudioFormat;
import android.media.AudioManager;
import android.os.Handler;
import android.os.IBinder;
import android.os.Looper;
import android.os.SystemClock;

import java.io.BufferedReader;
import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.io.InputStreamReader;
import java.lang.reflect.InvocationTargetException;
import java.lang.reflect.Method;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;

/**
 * Roda fora do app, com o usuário shell, aberto pelo Shizuku (app_process). Registra uma política de som que manda todos os uids,
 * menos o do Spotify, para o alto-falante do celular. O Android apaga a política quando este processo morre, então qualquer queda
 * devolve o som ao normal; ele também se encerra se o app fechar a conversa, parar de dar sinal ou pedir.
 *
 * A técnica e partes de registrar() e saidas() vêm do SplitAudio (https://github.com/gitdpi/splitaudio, licença MIT,
 * Copyright (c) 2026 splitaudio contributors; texto em LICENCA-splitaudio.txt).
 *
 * Conversa por linhas. Entrada: v (sinal de vida), apps, volume mais|menos|ver, quem, sair.
 * Saída: estado|código|detalhe, volume|outros|leitor, toca|pacote|saída|estado, toca|fim, aviso|texto, log|texto.
 */
public final class Auxiliar {
    private Auxiliar() {}
    private static final List<Object> politicas = new ArrayList<>();
    private static final Set<Integer> mandados = new LinkedHashSet<>();
    private static Map<String, Set<Integer>> pacotes;
    private static String musica, dito = "";
    private static Handler h;
    private static volatile long sinal, batida;
    private static long semCaixaDesde, proximaLista, proximaTentativa;
    private static int falhas, altoFalante = -1;

    public static void main(String[] a) {
        musica = a.length > 0 ? a[0] : Regras.SPOTIFY;
        Looper.prepareMainLooper();
        h = new Handler(Looper.getMainLooper());
        sinal = batida = semCaixaDesde = SystemClock.uptimeMillis();
        Thread ouvir = new Thread(Auxiliar::ouvir, "ouvir"), guarda = new Thread(Auxiliar::guarda, "guarda");
        ouvir.setDaemon(true); guarda.setDaemon(true);
        ouvir.start(); guarda.start();
        log("começou, usuário " + android.os.Process.myUid() + ", Android " + android.os.Build.VERSION.RELEASE);
        h.post(Auxiliar::volta);
        Looper.loop();
    }

    // ---------------------------------------------------------------- conversa e fim

    private static synchronized void diz(String... p) {
        StringBuilder b = new StringBuilder();
        for (String s : p) b.append(b.length() > 0 ? "|" : "").append(s == null ? "" : s.replace('\n', ' ').replace('|', '/'));
        System.out.println(b);
        System.out.flush();
        if (System.out.checkError()) morrer(); // ninguém mais escuta
    }
    private static void log(String t) { diz("log", t); }
    /** Sem volta e sem esperar: é a morte do processo que garante o som normal. */
    private static void morrer() { Runtime.getRuntime().halt(0); }

    private static void ouvir() {
        try (BufferedReader r = new BufferedReader(new InputStreamReader(System.in, StandardCharsets.UTF_8))) {
            for (String l; (l = r.readLine()) != null; ) {
                sinal = SystemClock.uptimeMillis();
                final String c = l.trim();
                if (c.equals("sair")) break;
                if (!c.equals("v") && !c.isEmpty()) h.post(() -> comando(c));
            }
        } catch (Throwable e) { /* a conversa acabou */ }
        morrer();
    }
    private static void guarda() {
        while (true) {
            SystemClock.sleep(5000);
            long agora = SystemClock.uptimeMillis();
            if (agora - sinal > Regras.SINAL_MAX || agora - batida > Regras.SINAL_MAX) morrer();
        }
    }
    private static void comando(String c) {
        try {
            if (c.equals("apps")) proximaLista = 0;
            else if (c.startsWith("volume")) { if (c.endsWith("mais")) volume(true); else if (c.endsWith("menos")) volume(false); dizVolume(); }
            else if (c.equals("quem")) quem();
        } catch (Throwable e) { log(c + ": " + erro(e)); }
    }

    // ---------------------------------------------------------------- a decisão, uma vez por segundo

    private static void volta() {
        batida = SystemClock.uptimeMillis();
        try { conferir(batida); }
        catch (Throwable e) {
            String m = erro(e);
            log("falhou: " + m);
            tirar();
            falhas++;
            proximaTentativa = batida + Regras.espera(falhas);
            if (falhas >= Regras.TENTATIVAS) { diz("estado", Regras.FALHOU, Regras.motivo(m)); morrer(); }
        }
        h.postDelayed(Auxiliar::volta, 1000);
    }
    private static void conferir(long agora) throws Exception {
        AudioDeviceInfo fala = null; boolean caixa = false;
        for (AudioDeviceInfo d : saidas()) { if (d.getType() == Regras.ALTO_FALANTE) fala = d; if (Regras.caixa(d.getType())) caixa = true; }
        String quer = Regras.querer(caixa, fala != null, modo());
        if (caixa) semCaixaDesde = agora;
        else if (agora - semCaixaDesde > Regras.SEM_CAIXA_MAX) { tirar(); diz("estado", Regras.DESLIGADO, "Fiquei 10 minutos sem a caixa"); morrer(); }
        if (!quer.equals(Regras.LIGADO)) { tirar(); estado(quer, ""); return; }
        if (agora < proximaTentativa) return;
        if (fala.getId() != altoFalante) { tirar(); altoFalante = fala.getId(); }
        if (!politicas.isEmpty() && agora < proximaLista) return;
        listar();
        List<Integer> todos = Regras.paraCelular(pacotes, musica);
        if (todos.isEmpty()) { diz("estado", Regras.FALHOU, "não achei o Spotify instalado neste celular"); morrer(); }
        boolean primeira = politicas.isEmpty();
        // app novo entra numa política a mais, sem tirar as outras: a voz nunca fica sem regra no meio do caminho
        List<Integer> novos = Regras.faltam(todos, mandados);
        if (!novos.isEmpty()) {
            if (primeira) volumeMinimo();
            for (List<List<Integer>> p : Regras.dividir(novos)) { registrar(p, fala); for (List<Integer> m : p) mandados.addAll(m); }
            log((primeira ? "separou " : "juntou mais ") + novos.size() + " uids");
        }
        falhas = 0;
        proximaLista = agora + 60_000;
        estado(Regras.LIGADO, "" + mandados.size());
        if (primeira) dizVolume();
    }
    private static void estado(String e, String detalhe) { if (e.equals(dito)) return; dito = e; diz("estado", e, detalhe); }

    private static void listar() throws Exception {
        Process p = new ProcessBuilder("sh", "-c", "pm list packages -U").redirectErrorStream(true).start();
        p.getOutputStream().close();
        ByteArrayOutputStream b = new ByteArrayOutputStream();
        try (InputStream in = p.getInputStream()) { byte[] x = new byte[16384]; int n; while ((n = in.read(x)) > 0) b.write(x, 0, n); }
        p.waitFor();
        pacotes = Regras.lerPacotes(b.toString("UTF-8"));
        if (pacotes.isEmpty()) throw new Exception("não consegui ler a lista de apps: " + Regras.curto(b.toString("UTF-8")));
    }

    // ---------------------------------------------------------------- a política (técnica do SplitAudio)

    private static Class<?> c(String n) throws Exception { return Class.forName(n); }
    private static AudioDeviceInfo[] saidas() throws Exception {
        return (AudioDeviceInfo[]) AudioManager.class.getMethod("getDevicesStatic", int.class).invoke(null, AudioManager.GET_DEVICES_OUTPUTS);
    }
    private static void registrar(List<List<Integer>> mixes, AudioDeviceInfo fala) throws Exception {
        Class<?> cp = c("android.media.audiopolicy.AudioPolicy$Builder"), cr = c("android.media.audiopolicy.AudioMixingRule$Builder"),
                cm = c("android.media.audiopolicy.AudioMix$Builder");
        Object pol = cp.getConstructor(android.content.Context.class).newInstance((Object) null);
        AudioFormat f = new AudioFormat.Builder().setSampleRate(48000).setEncoding(AudioFormat.ENCODING_PCM_16BIT).setChannelMask(AudioFormat.CHANNEL_OUT_STEREO).build();
        for (List<Integer> uids : mixes) {
            Object regra = cr.getConstructor().newInstance();
            for (Integer u : uids) cr.getMethod("addMixRule", int.class, Object.class).invoke(regra, 4 /* RULE_MATCH_UID */, u);
            Object mix = cm.getConstructor(c("android.media.audiopolicy.AudioMixingRule")).newInstance(cr.getMethod("build").invoke(regra));
            cm.getMethod("setFormat", AudioFormat.class).invoke(mix, f);
            cm.getMethod("setRouteFlags", int.class).invoke(mix, 1 /* ROUTE_FLAG_RENDER */);
            cm.getMethod("setDevice", AudioDeviceInfo.class).invoke(mix, fala);
            cp.getMethod("addMix", c("android.media.audiopolicy.AudioMix")).invoke(pol, cm.getMethod("build").invoke(mix));
        }
        Object p = cp.getMethod("build").invoke(pol);
        Method m = AudioManager.class.getDeclaredMethod("registerAudioPolicyStatic", c("android.media.audiopolicy.AudioPolicy"));
        m.setAccessible(true);
        int r = (Integer) m.invoke(null, p);
        if (r != 0) throw new Exception("registerAudioPolicy=" + r);
        politicas.add(p);
    }
    private static void tirar() {
        mandados.clear();
        if (politicas.isEmpty()) return;
        boolean certo = true;
        for (Object p : politicas) try {
            Method m = AudioManager.class.getDeclaredMethod("unregisterAudioPolicyAsyncStatic", c("android.media.audiopolicy.AudioPolicy"));
            m.setAccessible(true);
            m.invoke(null, p);
        } catch (Throwable e) { certo = false; log("não tirei a regra: " + erro(e)); }
        politicas.clear();
        if (!certo) { diz("estado", Regras.FALHOU, "não consegui desligar a regra do jeito normal, então encerrei o auxiliar"); morrer(); }
        log("regra tirada");
    }

    // ---------------------------------------------------------------- serviço de som

    private static Object som() throws Exception {
        IBinder b = (IBinder) c("android.os.ServiceManager").getMethod("getService", String.class).invoke(null, "audio");
        return c("android.media.IAudioService$Stub").getMethod("asInterface", IBinder.class).invoke(null, b);
    }
    private static int modo() { try { Object s = som(); return (Integer) s.getClass().getMethod("getMode").invoke(s); } catch (Throwable e) { return 0; } }

    private static final int OUTROS = 3 /* STREAM_MUSIC */, LEITOR = 10 /* STREAM_ACCESSIBILITY */;
    private static int limite(String metodo, int canal) throws Exception { Object s = som(); return (Integer) s.getClass().getMethod(metodo, int.class).invoke(s, canal); }
    /** Volume no alto-falante, mesmo com a caixa ligada. Os botões do aparelho mexem no da caixa. valor -1 só lê. */
    private static int volumeFala(int canal, int valor) throws Exception {
        Class<?> ca = c("android.media.AudioDeviceAttributes"), cv = c("android.media.VolumeInfo"), cb = c("android.media.VolumeInfo$Builder");
        Object onde = ca.getConstructor(int.class, int.class, String.class).newInstance(2 /* saída */, Regras.ALTO_FALANTE, "");
        Object b = cb.getConstructor(int.class).newInstance(canal), s = som();
        if (valor < 0) {
            Object v = s.getClass().getMethod("getDeviceVolume", cv, ca, String.class).invoke(s, cb.getMethod("build").invoke(b), onde, "com.android.shell");
            return (Integer) cv.getMethod("getVolumeIndex").invoke(v);
        }
        cb.getMethod("setVolumeIndex", int.class).invoke(b, valor);
        cb.getMethod("setMinVolumeIndex", int.class).invoke(b, limite("getStreamMinVolume", canal));
        cb.getMethod("setMaxVolumeIndex", int.class).invoke(b, limite("getStreamMaxVolume", canal));
        s.getClass().getMethod("setDeviceVolume", cv, ca, String.class).invoke(s, cb.getMethod("build").invoke(b), onde, "com.android.shell");
        return valor;
    }
    private static void volumeMinimo() {
        boolean subiu = false;
        for (int canal : new int[]{OUTROS, LEITOR}) try {
            int v = Regras.volumeMinimo(volumeFala(canal, -1), limite("getStreamMinVolume", canal), limite("getStreamMaxVolume", canal));
            if (v >= 0) { volumeFala(canal, v); subiu = true; }
        } catch (Throwable e) { log("volume mínimo, canal " + canal + ": " + erro(e)); diz("aviso", "Não consegui conferir o volume do celular. Se a voz ficar baixa, toque em Desfazer"); return; }
        if (subiu) diz("aviso", "O volume do celular estava baixo demais, então aumentei");
    }
    private static void volume(boolean mais) throws Exception {
        int antes = volumeFala(LEITOR, -1);
        passo(OUTROS, mais);
        // em alguns aparelhos os dois volumes são um só: aí já mudou
        if (volumeFala(LEITOR, -1) == antes) passo(LEITOR, mais);
    }
    private static void passo(int canal, boolean mais) throws Exception {
        volumeFala(canal, Regras.volumePasso(volumeFala(canal, -1), limite("getStreamMinVolume", canal), limite("getStreamMaxVolume", canal), mais));
    }
    private static String pct(int canal) { try { return "" + Regras.porCento(volumeFala(canal, -1), limite("getStreamMinVolume", canal), limite("getStreamMaxVolume", canal)); } catch (Throwable e) { log("volume: " + erro(e)); return ""; } }
    private static void dizVolume() { diz("volume", pct(OUTROS), pct(LEITOR)); }

    /** Quem está tocando agora e por onde sai: a prova do teste. */
    private static void quem() {
        try {
            Object s = som();
            for (Object x : (List<?>) s.getClass().getMethod("getActivePlaybackConfigurations").invoke(s)) {
                Class<?> k = x.getClass();
                int uid = (Integer) k.getMethod("getClientUid").invoke(x), est = (Integer) k.getMethod("getPlayerState").invoke(x);
                if (est != 2) continue; // só quem está tocando
                int tipo = 0;
                try { AudioDeviceInfo d = (AudioDeviceInfo) k.getMethod("getAudioDeviceInfo").invoke(x); if (d != null) tipo = d.getType(); } catch (Throwable e) { /* fica sem saber */ }
                diz("toca", nome(uid), "" + tipo);
            }
        } catch (Throwable e) { log("quem toca: " + erro(e)); }
        diz("toca", "fim");
    }
    private static String nome(int uid) {
        if (pacotes != null) for (Map.Entry<String, Set<Integer>> e : pacotes.entrySet()) if (e.getValue().contains(uid)) return e.getKey();
        return "uid " + uid;
    }
    private static String erro(Throwable e) {
        while ((e instanceof InvocationTargetException || e.getMessage() == null) && e.getCause() != null) e = e.getCause();
        return e.getClass().getSimpleName() + ": " + e.getMessage();
    }
}
