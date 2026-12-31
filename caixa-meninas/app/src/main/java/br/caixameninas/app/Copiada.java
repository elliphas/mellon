package br.caixameninas.app;

import android.app.job.JobInfo;
import android.app.job.JobParameters;
import android.app.job.JobScheduler;
import android.app.job.JobService;
import android.content.ClipData;
import android.content.ClipDescription;
import android.content.ClipboardManager;
import android.content.ComponentName;
import android.content.Context;
import android.os.Build;
import android.os.Handler;
import android.os.Looper;
import android.os.PersistableBundle;

/**
 * Senha copiada: marcada como sensível, para o Android não mostrar, e apagada depois de 1 minuto, mesmo com o app fechado.
 * Fora da tela, o Android não deixa ler o que está copiado: por isso a limpeza leva também o que a pessoa copiar nesse minuto, e a tela diz isso.
 */
public class Copiada extends JobService {
    private static final int TAREFA = 7;
    private static final long ESPERA = 60_000;
    static final String AVISO = "Copiada. Em 1 minuto, mais ou menos, a área de transferência é esvaziada, com o que estiver nela.";
    private static final Handler H = new Handler(Looper.getMainLooper());
    private static Runnable limpeza;

    /** Só na linha principal. */
    static void segredo(Context c, String t) {
        Context app = c.getApplicationContext();
        ClipData d = ClipData.newPlainText("", t);
        PersistableBundle x = new PersistableBundle();
        x.putBoolean(Build.VERSION.SDK_INT >= 33 ? ClipDescription.EXTRA_IS_SENSITIVE : "android.content.extra.IS_SENSITIVE", true);
        d.getDescription().setExtras(x);
        ((ClipboardManager) app.getSystemService(CLIPBOARD_SERVICE)).setPrimaryClip(d);
        if (limpeza != null) H.removeCallbacks(limpeza);
        H.postDelayed(limpeza = () -> limpar(app), ESPERA);
        // se o Android congelar ou fechar o app, a tarefa faz a limpeza
        ((JobScheduler) app.getSystemService(JOB_SCHEDULER_SERVICE)).schedule(new JobInfo.Builder(TAREFA, new ComponentName(app, Copiada.class)).setMinimumLatency(ESPERA).setOverrideDeadline(ESPERA + 15_000).build());
    }
    static void limpar(Context c) {
        try {
            ClipboardManager m = (ClipboardManager) c.getSystemService(CLIPBOARD_SERVICE);
            if (Build.VERSION.SDK_INT >= 28) m.clearPrimaryClip(); else m.setPrimaryClip(ClipData.newPlainText("", ""));
            ((JobScheduler) c.getSystemService(JOB_SCHEDULER_SERVICE)).cancel(TAREFA);
        } catch (Exception e) { /* o Android 13 em diante ainda apaga sozinho depois de 1 hora */ }
    }
    @Override public boolean onStartJob(JobParameters p) { limpar(this); return false; }
    @Override public boolean onStopJob(JobParameters p) { return false; }
}
