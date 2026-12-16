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
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.net.wifi.WifiManager;
import android.os.IBinder;
import android.media.AudioAttributes;
import android.media.AudioFocusRequest;
import android.media.AudioManager;
import android.os.Looper;
import android.os.PowerManager;
import android.provider.Settings;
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
 * Idle mode runs the dedicated offline wake-word engine ({@link VoskWakeEngine})
 * for "CHI KI". After activation the existing SpeechRecognizer captures the
 * command, the native router executes it and conversation mode can continue
 * without another wake word. No vibration and no harsh recognizer chime.
 */
public class ChikkiWakeService extends Service implements RecognitionListener {

    private static final String TAG = "ChikkiVoice";
    public static final String ACTION_STOP_SESSION = "com.chikkiassistant.STOP_SESSION";
    private static final String CHANNEL_ID = "chikki_assistant";
    private static final int NOTIFICATION_ID = 8741;
    private static final String UTTERANCE_REPLY = "chikki_reply";
    private static final long REPEAT_SPEECH_WINDOW_MS = 2500L;
    private static final int MAX_CONVERSATION_TURNS = 5;
    private static final String PREFS_NAME = "chikki_assistant";
    private static final String KEY_CONVERSATION_MODE = "conversation_mode";

    private static final String[] WAKE_WORDS = {
            "hey chikki", "hey chekie", "hey cheky", "hey chikie", "hey chiki", "hey chikky",
            "hi chikki", "ok chikki", "oye chikki", "o chikki", "chi ki", "chiki",
            "हे चिक्की", "हे चिकी", "ओ चिक्की", "अरे चिक्की", "ए चिक्की", "चिक्की", "ची की"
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
    private VoskWakeEngine wakeEngine;

    // Held only during active voice/task execution so Android never
    // throttles CPU/network mid-task in the background.
    private PowerManager.WakeLock executionWakeLock;
    /** Held for the whole wake-listening session so the CPU never dozes
     *  mid-listen with the screen off (OEMs otherwise starve AudioRecord). */
    private PowerManager.WakeLock listeningWakeLock;
    private WifiManager.WifiLock executionWifiLock;

    private void acquireExecutionLocks() {
        try {
            if (executionWakeLock == null) {
                PowerManager pm = (PowerManager) getSystemService(Context.POWER_SERVICE);
                if (pm != null) {
                    executionWakeLock = pm.newWakeLock(
                            PowerManager.PARTIAL_WAKE_LOCK, "Chikki::VoiceExecution");
                }
            }
            if (executionWakeLock != null && !executionWakeLock.isHeld()) {
                executionWakeLock.acquire(30000L);
            }
        } catch (Exception ignored) {
            // Locks are best-effort accelerators, never blockers
        }
        try {
            if (executionWifiLock == null) {
                WifiManager wm = (WifiManager) getApplicationContext()
                        .getSystemService(Context.WIFI_SERVICE);
                if (wm != null) {
                    executionWifiLock = wm.createWifiLock(
                            WifiManager.WIFI_MODE_FULL_LOW_LATENCY, "Chikki::VoiceExecution");
                }
            }
            if (executionWifiLock != null && !executionWifiLock.isHeld()) {
                executionWifiLock.acquire();
            }
        } catch (Exception ignored) {
            // WifiLock unavailable on this device/API level
        }
    }

    private void releaseExecutionLocks() {
        try {
            if (executionWakeLock != null && executionWakeLock.isHeld()) {
                executionWakeLock.release();
            }
        } catch (Exception ignored) {
            // Already released
        }
        try {
            if (executionWifiLock != null && executionWifiLock.isHeld()) {
                executionWifiLock.release();
            }
        } catch (Exception ignored) {
            // Already released
        }
    }

    private boolean shouldListen = true;
    private boolean wakeMode = true;
    private boolean awaitingCommand = false;
    private boolean speaking = false;
    private int completionCounter = 0;

    /**
     * Personalized completion greeting spoken after a task finishes:
     * "<Name>, aapka kaam ho gaya।" using the user's short name/nickname
     * (synced from the web layer), rotating sweet address forms
     * (Sir / Jaanu / Babu / Yaar) when no name is known yet.
     */
    private String completionGreeting() {
        String name = "";
        try {
            SharedPreferences prefs = getSharedPreferences(PREFS_NAME, MODE_PRIVATE);
            name = prefs.getString("user_short_name", "");
        } catch (Exception ignored) {
            name = "";
        }
        if (name != null && !name.trim().isEmpty() && !"User".equalsIgnoreCase(name.trim())) {
            return name.trim() + ", aapka kaam ho gaya।";
        }
        String[] greetings = {"Sir", "Jaanu", "Babu", "Yaar"};
        String who = greetings[completionCounter++ % greetings.length];
        return who + ", aapka kaam ho gaya।";
    }
    private boolean recognizing = false;
    private int conversationTurns = 0;
    // 5-second active command window after a wake-word-only detection
    private long commandWindowDeadlineMs = 0L;
    private AudioManager audioManagerSvc;
    private AudioFocusRequest audioFocusRequest;

    private final AudioManager.OnAudioFocusChangeListener audioFocusListener = change -> {
        // Listening continues; recognizer errors already retry internally.
        // No volume/ringer changes are ever made by this app.
    };

    /** Re-acquires transient audio focus for listening (mic priority). */
    private void requestAudioFocusForListening() {
        try {
            if (audioManagerSvc == null) {
                audioManagerSvc = (AudioManager) getSystemService(Context.AUDIO_SERVICE);
            }
            if (audioManagerSvc == null) {
                return;
            }
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                if (audioFocusRequest == null) {
                    audioFocusRequest = new AudioFocusRequest.Builder(
                                    AudioManager.AUDIOFOCUS_GAIN_TRANSIENT)
                            .setAudioAttributes(new AudioAttributes.Builder()
                                    .setUsage(AudioAttributes.USAGE_ASSISTANT)
                                    .setContentType(AudioAttributes.CONTENT_TYPE_SPEECH)
                                    .build())
                            .setOnAudioFocusChangeListener(audioFocusListener)
                            .build();
                }
                audioManagerSvc.requestAudioFocus(audioFocusRequest);
            } else {
                audioManagerSvc.requestAudioFocus(
                        audioFocusListener,
                        AudioManager.STREAM_MUSIC,
                        AudioManager.AUDIOFOCUS_GAIN_TRANSIENT);
            }
        } catch (Exception ignored) {
            // Audio focus is best-effort; listening continues regardless
        }
    }

