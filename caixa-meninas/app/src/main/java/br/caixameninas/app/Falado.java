package br.caixameninas.app;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.content.Context;
import android.content.SharedPreferences;
import android.media.AudioDeviceInfo;
import android.media.AudioFocusRequest;
import android.media.AudioManager;
import android.os.Handler;
import android.os.Looper;

import org.json.JSONArray;
import org.json.JSONObject;

import java.util.Calendar;
import java.util.List;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicBoolean;

/**
 * Avisos ditos com a voz escolhida em Vozes, também com o app fechado (Vigia). Falando, a notificação fica na lista sem som, para não duplicar;
 * sem poder falar, ou se a voz falhar, vale a notificação comum. As frases vêm de Dito.java, que não deixa passar segredo.
 */
final class Falado {
    private static final String MUDO = "falados";
    private static final Handler H = new Handler(Looper.getMainLooper());
    private Falado() { }

    // ------------------------------------------------------------------ ajustes
    static boolean ler(Context c) { return Rede.pref(c).getBoolean("falaLer", false); }
    static JSONObject estado(Context c) throws Exception {
        SharedPreferences p = Rede.pref(c);
        return new JSONObject().put("liga", p.getBoolean("falaLiga", false)).put("fone", p.getBoolean("falaFone", false)).put("ler", ler(c)).put("de", p.getInt("falaDe", 22)).put("ate", p.getInt("falaAte", 7));
    }
    static JSONObject ajustar(Context c, JSONObject a) throws Exception {
        SharedPreferences.Editor e = Rede.pref(c).edit();
        for (String[] k : new String[][]{{"liga", "falaLiga"}, {"fone", "falaFone"}, {"ler", "falaLer"}}) if (a.has(k[0])) e.putBoolean(k[1], a.getBoolean(k[0]));
        for (String[] k : new String[][]{{"de", "falaDe"}, {"ate", "falaAte"}}) if (a.has(k[0])) {
            int h = a.getInt(k[0]);
            if (h < 0 || h > 23) throw new Exception("Hora fora do relógio.");
            e.putInt(k[1], h);
        }
        e.apply();
        return estado(c);
    }
    /** A página guarda as vozes; aqui fica a cópia que vale com o app fechado. */
    static void vozes(Context c, JSONObject a) throws Exception {
        String t = new JSONObject().put("vozes", a.getJSONObject("vozes")).put("ritmo", a.optDouble("ritmo", 1)).put("motor", a.optString("motor")).toString();
        if (t.length() > 20_000) throw new Exception("Vozes demais.");
        Rede.pref(c).edit().putString("falaVozes", t).apply();
    }

    // ------------------------------------------------------------------ pode falar agora?
    /** O motivo de não falar agora, ou vazio. */
    static String impede(Context c) {
        SharedPreferences p = Rede.pref(c);
        if (!p.getBoolean("falaLiga", false)) return "os avisos falados estão desligados";
        if (Dito.noSilencio(Calendar.getInstance().get(Calendar.HOUR_OF_DAY), p.getInt("falaDe", 22), p.getInt("falaAte", 7))) return "é o seu horário de silêncio";
        NotificationManager nm = (NotificationManager) c.getSystemService(Context.NOTIFICATION_SERVICE);
        int f = nm.getCurrentInterruptionFilter();
        if (f != NotificationManager.INTERRUPTION_FILTER_ALL && f != NotificationManager.INTERRUPTION_FILTER_UNKNOWN) return "o Não Perturbe está ligado";
        AudioManager m = (AudioManager) c.getSystemService(Context.AUDIO_SERVICE);
        if (m.getRingerMode() != AudioManager.RINGER_MODE_NORMAL) return "o celular está no silencioso ou em vibrar";
        if (m.getMode() != AudioManager.MODE_NORMAL) return "há uma chamada em andamento";
        if (m.getStreamVolume(AudioManager.STREAM_MUSIC) == 0) return "o volume de mídia está no zero";
        if (p.getBoolean("falaFone", false) && !comFone(m)) return "não há fone ligado";
        return "";
    }
    private static boolean comFone(AudioManager m) {
        for (AudioDeviceInfo d : m.getDevices(AudioManager.GET_DEVICES_OUTPUTS)) switch (d.getType()) {
            case AudioDeviceInfo.TYPE_WIRED_HEADSET: case AudioDeviceInfo.TYPE_WIRED_HEADPHONES: case AudioDeviceInfo.TYPE_USB_HEADSET:
            case AudioDeviceInfo.TYPE_BLUETOOTH_A2DP: case AudioDeviceInfo.TYPE_HEARING_AID: case AudioDeviceInfo.TYPE_BLE_HEADSET: return true;
            default:
        }
        return false;
    }

