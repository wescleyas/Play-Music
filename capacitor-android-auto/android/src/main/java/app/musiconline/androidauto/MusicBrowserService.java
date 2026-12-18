package app.musiconline.androidauto;

import android.net.Uri;
import android.os.Bundle;
import android.support.v4.media.MediaBrowserCompat.MediaItem;
import android.support.v4.media.MediaDescriptionCompat;
import android.support.v4.media.MediaMetadataCompat;
import android.support.v4.media.session.MediaSessionCompat;
import android.support.v4.media.session.PlaybackStateCompat;
import androidx.annotation.NonNull;
import androidx.media.MediaBrowserServiceCompat;
import com.getcapacitor.JSObject;
import java.util.ArrayList;
import java.util.List;
import org.json.JSONArray;
import org.json.JSONObject;

/** Android Auto entry point: lists albums and songs, forwards choices and buttons to the web player. */
public class MusicBrowserService extends MediaBrowserServiceCompat {
    private static final String ROOT = "root";
    private static final String ALBUM = "album:";
    private static final String SEP = "\u001f";
    private static MusicBrowserService running;
    private MediaSessionCompat session;

    @Override
    public void onCreate() {
        super.onCreate();
        session = new MediaSessionCompat(this, "MusicOnlineAuto");
        Bundle controls = new Bundle();
        controls.putBoolean("android.media.playback.ALWAYS_RESERVE_SPACE_FOR.ACTION_SKIP_TO_PREVIOUS", true);
        controls.putBoolean("android.media.playback.ALWAYS_RESERVE_SPACE_FOR.ACTION_SKIP_TO_NEXT", true);
        session.setExtras(controls);
        session.setCallback(new MediaSessionCompat.Callback() {
            @Override
            public void onPlayFromMediaId(String mediaId, Bundle extras) {
                String[] parts = mediaId.split(SEP, 2);
                if (parts.length != 2) return;
                JSObject data = new JSObject();
                data.put("albumId", parts[0]);
                data.put("trackId", parts[1]);
                AndroidAutoPlugin.emit("play", data);
            }
            @Override public void onPlay() { command("play"); }
            @Override public void onPause() { command("pause"); }
            @Override public void onSkipToNext() { command("next"); }
            @Override public void onSkipToPrevious() { command("previous"); }
            @Override public void onSeekTo(long pos) {
                JSObject data = new JSObject();
                data.put("command", "seek");
                data.put("position", pos / 1000.0);
                AndroidAutoPlugin.emit("command", data);
            }
        });
        session.setPlaybackState(state(PlaybackStateCompat.STATE_NONE, 0));
        session.setActive(true);
        setSessionToken(session.getSessionToken());
        running = this;
    }

    @Override
    public void onDestroy() {
        if (running == this) running = null;
        session.release();
        super.onDestroy();
    }

    private static void command(String name) {
        JSObject data = new JSObject();
        data.put("command", name);
        AndroidAutoPlugin.emit("command", data);
    }

    private static PlaybackStateCompat state(int state, long position) {
        return new PlaybackStateCompat.Builder()
            .setActions(PlaybackStateCompat.ACTION_PLAY | PlaybackStateCompat.ACTION_PAUSE
                | PlaybackStateCompat.ACTION_PLAY_PAUSE | PlaybackStateCompat.ACTION_SKIP_TO_NEXT
                | PlaybackStateCompat.ACTION_SKIP_TO_PREVIOUS | PlaybackStateCompat.ACTION_SEEK_TO
                | PlaybackStateCompat.ACTION_PLAY_FROM_MEDIA_ID)
            .setState(state, position, state == PlaybackStateCompat.STATE_PLAYING ? 1f : 0f)
            .build();
    }

    static void refresh() {
        MusicBrowserService service = running;
        if (service == null) return;
        service.notifyChildrenChanged(ROOT);
        JSONArray albums = AutoCatalog.albums();
        for (int i = 0; i < albums.length(); i++) {
            JSONObject album = albums.optJSONObject(i);
            if (album != null) service.notifyChildrenChanged(ALBUM + album.optString("id"));
        }
    }

    static void nowPlaying(String title, String artist, String album, String cover, String status, double duration, double position) {
        MusicBrowserService service = running;
        if (service == null) return;
        MediaMetadataCompat.Builder meta = new MediaMetadataCompat.Builder()
            .putString(MediaMetadataCompat.METADATA_KEY_TITLE, title)
            .putString(MediaMetadataCompat.METADATA_KEY_ARTIST, artist)
            .putString(MediaMetadataCompat.METADATA_KEY_ALBUM, album)
            .putLong(MediaMetadataCompat.METADATA_KEY_DURATION, (long) (duration * 1000));
        if (cover != null && cover.startsWith("https://"))
            meta.putString(MediaMetadataCompat.METADATA_KEY_ALBUM_ART_URI, cover);
        service.session.setMetadata(meta.build());
        int code = "playing".equals(status) ? PlaybackStateCompat.STATE_PLAYING
            : "paused".equals(status) ? PlaybackStateCompat.STATE_PAUSED : PlaybackStateCompat.STATE_NONE;
        service.session.setPlaybackState(state(code, (long) (position * 1000)));
    }

    @Override
    public BrowserRoot onGetRoot(@NonNull String clientPackageName, int clientUid, Bundle rootHints) {
        return new BrowserRoot(ROOT, null);
    }

    @Override
    public void onLoadChildren(@NonNull String parentId, @NonNull Result<List<MediaItem>> result) {
        List<MediaItem> items = new ArrayList<>();
        if (ROOT.equals(parentId)) {
            JSONArray albums = AutoCatalog.albums();
            if (albums.length() == 0) {
                items.add(new MediaItem(describe("empty", "Abra o Music Online no celular", "Seus álbuns aparecem aqui", null), MediaItem.FLAG_BROWSABLE));
            }
            for (int i = 0; i < albums.length(); i++) {
                JSONObject album = albums.optJSONObject(i);
                if (album == null) continue;
                items.add(new MediaItem(describe(ALBUM + album.optString("id"), album.optString("title"),
                    album.optString("subtitle"), album.optString("cover", null)), MediaItem.FLAG_BROWSABLE));
            }
        } else if (parentId.startsWith(ALBUM)) {
            String albumId = parentId.substring(ALBUM.length());
            JSONObject album = AutoCatalog.album(albumId);
            JSONArray tracks = album == null ? new JSONArray() : album.optJSONArray("tracks");
            for (int i = 0; tracks != null && i < tracks.length(); i++) {
                JSONObject track = tracks.optJSONObject(i);
                if (track == null) continue;
                items.add(new MediaItem(describe(albumId + SEP + track.optString("id"), track.optString("title"),
                    track.optString("artist"), album.optString("cover", null)), MediaItem.FLAG_PLAYABLE));
            }
        }
        result.sendResult(items);
    }

    private static MediaDescriptionCompat describe(String id, String title, String subtitle, String cover) {
        MediaDescriptionCompat.Builder builder = new MediaDescriptionCompat.Builder()
            .setMediaId(id).setTitle(title).setSubtitle(subtitle);
        if (cover != null && cover.startsWith("https://")) builder.setIconUri(Uri.parse(cover));
        return builder.build();
    }
}
