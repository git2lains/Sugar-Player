package com.sugarplayer.app;

import android.os.Bundle;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(SugarNativeAudioPlugin.class);
        super.onCreate(savedInstanceState);
    }
}
