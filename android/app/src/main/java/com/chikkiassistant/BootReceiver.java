package com.chikkiassistant;

import android.Manifest;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;

/**
 * Restarts background wake-word listening after a device reboot, and also
 * handles the 1-second AlarmManager restart scheduled from
 * {@link ChikkiWakeService#onTaskRemoved} when the user swipes the app
 * away from Recents.
 */
public class BootReceiver extends BroadcastReceiver {

    public static final String ACTION_RESTART_WAKE = "com.chikkiassistant.RESTART_WAKE";

    @Override
    public void onReceive(Context context, Intent intent) {
        if (intent == null) {
            return;
        }
        String action = intent.getAction();
        boolean isBoot = Intent.ACTION_BOOT_COMPLETED.equals(action);
        boolean isRestart = ACTION_RESTART_WAKE.equals(action);
        if (!isBoot && !isRestart) {
            return;
        }
        SharedPreferences prefs = context.getSharedPreferences("chikki_assistant", Context.MODE_PRIVATE);
        if (!prefs.getBoolean("wake_enabled", true)) {
            return;
        }
        if (context.checkSelfPermission(Manifest.permission.RECORD_AUDIO)
                != PackageManager.PERMISSION_GRANTED) {
            return;
        }
        try {
            ChikkiWakeService.start(context);
        } catch (Exception ignored) {
            // Android may restrict foreground service starts in some states
        }
    }
}
