package br.leitorbios.app;

import android.graphics.Bitmap;
import android.view.View;

/**
 * De onde vem a imagem do monitor. Hoje só a câmera (FonteCamera). Uma placa de captura HDMI por USB (UVC)
 * entra como outra classe destas, sem mexer na leitura: imagem reta, sem perspectiva, no mesmo ouvinte.
 */
interface FonteImagem {
    interface Ouvinte {
        /** Imagem em pé. Chega fora da linha principal; a próxima só vem depois que este método volta. */
        void imagem(Bitmap b);
        /** Motivo pronto para falar. */
        void falhou(String motivo);
    }
    void ligar(Ouvinte o);
    void desligar();
    /** Imagem ao vivo para quem enxerga, ou null. */
    View previa();
}
