package com.chikki_assistant;

import android.content.Context;
import android.os.Bundle;
import android.provider.Settings;
import android.service.voice.VoiceInteractionService;
import android.service.voice.VoiceInteractionSession;

/**
 * Entry point that lets Android list Chikki in
 * Settings > "Default digital assistant app".
 */
public class ChikkiVoiceInteractionService extends VoiceInteractionService {

    private static volatile ChikkiVoiceInteractionService instance;

    @Override
    public void onCreate() {
        super.onCreate();
        instance = this;
    }

    @Override
    public void onDestroy() {
        if (instance == this) {
            instance = null;
        }
        super.onDestroy();
    }

    public static boolean isActiveAssistant(Context context) {
        try {
            String voice = Settings.Secure.getString(context.getContentResolver(), "voice_interaction_service");
            return voice != null && voice.contains(context.getPackageName());
        } catch (Exception e) {
            return false;
        }
    }

    /**
     * Shows the assist session when Chikki is the active digital assistant.
     * Returns false when the session cannot be shown (e.g. Google is the default).
     */
    public static boolean showSessionIfActive() {
        ChikkiVoiceInteractionService service = instance;
        if (service == null) {
            return false;
        }
        try {
            service.showSession(new Bundle(), VoiceInteractionSession.SHOW_WITH_ASSIST);
            return true;
        } catch (Exception e) {
            return false;
        }
    }
}
