package com.chikkiassistant;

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
    public String getAppVersion() {
        return BuildConfig.VERSION_NAME;
    }

    @JavascriptInterface
    public String getPackageName() {
        return activity.getPackageName();
    }

    @JavascriptInterface
    public boolean isDefaultAssistant() {
        return activity.isDefaultAssistant();
    }

    @JavascriptInterface
    public String getPermissionSummaryJson() {
        return activity.getPermissionSummaryJson();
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
    public void requestNativePermissions() {
        activity.runOnUiThread(activity::requestAssistantPermissionsIfNeeded);
    }

    @JavascriptInterface
    public void openDefaultAssistantSettings() {
        activity.runOnUiThread(activity::openDefaultAssistantSettings);
    }

    @JavascriptInterface
    public void openAppPermissionsSettings() {
        activity.runOnUiThread(activity::openAppPermissionsSettings);
    }

    @JavascriptInterface
    public void openYouTube(String query) {
        activity.runOnUiThread(() -> CommandRouter.openYouTubeSearch(activity, query == null ? "" : query));
    }

    /** Opens WhatsApp/Instagram/etc. in their real apps (same pattern as YouTube). */
    @JavascriptInterface
    public void openTarget(String target, String query) {
        activity.runOnUiThread(() -> CommandRouter.openExternalTarget(
                activity, target == null ? "" : target, query == null ? "" : query));
    }

    @JavascriptInterface
    public void openWhatsApp(String phone, String text) {
        activity.runOnUiThread(() -> CommandRouter.openWhatsApp(
                activity, phone == null ? "" : phone, text == null ? "" : text));
    }

    @JavascriptInterface
    public void openExternalUrl(String url) {
        activity.runOnUiThread(() -> CommandRouter.openUrlExternal(
                activity, url == null ? "" : url));
    }

    @JavascriptInterface
    public void openAppPackage(String packageName) {
        activity.runOnUiThread(() -> CommandRouter.openAppByPackage(
                activity, packageName == null ? "" : packageName));
    }

    @JavascriptInterface
    public void checkForUpdates() {
        activity.runOnUiThread(() -> AppUpdater.checkForUpdates(activity, true));
    }

    @JavascriptInterface
    public void pickGoogleAccount() {
        activity.runOnUiThread(activity::pickGoogleAccount);
    }

    @JavascriptInterface
    public void startWakeListening() {
        activity.runOnUiThread(activity::startWakeListening);
    }

    @JavascriptInterface
    public void stopWakeListening() {
        activity.runOnUiThread(activity::stopWakeListening);
    }

    /**
     * Called by the web layer when WebView Live Voice / Web Speech starts
     * recording, so the native recognizer releases the microphone.
     */
    @JavascriptInterface
    public void pauseWakeService() {
        activity.runOnUiThread(activity::pauseWakeListening);
    }

    /**
     * Called by the web layer when Live Voice stops, or when the app goes to
     * the background, so "Hey Chikki" listening resumes.
     */
    @JavascriptInterface
    public void resumeWakeService() {
        activity.runOnUiThread(activity::resumeWakeListening);
    }

    @JavascriptInterface
    public boolean isWakeEnabled() {
        return activity.isWakeEnabled();
    }

    @JavascriptInterface
    public boolean isWakeServiceRunning() {
        return ChikkiWakeService.isRunning();
    }

    @JavascriptInterface
    public String getAssistantStatusJson() {
        return activity.getAssistantStatusJson();
    }

    @JavascriptInterface
    public void setWakeEnabled(boolean enabled) {
        activity.runOnUiThread(() -> activity.setWakeEnabled(enabled));
    }

    @JavascriptInterface
    public boolean isConversationMode() {
        return activity.isConversationMode();
    }

    @JavascriptInterface
    public void setConversationMode(boolean enabled) {
        activity.setConversationMode(enabled);
    }

    @JavascriptInterface
    public void openBatteryOptimizationSettings() {
        activity.runOnUiThread(activity::openBatteryOptimizationSettings);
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
