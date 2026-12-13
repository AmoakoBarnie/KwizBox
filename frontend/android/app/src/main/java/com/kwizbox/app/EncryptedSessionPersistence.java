package com.kwizbox.app;

import android.content.Context;
import android.os.Build;
import android.security.keystore.KeyGenParameterSpec;
import android.security.keystore.KeyProperties;
import android.util.AtomicFile;
import androidx.annotation.RequiresApi;
import java.io.DataInputStream;
import java.io.DataOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.nio.charset.StandardCharsets;
import java.security.KeyStore;
import java.util.Arrays;
import javax.crypto.Cipher;
import javax.crypto.KeyGenerator;
import javax.crypto.SecretKey;
import javax.crypto.spec.GCMParameterSpec;

/** API 23+ encrypted, backup-excluded session storage; API 22 is memory-only. */
final class EncryptedSessionPersistence implements SessionCookies.Persistence {
    private static final String KEY_ALIAS = "kwizbox.native.session.v1";
    private static final int FORMAT_VERSION = 1;
    private final AtomicFile file;
    private final byte[] associatedData;

    EncryptedSessionPersistence(Context context, String origin) {
        file = new AtomicFile(new File(context.getNoBackupFilesDir(), "native-session-v1.enc"));
        associatedData = ("KwizBox session v1|" + origin).getBytes(StandardCharsets.UTF_8);
    }

    @Override public String read() throws Exception {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.M) {
            file.delete();
            return null;
        }
        if (!file.getBaseFile().exists()) return null;
        try (FileInputStream stream = file.openRead(); DataInputStream input = new DataInputStream(stream)) {
            if (input.readInt() != FORMAT_VERSION) throw new IllegalStateException("Invalid session format");
            int ivLength = input.readInt();
            if (ivLength != 12) throw new IllegalStateException("Invalid session nonce");
            byte[] iv = new byte[ivLength];
            input.readFully(iv);
            int length = input.readInt();
            if (length < 16 || length > 16384) throw new IllegalStateException("Invalid session length");
            byte[] encrypted = new byte[length];
            input.readFully(encrypted);
            if (input.read() != -1) throw new IllegalStateException("Invalid session trailing bytes");
            return Api23.decrypt(encrypted, iv, associatedData);
        }
    }

    @Override public void write(String cookie) throws Exception {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.M) return;
        Api23.write(file, cookie, associatedData);
    }

    @Override public void clear() throws Exception {
        file.delete();
        // Also invalidate any ciphertext left by a failed deletion or old atomic-write backup.
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
            try {
                Api23.deleteKey();
            } catch (Exception ex) {
                File base = file.getBaseFile();
                if (base.exists() || new File(base.getPath() + ".bak").exists()
                    || new File(base.getPath() + ".new").exists()) throw ex;
                // No ciphertext remains, so an unavailable Keystore cannot restore an old session.
            }
        }
    }

    /** Isolate API 23 classes so the minimum-supported API 22 never resolves them. */
    @RequiresApi(Build.VERSION_CODES.M)
    private static final class Api23 {
        private static KeyStore keyStore() throws Exception {
            KeyStore store = KeyStore.getInstance("AndroidKeyStore");
            store.load(null);
            return store;
        }

        private static SecretKey key(boolean create) throws Exception {
            KeyStore store = keyStore();
            if (store.containsAlias(KEY_ALIAS)) return (SecretKey) store.getKey(KEY_ALIAS, null);
            if (!create) throw new IllegalStateException("Session key unavailable");
            KeyGenerator generator = KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, "AndroidKeyStore");
            generator.init(new KeyGenParameterSpec.Builder(
                KEY_ALIAS, KeyProperties.PURPOSE_ENCRYPT | KeyProperties.PURPOSE_DECRYPT
            ).setBlockModes(KeyProperties.BLOCK_MODE_GCM)
                .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
                .setRandomizedEncryptionRequired(true)
                .setKeySize(256)
                .build());
            return generator.generateKey();
        }

        static String decrypt(byte[] encrypted, byte[] iv, byte[] aad) throws Exception {
            Cipher cipher = Cipher.getInstance("AES/GCM/NoPadding");
            cipher.init(Cipher.DECRYPT_MODE, key(false), new GCMParameterSpec(128, iv));
            cipher.updateAAD(aad);
            byte[] clear = cipher.doFinal(encrypted);
            try { return new String(clear, StandardCharsets.UTF_8); }
            finally { Arrays.fill(clear, (byte) 0); }
        }

        static void write(AtomicFile file, String cookie, byte[] aad) throws Exception {
            // A failed atomic write must never make a previous identity decryptable again.
            // Losing a write requires a fresh sign-in; retaining an older identity is worse.
            deleteKey();
            Cipher cipher = Cipher.getInstance("AES/GCM/NoPadding");
            cipher.init(Cipher.ENCRYPT_MODE, key(true));
            cipher.updateAAD(aad);
            byte[] clear = cookie.getBytes(StandardCharsets.UTF_8);
            byte[] encrypted;
            try { encrypted = cipher.doFinal(clear); }
            finally { Arrays.fill(clear, (byte) 0); }
            byte[] iv = cipher.getIV();
            if (iv.length != 12) throw new IllegalStateException("Unexpected session nonce length");
            FileOutputStream stream = null;
            try {
                stream = file.startWrite();
                DataOutputStream output = new DataOutputStream(stream);
                output.writeInt(FORMAT_VERSION);
                output.writeInt(iv.length);
                output.write(iv);
                output.writeInt(encrypted.length);
                output.write(encrypted);
                output.flush();
                file.finishWrite(stream);
            } catch (Exception ex) {
                if (stream != null) file.failWrite(stream);
                throw ex;
            }
        }

        static void deleteKey() throws Exception {
            KeyStore store = keyStore();
            if (store.containsAlias(KEY_ALIAS)) store.deleteEntry(KEY_ALIAS);
        }
    }
}
