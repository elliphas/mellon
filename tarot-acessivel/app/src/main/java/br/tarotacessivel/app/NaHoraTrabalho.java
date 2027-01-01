package br.tarotacessivel.app;

import android.app.job.JobParameters;
import android.app.job.JobService;
import android.content.Context;
import android.os.Handler;
import android.os.Looper;

/** De 15 em 15 minutos, mais ou menos: a reserva do Ânima na hora, para quando a ligação parada cai ou o sistema fecha o serviço. */
public class NaHoraTrabalho extends JobService {
    private volatile boolean parou;

    @Override public boolean onStartJob(JobParameters p) {
        Context c = getApplicationContext();
        if (!NaHora.ligada(c)) return false;
        NaHora.arrumar(c); // põe o serviço de pé, se o sistema deixar
        NaHoraServico.conferir();
        new Thread(() -> {
            boolean precisa = NaHora.conferir(c);
            new Handler(Looper.getMainLooper()).post(() -> {
                if (parou) return;
                if (precisa) NaHora.rodar(c, () -> { if (!parou) jobFinished(p, false); }); else jobFinished(p, false);
            });
        }).start();
        return true;
    }

    @Override public boolean onStopJob(JobParameters p) { parou = true; return false; }
}
