package com.kwizbox.app;

import static org.junit.Assert.*;
import java.io.IOException;
import java.util.Collections;
import java.util.List;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicInteger;
import java.util.concurrent.atomic.AtomicReference;
import okhttp3.Call;
import okhttp3.Callback;
import okhttp3.Cookie;
import okhttp3.CookieJar;
import okhttp3.HttpUrl;
import okhttp3.OkHttpClient;
import okhttp3.Response;
import okhttp3.mockwebserver.MockResponse;
import okhttp3.mockwebserver.MockWebServer;
import okhttp3.mockwebserver.RecordedRequest;
import okhttp3.mockwebserver.SocketPolicy;
import okhttp3.tls.HandshakeCertificates;
import okhttp3.tls.HeldCertificate;
import okio.Buffer;
import okio.BufferedSink;
import okio.ByteString;
import okio.GzipSink;
import okio.Okio;
import org.junit.After;
import org.junit.Before;
import org.junit.Test;

/** Real disposable HTTPS media requests through the exact production helper. */
public class PublicMediaTest {
    private static final byte[] PNG = ByteString.decodeBase64(
        "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAusB9Wl2nWQAAAAASUVORK5CYII="
    ).toByteArray();
    private MockWebServer server;
    private OkHttpClient client;
    private TransportPolicy policy;
    private PublicMedia media;
    private String url;

    @Before public void setUp() throws Exception {
        HeldCertificate certificate = new HeldCertificate.Builder().addSubjectAlternativeName("localhost").build();
        HandshakeCertificates serverTls = new HandshakeCertificates.Builder().heldCertificate(certificate).build();
        HandshakeCertificates clientTls = new HandshakeCertificates.Builder().addTrustedCertificate(certificate.certificate()).build();
        server = new MockWebServer();
        server.useHttps(serverTls.sslSocketFactory(), false);
        server.start();
        client = NativeHttpClient.create().newBuilder()
            .sslSocketFactory(clientTls.sslSocketFactory(), clientTls.trustManager()).build();
        policy = new TransportPolicy(server.url("/").toString());
        media = new PublicMedia(policy, client);
        url = server.url("/media/questions/pixel.png").toString();
    }

    @After public void tearDown() throws Exception {
        client.dispatcher().cancelAll();
        client.connectionPool().evictAll();
        client.dispatcher().executorService().shutdownNow();
        server.shutdown();
    }

    @Test public void returnsExactBinaryBytesWithoutRequiringCorsHeaders() throws Exception {
        server.enqueue(new MockResponse().setHeader("Content-Type", "image/png").setBody(new Buffer().write(PNG)));
        try (Response response = media.newCall(url).execute()) {
            assertNull(response.header("Access-Control-Allow-Origin"));
            PublicMedia.Image image = PublicMedia.read(response);
            assertEquals("image/png", image.contentType);
            assertEquals(PNG.length, image.length);
            assertArrayEquals(PNG, ByteString.decodeBase64(image.base64).toByteArray());
        }
        RecordedRequest request = server.takeRequest(5, TimeUnit.SECONDS);
        assertNotNull(request);
        assertEquals("GET", request.getMethod());
        assertEquals(0, request.getBodySize());
        assertNull(request.getHeader("Cookie"));
        assertNull(request.getHeader("Authorization"));
    }

    @Test public void neverUsesPrivateCookiesOrAuthenticatorsAndIgnoresSetCookie() throws Exception {
        AtomicInteger loaded = new AtomicInteger();
        AtomicInteger saved = new AtomicInteger();
        AtomicInteger authenticated = new AtomicInteger();
        Cookie cookie = Cookie.parse(policy.origin(), "kwizbox_access=private; Path=/; Secure; HttpOnly; Max-Age=3600");
        CookieJar privateJar = new CookieJar() {
            @Override public List<Cookie> loadForRequest(HttpUrl request) {
                loaded.incrementAndGet();
                return Collections.singletonList(cookie);
            }
            @Override public void saveFromResponse(HttpUrl request, List<Cookie> cookies) { saved.incrementAndGet(); }
        };
        PublicMedia isolated = new PublicMedia(policy, client.newBuilder().cookieJar(privateJar)
            .authenticator((route, response) -> {
                authenticated.incrementAndGet();
                return response.request().newBuilder().header("Authorization", "Bearer secret").build();
            }).build());
        server.enqueue(new MockResponse().setHeader("Content-Type", "image/png")
            .addHeader("Set-Cookie", "kwizbox_access=attacker; Path=/; Secure; HttpOnly; Max-Age=3600")
            .setBody(new Buffer().write(PNG)));
        server.enqueue(new MockResponse().setHeader("Content-Type", "image/png").setBody(new Buffer().write(PNG)));
        for (int i = 0; i < 2; i++) {
            try (Response response = isolated.newCall(url).execute()) {
                PublicMedia.Image image = PublicMedia.read(response);
                assertArrayEquals(PNG, ByteString.decodeBase64(image.base64).toByteArray());
            }
            RecordedRequest request = server.takeRequest(5, TimeUnit.SECONDS);
            assertNotNull(request);
            assertNull(request.getHeader("Cookie"));
            assertNull(request.getHeader("Authorization"));
            assertNull(request.getHeader("Proxy-Authorization"));
        }
        server.enqueue(new MockResponse().setResponseCode(401).addHeader("WWW-Authenticate", "Basic realm=public"));
        try (Response response = isolated.newCall(url).execute()) {
            assertEquals("MEDIA_HTTP_ERROR", assertThrows(PublicMedia.MediaException.class,
                () -> PublicMedia.read(response)).code);
        }
        assertEquals(3, server.getRequestCount());
        assertEquals(0, loaded.get());
        assertEquals(0, saved.get());
        assertEquals(0, authenticated.get());
    }

