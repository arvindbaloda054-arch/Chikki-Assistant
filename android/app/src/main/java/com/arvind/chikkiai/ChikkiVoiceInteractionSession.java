package com.arvind.chikkiai;

import android.content.Context;
import android.content.Intent;
import android.os.Bundle;
import android.service.voice.VoiceInteractionSession;

/**
 * Assist session shown when the user invokes the default assistant
 * (long-press home / power gesture). It opens the app in assistant mode.
 */
public class ChikkiVoiceInteractionSession extends VoiceInteractionSession {

    ChikkiVoiceInteractionSession(Context context) {
        super(context);
    }

    @Override
    public void onShow(Bundle args, int showFlags) {
        super.onShow(args, showFlags);

        Intent intent = new Intent(getContext(), MainActivity.class);
        intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        intent.putExtra(MainActivity.EXTRA_ASSIST_MODE, true);
        try {
            getContext().startActivity(intent);
        } catch (Exception ignored) {
            // Ignore launch failures
        }
        hide();
    }
}
