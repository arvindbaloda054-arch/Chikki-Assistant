package com.chikkiassistant;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.ServiceInfo;
import android.media.AudioManager;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.IBinder;
import android.os.Looper;
import android.os.SystemClock;
import android.speech.RecognitionListener;
import android.speech.RecognizerIntent;
import android.speech.SpeechRecognizer;
import android.speech.tts.TextToSpeech;
import android.speech.tts.UtteranceProgressListener;
import android.util.Log;

import androidx.core.app.NotificationCompat;

import java.util.ArrayList;
import java.util.Locale;
import java.util.concurrent.atomic.AtomicBoolean;

/**
 * Always-on background assistant service.
 * <p>
 * Idle mode runs a SpeechRecognizer wake-word loop
 * for "CHI KI". After activation the existing SpeechRecognizer captures the
 * command, the native router executes it and conversation mode can continue
 * without another wake word. No vibration and no harsh recognizer chime.
 */
public class ChikkiWakeService extends Service implements RecognitionListener {

    private static final String TAG = "ChikkiVoice";
    private static final String CHANNEL_ID = "chikki_assistant";
    private static final int NOTIFICATION_ID = 8741;
    private static final String UTTERANCE_REPLY = "chikki_reply";
    private static final long BEEP_MUTE_MS = 700L;
    private static final long REPEAT_SPEECH_WINDOW_MS = 2500L;
    private static final int MAX_CONVERSATION_TURNS = 5;
    private static final String PREFS_NAME = "chikki_assistant";
    private static final String KEY_CONVERSATION_MODE = "conversation_mode";

    private static final String[] WAKE_WORDS = {
            "hey chikki", "hey chekie", "hey cheky", "hey chikie", "hey chiki", "hey chikky",
            "hi chikki", "ok chikki", "oye chikki", "o chikki", "chi ki", "chiki",
            "हे चिक्की", "हे चिकी", "ओ चिक्की", "अरे चिक्की", "ए चिक्की", "चिक्की", "ची की"
    };

    private static final int[] MUTED_STREAMS = {
            AudioManager.STREAM_MUSIC,
            AudioManager.STREAM_SYSTEM,
            AudioManager.STREAM_NOTIFICATION,
    };

    private static final AtomicBoolean RUNNING = new AtomicBoolean(false);

    private static volatile ChikkiWakeService instance;

    // While TTS is playing, the recognizer keeps listening ONLY for
    // interrupt/stop utterances ("stop", "ruk jao", "bas", "chup").
    private boolean interruptWatch = false;

    public static boolean isRunning() {
        return RUNNING.get();
    }

    /** Called from MainActivity when web TTS playback starts/stops. */
    public static void setInterruptWatch(boolean enabled) {
        ChikkiWakeService svc = instance;
        if (svc != null) {
            svc.handler.post(() -> svc.applyInterruptWatch(enabled));
        }
    }

    /** Returns the service to wake-word mode after interrupt-watch ends. */
    public static void returnToWakeModeFromInterrupt() {
        ChikkiWakeService svc = instance;
        if (svc != null) {
            svc.handler.post(() -> {
                svc.interruptWatch = false;
                svc.returnToWakeMode();
            });
        }
    }

    private final Handler handler = new Handler(Looper.getMainLooper());

    private SpeechRecognizer recognizer;
    private TextToSpeech tts;
    private AudioManager audioManager;
    // Wake-word loop via SpeechRecognizer (no bundled offline model — keeps APK small)
    private boolean wakeLoopActive = false;
    private int[] savedVolumes;

    private boolean shouldListen = true;
    private boolean wakeMode = true;
    private boolean awaitingCommand = false;
    private boolean speaking = false;
    private boolean recognizing = false;
    private int conversationTurns = 0;
    private int busyRetries = 0;
    private long lastSpokenAt = 0L;
    private String lastSpokenText = "";

    private final Runnable unmuteRunnable = new Runnable() {
        @Override
        public void run() {
            restoreVolumes();
        }
    };

