package com.kwizbox.app;

import static org.junit.Assert.*;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicReference;
import javax.net.ssl.SSLHandshakeException;
import okhttp3.Call;
import okhttp3.Callback;
import okhttp3.HttpUrl;
import okhttp3.OkHttpClient;
import okhttp3.Request;
import okhttp3.Response;
import okhttp3.WebSocket;
import okhttp3.WebSocketListener;
import okhttp3.mockwebserver.MockResponse;
import okhttp3.mockwebserver.MockWebServer;
import okhttp3.mockwebserver.RecordedRequest;
import okhttp3.tls.HandshakeCertificates;
import okhttp3.tls.HeldCertificate;
import org.junit.After;
import org.junit.Before;
import org.junit.Test;

/** Real local TLS/HTTP/WS handshakes; no production host or account is contacted. */
public class NativeHttpClientTest {
    private MockWebServer server;
    private TransportPolicy policy;
    private SessionCookies session;
    private OkHttpClient client;
    private String api;

    @Before public void setUp() throws Exception {
        HeldCertificate certificate = new HeldCertificate.Builder().addSubjectAlternativeName("localhost").build();
        HandshakeCertificates serverTls = new HandshakeCertificates.Builder().heldCertificate(certificate).build();
        HandshakeCertificates clientTls = new HandshakeCertificates.Builder().addTrustedCertificate(certificate.certificate()).build();
        server = new MockWebServer();
        server.useHttps(serverTls.sslSocketFactory(), false);
        server.start();
        api = server.url("/").toString().replaceAll("/$", "");
        policy = new TransportPolicy(api);
        session = new SessionCookies(policy, new MemoryPersistence());
        // Only tests add trust for their disposable certificate. Production uses platform trust.
        client = NativeHttpClient.create().newBuilder()
            .sslSocketFactory(clientTls.sslSocketFactory(), clientTls.trustManager())
            .build();
    }

    @After public void tearDown() throws Exception {
        client.dispatcher().cancelAll();
        client.connectionPool().evictAll();
        client.dispatcher().executorService().shutdownNow();
        server.shutdown();
    }

    private void signIn() throws Exception {
        server.enqueue(new MockResponse().setResponseCode(200)
            .addHeader("Content-Type", "application/json")
            .addHeader("Set-Cookie", "kwizbox_access=test.native.session; Path=/; Secure; HttpOnly; SameSite=Strict; Max-Age=3600")
            .setBody("{\"detail\":\"ok\",\"user\":{\"nickname\":\"Ada\"}}"));
        HttpUrl login = policy.requestUrl(api + "/auth/login", "POST");
        try (Response response = client.newBuilder().cookieJar(session.scope(true, true)).build()
            .newCall(new Request.Builder().url(login)
                .post(NativeHttpClient.jsonBody("{}".getBytes(StandardCharsets.UTF_8))).build()).execute()) {
            assertEquals(200, response.code());
            assertNull(TransportPolicy.publicHeaders(response.headers()).get("Set-Cookie"));
            assertFalse(response.body().string().contains("test.native.session"));
        }
        RecordedRequest loginRequest = server.takeRequest(5, TimeUnit.SECONDS);
        assertNotNull(loginRequest);
        assertNull(loginRequest.getHeader("Cookie"));
    }

    @Test public void strictCookieAuthenticatesHttpsAndWssUsingSamePrivateJar() throws Exception {
        signIn();
        server.enqueue(new MockResponse().setResponseCode(200)
            .addHeader("X-Quiz-Attempt-Id", "opaque-attempt")
            .setBody("{\"nickname\":\"Ada\"}"));
        try (Response response = client.newBuilder().cookieJar(session.scope(true, false)).build()
            .newCall(new Request.Builder().url(policy.requestUrl(api + "/auth/me", "GET")).build()).execute()) {
            assertEquals(200, response.code());
            assertEquals("opaque-attempt", TransportPolicy.publicHeaders(response.headers()).get("X-Quiz-Attempt-Id"));
        }
        RecordedRequest meRequest = server.takeRequest(5, TimeUnit.SECONDS);
        assertNotNull(meRequest);
        assertEquals("kwizbox_access=test.native.session", meRequest.getHeader("Cookie"));

        server.enqueue(new MockResponse().withWebSocketUpgrade(new WebSocketListener() {
            @Override public void onOpen(WebSocket socket, Response response) {
                socket.send("{\"type\":\"joined\"}");
            }
        }));
        CountDownLatch opened = new CountDownLatch(1);
        CountDownLatch message = new CountDownLatch(1);
        AtomicReference<Throwable> failure = new AtomicReference<>();
        HttpUrl socketUrl = policy.socketUrl(api.replace("https:", "wss:") + "/ws/duel/ABC123?nickname=Ada");
        WebSocket socket = client.newBuilder().cookieJar(session.scope(true, false)).build()
            .newWebSocket(new Request.Builder().url(socketUrl).build(), new WebSocketListener() {
                @Override public void onOpen(WebSocket ws, Response response) { opened.countDown(); }
                @Override public void onMessage(WebSocket ws, String text) {
                    if (text.equals("{\"type\":\"joined\"}")) message.countDown();
                }
                @Override public void onFailure(WebSocket ws, Throwable error, Response response) {
                    failure.set(error);
                    opened.countDown();
                    message.countDown();
                }
            });
        try {
            assertTrue("WSS open timed out", opened.await(5, TimeUnit.SECONDS));
            assertTrue("WSS message timed out", message.await(5, TimeUnit.SECONDS));
            assertNull(failure.get());
            RecordedRequest upgrade = server.takeRequest(5, TimeUnit.SECONDS);
            assertNotNull(upgrade);
            assertEquals("websocket", upgrade.getHeader("Upgrade"));
            assertEquals("kwizbox_access=test.native.session", upgrade.getHeader("Cookie"));
            assertNull(upgrade.getRequestUrl().queryParameter("token"));
        } finally {
            socket.cancel();
        }
    }

