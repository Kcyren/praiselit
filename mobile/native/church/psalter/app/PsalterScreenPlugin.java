package church.psalter.app;

import android.graphics.Color;
import android.graphics.drawable.ColorDrawable;
import android.os.Build;
import android.view.Window;
import android.view.WindowManager;

import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsCompat;
import androidx.core.view.WindowInsetsControllerCompat;

import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/**
 * Hides the phone's own bars (time, battery, navigation) so they don't show on a shared screen.
 * mode "slides": only slides show, edge to edge, also beside the camera.
 * mode "bars":   the bars are hidden, the app keeps clear of the camera (phone held sideways).
 * mode "off":    the normal screen.
 */
@CapacitorPlugin(name = "PsalterScreen")
public class PsalterScreenPlugin extends Plugin {
    private String mode = "off";
    private String color = null;

    @PluginMethod
    public void set(PluginCall call) {
        mode = call.getString("mode", "off");
        color = call.getString("color");
        getActivity().runOnUiThread(() -> {
            apply();
            call.resolve();
        });
    }

    /** Coming back from another app or the lock screen: Android may have shown the bars again. */
    @Override
    protected void handleOnResume() {
        super.handleOnResume();
        if (!"off".equals(mode)) getActivity().runOnUiThread(this::apply);
    }

    private void apply() {
        if (getActivity() == null) return;
        Window window = getActivity().getWindow();
        boolean slides = "slides".equals(mode);

        // The strip beside the camera takes the app's colour (black behind slides).
        try {
            if (slides) window.setBackgroundDrawable(new ColorDrawable(Color.BLACK));
            else if (color != null) window.setBackgroundDrawable(new ColorDrawable(Color.parseColor(color)));
        } catch (IllegalArgumentException ignored) {
            // Not a colour: keep the one there is.
        }

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
            WindowManager.LayoutParams p = window.getAttributes();
            p.layoutInDisplayCutoutMode = !slides
                ? WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_DEFAULT
                : Build.VERSION.SDK_INT >= Build.VERSION_CODES.R
                    ? WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_ALWAYS
                    : WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES;
            window.setAttributes(p);
        }
        WindowCompat.setDecorFitsSystemWindows(window, !slides);

        WindowInsetsControllerCompat bars = WindowCompat.getInsetsController(window, window.getDecorView());
        if ("off".equals(mode)) {
            bars.show(WindowInsetsCompat.Type.systemBars());
        } else {
            // A swipe from the edge shows the bars for a moment, then they hide again.
            bars.setSystemBarsBehavior(WindowInsetsControllerCompat.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE);
            bars.hide(WindowInsetsCompat.Type.systemBars());
        }
    }
}
