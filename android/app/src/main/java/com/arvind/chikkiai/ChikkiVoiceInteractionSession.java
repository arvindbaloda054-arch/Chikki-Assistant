package com.arvind.chikkiai;

import android.content.Context;
import android.content.Intent;
import android.os.Bundle;
import android.os.SystemClock;
import android.service.voice.VoiceInteractionSession;

/**
 * Assist session shown when the user invokes the default assistant
 * (long-press home / power gesture). It opens the app in assistant mode once
 * per activation and ignores duplicate onShow callbacks.
 */
public class ChikkiVoiceInteractionSession extends VoiceInteractionSession {

    private static final long LAUNCH_DEBOUNCE_MS = 1500L;
    private static volatile long lastLaunchAt = 0L;

    ChikkiVoiceInteractionSession(Context context) {
        super(context);
    }

    @Override
    public void onShow(Bundle args, int showFlags) {
        super.onShow(args, showFlags);

        long now = SystemClock.elapsedRealtime();
        if (now - lastLaunchAt < LAUNCH_DEBOUNCE_MS) {
            hide();
            return;
        }
        lastLaunchAt = now;

        Intent intent = new Intent(getContext(), MainActivity.class);
        intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        intent.putExtra(MainActivity.EXTRA_ASSIST_MODE, true);
        // Hide the assistant overlay first so it cannot block or swallow the launched app
        hide();
        try {
            getContext().startActivity(intent);
        } catch (Exception ignored) {
            // Ignore launch failures
        }
    }
}
