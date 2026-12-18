package app.musiconline.localmusic;

import android.app.Activity;
import android.content.pm.PackageInfo;
import androidx.core.content.FileProvider;
import java.io.File;
import java.io.FileOutputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.security.MessageDigest;
import androidx.activity.result.ActivityResult;
import android.provider.DocumentsContract;
import android.util.Base64;
import java.io.InputStream;
import java.io.ByteArrayOutputStream;
import java.util.ArrayDeque;
import com.getcapacitor.annotation.ActivityCallback;
import android.content.ContentUris;
import android.content.Intent;
import android.database.Cursor;
import android.net.Uri;
import android.os.Build;
import android.provider.MediaStore;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.PermissionState;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.Set;
import java.util.ArrayList;
import java.util.List;

/** Reads the phone's music library (MediaStore) so songs play in place, without copying. */
@CapacitorPlugin(
    name = "LocalMusic",
    permissions = {
        @Permission(alias = "audio", strings = { "android.permission.READ_MEDIA_AUDIO" }),
        @Permission(alias = "storage", strings = { "android.permission.READ_EXTERNAL_STORAGE" })
    }
)
public class LocalMusicPlugin extends Plugin {

    @Override
    public void load() {
        receiveShare(getActivity().getIntent());
    }

    @Override
    protected void handleOnNewIntent(Intent intent) {
        receiveShare(intent);
    }

    private void receiveShare(Intent intent) {
        if (intent == null || !intent.hasExtra(ShareLinkActivity.TEXT)) return;
        String text = intent.getStringExtra(ShareLinkActivity.TEXT);
        String title = intent.getStringExtra(ShareLinkActivity.TITLE);
        intent.removeExtra(ShareLinkActivity.TEXT);
        intent.removeExtra(ShareLinkActivity.TITLE);
        if (text == null || text.length() > 8192) return;
        JSObject data = new JSObject();
        data.put("text", text);
        data.put("title", title == null ? "" : title);
        notifyListeners("sharedLink", data, true);
    }

    private static final long MAX_UPDATE_BYTES = 150L * 1024 * 1024;
    private volatile boolean updateBusy = false;

    @PluginMethod
    public void appVersion(PluginCall call) {
        try {
            PackageInfo info = getContext().getPackageManager().getPackageInfo(getContext().getPackageName(), 0);
            long code = Build.VERSION.SDK_INT >= 28 ? info.getLongVersionCode() : info.versionCode;
            JSObject result = new JSObject();
            result.put("versionCode", code);
            result.put("versionName", info.versionName == null ? "" : info.versionName);
            call.resolve(result);
        } catch (Exception error) {
            call.reject("Não foi possível ler a versão do aplicativo.", error);
        }
    }

