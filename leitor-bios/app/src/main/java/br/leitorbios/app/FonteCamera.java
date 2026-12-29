package br.leitorbios.app;

import android.graphics.Bitmap;
import android.graphics.Matrix;
import android.os.SystemClock;
import android.util.Range;
import android.util.Size;
import android.view.Surface;
import android.view.View;

import androidx.activity.ComponentActivity;
import androidx.camera.core.AspectRatio;
import androidx.camera.core.Camera;
import androidx.camera.core.CameraSelector;
import androidx.camera.core.ExposureState;
import androidx.camera.core.ImageAnalysis;
import androidx.camera.core.ImageProxy;
import androidx.camera.core.Preview;
import androidx.camera.core.resolutionselector.AspectRatioStrategy;
import androidx.camera.core.resolutionselector.ResolutionSelector;
import androidx.camera.core.resolutionselector.ResolutionStrategy;
import androidx.camera.lifecycle.ProcessCameraProvider;
import androidx.camera.view.PreviewView;

import com.google.common.util.concurrent.ListenableFuture;

import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/** Câmera de trás, pelo CameraX. */
final class FonteCamera implements FonteImagem {
    /** Letra da BIOS é miúda: pede perto de 2560 por 1440. Se o aparelho não tiver, serve a mais próxima. */
    private static final Size TAMANHO = new Size(2560, 1440);
    private static final long INTERVALO = 300;

    private final ComponentActivity a;
    private final PreviewView previa;
    private final float brilho;
    private final ExecutorService fila = Executors.newSingleThreadExecutor();
    private ProcessCameraProvider dona;
    private ImageAnalysis analise;
    private boolean ligada;
    private long ultima;

    /** brilho: ajuste de exposição em pontos (negativo escurece). */
    FonteCamera(ComponentActivity a, float brilho) {
        this.a = a; this.brilho = brilho;
        previa = new PreviewView(a);
        previa.setImportantForAccessibility(View.IMPORTANT_FOR_ACCESSIBILITY_NO_HIDE_DESCENDANTS);
        previa.setScaleType(PreviewView.ScaleType.FIT_CENTER);
    }

    @Override public View previa() { return previa; }

    @Override public void ligar(Ouvinte o) {
        ligada = true;
        ListenableFuture<ProcessCameraProvider> f = ProcessCameraProvider.getInstance(a);
        f.addListener(() -> {
            if (!ligada || a.isDestroyed()) return;
            try { dona = f.get(); abrir(o); }
            catch (Exception e) { o.falhou("Não consegui abrir a câmera: " + (e.getMessage() == null ? e.getClass().getSimpleName() : e.getMessage())); }
        }, a.getMainExecutor());
    }

    private void abrir(Ouvinte o) {
        Preview p = new Preview.Builder().build();
        p.setSurfaceProvider(previa.getSurfaceProvider());
        analise = new ImageAnalysis.Builder()
            .setBackpressureStrategy(ImageAnalysis.STRATEGY_KEEP_ONLY_LATEST)
            .setTargetRotation(giroDaTela())
            .setResolutionSelector(new ResolutionSelector.Builder()
                .setAspectRatioStrategy(new AspectRatioStrategy(AspectRatio.RATIO_16_9, AspectRatioStrategy.FALLBACK_RULE_AUTO))
                .setResolutionStrategy(new ResolutionStrategy(TAMANHO, ResolutionStrategy.FALLBACK_RULE_CLOSEST_LOWER_THEN_HIGHER)).build())
            .build();
        analise.setAnalyzer(fila, i -> imagem(i, o));
        dona.unbindAll();
        Camera c = dona.bindToLifecycle(a, CameraSelector.DEFAULT_BACK_CAMERA, p, analise);
        ExposureState e = c.getCameraInfo().getExposureState();
        if (brilho != 0 && e.isExposureCompensationSupported()) {
            Range<Integer> r = e.getExposureCompensationRange();
            double passo = e.getExposureCompensationStep().doubleValue();
            if (passo > 0) c.getCameraControl().setExposureCompensationIndex(r.clamp((int) Math.round(brilho / passo)));
        }
    }

    private int giroDaTela() { return a.getDisplay() == null ? Surface.ROTATION_0 : a.getDisplay().getRotation(); }

    private void imagem(ImageProxy i, Ouvinte o) {
        Bitmap b = null;
        try {
            long t = SystemClock.elapsedRealtime();
            if (t - ultima >= INTERVALO) {
                ultima = t;
                b = i.toBitmap();
                int g = i.getImageInfo().getRotationDegrees();
                if (g != 0) {
                    Matrix m = new Matrix(); m.postRotate(g);
                    b = Bitmap.createBitmap(b, 0, 0, b.getWidth(), b.getHeight(), m, true);
                }
            }
        } catch (RuntimeException e) {
            o.falhou("A câmera mandou uma imagem que não consegui abrir.");
        } finally { i.close(); }
        // o celular pode ter sido deitado para o outro lado, e o Android não avisa a tela nesse caso
        a.runOnUiThread(() -> { if (analise != null && ligada) analise.setTargetRotation(giroDaTela()); });
        if (b != null && ligada) o.imagem(b);
    }

    @Override public void desligar() {
        ligada = false;
        if (analise != null) { analise.clearAnalyzer(); analise = null; }
        if (dona != null) dona.unbindAll();
        fila.shutdown();
    }
}
