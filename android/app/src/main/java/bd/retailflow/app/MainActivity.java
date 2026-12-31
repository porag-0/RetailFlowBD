package bd.retailflow.app;

import android.content.Context;
import android.content.Intent;
import android.net.ConnectivityManager;
import android.net.Network;
import android.net.NetworkCapabilities;
import android.net.Uri;
import android.os.Bundle;

import androidx.appcompat.app.AppCompatActivity;

/**
 * Entry router activity for RetailFlow BD.
 * Verifies connectivity cleanly before launching TwaLauncherActivity without triggering
 * LauncherActivity lifecycle side effects when offline, and safely validates HTTPS deep links.
 */
public class MainActivity extends AppCompatActivity {

    public static final String EXTRA_SKIP_OFFLINE_CHECK = "bd.retailflow.app.SKIP_OFFLINE_CHECK";

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        routeIntent(getIntent());
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        routeIntent(intent);
    }

    private void routeIntent(Intent incoming) {
        boolean skipCheck = incoming != null
                && incoming.getBooleanExtra(EXTRA_SKIP_OFFLINE_CHECK, false);

        Intent target = (!skipCheck && !isNetworkAvailable(this))
                ? new Intent(this, OfflineFallbackActivity.class)
                : new Intent(this, TwaLauncherActivity.class);

        Uri data = incoming != null ? incoming.getData() : null;
        if (isAllowedBackendUri(data)) {
            target.setData(data);
        }
        startActivity(target);
        finish();
    }

    public static boolean isAllowedBackendUri(Uri uri) {
        return uri != null
                && "https".equalsIgnoreCase(uri.getScheme())
                && BackendConfig.BACKEND_HOST.equalsIgnoreCase(uri.getHost());
    }

    public static boolean isNetworkAvailable(Context context) {
        ConnectivityManager cm =
                (ConnectivityManager) context.getSystemService(Context.CONNECTIVITY_SERVICE);
        if (cm == null) {
            return false;
        }
        Network activeNetwork = cm.getActiveNetwork();
        if (activeNetwork == null) {
            return false;
        }
        NetworkCapabilities caps = cm.getNetworkCapabilities(activeNetwork);
        if (caps == null) {
            return false;
        }
        return caps.hasCapability(NetworkCapabilities.NET_CAPABILITY_INTERNET);
    }
}
