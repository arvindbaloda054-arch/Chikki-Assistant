package com.arvind.chikkiai;

import android.Manifest;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.os.Build;
import android.os.Bundle;

import androidx.activity.EdgeToEdge;
import androidx.core.app.ActivityCompat;
import androidx.core.content.ContextCompat;

import com.getcapacitor.BridgeActivity;

import java.util.ArrayList;
import java.util.List;

public class MainActivity extends BridgeActivity {

    public static final String EXTRA_ASSIST_MODE = "assist_mode";
    public static final String EXTRA_VOICE_QUERY = "voice_query";
    private static final int REQUEST_ASSISTANT_PERMISSIONS = 4242;

    private volatile String pendingVoiceQuery;
    private volatile boolean wakePausedByWeb = false;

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
        if (hasMicrophonePermission()) {
            ChikkiWakeService.start(this);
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
        if (intent.getBooleanExtra(EXTRA_ASSIST_MODE, false) && hasMicrophonePermission()) {
            ChikkiWakeService.start(this);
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
        if (requestCode == REQUEST_ASSISTANT_PERMISSIONS && hasMicrophonePermission()) {
            ChikkiWakeService.start(this);
        }
    }

    public void startWakeListening() {
        wakePausedByWeb = false;
        if (hasMicrophonePermission()) {
            ChikkiWakeService.start(this);
        } else {
            requestAssistantPermissionsIfNeeded();
        }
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
        ChikkiWakeService.start(this);
    }

    @Override
    protected void onStop() {
        super.onStop();
        // If the WebView was holding the mic, hand it back to "Hey JK" listening
        // when the app leaves the foreground.
        if (wakePausedByWeb && hasMicrophonePermission()) {
            try {
                resumeWakeListening();
            } catch (Exception ignored) {
                // Background foreground-service start may be restricted by the OS
            }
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
