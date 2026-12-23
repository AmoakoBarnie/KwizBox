package com.kwizbox.app;

import android.app.Activity;
import android.content.ClipData;
import android.content.Intent;
import android.net.Uri;
import android.util.Base64;
import androidx.activity.result.ActivityResult;
import androidx.core.content.FileProvider;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.ActivityCallback;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.File;
import java.io.FileOutputStream;
import java.io.OutputStream;

/** Only exports caller-supplied bytes. No file paths or destination URIs from JS. */
@CapacitorPlugin(name = "KwizBoxExports")
public final class KwizBoxExportsPlugin extends Plugin {
    private static byte[] decode(String input) {
        if (input == null || input.length() > 11184812) throw new IllegalArgumentException();
        byte[] bytes = Base64.decode(input, Base64.NO_WRAP);
        if (bytes.length > 8 * 1024 * 1024) throw new IllegalArgumentException();
        return bytes;
    }

    private volatile byte[] pending;

    @PluginMethod public void save(PluginCall call) {
        if (pending != null) { call.reject("Finish the current download first."); return; }
        String name = call.getString("filename", "").replaceAll("[^a-zA-Z0-9._-]", "_");
        String mime;
        if (name.endsWith(".png")) mime = "image/png";
        else if (name.endsWith(".csv")) mime = "text/csv";
        else if (name.endsWith(".json")) mime = "application/json";
        else { call.reject("Unsupported export format."); return; }
        try {
            pending = decode(call.getString("data"));
            // Avoid putting a large or private export in Android saved activity state.
            call.getData().remove("data");
            Intent intent = new Intent(Intent.ACTION_CREATE_DOCUMENT)
                .addCategory(Intent.CATEGORY_OPENABLE).setType(mime).putExtra(Intent.EXTRA_TITLE, name);
            startActivityForResult(call, intent, "saveSelected");
        } catch (Exception e) {
            pending = null;
            call.reject("Could not open the file picker.");
        }
    }

    @ActivityCallback private void saveSelected(PluginCall call, ActivityResult result) {
        byte[] bytes = pending;
        pending = null;
        if (call == null) return;
        if (result.getResultCode() != Activity.RESULT_OK) {
            JSObject response = new JSObject();
            response.put("cancelled", true);
            call.resolve(response);
            return;
        }
        Uri uri = result.getData() == null ? null : result.getData().getData();
        if (bytes == null || uri == null || !"content".equals(uri.getScheme())) {
            call.reject("Please retry the download.");
            return;
        }
        getBridge().execute(() -> {
            try {
                try (OutputStream output = getContext().getContentResolver().openOutputStream(uri, "wt")) {
                    output.write(bytes);
                }
                call.resolve();
            } catch (Exception e) { call.reject("Could not write the file."); }
        });
    }

    @PluginMethod public void share(PluginCall call) {
        try {
            Intent send = new Intent(Intent.ACTION_SEND).setType("text/plain")
                .putExtra(Intent.EXTRA_TEXT, call.getString("text", ""));
            String png = call.getString("png");
            if (png != null) {
                File dir = new File(getContext().getCacheDir(), "kwizbox");
                dir.mkdirs();
                File[] old = dir.listFiles((folder, name) -> name.startsWith("result-") && name.endsWith(".png"));
                if (old != null) for (File f : old) {
                    if (f.lastModified() < System.currentTimeMillis() - 86400000L) f.delete();
                }
                File image = File.createTempFile("result-", ".png", dir);
                try (FileOutputStream out = new FileOutputStream(image)) { out.write(decode(png)); }
                Uri uri = FileProvider.getUriForFile(getContext(), getContext().getPackageName() + ".fileprovider", image);
                send.setType("image/png").putExtra(Intent.EXTRA_STREAM, uri)
                    .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
                send.setClipData(ClipData.newRawUri("KwizBox result", uri));
            }
            getActivity().startActivity(Intent.createChooser(send, "Share result"));
            call.resolve();
        } catch (Exception e) { call.reject("Could not open sharing."); }
    }
}
