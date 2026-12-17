package com.sugarplayer.app;

import android.app.Activity;
import android.os.Bundle;
import androidx.activity.OnBackPressedCallback;
import com.getcapacitor.BridgeActivity;
import java.lang.ref.WeakReference;

public class MainActivity extends BridgeActivity {
    private static WeakReference<Activity> activityRef;

    @Override
    public void onCreate(Bundle savedInstanceState) {
        activityRef = new WeakReference<>(this);
        registerPlugin(SugarNativeAudioPlugin.class);
        super.onCreate(savedInstanceState);

        getOnBackPressedDispatcher().addCallback(this, new OnBackPressedCallback(true) {
            @Override
            public void handleOnBackPressed() {
                if (!SugarNativeAudioPlugin.dispatchBackPressed()) {
                    moveTaskToBack(true);
                }
            }
        });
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
