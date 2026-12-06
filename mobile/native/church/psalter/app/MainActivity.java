package church.psalter.app;

import android.os.Bundle;

import com.getcapacitor.BridgeActivity;

/** Replaces the MainActivity that `npx cap add android` generates, to add Psalter's own plugin (the hub). */
public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(PsalterHubPlugin.class);
        super.onCreate(savedInstanceState);
    }
}
