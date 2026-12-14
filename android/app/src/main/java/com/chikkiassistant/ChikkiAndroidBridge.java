package com.chikkiassistant;

import android.speech.tts.TextToSpeech;
import android.speech.tts.UtteranceProgressListener;
import android.speech.tts.Voice;
import android.webkit.JavascriptInterface;

import java.util.Locale;

/**
 * JavaScript bridge exposed to the Capacitor web layer as window.ChikkiAndroid.
 */
public class ChikkiAndroidBridge {

    private final MainActivity activity;

    private TextToSpeech textToSpeech;
    private boolean ttsReady;
    private String pendingTtsText;
    private String pendingTtsLanguage;
    private boolean pendingTtsMale;
    private String pendingTtsVoiceName;

    ChikkiAndroidBridge(MainActivity activity) {
        this.activity = activity;
    }

    /**
     * Native Android TextToSpeech fallback: used when server TTS audio
     * cannot play in the WebView, so the voice never goes mute/cut.
     * Completion is reported back via window.__chikkiNativeTtsEnded().
     */
    @JavascriptInterface
    public void speakTextNative(String text, String language, boolean isMale, String voiceName) {
        activity.runOnUiThread(() -> {
            try {
                ensureNativeTtsInit();
                if (!ttsReady) {
                    pendingTtsText = text;
                    pendingTtsLanguage = language;
                    pendingTtsMale = isMale;
                    pendingTtsVoiceName = voiceName;
                    return;
                }
                configureNativeTts(language, isMale, voiceName);
                speakNativeNow(text);
            } catch (Exception e) {
                notifyTtsEnded();
            }
        });
    }

    private void ensureNativeTtsInit() {
        if (textToSpeech != null) {
            return;
        }
        textToSpeech = new TextToSpeech(activity.getApplicationContext(), status -> {
            if (status == TextToSpeech.SUCCESS) {
                ttsReady = true;
                configureNativeTts(pendingTtsLanguage, pendingTtsMale, pendingTtsVoiceName);
                if (pendingTtsText != null && !pendingTtsText.isEmpty()) {
                    String pending = pendingTtsText;
                    pendingTtsText = null;
                    speakNativeNow(pending);
                }
            } else {
                notifyTtsEnded();
            }
        });
    }

    /**
     * Lists installed Hindi/English device voices for the in-app voice
     * picker. Returns {"ready":false,"voices":[]} while TTS initializes —
     * the web layer polls until ready:true.
     */
    @JavascriptInterface
    public String getNativeVoicesJson() {
        try {
            ensureNativeTtsInit();
            if (textToSpeech == null || !ttsReady) {
                return "{\"ready\":false,\"voices\":[]}";
            }
            org.json.JSONArray arr = new org.json.JSONArray();
            java.util.Set<Voice> voices = textToSpeech.getVoices();
            if (voices != null) {
                for (Voice voice : voices) {
                    Locale loc = voice.getLocale();
                    if (loc == null) {
                        continue;
                    }
                    String lang = loc.getLanguage();
                    if (!"hi".equals(lang) && !"en".equals(lang)) {
                        continue;
                    }
                    String lower = voice.getName() == null
                            ? ""
                            : voice.getName().toLowerCase(Locale.ROOT);
                    String gender = lower.contains("female") || lower.contains("kalpana") || lower.contains("swara")
                            ? "female"
                            : (lower.contains("male") && !lower.contains("female") ? "male" : "unknown");
                    org.json.JSONObject o = new org.json.JSONObject();
                    o.put("name", voice.getName());
                    o.put("languageTag", loc.toLanguageTag());
                    o.put("gender", gender);
                    o.put("quality", voice.getQuality());
                    arr.put(o);
                }
            }
            org.json.JSONObject out = new org.json.JSONObject();
            out.put("ready", true);
            out.put("voices", arr);
            return out.toString();
        } catch (Exception e) {
            return "{\"ready\":false,\"voices\":[]}";
        }
    }

