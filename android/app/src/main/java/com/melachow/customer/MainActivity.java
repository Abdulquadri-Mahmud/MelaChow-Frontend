package com.melachow.customer;

import android.Manifest;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.graphics.Color;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.view.View;
import android.view.WindowManager;
import android.webkit.JavascriptInterface;
import android.webkit.PermissionRequest;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebView;
import androidx.core.content.ContextCompat;
import androidx.core.graphics.Insets;
import androidx.core.view.WindowCompat;
import androidx.core.view.ViewCompat;
import androidx.core.view.WindowInsetsCompat;
import androidx.core.view.WindowInsetsControllerCompat;
import androidx.core.splashscreen.SplashScreen;
import com.getcapacitor.Bridge;
import com.getcapacitor.BridgeActivity;
import com.getcapacitor.BridgeWebChromeClient;
import com.getcapacitor.BridgeWebViewClient;
import com.getcapacitor.WebViewListener;
import java.util.Map;

/** Serves Next.js' exported pages while retaining Capacitor's bridge injection. */
public class MainActivity extends BridgeActivity {
    private static final String THEME_PREFS = "melachow_theme_prefs";
    private static final String KEY_IS_DARK = "is_dark";
    private static final int DARK_SURFACE_COLOR = Color.parseColor("#09090B");
    private static final int LIGHT_SURFACE_COLOR = Color.WHITE;
    private static final int BRAND_LAUNCH_COLOR = Color.parseColor("#EA580C");

    private volatile boolean initialWebPageVisible = false;
    private volatile boolean isDarkTheme = false;
    private final Handler startupHandler = new Handler(Looper.getMainLooper());
    private final Runnable startupTimeout = () -> {
        initialWebPageVisible = true;
        clearStartupWebViewBackground();
    };

    private boolean isDeepLinkLaunch(Intent intent) {
        if (intent == null) return false;
        Uri data = intent.getData();
        return data != null
            && "melachow".equalsIgnoreCase(data.getScheme())
            && "app".equalsIgnoreCase(data.getHost())
            && data.getPath() != null
            && data.getPath().length() > 1;
    }

    private final class NativeAppBridge {
        @JavascriptInterface
        public void onAppReady() {
            if (!initialWebPageVisible) {
                initialWebPageVisible = true;
                startupHandler.removeCallbacks(startupTimeout);
                clearStartupWebViewBackground();
            }
        }
    }

    private void clearStartupWebViewBackground() {
        runOnUiThread(() -> {
            if (bridge != null && bridge.getWebView() != null) {
                bridge.getWebView().setBackgroundColor(isDarkTheme ? DARK_SURFACE_COLOR : LIGHT_SURFACE_COLOR);
            }
        });
    }