    @Test public void adminBearerRequestDoesNotCarryUserCookie() throws Exception {
        signIn();
        server.enqueue(new MockResponse().setBody("{\"role\":\"admin\"}"));
        try (Response response = client.newBuilder().cookieJar(session.scope(false, false)).build()
            .newCall(new Request.Builder().url(policy.requestUrl(api + "/admin/me", "GET"))
                .header("Authorization", "Bearer test.admin.token").build()).execute()) {
            assertEquals(200, response.code());
        }
        RecordedRequest admin = server.takeRequest(5, TimeUnit.SECONDS);
        assertNotNull(admin);
        assertNull(admin.getHeader("Cookie"));
        assertEquals("Bearer test.admin.token", admin.getHeader("Authorization"));
    }

    @Test public void redirectsAndErrorCookiesAreBlockedWithoutFollowingLocation() throws Exception {
        server.enqueue(new MockResponse().setResponseCode(302)
            .addHeader("Location", "https://attacker.invalid/auth/me")
            .addHeader("Set-Cookie", "kwizbox_access=redirect; Path=/; Secure; HttpOnly; Max-Age=3600"));
        HttpUrl login = policy.requestUrl(api + "/auth/login", "POST");
        OkHttpClient authenticated = client.newBuilder().cookieJar(session.scope(true, true)).build();
        try (Response response = authenticated.newCall(new Request.Builder().url(login)
            .post(NativeHttpClient.jsonBody("{}".getBytes(StandardCharsets.UTF_8))).build()).execute()) {
            assertEquals(302, response.code());
            assertNull(response.header("Set-Cookie"));
            assertNull(response.priorResponse());
        }
        assertEquals(1, server.getRequestCount());
        assertTrue(session.scope(true, false).loadForRequest(login).isEmpty());
        server.enqueue(new MockResponse().setResponseCode(401)
            .addHeader("Set-Cookie", "kwizbox_access=error; Path=/; Secure; HttpOnly; Max-Age=3600"));
        try (Response response = authenticated.newCall(new Request.Builder().url(login)
            .post(NativeHttpClient.jsonBody("{}".getBytes(StandardCharsets.UTF_8))).build()).execute()) {
            assertEquals(401, response.code());
            assertNull(response.header("Set-Cookie"));
        }
        assertTrue(session.scope(true, false).loadForRequest(login).isEmpty());
    }

    @Test public void cancelledLoginCannotPersistDelayedResponseCookie() throws Exception {
        server.enqueue(new MockResponse().setHeadersDelay(300, TimeUnit.MILLISECONDS)
            .addHeader("Set-Cookie", "kwizbox_access=late; Path=/; Secure; HttpOnly; Max-Age=3600")
            .setBody("{\"detail\":\"ok\"}"));
        SessionCookies.Scope scope = session.scope(true, true);
        HttpUrl login = policy.requestUrl(api + "/auth/login", "POST");
        Call call = client.newBuilder().cookieJar(scope).build().newCall(new Request.Builder().url(login)
            .post(NativeHttpClient.jsonBody("{}".getBytes(StandardCharsets.UTF_8))).build());
        CountDownLatch finished = new CountDownLatch(1);
        call.enqueue(new Callback() {
            @Override public void onFailure(Call ignored, IOException error) { finished.countDown(); }
            @Override public void onResponse(Call ignored, Response response) {
                response.close();
                finished.countDown();
            }
        });
        assertNotNull(server.takeRequest(5, TimeUnit.SECONDS));
        scope.cancel();
        call.cancel();
        assertTrue(finished.await(5, TimeUnit.SECONDS));
        assertTrue(session.scope(true, false).loadForRequest(login).isEmpty());
    }

    @Test public void productionFactoryRejectsAnUntrustedTlsCertificate() {
        OkHttpClient normalTrust = NativeHttpClient.create();
        try {
            assertThrows(SSLHandshakeException.class, () -> {
                try (Response ignored = normalTrust.newCall(new Request.Builder().url(server.url("/health")).build()).execute()) {
                    fail("Untrusted TLS must not succeed");
                }
            });
        } finally {
            normalTrust.connectionPool().evictAll();
            normalTrust.dispatcher().executorService().shutdownNow();
        }
    }

    @Test public void serviceUnavailableCannotAutomaticallyReplayAWrite() throws Exception {
        server.enqueue(new MockResponse().setResponseCode(503).addHeader("Retry-After", "0"));
        server.enqueue(new MockResponse().setResponseCode(200).setBody("must-not-be-consumed"));
        try (Response response = client.newCall(new Request.Builder()
            .url(policy.requestUrl(api + "/quiz/submit", "POST"))
            .post(NativeHttpClient.jsonBody("{}".getBytes(StandardCharsets.UTF_8))).build()).execute()) {
            assertEquals(503, response.code());
            assertEquals("0", response.header("Retry-After"));
        }
        assertEquals(1, server.getRequestCount());
    }

    private static final class MemoryPersistence implements SessionCookies.Persistence {
        private String value;
        @Override public String read() { return value; }
        @Override public void write(String value) { this.value = value; }
        @Override public void clear() { value = null; }
    }
}
