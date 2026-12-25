package com.kwizbox.app;

import java.net.URI;
import java.net.URISyntaxException;
import java.util.Arrays;
import java.util.HashSet;
import java.util.Locale;
import java.util.Set;
import okhttp3.Cookie;
import okhttp3.Headers;
import okhttp3.HttpUrl;

/** The native bridge is a client for one API, not a general network proxy. */
final class TransportPolicy {
    static final int MAX_REQUEST_BYTES = 1024 * 1024;
    static final int MAX_RESPONSE_BYTES = 2 * 1024 * 1024;
    static final int MAX_EXPORT_BYTES = 8 * 1024 * 1024;
    static final int MAX_MEDIA_BYTES = 5 * 1024 * 1024;
    static final int MAX_SOCKET_SEND_BYTES = 4096;
    static final int MAX_SOCKET_RECEIVE_BYTES = 64 * 1024;
    static final String COOKIE_NAME = "kwizbox_access";

    private static final Set<String> RESPONSE_HEADERS = new HashSet<>(Arrays.asList(
        "content-type", "content-length", "content-disposition", "cache-control",
        "date", "etag", "last-modified", "retry-after", "x-quiz-attempt-id",
        "x-session-id", "x-question-ids"
    ));
    private final HttpUrl origin;

    TransportPolicy(String apiOrigin) {
        origin = HttpUrl.get(apiOrigin);
        if (!"https".equals(origin.scheme())
            || !origin.encodedPath().equals("/") || origin.query() != null
            || origin.fragment() != null || !origin.username().isEmpty()
            || !origin.password().isEmpty()) {
            throw new IllegalArgumentException("Invalid native API origin");
        }
    }

    HttpUrl origin() { return origin; }

    HttpUrl requestUrl(String raw, String method) {
        HttpUrl url = validateUrl(raw, false);
        if (!allowedMethod(url.encodedPath(), method)) {
            throw new IllegalArgumentException("Unsupported API route or method");
        }
        if (url.encodedPath().endsWith("/chat") && url.query() != null) {
            throw new IllegalArgumentException("Duel messages belong in the request body");
        }
        for (String name : url.queryParameterNames()) {
            String lower = name.toLowerCase(Locale.ROOT);
            if (lower.equals("token") || lower.equals("access_token") || lower.equals("jwt")
                || lower.equals("authorization") || lower.equals("password")) {
                throw new IllegalArgumentException("Credentials cannot be URL parameters");
            }
        }
        return url;
    }

    HttpUrl socketUrl(String raw) {
        HttpUrl url = validateUrl(raw, true);
        if (!url.encodedPath().matches("/ws/duel/[A-Z0-9]{4,8}")) {
            throw new IllegalArgumentException("Invalid duel socket route");
        }
        for (String name : url.queryParameterNames()) {
            if (!name.equals("nickname")) {
                throw new IllegalArgumentException("Unsupported socket parameter");
            }
        }
        if (url.queryParameterValues("nickname").size() > 1) {
            throw new IllegalArgumentException("Duplicate socket nickname");
        }
        String nickname = url.queryParameter("nickname");
        if (nickname != null && (nickname.length() > 100 || containsControl(nickname))) {
            throw new IllegalArgumentException("Invalid socket nickname");
        }
        return url;
    }

    HttpUrl publicMediaUrl(String raw) {
        HttpUrl url = validateUrl(raw, false);
        if (url.query() != null || !url.encodedPath().matches(
            "/media/questions/(?:[A-Za-z0-9_-]+/)*[A-Za-z0-9][A-Za-z0-9_.-]*\\.(?:svg|png|jpe?g|webp|gif|avif)"
        )) {
            throw new IllegalArgumentException("Unsupported public image path");
        }
        return url;
    }

    static void publicMediaArguments(Set<String> names) {
        for (String name : names) {
            if (!name.equals("id") && !name.equals("url")) {
                throw new IllegalArgumentException("Public media accepts only an id and URL");
            }
        }
    }

    private HttpUrl validateUrl(String raw, boolean socket) {
        if (raw == null || raw.length() > 4096 || raw.indexOf('\\') >= 0 || containsControl(raw)) {
            throw new IllegalArgumentException("Invalid API URL");
        }
        try {
            URI uri = new URI(raw);
            String requiredScheme = socket ? "wss" : "https";
            String path = uri.getRawPath();
            // Check before HttpUrl can normalize dot segments or encoded separators.
            if (!requiredScheme.equals(uri.getScheme()) || uri.getRawUserInfo() != null
                || uri.getRawFragment() != null || uri.getHost() == null
                || !origin.host().equalsIgnoreCase(uri.getHost())
                || (uri.getPort() == -1 ? 443 : uri.getPort()) != origin.port()
                || path == null || !path.equals(uri.getPath()) || path.contains("//")
                || path.contains("/./") || path.contains("/../")
                || path.endsWith("/.") || path.endsWith("/..")) {
                throw new IllegalArgumentException("URL is outside the native API policy");
            }
            String httpRaw = socket ? "https" + raw.substring(3) : raw;
            HttpUrl parsed = HttpUrl.get(httpRaw);
            if (!sameOrigin(parsed)) throw new IllegalArgumentException("Foreign API origin");
            return parsed;
        } catch (URISyntaxException ex) {
            throw new IllegalArgumentException("Invalid API URL");
        }
    }

