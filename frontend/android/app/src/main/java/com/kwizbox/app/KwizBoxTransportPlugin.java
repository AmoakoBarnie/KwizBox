package com.kwizbox.app;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.HashSet;
import java.util.Iterator;
import java.util.List;
import java.util.Map;
import okhttp3.Call;
import okhttp3.Callback;
import okhttp3.Headers;
import okhttp3.HttpUrl;
import okhttp3.OkHttpClient;
import okhttp3.Request;
import okhttp3.RequestBody;
import okhttp3.Response;
import okhttp3.ResponseBody;
import okhttp3.WebSocket;
import okhttp3.WebSocketListener;
import okio.ByteString;
import org.json.JSONObject;

/**
 * Restricted native HTTP + WSS transport for the bundled Android application.
 * User credentials stay in a private native jar; Set-Cookie never crosses the bridge.
 * No global fetch patch, WebView CookieManager, custom TLS trust, or automatic retry.
 */
@CapacitorPlugin(name = "KwizBoxTransport")
public final class KwizBoxTransportPlugin extends Plugin {
    private static final int MAX_REQUESTS = 16;
    private static final int MAX_MEDIA_REQUESTS = 2;
    private static final int MAX_SOCKETS = 2;
    private static final long MAX_SOCKET_QUEUE_BYTES = 64 * 1024;
    private final Object pendingLock = new Object();
    private final Map<String, PendingRequest> requests = new HashMap<>();
    private final Map<String, PendingSocket> sockets = new HashMap<>();
    private PendingRequest sessionTransition;
    private TransportPolicy policy;
    private SessionCookies session;
    private OkHttpClient client;
    private PublicMedia publicMedia;
    private volatile boolean paused;
    private volatile boolean destroyed;

    @Override public void load() {
        policy = new TransportPolicy(BuildConfig.KWIZBOX_API_ORIGIN);
        session = new SessionCookies(policy, new EncryptedSessionPersistence(getContext(), policy.origin().toString()));
        client = NativeHttpClient.create();
        publicMedia = new PublicMedia(policy, client);
    }

    @PluginMethod public void getPublicMedia(PluginCall call) {
        PendingRequest pending = null;
        try {
            requireRunning();
            HashSet<String> fields = new HashSet<>();
            Iterator<String> keys = call.getData().keys();
            while (keys.hasNext()) fields.add(keys.next());
            TransportPolicy.publicMediaArguments(fields);
            String id = requireId(call);
            // The scope supplies only cancellation/generation fencing. PublicMedia's
            // client independently uses NO_COOKIES and cannot load or save this session.
            pending = new PendingRequest(id, call, session.scope(false, false), true);
            pending.network = publicMedia.newCall(call.getString("url"));
            synchronized (pendingLock) {
                int mediaCount = 0;
                for (PendingRequest request : requests.values()) if (request.media) mediaCount++;
                if (destroyed || requests.size() >= MAX_REQUESTS || mediaCount >= MAX_MEDIA_REQUESTS || requests.containsKey(id)) {
                    throw new IllegalArgumentException("Request capacity exceeded or duplicate request id");
                }
                requests.put(id, pending);
            }
            PendingRequest active = pending;
            pending.network.enqueue(new Callback() {
                @Override public void onFailure(Call network, IOException error) {
                    finishRequest(active);
                    if (destroyed) return;
                    if (network.isCanceled() || !active.scope.isCurrent()) {
                        active.call.reject("Request cancelled", "CANCELLED");
                    } else {
                        active.call.reject("Public image request failed", "NETWORK_ERROR");
                    }
                }

                @Override public void onResponse(Call network, Response response) {
                    try (Response closeable = response) {
                        if (destroyed || network.isCanceled() || !active.scope.isCurrent()) {
                            active.call.reject("Request cancelled", "CANCELLED");
                            return;
                        }
                        PublicMedia.Image media = PublicMedia.read(response);
                        if (destroyed || network.isCanceled() || !active.scope.isCurrent()) {
                            active.call.reject("Request cancelled", "CANCELLED");
                            return;
                        }
                        JSObject headers = new JSObject();
                        headers.put("content-type", media.contentType);
                        headers.put("content-length", Integer.toString(media.length));
                        JSObject result = new JSObject();
                        result.put("status", 200);
                        result.put("headers", headers);
                        result.put("base64", media.base64);
                        finishRequest(active);
                        active.call.resolve(result);
                    } catch (PublicMedia.MediaException ex) {
                        active.call.reject(ex.getMessage(), ex.code);
                    } catch (IOException ex) {
                        active.call.reject(network.isCanceled() ? "Request cancelled" : "Could not read public image",
                            network.isCanceled() ? "CANCELLED" : "NETWORK_ERROR");
                    } finally {
                        finishRequest(active);
                    }
                }
            });
        } catch (IllegalArgumentException | IllegalStateException ex) {
            if (pending != null) {
                cancel(pending);
                finishRequest(pending);
            }
            call.reject(ex.getMessage(), "INVALID_MEDIA_REQUEST");
        }
    }

