package com.chikki_assistant;

import android.media.AudioFormat;
import android.media.AudioManager;
import android.media.AudioTrack;

import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/**
 * Short, soft two-note chime (G5 -> C6) used as wake feedback instead of the
 * harsh Android SpeechRecognizer beep.
 */
public final class SoftChime {

    private static final ExecutorService EXECUTOR = Executors.newSingleThreadExecutor();

    private SoftChime() {
    }

    public static void play() {
        EXECUTOR.execute(() -> {
            AudioTrack track = null;
            try {
                int sampleRate = 44100;
                int durationMs = 160;
                int samples = sampleRate * durationMs / 1000;
                short[] pcm = new short[samples];
                for (int i = 0; i < samples; i++) {
                    double t = i / (double) sampleRate;
                    double frequency = i < samples * 0.45 ? 784.0 : 1046.5;
                    double envelope = Math.sin(Math.PI * i / (double) samples);
                    pcm[i] = (short) (Math.sin(2 * Math.PI * frequency * t) * envelope * 9000);
                }
                track = new AudioTrack(
                        AudioManager.STREAM_MUSIC,
                        sampleRate,
                        AudioFormat.CHANNEL_OUT_MONO,
                        AudioFormat.ENCODING_PCM_16BIT,
                        pcm.length * 2,
                        AudioTrack.MODE_STATIC);
                track.write(pcm, 0, pcm.length);
                track.play();
                Thread.sleep(durationMs + 60L);
            } catch (Exception ignored) {
                // Audio unavailable: stay quiet
            } finally {
                if (track != null) {
                    try {
                        track.stop();
                    } catch (Exception ignored) {
                        // Already stopped
                    }
                    track.release();
                }
            }
        });
    }
}