    boolean sameOrigin(HttpUrl url) {
        return url.isHttps() && url.host().equals(origin.host()) && url.port() == origin.port();
    }

    static boolean isAdmin(HttpUrl url) { return url.encodedPath().startsWith("/admin/"); }

    static boolean acceptsSessionCookie(HttpUrl url) {
        String path = url.encodedPath();
        return path.equals("/auth/register") || path.equals("/auth/login")
            || path.equals("/auth/guest") || path.equals("/auth/logout") || path.equals("/auth/me");
    }

    static boolean changesSession(HttpUrl url, String method) {
        String path = url.encodedPath();
        return (method.equals("POST") && path.matches("/auth/(register|login|guest|logout)"))
            || (method.equals("DELETE") && path.equals("/auth/me"))
            || (method.equals("PUT") && path.equals("/auth/me/password"));
    }

    static boolean endsSession(HttpUrl url, String method) {
        String path = url.encodedPath();
        return (method.equals("POST") && path.equals("/auth/logout"))
            || (method.equals("DELETE") && path.equals("/auth/me"))
            || (method.equals("PUT") && path.equals("/auth/me/password"));
    }

    boolean acceptCookie(HttpUrl url, Cookie cookie) {
        return sameOrigin(url) && COOKIE_NAME.equals(cookie.name()) && cookie.hostOnly()
            && cookie.domain().equals(origin.host()) && cookie.path().equals("/")
            && cookie.secure() && cookie.httpOnly() && cookie.persistent()
            && cookie.value().length() <= 8192;
    }

    static String requestHeader(String name, String value, boolean admin) {
        if (name == null || value == null || name.length() > 80 || value.length() > 8192
            || containsControl(name) || containsControl(value)) {
            throw new IllegalArgumentException("Invalid request header");
        }
        String lower = name.toLowerCase(Locale.ROOT);
        if (lower.equals("authorization")) {
            if (!admin || !value.matches("Bearer [A-Za-z0-9._~-]+")) {
                throw new IllegalArgumentException("Bearer credentials require an admin route");
            }
        } else if (lower.equals("content-type")) {
            if (!value.equalsIgnoreCase("application/json")
                && !value.equalsIgnoreCase("application/json; charset=utf-8")) {
                throw new IllegalArgumentException("Only JSON request bodies are supported");
            }
        } else if (lower.equals("x-quiz-attempt-id")) {
            if (!value.matches("[A-Fa-f0-9]{64}")) throw new IllegalArgumentException("Invalid attempt header");
        } else if (!lower.equals("accept")) {
            throw new IllegalArgumentException("Unsupported request header");
        }
        return lower;
    }

    static Headers publicHeaders(Headers headers) {
        Headers.Builder safe = new Headers.Builder();
        for (int i = 0; i < headers.size(); i++) {
            String name = headers.name(i).toLowerCase(Locale.ROOT);
            if (RESPONSE_HEADERS.contains(name)) safe.add(name, headers.value(i));
        }
        return safe.build();
    }

    private static boolean containsControl(String value) {
        for (int i = 0; i < value.length(); i++) {
            char c = value.charAt(i);
            if (c < 32 || c == 127) return true;
        }
        return false;
    }

    private static boolean allowedMethod(String path, String method) {
        if (method == null) return false;
        switch (method) {
            case "GET":
                return path.equals("/health") || path.equals("/auth/me")
                    || path.equals("/curriculum/manifest") || path.equals("/curriculum/topics")
                    || path.equals("/quiz/progress") || path.equals("/quiz/leaderboard")
                    || path.equals("/quiz/leaderboard/schools")
                    || path.equals("/quiz/challenge/subjects")
                    || path.matches("/quiz/challenge/[A-Za-z0-9]{4,8}/(questions|compare)")
                    || path.matches("/quiz/challenge/[A-Z0-9]{6}/chat")
                    || path.matches("/admin/(me|dashboard|users|questions|school-codes|leaderboard|monitor|settings|audit|admins)")
                    || path.matches("/admin/users/[0-9]+")
                    || path.matches("/admin/export/(users|leaderboard|game-history|questions)");
            case "POST":
                return path.matches("/auth/(register|login|guest|logout)")
                    || path.matches("/quiz/(pack|offline-pack|check|submit)")
                    || path.equals("/quiz/challenge/create")
                    || path.matches("/quiz/challenge/[A-Za-z0-9]{4,8}/submit")
                    || path.matches("/quiz/challenge/[A-Z0-9]{6}/chat")
                    || path.matches("/admin/(token|logout|questions|school-codes|admins)")
                    || path.matches("/admin/(users|admins)/[0-9]+/status")
                    || path.matches("/admin/questions/[0-9]+/active");
            case "PATCH":
                return path.equals("/auth/me/avatar") || path.matches("/admin/school-codes/[0-9]+");
            case "PUT":
                return path.equals("/auth/me/password") || path.matches("/admin/questions/[0-9]+")
                    || path.matches("/admin/settings/[A-Za-z0-9_-]{1,100}");
            case "DELETE":
                return path.equals("/auth/me") || path.equals("/admin/cleanup/guests")
                    || path.matches("/admin/questions/[0-9]+");
            default:
                return false;
        }
    }
}
