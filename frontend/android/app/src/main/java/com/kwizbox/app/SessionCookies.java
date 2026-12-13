package com.kwizbox.app;

import java.util.Collections;
import java.util.List;
import java.util.concurrent.atomic.AtomicBoolean;
import okhttp3.Cookie;
import okhttp3.CookieJar;
import okhttp3.HttpUrl;

/** Private cookie jar. It never reads or writes the WebView/global cookie jar. */
final class SessionCookies {
    interface Persistence {
        String read() throws Exception;
        void write(String cookie) throws Exception;
        void clear() throws Exception;
    }

    private final TransportPolicy policy;
    private final Persistence persistence;
    private Cookie cookie;
    private boolean loaded;
    private boolean persistenceUnsafe;
    private long generation;

    SessionCookies(TransportPolicy policy, Persistence persistence) {
        this.policy = policy;
        this.persistence = persistence;
    }

    synchronized Scope scope(boolean userCookies, boolean acceptCookies) {
        return new Scope(generation, userCookies, acceptCookies);
    }

    /** Fence old responses but retain the credential needed for logout/password/delete. */
    synchronized void beginTransition() { generation++; }

    synchronized boolean clear() {
        generation++;
        cookie = null;
        loaded = true;
        persistenceUnsafe = !clearPersistent();
        return !persistenceUnsafe;
    }

    private void load() {
        if (loaded) return;
        loaded = true;
        try {
            String stored = persistence.read();
            Cookie parsed = stored == null ? null : Cookie.parse(policy.origin(), stored);
            if (parsed != null && policy.acceptCookie(policy.origin(), parsed)
                && parsed.expiresAt() > System.currentTimeMillis()) {
                cookie = parsed;
            } else if (stored != null) {
                persistenceUnsafe = !clearPersistent();
            }
        } catch (Exception ignored) {
            // Invalidated/missing Keystore keys require sign-in; never fall back to plaintext.
            persistenceUnsafe = !clearPersistent();
        }
    }

    private boolean clearPersistent() {
        try {
            persistence.clear();
            return true;
        } catch (Exception ignored) {
            return false;
        }
    }

    final class Scope implements CookieJar {
        private final long epoch;
        private final boolean userCookies;
        private final boolean acceptCookies;
        private final AtomicBoolean active = new AtomicBoolean(true);
        private boolean persistenceFailure;

        Scope(long epoch, boolean userCookies, boolean acceptCookies) {
            this.epoch = epoch;
            this.userCookies = userCookies;
            this.acceptCookies = acceptCookies;
        }

        void cancel() { active.set(false); }

        boolean isCurrent() {
            synchronized (SessionCookies.this) {
                return active.get() && epoch == generation;
            }
        }

        boolean clearIfCurrent() {
            synchronized (SessionCookies.this) {
                if (!isCurrent()) return false;
                persistenceFailure = !clear();
                return true;
            }
        }

        boolean hasPersistenceFailure() {
            synchronized (SessionCookies.this) { return persistenceFailure; }
        }

        @Override public List<Cookie> loadForRequest(HttpUrl url) {
            synchronized (SessionCookies.this) {
                if (!userCookies || !isCurrent() || !policy.sameOrigin(url)) return Collections.emptyList();
                load();
                if (persistenceUnsafe) {
                    persistenceFailure = true;
                    return Collections.emptyList();
                }
                if (cookie != null && cookie.expiresAt() <= System.currentTimeMillis()) {
                    cookie = null;
                    persistenceUnsafe = !clearPersistent();
                    persistenceFailure = persistenceUnsafe;
                }
                return cookie == null ? Collections.emptyList() : Collections.singletonList(cookie);
            }
        }

        @Override public void saveFromResponse(HttpUrl url, List<Cookie> cookies) {
            synchronized (SessionCookies.this) {
                if (!userCookies || !acceptCookies || !isCurrent()
                    || !TransportPolicy.acceptsSessionCookie(url)) return;
                load();
                for (Cookie candidate : cookies) {
                    if (!policy.acceptCookie(url, candidate)) continue;
                    if (candidate.expiresAt() <= System.currentTimeMillis() || candidate.value().isEmpty()) {
                        cookie = null;
                        persistenceUnsafe = !clearPersistent();
                        persistenceFailure = persistenceUnsafe;
                    } else {
                        try {
                            persistence.write(candidate.toString());
                            cookie = candidate;
                            persistenceUnsafe = false;
                            persistenceFailure = false;
                        } catch (Exception ignored) {
                            // A memory session is safe only after older persisted state is invalidated.
                            if (clearPersistent()) {
                                cookie = candidate;
                                persistenceUnsafe = false;
                                persistenceFailure = false;
                            } else {
                                persistenceUnsafe = true;
                                persistenceFailure = true;
                            }
                        }
                    }
                }
            }
        }
    }
}
