package com.arvind.chikkiai;

import android.Manifest;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.database.ContentObserver;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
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

    private volatile String pendingVoiceQuery;
    private boolean assistModeActive = false;

    private final ContentObserver assistantObserver = new ContentObserver(new Handler(Looper.getMainLooper())) {
        @Override
        public void onChange(boolean selfChange) {
            // Default assistant switched to Google or another app: go silent immediately
            if (!isDefaultAssistant()) {
                assistModeActive = false;
                ChikkiWakeService.stop(MainActivity.this);
            }
        }
    };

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
            getBridge().getWebView().addJavascriptInterface(new ChikkiAndroidBridge(this), "ChikkiAndroid");
        }

        registerAssistantObserver();
        requestAssistantPermissionsIfNeeded();
        // Listening is on-demand only: never auto-start on plain app launch
        if (assistModeActive || pendingVoiceQuery != null) {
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
    }

    @Override
    public void onStop() {
        super.onStop();
        // Stay 100% silent in the background: stop listening when the app is not visible
        if (!isChangingConfigurations()) {
            assistModeActive = false;
            ChikkiWakeService.stop(this);
        }
    }

    @Override
    protected void onDestroy() {
        try {
            getContentResolver().unregisterContentObserver(assistantObserver);
        } catch (Exception ignored) {
            // Observer was not registered
        }
        super.onDestroy();
    }

    private void registerAssistantObserver() {
        try {
            getContentResolver().registerContentObserver(
                    Settings.Secure.getUriFor("assistant"), false, assistantObserver);
            getContentResolver().registerContentObserver(
                    Settings.Secure.getUriFor("voice_interaction_service"), false, assistantObserver);
        } catch (Exception ignored) {
            // Settings provider unavailable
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
        if (requestCode == REQUEST_ASSISTANT_PERMISSIONS && assistModeActive) {
            startAssistantListening();
        }
    }

    private void startAssistantListening() {
        if (hasMicrophonePermission()) {
            ChikkiWakeService.start(this);
        } else {
            requestAssistantPermissionsIfNeeded();
        }
    }

    /**
     * Explicit start (web mic button / bridge call).
     */
    public void startWakeListening() {
        startAssistantListening();
    }

    /**
     * Stops the native recognizer so the WebView can own the microphone.
     */
    public void pauseWakeListening() {
        ChikkiWakeService.stop(this);
    }

    /**
     * Intentionally does not restart listening: on-demand only, so the app never
     * beeps or listens in the background.
     */
    public void resumeWakeListening() {
        // No-op by design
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
