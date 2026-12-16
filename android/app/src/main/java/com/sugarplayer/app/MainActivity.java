package com.sugarplayer.app;

import android.app.Activity;
import android.os.Bundle;
import com.getcapacitor.BridgeActivity;
import java.lang.ref.WeakReference;

public class MainActivity extends BridgeActivity {
    private static WeakReference<Activity> activityRef;

    @Override
    public void onCreate(Bundle savedInstanceState) {
        activityRef = new WeakReference<>(this);
        registerPlugin(SugarNativeAudioPlugin.class);
        super.onCreate(savedInstanceState);
    }

    @Override
    public void onDestroy() {
        if (activityRef != null && activityRef.get() == this) {
            activityRef.clear();
        }
        super.onDestroy();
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
