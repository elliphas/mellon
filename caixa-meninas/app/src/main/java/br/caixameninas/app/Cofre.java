package br.caixameninas.app;

import android.content.Context;
import android.content.SharedPreferences;
import android.security.keystore.KeyGenParameterSpec;
import android.security.keystore.KeyProperties;
import android.util.Base64;

import java.security.KeyStore;
import java.security.MessageDigest;
import java.security.SecureRandom;

import javax.crypto.Cipher;
import javax.crypto.KeyGenerator;
import javax.crypto.SecretKey;
import javax.crypto.spec.GCMParameterSpec;

/** A chave de quem é dono: sorteada aqui, cifrada com uma chave do Android Keystore. Para fora só vai o resumo SHA-256. */
class Cofre {
    private static final String APELIDO = "caixa-dono";

    private static SharedPreferences pref(Context c) { return c.getSharedPreferences("cofre", Context.MODE_PRIVATE); }

    private static SecretKey doAparelho() throws Exception {
        KeyStore ks = KeyStore.getInstance("AndroidKeyStore");
        ks.load(null);
        SecretKey k = (SecretKey) ks.getKey(APELIDO, null);
        if (k != null) return k;
        KeyGenerator g = KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, "AndroidKeyStore");
        g.init(new KeyGenParameterSpec.Builder(APELIDO, KeyProperties.PURPOSE_ENCRYPT | KeyProperties.PURPOSE_DECRYPT)
                .setBlockModes(KeyProperties.BLOCK_MODE_GCM).setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE).setKeySize(256).build());
        return g.generateKey();
    }

    static String sortear(String quem) {
        byte[] b = new byte[32];
        new SecureRandom().nextBytes(b);
        return quem + "_" + hex(b);
    }

    static String resumo(String t) throws Exception { return hex(MessageDigest.getInstance("SHA-256").digest(t.getBytes("UTF-8"))); }

    private static String hex(byte[] b) {
        StringBuilder s = new StringBuilder();
        for (byte x : b) s.append(String.format("%02x", x & 0xff));
        return s.toString();
    }

    /** Lê a chave; na primeira vez, cria. Se a guardada não abrir, não troca sozinho: a pessoa perderia o acesso sem saber. */
    static synchronized String dono(Context c) throws Exception {
        String v = pref(c).getString("dono", "");
        if (v.isEmpty()) return trocar(c);
        try {
            String[] p = v.split(":");
            Cipher x = Cipher.getInstance("AES/GCM/NoPadding");
            x.init(Cipher.DECRYPT_MODE, doAparelho(), new GCMParameterSpec(128, Base64.decode(p[0], Base64.NO_WRAP)));
            return new String(x.doFinal(Base64.decode(p[1], Base64.NO_WRAP)), "UTF-8");
        } catch (Exception e) {
            throw new Exception("A sua chave guardada neste aparelho não abre mais. Em Mais, Servidor, crie outra.");
        }
    }

    static synchronized String trocar(Context c) throws Exception {
        String nova = sortear("dono");
        Cipher x = Cipher.getInstance("AES/GCM/NoPadding");
        x.init(Cipher.ENCRYPT_MODE, doAparelho());
        String v = Base64.encodeToString(x.getIV(), Base64.NO_WRAP) + ":" + Base64.encodeToString(x.doFinal(nova.getBytes("UTF-8")), Base64.NO_WRAP);
        if (!pref(c).edit().putString("dono", v).commit()) throw new Exception("Não consegui guardar a chave neste aparelho.");
        return nova;
    }
}