    @PluginMethod public void request(PluginCall call) {
        PendingRequest pending = null;
        try {
            requireRunning();
            String id = requireId(call);
            String method = call.getString("method", "GET");
            HttpUrl url = policy.requestUrl(call.getString("url"), method);
            boolean admin = TransportPolicy.isAdmin(url);
            boolean changesSession = TransportPolicy.changesSession(url, method);
            synchronized (pendingLock) {
                if (!admin && !changesSession && sessionTransition != null) {
                    throw new IllegalStateException("Session is changing; retry after sign-in completes");
                }
            }
            String body = call.getString("body");
            if (call.getData().has("body") && !call.getData().isNull("body") && body == null) {
                throw new IllegalArgumentException("Request body must be a string");
            }
            byte[] bytes = body == null ? new byte[0] : body.getBytes(StandardCharsets.UTF_8);
            if (bytes.length > TransportPolicy.MAX_REQUEST_BYTES) throw new IllegalArgumentException("Request body is too large");
            if ((method.equals("GET") || method.equals("HEAD")) && body != null) {
                throw new IllegalArgumentException("A read request cannot contain a body");
            }
            Request.Builder builder = new Request.Builder().url(url).header("Accept", "application/json");
            JSObject headers = call.getObject("headers");
            if (headers == null && call.getData().has("headers") && !call.getData().isNull("headers")) {
                throw new IllegalArgumentException("Request headers must be an object");
            }
            if (headers != null) {
                if (headers.length() > 8) throw new IllegalArgumentException("Too many request headers");
                Iterator<String> names = headers.keys();
                while (names.hasNext()) {
                    String name = names.next();
                    Object value = headers.opt(name);
                    if (!(value instanceof String)) throw new IllegalArgumentException("Header value must be a string");
                    builder.header(TransportPolicy.requestHeader(name, (String) value, admin), (String) value);
                }
            }
            RequestBody requestBody = null;
            if (body != null || method.equals("POST") || method.equals("PUT") || method.equals("PATCH") || method.equals("DELETE")) {
                requestBody = NativeHttpClient.jsonBody(bytes);
            }
            builder.method(method, requestBody);
            if (changesSession) session.beginTransition();
            SessionCookies.Scope scope = session.scope(!admin, !admin && TransportPolicy.acceptsSessionCookie(url));
            pending = new PendingRequest(id, call, scope);
            if (changesSession) {
                synchronized (pendingLock) { sessionTransition = pending; }
                cancelAllRequests();
                closeAllSockets(1000, "Session changing");
            }
            OkHttpClient scopedClient = client.newBuilder().cookieJar(scope).build();
            pending.network = scopedClient.newCall(builder.build());
            synchronized (pendingLock) {
                if (destroyed || requests.size() >= MAX_REQUESTS || requests.containsKey(id)) {
                    throw new IllegalArgumentException("Request capacity exceeded or duplicate request id");
                }
                requests.put(id, pending);
            }
            final PendingRequest active = pending;
            pending.network.enqueue(new Callback() {
                @Override public void onFailure(Call network, IOException error) {
                    finishRequest(active);
                    if (destroyed) return;
                    if (network.isCanceled() || !active.scope.isCurrent()) {
                        active.call.reject("Request cancelled", "CANCELLED");
                    } else if (active.scope.hasPersistenceFailure()) {
                        active.call.reject("Could not safely update the saved session. Please try again.", "SESSION_STORAGE_ERROR");
                    } else {
                        active.call.reject("Network request failed", "NETWORK_ERROR");
                    }
                }

                @Override public void onResponse(Call network, Response response) {
                    try (Response closeable = response) {
                        if (!active.scope.isCurrent() || network.isCanceled()) {
                            active.call.reject("Request cancelled", "CANCELLED");
                            return;
                        }
                        if (active.scope.hasPersistenceFailure()) {
                            active.call.reject("Could not safely update the saved session. Please try again.", "SESSION_STORAGE_ERROR");
                            return;
                        }
                        if (response.code() >= 300 && response.code() < 400) {
                            active.call.reject("API redirects are not permitted", "REDIRECT_BLOCKED");
                            return;
                        }
                        int limit = url.encodedPath().startsWith("/admin/export/")
                            ? TransportPolicy.MAX_EXPORT_BYTES : TransportPolicy.MAX_RESPONSE_BYTES;
                        String text = readBody(response.body(), limit);
                        if (!active.scope.isCurrent() || network.isCanceled()) {
                            active.call.reject("Request cancelled", "CANCELLED");
                            return;
                        }
                        boolean expiredSession = response.code() == 401 && method.equals("GET")
                            && url.encodedPath().equals("/auth/me");
                        if ((response.isSuccessful() && TransportPolicy.endsSession(url, method)) || expiredSession) {
                            if (!active.scope.clearIfCurrent()) {
                                active.call.reject("Request cancelled", "CANCELLED");
                                return;
                            }
                            cancelStaleRequests(active);
                            closeStaleSockets();
                            if (active.scope.hasPersistenceFailure()) {
                                active.call.reject("Could not safely clear the saved session. Please try again.", "SESSION_STORAGE_ERROR");
                                return;
                            }
                        }
                        JSObject result = new JSObject();
                        result.put("status", response.code());
                        result.put("body", text);
                        JSObject publicHeaders = new JSObject();
                        Headers safe = TransportPolicy.publicHeaders(response.headers());
                        for (String name : safe.names()) publicHeaders.put(name, safe.get(name));
                        result.put("headers", publicHeaders);
                        // A resolved sign-in may immediately trigger /auth/me or a duel connect.
                        finishRequest(active);
                        active.call.resolve(result);
                    } catch (ResponseTooLargeException ex) {
                        active.call.reject("API response is too large", "RESPONSE_TOO_LARGE");
                    } catch (IOException ex) {
                        active.call.reject(network.isCanceled() ? "Request cancelled" : "Could not read API response",
                            network.isCanceled() ? "CANCELLED" : "NETWORK_ERROR");
                    } finally {
                        finishRequest(active);
                    }
                }
            });
        } catch (IllegalArgumentException | IllegalStateException ex) {
            if (pending != null) {
                pending.scope.cancel();
                if (pending.network != null) pending.network.cancel();
                finishRequest(pending);
            }
            call.reject(ex.getMessage(), "INVALID_REQUEST");
        }
    }