    public void applySystemBarsTheme(boolean dark) {
        isDarkTheme = dark;
        try {
            getSharedPreferences(THEME_PREFS, MODE_PRIVATE)
                .edit()
                .putBoolean(KEY_IS_DARK, dark)
                .apply();
        } catch (Exception ignored) {
        }
        runOnUiThread(() -> {
            int surfaceColor = dark ? DARK_SURFACE_COLOR : LIGHT_SURFACE_COLOR;
            getWindow().getDecorView().setBackgroundColor(surfaceColor);
            View content = findViewById(android.R.id.content);
            if (content != null) {
                content.setBackgroundColor(surfaceColor);
            }
            if (initialWebPageVisible && bridge != null && bridge.getWebView() != null) {
                bridge.getWebView().setBackgroundColor(surfaceColor);
            }
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.VANILLA_ICE_CREAM) {
                getWindow().setStatusBarColor(Color.TRANSPARENT);
                getWindow().setNavigationBarColor(Color.TRANSPARENT);
            } else {
                getWindow().setStatusBarColor(surfaceColor);
                getWindow().setNavigationBarColor(surfaceColor);
            }
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                getWindow().setStatusBarContrastEnforced(false);
                getWindow().setNavigationBarContrastEnforced(false);
            }
            WindowInsetsControllerCompat controller = WindowCompat.getInsetsController(
                getWindow(), getWindow().getDecorView()
            );
            if (controller != null) {
                controller.setAppearanceLightStatusBars(!dark);
                controller.setAppearanceLightNavigationBars(!dark);
                controller.show(WindowInsetsCompat.Type.systemBars());
            }
        });
    }

    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(VoiceCallPlugin.class);
        VoiceCallFirebaseMessagingService.ensureCustomerNotificationChannels(this);
        getWindow().clearFlags(WindowManager.LayoutParams.FLAG_FULLSCREEN);
        boolean launchedFromDeepLink = isDeepLinkLaunch(getIntent());
        if (launchedFromDeepLink) {
            initialWebPageVisible = true;
        }
        SplashScreen splashScreen = SplashScreen.installSplashScreen(this);
        splashScreen.setKeepOnScreenCondition(() -> !initialWebPageVisible);
        bridgeBuilder.addWebViewListener(new WebViewListener() {
            @Override
            public void onPageLoaded(WebView webView) {
                // Keep native splash until React mounts (via MelaChowNative.onAppReady),
                // with a short post-load fallback so non-React pages never stall.
                if (!initialWebPageVisible) {
                    startupHandler.postDelayed(startupTimeout, 900);
                }
            }
        });
        super.onCreate(savedInstanceState);
        isDarkTheme = getSharedPreferences(THEME_PREFS, MODE_PRIVATE).getBoolean(KEY_IS_DARK, false);
        // Safety cap so the system splash never hangs on slow devices.
        if (!launchedFromDeepLink) {
            startupHandler.postDelayed(startupTimeout, 2800);
        }
        WindowCompat.setDecorFitsSystemWindows(getWindow(), false);
        applySystemBarsTheme(isDarkTheme);

        View content = findViewById(android.R.id.content);
        ViewCompat.setOnApplyWindowInsetsListener(content, (view, windowInsets) -> {
            int insetTypes = WindowInsetsCompat.Type.systemBars()
                | WindowInsetsCompat.Type.displayCutout();
            Insets insets = windowInsets.getInsets(insetTypes);
            view.setPadding(insets.left, insets.top, insets.right, insets.bottom);
            return new WindowInsetsCompat.Builder(windowInsets)
                .setInsets(insetTypes, Insets.NONE)
                .build();
        });
        ViewCompat.requestApplyInsets(content);

        if (bridge != null && bridge.getWebView() != null) {
            bridge.getWebView().addJavascriptInterface(new NativeAppBridge(), "MelaChowNative");
            // Keep the brand launch color visible until React's first paint; avoid white flash.
            if (!initialWebPageVisible) {
                bridge.getWebView().setBackgroundColor(BRAND_LAUNCH_COLOR);
            }
            // Grant WebRTC microphone capture inside Capacitor WebView once RECORD_AUDIO is granted.
            bridge.getWebView().setWebChromeClient(new BridgeWebChromeClient(bridge) {
                @Override
                public void onPermissionRequest(final PermissionRequest request) {
                    runOnUiThread(() -> {
                        boolean hasMic = ContextCompat.checkSelfPermission(
                            MainActivity.this,
                            Manifest.permission.RECORD_AUDIO
                        ) == PackageManager.PERMISSION_GRANTED;
                        if (hasMic) {
                            request.grant(request.getResources());
                        } else {
                            super.onPermissionRequest(request);
                        }
                    });
                }
            });
        }
        handleIncomingCallIntent(getIntent());
        if (bridge != null && bridge.getServerUrl() == null) {
            bridge.setWebViewClient(new ExportWebViewClient(bridge));
        }
        handleDeepLinkIntent(getIntent());
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        handleIncomingCallIntent(intent);
        // When the WebView is already live (warm resume from Paystack Custom Tab),
        // Capacitor's super.onNewIntent() dispatches appUrlOpen directly to NativeRuntime
        // for instant SPA navigation with zero WebView reload / zero splash flash.
        // Only force loadUrl on a cold start before the first page has committed.
        if (!initialWebPageVisible) {
            handleDeepLinkIntent(intent);
        }
    }

    private void handleDeepLinkIntent(Intent intent) {
        if (intent == null || bridge == null || bridge.getWebView() == null) return;
        Uri data = intent.getData();
        if (data == null) return;
        if (!"melachow".equalsIgnoreCase(data.getScheme()) || !"app".equalsIgnoreCase(data.getHost())) {
            return;
        }
        String path = data.getPath();
        if (path == null || path.isEmpty() || "/".equals(path)) return;
        String query = data.getEncodedQuery();
        String localBase = bridge.getLocalUrl();
        if (localBase == null || localBase.isEmpty()) return;
        String targetUrl = localBase.replaceAll("/+$", "") + path + (query != null && !query.isEmpty() ? "?" + query : "");

        // Skip native startup splash background when returning directly from Paystack / deep link
        initialWebPageVisible = true;
        startupHandler.removeCallbacks(startupTimeout);
        clearStartupWebViewBackground();

        runOnUiThread(() -> {
            if (bridge != null && bridge.getWebView() != null) {
                bridge.getWebView().loadUrl(targetUrl);
            }
        });
    }

    private void handleIncomingCallIntent(Intent intent) {
        if (intent == null) return;
        String callId = intent.getStringExtra("callId");
        String callAction = intent.getStringExtra("callAction");
        if (callId != null && !callId.isEmpty()) {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O_MR1) {
                setShowWhenLocked(true);
                setTurnScreenOn(true);
            }
            VoiceCallPlugin.storeOrDispatchCallAction(
                callAction,
                callId,
                intent.getStringExtra("callerName"),
                intent.getStringExtra("orderCode")
            );
            intent.removeExtra("callId");
            intent.removeExtra("callAction");
        }
    }

    @Override
    public void onResume() {
        super.onResume();
        applySystemBarsTheme(isDarkTheme);
    }

    @Override
    public void onWindowFocusChanged(boolean hasFocus) {
        super.onWindowFocusChanged(hasFocus);
        if (hasFocus) {
            applySystemBarsTheme(isDarkTheme);
        }
    }

    @Override
    public void onDestroy() {
        startupHandler.removeCallbacks(startupTimeout);
        super.onDestroy();
    }

    private static final class ExportWebViewClient extends BridgeWebViewClient {
        private final Uri localOrigin;

        ExportWebViewClient(Bridge bridge) {
            super(bridge);
            localOrigin = Uri.parse(bridge.getLocalUrl());
        }

        @Override
        public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
            Uri uri = request.getUrl();
            String route = uri.getPath();
            String lastSegment = uri.getLastPathSegment();
            boolean local = localOrigin.getScheme().equals(uri.getScheme())
                && localOrigin.getHost().equals(uri.getHost())
                && localOrigin.getPort() == uri.getPort();
            if (request.isForMainFrame() && "GET".equals(request.getMethod()) && local
                && route != null && (lastSegment == null || !lastSegment.contains("."))) {
                // Rewrite only the asset lookup, not the visible URL or query parameters.
                // Passing the .html request through Capacitor preserves native JS injection.
                String asset = (route.endsWith("/") ? route : route + "/") + "index.html";
                Uri rewritten = uri.buildUpon().path(asset).build();
                return super.shouldInterceptRequest(view, new AssetRequest(request, rewritten));
            }
            return super.shouldInterceptRequest(view, request);
        }
    }

    private static final class AssetRequest implements WebResourceRequest {
        private final WebResourceRequest original;
        private final Uri uri;

        AssetRequest(WebResourceRequest original, Uri uri) {
            this.original = original;
            this.uri = uri;
        }

        @Override public Uri getUrl() { return uri; }
        @Override public boolean isForMainFrame() { return original.isForMainFrame(); }
        @Override public boolean isRedirect() { return original.isRedirect(); }
        @Override public boolean hasGesture() { return original.hasGesture(); }
        @Override public String getMethod() { return original.getMethod(); }
        @Override public Map<String, String> getRequestHeaders() { return original.getRequestHeaders(); }
    }
}
