package com.arvind.chikkiai;

import android.Manifest;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.SystemClock;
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
    private static final int REQUEST_ASSISTANT_PERMISSIONS = 4242;
    private static final long WAKE_START_DEBOUNCE_MS = 800L;

    private volatile String pendingVoiceQuery;
    private volatile boolean wakePausedByWeb = false;
    private long lastWakeStartAt = 0L;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        EdgeToEdge.enable(this);

        if (getIntent() != null) {
            pendingVoiceQuery = getIntent().getStringExtra(EXTRA_VOICE_QUERY);
        }

        if (getBridge() != null && getBridge().getWebView() != null) {
            getBridge().getWebView().addJavascriptInterface(new ChikkiAndroidBridge(this), "ChikkiAndroid");
        }

        requestAssistantPermissionsIfNeeded();
        startWakeServiceDebounced();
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
            startWakeServiceDebounced();
        }
    }

    @Override
    public void onStop() {
        super.onStop();
        // If the WebView was holding the mic, hand it back to "Hey Chikki" listening
        // when the app leaves the foreground.
        if (wakePausedByWeb && !isFinishing() && !isChangingConfigurations() && hasMicrophonePermission()) {
            try {
                resumeWakeListening();
            } catch (Exception ignored) {
                // Background foreground-service start may be restricted by the OS
            }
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
        if (requestCode == REQUEST_ASSISTANT_PERMISSIONS) {
            startWakeServiceDebounced();
        }
    }

    public void startWakeListening() {
        wakePausedByWeb = false;
        startWakeServiceDebounced();
    }

    /**
     * Stops the native wake-word recognizer so the WebView can own the
     * microphone for Live Voice / Web Speech recording.
     */
    public void pauseWakeListening() {
        wakePausedByWeb = true;
        ChikkiWakeService.stop(this);
    }

    /**
     * Restarts the native wake-word recognizer after the WebView released
     * the microphone.
     */
    public void resumeWakeListening() {
        if (!hasMicrophonePermission()) {
            requestAssistantPermissionsIfNeeded();
            return;
        }
        wakePausedByWeb = false;
        startWakeServiceDebounced();
    }

    private void startWakeServiceDebounced() {
        long now = SystemClock.elapsedRealtime();
        if (now - lastWakeStartAt < WAKE_START_DEBOUNCE_MS) {
            return;
        }
        lastWakeStartAt = now;
        if (hasMicrophonePermission()) {
            ChikkiWakeService.start(this);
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
