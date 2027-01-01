package br.somaparte.app;

import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.media.AudioManager;
import android.media.MediaMetadata;
import android.media.session.MediaController;
import android.media.session.MediaSessionManager;
import android.media.session.PlaybackState;
import android.net.Uri;
import android.os.Handler;
import android.os.Looper;
import android.provider.Settings;
import android.view.KeyEvent;

import java.util.function.Consumer;

/** Abre endereços no Spotify instalado e mexe na música. Não usa conta, cadastro nem servidor. */
final class Spotify {
    private Spotify() {}

    static boolean acesso(Context c) {
        String s = Settings.Secure.getString(c.getContentResolver(), "enabled_notification_listeners");
        return s != null && s.contains(c.getPackageName() + "/");
    }
    private static MediaController controle(Context c) {
        if (!acesso(c)) return null;
        try { for (MediaController m : c.getSystemService(MediaSessionManager.class).getActiveSessions(new ComponentName(c, Ouvido.class))) if (Regras.SPOTIFY.equals(m.getPackageName())) return m; }
        catch (Exception e) { /* acesso recém-tirado */ }
        return null;
    }
    private static boolean toca(MediaController m) { PlaybackState p = m == null ? null : m.getPlaybackState(); return p != null && (p.getState() == PlaybackState.STATE_PLAYING || p.getState() == PlaybackState.STATE_BUFFERING); }

    /** Vazio se abriu. */
    static String abrir(Context c, String endereco) {
        if (!Shell.instalado(c, Regras.SPOTIFY)) return "o Spotify não está instalado neste celular";
        Intent i = new Intent(Intent.ACTION_VIEW, Uri.parse(endereco)).setPackage(Regras.SPOTIFY)
                .putExtra(Intent.EXTRA_REFERRER, Uri.parse("android-app://" + c.getPackageName())).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        try { c.startActivity(i); return ""; } catch (Exception e) { return "o Spotify não aceitou este link"; }
    }

    /** Com o acesso, tenta tocar sem sair daqui e confere se mudou; se não mudou, abre a página no Spotify. */
    static void tocar(Context c, String endereco, Consumer<String> diz) {
        MediaController m = controle(c);
        PlaybackState p = m == null ? null : m.getPlaybackState();
        if (p == null || (p.getActions() & PlaybackState.ACTION_PLAY_FROM_URI) == 0 || !endereco.startsWith("spotify:")) { porTela(c, endereco, diz); return; }
        final String antes = faixa(m); final boolean tocava = toca(m);
        try { m.getTransportControls().playFromUri(Uri.parse(endereco), null); } catch (Exception e) { porTela(c, endereco, diz); return; }
        new Handler(Looper.getMainLooper()).postDelayed(() -> {
            MediaController d = controle(c);
            if (toca(d) && (!tocava || !faixa(d).equals(antes))) diz.accept("Tocando " + faixa(d) + ".");
            else porTela(c, endereco, diz);
        }, 3000);
    }
    private static void porTela(Context c, String endereco, Consumer<String> diz) {
        String e = abrir(c, endereco);
        diz.accept(e.isEmpty() ? "Abri no Spotify. Toque em Reproduzir lá." : "Não deu: " + Regras.ponto(e));
    }
    private static String faixa(MediaController m) {
        MediaMetadata d = m == null ? null : m.getMetadata();
        if (d == null) return "";
        String t = d.getString(MediaMetadata.METADATA_KEY_TITLE), a = d.getString(MediaMetadata.METADATA_KEY_ARTIST);
        return (t == null ? "" : t) + (a == null || a.isEmpty() ? "" : ", de " + a);
    }

    /** KeyEvent.KEYCODE_MEDIA_*. Com o acesso, fala direto com o Spotify; sem ele, com o último app que tocou. */
    static String tecla(Context c, int k) {
        MediaController m = controle(c);
        if (m != null) {
            MediaController.TransportControls t = m.getTransportControls();
            if (k == KeyEvent.KEYCODE_MEDIA_NEXT) { t.skipToNext(); return "Próxima."; }
            if (k == KeyEvent.KEYCODE_MEDIA_PREVIOUS) { t.skipToPrevious(); return "Anterior."; }
            if (toca(m)) { t.pause(); return "Pausei."; }
            t.play(); return "Tocando " + faixa(m) + ".";
        }
        if (acesso(c)) return "O Spotify não está aberto com música. Toque uma playlist primeiro.";
        AudioManager a = c.getSystemService(AudioManager.class);
        a.dispatchMediaKeyEvent(new KeyEvent(KeyEvent.ACTION_DOWN, k));
        a.dispatchMediaKeyEvent(new KeyEvent(KeyEvent.ACTION_UP, k));
        return k == KeyEvent.KEYCODE_MEDIA_NEXT ? "Pedi a próxima." : k == KeyEvent.KEYCODE_MEDIA_PREVIOUS ? "Pedi a anterior." : "Pedi para tocar ou pausar.";
    }
}
