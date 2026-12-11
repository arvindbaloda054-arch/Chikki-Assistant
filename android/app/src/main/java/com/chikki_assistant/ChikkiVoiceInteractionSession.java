package com.chikki_assistant;

import android.content.Context;
import android.os.Bundle;
import android.service.voice.VoiceInteractionSession;
import android.view.Gravity;
import android.view.View;
import android.widget.FrameLayout;

/**
 * Assist session (Default Digital Assistant mode). Renders a compact Google
 * Assistant style bottom sheet over whatever app is in use instead of taking
 * over the whole screen.
 */
public class ChikkiVoiceInteractionSession extends VoiceInteractionSession {

    private static volatile ChikkiVoiceInteractionSession current;

    ChikkiVoiceInteractionSession(Context context) {
        super(context);
    }

    @Override
    public View onCreateContentView() {
        Context context = getContext();
        FrameLayout container = new FrameLayout(context);
        AssistSheetView sheet = new AssistSheetView(context);

        int margin = Math.round(12 * context.getResources().getDisplayMetrics().density);
        FrameLayout.LayoutParams params = new FrameLayout.LayoutParams(
                FrameLayout.LayoutParams.MATCH_PARENT, FrameLayout.LayoutParams.WRAP_CONTENT);
        params.gravity = Gravity.BOTTOM;
        params.setMargins(margin, 0, margin, margin * 2);
        container.addView(sheet, params);
        return container;
    }

    @Override
    public void onShow(Bundle args, int showFlags) {
        super.onShow(args, showFlags);
        current = this;
        AssistUiState.update("Listening…", "", true);
        ChikkiWakeService.start(getContext());
    }

    @Override
    public void onHide() {
        if (current == this) {
            current = null;
        }
        super.onHide();
    }

    public static boolean isActive() {
        return current != null;
    }

    public static void hideActiveSession() {
        ChikkiVoiceInteractionSession session = current;
        current = null;
        if (session != null) {
            try {
                session.hide();
            } catch (Exception ignored) {
                // Session already gone
            }
        }
    }
}
