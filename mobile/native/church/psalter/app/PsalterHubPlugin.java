package church.psalter.app;

import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/** Lets the Psalter pages switch the built-in hub (HubServer) on and off: window.Capacitor.Plugins.PsalterHub. */
@CapacitorPlugin(name = "PsalterHub")
public class PsalterHubPlugin extends Plugin {
    private static final int PORT = 8090;

    @PluginMethod
    public void start(PluginCall call) {
        try {
            HubServer.start(getContext().getApplicationContext(), PORT);
            call.resolve(info());
        } catch (Exception e) {
            call.reject("Port " + PORT + " is busy or the network is off (" + e.getMessage() + ")");
        }
    }

    @PluginMethod
    public void stop(PluginCall call) {
        HubServer.stop();
        call.resolve(info());
    }

    @PluginMethod
    public void status(PluginCall call) {
        call.resolve(info());
    }

    private JSObject info() {
        JSObject o = new JSObject();
        o.put("running", HubServer.isRunning());
        JSArray ips = new JSArray();
        for (String ip : HubServer.lanAddresses()) ips.put(ip);
        o.put("ips", ips);
        o.put("port", PORT);
        return o;
    }
}
