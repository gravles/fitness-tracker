package com.nathandavie.fitnesstracker;

import android.os.Bundle;

import com.getcapacitor.BridgeActivity;
import com.nathandavie.fitnesstracker.quicklog.QuickLogPlugin;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(HealthConnectPlugin.class);
        registerPlugin(QuickLogPlugin.class);
        super.onCreate(savedInstanceState);
    }
}
