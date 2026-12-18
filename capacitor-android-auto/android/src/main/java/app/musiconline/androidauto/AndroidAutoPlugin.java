package app.musiconline.androidauto;

import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import org.json.JSONArray;

/** Bridge between the web player and Android Auto: the web app owns the library and playback. */
@CapacitorPlugin(name = "AndroidAuto")
public class AndroidAutoPlugin extends Plugin {
    static AndroidAutoPlugin instance;

    @Override
    public void load() {
        instance = this;
    }

    @Override
    protected void handleOnDestroy() {
        if (instance == this) instance = null;
    }

    static void emit(String event, JSObject data) {
        AndroidAutoPlugin plugin = instance;
        if (plugin != null) plugin.notifyListeners(event, data, true);
    }

    @PluginMethod
    public void setCatalog(PluginCall call) {
        JSArray albums = call.getArray("albums");
        AutoCatalog.set(albums == null ? new JSONArray() : albums);
        MusicBrowserService.refresh();
        call.resolve();
    }

    @PluginMethod
    public void setNowPlaying(PluginCall call) {
        MusicBrowserService.nowPlaying(
            call.getString("title", ""),
            call.getString("artist", ""),
            call.getString("album", ""),
            call.getString("cover"),
            call.getString("state", "none"),
            call.getDouble("duration", 0.0),
            call.getDouble("position", 0.0)
        );
        call.resolve();
    }
}