    private final Runnable restartRunnable = new Runnable() {
        @Override
        public void run() {
            if (!shouldListen || recognizer == null || speaking) {
                return;
            }
            muteRecognizerChime();
            try {
                recognizing = true;
                Intent intent = new Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH);
                intent.putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM);
                intent.putExtra(RecognizerIntent.EXTRA_PARTIAL_RESULTS, true);
                intent.putExtra(RecognizerIntent.EXTRA_MAX_RESULTS, 3);
                intent.putExtra(RecognizerIntent.EXTRA_CALLING_PACKAGE, getPackageName());
                intent.putExtra(RecognizerIntent.EXTRA_LANGUAGE, Locale.getDefault().toLanguageTag());
                intent.putExtra(RecognizerIntent.EXTRA_SPEECH_INPUT_COMPLETE_SILENCE_LENGTH_MILLIS, 1800L);
                intent.putExtra(RecognizerIntent.EXTRA_SPEECH_INPUT_POSSIBLY_COMPLETE_SILENCE_LENGTH_MILLIS, 1800L);
                recognizer.startListening(intent);
            } catch (Exception e) {
                Log.w(TAG, "startListening failed", e);
                recognizing = false;
                restoreVolumes();
                handler.postDelayed(this, 1500);
            }
        }
    };

    public static void start(Context context) {
        Intent intent = new Intent(context, ChikkiWakeService.class);
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            context.startForegroundService(intent);
        } else {
            context.startService(intent);
        }
    }

    public static void stop(Context context) {
        context.stopService(new Intent(context, ChikkiWakeService.class));
    }

    @Override
    public void onCreate() {
        super.onCreate();
        instance = this;
        RUNNING.set(true);
        audioManager = (AudioManager) getSystemService(Context.AUDIO_SERVICE);
        initTts();
        if (SpeechRecognizer.isRecognitionAvailable(this)) {
            recognizer = SpeechRecognizer.createSpeechRecognizer(this);
            recognizer.setRecognitionListener(this);
        } else {
            Log.w(TAG, "Speech recognition is not available on this device");
        }
    }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        if (!startAsForeground()) {
            stopSelf();
            return START_NOT_STICKY;
        }
        shouldListen = true;
        if (wakeMode) {
            startWakeMode();
        }
        return START_STICKY;
    }

    @Override
    public IBinder onBind(Intent intent) {
        return null;
    }

    @Override
    public void onDestroy() {
        if (instance == this) {
            instance = null;
        }
        RUNNING.set(false);
        shouldListen = false;
        handler.removeCallbacksAndMessages(null);
        restoreVolumes();
        if (recognizer != null) {
            try {
                recognizer.cancel();
            } catch (Exception ignored) {
                // Already released
            }
            recognizer.destroy();
            recognizer = null;
        }
        if (tts != null) {
            tts.shutdown();
            tts = null;
        }
        super.onDestroy();
    }

    // ------------------------------------------------------------- foreground

    private boolean startAsForeground() {
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                NotificationManager manager = (NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE);
                if (manager != null && manager.getNotificationChannel(CHANNEL_ID) == null) {
                    NotificationChannel channel = new NotificationChannel(CHANNEL_ID, "Chikki Assistant", NotificationManager.IMPORTANCE_LOW);
                    channel.setDescription("Silent background wake-word listening");
                    channel.setSound(null, null);
                    channel.enableVibration(false);
                    manager.createNotificationChannel(channel);
                }
            }

            Intent openIntent = new Intent(this, MainActivity.class);
            openIntent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP);
            int pendingFlags = PendingIntent.FLAG_UPDATE_CURRENT;
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                pendingFlags |= PendingIntent.FLAG_IMMUTABLE;
            }
            PendingIntent contentIntent = PendingIntent.getActivity(this, 0, openIntent, pendingFlags);

            Notification notification = new NotificationCompat.Builder(this, CHANNEL_ID)
                    .setContentTitle("Chikki Assistant active")
                    .setContentText("Say \"CHI KI\" to wake me up")
                    .setSmallIcon(android.R.drawable.ic_btn_speak_now)
                    .setOngoing(true)
                    .setSilent(true)
                    .setContentIntent(contentIntent)
                    .setPriority(NotificationCompat.PRIORITY_LOW)
                    .build();

            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                startForeground(NOTIFICATION_ID, notification, ServiceInfo.FOREGROUND_SERVICE_TYPE_MICROPHONE);
            } else {
                startForeground(NOTIFICATION_ID, notification);
            }
            return true;
        } catch (Exception e) {
            Log.w(TAG, "Unable to start foreground listening", e);
            return false;
        }
    }

    // --------------------------------------------------------------- wake mode

    private void startWakeMode() {
        wakeMode = true;
        wakeLoopActive = true;
        awaitingCommand = false;
        conversationTurns = 0;
        busyRetries = 0;
        AssistUiState.update("Say \"CHI KI\"", "", false);
        startListening(0);
    }

    private void handleWakeWord(String phrase) {
        if (!shouldListen || !wakeMode) {
            return;
        }
        wakeMode = false;
        wakeLoopActive = false;
        busyRetries = 0;
        AssistUiState.update("Listening…", "", true);
        openAssistantUi();
        playWakeFeedback();
        awaitingCommand = true;
        startListening(320);
    }

    /**
     * Interrupt-watch: while the web layer is speaking (TTS), keep the
     * SpeechRecognizer listening ONLY for stop utterances so the user can
     * interrupt mid-speech. Wake-word (Vosk) pauses to free the mic.
     */
    private void applyInterruptWatch(boolean enabled) {
        interruptWatch = enabled;
        if (!enabled) {
            return;
        }
        if (!shouldListen || recognizer == null) {
            return;
        }
        wakeMode = false;
        wakeLoopActive = false;
        awaitingCommand = true;
        startListening(0);
    }

    private boolean isStopUtterance(String text) {
        if (text == null) {
            return false;
        }
        String lower = text.trim().toLowerCase(Locale.ROOT);
        String remainder = stripWakeWord(lower);
        if (remainder != null) {
            lower = remainder.trim();
        }
        if (lower.isEmpty()) {
            return false;
        }
        String[] words = lower.split("\\s+");
        if (words.length > 5) {
            return false;
        }
        for (String word : words) {
            String clean = word.replaceAll("[^a-z\\u0900-\\u097F]", "");
            if (clean.equals("stop") || clean.equals("ruk") || clean.equals("ruko")
                    || clean.equals("bas") || clean.equals("chup") || clean.equals("shant")
                    || clean.equals("रुको") || clean.equals("रुक") || clean.equals("बस")
                    || clean.equals("चुप")) {
                return true;
            }
        }
        return false;
    }

    private void handleInterruptStop() {
        interruptWatch = false;
        awaitingCommand = false;
        speaking = false;
        if (tts != null) {
            try {
                tts.stop();
            } catch (Exception ignored) {
                // TTS already idle
            }
        }
        // Notify MainActivity → web layer stops playback + aborts generation
        Intent intent = new Intent(this, MainActivity.class);
        intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        intent.putExtra(MainActivity.EXTRA_INTERRUPT_STOP, true);
        try {
            startActivity(intent);
        } catch (Exception ignored) {
            // MainActivity may be finishing; web keeps playing to its end
        }
        AssistUiState.update("", "Theek hai, main sun rahi hoon.", false);
        speak("Theek hai, main sun rahi hoon.");
    }

    private void returnToWakeMode() {
        awaitingCommand = false;
        conversationTurns = 0;
        if (ChikkiVoiceInteractionSession.isActive()) {
            ChikkiVoiceInteractionSession.hideActiveSession();
        }
        startWakeMode();
    }

    private boolean isConversationMode() {
        SharedPreferences prefs = getSharedPreferences(PREFS_NAME, MODE_PRIVATE);
        return prefs.getBoolean(KEY_CONVERSATION_MODE, true);
    }

    /**
     * Google Assistant style feedback: after the harsh system beep window
     * (~150ms) restore audio and play a soft, pleasant chime. No vibration.
     */
    private void playWakeFeedback() {
        handler.postDelayed(() -> {
            restoreVolumes();
            SoftChime.play();
        }, 180L);
    }

    private void openAssistantUi() {
        if (ChikkiVoiceInteractionService.isActiveAssistant(this)
                && ChikkiVoiceInteractionService.showSessionIfActive()) {
            return;
        }
        Intent intent = new Intent(this, AssistSheetActivity.class);
        intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        try {
            startActivity(intent);
        } catch (Exception e) {
            Log.w(TAG, "Unable to show the assistant sheet", e);
        }
    }

    // ------------------------------------------------------------------ audio

    private void muteRecognizerChime() {
        if (audioManager == null) {
            return;
        }
        try {
            if (savedVolumes == null) {
                savedVolumes = new int[MUTED_STREAMS.length];
                for (int i = 0; i < MUTED_STREAMS.length; i++) {
                    savedVolumes[i] = audioManager.getStreamVolume(MUTED_STREAMS[i]);
                    audioManager.setStreamVolume(MUTED_STREAMS[i], 0, 0);
                }
            }
            handler.removeCallbacks(unmuteRunnable);
            handler.postDelayed(unmuteRunnable, BEEP_MUTE_MS);
        } catch (Exception e) {
            Log.w(TAG, "Unable to mute recognizer chime", e);
        }
    }

    private void restoreVolumes() {
        handler.removeCallbacks(unmuteRunnable);
        if (audioManager == null || savedVolumes == null) {
            return;
        }
        try {
            for (int i = 0; i < MUTED_STREAMS.length; i++) {
                audioManager.setStreamVolume(MUTED_STREAMS[i], savedVolumes[i], 0);
            }
        } catch (Exception e) {
            Log.w(TAG, "Unable to restore volumes", e);
        }
        savedVolumes = null;
    }

    // ----------------------------------------------------------------- speech

    private void startListening(long delayMs) {
        if (!shouldListen || recognizer == null || speaking) {
            return;
        }
        handler.removeCallbacks(restartRunnable);
        handler.postDelayed(restartRunnable, delayMs);
    }

    private void configureVoice() {
        try {
            tts.setPitch(1.08f);
            tts.setSpeechRate(0.98f);
            Locale hindi = new Locale("hi", "IN");
            Locale locale = tts.isLanguageAvailable(hindi) >= TextToSpeech.LANG_AVAILABLE
                    ? hindi
                    : Locale.getDefault();
            tts.setLanguage(locale);
            String language = locale.getLanguage();
            java.util.Set<android.speech.tts.Voice> voices = tts.getVoices();
            if (voices != null) {
                for (android.speech.tts.Voice voice : voices) {
                    String name = voice.getName().toLowerCase(Locale.ROOT);
                    if (!voice.getLocale().getLanguage().equals(language)) {
                        continue;
                    }
                    if (name.contains("female") || name.contains("f-") || name.endsWith("-f")) {
                        tts.setVoice(voice);
                        break;
                    }
                }
            }
        } catch (Exception ignored) {
            // Keep engine defaults
        }
    }

    private void initTts() {
        tts = new TextToSpeech(this, status -> {
            if (status != TextToSpeech.SUCCESS || tts == null) {
                return;
            }
            configureVoice();
            tts.setOnUtteranceProgressListener(new UtteranceProgressListener() {
                @Override
                public void onStart(String utteranceId) {
                    // No-op
                }

                @Override
                public void onDone(String utteranceId) {
                    handler.post(ChikkiWakeService.this::resumeAfterSpeech);
                }

                @Override
                public void onError(String utteranceId) {
                    handler.post(ChikkiWakeService.this::resumeAfterSpeech);
                }
            });
        });
    }

    private void resumeAfterSpeech() {
        speaking = false;
        if (isConversationMode() && conversationTurns < MAX_CONVERSATION_TURNS) {
            awaitingCommand = true;
            startListening(350);
        } else {
            returnToWakeMode();
        }
    }

    private void speak(String text) {
        if (text == null || text.isEmpty()) {
            resumeAfterSpeech();
            return;
        }
        long now = SystemClock.elapsedRealtime();
        if (text.equals(lastSpokenText) && now - lastSpokenAt < REPEAT_SPEECH_WINDOW_MS) {
            resumeAfterSpeech();
            return;
        }
        lastSpokenText = text;
        lastSpokenAt = now;
        restoreVolumes();
        speaking = true;
        if (tts != null) {
            tts.speak(text, TextToSpeech.QUEUE_FLUSH, null, UTTERANCE_REPLY);
        } else {
            speaking = false;
            resumeAfterSpeech();
        }
    }

    private String stripWakeWord(String text) {
        String lower = text.toLowerCase(Locale.ROOT);
        int bestEnd = -1;
        for (String wake : WAKE_WORDS) {
            int index = lower.indexOf(wake);
            if (index >= 0) {
                bestEnd = Math.max(bestEnd, index + wake.length());
            }
        }
        if (bestEnd < 0 && lower.contains("chikki")) {
            bestEnd = lower.indexOf("chikki") + "chikki".length();
        }
        if (bestEnd < 0 && lower.contains("chiki")) {
            bestEnd = lower.indexOf("chiki") + "chiki".length();
        }
        if (bestEnd < 0) {
            return null;
        }
        return text.substring(bestEnd).replaceAll("^[\\s,.!?]+", "").trim();
    }

    private boolean isOpenChikkiAppCommand(String command) {
        String lower = command.toLowerCase(Locale.ROOT);
        boolean mentions = lower.contains("chikki") || lower.contains("चिक्की");
        boolean app = lower.contains("app") || lower.contains("ऐप");
        boolean open = lower.contains("open") || lower.contains("khol") || lower.contains("खोल")
                || lower.contains("launch") || lower.contains("start");
        return mentions && app && open;
    }

    private boolean launchesExternalUi(String command) {
        String lower = command.toLowerCase(Locale.ROOT);
        return lower.contains("open") || lower.contains("khol") || lower.contains("खोल")
                || lower.contains("chalao") || lower.contains("चला") || lower.contains("launch")
                || lower.contains("start") || lower.contains("home") || lower.contains("होम")
                || lower.contains("back") || lower.contains("वापस") || lower.contains("recent")
                || lower.contains("notification") || lower.contains("नोटिफिकेशन")
                || lower.contains("settings") || lower.contains("सेटिंग");
    }

    private void handleCommand(String command) {
        if (isOpenChikkiAppCommand(command)) {
            Intent intent = new Intent(this, MainActivity.class);
            intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP);
            try {
                startActivity(intent);
            } catch (Exception ignored) {
                // Ignore launch failures
            }
            AssistUiState.update("", "Chikki app खोल रही हूँ।", false);
            speak("Chikki app खोल रही हूँ।");
            return;
        }

        if (launchesExternalUi(command)) {
            // The assistant sheet must not block or swallow the launched app
            ChikkiVoiceInteractionSession.hideActiveSession();
        }

        CommandRouter.Result result = CommandRouter.route(this, command);
        if (result.handled) {
            AssistUiState.update("", result.spoken, false);
            speak(result.spoken);
            return;
        }

        Intent intent = new Intent(this, MainActivity.class);
        intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        intent.putExtra(MainActivity.EXTRA_VOICE_QUERY, command);
        try {
            startActivity(intent);
        } catch (Exception ignored) {
            // Ignore launch failures
        }
        AssistUiState.update("", "जवाब दे रही हूँ…", false);
        speak("एक क्षण, जवाब दे रही हूँ।");
    }

    // ------------------------------------------------------------- recognition

    private String firstResult(Bundle bundle) {
        if (bundle == null) {
            return null;
        }
        ArrayList<String> matches = bundle.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION);
        if (matches == null || matches.isEmpty()) {
            return null;
        }
        return matches.get(0);
    }

    @Override
    public void onPartialResults(Bundle partialResults) {
        String text = firstResult(partialResults);
        if (text == null) {
            return;
        }
        if (wakeLoopActive && !awaitingCommand && !interruptWatch && stripWakeWord(text) != null) {
            handler.post(() -> handleWakeWord(text));
            return;
        }
        if (awaitingCommand) {
            AssistUiState.update("Listening…", text, true);
        }
    }

    @Override
    public void onResults(Bundle results) {
        recognizing = false;
        restoreVolumes();
        String text = firstResult(results);
        if (interruptWatch) {
            if (text != null && isStopUtterance(text)) {
                handleInterruptStop();
            } else if (!speaking) {
                // Not a stop word: keep watching until TTS ends
                startListening(250);
            }
            return;
        }
        if (text == null) {
            if (awaitingCommand) {
                awaitingCommand = false;
                returnToWakeMode();
            }
            return;
        }
        if (wakeLoopActive && !awaitingCommand) {
            String wakeRemainder = stripWakeWord(text);
            if (wakeRemainder == null) {
                // Speech without the wake word: ignore it and keep waiting
                startListening(250);
                return;
            }
            // Wake word heard (possibly with a command attached): fall through
        }
        String remainder = stripWakeWord(text);
        String command = (remainder != null ? remainder : text).trim();
        if (command.length() < 2) {
            // Only the wake word was heard: keep listening for the command
            startListening(250);
            return;
        }
        awaitingCommand = false;
        conversationTurns++;
        AssistUiState.update("Thinking…", command, false);
        handleCommand(command);
    }

    @Override
    public void onError(int error) {
        recognizing = false;
        restoreVolumes();
        if (interruptWatch) {
            // Keep the interrupt watch alive through recognizer hiccups
            if (busyRetries < 3) {
                busyRetries++;
                startListening(600);
            }
            return;
        }
        if (awaitingCommand) {
            boolean busy = error == SpeechRecognizer.ERROR_RECOGNIZER_BUSY || error == SpeechRecognizer.ERROR_AUDIO;
            if (busy && busyRetries < 2) {
                busyRetries++;
                startListening(900);
                return;
            }
            awaitingCommand = false;
            returnToWakeMode();
            return;
        }
        if (wakeLoopActive && !awaitingCommand) {
            // Wake-word loop: keep waiting after recognizer errors
            startListening(1200);
        }
    }

    @Override
    public void onEndOfSpeech() {
        // Mute the recognizer's stop chime as well
        muteRecognizerChime();
    }

    @Override
    public void onReadyForSpeech(Bundle params) {
        // No-op
    }

    @Override
    public void onBeginningOfSpeech() {
        // No-op
    }

    @Override
    public void onRmsChanged(float rmsdB) {
        // No-op
    }

    @Override
    public void onBufferReceived(byte[] buffer) {
        // No-op
    }

    @Override
    public void onEvent(int eventType, Bundle params) {
        // No-op
    }
}
