package app.musiconline.localmusic;

import android.app.Activity;
import android.content.Intent;
import android.os.Bundle;

/** Android's share sheet brings the existing app forward; it never downloads video/audio. */
public class ShareLinkActivity extends Activity {
    public static final String TEXT = "music_online_shared_text";
    public static final String TITLE = "music_online_shared_title";

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        Intent source = getIntent();
        if (Intent.ACTION_SEND.equals(source.getAction()) && "text/plain".equals(source.getType())) {
            CharSequence text = source.getCharSequenceExtra(Intent.EXTRA_TEXT);
            CharSequence title = source.getCharSequenceExtra(Intent.EXTRA_SUBJECT);
            if (text != null && text.length() <= 8192) {
                Intent launch = getPackageManager().getLaunchIntentForPackage(getPackageName());
                if (launch != null) {
                    launch.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP | Intent.FLAG_ACTIVITY_SINGLE_TOP);
                    launch.putExtra(TEXT, text.toString());
                    launch.putExtra(TITLE, title == null ? "" : title.toString().substring(0, Math.min(title.length(), 200)));
                    startActivity(launch);
                }
            }
        }
        finish();
    }
}