    @PluginMethod public void cancelRequest(PluginCall call) {
        try {
            String id = requireId(call);
            PendingRequest pending;
            synchronized (pendingLock) { pending = requests.remove(id); }
            if (pending != null) {
                cancel(pending);
                finishRequest(pending);
            }
            call.resolve();
        } catch (IllegalArgumentException ex) {
            call.reject(ex.getMessage(), "INVALID_REQUEST");
        }
    }

    @PluginMethod public void clearSession(PluginCall call) {
        boolean erased = session.clear();
        cancelAllRequests();
        closeAllSockets(1000, "Session ended");
        if (erased) call.resolve();
        else call.reject("Could not safely clear the saved session. Please try again.", "SESSION_STORAGE_ERROR");
    }

    @PluginMethod public void connectSocket(PluginCall call) {
        PendingSocket pending = null;
        try {
            requireRunning();
            if (paused) throw new IllegalStateException("App is paused");
            String id = requireId(call);
            HttpUrl url = policy.socketUrl(call.getString("url"));
            pending = new PendingSocket(id, session.scope(true, false));
            synchronized (pendingLock) {
                if (destroyed || paused || sessionTransition != null
                    || sockets.size() >= MAX_SOCKETS || sockets.containsKey(id)) {
                    throw new IllegalArgumentException("Socket capacity exceeded or duplicate socket id");
                }
                sockets.put(id, pending);
            }
            PendingSocket active = pending;
            // CookieJar is used by OkHttp's HTTP upgrade, just as it is for API requests.
            pending.socket = client.newBuilder().cookieJar(pending.scope).build().newWebSocket(
                new Request.Builder().url(url).build(), new WebSocketListener() {
                    @Override public void onOpen(WebSocket socket, Response response) {
                        active.socket = socket;
                        if (!socketCurrent(active)) { socket.cancel(); return; }
                        emit(active.id, "open", null, null, null);
                    }

                    @Override public void onMessage(WebSocket socket, String text) {
                        if (!socketCurrent(active)) return;
                        if (text.getBytes(StandardCharsets.UTF_8).length > TransportPolicy.MAX_SOCKET_RECEIVE_BYTES) {
                            finishSocket(active, "Socket message is too large", 1009, true);
                            return;
                        }
                        emit(active.id, "message", text, null, null);
                    }

                    @Override public void onMessage(WebSocket socket, ByteString bytes) {
                        finishSocket(active, "Binary socket messages are unsupported", 1003, true);
                    }

                    @Override public void onClosing(WebSocket socket, int code, String reason) {
                        socket.close(code, reason);
                    }

                    @Override public void onClosed(WebSocket socket, int code, String reason) {
                        finishSocket(active, "Socket closed", code, false);
                    }

                    @Override public void onFailure(WebSocket socket, Throwable failure, Response response) {
                        if (response != null && response.body() != null) response.close();
                        if (!socketCurrent(active)) return;
                        emit(active.id, "error", null, null, "Socket connection failed");
                        finishSocket(active, "Socket connection failed", 1006, true);
                    }
                });
            if (!socketCurrent(pending)) pending.socket.cancel();
            call.resolve();
        } catch (IllegalArgumentException | IllegalStateException ex) {
            if (pending != null) finishSocket(pending, "Socket connection cancelled", 1006, true);
            call.reject(ex.getMessage(), "INVALID_SOCKET");
        }
    }

