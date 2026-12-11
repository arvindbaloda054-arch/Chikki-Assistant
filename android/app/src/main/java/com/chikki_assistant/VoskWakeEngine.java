package com.chikki_assistant;

import android.content.Context;
import android.media.AudioFormat;
import android.media.AudioRecord;
import android.media.MediaRecorder;
import android.util.Log;

import org.json.JSONObject;
import org.vosk.Model;
import org.vosk.Recognizer;
import org.vosk.android.StorageService;

import java.util.Locale;
import java.util.concurrent.atomic.AtomicBoolean;

/**
 * Dedicated offline wake-word engine built on Vosk (local keyword spotting).
 * No cloud streaming and no continuous SpeechRecognizer restarts: the model
 * runs fully on the device and the microphone is only held while idle.
 */
public class VoskWakeEngine {

    public interface Listener {
        void onWakeWordDetected(String phrase);

        void onEngineError(String message);
    }

    private static final String TAG = "VoskWake";
    private static final int SAMPLE_RATE = 16000;
    private static final String MODEL_ASSET = "vosk-model";
    private static final long WAKE_DEBOUNCE_MS = 2500L;

    /**
     * "CHI KI" can be transcribed in several ways by the small model.
     */
    private static final String[] WAKE_VARIANTS = {
            "chi ki", "chiki", "chikki", "chikky", "chicky", "cheeky", "chee ki",
            "chi key", "chikie", "cheki", "chikey", "chik key", "ची की", "चिक्की",
    };

    private static volatile Model sharedModel;

    private final Context context;
    private final Listener listener;
    private final AtomicBoolean running = new AtomicBoolean(false);

    private Thread worker;
    private AudioRecord audioRecord;
    private Recognizer recognizer;
    private long lastWakeAt = 0L;

    public VoskWakeEngine(Context context, Listener listener) {
        this.context = context.getApplicationContext();
        this.listener = listener;
    }

    public void start() {
        if (!running.compareAndSet(false, true)) {
            return;
        }
        Model model = sharedModel;
        if (model != null) {
            startRecognition(model);
            return;
        }
        // Unpack the packaged model once, then keep it in memory
        StorageService.unpack(context, MODEL_ASSET, "vosk-model",
                loadedModel -> {
                    sharedModel = loadedModel;
                    if (running.get()) {
                        startRecognition(loadedModel);
                    }
                },
                exception -> {
                    running.set(false);
                    Log.e(TAG, "Unable to load wake-word model", exception);
                    listener.onEngineError("Wake-word model load failed: " + exception.getMessage());
                });
    }

    private void startRecognition(Model model) {
        worker = new Thread(() -> {
            try {
                recognizer = new Recognizer(model, SAMPLE_RATE);
                int minBuffer = AudioRecord.getMinBufferSize(
                        SAMPLE_RATE, AudioFormat.CHANNEL_IN_MONO, AudioFormat.ENCODING_PCM_16BIT);
                int bufferSize = Math.max(minBuffer, SAMPLE_RATE);
                audioRecord = new AudioRecord(
                        MediaRecorder.AudioSource.VOICE_RECOGNITION,
                        SAMPLE_RATE,
                        AudioFormat.CHANNEL_IN_MONO,
                        AudioFormat.ENCODING_PCM_16BIT,
                        bufferSize * 2);
                if (audioRecord.getState() != AudioRecord.STATE_INITIALIZED) {
                    throw new IllegalStateException("Microphone unavailable");
                }
                audioRecord.startRecording();

                short[] buffer = new short[2048];
                while (running.get()) {
                    int read = audioRecord.read(buffer, 0, buffer.length);
                    if (read <= 0) {
                        continue;
                    }
                    if (recognizer.acceptWaveForm(buffer, read)) {
                        onText(extractText(recognizer.getResult(), "text"));
                    } else {
                        onText(extractText(recognizer.getPartialResult(), "partial"));
                    }
                }
            } catch (Exception e) {
                if (running.get()) {
                    Log.w(TAG, "Wake engine stopped unexpectedly", e);
                    listener.onEngineError("Wake engine error: " + e.getMessage());
                }
            } finally {
                releaseAudio();
            }
        }, "chikki-wake-engine");
        worker.start();
    }

    private String extractText(String json, String key) {
        try {
            return new JSONObject(json).optString(key, "");
        } catch (Exception e) {
            return "";
        }
    }

    private void onText(String text) {
        if (text == null || text.trim().isEmpty()) {
            return;
        }
        String normalized = " "
                + text.toLowerCase(Locale.ROOT)
                        .replaceAll("[^\\p{L}\\s]", " ")
                        .replaceAll("\\s+", " ")
                        .trim()
                + " ";
        long now = System.currentTimeMillis();
        if (now - lastWakeAt < WAKE_DEBOUNCE_MS) {
            return;
        }
        for (String variant : WAKE_VARIANTS) {
            if (normalized.contains(variant)) {
                lastWakeAt = now;
                resetRecognizer();
                listener.onWakeWordDetected(variant);
                return;
            }
        }
    }

    private void resetRecognizer() {
        try {
            if (recognizer != null) {
                recognizer.reset();
            }
        } catch (Exception ignored) {
            // Recognition will simply continue
        }
    }

    /**
     * Releases the microphone but keeps the model loaded in memory.
     */
    public void pause() {
        stopInternal();
    }

    public void stop() {
        stopInternal();
    }

    private void stopInternal() {
        running.set(false);
        try {
            if (audioRecord != null) {
                audioRecord.stop();
            }
        } catch (Exception ignored) {
            // Already stopped
        }
        Thread thread = worker;
        worker = null;
        if (thread != null) {
            try {
                thread.join(600);
            } catch (InterruptedException e) {
                Thread.currentThread().interrupt();
            }
        }
        releaseAudio();
    }

    private void releaseAudio() {
        try {
            if (audioRecord != null) {
                audioRecord.release();
            }
        } catch (Exception ignored) {
            // Already released
        }
        audioRecord = null;
        try {
            if (recognizer != null) {
                recognizer.close();
            }
        } catch (Exception ignored) {
            // Already closed
        }
        recognizer = null;
    }
}
