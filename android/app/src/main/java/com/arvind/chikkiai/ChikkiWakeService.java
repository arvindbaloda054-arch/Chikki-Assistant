package com.arvind.chikkiai;

import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.media.AudioManager;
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
import android.widget.Toast;

import java.util.ArrayList;
import java.util.Locale;
import java.util.Random;

/**
 * On-demand voice session service (tap-to-talk / assistant launch only).
 * It listens ONCE per activation, executes the command, speaks the reply and
 * stops. There is no continuous wake-word loop and no automatic restart, so
 * the app stays silent in the background.
 */
public class ChikkiWakeService extends Service implements RecognitionListener {

    private static final String TAG = "ChikkiVoice";
    private static final String UTTERANCE_REPLY = "chikki_reply";
    private static final long BEEP_MUTE_MS = 700L;

    private static final String[] WAKE_WORDS = {
            "hey chikki", "hey chiki", "hey chikky", "hi chikki", "ok chikki", "oye chikki", "o chikki",
            "हे चिकी", "हे चिक्की", "ओ चिक्की", "अरे चिक्की", "ए चिक्की", "चिक्की"
    };

    private static final String[] ACK_HINDI = {"जी, बताइए।", "हाँ, सुन रही हूँ।", "बोलिए।"};
    private static final String[] ACK_ENGLISH = {"Yes, I'm listening.", "Go ahead.", "Tell me."};
    private static final long REPEAT_SPEECH_WINDOW_MS = 2500L;

    private static final int[] MUTED_STREAMS = {
            AudioManager.STREAM_MUSIC,
            AudioManager.STREAM_SYSTEM,
            AudioManager.STREAM_NOTIFICATION,
    };

    private final Handler handler = new Handler(Looper.getMainLooper());
    private final Random random = new Random();

    private SpeechRecognizer recognizer;
    private TextToSpeech tts;
    private AudioManager audioManager;
    private int[] savedVolumes;

    private boolean speaking = false;
    private boolean commandHandled = false;
    private int followUpListens = 0;
    private long lastSpokenAt = 0L;
    private String lastSpokenText = "";
    private String lastAck = "";

    private final Runnable unmuteRunnable = new Runnable() {
        @Override
        public void run() {
            restoreVolumes();
        }
    };

    public static void start(Context context) {
        context.startService(new Intent(context, ChikkiWakeService.class));
    }

    public static void stop(Context context) {
        context.stopService(new Intent(context, ChikkiWakeService.class));
    }

    @Override
    public void onCreate() {
        super.onCreate();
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
        if (recognizer == null) {
            stopSelf();
            return START_NOT_STICKY;
        }
        commandHandled = false;
        followUpListens = 0;
        listenOnce();
        // Never restart automatically: one activation = one session
        return START_NOT_STICKY;
    }

    @Override
    public IBinder onBind(Intent intent) {
        return null;
    }

    @Override
    public void onDestroy() {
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

    // ---------------------------------------------------------------- audio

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

    // ---------------------------------------------------------------- speech

    private void listenOnce() {
        if (recognizer == null || speaking) {
            return;
        }
        muteRecognizerChime();
        try {
            Intent intent = new Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH);
            intent.putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM);
            intent.putExtra(RecognizerIntent.EXTRA_PARTIAL_RESULTS, false);
            intent.putExtra(RecognizerIntent.EXTRA_MAX_RESULTS, 3);
            intent.putExtra(RecognizerIntent.EXTRA_CALLING_PACKAGE, getPackageName());
            intent.putExtra(RecognizerIntent.EXTRA_LANGUAGE, Locale.getDefault().toLanguageTag());
            recognizer.startListening(intent);
        } catch (Exception e) {
            Log.w(TAG, "startListening failed", e);
            restoreVolumes();
            finishSession();
        }
    }

    private void finishSession() {
        restoreVolumes();
        handler.postDelayed(this::stopSelf, 150);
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
                    handler.post(ChikkiWakeService.this::onSpeechFinished);
                }

                @Override
                public void onError(String utteranceId) {
                    handler.post(ChikkiWakeService.this::onSpeechFinished);
                }
            });
        });
    }

    private void onSpeechFinished() {
        speaking = false;
        if (commandHandled) {
            finishSession();
        } else if (followUpListens < 1) {
            followUpListens++;
            listenOnce();
        } else {
            finishSession();
        }
    }

    private void speak(String text) {
        if (text == null || text.isEmpty()) {
            onSpeechFinished();
            return;
        }
        long now = android.os.SystemClock.elapsedRealtime();
        if (text.equals(lastSpokenText) && now - lastSpokenAt < REPEAT_SPEECH_WINDOW_MS) {
            onSpeechFinished();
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
            onSpeechFinished();
        }
    }

    private void handleCommand(String command) {
        commandHandled = true;
        CommandRouter.Result result = CommandRouter.route(this, command);
        if (result.handled) {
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

    // ------------------------------------------------------------- recognition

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
    public void onResults(Bundle results) {
        restoreVolumes();
        String text = firstResult(results);
        if (text == null) {
            finishSession();
            return;
        }
        String remainder = stripWakeWord(text);
        String command = (remainder != null ? remainder : text).trim();
        if (command.length() < 2) {
            // Only the wake word was heard: ask once for the command, then stop
            if (followUpListens < 1) {
                followUpListens++;
                speak(ackText(text));
            } else {
                finishSession();
            }
            return;
        }
        handleCommand(command);
    }

    @Override
    public void onError(int error) {
        restoreVolumes();
        if (error == SpeechRecognizer.ERROR_NO_MATCH || error == SpeechRecognizer.ERROR_SPEECH_TIMEOUT) {
            Toast.makeText(this, "कुछ सुनाई नहीं दिया, फिर से टैप करें", Toast.LENGTH_SHORT).show();
        }
        // Listen once per tap: never retry automatically
        finishSession();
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
    public void onPartialResults(Bundle partialResults) {
        // Partials are intentionally ignored: no beeps, no repeated actions
    }

    @Override
    public void onEvent(int eventType, Bundle params) {
        // No-op
    }
}
