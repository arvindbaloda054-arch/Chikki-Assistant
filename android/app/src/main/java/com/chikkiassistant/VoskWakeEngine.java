package com.chikkiassistant;

import android.content.Context;
import android.media.AudioFormat;
import android.media.AudioRecord;
import android.media.MediaRecorder;
import android.util.Log;

import org.json.JSONObject;
import org.vosk.Model;
import org.vosk.Recognizer;

import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.util.Locale;
import java.util.concurrent.atomic.AtomicBoolean;

/**
 * Dedicated offline wake-word engine built on Vosk (local keyword spotting).
 * The model is downloaded once into the app files folder on first use
 * instead of being bundled into the APK, keeping the APK small.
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
    private static final String MODEL_URL =
            "https://alphacephei.com/vosk/models/vosk-model-small-en-us-0.15.zip";
    private static final AtomicBoolean DOWNLOADING = new AtomicBoolean(false);
    private static final long WAKE_DEBOUNCE_MS = 2500L;

    /**
     * "CHI KI" can be transcribed in several ways by the small model.
     */
    private static final String[] WAKE_VARIANTS = {
            "chi ki", "chiki", "chikki", "chikky", "chicky", "cheeky", "chee ki",
            "chi key", "chikie", "cheki", "chikey", "chik key", "ची की", "चिक्की",
            "hello chikki", "hello chiki", "hey chiki", "hi chiki",
            "hoye chikki", "hoye chiki", "oye chiki",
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
        // Model lives in the app's own folder (downloaded once on first use)
        // instead of being bundled into the APK — keeps the APK small.
        loadOrDownloadModel();
    }

    private File modelDir() {
        return new File(context.getFilesDir(), "vosk-model");
    }

    private boolean isModelReady(File dir) {
        return dir != null && dir.isDirectory() && new File(dir, "am").isDirectory();
    }

    private void loadOrDownloadModel() {
        File dir = modelDir();
        if (isModelReady(dir)) {
            loadModelFromDir(dir);
            return;
        }
        if (!DOWNLOADING.compareAndSet(false, true)) {
            return;
        }
        new Thread(() -> {
            try {
                File zipFile = new File(context.getFilesDir(), "vosk-model.zip");
                try (InputStream in = new java.net.URL(MODEL_URL).openStream();
                     FileOutputStream out = new FileOutputStream(zipFile)) {
                    byte[] buf = new byte[8192];
                    int n;
                    while ((n = in.read(buf)) > 0) {
                        out.write(buf, 0, n);
                    }
                }
                File extractRoot = new File(context.getFilesDir(), "vosk-extract");
                extractRoot.mkdirs();
                try (java.util.zip.ZipInputStream zis =
                             new java.util.zip.ZipInputStream(new FileInputStream(zipFile))) {
                    java.util.zip.ZipEntry entry;
                    byte[] buf = new byte[8192];
                    while ((entry = zis.getNextEntry()) != null) {
                        File dest = new File(extractRoot, entry.getName());
                        if (!dest.getCanonicalPath().startsWith(extractRoot.getCanonicalPath())) {
                            continue;
                        }
                        if (entry.isDirectory()) {
                            dest.mkdirs();
                        } else {
                            dest.getParentFile().mkdirs();
                            try (FileOutputStream out = new FileOutputStream(dest)) {
                                int n;
                                while ((n = zis.read(buf)) > 0) {
                                    out.write(buf, 0, n);
                                }
                            }
                        }
                    }
                }
                zipFile.delete();
                File extracted = findModelDir(extractRoot);
                if (extracted != null && isModelReady(extracted)
                        && !extracted.getAbsolutePath().equals(dir.getAbsolutePath())) {
                    dir.mkdirs();
                    copyDir(extracted, dir);
                }
                deleteRecursive(extractRoot);
                if (isModelReady(dir)) {
                    loadModelFromDir(dir);
                } else if (running.get()) {
                    listener.onEngineError("Wake-word model download failed");
                }
            } catch (Exception e) {
                Log.e(TAG, "Wake model download failed", e);
                if (running.get()) {
                    listener.onEngineError("Wake model download failed: " + e.getMessage());
                }
            } finally {
                DOWNLOADING.set(false);
            }
        }, "chikki-vosk-download").start();
    }

    private File findModelDir(File root) {
        if (isModelReady(root)) {
            return root;
        }
        File[] kids = root.listFiles();
        if (kids != null) {
            for (File kid : kids) {
                if (kid.isDirectory() && isModelReady(kid)) {
                    return kid;
                }
            }
        }
        return null;
    }

    private void copyDir(File src, File dst) throws Exception {
        File[] kids = src.listFiles();
        if (kids == null) {
            return;
        }
        for (File kid : kids) {
            File target = new File(dst, kid.getName());
            if (kid.isDirectory()) {
                target.mkdirs();
                copyDir(kid, target);
            } else {
                try (InputStream in = new FileInputStream(kid);
                     FileOutputStream out = new FileOutputStream(target)) {
                    byte[] buf = new byte[8192];
                    int n;
                    while ((n = in.read(buf)) > 0) {
                        out.write(buf, 0, n);
                    }
                }
            }
        }
    }

    private void deleteRecursive(File file) {
        if (file == null || !file.exists()) {
            return;
        }
        if (file.isDirectory()) {
            File[] kids = file.listFiles();
            if (kids != null) {
                for (File kid : kids) {
                    deleteRecursive(kid);
                }
            }
        }
        file.delete();
    }

    private void loadModelFromDir(File dir) {
        try {
            Model model = new Model(dir.getAbsolutePath());
            sharedModel = model;
            if (running.get()) {
                startRecognition(model);
            }
        } catch (Exception e) {
            Log.e(TAG, "Unable to load wake-word model", e);
            running.set(false);
            listener.onEngineError("Wake-word model load failed: " + e.getMessage());
        }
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
            int idx = normalized.indexOf(variant);
            if (idx >= 0) {
                lastWakeAt = now;
                resetRecognizer();
                // Single-shot: pass the command remainder after the wake word
                // ("Chikki open YouTube" -> "open youtube") so WakeService can
                // execute immediately without a second listening prompt.
                // Empty remainder = wake word only.
                String remainder = normalized.substring(idx + variant.length()).trim();
                listener.onWakeWordDetected(remainder);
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
