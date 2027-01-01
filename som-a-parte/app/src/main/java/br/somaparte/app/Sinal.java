package br.somaparte.app;

import android.media.AudioAttributes;
import android.media.AudioDeviceInfo;
import android.media.AudioFormat;
import android.media.AudioTrack;
import android.os.Handler;
import android.os.Looper;

/** Duas notas curtas, tocadas por este app. Enquanto tocam, o Android conta por onde saem. */
final class Sinal {
    private Sinal() {}
    interface Volta { void saiu(int tipo); }

    static short[] notas() {
        int taxa = 48000, n = taxa * 7 / 10;
        short[] s = new short[n];
        for (int i = 0; i < n; i++) {
            double t = i / (double) taxa, d = t < 0.3 ? t : t - 0.3, f = t < 0.3 ? 587.3 : 880;
            s[i] = (short) (Math.sin(2 * Math.PI * f * d) * Math.min(1, d / 0.01) * Math.exp(-d * 9) * 9000);
        }
        return s;
    }
    /** A resposta chega na linha principal; 0 = não deu para saber. */
    static void tocar(Volta v) {
        new Thread(() -> {
            int tipo = 0;
            AudioTrack t = null;
            try {
                short[] s = notas();
                t = new AudioTrack.Builder()
                        .setAudioAttributes(new AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_MEDIA).setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION).build())
                        .setAudioFormat(new AudioFormat.Builder().setSampleRate(48000).setEncoding(AudioFormat.ENCODING_PCM_16BIT).setChannelMask(AudioFormat.CHANNEL_OUT_MONO).build())
                        .setTransferMode(AudioTrack.MODE_STATIC).setBufferSizeInBytes(s.length * 2).build();
                t.write(s, 0, s.length);
                t.play();
                // o primeiro valor pode ser o da saída antiga: vale o último
                for (int i = 0; i < 9; i++) { Thread.sleep(90); AudioDeviceInfo d = t.getRoutedDevice(); if (d != null) tipo = d.getType(); }
            } catch (Throwable e) { SomService.anotar("sinal: " + e.getMessage()); }
            finally { if (t != null) try { t.release(); } catch (Throwable e) { /* já foi */ } }
            final int r = tipo;
            new Handler(Looper.getMainLooper()).post(() -> v.saiu(r));
        }, "sinal").start();
    }
}
