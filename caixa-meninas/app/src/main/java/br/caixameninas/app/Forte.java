package br.caixameninas.app;

import android.app.Activity;
import android.app.KeyguardManager;
import android.content.Context;
import android.hardware.biometrics.BiometricManager;
import android.hardware.biometrics.BiometricPrompt;
import android.os.Build;
import android.os.CancellationSignal;
import android.security.keystore.KeyGenParameterSpec;
import android.security.keystore.KeyPermanentlyInvalidatedException;
import android.security.keystore.KeyProperties;

import java.security.KeyStore;
import java.security.UnrecoverableKeyException;
import java.util.Arrays;

import javax.crypto.Cipher;
import javax.crypto.KeyGenerator;
import javax.crypto.SecretKey;
import javax.crypto.spec.GCMParameterSpec;

/**
 * A chave do Android que só trabalha depois da biometria forte: uma digital por uso, sem prazo e sem PIN. Cadastrar outra digital no celular a invalida, de propósito.
 * Serve a Minhas senhas (Senhas.java) e à chave da Cloudflare (Nuvem.java), cada uma com o seu apelido.
 */
final class Forte {
    /** O Android invalidou ou perdeu a chave: o que ela fechava não abre mais neste celular. */
    static final class Perdida extends Exception { }
    interface ComCifra { void usar(Cipher c) throws Exception; }
    /** Motivo vazio: a pessoa desistiu. */
    interface Negado { void motivo(String m); }
    private Forte() { }

    /** Por que a digital não serve agora, ou vazio. */
    static String impede(Context c) {
        if (Build.VERSION.SDK_INT < 28) return "Isto precisa do Android 9 ou mais novo.";
        KeyguardManager km = (KeyguardManager) c.getSystemService(Context.KEYGUARD_SERVICE);
        String falta = "Cadastre a sua digital nos ajustes do Android. Aqui só se entra com ela, e não com o PIN.";
        if (km == null || !km.isDeviceSecure()) return falta;
        if (Build.VERSION.SDK_INT < 29) return "";
        BiometricManager m = c.getSystemService(BiometricManager.class);
        int r = Build.VERSION.SDK_INT >= 30 ? m.canAuthenticate(BiometricManager.Authenticators.BIOMETRIC_STRONG) : biometria(m);
        return r == BiometricManager.BIOMETRIC_SUCCESS ? "" : r == BiometricManager.BIOMETRIC_ERROR_NONE_ENROLLED ? falta : r == BiometricManager.BIOMETRIC_ERROR_NO_HARDWARE ? "Este celular não tem leitor de digital que o Android considere forte." : "O leitor de digital não está respondendo agora. Tente de novo daqui a pouco.";
    }
    @SuppressWarnings("deprecation") private static int biometria(BiometricManager m) { return m.canAuthenticate(); }

    private static KeyStore loja() throws Exception { KeyStore ks = KeyStore.getInstance("AndroidKeyStore"); ks.load(null); return ks; }
    static void esquecer(String apelido) { if (apelido != null) try { loja().deleteEntry(apelido); } catch (Exception e) { /* sobra uma chave que não abre mais nada */ } }

    /** Sorteia a chave deste apelido, por cima da que houver, e devolve a cifra que vai fechar com ela depois da digital. */
    @SuppressWarnings("deprecation")
    static Cipher paraFechar(String apelido) throws Exception {
        loja().deleteEntry(apelido);
        KeyGenerator g = KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, "AndroidKeyStore");
        KeyGenParameterSpec.Builder b = new KeyGenParameterSpec.Builder(apelido, KeyProperties.PURPOSE_ENCRYPT | KeyProperties.PURPOSE_DECRYPT)
                .setBlockModes(KeyProperties.BLOCK_MODE_GCM).setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE).setKeySize(256)
                .setUserAuthenticationRequired(true).setInvalidatedByBiometricEnrollment(true);
        // uma digital por uso, e só biometria forte: sem prazo e sem PIN
        if (Build.VERSION.SDK_INT >= 30) b.setUserAuthenticationParameters(0, KeyProperties.AUTH_BIOMETRIC_STRONG); else b.setUserAuthenticationValidityDurationSeconds(-1);
        g.init(b.build());
        Cipher c = Cipher.getInstance("AES/GCM/NoPadding");
        c.init(Cipher.ENCRYPT_MODE, g.generateKey());
        return c;
    }
    static Cipher paraAbrir(String apelido, byte[] emb) throws Exception {
        try {
            SecretKey k = (SecretKey) loja().getKey(apelido, null);
            if (k == null) throw new Perdida();
            Cipher c = Cipher.getInstance("AES/GCM/NoPadding");
            c.init(Cipher.DECRYPT_MODE, k, new GCMParameterSpec(128, emb, 0, 12));
            return c;
        } catch (KeyPermanentlyInvalidatedException | UnrecoverableKeyException e) { throw new Perdida(); }
    }
    /** O embrulho: iv de 12 bytes e o resto. */
    static byte[] fechar(Cipher c, byte[] claro) throws Exception {
        byte[] iv = c.getIV(), d = c.doFinal(claro), emb = Arrays.copyOf(iv, iv.length + d.length);
        System.arraycopy(d, 0, emb, iv.length, d.length);
        return emb;
    }
    static byte[] abrir(Cipher c, byte[] emb) throws Exception { return c.doFinal(emb, 12, emb.length - 12); }

    /** Pede a digital para esta cifra. Só a cifra que a digital liberou chega em sim. Na linha principal. */
    static void pedir(Activity a, String titulo, String oque, Cipher c, ComCifra sim, Negado nao) {
        if (Build.VERSION.SDK_INT < 28) { nao.motivo(impede(a)); return; }
        BiometricPrompt.Builder b = new BiometricPrompt.Builder(a).setTitle(titulo).setSubtitle(oque).setNegativeButton("Cancelar", a.getMainExecutor(), (d, w) -> nao.motivo(""));
        if (Build.VERSION.SDK_INT >= 30) b.setAllowedAuthenticators(BiometricManager.Authenticators.BIOMETRIC_STRONG);
        b.build().authenticate(new BiometricPrompt.CryptoObject(c), new CancellationSignal(), a.getMainExecutor(), new BiometricPrompt.AuthenticationCallback() {
            @Override public void onAuthenticationSucceeded(BiometricPrompt.AuthenticationResult r) {
                try { if (a.isFinishing()) throw new Exception("A tela fechou antes."); sim.usar(r.getCryptoObject().getCipher()); } catch (Exception e) { nao.motivo(e.getMessage() == null ? "Não deu certo." : e.getMessage()); }
            }
            @Override public void onAuthenticationError(int codigo, CharSequence m) {
                nao.motivo(m == null || codigo == BiometricPrompt.BIOMETRIC_ERROR_USER_CANCELED || codigo == BiometricPrompt.BIOMETRIC_ERROR_CANCELED ? "" : m.toString());
            }
        });
    }
}
