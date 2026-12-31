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
 * Senha copiada: marcada como sensível, para o Android não mostrar, e apagada depois do tempo que a pessoa escolher, mesmo com o app fechado.
 * Fora da tela, o Android não deixa ler o que está copiado: por isso a limpeza leva também o que a pessoa copiar nesse tempo, e a tela diz isso.
 */
public class Copiada extends JobService {
    private static final int TAREFA = 7;
    /** Tempos que dá para escolher, em minutos. O primeiro é o de fábrica. */
    static final int[] TEMPOS = {1, 2, 5, 10, 30};
    static String tempo(int m) { return m == 1 ? "1 minuto" : m + " minutos"; }
    static int minutos(Context c) {
        int m = c.getSharedPreferences("copiada", Context.MODE_PRIVATE).getInt("minutos", TEMPOS[0]);
        for (int t : TEMPOS) if (t == m) return m;
        return TEMPOS[0];
    }
    static void escolher(Context c, int m) { c.getSharedPreferences("copiada", Context.MODE_PRIVATE).edit().putInt("minutos", m).apply(); }
    static String aviso(Context c) { return "Copiada. Em " + tempo(minutos(c)) + ", mais ou menos, a área de transferência é esvaziada, com o que estiver nela."; }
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
        long espera = minutos(app) * 60_000L;
        if (limpeza != null) H.removeCallbacks(limpeza);
        H.postDelayed(limpeza = () -> limpar(app), espera);
        // se o Android congelar ou fechar o app, a tarefa faz a limpeza
        ((JobScheduler) app.getSystemService(JOB_SCHEDULER_SERVICE)).schedule(new JobInfo.Builder(TAREFA, new ComponentName(app, Copiada.class)).setMinimumLatency(espera).setOverrideDeadline(espera + 15_000).build());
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
