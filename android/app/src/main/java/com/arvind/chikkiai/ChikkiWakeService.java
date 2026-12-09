package com.arvind.chikkiai;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.content.pm.ServiceInfo;
import android.media.AudioManager;
import android.media.ToneGenerator;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.IBinder;
import android.os.Looper;
import android.speech.RecognitionListener;
import android.speech.RecognizerIntent;
import android.speech.SpeechRecognizer;
import android.speech.tts.TextToSpeech;
import android.speech.tts.UtteranceProgressListener;
import android.util.Log;

import androidx.core.app.NotificationCompat;

import java.util.ArrayList;
import java.util.Locale;
import java.util.Random;

/**
 * Always-listening foreground service. Detects the "Hey JK" wake phrase with a
 * continuous SpeechRecognizer restart loop, routes the command natively, speaks
 * the reply with TTS and resumes listening.
 */
public class ChikkiWakeService extends Service implements RecognitionListener {

    private static final String TAG = "ChikkiWake";
    private static final String CHANNEL_ID = "chikki_assistant";
    private static final int NOTIFICATION_ID = 8741;
    private static final String UTTERANCE_REPLY = "chikki_reply";

    private static final String[] WAKE_WORDS = {
            "hey jk", "hey jay kay", "hey j k", "hi jk", "ok jk", "oye jk", "o jk", "hey hk", "ok hk", "hk",
            "hey chikki", "hey chiki", "hey chikky", "ok chikki", "hi chikki",
            "हे जेके", "हे जे के", "ए जेके", "अरे जेके", "हे चिकी", "हे चिक्की", "ओ चिक्की",
            "एच के", "एचके", "एच.के."
    };

    private static final String[] ACK_HINDI = {"जी, बताइए।", "हाँ, सुन रही हूँ।", "बोलिए।"};
    private static final String[] ACK_ENGLISH = {"Yes, I'm listening.", "Go ahead.", "Tell me."};
    private static final long WAKE_COOLDOWN_MS = 1500L;
    private static final long REPEAT_SPEECH_WINDOW_MS = 2500L;

    private final Handler handler = new Handler(Looper.getMainLooper());
    private final Random random = new Random();
    private SpeechRecognizer recognizer;
    private TextToSpeech tts;
    private ToneGenerator tone;
    private boolean shouldListen = true;
    private boolean awaitingCommand = false;
    private boolean speaking = false;
    private long lastWakeAt = 0L;
    private long lastSpokenAt = 0L;
    private String lastSpokenText = "";
    private String lastAck = "";

    private final Runnable restartRunnable = new Runnable() {
        @Override
        public void run() {
            if (!shouldListen || recognizer == null || speaking) {
                return;
            }
            try {
                Intent intent = new Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH);
                intent.putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM);
                intent.putExtra(RecognizerIntent.EXTRA_PARTIAL_RESULTS, true);
                intent.putExtra(RecognizerIntent.EXTRA_MAX_RESULTS, 3);
                intent.putExtra(RecognizerIntent.EXTRA_CALLING_PACKAGE, getPackageName());
                intent.putExtra(RecognizerIntent.EXTRA_LANGUAGE, Locale.getDefault().toLanguageTag());
                recognizer.startListening(intent);
            } catch (Exception e) {
                Log.w(TAG, "startListening failed", e);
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
        tone = new ToneGenerator(AudioManager.STREAM_MUSIC, 80);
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
        startAsForeground();
        shouldListen = true;
        startListening(400);
        return START_STICKY;
    }

    @Override
    public IBinder onBind(Intent intent) {
        return null;
    }

    @Override
    public void onDestroy() {
        shouldListen = false;
        handler.removeCallbacksAndMessages(null);
        if (recognizer != null) {
            recognizer.destroy();
            recognizer = null;
        }
        if (tts != null) {
            tts.shutdown();
            tts = null;
        }
        if (tone != null) {
            tone.release();
            tone = null;
        }
        super.onDestroy();
    }

