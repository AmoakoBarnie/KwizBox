package com.kwizbox.app;

import static org.junit.Assert.*;
import java.util.Collections;
import okhttp3.Cookie;
import okhttp3.HttpUrl;
import org.junit.Test;

public class SessionCookiesTest {
    private static final String API = "https://kwizbox-gh.fly.dev";
    private final TransportPolicy policy = new TransportPolicy(API);
    private final MemoryPersistence disk = new MemoryPersistence();
    private final SessionCookies session = new SessionCookies(policy, disk);
    private final HttpUrl login = policy.requestUrl(API + "/auth/login", "POST");
    private final HttpUrl me = policy.requestUrl(API + "/auth/me", "GET");

    private Cookie cookie(String value) {
        return Cookie.parse(login, "kwizbox_access=" + value + "; Path=/; Secure; HttpOnly; SameSite=Strict; Max-Age=3600");
    }

    private void signIn(String value) {
        session.scope(true, true).saveFromResponse(login, Collections.singletonList(cookie(value)));
    }

    @Test public void sharesPrivateSessionWithHttpAndSocketUpgradeButNotAdminOrForeignHost() {
        signIn("session-a");
        assertEquals("session-a", session.scope(true, false).loadForRequest(me).get(0).value());
        HttpUrl upgrade = policy.socketUrl("wss://kwizbox-gh.fly.dev/ws/duel/ABC123?nickname=Ada");
        assertEquals("session-a", session.scope(true, false).loadForRequest(upgrade).get(0).value());
        assertTrue(session.scope(false, false).loadForRequest(HttpUrl.get(API + "/admin/me")).isEmpty());
        assertTrue(session.scope(true, false).loadForRequest(HttpUrl.get("https://attacker.test/auth/me")).isEmpty());
    }

    @Test public void cancelledResponseCannotInstallCookie() {
        SessionCookies.Scope pendingLogin = session.scope(true, true);
        pendingLogin.cancel();
        pendingLogin.saveFromResponse(login, Collections.singletonList(cookie("late-login")));
        assertTrue(session.scope(true, false).loadForRequest(me).isEmpty());
        assertNull(disk.value);
    }

    @Test public void logoutFencesOldRequestsButKeepsCookieForServerRevocation() {
        signIn("old-session");
        SessionCookies.Scope lateLogin = session.scope(true, true);
        session.beginTransition();
        assertFalse(lateLogin.isCurrent());
        lateLogin.saveFromResponse(login, Collections.singletonList(cookie("late-session")));
        assertEquals("old-session", session.scope(true, false).loadForRequest(me).get(0).value());
        session.clear();
        lateLogin.saveFromResponse(login, Collections.singletonList(cookie("resurrected")));
        assertTrue(session.scope(true, false).loadForRequest(me).isEmpty());
        assertNull(disk.value);
    }

    @Test public void clearingSessionCannotRestoreItFromDelayedResponsesOrDisk() {
        signIn("old-session");
        SessionCookies.Scope oldRequest = session.scope(true, true);
        session.clear();
        oldRequest.saveFromResponse(login, Collections.singletonList(cookie("late-session")));
        SessionCookies reloaded = new SessionCookies(policy, disk);
        assertTrue(reloaded.scope(true, false).loadForRequest(me).isEmpty());
        assertFalse(oldRequest.isCurrent());
    }

    @Test public void newerSignInCannotBeOverwrittenByAnOlderResponse() {
        session.beginTransition();
        SessionCookies.Scope firstLogin = session.scope(true, true);
        session.beginTransition();
        SessionCookies.Scope secondLogin = session.scope(true, true);
        secondLogin.saveFromResponse(login, Collections.singletonList(cookie("new-user")));
        firstLogin.saveFromResponse(login, Collections.singletonList(cookie("old-user")));
        assertEquals("new-user", session.scope(true, false).loadForRequest(me).get(0).value());
    }

    @Test public void stalePasswordOrDeleteResponseCannotEraseANewerSession() {
        signIn("old-session");
        session.beginTransition();
        SessionCookies.Scope passwordRequest = session.scope(true, false);
        session.beginTransition();
        signIn("new-user");
        assertFalse(passwordRequest.clearIfCurrent());
        assertEquals("new-user", session.scope(true, false).loadForRequest(me).get(0).value());
        assertTrue(session.scope(true, false).clearIfCurrent());
        assertTrue(session.scope(true, false).loadForRequest(me).isEmpty());
    }

