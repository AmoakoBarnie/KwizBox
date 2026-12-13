package com.kwizbox.app;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.util.Arrays;
import java.util.HashSet;
import java.util.Locale;
import java.util.Set;
import java.util.concurrent.TimeUnit;
import okhttp3.Authenticator;
import okhttp3.Call;
import okhttp3.CookieJar;
import okhttp3.OkHttpClient;
import okhttp3.Request;
import okhttp3.Response;
import okhttp3.ResponseBody;
import okio.ByteString;

/** Anonymous public images only; this class never receives the session jar or caller headers. */
final class PublicMedia {
    private static final Set<String> IMAGE_TYPES = new HashSet<>(Arrays.asList(
        "image/svg+xml", "image/png", "image/jpeg", "image/webp", "image/gif", "image/avif"
    ));
    private final TransportPolicy policy;
    private final OkHttpClient client;

    PublicMedia(TransportPolicy policy, OkHttpClient base) {
        this.policy = policy;
        this.client = base.newBuilder()
            .cookieJar(CookieJar.NO_COOKIES)
            .authenticator(Authenticator.NONE)
            .proxyAuthenticator(Authenticator.NONE)
            .cache(null)
            .followRedirects(false)
            .followSslRedirects(false)
            .retryOnConnectionFailure(false)
            .callTimeout(20, TimeUnit.SECONDS)
            .build();
    }

    Call newCall(String url) {
        return client.newCall(new Request.Builder()
            .url(policy.publicMediaUrl(url))
            .get()
            .header("Accept", "image/svg+xml,image/png,image/jpeg,image/webp,image/gif,image/avif")
            .build());
    }

    static Image read(Response response) throws IOException {
        if (response.code() >= 300 && response.code() < 400) {
            throw new MediaException("Public image redirects are not permitted", "REDIRECT_BLOCKED");
        }
        if (response.code() != 200) throw new MediaException("Public image request failed", "MEDIA_HTTP_ERROR");
        String contentType = response.header("Content-Type", "").split(";", 2)[0].trim().toLowerCase(Locale.ROOT);
        if (!IMAGE_TYPES.contains(contentType)) {
            throw new MediaException("Public image has an unsupported content type", "INVALID_MEDIA_TYPE");
        }
        ResponseBody body = response.body();
        if (body == null) throw new MediaException("Public image is empty", "INVALID_MEDIA_BODY");
        if (body.contentLength() > TransportPolicy.MAX_MEDIA_BYTES) {
            throw new MediaException("Public image exceeds the 5 MiB limit", "MEDIA_TOO_LARGE");
        }
        // OkHttp's transparent gzip decoding precedes this stream. Count decoded bytes,
        // including unknown-length/chunked responses, rather than trusting Content-Length.
        try (InputStream input = body.byteStream(); ByteArrayOutputStream output = new ByteArrayOutputStream()) {
            byte[] buffer = new byte[8192];
            int total = 0;
            int count;
            while ((count = input.read(buffer)) != -1) {
                total += count;
                if (total > TransportPolicy.MAX_MEDIA_BYTES) {
                    throw new MediaException("Public image exceeds the 5 MiB limit", "MEDIA_TOO_LARGE");
                }
                output.write(buffer, 0, count);
            }
            if (total == 0) throw new MediaException("Public image is empty", "INVALID_MEDIA_BODY");
            return new Image(contentType, output.toByteArray());
        }
    }

    static final class Image {
        final String contentType;
        final int length;
        final String base64;

        Image(String contentType, byte[] bytes) {
            this.contentType = contentType;
            this.length = bytes.length;
            this.base64 = ByteString.of(bytes).base64();
        }
    }

    static final class MediaException extends IOException {
        final String code;

        MediaException(String message, String code) {
            super(message);
            this.code = code;
        }
    }
}
