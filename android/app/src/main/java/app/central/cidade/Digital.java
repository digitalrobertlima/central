package app.central.cidade;

import android.app.Activity;
import android.hardware.biometrics.BiometricManager;
import android.hardware.biometrics.BiometricPrompt;
import android.os.Build;
import android.os.CancellationSignal;
import android.security.keystore.KeyGenParameterSpec;
import android.security.keystore.KeyPermanentlyInvalidatedException;
import android.security.keystore.KeyProperties;
import android.security.keystore.StrongBoxUnavailableException;
import android.util.Base64;

import org.json.JSONObject;

import java.nio.charset.StandardCharsets;
import java.security.KeyStore;

import javax.crypto.Cipher;
import javax.crypto.KeyGenerator;
import javax.crypto.SecretKey;
import javax.crypto.spec.GCMParameterSpec;

/** A chave que tranca as 12 palavras nasce e fica no chip do celular. Ela só funciona depois da digital, do rosto ou do bloqueio de tela. */
final class Digital {
    interface Fim { void pronto(JSONObject r); }

    private interface Passo { JSONObject faz(Cipher c) throws Exception; }

    private static final String NOME = "central_palavras_v1";
    private final Activity tela;

    Digital(Activity tela) { this.tela = tela; }

    private static int aceitos() { return BiometricManager.Authenticators.BIOMETRIC_STRONG | BiometricManager.Authenticators.DEVICE_CREDENTIAL; }

    boolean tem() {
        if (Build.VERSION.SDK_INT < 29) return false;
        BiometricManager b = tela.getSystemService(BiometricManager.class);
        if (b == null) return false;
        return (Build.VERSION.SDK_INT >= 30 ? b.canAuthenticate(aceitos()) : b.canAuthenticate()) == BiometricManager.BIOMETRIC_SUCCESS;
    }

    private static KeyStore cofre() throws Exception { KeyStore k = KeyStore.getInstance("AndroidKeyStore"); k.load(null); return k; }

    boolean temChave() { try { return cofre().containsAlias(NOME); } catch (Exception e) { return false; } }

    void esquecer() { try { cofre().deleteEntry(NOME); } catch (Exception ignored) { } }

    private static SecretKey criar(boolean chipSeparado) throws Exception {
        KeyGenParameterSpec.Builder b = new KeyGenParameterSpec.Builder(NOME, KeyProperties.PURPOSE_ENCRYPT | KeyProperties.PURPOSE_DECRYPT)
                .setBlockModes(KeyProperties.BLOCK_MODE_GCM).setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
                .setKeySize(256).setUserAuthenticationRequired(true).setInvalidatedByBiometricEnrollment(true);
        if (Build.VERSION.SDK_INT >= 30) b.setUserAuthenticationParameters(0, KeyProperties.AUTH_BIOMETRIC_STRONG | KeyProperties.AUTH_DEVICE_CREDENTIAL);
        if (Build.VERSION.SDK_INT >= 28) b.setIsStrongBoxBacked(chipSeparado);
        KeyGenerator g = KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, "AndroidKeyStore");
        g.init(b.build());
        return g.generateKey();
    }

    private static JSONObject erro(String t) { JSONObject o = new JSONObject(); try { o.put("erro", t); } catch (Exception ignored) { } return o; }

    void trancar(String texto, Fim fim) {
        tela.runOnUiThread(() -> {
            Cipher c;
            try {
                esquecer(); // cada vez, uma chave nova
                SecretKey k;
                try { k = criar(true); } catch (StrongBoxUnavailableException e) { k = criar(false); }
                c = Cipher.getInstance("AES/GCM/NoPadding");
                c.init(Cipher.ENCRYPT_MODE, k);
            } catch (Exception e) { fim.pronto(erro("Este celular não conseguiu criar a chave. Use uma senha.")); return; }
            perguntar("Trancar a Central", c, x -> {
                byte[] d = x.doFinal(texto.getBytes(StandardCharsets.UTF_8));
                return new JSONObject().put("ct", Base64.encodeToString(d, Base64.NO_WRAP)).put("iv", Base64.encodeToString(x.getIV(), Base64.NO_WRAP));
            }, fim);
        });
    }

    void abrir(String ct, String iv, Fim fim) {
        tela.runOnUiThread(() -> {
            Cipher c;
            try {
                SecretKey k = (SecretKey) cofre().getKey(NOME, null);
                if (k == null) { fim.pronto(erro("A chave não está mais neste celular. Use as 12 palavras.")); return; }
                c = Cipher.getInstance("AES/GCM/NoPadding");
                c.init(Cipher.DECRYPT_MODE, k, new GCMParameterSpec(128, Base64.decode(iv, Base64.NO_WRAP)));
            } catch (KeyPermanentlyInvalidatedException e) {
                fim.pronto(erro("O bloqueio deste celular mudou. Use as 12 palavras.")); return;
            } catch (Exception e) { fim.pronto(erro("Não abriu. Use as 12 palavras.")); return; }
            perguntar("Abrir a Central", c, x -> new JSONObject().put("texto", new String(x.doFinal(Base64.decode(ct, Base64.NO_WRAP)), StandardCharsets.UTF_8)), fim);
        });
    }

    private void perguntar(String titulo, Cipher c, Passo passo, Fim fim) {
        if (Build.VERSION.SDK_INT < 29) { fim.pronto(erro("Este Android não tem suporte. Use uma senha.")); return; }
        BiometricPrompt.Builder b = new BiometricPrompt.Builder(tela).setTitle(titulo).setConfirmationRequired(false);
        if (Build.VERSION.SDK_INT >= 30) b.setAllowedAuthenticators(aceitos());
        else b.setNegativeButton("Cancelar", tela.getMainExecutor(), (d, w) -> fim.pronto(erro("Cancelado.")));
        b.build().authenticate(new BiometricPrompt.CryptoObject(c), new CancellationSignal(), tela.getMainExecutor(), new BiometricPrompt.AuthenticationCallback() {
            @Override public void onAuthenticationSucceeded(BiometricPrompt.AuthenticationResult r) {
                try { fim.pronto(passo.faz(r.getCryptoObject().getCipher())); } catch (Exception e) { fim.pronto(erro("Não abriu. Use as 12 palavras.")); }
            }
            @Override public void onAuthenticationError(int codigo, CharSequence t) { fim.pronto(erro(t == null ? "Cancelado." : t.toString())); }
        });
    }
}