    @Test public void persistedCookieRoundTripPreservesHostOnlyAndExpiry() {
        signIn("session-a");
        assertNotNull(disk.value);
        SessionCookies reloaded = new SessionCookies(policy, disk);
        Cookie restored = reloaded.scope(true, false).loadForRequest(me).get(0);
        assertEquals("session-a", restored.value());
        assertTrue(restored.hostOnly());
        assertTrue(restored.secure());
        assertTrue(restored.httpOnly());
        assertTrue(restored.expiresAt() > System.currentTimeMillis());
    }

    @Test public void expiredCookieClearsPrivateStore() {
        signIn("session-a");
        Cookie expired = Cookie.parse(login, "kwizbox_access=; Path=/; Secure; HttpOnly; Max-Age=0");
        session.scope(true, true).saveFromResponse(HttpUrl.get(API + "/auth/logout"), Collections.singletonList(expired));
        assertNull(disk.value);
        assertTrue(session.scope(true, false).loadForRequest(me).isEmpty());
    }

    @Test public void unrelatedRoutesAndAdminCannotInstallSession() {
        session.scope(false, false).saveFromResponse(login, Collections.singletonList(cookie("admin")));
        session.scope(true, true).saveFromResponse(HttpUrl.get(API + "/quiz/pack"), Collections.singletonList(cookie("pack")));
        assertTrue(session.scope(true, false).loadForRequest(me).isEmpty());
    }

    @Test public void storageFailureRetainsOnlyMemorySession() {
        disk.failWrite = true;
        signIn("memory-only");
        assertEquals("memory-only", session.scope(true, false).loadForRequest(me).get(0).value());
        assertNull(disk.value);
        assertTrue(new SessionCookies(policy, disk).scope(true, false).loadForRequest(me).isEmpty());
    }

    @Test public void failedReplacementAndFailedCleanupCannotReportNewIdentityAsSaved() {
        signIn("original-user");
        disk.failWrite = true;
        disk.failClear = true;
        session.beginTransition();
        SessionCookies.Scope newer = session.scope(true, true);
        newer.saveFromResponse(login, Collections.singletonList(cookie("new-user")));
        assertTrue(newer.hasPersistenceFailure());
        assertTrue(session.scope(true, false).loadForRequest(me).isEmpty());
        assertEquals("original-user", new SessionCookies(policy, disk).scope(true, false).loadForRequest(me).get(0).value());
    }

    @Test public void incompletePersistentErasureIsReportedInsteadOfClaimedSuccessful() {
        signIn("session-a");
        disk.failClear = true;
        assertFalse(session.clear());
        assertTrue(session.scope(true, false).loadForRequest(me).isEmpty());
        assertNotNull(disk.value);
    }

    @Test public void uncheckedStorageErrorsDoNotEscapeIntoOkHttpWorker() {
        SessionCookies broken = new SessionCookies(policy, new SessionCookies.Persistence() {
            @Override public String read() { throw new IllegalStateException("Synthetic read error"); }
            @Override public void write(String value) { throw new IllegalStateException("Synthetic write error"); }
            @Override public void clear() { throw new IllegalStateException("Synthetic deletion error"); }
        });
        SessionCookies.Scope scope = broken.scope(true, true);
        assertTrue(scope.loadForRequest(me).isEmpty());
        assertTrue(scope.hasPersistenceFailure());
        scope.saveFromResponse(login, Collections.singletonList(cookie("cannot-save")));
        assertTrue(scope.hasPersistenceFailure());
        assertFalse(broken.clear());
    }

    @Test public void corruptedOrWrongOriginStoredCookieIsDiscarded() {
        disk.value = "kwizbox_access=wrong; Domain=attacker.test; Path=/; Secure; HttpOnly; Max-Age=3600";
        assertTrue(session.scope(true, false).loadForRequest(me).isEmpty());
        assertNull(disk.value);
    }

    private static final class MemoryPersistence implements SessionCookies.Persistence {
        String value;
        boolean failWrite;
        boolean failClear;
        @Override public String read() { return value; }
        @Override public void write(String value) throws Exception {
            if (failWrite) throw new Exception("Synthetic write failure");
            this.value = value;
        }
        @Override public void clear() throws Exception {
            if (failClear) throw new Exception("Synthetic clear failure");
            value = null;
        }
    }
}
