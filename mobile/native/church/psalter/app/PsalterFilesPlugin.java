package church.psalter.app;

import android.content.ContentResolver;
import android.content.ContentValues;
import android.net.Uri;
import android.os.Build;
import android.os.Environment;
import android.provider.MediaStore;
import android.util.Base64;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.OutputStream;

/** Saves files made in the app (PDF, PowerPoint…) to the phone's Downloads: window.Capacitor.Plugins.PsalterFiles. */
@CapacitorPlugin(name = "PsalterFiles")
public class PsalterFilesPlugin extends Plugin {
    @PluginMethod
    public void save(PluginCall call) {
        String name = call.getString("name");
        String mime = call.getString("mime", "application/octet-stream");
        String data = call.getString("data");
        if (name == null || data == null) { call.reject("Nothing to save"); return; }
        // A name only, never a path.
        name = new File(name).getName();
        try {
            byte[] bytes = Base64.decode(data, Base64.DEFAULT);
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                ContentResolver resolver = getContext().getContentResolver();
                ContentValues v = new ContentValues();
                v.put(MediaStore.Downloads.DISPLAY_NAME, name);
                v.put(MediaStore.Downloads.MIME_TYPE, mime);
                Uri uri = resolver.insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, v);
                if (uri == null) throw new IOException("Downloads is not available");
                try (OutputStream out = resolver.openOutputStream(uri)) {
                    if (out == null) throw new IOException("Downloads is not available");
                    out.write(bytes);
                }
            } else {
                // Android 9 and older: the app's own Download folder (needs no permission).
                File dir = getContext().getExternalFilesDir(Environment.DIRECTORY_DOWNLOADS);
                if (dir == null) throw new IOException("Storage is not available");
                try (FileOutputStream out = new FileOutputStream(new File(dir, name))) { out.write(bytes); }
            }
            JSObject o = new JSObject();
            o.put("name", name);
            call.resolve(o);
        } catch (Exception e) {
            call.reject("The file could not be saved: " + e.getMessage());
        }
    }
}