    @JavascriptInterface
    public void stopSpeaking() {
        activity.runOnUiThread(() -> {
            try {
                if (textToSpeech != null) {
                    textToSpeech.stop();
                }
            } catch (Exception ignored) {
                // TTS not initialized yet
            }
        });
    }

    private void configureNativeTts(String language, boolean isMale, String voiceName) {
        try {
            Locale locale = "english".equals(language) ? Locale.US : new Locale("hi", "IN");
            textToSpeech.setLanguage(locale);
            boolean voiceApplied = false;
            if (voiceName != null && !voiceName.trim().isEmpty()) {
                try {
                    java.util.Set<Voice> voices = textToSpeech.getVoices();
                    if (voices != null) {
                        for (Voice voice : voices) {
                            if (voiceName.trim().equals(voice.getName())) {
                                textToSpeech.setVoice(voice);
                                voiceApplied = true;
                                break;
                            }
                        }
                    }
                } catch (Exception ignored) {
                    // Fall back to the automatic voice pick below
                }
            }
            if (!voiceApplied) {
                pickBestNativeVoice(language, isMale);
            }
            textToSpeech.setPitch(isMale ? 0.9f : 1.08f);
            textToSpeech.setSpeechRate(0.98f);
            textToSpeech.setOnUtteranceProgressListener(new UtteranceProgressListener() {
                @Override
                public void onStart(String utteranceId) {
                }

                @Override
                public void onDone(String utteranceId) {
                    notifyTtsEnded();
                }

                @Override
                public void onError(String utteranceId) {
                    notifyTtsEnded();
                }

                @Override
                public void onError(String utteranceId, int errorCode) {
                    notifyTtsEnded();
                }
            });
        } catch (Exception ignored) {
            // Keep default TTS settings
        }
    }

    /** Picks the most natural installed voice (Hindi female/male first) instead of the robotic default. */
    private void pickBestNativeVoice(String language, boolean isMale) {
        try {
            java.util.Set<Voice> voices = textToSpeech.getVoices();
            if (voices == null) return;
            Voice best = null;
            String wantedLang = "english".equals(language) ? "en" : "hi";
            for (Voice voice : voices) {
                Locale loc = voice.getLocale();
                if (loc == null || !wantedLang.equals(loc.getLanguage())) continue;
                String name = voice.getName() == null ? "" : voice.getName().toLowerCase(Locale.ROOT);
                boolean femaleHint = name.contains("female") || name.contains("kalpana") || name.contains("swara");
                boolean maleHint = name.contains("male") && !name.contains("female");
                boolean preferred = isMale ? maleHint : femaleHint;
                boolean network = voice.isNetworkConnectionRequired();
                if (preferred && !network) { best = voice; break; }
                if (best == null && preferred) best = voice;
                if (best == null && !network) best = voice;
            }
            if (best != null) {
                textToSpeech.setVoice(best);
            }
        } catch (Exception ignored) {
            // Keep the engine default voice
        }
    }

    private void speakNativeNow(String text) {
        try {
            if (textToSpeech != null && text != null && !text.isEmpty()) {
                textToSpeech.speak(text, TextToSpeech.QUEUE_FLUSH, null, "chikki-tts");
            } else {
                notifyTtsEnded();
            }
        } catch (Exception e) {
            notifyTtsEnded();
        }
    }

    private void notifyTtsEnded() {
        try {
            activity.runOnUiThread(() -> {
                try {
                    if (activity.getBridge() != null && activity.getBridge().getWebView() != null) {
                        activity.getBridge().getWebView().evaluateJavascript(
                                "(function(){if(window.__chikkiNativeTtsEnded){window.__chikkiNativeTtsEnded();}})();",
                                null);
                    }
                } catch (Exception ignored) {
                    // WebView gone — nothing to notify
                }
            });
        } catch (Exception ignored) {
            // Activity finishing
        }
    }

