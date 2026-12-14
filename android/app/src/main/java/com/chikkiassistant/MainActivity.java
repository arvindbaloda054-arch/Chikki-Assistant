package com.chikkiassistant;

import android.Manifest;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.PowerManager;
import android.provider.Settings;

import androidx.activity.EdgeToEdge;
import androidx.core.app.ActivityCompat;
import androidx.core.content.ContextCompat;

import com.getcapacitor.BridgeActivity;

import org.json.JSONObject;

import java.util.ArrayList;
import java.util.List;

public class MainActivity extends BridgeActivity {

    public static final String EXTRA_ASSIST_MODE = "assist_mode";
    public static final String EXTRA_VOICE_QUERY = "voice_query";
    public static final String EXTRA_INTERRUPT_STOP = "chikki_interrupt_stop";
    private static final int REQUEST_ASSISTANT_PERMISSIONS = 4242;
    private static final int REQUEST_GOOGLE_ACCOUNT = 4243;
    private static final String PREFS_NAME = "chikki_assistant";
    private static final String KEY_WAKE_ENABLED = "wake_enabled";
    private static final String KEY_CONVERSATION_MODE = "conversation_mode";

    private volatile String pendingVoiceQuery;
    private boolean assistModeActive = false;
    private boolean webMicActive = false;
    private ChikkiAndroidBridge androidBridge;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        EdgeToEdge.enable(this);

        Intent intent = getIntent();
        if (intent != null) {
            pendingVoiceQuery = intent.getStringExtra(EXTRA_VOICE_QUERY);
            assistModeActive = intent.getBooleanExtra(EXTRA_ASSIST_MODE, false);
        }

        if (getBridge() != null && getBridge().getWebView() != null) {
            androidBridge = new ChikkiAndroidBridge(this);
            getBridge().getWebView().addJavascriptInterface(androidBridge, "ChikkiAndroid");
            // PAOV execution status → web badge (Planning/Acting/Observing/Verified)
            ChikkiAccessibilityService.setExecutionListener((phase, label) -> {
                try {
                    if (getBridge() != null && getBridge().getWebView() != null) {
                        String js = "(function(){window.dispatchEvent(new CustomEvent('chikki-exec-status',{detail:{phase:"
                                + org.json.JSONObject.quote(phase)
                                + ",label:" + org.json.JSONObject.quote(label)
                                + "}}));})();";
                        getBridge().getWebView().evaluateJavascript(js, null);
                    }
                } catch (Exception ignored) {
                    // WebView gone — bubble status still updates natively
                }
            });
        }

        if (intent != null && intent.getBooleanExtra(EXTRA_INTERRUPT_STOP, false)) {
            dispatchInterruptStopToWeb();
        }

