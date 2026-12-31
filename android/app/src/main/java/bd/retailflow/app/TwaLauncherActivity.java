package bd.retailflow.app;

import android.content.Intent;
import android.net.Uri;

import com.google.androidbrowserhelper.trusted.LauncherActivity;

/**
 * Trusted Web Activity launcher connected to the exact same RetailFlow BD HTTPS backend,
 * Firebase Auth, and Cloud Firestore database as the web application.
 */
public class TwaLauncherActivity extends LauncherActivity {

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        Uri incoming = intent != null ? intent.getData() : null;
        if (MainActivity.isAllowedBackendUri(incoming)) {
            launchTwa();
        }
    }

    @Override
    protected Uri getLaunchingUrl() {
        Uri incoming = getIntent() != null ? getIntent().getData() : null;
        if (MainActivity.isAllowedBackendUri(incoming)) {
            return incoming;
        }
        return Uri.parse(BackendConfig.BASE_URL + "/");
    }
}
