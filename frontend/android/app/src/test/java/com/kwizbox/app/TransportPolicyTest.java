package com.kwizbox.app;

import static org.junit.Assert.*;
import java.util.Arrays;
import java.util.HashSet;
import okhttp3.Cookie;
import okhttp3.Headers;
import okhttp3.HttpUrl;
import org.junit.Test;

public class TransportPolicyTest {
    private static final String API = "https://kwizbox-gh.fly.dev";
    private final TransportPolicy policy = new TransportPolicy(API);

    @Test public void duelSubjectMenuIsReadOnly() {
        String path = API + "/quiz/challenge/subjects";
        policy.requestUrl(path, "GET");
        assertThrows(IllegalArgumentException.class, () -> policy.requestUrl(path, "POST"));
    }

    @Test public void chatOnlyUsesTheDedicatedDuelRoute() {
        String path = API + "/quiz/challenge/ABC123/chat";
        policy.requestUrl(path, "GET");
        policy.requestUrl(path, "POST");
        assertThrows(IllegalArgumentException.class, () -> policy.requestUrl(path, "DELETE"));
        assertThrows(IllegalArgumentException.class, () -> policy.requestUrl(path + "?text=hi", "GET"));
        assertThrows(IllegalArgumentException.class, () -> policy.requestUrl(API + "/quiz/challenge/A/chat", "POST"));
    }

    @Test public void allowsCurrentQuizAndAccountContracts() {
        assertEquals("/quiz/pack", policy.requestUrl(API + "/quiz/pack", "POST").encodedPath());
        policy.requestUrl(API + "/auth/login", "POST");
        policy.requestUrl(API + "/auth/me", "GET");
        policy.requestUrl(API + "/auth/me", "DELETE");
        policy.requestUrl(API + "/quiz/challenge/ABC123/submit", "POST");
        policy.requestUrl(API + "/curriculum/topics?class_level=B4&subject=Science", "GET");
        policy.requestUrl(API + "/admin/export/questions?active=true", "GET");
    }

    @Test public void refusesForeignInsecureAmbiguousAndUnimplementedUrls() {
        String[] urls = {
            "http://kwizbox-gh.fly.dev/auth/me",
            "https://kwizbox-gh.fly.dev.attacker.test/auth/me",
            "https://kwizbox-gh.fly.dev@attacker.test/auth/me",
            "https://user@kwizbox-gh.fly.dev/auth/me",
            "https://kwizbox-gh.fly.dev:444/auth/me",
            API + "/auth/me#fragment",
            API + "/auth/%6de",
            API + "/quiz/../auth/me",
            API + "/quiz/%2e%2e/auth/me",
            API + "/auth%2fme",
            API + "//auth/me",
            API + "/auth\\me",
            API + "/auth/me?access_token=secret",
            API + "/admin/export/other",
            API + "/media/questions/x.svg",
            "/auth/me"
        };
        for (String url : urls) assertThrows(url, IllegalArgumentException.class, () -> policy.requestUrl(url, "GET"));
        assertThrows(IllegalArgumentException.class, () -> policy.requestUrl(API + "/auth/me", "POST"));
        assertThrows(IllegalArgumentException.class, () -> policy.requestUrl(API + "/auth/me", "CONNECT"));
    }

    @Test public void restrictsDuelSocketsToKnownOriginRoomAndNickname() {
        HttpUrl url = policy.socketUrl("wss://kwizbox-gh.fly.dev/ws/duel/ABC123?nickname=Ada%20L");
        assertEquals("https", url.scheme());
        assertEquals("Ada L", url.queryParameter("nickname"));
        String[] invalid = {
            "ws://kwizbox-gh.fly.dev/ws/duel/ABC123",
            "wss://attacker.test/ws/duel/ABC123",
            "wss://kwizbox-gh.fly.dev/ws/duel/ABC123?token=secret",
            "wss://kwizbox-gh.fly.dev/ws/duel/ABC123?nickname=A&nickname=B",
            "wss://kwizbox-gh.fly.dev/ws/duel/ABC123?nickname=%0d%0aCookie%3Asecret",
            "wss://kwizbox-gh.fly.dev/ws/duel/ABC",
            "wss://kwizbox-gh.fly.dev/ws/duel/abc123",
            "wss://kwizbox-gh.fly.dev/ws/other/ABC123"
        };
        for (String raw : invalid) assertThrows(raw, IllegalArgumentException.class, () -> policy.socketUrl(raw));
    }

