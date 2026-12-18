package app.musiconline.androidauto;

import org.json.JSONArray;
import org.json.JSONObject;

/** Last album list sent by the web app; kept in memory while the app process lives. */
final class AutoCatalog {
    private static JSONArray albums = new JSONArray();

    static synchronized void set(JSONArray next) {
        albums = next;
    }

    static synchronized JSONArray albums() {
        return albums;
    }

    static synchronized JSONObject album(String id) {
        for (int i = 0; i < albums.length(); i++) {
            JSONObject album = albums.optJSONObject(i);
            if (album != null && id.equals(album.optString("id"))) return album;
        }
        return null;
    }
}