    @PluginMethod public void sendSocket(PluginCall call) {
        try {
            String id = requireId(call);
            String data = call.getString("data");
            if (data == null || data.getBytes(StandardCharsets.UTF_8).length > TransportPolicy.MAX_SOCKET_SEND_BYTES) {
                throw new IllegalArgumentException("Invalid or oversized socket message");
            }
            JSONObject message = new JSONObject(data);
            String type = message.optString("type");
            if (!type.equals("ping") && !type.equals("progress") && !type.equals("finished")) {
                throw new IllegalArgumentException("Unsupported duel message type");
            }
            PendingSocket pending;
            synchronized (pendingLock) { pending = sockets.get(id); }
            if (pending == null || !socketCurrent(pending) || pending.socket == null
                || pending.socket.queueSize() + data.getBytes(StandardCharsets.UTF_8).length > MAX_SOCKET_QUEUE_BYTES
                || !pending.socket.send(data)) {
                throw new IllegalStateException("Socket is unavailable");
            }
            call.resolve();
        } catch (Exception ex) {
            call.reject("Invalid message or unavailable socket", "SOCKET_SEND_FAILED");
        }
    }

    @PluginMethod public void closeSocket(PluginCall call) {
        try {
            String id = requireId(call);
            PendingSocket pending;
            synchronized (pendingLock) { pending = sockets.get(id); }
            if (pending != null) finishSocket(pending, "Socket closed", 1000, true);
            call.resolve();
        } catch (IllegalArgumentException ex) {
            call.reject(ex.getMessage(), "INVALID_SOCKET");
        }
    }

    @Override protected void handleOnPause() {
        paused = true;
        closeAllSockets(1001, "App paused");
    }

    @Override protected void handleOnResume() { paused = false; }

    @Override protected void handleOnDestroy() {
        destroyed = true;
        cancelAllRequests();
        closeAllSockets(1001, "App closed");
        if (client != null) {
            client.dispatcher().executorService().shutdown();
            client.connectionPool().evictAll();
        }
        // Keep only encrypted persistent state for the next app launch.
    }

