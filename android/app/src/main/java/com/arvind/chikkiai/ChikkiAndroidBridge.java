package com.arvind.chikkiai;

import android.webkit.JavascriptInterface;

/**
 * JavaScript bridge exposed to the Capacitor web layer as window.ChikkiAndroid.
 */
public class ChikkiAndroidBridge {

    private final MainActivity activity;

    ChikkiAndroidBridge(MainActivity activity) {
        this.activity = activity;
    }

    @JavascriptInterface
    public boolean isNativeAndroid() {
        return true;
    }

    @JavascriptInterface
    public boolean hasMicrophonePermission() {
        return activity.hasMicrophonePermission();
    }

    @JavascriptInterface
    public void requestPermissions() {
        activity.runOnUiThread(activity::requestAssistantPermissionsIfNeeded);
    }

    @JavascriptInterface
    public void startWakeListening() {
        activity.runOnUiThread(activity::startWakeListening);
    }

    @JavascriptInterface
    public void stopWakeListening() {
        ChikkiWakeService.stop(activity);
    }

    @JavascriptInterface
    public String consumePendingQuery() {
        return activity.consumePendingQuery();
    }

    @JavascriptInterface
    public String executeCommand(String command) {
        return activity.executeLocalCommand(command);
    }
}
