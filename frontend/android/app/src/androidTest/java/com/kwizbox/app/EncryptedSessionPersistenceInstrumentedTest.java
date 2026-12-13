package com.kwizbox.app;

import static org.junit.Assert.*;

import android.content.Context;
import androidx.test.ext.junit.runners.AndroidJUnit4;
import androidx.test.filters.SdkSuppress;
import androidx.test.platform.app.InstrumentationRegistry;
import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.nio.charset.StandardCharsets;
import java.security.KeyStore;
import okhttp3.Cookie;
import org.junit.After;
import org.junit.Before;
import org.junit.Test;
import org.junit.runner.RunWith;

/** Exercises the real AndroidKeyStore and private filesystem, never a live account. */
@RunWith(AndroidJUnit4.class)
@SdkSuppress(minSdkVersion = 23)
public class EncryptedSessionPersistenceInstrumentedTest {
    private static final String ORIGIN = "https://kwizbox-gh.fly.dev";
    private static final String ALIAS = "kwizbox.native.session.v1";
    private Context context;
    private EncryptedSessionPersistence persistence;
    private File ciphertext;

    @Before public void prepare() throws Exception {
        context = InstrumentationRegistry.getInstrumentation().getTargetContext();
        assertEquals("Tests must only clear the separate test app", "com.kwizbox.app.debug", context.getPackageName());
        persistence = new EncryptedSessionPersistence(context, ORIGIN);
        ciphertext = new File(context.getNoBackupFilesDir(), "native-session-v1.enc");
        persistence.clear();
    }

    @After public void cleanup() throws Exception {
        if (persistence != null) persistence.clear();
    }

    private String syntheticCookie(String marker) {
        return new Cookie.Builder().name(TransportPolicy.COOKIE_NAME).value(marker)
            .hostOnlyDomain("kwizbox-gh.fly.dev").path("/").secure().httpOnly()
            .expiresAt(System.currentTimeMillis() + 600000).build().toString();
    }

    private byte[] bytes() throws Exception {
        try (FileInputStream input = new FileInputStream(ciphertext);
             ByteArrayOutputStream output = new ByteArrayOutputStream()) {
            byte[] buffer = new byte[4096];
            int count;
            while ((count = input.read(buffer)) != -1) output.write(buffer, 0, count);
            return output.toByteArray();
        }
    }

    private void replaceBytes(byte[] value) throws Exception {
        try (FileOutputStream output = new FileOutputStream(ciphertext)) { output.write(value); }
    }

    private KeyStore keys() throws Exception {
        KeyStore keys = KeyStore.getInstance("AndroidKeyStore");
        keys.load(null);
        return keys;
    }

    private void assertUnreadable(EncryptedSessionPersistence candidate) throws Exception {
        try {
            candidate.read();
            fail("Invalid or tampered session must not decrypt");
        } catch (Exception expected) {
            // Do not print the cookie, ciphertext or provider diagnostic.
        }
    }

    @Test public void encryptedRoundTripUsesPrivateNonBackupStorage() throws Exception {
        String cookie = syntheticCookie("instrumentation-only-never-a-real-token");
        persistence.write(cookie);
        assertTrue(ciphertext.isFile());
        assertEquals(context.getNoBackupFilesDir().getCanonicalFile(), ciphertext.getParentFile().getCanonicalFile());
        assertFalse(new String(bytes(), StandardCharsets.ISO_8859_1).contains("instrumentation-only"));
        assertTrue(keys().containsAlias(ALIAS));
        assertEquals(cookie, new EncryptedSessionPersistence(context, ORIGIN).read());
    }

    @Test public void anotherOriginCannotDecryptSavedSession() throws Exception {
        persistence.write(syntheticCookie("origin-bound-fixture"));
        assertUnreadable(new EncryptedSessionPersistence(context, "https://untrusted.invalid"));
    }

    @Test public void tamperedCiphertextCannotAuthenticate() throws Exception {
        persistence.write(syntheticCookie("tamper-fixture"));
        byte[] changed = bytes();
        changed[changed.length - 1] ^= 1;
        replaceBytes(changed);
        SessionCookies jar = new SessionCookies(new TransportPolicy(ORIGIN), persistence);
        assertTrue(jar.scope(true, false).loadForRequest(new TransportPolicy(ORIGIN).origin()).isEmpty());
        assertFalse(ciphertext.exists());
        assertFalse(keys().containsAlias(ALIAS));
    }

    @Test public void invalidatedKeyRequiresNewSignIn() throws Exception {
        persistence.write(syntheticCookie("invalidated-key-fixture"));
        keys().deleteEntry(ALIAS);
        SessionCookies jar = new SessionCookies(new TransportPolicy(ORIGIN), persistence);
        assertTrue(jar.scope(true, false).loadForRequest(new TransportPolicy(ORIGIN).origin()).isEmpty());
        assertFalse(ciphertext.exists());
    }

    @Test public void clearRemovesCiphertextAndKey() throws Exception {
        persistence.write(syntheticCookie("logout-fixture"));
        persistence.clear();
        assertFalse(ciphertext.exists());
        assertFalse(keys().containsAlias(ALIAS));
        assertNull(new EncryptedSessionPersistence(context, ORIGIN).read());
    }

    @Test public void oldCiphertextCannotRestorePreviousIdentity() throws Exception {
        persistence.write(syntheticCookie("old-identity-fixture"));
        byte[] previous = bytes();
        persistence.write(syntheticCookie("new-identity-fixture"));
        replaceBytes(previous);
        assertUnreadable(new EncryptedSessionPersistence(context, ORIGIN));
    }
}
