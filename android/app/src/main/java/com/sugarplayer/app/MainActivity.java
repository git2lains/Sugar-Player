package com.sugarplayer.app;

import android.app.Activity;
import android.graphics.Color;
import android.os.Build;
import android.os.Bundle;
import android.webkit.WebView;
import androidx.activity.OnBackPressedCallback;
import androidx.core.graphics.Insets;
import androidx.core.view.ViewCompat;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsCompat;
import androidx.core.view.WindowInsetsControllerCompat;
import com.getcapacitor.BridgeActivity;
import java.lang.ref.WeakReference;

public class MainActivity extends BridgeActivity {
    private static WeakReference<Activity> activityRef;
    private static volatile int safeTopDp = 0;
    private static volatile int safeBottomDp = 0;

    @Override
    public void onCreate(Bundle savedInstanceState) {
        activityRef = new WeakReference<>(this);
        registerPlugin(SugarNativeAudioPlugin.class);
        super.onCreate(savedInstanceState);

        setupEdgeToEdge();

        getOnBackPressedDispatcher().addCallback(this, new OnBackPressedCallback(true) {
            @Override
            public void handleOnBackPressed() {
                if (!SugarNativeAudioPlugin.dispatchBackPressed()) {
                    moveTaskToBack(true);
                }
            }
        });
    }

    private void setupEdgeToEdge() {
        WindowCompat.setDecorFitsSystemWindows(getWindow(), false);
        getWindow().setStatusBarColor(Color.TRANSPARENT);
        getWindow().setNavigationBarColor(Color.TRANSPARENT);
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            getWindow().setStatusBarContrastEnforced(false);
            getWindow().setNavigationBarContrastEnforced(false);
        }

        ViewCompat.setOnApplyWindowInsetsListener(getWindow().getDecorView(), (v, windowInsets) -> {
            Insets sys = windowInsets.getInsets(
                WindowInsetsCompat.Type.systemBars() | WindowInsetsCompat.Type.displayCutout()
            );
            float density = getResources().getDisplayMetrics().density;
            if (density <= 0f) density = 1f;
            safeTopDp = Math.round(sys.top / density);
            safeBottomDp = Math.round(sys.bottom / density);
            injectSafeAreaCssVars();
            return windowInsets;
        });
        ViewCompat.requestApplyInsets(getWindow().getDecorView());
    }

    private void injectSafeAreaCssVars() {
        if (getBridge() == null) return;
        WebView webView = getBridge().getWebView();
        if (webView == null) return;
        final String js = "document.documentElement.style.setProperty('--safe-top','" + safeTopDp + "px');"
            + "document.documentElement.style.setProperty('--safe-bottom','" + safeBottomDp + "px');";
        webView.post(() -> webView.evaluateJavascript(js, null));
    }

    public static int getSafeTopDp() {
        return safeTopDp;
    }

    public static int getSafeBottomDp() {
        return safeBottomDp;
    }

    public static void setSystemBarsLight(boolean lightIcons) {
        Activity act = activityRef != null ? activityRef.get() : null;
        if (act == null) return;
        act.runOnUiThread(() -> {
            WindowInsetsControllerCompat ctrl = WindowCompat.getInsetsController(
                act.getWindow(),
                act.getWindow().getDecorView()
            );
            if (ctrl != null) {
                ctrl.setAppearanceLightStatusBars(lightIcons);
                ctrl.setAppearanceLightNavigationBars(lightIcons);
            }
        });
    }

    @Override
    public void onResume() {
        super.onResume();
        injectSafeAreaCssVars();
    }

    @Override
    public void onDestroy() {
        if (activityRef != null && activityRef.get() == this) {
            activityRef.clear();
        }
        super.onDestroy();
    }

    public static void moveToBackground() {
        Activity act = activityRef != null ? activityRef.get() : null;
        if (act != null) {
            act.runOnUiThread(() -> act.moveTaskToBack(true));
        }
    }

    public static void exitApplication() {
        Activity act = activityRef != null ? activityRef.get() : null;
        if (act != null) {
            act.runOnUiThread(() -> {
                act.finishAndRemoveTask();
                android.os.Process.killProcess(android.os.Process.myPid());
            });
        } else {
            System.exit(0);
        }
    }
}