    @Test public void acceptsOnlyScopedSecureHttpOnlyExpiringHostCookie() {
        HttpUrl login = policy.requestUrl(API + "/auth/login", "POST");
        Cookie good = Cookie.parse(login, "kwizbox_access=sample.jwt; Path=/; Secure; HttpOnly; SameSite=Strict; Max-Age=3600");
        assertNotNull(good);
        assertTrue(policy.acceptCookie(login, good));
        String[] invalid = {
            "other=sample; Path=/; Secure; HttpOnly; Max-Age=3600",
            "kwizbox_access=sample; Domain=kwizbox-gh.fly.dev; Path=/; Secure; HttpOnly; Max-Age=3600",
            "kwizbox_access=sample; Domain=fly.dev; Path=/; Secure; HttpOnly; Max-Age=3600",
            "kwizbox_access=sample; Path=/auth; Secure; HttpOnly; Max-Age=3600",
            "kwizbox_access=sample; Path=/; HttpOnly; Max-Age=3600",
            "kwizbox_access=sample; Path=/; Secure; Max-Age=3600",
            "kwizbox_access=sample; Path=/; Secure; HttpOnly"
        };
        for (String raw : invalid) {
            Cookie parsed = Cookie.parse(login, raw);
            assertTrue(raw, parsed == null || !policy.acceptCookie(login, parsed));
        }
        assertFalse(policy.acceptCookie(HttpUrl.get("https://attacker.test/auth/login"), good));
    }

    @Test public void hidesCredentialsAndRetainsAttemptContractHeaders() {
        Headers input = new Headers.Builder()
            .add("Set-Cookie", "kwizbox_access=secret; Secure; HttpOnly")
            .add("Set-Cookie2", "secret=second")
            .add("Authorization", "Bearer secret")
            .add("X-Internal-Secret", "secret")
            .add("X-Quiz-Attempt-Id", "attempt")
            .add("X-Session-Id", "1")
            .add("X-Question-Ids", "1,2")
            .add("Content-Type", "application/json")
            .add("Retry-After", "3")
            .build();
        Headers output = TransportPolicy.publicHeaders(input);
        assertNull(output.get("Set-Cookie"));
        assertNull(output.get("Set-Cookie2"));
        assertNull(output.get("Authorization"));
        assertNull(output.get("X-Internal-Secret"));
        assertEquals("attempt", output.get("X-Quiz-Attempt-Id"));
        assertEquals("1", output.get("X-Session-Id"));
        assertEquals("1,2", output.get("X-Question-Ids"));
        assertEquals("3", output.get("Retry-After"));
    }

    @Test public void bearerHeadersAreAdminOnlyAndCookieInjectionIsRefused() {
        assertEquals("authorization", TransportPolicy.requestHeader("Authorization", "Bearer sample.jwt.signature", true));
        assertThrows(IllegalArgumentException.class, () -> TransportPolicy.requestHeader("Authorization", "Bearer sample.jwt", false));
        assertThrows(IllegalArgumentException.class, () -> TransportPolicy.requestHeader("Cookie", "kwizbox_access=secret", true));
        assertThrows(IllegalArgumentException.class, () -> TransportPolicy.requestHeader("Host", "attacker.test", false));
        assertThrows(IllegalArgumentException.class, () -> TransportPolicy.requestHeader("Accept", "application/json\r\nCookie: secret", false));
        assertThrows(IllegalArgumentException.class, () -> TransportPolicy.requestHeader("Content-Type", "application/x-www-form-urlencoded", false));
    }

    @Test public void publicMediaAcceptsOnlyExactOriginQuestionImagesWithoutUrlParameters() {
        for (String extension : new String[] { "svg", "png", "jpg", "jpeg", "webp", "gif", "avif" }) {
            policy.publicMediaUrl(API + "/media/questions/science/lever-1." + extension);
        }
        String[] invalid = {
            "http://kwizbox-gh.fly.dev/media/questions/lever.svg",
            "https://attacker.test/media/questions/lever.svg",
            "https://kwizbox-gh.fly.dev.attacker.test/media/questions/lever.svg",
            "https://user@kwizbox-gh.fly.dev/media/questions/lever.svg",
            "https://kwizbox-gh.fly.dev:444/media/questions/lever.svg",
            API + "/media/questions/lever.svg?token=secret",
            API + "/media/questions/lever.svg#fragment",
            API + "/media/questions/../private/image.png",
            API + "/media/questions/%2e%2e/private/image.png",
            API + "/media%2fquestions/lever.svg",
            API + "/media/questions/%6cever.svg",
            API + "/media/questions/lever.svg/extra",
            API + "/media/questions/page.html",
            API + "/media/other/image.svg",
            API + "/auth/me",
            "/media/questions/lever.svg"
        };
        for (String url : invalid) assertThrows(url, IllegalArgumentException.class, () -> policy.publicMediaUrl(url));
    }

    @Test public void publicMediaDoesNotAcceptAnyCallerHeadersBodyMethodOrCredentialOptions() {
        TransportPolicy.publicMediaArguments(new HashSet<>(Arrays.asList("id", "url")));
        for (String field : new String[] { "headers", "body", "method", "credentials", "Cookie", "Authorization", "redirect" }) {
            assertThrows(field, IllegalArgumentException.class, () -> TransportPolicy.publicMediaArguments(
                new HashSet<>(Arrays.asList("id", "url", field))
            ));
        }
    }
}
