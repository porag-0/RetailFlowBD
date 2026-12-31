package bd.retailflow.app;

import android.content.Context;
import android.content.Intent;
import android.net.ConnectivityManager;
import android.net.Network;
import android.net.NetworkRequest;
import android.net.Uri;
import android.os.Bundle;
import android.view.View;
import android.widget.Button;
import android.widget.ProgressBar;
import android.widget.TextView;

import androidx.annotation.NonNull;
import androidx.appcompat.app.AppCompatActivity;
import androidx.core.content.ContextCompat;

import java.net.HttpURLConnection;
import java.net.URL;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.atomic.AtomicBoolean;

/**
 * Native Java fallback screen styled to match the RetailFlow BD web app.
 * Probes /api/health automatically when connectivity returns and mirrors the
 * web app's 4 primary mobile navigation tabs for quick access to cached screens.
 */
public class OfflineFallbackActivity extends AppCompatActivity {

    private final ExecutorService executor = Executors.newSingleThreadExecutor();
    private final AtomicBoolean isChecking = new AtomicBoolean(false);
    private TextView statusText;
    private TextView syncBadge;
    private ProgressBar progressBar;
    private Button retryButton;
    private ConnectivityManager connectivityManager;
    private ConnectivityManager.NetworkCallback networkCallback;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        setContentView(R.layout.activity_offline);

        statusText = findViewById(R.id.tv_offline_status);
        syncBadge = findViewById(R.id.tv_sync_state);
        progressBar = findViewById(R.id.progress_checking);
        retryButton = findViewById(R.id.btn_retry);
        Button openCachedButton = findViewById(R.id.btn_open_cached);

        TextView hostText = findViewById(R.id.tv_backend_host);
        hostText.setText(getString(R.string.offline_backend_label, BackendConfig.BACKEND_HOST));

        TextView dbText = findViewById(R.id.tv_db_name);
        dbText.setText(getString(R.string.offline_db_label, BackendConfig.FIRESTORE_DATABASE_ID));

        retryButton.setOnClickListener(v -> checkBackendAndLaunch(null));
        openCachedButton.setOnClickListener(v -> launchApp(true, null));

        // Quick-jump tabs mirroring the web app's mobile bottom navigation
        findViewById(R.id.nav_dashboard).setOnClickListener(v -> launchApp(true, "dashboard"));
        findViewById(R.id.nav_pos).setOnClickListener(v -> launchApp(true, "pos"));
        findViewById(R.id.nav_inventory).setOnClickListener(v -> launchApp(true, "inventory"));
        findViewById(R.id.nav_customers).setOnClickListener(v -> launchApp(true, "customers"));

        registerAutoReconnect();
    }

    private void registerAutoReconnect() {
        connectivityManager =
                (ConnectivityManager) getSystemService(Context.CONNECTIVITY_SERVICE);
        if (connectivityManager == null) {
            return;
        }
        networkCallback = new ConnectivityManager.NetworkCallback() {
            @Override
            public void onAvailable(@NonNull Network network) {
                runOnUiThread(() -> checkBackendAndLaunch(null));
            }
        };
        try {
            connectivityManager.registerNetworkCallback(
                    new NetworkRequest.Builder().build(),
                    networkCallback
            );
        } catch (Exception ignored) {
            networkCallback = null;
        }
    }

    private void checkBackendAndLaunch(String targetTab) {
        if (!isChecking.compareAndSet(false, true)) {
            return;
        }
        progressBar.setVisibility(View.VISIBLE);
        retryButton.setEnabled(false);
        statusText.setText(R.string.offline_checking);

        executor.execute(() -> {
            boolean reachable = pingBackendHealth();
            runOnUiThread(() -> {
                isChecking.set(false);
                if (isFinishing() || isDestroyed()) {
                    return;
                }
                progressBar.setVisibility(View.GONE);
                retryButton.setEnabled(true);
                if (reachable) {
                    syncBadge.setText(R.string.sync_badge_online);
                    syncBadge.setBackgroundResource(R.drawable.bg_tile_emerald);
                    syncBadge.setTextColor(ContextCompat.getColor(this, R.color.accent_emerald_text));
                    statusText.setText(R.string.offline_reconnected);
                    launchApp(false, targetTab);
                } else {
                    statusText.setText(R.string.offline_still_unreachable);
                }
            });
        });
    }

    private boolean pingBackendHealth() {
        HttpURLConnection conn = null;
        try {
            URL url = new URL(BackendConfig.API_HEALTH_URL);
            conn = (HttpURLConnection) url.openConnection();
            conn.setRequestMethod("GET");
            conn.setConnectTimeout(6000);
            conn.setReadTimeout(6000);
            int code = conn.getResponseCode();
            return code >= 200 && code < 300;
        } catch (Exception ignored) {
            return false;
        } finally {
            if (conn != null) {
                conn.disconnect();
            }
        }
    }

    private void launchApp(boolean skipOfflineCheck, String targetTab) {
        Intent intent = new Intent(this, MainActivity.class);
        intent.putExtra(MainActivity.EXTRA_SKIP_OFFLINE_CHECK, skipOfflineCheck);
        if (targetTab != null && !targetTab.isEmpty()) {
            intent.setData(Uri.parse(BackendConfig.BASE_URL + "/?tab=" + Uri.encode(targetTab)));
        } else if (getIntent() != null && getIntent().getData() != null) {
            intent.setData(getIntent().getData());
        }
        startActivity(intent);
        finish();
    }

    @Override
    protected void onDestroy() {
        super.onDestroy();
        if (connectivityManager != null && networkCallback != null) {
            try {
                connectivityManager.unregisterNetworkCallback(networkCallback);
            } catch (Exception ignored) {
                // Already unregistered
            }
        }
        executor.shutdownNow();
    }
}