    @JavascriptInterface
    public boolean isNativeAndroid() {
        return true;
    }

    @JavascriptInterface
    public String getAppVersion() {
        return BuildConfig.VERSION_NAME;
    }

    @JavascriptInterface
    public String getForegroundAppPackage() {
        try {
            return ChikkiAccessibilityService.getCurrentForegroundPackage();
        } catch (Exception ignored) {
            return "";
        }
    }

    @JavascriptInterface
    public String getPackageName() {
        return activity.getPackageName();
    }

    @JavascriptInterface
    public boolean isDefaultAssistant() {
        return activity.isDefaultAssistant();
    }

    @JavascriptInterface
    public String getPermissionSummaryJson() {
        return activity.getPermissionSummaryJson();
    }

    @JavascriptInterface
    public boolean hasMicrophonePermission() {
        return activity.hasMicrophonePermission();
    }

    @JavascriptInterface
    public void requestPermissions() {
        activity.runOnUiThread(activity::requestAssistantPermissionsIfNeeded);
    }

    @JavascriptInterface
    public void requestNativePermissions() {
        activity.runOnUiThread(activity::requestAssistantPermissionsIfNeeded);
    }

    @JavascriptInterface
    public void openDefaultAssistantSettings() {
        activity.runOnUiThread(activity::openDefaultAssistantSettings);
    }

    @JavascriptInterface
    public void openAppPermissionsSettings() {
        activity.runOnUiThread(activity::openAppPermissionsSettings);
    }

    @JavascriptInterface
    public void openYouTube(String query) {
        activity.runOnUiThread(() -> CommandRouter.openYouTubeSearch(activity, query == null ? "" : query));
    }

    /** Opens WhatsApp/Instagram/etc. in their real apps (same pattern as YouTube). */
    @JavascriptInterface
    public void openTarget(String target, String query) {
        activity.runOnUiThread(() -> CommandRouter.openExternalTarget(
                activity, target == null ? "" : target, query == null ? "" : query));
    }

    @JavascriptInterface
    public void openWhatsApp(String phone, String text) {
        activity.runOnUiThread(() -> CommandRouter.openWhatsApp(
                activity, phone == null ? "" : phone, text == null ? "" : text));
    }

    @JavascriptInterface
    public void openExternalUrl(String url) {
        activity.runOnUiThread(() -> CommandRouter.openUrlExternal(
                activity, url == null ? "" : url));
    }

    @JavascriptInterface
    public void openAppPackage(String packageName) {
        activity.runOnUiThread(() -> CommandRouter.openAppByPackage(
                activity, packageName == null ? "" : packageName));
    }

    @JavascriptInterface
    public void checkForUpdates() {
        activity.runOnUiThread(() -> AppUpdater.checkForUpdates(activity, true));
    }

    @JavascriptInterface
    public void pickGoogleAccount() {
        activity.runOnUiThread(activity::pickGoogleAccount);
    }

    @JavascriptInterface
    public void startWakeListening() {
        activity.runOnUiThread(activity::startWakeListening);
    }

    @JavascriptInterface
    public void stopWakeListening() {
        activity.runOnUiThread(activity::stopWakeListening);
    }

    /**
     * Called by the web layer when WebView Live Voice / Web Speech starts
     * recording, so the native recognizer releases the microphone.
     */
    /**
     * While web TTS is playing, the wake service listens only for
     * interrupt/stop utterances instead of pausing outright.
     */
    @JavascriptInterface
    public void setTtsPlaying(boolean playing) {
        activity.runOnUiThread(() -> activity.setTtsPlaying(playing));
    }

    @JavascriptInterface
    public void requestIgnoreBatteryOptimizations() {
        activity.runOnUiThread(activity::requestIgnoreBatteryOptimizations);
    }

    @JavascriptInterface
    public void openOverlayPermissionSettings() {
        activity.runOnUiThread(activity::openOverlayPermissionSettings);
    }