    private void startAsForeground() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            NotificationManager manager = (NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE);
            if (manager != null && manager.getNotificationChannel(CHANNEL_ID) == null) {
                NotificationChannel channel = new NotificationChannel(CHANNEL_ID, "Chikki Assistant", NotificationManager.IMPORTANCE_LOW);
                channel.setDescription("Hands-free wake word listening");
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
                .setContentTitle("Chikki Assistant सुन रही है")
                .setContentText("बोलिए: \"Hey JK\"")
                .setSmallIcon(android.R.drawable.ic_btn_speak_now)
                .setOngoing(true)
                .setContentIntent(contentIntent)
                .setPriority(NotificationCompat.PRIORITY_LOW)
                .build();

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            startForeground(NOTIFICATION_ID, notification, ServiceInfo.FOREGROUND_SERVICE_TYPE_MICROPHONE);
        } else {
            startForeground(NOTIFICATION_ID, notification);
        }
    }

    /**
     * Picks a natural female voice: Hindi when the engine supports it,
     * otherwise the device default, with a slightly higher pitch.
     */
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
            // Keep engine defaults when voice inspection is unavailable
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
                    resumeAfterSpeech();
                }

                @Override
                public void onError(String utteranceId) {
                    resumeAfterSpeech();
                }
            });
        });
    }

    private void startListening(long delayMs) {
        if (!shouldListen || recognizer == null || speaking) {
            return;
        }
        handler.removeCallbacks(restartRunnable);
        handler.postDelayed(restartRunnable, delayMs);
    }

    private void speak(String text) {
        if (text == null || text.isEmpty()) {
            resumeAfterSpeech();
            return;
        }
        long now = android.os.SystemClock.elapsedRealtime();
        if (text.equals(lastSpokenText) && now - lastSpokenAt < REPEAT_SPEECH_WINDOW_MS) {
            // Avoid repeating the exact same phrase ("tak tak tak" effect)
            resumeAfterSpeech();
            return;
        }
        lastSpokenText = text;
        lastSpokenAt = now;
        speaking = true;
        if (tts != null) {
            tts.speak(text, TextToSpeech.QUEUE_FLUSH, null, UTTERANCE_REPLY);
        } else {
            speaking = false;
            startListening(500);
        }
    }

    private void resumeAfterSpeech() {
        handler.post(() -> {
            speaking = false;
            startListening(350);
        });
    }

    private void beep() {
        if (tone == null) {
            return;
        }
        try {
            tone.startTone(ToneGenerator.TONE_PROP_BEEP, 120);
        } catch (Exception ignored) {
            // Tone not available
        }
    }

    private void handleCommand(String command) {
        CommandRouter.Result result = CommandRouter.route(this, command);
        if (result.handled) {
            beep();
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
        speak("एक क्षण, जवाब दे रही हूँ।");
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
        if (bestEnd < 0 && lower.contains("jk")
                && (lower.contains("hey") || lower.contains("ok") || lower.contains("hi"))) {
            bestEnd = lower.indexOf("jk") + 2;
        }
        if (bestEnd < 0) {
            return null;
        }
        return text.substring(bestEnd).replaceAll("^[\\s,.!?]+", "").trim();
    }

    private boolean isHindiText(String text) {
        for (int i = 0; i < text.length(); i++) {
            char c = text.charAt(i);
            if (c >= 0x0900 && c <= 0x097F) {
                return true;
            }
        }
        return false;
    }

    private String ackText(String heard) {
        String[] options = isHindiText(heard) ? ACK_HINDI : ACK_ENGLISH;
        String choice = options[random.nextInt(options.length)];
        if (choice.equals(lastAck) && options.length > 1) {
            choice = options[(java.util.Arrays.asList(options).indexOf(choice) + 1) % options.length];
        }
        lastAck = choice;
        return choice;
    }

    private boolean wakeCooldownFinished() {
        return android.os.SystemClock.elapsedRealtime() - lastWakeAt >= WAKE_COOLDOWN_MS;
    }

    private void triggerWake(String heard) {
        lastWakeAt = android.os.SystemClock.elapsedRealtime();
        awaitingCommand = true;
        beep();
        speak(ackText(heard));
    }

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
        if (text == null || awaitingCommand) {
            return;
        }
        String remainder = stripWakeWord(text);
        if (remainder != null && remainder.length() < 3 && wakeCooldownFinished()) {
            triggerWake(text);
        }
    }

    @Override
    public void onResults(Bundle results) {
        String text = firstResult(results);
        if (text != null) {
            String remainder = stripWakeWord(text);
            if (remainder != null) {
                if (remainder.length() >= 3) {
                    // Wake word and command spoken together: "Hey JK, YouTube kholo"
                    awaitingCommand = false;
                    handleCommand(remainder);
                    return;
                }
                if (!awaitingCommand && wakeCooldownFinished()) {
                    triggerWake(text);
                } else {
                    // Only the wake word again: keep waiting for the command silently
                    awaitingCommand = true;
                    startListening(250);
                }
                return;
            }
            if (awaitingCommand) {
                awaitingCommand = false;
                handleCommand(text);
                return;
            }
        }
        startListening(250);
    }

    @Override
    public void onError(int error) {
        if (error == SpeechRecognizer.ERROR_INSUFFICIENT_PERMISSIONS) {
            shouldListen = false;
            return;
        }
        // Busy/audio errors usually mean the microphone is held by the WebView:
        // back off for 2 seconds instead of spamming immediate restarts.
        long delay = (error == SpeechRecognizer.ERROR_RECOGNIZER_BUSY || error == SpeechRecognizer.ERROR_AUDIO)
                ? 2000
                : 700;
        startListening(delay);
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
    public void onEndOfSpeech() {
        // No-op
    }

    @Override
    public void onEvent(int eventType, Bundle params) {
        // No-op
    }
}
