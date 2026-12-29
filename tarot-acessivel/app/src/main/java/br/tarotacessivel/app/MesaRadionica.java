package br.tarotacessivel.app;

import android.content.Context;
import android.hardware.Sensor;
import android.hardware.SensorEvent;
import android.hardware.SensorEventListener;
import android.hardware.SensorManager;
import android.os.Handler;
import android.os.HandlerThread;
import android.webkit.JavascriptInterface;

import androidx.lifecycle.Lifecycle;
import androidx.lifecycle.LifecycleEventObserver;

import java.io.File;
import java.nio.charset.StandardCharsets;

/**
 * Mesa radiônica (EXPERIMENTAL): fluxo contínuo do giroscópio e do acelerômetro para a página (window.AndroidMesaRad).
 * Aqui só se lê; filtro, calibração e classificação ficam em web/mesa-rad-sensor.js. Para tirar: ver web/mesa-rad.js.
 * Chamadas para a página:
 *   window.mesaRadLeituras([[t,gx,gy,gz,ax,ay,az],...])  a cada 50 ms ou mais; t em ms, g em rad/s, a em m/s²
 *   window.mesaRadDedo(...), window.mesaRadDedoSaiu(...) do dedo na tela: ver AreaDedo.java
 *   window.mesaRadParou()                                o app voltou para a frente e a leitura tinha sido cortada
 */
class MesaRadionica implements SensorEventListener {
    /** 100 leituras por segundo: sobra para o tremor (até 12 Hz) e não pede permissão especial (só acima de 200). */
    private static final int INTERVALO_US = 10000;
    private static final long LOTE_NS = 50_000_000L;

    private final MainActivity tela;
    private final SensorManager sm;
    private final Sensor giro, acel;
    private HandlerThread fio;
    private boolean cortada = false;
    /** Caminho D, o dedo na tela. Só na thread da interface. */
    private final AreaDedo dedo;
    private final MesaArquivos mesas;
    // só o fio do sensor mexe daqui para baixo, depois de ligado
    private final float[] a = new float[3];
    private boolean temA;
    private long inicio, ultimoLote;
    private final StringBuilder lote = new StringBuilder();

    MesaRadionica(MainActivity tela) {
        this.tela = tela;
        dedo = new AreaDedo(tela);
        mesas = new MesaArquivos(tela);
        sm = (SensorManager) tela.getSystemService(Context.SENSOR_SERVICE);
        giro = sm == null ? null : sm.getDefaultSensor(Sensor.TYPE_GYROSCOPE);
        acel = sm == null ? null : sm.getDefaultSensor(Sensor.TYPE_ACCELEROMETER);
        // o app saiu da frente: solta o sensor sozinho, sem precisar de nada na MainActivity
        tela.getLifecycle().addObserver((LifecycleEventObserver) (dono, ev) -> {
            if (ev == Lifecycle.Event.ON_PAUSE) { if (parar() | dedo.aberta()) cortada = true; dedo.fechar(null); }
            else if (ev == Lifecycle.Event.ON_RESUME && cortada) { cortada = false; tela.js("window.mesaRadParou && window.mesaRadParou()"); }
            else if (ev == Lifecycle.Event.ON_DESTROY) { parar(); dedo.fechar(null); }
        });
    }

    /** "" quando os dois sensores existem; senão, "giroscopio", "acelerometro" ou "nenhum". */
    @JavascriptInterface public String falta() {
        if (giro == null && acel == null) return "nenhum";
        return giro == null ? "giroscopio" : acel == null ? "acelerometro" : "";
    }

    /** "" se ligou; "recusado" se o Android não deixou; ou o que falta() diz. */
    @JavascriptInterface public synchronized String ligar() {
        String f = falta();
        if (!f.isEmpty()) return f;
        parar();
        temA = false; inicio = 0; ultimoLote = 0; lote.setLength(0);
        fio = new HandlerThread("mesa-rad");
        fio.start();
        Handler h = new Handler(fio.getLooper());
        try {
            if (sm.registerListener(this, acel, INTERVALO_US, h) && sm.registerListener(this, giro, INTERVALO_US, h)) {
                telaAcesa(true);
                return "";
            }
        } catch (RuntimeException e) { /* sensor bloqueado pelo aparelho */ }
        parar();
        return "recusado";
    }

    @JavascriptInterface public void desligar() { parar(); }