    // ------------------------------------------------------------------ avisar
    /** Fora da linha principal: só volta quando a fala acaba. Sem falas, é a notificação comum. */
    static void avisar(Context c, int id, NotificationChannel canal, Notification.Builder b, List<String[]> falas) {
        NotificationManager nm = (NotificationManager) c.getSystemService(Context.NOTIFICATION_SERVICE);
        nm.createNotificationChannel(canal);
        if (!falas.isEmpty() && impede(c).isEmpty()) {
            // importância baixa: sem som, e o leitor de tela não anuncia
            nm.createNotificationChannel(new NotificationChannel(MUDO, "Avisos falados, sem som", NotificationManager.IMPORTANCE_LOW));
            nm.notify(id, b.setChannelId(MUDO).build());
            if (falar(c, falas).isEmpty()) return;
            nm.cancel(id);
        }
        nm.notify(id, b.setChannelId(canal.getId()).build());
    }

    /** Fora da linha principal. Diz tudo e espera acabar. Devolve o motivo de não ter falado, ou vazio. */
    static synchronized String falar(Context c, List<String[]> falas) {
        String antes = impede(c);
        if (!antes.isEmpty()) return antes;
        Context app = c.getApplicationContext();
        AudioManager m = (AudioManager) app.getSystemService(Context.AUDIO_SERVICE);
        AudioFocusRequest foco = new AudioFocusRequest.Builder(AudioManager.AUDIOFOCUS_GAIN_TRANSIENT_MAY_DUCK).setAudioAttributes(Fala.DE_AVISO).build();
        CountDownLatch fim = new CountDownLatch(1);
        String[] erro = {""};
        AtomicBoolean comecou = new AtomicBoolean();
        Fala f = new Fala(app, new Fala.Ouvinte() {
            @Override public void comecou(int item) { comecou.set(true); }
            @Override public void acabou() { fim.countDown(); }
            @Override public void falhou(boolean ultimo) { erro[0] = "a voz escolhida falhou"; fim.countDown(); }
        });
        try {
            JSONObject a = new JSONObject(Rede.pref(c).getString("falaVozes", "{}")).put("aviso", true);
            JSONArray l = new JSONArray();
            for (String[] x : falas) l.put(new JSONObject().put("quem", x[0]).put("texto", x[1]));
            a.put("itens", l);
            m.requestAudioFocus(foco); // abaixa a música; o Android 15 recusa a quem está em segundo plano, e aí a voz sai junto dela
            H.post(() -> f.falar(a, new Fala.Volta() { @Override public void ok(String j) { } @Override public void erro(String t) { erro[0] = t; fim.countDown(); } }));
            long comeco = System.nanoTime();
            while (!fim.await(300, TimeUnit.MILLISECONDS)) {
                long s = TimeUnit.NANOSECONDS.toSeconds(System.nanoTime() - comeco);
                if (!comecou.get() && s >= 15) return "a voz escolhida não respondeu";
                if (s >= 90) break;
                String agora = impede(c); // ligaram, tiraram o fone ou puseram no silencioso no meio
                if (!agora.isEmpty()) return agora;
            }
            return erro[0];
        } catch (InterruptedException e) { Thread.currentThread().interrupt(); return "o Android interrompeu a fala";
        } catch (Exception e) { return "a fala não saiu";
        } finally { H.post(f::fechar); m.abandonAudioFocusRequest(foco); }
    }
}