    @Test public void rejectsRedirectWithoutFollowingIt() throws Exception {
        server.enqueue(new MockResponse().setResponseCode(302).addHeader("Location", "https://attacker.invalid/pixel.png"));
        try (Response response = media.newCall(url).execute()) {
            assertEquals("REDIRECT_BLOCKED", assertThrows(PublicMedia.MediaException.class,
                () -> PublicMedia.read(response)).code);
        }
        assertEquals(1, server.getRequestCount());
    }

    @Test public void refusesNonImagesEmptyBodiesAndErrorStatus() throws Exception {
        String[] invalidTypes = { "text/html", "application/json", "application/octet-stream", "image/bmp", "" };
        for (String type : invalidTypes) {
            server.enqueue(new MockResponse().setHeader("Content-Type", type).setBody("not an image"));
            try (Response response = media.newCall(url).execute()) {
                assertEquals("INVALID_MEDIA_TYPE", assertThrows(PublicMedia.MediaException.class,
                    () -> PublicMedia.read(response)).code);
            }
        }
        server.enqueue(new MockResponse().setHeader("Content-Type", "image/png").setBody(""));
        try (Response response = media.newCall(url).execute()) {
            assertEquals("INVALID_MEDIA_BODY", assertThrows(PublicMedia.MediaException.class,
                () -> PublicMedia.read(response)).code);
        }
        server.enqueue(new MockResponse().setResponseCode(404).setHeader("Content-Type", "image/png").setBody(new Buffer().write(PNG)));
        try (Response response = media.newCall(url).execute()) {
            assertEquals("MEDIA_HTTP_ERROR", assertThrows(PublicMedia.MediaException.class,
                () -> PublicMedia.read(response)).code);
        }
    }

    @Test public void enforcesDecodedSizeForUnknownLengthGzipAndDeclaredLength() throws Exception {
        byte[] oversized = new byte[TransportPolicy.MAX_MEDIA_BYTES + 1];
        Buffer compressed = new Buffer();
        try (BufferedSink gzip = Okio.buffer(new GzipSink(compressed))) { gzip.write(oversized); }
        server.enqueue(new MockResponse().setHeader("Content-Type", "image/png")
            .setHeader("Content-Encoding", "gzip").setBody(compressed));
        try (Response response = media.newCall(url).execute()) {
            assertEquals(-1, response.body().contentLength());
            assertEquals("MEDIA_TOO_LARGE", assertThrows(PublicMedia.MediaException.class,
                () -> PublicMedia.read(response)).code);
        }
        server.enqueue(new MockResponse().setHeader("Content-Type", "image/png")
            .setBody("").setHeader("Content-Length", TransportPolicy.MAX_MEDIA_BYTES + 1));
        try (Response response = media.newCall(url).execute()) {
            assertEquals("MEDIA_TOO_LARGE", assertThrows(PublicMedia.MediaException.class,
                () -> PublicMedia.read(response)).code);
        }
    }

    @Test public void cancelledMediaCallTerminatesWithoutAResponse() throws Exception {
        server.enqueue(new MockResponse().setSocketPolicy(SocketPolicy.NO_RESPONSE));
        Call call = media.newCall(url);
        CountDownLatch finished = new CountDownLatch(1);
        AtomicReference<IOException> failure = new AtomicReference<>();
        call.enqueue(new Callback() {
            @Override public void onFailure(Call ignored, IOException error) {
                failure.set(error);
                finished.countDown();
            }
            @Override public void onResponse(Call ignored, Response response) {
                response.close();
                finished.countDown();
            }
        });
        assertNotNull(server.takeRequest(5, TimeUnit.SECONDS));
        call.cancel();
        assertTrue(finished.await(5, TimeUnit.SECONDS));
        assertTrue(call.isCanceled());
        assertNotNull(failure.get());
    }
}
