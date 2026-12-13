package com.kwizbox.app;

import java.io.IOException;
import java.util.concurrent.TimeUnit;
import okhttp3.ConnectionPool;
import okhttp3.CookieJar;
import okhttp3.Dispatcher;
import okhttp3.OkHttpClient;
import okhttp3.MediaType;
import okhttp3.RequestBody;
import okhttp3.Response;
import okio.BufferedSink;

/** Shared production configuration; integration tests use this same factory. */
final class NativeHttpClient {
    private static final MediaType JSON = MediaType.get("application/json; charset=utf-8");
    private NativeHttpClient() {}

    /** Even a 503/Retry-After:0 follow-up must not replay a state-changing call. */
    static RequestBody jsonBody(byte[] bytes) {
        return new RequestBody() {
            @Override public MediaType contentType() { return JSON; }
            @Override public long contentLength() { return bytes.length; }
            @Override public boolean isOneShot() { return true; }
            @Override public void writeTo(BufferedSink sink) throws IOException { sink.write(bytes); }
        };
    }

    static OkHttpClient create() {
        Dispatcher dispatcher = new Dispatcher();
        dispatcher.setMaxRequests(8);
        dispatcher.setMaxRequestsPerHost(8);
        return new OkHttpClient.Builder()
            .dispatcher(dispatcher)
            .connectionPool(new ConnectionPool(4, 5, TimeUnit.MINUTES))
            .cookieJar(CookieJar.NO_COOKIES)
            .followRedirects(false)
            .followSslRedirects(false)
            .retryOnConnectionFailure(false)
            .connectTimeout(15, TimeUnit.SECONDS)
            .readTimeout(30, TimeUnit.SECONDS)
            .writeTimeout(30, TimeUnit.SECONDS)
            .callTimeout(45, TimeUnit.SECONDS)
            .addNetworkInterceptor(chain -> {
                Response response = chain.proceed(chain.request());
                // Rejecting an error/redirect must not first install its session cookie.
                if (response.code() < 200 || response.code() >= 300) {
                    return response.newBuilder().removeHeader("Set-Cookie").removeHeader("Set-Cookie2").build();
                }
                return response;
            })
            .build();
    }
}