    /** Persistent on-device memory store (JSON file in app files dir). */
    @JavascriptInterface
    public String getMemoryJson() {
        try {
            java.io.File f = new java.io.File(activity.getFilesDir(), "chikki_memory.json");
            if (!f.exists()) {
                return "{}";
            }
            java.io.InputStream in = new java.io.FileInputStream(f);
            try {
                java.io.ByteArrayOutputStream out = new java.io.ByteArrayOutputStream();
                byte[] buf = new byte[8192];
                int n;
                while ((n = in.read(buf)) > 0) {
                    out.write(buf, 0, n);
                }
                return out.toString("UTF-8");
            } finally {
                in.close();
            }
        } catch (Exception e) {
            return "{}";
        }
    }

    @JavascriptInterface
    public void saveMemoryJson(String json) {
        try {
            java.io.File tmp = new java.io.File(activity.getFilesDir(), "chikki_memory.tmp");
            java.io.FileOutputStream out = new java.io.FileOutputStream(tmp);
            try {
                out.write((json == null ? "{}" : json).getBytes(java.nio.charset.StandardCharsets.UTF_8));
                out.flush();
            } finally {
                out.close();
            }
            java.io.File target = new java.io.File(activity.getFilesDir(), "chikki_memory.json");
            if (!tmp.renameTo(target)) {
                java.io.InputStream in = new java.io.FileInputStream(tmp);
                try {
                    java.io.FileOutputStream o2 = new java.io.FileOutputStream(target);
                    try {
                        byte[] buf = new byte[8192];
                        int n;
                        while ((n = in.read(buf)) > 0) {
                            o2.write(buf, 0, n);
                        }
                        o2.flush();
                    } finally {
                        o2.close();
                    }
                } finally {
                    in.close();
                }
                tmp.delete();
            }
        } catch (Exception ignored) {
            // Memory persistence is best-effort; web localStorage still applies
        }
    }

    /** Syncs the user's short name/nickname for native completion greetings. */
    @JavascriptInterface
    public void setUserShortName(String name) {
        try {
            activity.getSharedPreferences("chikki_assistant", android.content.Context.MODE_PRIVATE)
                    .edit()
                    .putString("user_short_name", name == null ? "" : name.trim())
                    .apply();
        } catch (Exception ignored) {
            // Native greetings fall back to rotating address forms
        }
    }

    @JavascriptInterface
    public void pauseWakeService() {
        activity.runOnUiThread(activity::pauseWakeListening);
    }

    /**
     * Called by the web layer when Live Voice stops, or when the app goes to
     * the background, so "Hey Chikki" listening resumes.
     */
    @JavascriptInterface
    public void resumeWakeService() {
        activity.runOnUiThread(activity::resumeWakeListening);
    }

    @JavascriptInterface
    public boolean isWakeEnabled() {
        return activity.isWakeEnabled();
    }

    @JavascriptInterface
    public boolean isWakeServiceRunning() {
        return ChikkiWakeService.isRunning();
    }

    @JavascriptInterface
    public String getAssistantStatusJson() {
        return activity.getAssistantStatusJson();
    }

    @JavascriptInterface
    public void setWakeEnabled(boolean enabled) {
        activity.runOnUiThread(() -> activity.setWakeEnabled(enabled));
    }

    @JavascriptInterface
    public boolean isConversationMode() {
        return activity.isConversationMode();
    }

    @JavascriptInterface
    public void setConversationMode(boolean enabled) {
        activity.setConversationMode(enabled);
    }

    @JavascriptInterface
    public void openBatteryOptimizationSettings() {
        activity.runOnUiThread(activity::openBatteryOptimizationSettings);
    }

    @JavascriptInterface
    public String consumePendingQuery() {
        return activity.consumePendingQuery();
    }

    @JavascriptInterface
    public String executeCommand(String command) {
        return activity.executeLocalCommand(command);
    }
}
