package church.psalter.app;

import android.os.Bundle;
import android.webkit.WebView;

import androidx.activity.OnBackPressedCallback;

import com.getcapacitor.BridgeActivity;

/** Replaces the MainActivity that `npx cap add android` generates, to add Psalter's own plugin (the hub). */
public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(PsalterHubPlugin.class);
        super.onCreate(savedInstanceState);

        // The back button / back swipe goes to the previous screen in the app, like a browser's back,
        // instead of closing the app. On the first screen it only sends the app to the background
        // (it keeps running: a live session or the tablet hub isn't cut off).
        getOnBackPressedDispatcher().addCallback(this, new OnBackPressedCallback(true) {
            @Override
            public void handleOnBackPressed() {
                WebView web = getBridge() != null ? getBridge().getWebView() : null;
                if (web != null && web.canGoBack()) web.goBack();
                else moveTaskToBack(true);
            }
        });
    }
}