        requestAssistantPermissionsIfNeeded();
        if (isWakeEnabled() && !webMicActive) {
            startAssistantListening();
        }
        AppUpdater.checkForUpdates(this);
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        if (intent == null) {
            return;
        }
        String query = intent.getStringExtra(EXTRA_VOICE_QUERY);
        if (query != null) {
            pendingVoiceQuery = query;
        }
        if (intent.getBooleanExtra(EXTRA_ASSIST_MODE, false)) {
            assistModeActive = true;
        }
        if (assistModeActive || query != null) {
            startAssistantListening();
        }
        if (query != null) {
            dispatchQueryToWeb(query);
        }
        if (intent.getBooleanExtra(EXTRA_INTERRUPT_STOP, false)) {
            dispatchInterruptStopToWeb();
        }
    }

    /**
     * TTS playback state from the web layer: while speaking, the wake
     * service switches to interrupt-watch (listening only for
     * stop/chup/bas) instead of pausing; when playback ends it hands the
     * mic back per the previous pause/resume semantics.
     */
    public void setTtsPlaying(boolean playing) {
        try {
            if (playing) {
                webMicActive = true;
                if (isWakeEnabled() && hasMicrophonePermission()) {
                    ChikkiWakeService.start(this);
                }
                ChikkiWakeService.setInterruptWatch(true);
            } else {
                ChikkiWakeService.setInterruptWatch(false);
                if (webMicActive) {
                    // Web hands-free owns the mic again — stop native service
                    ChikkiWakeService.stop(this);
                } else {
                    ChikkiWakeService.returnToWakeModeFromInterrupt();
                }
            }
        } catch (Exception ignored) {
            // Wake service unavailable — web TTS continues unaffected
        }
    }

    private void dispatchInterruptStopToWeb() {
        try {
            if (androidBridge != null) {
                androidBridge.stopSpeaking();
            }
        } catch (Exception ignored) {
            // Bridge not ready yet
        }
        try {
            if (getBridge() != null && getBridge().getWebView() != null) {
                getBridge().getWebView().evaluateJavascript(
                        "(function(){window.dispatchEvent(new CustomEvent('chikki-interrupt-stop'));})();",
                        null);
            }
        } catch (Exception ignored) {
            // WebView not ready; the stop still happened natively
        }
    }

    private void dispatchQueryToWeb(String query) {
        try {
            if (getBridge() == null || getBridge().getWebView() == null) {
                return;
            }
            String js = "(function(){window.dispatchEvent(new CustomEvent('chikki-native-query',{detail:"
                    + JSONObject.quote(query) + "}));})();";
            getBridge().getWebView().evaluateJavascript(js, null);
        } catch (Exception ignored) {
            // Web layer not ready; the query stays pending for the next mount
        }
    }

    public boolean hasMicrophonePermission() {
        return ContextCompat.checkSelfPermission(this, Manifest.permission.RECORD_AUDIO) == PackageManager.PERMISSION_GRANTED;
    }

    public void requestAssistantPermissionsIfNeeded() {
        List<String> missing = new ArrayList<>();
        if (!hasMicrophonePermission()) {
            missing.add(Manifest.permission.RECORD_AUDIO);
        }
        if (ContextCompat.checkSelfPermission(this, Manifest.permission.CAMERA) != PackageManager.PERMISSION_GRANTED) {
            missing.add(Manifest.permission.CAMERA);
        }
        if (ContextCompat.checkSelfPermission(this, Manifest.permission.CALL_PHONE) != PackageManager.PERMISSION_GRANTED) {
            missing.add(Manifest.permission.CALL_PHONE);
        }
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU
                && ContextCompat.checkSelfPermission(this, Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED) {
            missing.add(Manifest.permission.POST_NOTIFICATIONS);
        }
        if (!missing.isEmpty()) {
            ActivityCompat.requestPermissions(this, missing.toArray(new String[0]), REQUEST_ASSISTANT_PERMISSIONS);
        }
    }

    @Override
    public void onRequestPermissionsResult(int requestCode, String[] permissions, int[] grantResults) {
        super.onRequestPermissionsResult(requestCode, permissions, grantResults);
        if (requestCode == REQUEST_ASSISTANT_PERMISSIONS && isWakeEnabled()) {
            startAssistantListening();
        }
    }

    private void startAssistantListening() {
        if (ChikkiWakeService.isRunning()) {
            return;
        }
        if (hasMicrophonePermission()) {
            ChikkiWakeService.start(this);
            maybeRequestIgnoreBatteryOptimizationsOnce();
        } else {
            requestAssistantPermissionsIfNeeded();
        }
    }

    /**
     * Shows Android's one-time "allow background use" dialog so the system
     * does not kill the microphone foreground service while the app is
     * minimized or swiped away. Asked at most once automatically; the
     * settings button can re-ask any time via the bridge.
     */
    private void maybeRequestIgnoreBatteryOptimizationsOnce() {
        try {
            SharedPreferences prefs = prefs();
            if (prefs.getBoolean("battery_opt_requested_once", false)) {
                return;
            }
            PowerManager pm = (PowerManager) getSystemService(POWER_SERVICE);
            if (pm != null && !pm.isIgnoringBatteryOptimizations(getPackageName())) {
                prefs.edit().putBoolean("battery_opt_requested_once", true).apply();
                requestIgnoreBatteryOptimizations();
            }
        } catch (Exception ignored) {
            // Battery settings unavailable on this device
        }
    }

    /** Opens the system "Display over other apps" permission page for this app. */
    public void openOverlayPermissionSettings() {
        try {
            if (!Settings.canDrawOverlays(this)) {
                Intent intent = new Intent(
                        Settings.ACTION_MANAGE_OVERLAY_PERMISSION,
                        Uri.parse("package:" + getPackageName()));
                intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                startActivity(intent);
            }
        } catch (Exception ignored) {
            // Settings page unavailable on this device
        }
    }

    /** Shows the system ignore-battery-optimizations dialog for this app. */
    public void requestIgnoreBatteryOptimizations() {
        try {
            PowerManager pm = (PowerManager) getSystemService(POWER_SERVICE);
            if (pm != null && !pm.isIgnoringBatteryOptimizations(getPackageName())) {
                Intent intent = new Intent(Settings.ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS);
                intent.setData(Uri.parse("package:" + getPackageName()));
                intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                startActivity(intent);
            }
        } catch (Exception ignored) {
            // Dialog unavailable — the settings button still opens guidance
        }
    }

    private SharedPreferences prefs() {
        return getSharedPreferences(PREFS_NAME, MODE_PRIVATE);
    }

    public boolean isWakeEnabled() {
        return prefs().getBoolean(KEY_WAKE_ENABLED, true);
    }

    public void setWakeEnabled(boolean enabled) {
        prefs().edit().putBoolean(KEY_WAKE_ENABLED, enabled).apply();
        if (enabled) {
            startAssistantListening();
        } else {
            ChikkiWakeService.stop(this);
        }
    }

    public boolean isConversationMode() {
        return prefs().getBoolean(KEY_CONVERSATION_MODE, true);
    }

    public void setConversationMode(boolean enabled) {
        prefs().edit().putBoolean(KEY_CONVERSATION_MODE, enabled).apply();
    }

    public String getAssistantStatusJson() {
        JSONObject json = new JSONObject();
        try {
            json.put("wakeEnabled", isWakeEnabled());
            json.put("serviceRunning", ChikkiWakeService.isRunning());
            json.put("conversationMode", isConversationMode());
            json.put("microphone", hasMicrophonePermission());
            json.put("isDefaultAssistant", isDefaultAssistant());
        } catch (Exception ignored) {
            // Return whatever was written
        }
        return json.toString();
    }

    public void openBatteryOptimizationSettings() {
        try {
            startActivity(new Intent(Settings.ACTION_IGNORE_BATTERY_OPTIMIZATION_SETTINGS)
                    .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK));
        } catch (Exception e) {
            try {
                startActivity(new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS,
                        Uri.parse("package:" + getPackageName())).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK));
            } catch (Exception ignored) {
                // Settings unavailable
            }
        }
    }

    /**
     * Explicit start (web mic button / bridge call). Enables background listening.
     */
    public void startWakeListening() {
        setWakeEnabled(true);
        webMicActive = false;
        startAssistantListening();
    }

    /**
     * User turned wake-word listening off.
     */
    public void stopWakeListening() {
        setWakeEnabled(false);
        ChikkiWakeService.stop(this);
    }

    /**
     * Stops the native recognizer so the WebView can own the microphone.
     */
    public void pauseWakeListening() {
        webMicActive = true;
        ChikkiWakeService.stop(this);
    }

    /**
     * Restarts background wake listening when the web mic is no longer recording.
     */
    public void resumeWakeListening() {
        if (webMicActive) {
            return;
        }
        if (isWakeEnabled() && hasMicrophonePermission()) {
            startAssistantListening();
        }
    }

    public boolean isDefaultAssistant() {
        try {
            String assistant = Settings.Secure.getString(getContentResolver(), "assistant");
            String voiceInteraction = Settings.Secure.getString(getContentResolver(), "voice_interaction_service");
            return (assistant != null && assistant.contains(getPackageName()))
                    || (voiceInteraction != null && voiceInteraction.contains(getPackageName()));
        } catch (Exception e) {
            return false;
        }
    }

    public String getPermissionSummaryJson() {
        JSONObject json = new JSONObject();
        try {
            json.put("microphone", hasMicrophonePermission());
            json.put("camera", ContextCompat.checkSelfPermission(this, Manifest.permission.CAMERA) == PackageManager.PERMISSION_GRANTED);
            json.put("callPhone", ContextCompat.checkSelfPermission(this, Manifest.permission.CALL_PHONE) == PackageManager.PERMISSION_GRANTED);
            json.put("notifications", Build.VERSION.SDK_INT < Build.VERSION_CODES.TIRAMISU
                    || ContextCompat.checkSelfPermission(this, Manifest.permission.POST_NOTIFICATIONS) == PackageManager.PERMISSION_GRANTED);
            json.put("isDefaultAssistant", isDefaultAssistant());
        } catch (Exception ignored) {
            // Return whatever was written
        }
        return json.toString();
    }

    public void openDefaultAssistantSettings() {
        try {
            startActivity(new Intent(Settings.ACTION_VOICE_INPUT_SETTINGS)
                    .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK));
        } catch (Exception e) {
            try {
                startActivity(new Intent(Settings.ACTION_SETTINGS).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK));
            } catch (Exception ignored) {
                // Settings unavailable
            }
        }
    }

    public void openAppPermissionsSettings() {
        Intent intent = new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS,
                Uri.parse("package:" + getPackageName()));
        intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        try {
            startActivity(intent);
        } catch (Exception ignored) {
            // Settings unavailable
        }
    }

    /**
     * Opens the native Android account picker so the user can choose one of the
     * Gmail accounts already signed in on the device. The selected profile is
     * returned to the web layer via the "chikki-google-account" event.
     */
    public void pickGoogleAccount() {
        try {
            android.accounts.AccountManager accountManager = android.accounts.AccountManager.get(this);
            Intent intent = accountManager.newChooseAccountIntent(
                    null, null, new String[]{"com.google"}, false, null, null, null, null);
            startActivityForResult(intent, REQUEST_GOOGLE_ACCOUNT);
        } catch (Exception e) {
            dispatchGoogleAccount(null, null, "Account picker unavailable");
        }
    }

    @Override
    protected void onActivityResult(int requestCode, int resultCode, Intent data) {
        if (requestCode == REQUEST_GOOGLE_ACCOUNT) {
            if (resultCode == RESULT_OK && data != null) {
                String accountEmail = data.getStringExtra(android.accounts.AccountManager.KEY_ACCOUNT_NAME);
                dispatchGoogleAccount(accountEmail, null, accountEmail == null ? "No account selected" : null);
            } else {
                dispatchGoogleAccount(null, null, "Account selection cancelled");
            }
            return;
        }
        super.onActivityResult(requestCode, resultCode, data);
    }

    private void dispatchGoogleAccount(String accountEmail, String accountName, String error) {
        try {
            JSONObject detail = new JSONObject();
            if (accountEmail != null) {
                detail.put("email", accountEmail);
            }
            if (accountName != null) {
                detail.put("name", accountName);
            }
            if (error != null) {
                detail.put("error", error);
            }
            String js = "(function(){window.dispatchEvent(new CustomEvent('chikki-google-account',{detail:"
                    + detail.toString() + "}));})();";
            if (getBridge() != null && getBridge().getWebView() != null) {
                getBridge().getWebView().evaluateJavascript(js, null);
            }
        } catch (Exception ignored) {
            // Web layer not ready
        }
    }

    public String consumePendingQuery() {
        String query = pendingVoiceQuery;
        pendingVoiceQuery = null;
        return query;
    }

    public String executeLocalCommand(String command) {
        CommandRouter.Result result = CommandRouter.route(this, command);
        return result.handled ? result.spoken : null;
    }
}