    private void requireRunning() {
        if (destroyed || client == null) throw new IllegalStateException("Native transport is unavailable");
    }

    private String requireId(PluginCall call) {
        String id = call.getString("id");
        if (id == null || !id.matches("[A-Za-z0-9_-]{1,80}")) throw new IllegalArgumentException("Invalid request id");
        return id;
    }

    private void finishRequest(PendingRequest pending) {
        synchronized (pendingLock) {
            if (requests.get(pending.id) == pending) requests.remove(pending.id);
            if (sessionTransition == pending) sessionTransition = null;
        }
    }

    private void cancel(PendingRequest pending) {
        pending.scope.cancel();
        if (pending.network != null) pending.network.cancel();
    }

    private void cancelAllRequests() {
        List<PendingRequest> copy;
        synchronized (pendingLock) {
            copy = new ArrayList<>(requests.values());
            requests.clear();
        }
        for (PendingRequest pending : copy) cancel(pending);
    }

    private void cancelStaleRequests(PendingRequest completed) {
        List<PendingRequest> copy;
        synchronized (pendingLock) { copy = new ArrayList<>(requests.values()); }
        for (PendingRequest pending : copy) {
            if (pending != completed && !pending.scope.isCurrent()) {
                cancel(pending);
                finishRequest(pending);
            }
        }
    }

    private boolean socketCurrent(PendingSocket pending) {
        synchronized (pendingLock) {
            if (destroyed || paused || sockets.get(pending.id) != pending) return false;
        }
        return pending.scope.isCurrent();
    }

    private void finishSocket(PendingSocket pending, String reason, int code, boolean cancel) {
        synchronized (pendingLock) {
            if (sockets.get(pending.id) != pending) return;
            sockets.remove(pending.id);
        }
        pending.scope.cancel();
        if (cancel && pending.socket != null) pending.socket.cancel();
        emit(pending.id, "close", null, code, reason);
    }

    private void closeAllSockets(int code, String reason) {
        List<PendingSocket> copy;
        synchronized (pendingLock) { copy = new ArrayList<>(sockets.values()); }
        for (PendingSocket pending : copy) finishSocket(pending, reason, code, true);
    }

    private void closeStaleSockets() {
        List<PendingSocket> copy;
        synchronized (pendingLock) { copy = new ArrayList<>(sockets.values()); }
        for (PendingSocket pending : copy) {
            if (!pending.scope.isCurrent()) finishSocket(pending, "Session ended", 1000, true);
        }
    }

    private void emit(String id, String type, String data, Integer code, String reason) {
        if (destroyed) return;
        JSObject event = new JSObject();
        event.put("id", id);
        event.put("type", type);
        if (data != null) event.put("data", data);
        if (code != null) event.put("code", code);
        if (reason != null) event.put("reason", reason);
        notifyListeners("socketEvent", event);
    }

    private static String readBody(ResponseBody body, int limit) throws IOException {
        if (body == null) return "";
        if (body.contentLength() > limit) throw new ResponseTooLargeException();
        try (InputStream input = body.byteStream(); ByteArrayOutputStream output = new ByteArrayOutputStream()) {
            byte[] buffer = new byte[8192];
            int count;
            int total = 0;
            while ((count = input.read(buffer)) != -1) {
                total += count;
                if (total > limit) throw new ResponseTooLargeException();
                output.write(buffer, 0, count);
            }
            return new String(output.toByteArray(), StandardCharsets.UTF_8);
        }
    }

    private static final class PendingRequest {
        final String id;
        final PluginCall call;
        final SessionCookies.Scope scope;
        final boolean media;
        Call network;

        PendingRequest(String id, PluginCall call, SessionCookies.Scope scope) {
            this(id, call, scope, false);
        }

        PendingRequest(String id, PluginCall call, SessionCookies.Scope scope, boolean media) {
            this.id = id;
            this.call = call;
            this.scope = scope;
            this.media = media;
        }
    }

    private static final class PendingSocket {
        final String id;
        final SessionCookies.Scope scope;
        volatile WebSocket socket;

        PendingSocket(String id, SessionCookies.Scope scope) {
            this.id = id;
            this.scope = scope;
        }
    }

    private static final class ResponseTooLargeException extends IOException {}
}
