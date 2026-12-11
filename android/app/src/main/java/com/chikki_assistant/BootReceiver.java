package com.chikki_assistant;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;

/**
 * Restarts background wake-word listening after a device reboot, when the
 * user has background assistant enabled and Android permits it.
 */
public class BootReceiver extends BroadcastReceiver {

    @Override
    public void onReceive(Context context, Intent intent) {
        if (intent == null || !Intent.ACTION_BOOT_COMPLETED.equals(intent.getAction())) {
            return;
        }
        SharedPreferences prefs = context.getSharedPreferences("chikki_assistant", Context.MODE_PRIVATE);
        if (!prefs.getBoolean("wake_enabled", true)) {
            return;
        }
        try {
            ChikkiWakeService.start(context);
        } catch (Exception ignored) {
            // Android may restrict foreground service starts right after boot
        }
    }
}
