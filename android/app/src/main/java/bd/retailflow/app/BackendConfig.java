package bd.retailflow.app;

/**
 * Central backend and Firebase metadata shared with the RetailFlow BD web app.
 * Values are injected at build time from app/build.gradle (override via -PbackendHost=...).
 * No private secrets or API keys are stored in the Android client.
 */
public final class BackendConfig {
    public static final String BACKEND_HOST = BuildConfig.BACKEND_HOST;
    public static final String BASE_URL = BuildConfig.BASE_URL;
    public static final String API_HEALTH_URL = BuildConfig.API_HEALTH_URL;
    public static final String FIREBASE_PROJECT_ID = BuildConfig.FIREBASE_PROJECT_ID;
    public static final String FIRESTORE_DATABASE_ID = BuildConfig.FIRESTORE_DATABASE_ID;
    public static final String AUTH_DOMAIN = BuildConfig.AUTH_DOMAIN;

    private BackendConfig() {
        // Constants holder only
    }
}