    // Downloads over HTTPS, checks the published checksum, then hands the file to the system
    // installer, which asks the owner to confirm and refuses packages signed by another key.
    @PluginMethod
    public void installUpdate(PluginCall call) {
        String url = call.getString("url", "");
        String sha256 = call.getString("sha256", "");
        if (url == null || !url.startsWith("https://") || sha256 == null || !sha256.matches("[0-9a-fA-F]{64}")) {
            call.reject("A atualização publicada é inválida.");
            return;
        }
        if (updateBusy) { call.reject("A atualização já está sendo baixada."); return; }
        updateBusy = true;
        new Thread(() -> {
            File folder = new File(getContext().getCacheDir(), "updates");
            File apk = new File(folder, "music-online.apk");
            HttpURLConnection connection = null;
            try {
                folder.mkdirs();
                connection = (HttpURLConnection) new URL(url).openConnection();
                connection.setConnectTimeout(15000);
                connection.setReadTimeout(30000);
                if (connection.getResponseCode() != 200 || !"https".equals(connection.getURL().getProtocol()))
                    throw new java.io.IOException("download");
                MessageDigest digest = MessageDigest.getInstance("SHA-256");
                long total = 0;
                try (InputStream input = connection.getInputStream(); OutputStream output = new FileOutputStream(apk)) {
                    byte[] buffer = new byte[65536];
                    int read;
                    while ((read = input.read(buffer)) > 0) {
                        total += read;
                        if (total > MAX_UPDATE_BYTES) throw new java.io.IOException("size");
                        digest.update(buffer, 0, read);
                        output.write(buffer, 0, read);
                    }
                }
                StringBuilder hex = new StringBuilder();
                for (byte value : digest.digest()) hex.append(String.format("%02x", value));
                if (!hex.toString().equalsIgnoreCase(sha256)) {
                    apk.delete();
                    call.reject("O arquivo da atualização chegou incompleto. Tente novamente.");
                    return;
                }
                Uri uri = FileProvider.getUriForFile(getContext(), getContext().getPackageName() + ".fileprovider", apk);
                Intent intent = new Intent(Intent.ACTION_VIEW);
                intent.setDataAndType(uri, "application/vnd.android.package-archive");
                intent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_ACTIVITY_NEW_TASK);
                getContext().startActivity(intent);
                call.resolve();
            } catch (Exception error) {
                apk.delete();
                call.reject("Não foi possível baixar a atualização. Verifique a internet e tente novamente.", error);
            } finally {
                if (connection != null) connection.disconnect();
                updateBusy = false;
            }
        }).start();
    }

    // Only URIs enumerated inside the user's explicitly chosen tree may be read.
    private final Set<String> selectedDocuments = java.util.Collections.synchronizedSet(new HashSet<>());
    private boolean folderPickerBusy = false;

    @PluginMethod
    public void pickFolderFiles(PluginCall call) {
        if (folderPickerBusy) { call.reject("Uma pasta já está sendo aberta."); return; }
        folderPickerBusy = true;
        Intent intent = new Intent(Intent.ACTION_OPEN_DOCUMENT_TREE);
        intent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
        try { startActivityForResult(call, intent, "folderResult"); }
        catch (Exception error) {
            folderPickerBusy = false;
            call.reject("Não foi possível abrir o seletor de pastas do Android.", error);
        }
    }

    @ActivityCallback
    private void folderResult(PluginCall call, ActivityResult activityResult) {
        if (call == null) { folderPickerBusy = false; return; }
        Intent data = activityResult.getData();
        if (activityResult.getResultCode() != Activity.RESULT_OK || data == null || data.getData() == null) {
            folderPickerBusy = false;
            JSObject result = new JSObject();
            result.put("cancelled", true);
            result.put("files", new JSArray());
            call.resolve(result);
            return;
        }
        Uri tree = data.getData();
        getBridge().execute(() -> {
            try {
                selectedDocuments.clear();
                JSArray files = new JSArray();
                ArrayDeque<String[]> pending = new ArrayDeque<>();
                String rootId = DocumentsContract.getTreeDocumentId(tree);
                String rootName = "Music";
                Uri root = DocumentsContract.buildDocumentUriUsingTree(tree, rootId);
                try (Cursor c = getContext().getContentResolver().query(root,
                        new String[] { DocumentsContract.Document.COLUMN_DISPLAY_NAME }, null, null, null)) {
                    if (c != null && c.moveToFirst()) rootName = c.getString(0);
                }
                pending.add(new String[] { rootId, rootName });
                Set<String> visited = new HashSet<>();
                while (!pending.isEmpty()) {
                    String[] dir = pending.removeFirst();
                    if (!visited.add(dir[0])) continue;
                    Uri children = DocumentsContract.buildChildDocumentsUriUsingTree(tree, dir[0]);
                    try (Cursor c = getContext().getContentResolver().query(children, new String[] {
                        DocumentsContract.Document.COLUMN_DOCUMENT_ID,
                        DocumentsContract.Document.COLUMN_DISPLAY_NAME,
                        DocumentsContract.Document.COLUMN_MIME_TYPE,
                        DocumentsContract.Document.COLUMN_LAST_MODIFIED
                    }, null, null, null)) {
                        if (c == null) throw new IllegalStateException("Pasta indisponível");
                        while (c.moveToNext()) {
                            String id = c.getString(0), name = c.getString(1), mime = c.getString(2);
                            String path = dir[1] + "/" + name;
                            if (DocumentsContract.Document.MIME_TYPE_DIR.equals(mime)) {
                                pending.add(new String[] { id, path });
                            } else if (name != null && name.toLowerCase(java.util.Locale.ROOT)
                                    .matches(".*\\.(mp3|wav|m4a|ogg|oga|opus|aac|flac)$")) {
                                String uri = DocumentsContract.buildDocumentUriUsingTree(tree, id).toString();
                                selectedDocuments.add(uri);
                                JSObject file = new JSObject();
                                file.put("uri", uri); file.put("path", path); file.put("name", name);
                                file.put("modified", c.getLong(3)); files.put(file);
                            }
                        }
                    }
                }
                JSObject result = new JSObject(); result.put("files", files); call.resolve(result);
            } catch (Exception error) {
                selectedDocuments.clear();
                call.reject("Não foi possível ler todas as subpastas. Escolha a pasta novamente e permita o acesso.", error);
            } finally { folderPickerBusy = false; }
        });
    }

    @PluginMethod
    public void readFolderFile(PluginCall call) {
        String uri = call.getString("uri");
        if (uri == null || !selectedDocuments.contains(uri)) {
            call.reject("Arquivo fora da pasta escolhida."); return;
        }
        getBridge().execute(() -> {
            try (InputStream input = getContext().getContentResolver().openInputStream(Uri.parse(uri));
                 ByteArrayOutputStream output = new ByteArrayOutputStream()) {
                if (input == null) throw new IllegalStateException("Arquivo indisponível");
                byte[] buffer = new byte[65536]; int count;
                while ((count = input.read(buffer)) != -1) output.write(buffer, 0, count);
                JSObject result = new JSObject();
                result.put("data", Base64.encodeToString(output.toByteArray(), Base64.NO_WRAP));
                call.resolve(result);
            } catch (Exception error) { call.reject("Não foi possível ler uma música da pasta.", error); }
        });
    }

    private String alias() {
        return Build.VERSION.SDK_INT >= 33 ? "audio" : "storage";
    }

    private boolean granted() {
        return getPermissionState(alias()) == PermissionState.GRANTED;
    }

    @PluginMethod
    public void ensurePermission(PluginCall call) {
        if (granted()) {
            resolveGranted(call);
            return;
        }
        requestPermissionForAlias(alias(), call, "permissionResult");
    }

    @PermissionCallback
    private void permissionResult(PluginCall call) {
        resolveGranted(call);
    }

    private void resolveGranted(PluginCall call) {
        JSObject result = new JSObject();
        result.put("granted", granted());
        call.resolve(result);
    }

    private static String folderOf(String relative, String data) {
        String folder = relative;
        if (folder == null || folder.isEmpty()) {
            if (data == null) return "";
            int cut = data.lastIndexOf('/');
            folder = cut > 0 ? data.substring(0, cut) : "";
        }
        while (folder.endsWith("/")) folder = folder.substring(0, folder.length() - 1);
        return folder;
    }

    private static String nameOf(String folder) {
        int cut = folder.lastIndexOf('/');
        String name = cut >= 0 ? folder.substring(cut + 1) : folder;
        return name.isEmpty() ? "Músicas" : name;
    }

    private interface Row { void accept(Cursor c, String folder); }

    private void query(List<String> folders, Row row) {
        boolean modern = Build.VERSION.SDK_INT >= 29;
        String[] projection = {
            MediaStore.Audio.Media._ID,
            MediaStore.Audio.Media.TITLE,
            MediaStore.Audio.Media.ARTIST,
            MediaStore.Audio.Media.ALBUM,
            "duration",
            MediaStore.Audio.Media.SIZE,
            MediaStore.Audio.Media.DATE_MODIFIED,
            MediaStore.Audio.Media.DISPLAY_NAME,
            modern ? "relative_path" : "_data"
        };
        String selection = MediaStore.Audio.Media.IS_MUSIC + " != 0";
        List<String> args = new ArrayList<>();
        if (folders.isEmpty()) return;
        selection += " AND (";
        for (String folder : folders) {
            if (!args.isEmpty()) selection += " OR ";
            if (modern) {
                selection += folder.isEmpty()
                    ? "(relative_path IS NULL OR relative_path = ? OR relative_path = ?)"
                    : "(relative_path = ? OR relative_path = ?)";
                args.add(folder);
                args.add(folder + "/");
            } else {
                selection += "_data LIKE ? ESCAPE '\\'";
                args.add(folder.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_") + "/%");
            }
        }
        selection += ")";
        try (Cursor c = getContext().getContentResolver().query(
            MediaStore.Audio.Media.EXTERNAL_CONTENT_URI,
            projection,
            selection,
            args.toArray(new String[0]),
            MediaStore.Audio.Media.DISPLAY_NAME + " ASC"
        )) {
            if (c == null) return;
            while (c.moveToNext()) {
                String place = c.getString(8);
                String folder = modern ? folderOf(place, null) : folderOf(null, place);
                row.accept(c, folder);
            }
        }
    }

    @PluginMethod
    public void listFolders(PluginCall call) {
        if (!granted()) {
            call.reject("Permissão negada.");
            return;
        }
        getBridge().execute(() -> {
            try {
                Map<String, Integer> counts = new LinkedHashMap<>();
                boolean modern = Build.VERSION.SDK_INT >= 29;
                String placeColumn = modern ? "relative_path" : "_data";
                try (Cursor c = getContext().getContentResolver().query(
                    MediaStore.Audio.Media.EXTERNAL_CONTENT_URI,
                    new String[] { placeColumn },
                    MediaStore.Audio.Media.IS_MUSIC + " != 0", null, null
                )) {
                    if (c != null) while (c.moveToNext()) {
                        String place = c.getString(0);
                        String folder = modern ? folderOf(place, null) : folderOf(null, place);
                        counts.merge(folder, 1, Integer::sum);
                    }
                }
                JSArray folders = new JSArray();
                for (Map.Entry<String, Integer> e : counts.entrySet()) {
                    JSObject f = new JSObject();
                    f.put("path", e.getKey());
                    f.put("name", nameOf(e.getKey()));
                    f.put("count", e.getValue());
                    folders.put(f);
                }
                JSObject result = new JSObject();
                result.put("folders", folders);
                call.resolve(result);
            } catch (Exception error) {
                call.reject("Não foi possível ler as músicas do aparelho.", error);
            }
        });
    }

    @PluginMethod
    public void listTracks(PluginCall call) {
        if (!granted()) {
            call.reject("Permissão negada.");
            return;
        }
        JSArray wanted = call.getArray("folders");
        Set<String> folders = new HashSet<>();
        try {
            if (wanted != null) for (Object item : wanted.toList()) folders.add(String.valueOf(item));
        } catch (Exception ignored) {
            // An unreadable list returns no songs.
        }
        getBridge().execute(() -> {
            try {
                JSArray tracks = new JSArray();
                List<String> selected = new ArrayList<>(folders);
                // Bound query parameters for phones with a large number of selected folders.
                for (int start = 0; start < selected.size(); start += 200) {
                List<String> batch = selected.subList(start, Math.min(start + 200, selected.size()));
                Set<String> batchFolders = new HashSet<>(batch);
                query(batch, (c, folder) -> {
                    if (!batchFolders.contains(folder)) return;
                    Uri uri = ContentUris.withAppendedId(
                        MediaStore.Audio.Media.EXTERNAL_CONTENT_URI, c.getLong(0));
                    JSObject t = new JSObject();
                    t.put("uri", uri.toString());
                    t.put("title", c.getString(1));
                    t.put("artist", c.getString(2));
                    t.put("album", c.getString(3));
                    t.put("duration", c.getLong(4));
                    t.put("size", c.getLong(5));
                    t.put("modified", c.getLong(6) * 1000);
                    t.put("name", c.getString(7));
                    t.put("folder", folder);
                    tracks.put(t);
                });
                }
                JSObject result = new JSObject();
                result.put("tracks", tracks);
                call.resolve(result);
            } catch (Exception error) {
                call.reject("Não foi possível ler as músicas do aparelho.", error);
            }
        });
    }
}