    private void abandonAudioFocusForListening() {
        try {
            if (audioManagerSvc == null) {
                return;
            }
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O && audioFocusRequest != null) {
                audioManagerSvc.abandonAudioFocusRequest(audioFocusRequest);
            } else {
                audioManagerSvc.abandonAudioFocus(audioFocusListener);
            }
        } catch (Exception ignored) {
            // Already abandoned
        }
    }
    private int busyRetries = 0;
    private long lastSpokenAt = 0L;
    private String lastSpokenText = "";


    private final Runnable restartRunnable = new Runnable() {
        @Override
        public void run() {
            if (!shouldListen || recognizer == null || speaking) {
                return;
            }
            try {
                recognizing = true;
                Intent intent = new Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH);
                intent.putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM);
                intent.putExtra(RecognizerIntent.EXTRA_PARTIAL_RESULTS, true);
                intent.putExtra(RecognizerIntent.EXTRA_MAX_RESULTS, 3);
                intent.putExtra(RecognizerIntent.EXTRA_CALLING_PACKAGE, getPackageName());
                intent.putExtra(RecognizerIntent.EXTRA_LANGUAGE, Locale.getDefault().toLanguageTag());
                intent.putExtra(RecognizerIntent.EXTRA_SPEECH_INPUT_COMPLETE_SILENCE_LENGTH_MILLIS, 1000L);
                intent.putExtra(RecognizerIntent.EXTRA_SPEECH_INPUT_POSSIBLY_COMPLETE_SILENCE_LENGTH_MILLIS, 1000L);
                recognizer.startListening(intent);
            } catch (Exception e) {
                Log.w(TAG, "startListening failed", e);
                recognizing = false;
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
        initTts();
        if (SpeechRecognizer.isRecognitionAvailable(this)) {
            recognizer = SpeechRecognizer.createSpeechRecognizer(this);
            recognizer.setRecognitionListener(this);
        } else {
            Log.w(TAG, "Speech recognition is not available on this device");
        }
        wakeEngine = new VoskWakeEngine(this, new VoskWakeEngine.Listener() {
            @Override
            public void onWakeWordDetected(String phrase) {
                handler.post(() -> handleWakeWord(phrase));
            }

            @Override
            public void onEngineError(String message) {
                Log.w(TAG, message);
                // Background listener self-heal: if the model download/init
                // failed (e.g. no network on first run), retry shortly so
                // wake-word listening comes back without reopening the app.
                handler.postDelayed(() -> {
                    if (shouldListen && wakeMode && wakeEngine != null) {
                        wakeEngine.stop();
                        wakeEngine.start();
                    }
                }, 20000);
            }
        });
    }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        if (intent != null && ACTION_STOP_SESSION.equals(intent.getAction())) {
            // User tapped Stop on the persistent notification
            speaking = false;
            if (tts != null) {
                try {
                    tts.stop();
                } catch (Exception ignored) {
                    // TTS already idle
                }
            }
            stopSelf();
            return START_NOT_STICKY;
        }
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

    /**
     * User swiped the app out of Recents: the foreground service (sticky)
     * intentionally stays alive so wake-word listening and native replies
     * keep working in the background. Restart the wake loop if idle.
     */
    @Override
    public void onTaskRemoved(Intent rootIntent) {
        super.onTaskRemoved(rootIntent);
        Log.i(TAG, "Task removed — keeping background voice session alive");
        if (shouldListen && !speaking && !interruptWatch) {
            if (wakeMode) {
                startWakeMode();
            } else {
                returnToWakeMode();
            }
        }
        // Backup restart within ~1s in case the system still kills the
        // service after the swipe (OEM battery savers).
        try {
            android.app.AlarmManager alarmManager =
                    (android.app.AlarmManager) getSystemService(Context.ALARM_SERVICE);
            if (alarmManager != null) {
                Intent restart = new Intent(this, BootReceiver.class);
                restart.setAction(BootReceiver.ACTION_RESTART_WAKE);
                android.app.PendingIntent pending = android.app.PendingIntent.getBroadcast(
                        this,
                        7,
                        restart,
                        android.app.PendingIntent.FLAG_UPDATE_CURRENT
                                | android.app.PendingIntent.FLAG_IMMUTABLE);
                alarmManager.setAndAllowWhileIdle(
                        android.app.AlarmManager.RTC_WAKEUP,
                        System.currentTimeMillis() + 1000L,
                        pending);
            }
        } catch (Exception ignored) {
            // Alarm unavailable — START_STICKY still applies
        }
    }

    @Override
    public void onDestroy() {
        abandonAudioFocusForListening();
        releaseExecutionLocks();
        releaseListeningWakeLock();
        FloatingAssistantBubble.hide();
        if (instance == this) {
            instance = null;
        }
        RUNNING.set(false);
        shouldListen = false;
        handler.removeCallbacksAndMessages(null);
        if (wakeEngine != null) {
            wakeEngine.stop();
            wakeEngine = null;
        }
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

            Intent stopIntent = new Intent(this, ChikkiWakeService.class);
            stopIntent.setAction(ACTION_STOP_SESSION);
            PendingIntent stopPendingIntent = PendingIntent.getService(this, 1, stopIntent, pendingFlags);

            Notification notification = new NotificationCompat.Builder(this, CHANNEL_ID)
                    .setContentTitle("Chikki Assistant active")
                    .setContentText("Chikki Assistant Active - Listening in Background")
                    .setSmallIcon(android.R.drawable.ic_btn_speak_now)
                    .setOngoing(true)
                    .setSilent(true)
                    .setContentIntent(contentIntent)
                    .addAction(android.R.drawable.ic_menu_close_clear_cancel, "Stop", stopPendingIntent)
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
        awaitingCommand = false;
        conversationTurns = 0;
        busyRetries = 0;
        AssistUiState.update("Say \"CHI KI\"", "", false);
        if (wakeEngine != null) {
            wakeEngine.start();
        }
        acquireListeningWakeLock();
    }

    private void acquireListeningWakeLock() {
        try {
            if (listeningWakeLock == null) {
                PowerManager pm = (PowerManager) getSystemService(Context.POWER_SERVICE);
                if (pm != null) {
                    listeningWakeLock = pm.newWakeLock(
                            PowerManager.PARTIAL_WAKE_LOCK, "Chikki::WakeListen");
                }
            }
            if (listeningWakeLock != null && !listeningWakeLock.isHeld()) {
                listeningWakeLock.acquire();
            }
        } catch (Exception ignored) {
            // Best effort — FGS microphone type already helps on most OEMs
        }
    }

    private void releaseListeningWakeLock() {
        try {
            if (listeningWakeLock != null && listeningWakeLock.isHeld()) {
                listeningWakeLock.release();
            }
        } catch (Exception ignored) {
            // Already released
        }
    }

    private void handleWakeWord(String phrase) {
        if (!shouldListen || !wakeMode) {
            return;
        }
        acquireExecutionLocks();
        requestAudioFocusForListening();
        wakeMode = false;
        if (wakeEngine != null) {
            wakeEngine.pause();
        }
        busyRetries = 0;
        String remainder = phrase == null ? "" : phrase.trim();
        if (remainder.length() >= 2) {
            // Single-shot ("Chikki open YouTube"): act on the remainder NOW,
            // no second listening prompt. Bubble: Listening -> Heard -> ...
            AssistUiState.update("Listening…", "", true);
            showAssistantUi();
            awaitingCommand = false;
            FloatingAssistantBubble.updateStatus("Heard: " + remainder);
            conversationTurns++;
            handleCommand(remainder);
            return;
        }
        // Wake word only ("hey Chikki"): open the app so the follow-up
        // command is heard by the reliable in-app voice loop right away.
        // Only when the app truly can't open (no Accessibility BAL bypass)
        // fall back to the fragile 5s background SpeechRecognizer window.
        Intent openIntent = new Intent(this, MainActivity.class);
        openIntent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        boolean appOpened = false;
        try {
            appOpened = startViaAccessibility(openIntent);
        } catch (Exception ignored) {
            appOpened = false;
        }
        if (appOpened && ChikkiAccessibilityService.isEnabled()) {
            awaitingCommand = false;
            // In-app loop owns the mic now. Resume background wake listening
            // once the in-app conversation goes idle (checked periodically).
            final int[] resumeChecks = {0};
            final Runnable[] resumeCheck = new Runnable[1];
            resumeCheck[0] = () -> {
                if (!shouldListen || wakeMode || resumeChecks[0]++ > 12) {
                    return;
                }
                if (speaking || awaitingCommand) {
                    handler.postDelayed(resumeCheck[0], 10000);
                    return;
                }
                returnToWakeMode();
            };
            handler.postDelayed(resumeCheck[0], 20000);
            return;
        }
        // Wake word only (fallback): open a 5-second active command listening window
        commandWindowDeadlineMs = SystemClock.elapsedRealtime() + 5000L;
        AssistUiState.update("Listening…", "", true);
        showAssistantUi();
        awaitingCommand = true;
        startListening(120);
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
        awaitingCommand = true;
        if (wakeEngine != null) {
            wakeEngine.pause();
        }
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
            startViaAccessibility(intent);
        } catch (Exception ignored) {
            // MainActivity may be finishing; web keeps playing to its end
        }
        AssistUiState.update("", "Theek hai, main sun rahi hoon.", false);
        speak("Theek hai, main sun rahi hoon.");
    }

    private void returnToWakeMode() {
        awaitingCommand = false;
        commandWindowDeadlineMs = 0L;
        abandonAudioFocusForListening();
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
     * Wake-word UI: floating bubble over other apps when overlay permission
     * is granted (Maya style, app stays closed); otherwise the existing
     * assistant sheet activity as before.
     */
    private void showAssistantUi() {
        boolean overlayShown = false;
        try {
            if (Settings.canDrawOverlays(this)) {
                String fgApp = ChikkiAccessibilityService.getCurrentForegroundPackage();
                String bubbleStatus = fgApp.isEmpty() ? "Listening…" : "Listening… (" + fgApp + ")";
                FloatingAssistantBubble.show(this, bubbleStatus, () -> {
                    try {
                        Intent intent = new Intent(this, MainActivity.class);
                        intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP);
                        startViaAccessibility(intent);
                    } catch (Exception ignored) {
                        // MainActivity may be finishing
                    }
                });
                overlayShown = FloatingAssistantBubble.isShowing();
            }
        } catch (Exception ignored) {
            overlayShown = false;
        }
        if (!overlayShown) {
            openAssistantUi();
        }
    }

    /** BAL-safe activity start via the AccessibilityService context. */
    private boolean startViaAccessibility(Intent intent) {
        intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        if (ChikkiAccessibilityService.startActivityFromService(intent)) {
            return true;
        }
        try {
            startActivity(intent);
            return true;
        } catch (Exception ignored) {
            return false;
        }
    }

    private void openAssistantUi() {
        if (ChikkiVoiceInteractionService.isActiveAssistant(this)
                && ChikkiVoiceInteractionService.showSessionIfActive()) {
            return;
        }
        Intent intent = new Intent(this, AssistSheetActivity.class);
        intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        try {
            startViaAccessibility(intent);
        } catch (Exception e) {
            Log.w(TAG, "Unable to show the assistant sheet", e);
        }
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
        releaseExecutionLocks();
        // Reply finished: bubble lingers briefly, then hides itself (~3s)
        FloatingAssistantBubble.hideDelayed(3000);
        if (isConversationMode() && conversationTurns < MAX_CONVERSATION_TURNS) {
            awaitingCommand = true;
            startListening(180);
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
        speaking = true;
        FloatingAssistantBubble.updateStatus("Speaking…");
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
        commandWindowDeadlineMs = 0L;
        acquireExecutionLocks();
        if (isOpenChikkiAppCommand(command)) {
            Intent intent = new Intent(this, MainActivity.class);
            intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP);
            try {
                startViaAccessibility(intent);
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

        FloatingAssistantBubble.updateStatus("Planning…");
        CommandRouter.Result result = CommandRouter.route(this, command);
        if (result.handled) {
            AssistUiState.update("", result.spoken, false);
            // Task complete: confirm with the personalized greeting
            String confirmation = result.spoken == null || result.spoken.trim().isEmpty()
                    ? completionGreeting()
                    : result.spoken.trim() + " " + completionGreeting();
            speak(confirmation);
            return;
        }

        // Background Mode = phone actions only (0 tokens): a deep question
        // is answered in-app. Guide the user there instead of opening the
        // app or spending LLM tokens from the background listener.
        AssistUiState.update("", "Ye wala jawab app me dungi.", false);
        speak("Ye lamba sawal hai — iska pura jawab app me dungi. Chikki app kholo, wahan poochho.");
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
        if (awaitingCommand) {
            AssistUiState.update("Listening…", text, true);
        }
    }

    @Override
    public void onResults(Bundle results) {
        recognizing = false;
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
                if (SystemClock.elapsedRealtime() < commandWindowDeadlineMs) {
                    // Still inside the 5s post-wake-word window: keep listening
                    startListening(250);
                    return;
                }
                awaitingCommand = false;
                commandWindowDeadlineMs = 0L;
                returnToWakeMode();
            }
            return;
        }
        String remainder = stripWakeWord(text);
        String command = (remainder != null ? remainder : text).trim();
        if (command.length() < 2) {
            // Only the wake word was heard: keep listening for the command
            // (within the 5s window; afterwards fall back to wake mode)
            if (SystemClock.elapsedRealtime() < commandWindowDeadlineMs) {
                startListening(250);
            } else {
                awaitingCommand = false;
                commandWindowDeadlineMs = 0L;
                returnToWakeMode();
            }
            return;
        }
        awaitingCommand = false;
        conversationTurns++;
        AssistUiState.update("Thinking…", command, false);
        FloatingAssistantBubble.updateStatus("Heard: " + command);
        handleCommand(command);
    }

    @Override
    public void onError(int error) {
        recognizing = false;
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
            if (SystemClock.elapsedRealtime() < commandWindowDeadlineMs) {
                // Still in the post-wake-word window: keep the mic open
                startListening(600);
                return;
            }
            awaitingCommand = false;
            commandWindowDeadlineMs = 0L;
            returnToWakeMode();
            return;
        }
    }

    @Override
    public void onEndOfSpeech() {
        // No-op: app never touches system volumes or plays beeps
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
