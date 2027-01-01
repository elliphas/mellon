package br.tarotacessivel.app;

import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.content.pm.ServiceInfo;
import android.net.ConnectivityManager;
import android.net.Network;
import android.os.Build;
import android.os.IBinder;

import java.util.ArrayList;
import java.util.List;

/** O aviso fixo de Ânima na hora: uma ligação parada por caixa (Escuta), à espera de novidade. Quem aplica é NaHora. */
public class NaHoraServico extends Service implements Escuta.Ouvinte {
    private static NaHoraServico vivo;
    private final List<Escuta> escutas = new ArrayList<>();
    private ConnectivityManager.NetworkCallback rede;
    private Network qual;

    static boolean esperando() {
        NaHoraServico s = vivo;
        if (s == null) return false;
        synchronized (s.escutas) { for (Escuta e : s.escutas) if (!e.ligada) return false; return !s.escutas.isEmpty(); }
    }
    /** O trabalho de 15 minutos confere se as ligações ainda vivem: com o celular dormindo, elas caem sem avisar. */
    static void conferir() { NaHoraServico s = vivo; if (s != null) synchronized (s.escutas) { for (Escuta e : s.escutas) e.cutucar(false); } }

    @Override public IBinder onBind(Intent i) { return null; }

    @Override public int onStartCommand(Intent i, int flags, int id) {
        try {
            if (Build.VERSION.SDK_INT >= 34) startForeground(NaHora.ID_FIXO, NaHora.fixo(this), ServiceInfo.FOREGROUND_SERVICE_TYPE_SPECIAL_USE);
            else startForeground(NaHora.ID_FIXO, NaHora.fixo(this));
        } catch (Exception e) { stopSelf(); return START_NOT_STICKY; } // o sistema não deixou: fica o trabalho de 15 minutos
        if (!NaHora.ligada(this)) { stopSelf(); return START_NOT_STICKY; }
        vivo = this;
        escutar();
        return START_STICKY;
    }

    private void escutar() {
        List<String[]> caixas = NaHora.caixas(this);
        synchronized (escutas) {
            StringBuilder quer = new StringBuilder(), tem = new StringBuilder();
            for (String[] c : caixas) quer.append(String.join(" ", c)).append('\n');
            tem.append(assinatura);
            if (!quer.toString().equals(tem.toString())) {
                for (Escuta e : escutas) e.fechar();
                escutas.clear();
                assinatura = quer.toString();
                for (String[] c : caixas) { Escuta e = new Escuta(c[0], c[1], c[2], this); escutas.add(e); e.start(); }
            }
        }
        if (rede == null) try {
            rede = new ConnectivityManager.NetworkCallback() {
                @Override public void onAvailable(Network n) {
                    boolean trocou = qual != null && !qual.equals(n);
                    qual = n;
                    synchronized (escutas) { for (Escuta e : escutas) e.cutucar(trocou); }
                }
            };
            ((ConnectivityManager) getSystemService(Context.CONNECTIVITY_SERVICE)).registerDefaultNetworkCallback(rede);
        } catch (Exception e) { rede = null; }
    }
    private String assinatura = "";

    @Override public void novidade(String nome, long n) { NaHora.novidade(getApplicationContext(), nome, n); }
    @Override public void mudou() { NaHora.mudou(); }

    @Override public void onDestroy() {
        if (vivo == this) vivo = null;
        synchronized (escutas) { for (Escuta e : escutas) e.fechar(); escutas.clear(); }
        if (rede != null) try { ((ConnectivityManager) getSystemService(Context.CONNECTIVITY_SERVICE)).unregisterNetworkCallback(rede); } catch (Exception e) { /* nada */ }
        NaHora.mudou();
        super.onDestroy();
    }
}
