package com.chikki_assistant;

import java.util.concurrent.CopyOnWriteArrayList;

/**
 * Shared in-process state between the voice service and the assistant sheet UI.
 */
public final class AssistUiState {

    public interface Listener {
        void onAssistStateChanged();
    }

    private static final CopyOnWriteArrayList<Listener> LISTENERS = new CopyOnWriteArrayList<>();

    private static volatile String status = "Tap and speak";
    private static volatile String transcript = "";
    private static volatile boolean listening = false;

    private AssistUiState() {
    }

    public static void update(String newStatus, String newTranscript, boolean isListening) {
        status = newStatus == null ? "" : newStatus;
        transcript = newTranscript == null ? "" : newTranscript;
        listening = isListening;
        for (Listener listener : LISTENERS) {
            try {
                listener.onAssistStateChanged();
            } catch (Exception ignored) {
                // A broken listener must not break the service
            }
        }
    }

    public static void addListener(Listener listener) {
        LISTENERS.addIfAbsent(listener);
    }

    public static void removeListener(Listener listener) {
        LISTENERS.remove(listener);
    }

    public static String getStatus() {
        return status;
    }

    public static String getTranscript() {
        return transcript;
    }

    public static boolean isListening() {
        return listening;
    }
}
