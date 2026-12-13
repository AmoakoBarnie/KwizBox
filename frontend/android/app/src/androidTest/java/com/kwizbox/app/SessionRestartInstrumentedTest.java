package com.kwizbox.app;

import static org.junit.Assert.*;

import android.content.Context;
import androidx.test.ext.junit.runners.AndroidJUnit4;
import androidx.test.filters.SdkSuppress;
import androidx.test.platform.app.InstrumentationRegistry;
import org.junit.Test;
import org.junit.runner.RunWith;

/** Run phase=write, force-stop, then phase=read to test a genuine process boundary. */
@RunWith(AndroidJUnit4.class)
@SdkSuppress(minSdkVersion = 23)
public class SessionRestartInstrumentedTest {
    private static final String FIXTURE = "synthetic-process-restart-fixture-not-a-credential";

    @Test public void sessionAcrossProcesses() throws Exception {
        Context context = InstrumentationRegistry.getInstrumentation().getTargetContext();
        assertEquals("com.kwizbox.app.debug", context.getPackageName());
        String phase = InstrumentationRegistry.getArguments().getString("m3Phase", "roundtrip");
        assertTrue(phase.equals("write") || phase.equals("read") || phase.equals("roundtrip"));
        EncryptedSessionPersistence persistence = new EncryptedSessionPersistence(context, "https://kwizbox-gh.fly.dev");
        if (!phase.equals("read")) {
            persistence.clear();
            persistence.write(FIXTURE);
        }
        if (!phase.equals("write")) {
            try { assertEquals(FIXTURE, persistence.read()); }
            finally { persistence.clear(); }
        }
    }
}
