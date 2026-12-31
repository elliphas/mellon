package br.caixameninas.app;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.job.JobInfo;
import android.app.job.JobParameters;
import android.app.job.JobScheduler;
import android.app.job.JobService;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;

import org.json.JSONArray;
import org.json.JSONObject;

import java.util.HashSet;
import java.util.Set;

/** Olha a caixa de tempos em tempos e avisa só do que espera a pessoa; se pedirem, confere também os servidores e as compilações, e gera o resumo e o histórico na hora marcada (Entregas). O aviso não traz o texto de nada. */
public class Vigia extends JobService {
    private static final int TAREFA = 1, AVISO = 1;

    static void agendar(Context c) {
        JobScheduler js = (JobScheduler) c.getSystemService(JOB_SCHEDULER_SERVICE);
        SharedPreferences p = Rede.pref(c);
        if (!p.getBoolean("vigia", false) && !p.getBoolean("vigiaRecado", false) && !p.getBoolean("vigiaServidor", false) && !p.getBoolean("vigiaFalha", false) && !Entregas.ligada(c)) { js.cancel(TAREFA); return; }
        if (js.getPendingJob(TAREFA) != null) return;
        js.schedule(new JobInfo.Builder(TAREFA, new ComponentName(c, Vigia.class)).setPeriodic(15 * 60000L).setRequiredNetworkType(JobInfo.NETWORK_TYPE_ANY).setPersisted(true).build());
    }

    @Override public boolean onStartJob(JobParameters par) {
        new Thread(() -> {
            SharedPreferences p = Rede.pref(this);
            if (p.getBoolean("vigia", false) || p.getBoolean("vigiaRecado", false)) try { olhar(this, Rede.pedir(this, "GET", "/estado", null)); } catch (Exception e) { /* sem rede: tenta na próxima */ }
            if (p.getBoolean("vigiaServidor", false)) try { Servidores.vigiar(this); } catch (Exception e) { /* tenta na próxima */ }
            if (p.getBoolean("vigiaFalha", false)) try { Compilacoes.vigiar(this); } catch (Exception e) { /* tenta na próxima */ }
            if (Entregas.ligada(this)) Entregas.vigiar(this);
            jobFinished(par, false);
        }).start();
        return true;
    }
    @Override public boolean onStopJob(JobParameters par) { return false; }

    /** Uma marca por decisão; muda quando respondem uma pergunta, para avisar de novo. */
    private static Set<String> marcas(JSONObject e) {
        Set<String> s = new HashSet<>();
        JSONArray l = e.optJSONArray("esperando");
        for (int i = 0; l != null && i < l.length(); i++) {
            JSONObject c = l.optJSONObject(i);
            boolean pergunta = "pergunta".equals(c.optString("estado"));
            if (!pergunta || c.optBoolean("respondida")) s.add(c.optString("id") + (pergunta ? "r" : ""));
        }
        return s;
    }

    /** A pessoa viu a tela: o que está lá não precisa mais de aviso. */
    static void viu(Context c, JSONObject e) {
        Rede.pref(c).edit().putStringSet("avisados", marcas(e)).putInt("avisadosRecado", e.optInt("para_mim")).apply();
        ((NotificationManager) c.getSystemService(NOTIFICATION_SERVICE)).cancel(AVISO);
    }

    private static void olhar(Context c, JSONObject e) {
        JSONObject pausa = e.optJSONObject("pausa");
        if (e.optLong("silencio") > 0 || (pausa != null && pausa.optBoolean("tudo"))) return; // não marca: avisa quando acabar
        SharedPreferences p = Rede.pref(c);
        Set<String> agora = marcas(e), antes = p.getStringSet("avisados", new HashSet<>());
        int recados = e.optInt("para_mim");
        boolean decisao = p.getBoolean("vigia", false) && !antes.containsAll(agora), recado = p.getBoolean("vigiaRecado", false) && recados > p.getInt("avisadosRecado", 0);
        p.edit().putStringSet("avisados", agora).putInt("avisadosRecado", recados).apply();
        if (!decisao && !recado) return;
        NotificationManager nm = (NotificationManager) c.getSystemService(NOTIFICATION_SERVICE);
        nm.createNotificationChannel(new NotificationChannel("espera", "Esperando você", NotificationManager.IMPORTANCE_HIGH));
        int n = agora.size();
        String t = decisao ? (n == 1 ? "1 decisão espera você." : n + " decisões esperam você.") : (recados == 1 ? "1 recado para você." : recados + " recados para você.");
        Intent i = new Intent(c, MainActivity.class).putExtra("tela", decisao ? "esperando" : "recados").addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        nm.notify(AVISO, new Notification.Builder(c, "espera").setSmallIcon(R.drawable.ic_caixa).setContentTitle(c.getString(R.string.app_name)).setContentText(t).setAutoCancel(true)
                .setContentIntent(PendingIntent.getActivity(c, 2, i, PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT)).build());
    }
}