    // ---------- Caminho D: o dedo na tela (AreaDedo.java) ----------
    /** Abre a área. O limite, em ms, fecha sozinho, mesmo que a página trave. */
    @JavascriptInterface public String dedoAbrir(int limiteMs) { tela.runOnUiThread(() -> dedo.abrir(limiteMs)); return ""; }
    @JavascriptInterface public void dedoFechar() { tela.runOnUiThread(() -> dedo.fechar(null)); }
    /** Com a área aberta, a página fica fora do alcance do leitor de tela: a fala sai por ela. */
    @JavascriptInterface public void dedoDizer(String texto, boolean urgente) { tela.runOnUiThread(() -> dedo.dizer(texto, urgente)); }

    /** Devolve se estava ligado. */
    private synchronized boolean parar() {
        if (fio == null) return false;
        sm.unregisterListener(this);
        fio.quitSafely();
        try { fio.join(200); } catch (InterruptedException e) { Thread.currentThread().interrupt(); } // a próxima leitura começa limpa
        fio = null;
        telaAcesa(false);
        return true;
    }

    private void telaAcesa(boolean sim) { tela.runOnUiThread(() -> { if (tela.web != null) tela.web.setKeepScreenOn(sim); }); }

    @Override
    public void onSensorChanged(SensorEvent e) {
        float x = e.values[0], y = e.values[1], z = e.values[2];
        if (Float.isNaN(x + y + z) || Float.isInfinite(x + y + z)) return;
        if (e.sensor.getType() == Sensor.TYPE_ACCELEROMETER) { a[0] = x; a[1] = y; a[2] = z; temA = true; return; }
        if (!temA) return; // cada leitura sai no passo do giroscópio, com o último acelerômetro
        if (inicio == 0) { inicio = e.timestamp; ultimoLote = e.timestamp; }
        lote.append(lote.length() == 0 ? '[' : ',').append('[').append((e.timestamp - inicio) / 1000 / 1000.0);
        for (float v : new float[]{x, y, z, a[0], a[1], a[2]}) lote.append(',').append(Math.round(v * 1e5) / 1e5);
        lote.append(']');
        if (e.timestamp - ultimoLote < LOTE_NS) return;
        ultimoLote = e.timestamp;
        String j = lote.append(']').toString();
        lote.setLength(0);
        tela.js("window.mesaRadLeituras && window.mesaRadLeituras(" + j + ")");
    }

    @Override
    public void onAccuracyChanged(Sensor s, int precisao) { }

    /** Emissão em andamento: a tela não apaga sozinha. */
    @JavascriptInterface public void acesa(boolean sim) { telaAcesa(sim); }

    // ---------- As mesas (MesaArquivos.java) ----------
    @JavascriptInterface public String mesaIds() { return mesas.ids(); }
    @JavascriptInterface public String mesaLer(String id) { return mesas.ler(id); }
    @JavascriptInterface public boolean mesaSalvar(String id, String json) { return mesas.salvar(id, json); }
    @JavascriptInterface public boolean mesaApagar(String id) { return mesas.apagar(id); }
    @JavascriptInterface public boolean mesaDuplicar(String de, String para) { return mesas.duplicar(de, para); }
    @JavascriptInterface public void mesaExportar(String id, String nome, String modo) { mesas.exportar(id, nome, modo); }
    @JavascriptInterface public String imagemLer(String id, String nome) { return mesas.imagemLer(id, nome); }
    @JavascriptInterface public boolean imagemGuardar(String id, String nome, String b64) { return mesas.imagemGuardar(id, nome, b64); }
    @JavascriptInterface public boolean imagemApagar(String id, String nome) { return mesas.imagemApagar(id, nome); }

    // ---------- Ajustes, testes e atendimentos guardados: um arquivo fora da cópia de segurança (a do app e a do Android) ----------

    private File arquivo() { return new File(tela.getNoBackupFilesDir(), "mesa-rad.json"); }

    @JavascriptInterface public synchronized String ler() {
        try (java.io.FileInputStream in = new java.io.FileInputStream(arquivo())) {
            java.io.ByteArrayOutputStream o = new java.io.ByteArrayOutputStream();
            byte[] b = new byte[8192];
            for (int n; (n = in.read(b)) > 0; ) o.write(b, 0, n);
            return new String(o.toByteArray(), StandardCharsets.UTF_8);
        } catch (Exception e) { return ""; }
    }

    @JavascriptInterface public synchronized boolean guardar(String json) {
        File novo = new File(arquivo().getPath() + ".novo");
        try (java.io.FileOutputStream o = new java.io.FileOutputStream(novo)) {
            o.write(json.getBytes(StandardCharsets.UTF_8));
        } catch (Exception e) { return false; }
        return novo.renameTo(arquivo());
    }
}
