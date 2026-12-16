package com.chikkiassistant;

import android.Manifest;
import android.accessibilityservice.AccessibilityService;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.content.pm.ResolveInfo;
import android.hardware.camera2.CameraAccessException;
import android.hardware.camera2.CameraCharacteristics;
import android.hardware.camera2.CameraManager;
import android.media.AudioManager;
import android.net.Uri;
import android.provider.AlarmClock;
import android.provider.MediaStore;
import android.provider.Settings;

import java.util.Calendar;
import java.util.List;
import java.util.Locale;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * Native command router. It executes real device actions (app launching,
 * system navigation, toggles, calls, alarms) before a query is forwarded to
 * the AI layer.
 */
public final class CommandRouter {

    public static final class Result {
        public final boolean handled;
        public final String spoken;

        private Result(boolean handled, String spoken) {
            this.handled = handled;
            this.spoken = spoken;
        }
    }

    private static final Pattern NUMBER_PATTERN = Pattern.compile("(\\+?\\d[\\d ]{5,})");
    private static final Pattern DIGITS_PATTERN = Pattern.compile("(\\d{1,2})");
    private static final Pattern SPACE_PATTERN = Pattern.compile("\\s+");

    private static final String[] OPEN_VERBS = {
            "खोल दो", "खोलो", "खोल", "चला दो", "चलाओ", "चला", "ओपन", "स्टार्ट", "शुरू",
            "khol do", "kholo", "khol", "chala do", "chalao", "chala", "open", "start", "launch", "run",
    };


    /**
     * Keyword(s) -> candidate packages (first installed one wins).
     */
    private static final String[][] APP_ALIASES = {
            {"whatsapp business|व्हाट्सएप बिजनेस|whatsapp बिजनेस", "com.whatsapp.w4b", "com.whatsapp"},
            {"whatsapp|व्हाट्सएप|वाट्सएप|वॉट्सऐप|व्हाट्स ऐप", "com.whatsapp"},
            {"youtube|यूट्यूब|यू ट्यूब", "com.google.android.youtube"},
            {"instagram|इंस्टाग्राम", "com.instagram.android"},
            {"facebook|फेसबुक", "com.facebook.katana", "com.facebook.lite"},
            {"chrome|क्रोम", "com.android.chrome"},
            {"google|गूगल", "com.google.android.googlequicksearchbox", "com.google.android.apps.search"},
            {"gmail|जीमेल", "com.google.android.gm"},
            {"telegram|टेलीग्राम", "org.telegram.messenger"},
            {"spotify|स्पॉटिफाई", "com.spotify.music"},
            {"paytm|पेटीएम", "net.one97.paytm"},
            {"phonepe|फोनपे", "com.phonepe.app"},
            {"snapchat|स्नैपचैट", "com.snapchat.android"},
            {"twitter|x app|ट्विटर", "com.twitter.android", "com.x.android"},
            {"netflix|नेटफ्लिक्स", "com.netflix.mediaclient"},
            {"free fire|फ्री फायर", "com.dts.freefireth", "com.dts.freefiremax"},
            {"pubg|पबजी", "com.tencent.ig", "com.pubg.imobile"},
            {"maps|मैप|नक्शा", "com.google.android.apps.maps"},
            {"truecaller|ट्रूकॉलर", "com.truecaller"},
            {"play store|playstore|प्ले स्टोर|प्लेस्टोर", "com.android.vending"},
            {"phone|dialer|फोन ऐप|डायलर", "com.google.android.dialer", "com.android.dialer", "com.samsung.android.dialer"},
    };

    /**
     * Keyword(s) -> Android app category intent, for generic "open my X app" commands.
     */
    private static final String[][] APP_CATEGORIES = {
            {"gallery|गैलरी|photos|फोटो|तस्वीर", Intent.CATEGORY_APP_GALLERY},
            {"play store|playstore|प्ले स्टोर|प्लेस्टोर", Intent.CATEGORY_APP_MARKET},
            {"music|म्यूजिक|संगीत|song|गाना", Intent.CATEGORY_APP_MUSIC},
            {"email|ईमेल|mail", Intent.CATEGORY_APP_EMAIL},
            {"browser|ब्राउज़र", Intent.CATEGORY_APP_BROWSER},
            {"calendar|कैलेंडर", Intent.CATEGORY_APP_CALENDAR},
            {"contacts|संपर्क|contact", Intent.CATEGORY_APP_CONTACTS},
            {"messages|मैसेज|एसएमएस|sms", Intent.CATEGORY_APP_MESSAGING},
            {"calculator|कैलकुलेटर", Intent.CATEGORY_APP_CALCULATOR},
    };

    private static boolean torchOn = false;

    // Guards multi-step task parsing from recursing into itself
    private static boolean sequencingActive = false;

    private CommandRouter() {
    }

    public static Result route(Context context, String rawCommand) {
        if (rawCommand == null || rawCommand.trim().isEmpty()) {
            return new Result(false, null);
        }
        String cmd = rawCommand.toLowerCase(Locale.ROOT).trim();
        boolean hindi = isHindi(rawCommand);

        // Multi-step tasks: "torch jalao, phir WhatsApp kholo" — each step
        // runs in order (native actions instant, zero tokens), replies join.
        if (!sequencingActive) {
            String[] parts = cmd.split("\\s+phir\\s+|\\s+fir\\s+|\\s+फिर\\s+|\\s*,\\s*then\\s+", -1);
            if (parts.length >= 2) {
                boolean anyStepCommand = false;
                for (String part : parts) {
                    if (!part.trim().isEmpty()) {
                        anyStepCommand = true;
                        break;
                    }
                }
                if (anyStepCommand) {
                    sequencingActive = true;
                    try {
                        StringBuilder spoken = new StringBuilder();
                        boolean anyHandled = false;
                        for (String part : parts) {
                            String step = part.trim();
                            if (step.isEmpty()) {
                                continue;
                            }
                            Result stepResult = route(context, step);
                            if (stepResult != null && stepResult.handled) {
                                anyHandled = true;
                                if (stepResult.spoken != null && !stepResult.spoken.isEmpty()) {
                                    if (spoken.length() > 0) {
                                        spoken.append(" ");
                                    }
                                    spoken.append(stepResult.spoken);
                                }
                            }
                        }
                        if (anyHandled) {
                            return new Result(true, spoken.length() > 0 ? spoken.toString() : null);
                        }
                    } finally {
                        sequencingActive = false;
                    }
                }
            }
        }

        // Flashlight
        if (containsAny(cmd, "flashlight", "torch", "टॉर्च", "टार्च", "लाइट जलाओ")) {
            boolean on = toggleTorch(context);
            return new Result(true, hindi
                    ? (on ? "टॉर्च ऑन कर दी।" : "टॉर्च ऑफ कर दी।")
                    : (on ? "Flashlight turned on." : "Flashlight turned off."));
        }

        // System navigation / panels (need the accessibility service)
        if (isHomeCommand(cmd)) {
            return globalAction(context, AccessibilityService.GLOBAL_ACTION_HOME, hindi,
                    "होम स्क्रीन", "Home screen");
        }
        if (isBackCommand(cmd)) {
            return globalAction(context, AccessibilityService.GLOBAL_ACTION_BACK, hindi,
                    "वापस", "Back");
        }
        if (isRecentsCommand(cmd)) {
            return globalAction(context, AccessibilityService.GLOBAL_ACTION_RECENTS, hindi,
                    "हाल के ऐप्स", "Recent apps");
        }
        if (isNotificationPanelCommand(cmd)) {
            return globalAction(context, AccessibilityService.GLOBAL_ACTION_NOTIFICATIONS, hindi,
                    "नोटिफिकेशन पैनल", "Notification panel");
        }
        if (isQuickSettingsCommand(cmd)) {
            return globalAction(context, AccessibilityService.GLOBAL_ACTION_QUICK_SETTINGS, hindi,
                    "क्विक सेटिंग्स", "Quick settings");
        }

        // Screenshot & screen lock (accessibility service)
        if (containsAny(cmd, "screenshot", "स्क्रीनशॉट", "screen shot")) {
            return globalAction(context, AccessibilityService.GLOBAL_ACTION_TAKE_SCREENSHOT, hindi,
                    "स्क्रीनशॉट लिया", "Screenshot taken");
        }
        if (containsAny(cmd, "screen lock", "mobile lock karo", "फोन लॉक करो", "स्क्रीन लॉक करो", "lock screen")) {
            return globalAction(context, AccessibilityService.GLOBAL_ACTION_LOCK_SCREEN, hindi,
                    "स्क्रीन लॉक कर दी", "Screen locked");
        }

        // Quick-settings toggles via Accessibility (real on/off, no settings page).
        // Only with an explicit on/off intent — plain "wifi kholo" still opens
        // the Wi-Fi settings page below.
        Result qsResult = handleQuickToggle(context, cmd, hindi);
        if (qsResult != null) {
            return qsResult;
        }

        // Specific settings pages (must run before the generic volume/settings branches)
        if (containsAny(cmd, "airplane mode", "flight mode", "हवाई जहाज मोड", "प्लेन मोड")) {
            open(context, new Intent(Settings.ACTION_AIRPLANE_MODE_SETTINGS));
            return new Result(true, hindi ? "एयरप्लेन मोड सेटिंग्स खोल रही हूँ।" : "Opening airplane mode settings.");
        }
        if (containsAny(cmd, "mobile data", "मोबाइल डेटा")) {
            open(context, new Intent(Settings.ACTION_WIRELESS_SETTINGS));
            return new Result(true, hindi ? "मोबाइल डेटा सेटिंग्स खोल रही हूँ।" : "Opening mobile data settings.");
        }
        if (containsAny(cmd, "display settings", "डिस्प्ले सेटिंग", "डिस्प्ले खोलो")) {
            open(context, new Intent(Settings.ACTION_DISPLAY_SETTINGS));
            return new Result(true, hindi ? "डिस्प्ले सेटिंग्स खोल रही हूँ।" : "Opening display settings.");
        }
        if (containsAny(cmd, "sound settings", "साउंड सेटिंग", "आवाज़ सेटिंग")) {
            open(context, new Intent(Settings.ACTION_SOUND_SETTINGS));
            return new Result(true, hindi ? "साउंड सेटिंग्स खोल रही हूँ।" : "Opening sound settings.");
        }

        // Connectivity settings
        if (containsAny(cmd, "wifi", "wi-fi", "वाईफाई", "वाई-फाई", "वाई फाई")) {
            open(context, new Intent(Settings.ACTION_WIFI_SETTINGS));
            return new Result(true, hindi ? "वाई-फाई सेटिंग्स खोल रही हूँ।" : "Opening Wi-Fi settings.");
        }
        if (containsAny(cmd, "bluetooth", "ब्लूटूथ")) {
            open(context, new Intent(Settings.ACTION_BLUETOOTH_SETTINGS));
            return new Result(true, hindi ? "ब्लूटूथ सेटिंग्स खोल रही हूँ।" : "Opening Bluetooth settings.");
        }

        // Volume (no mute/silent command — phone is never silenced by voice)
        if (containsAny(cmd, "volume", "आवाज़", "आवाज", "वॉल्यूम")) {
            return changeVolume(context, cmd, hindi);
        }

        // Screen brightness (direct when permitted, settings page otherwise)
        if (containsAny(cmd, "brightness", "ब्राइटनेस", "रोशनी बढ़ाओ", "रोशनी कम करो", "चमक बढ़ाओ", "चमक कम करो")) {
            return changeBrightness(context, cmd, hindi);
        }

        // Alarm
        if (containsAny(cmd, "alarm", "अलार्म")) {
            return setAlarm(context, cmd, hindi);
        }

        // WhatsApp call BEFORE the cellular dialer: "WhatsApp par <name> ko
        // call karo" must start a WhatsApp call, not open the phone dialer.
        // Plain-number calls without a WhatsApp mention fall through to the
        // cellular dialer below (handler returns null for those).
        Result waCallResult = handleWhatsAppCall(context, cmd, hindi);
        if (waCallResult != null) {
            return waCallResult;
        }

        // Phone call
        if (containsAny(cmd, "कॉल", "call ", "dial", "फोन कर", "phone कर")) {
            return call(context, cmd, hindi);
        }

        // Settings
        if (containsAny(cmd, "settings", "सेटिंग", "सेटिंग्स")) {
            open(context, new Intent(Settings.ACTION_SETTINGS));
            return new Result(true, hindi ? "सेटिंग्स खोल रही हूँ।" : "Opening Settings.");
        }

        // YouTube play/search (opens the external app or browser, never a WebView)
        Result youtubeResult = handleYouTube(context, cmd, hindi);
        if (youtubeResult != null) {
            return youtubeResult;
        }

        // WhatsApp / Instagram message sending (deep link + auto type/send)
        Result waMsgResult = handleWhatsAppMessage(context, cmd, hindi);
        if (waMsgResult != null) {
            return waMsgResult;
        }
        Result igMsgResult = handleInstagramMessage(context, cmd, hindi);
        if (igMsgResult != null) {
            return igMsgResult;
        }

        // WhatsApp / Instagram / other apps with a query (same pattern as YouTube)
        Result externalResult = handleExternalTargets(context, cmd, hindi);
        if (externalResult != null) {
            return externalResult;
        }

        // Full device control via Accessibility (tap by text, scroll, type,
        // close app, dark mode) — before the generic app launcher
        Result controlResult = handleAccessibilityControl(context, cmd, hindi);
        if (controlResult != null) {
            return controlResult;
        }

        // Applications
        Result appResult = openApp(context, cmd, hindi);
        if (appResult != null) {
            return appResult;
        }
        return new Result(false, null);
    }

    private static boolean isHindi(String text) {
        for (int i = 0; i < text.length(); i++) {
            char c = text.charAt(i);
            if (c >= 0x0900 && c <= 0x097F) {
                return true;
            }
        }
        return false;
    }

    private static boolean containsAny(String haystack, String... needles) {
        for (String needle : needles) {
            if (haystack.contains(needle)) {
                return true;
            }
        }
        return false;
    }

    private static boolean isHomeCommand(String cmd) {
        return containsAny(cmd, "home screen", "go home", "होम स्क्रीन", "होम पर जाओ", "होम पे जाओ")
                || cmd.equals("home") || cmd.equals("होम");
    }

    private static boolean isBackCommand(String cmd) {
        return containsAny(cmd, "go back", "back karo", "back jao", "वापस जाओ", "पीछे जाओ", "वापस चलो")
                || cmd.equals("back") || cmd.equals("वापस");
    }

    private static boolean isRecentsCommand(String cmd) {
        return containsAny(cmd, "recent apps", "recent app", "हाल के ऐप", "हाल के ऐप्स", "रीसेंट ऐप")
                || cmd.equals("recent") || cmd.equals("recents") || cmd.equals("रीसेंट");
    }

    private static boolean isNotificationPanelCommand(String cmd) {
        return containsAny(cmd, "notification panel", "notification shade", "notifications", "नोटिफिकेशन",
                "सूचना पैनल", "सूचनाएं", "सूचनाएँ");
    }

    private static boolean isQuickSettingsCommand(String cmd) {
        return containsAny(cmd, "quick settings", "क्विक सेटिंग", "control center", "कंट्रोल सेंटर");
    }

    private static Result globalAction(Context context, int action, boolean hindi, String labelHi, String labelEn) {
        if (ChikkiAccessibilityService.runGlobalAction(action)) {
            return new Result(true, hindi ? labelHi + " खोल दिया।" : labelEn + " opened.");
        }
        open(context, new Intent(Settings.ACTION_ACCESSIBILITY_SETTINGS));
        return new Result(true, hindi
                ? "इसके लिए Chikki की Accessibility सेवा चालू करें, फिर दोबारा बोलें। सेटिंग्स खोल रही हूँ।"
                : "Please enable the Chikki accessibility service, then try again. Opening settings.");
    }

    private static void open(Context context, Intent intent) {
        startIntent(context, intent);
    }

    /**
     * Starts an activity via the AccessibilityService context when available
     * (BAL-exempt: opens instantly even from background/screen-off), falling
     * back to the caller context. Always NEW_TASK | CLEAR_TOP.
     */
    private static boolean startIntent(Context context, Intent intent) {
        intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        if (ChikkiAccessibilityService.startActivityFromService(intent)) {
            return true;
        }
        try {
            startIntent(context, intent);
            return true;
        } catch (Exception e) {
            return false;
        }
    }

    private static boolean toggleTorch(Context context) {
        CameraManager cameraManager = (CameraManager) context.getSystemService(Context.CAMERA_SERVICE);
        if (cameraManager == null) {
            return false;
        }
        try {
            String cameraId = null;
            for (String id : cameraManager.getCameraIdList()) {
                CameraCharacteristics characteristics = cameraManager.getCameraCharacteristics(id);
                Boolean flash = characteristics.get(CameraCharacteristics.FLASH_INFO_AVAILABLE);
                if (flash != null && flash) {
                    cameraId = id;
                    break;
                }
            }
            if (cameraId == null) {
                return false;
            }
            torchOn = !torchOn;
            cameraManager.setTorchMode(cameraId, torchOn);
            return torchOn;
        } catch (CameraAccessException | IllegalArgumentException | SecurityException e) {
            torchOn = false;
            return false;
        }
    }

    private static Result changeVolume(Context context, String cmd, boolean hindi) {
        AudioManager audioManager = (AudioManager) context.getSystemService(Context.AUDIO_SERVICE);
        if (audioManager == null) {
            return new Result(true, hindi ? "वॉल्यूम कंट्रोल उपलब्ध नहीं है।" : "Volume control is not available.");
        }
        if (containsAny(cmd, "up", "बढ़ा", "बढा", "badha", "increase", "तेज़", "तेज")) {
            audioManager.adjustStreamVolume(AudioManager.STREAM_MUSIC, AudioManager.ADJUST_RAISE, AudioManager.FLAG_SHOW_UI);
            return new Result(true, hindi ? "आवाज़ बढ़ा दी।" : "Volume increased.");
        }
        audioManager.adjustStreamVolume(AudioManager.STREAM_MUSIC, AudioManager.ADJUST_LOWER, AudioManager.FLAG_SHOW_UI);
        return new Result(true, hindi ? "आवाज़ कम कर दी।" : "Volume decreased.");
    }

    private static Result changeBrightness(Context context, String cmd, boolean hindi) {
        try {
            int current = Settings.System.getInt(
                    context.getContentResolver(), Settings.System.SCREEN_BRIGHTNESS, 128);
            Settings.System.putInt(context.getContentResolver(),
                    Settings.System.SCREEN_BRIGHTNESS_MODE, Settings.System.SCREEN_BRIGHTNESS_MODE_MANUAL);
            int next;
            if (containsAny(cmd, "कम करो", "kam karo", "घटाओ", "ghatao", "low", "decrease")) {
                next = Math.max(10, current - 40);
            } else {
                next = Math.min(255, current + 40);
            }
            Settings.System.putInt(context.getContentResolver(), Settings.System.SCREEN_BRIGHTNESS, next);
            return new Result(true, hindi ? "ब्राइटनेस बदल दी।" : "Brightness adjusted.");
        } catch (Exception e) {
            // WRITE_SETTINGS special access not granted — open the settings page
            open(context, new Intent(Settings.ACTION_DISPLAY_SETTINGS));
            return new Result(true, hindi
                    ? "ब्राइटनेस सेटिंग्स खोल रही हूँ। वहाँ से बदल लें।"
                    : "Opening brightness settings. Adjust it there.");
        }
    }

    private static Result setAlarm(Context context, String cmd, boolean hindi) {
        Calendar now = Calendar.getInstance();
        int hour = (now.get(Calendar.HOUR_OF_DAY) + 1) % 24;
        int minute = 0;

        Matcher matcher = DIGITS_PATTERN.matcher(cmd);
        if (matcher.find()) {
            int value = Integer.parseInt(matcher.group(1));
            if (value >= 0 && value <= 23) {
                hour = value;
            }
            if (matcher.find()) {
                int minutes = Integer.parseInt(matcher.group(1));
                if (minutes >= 0 && minutes <= 59) {
                    minute = minutes;
                }
            }
        }

        Intent intent = new Intent(AlarmClock.ACTION_SET_ALARM);
        intent.putExtra(AlarmClock.EXTRA_HOUR, hour);
        intent.putExtra(AlarmClock.EXTRA_MINUTES, minute);
        intent.putExtra(AlarmClock.EXTRA_SKIP_UI, true);
        open(context, intent);
        String time = String.format(Locale.getDefault(), "%02d:%02d", hour, minute);
        return new Result(true, hindi ? "अलार्म " + time + " पर सेट कर दिया।" : "Alarm set for " + time + ".");
    }

    private static Result call(Context context, String cmd, boolean hindi) {
        Matcher matcher = NUMBER_PATTERN.matcher(cmd);
        if (matcher.find()) {
            String number = matcher.group(1).replace(" ", "");
            Intent intent;
            if (context.checkSelfPermission(Manifest.permission.CALL_PHONE) == PackageManager.PERMISSION_GRANTED) {
                intent = new Intent(Intent.ACTION_CALL, Uri.parse("tel:" + number));
            } else {
                intent = new Intent(Intent.ACTION_DIAL, Uri.parse("tel:" + number));
            }
            open(context, intent);
            return new Result(true, hindi ? "कॉल लगा रही हूँ।" : "Calling now.");
        }
        open(context, new Intent(Intent.ACTION_DIAL));
        return new Result(true, hindi
                ? "डायलर खोल रही हूँ। जिसे कॉल करना है उसे चुनें।"
                : "Opening the dialer. Pick a contact to call.");
    }

    /**
     * Handles "YouTube par <query> chalao" style commands. Returns null when the
     * command is only "open YouTube" (handled by the normal app launcher).
     */
    private static Result handleYouTube(Context context, String cmd, boolean hindi) {
        if (!containsAny(cmd, "youtube", "यूट्यूब", "you tube")) {
            return null;
        }
        boolean wantsPlayback = containsAny(cmd,
                "play", "chalao", "चलाओ", "sunao", "सुनाओ", "video", "वीडियो",
                "gaana", "gana", "गाना", "song", "search", "सर्च", "dikhao", "दिखाओ");
        String query = extractYouTubeQuery(cmd);
        if (!wantsPlayback || query.isEmpty()) {
            return null;
        }
        if (!openYouTubeSearch(context, query)) {
            return new Result(true, hindi ? "YouTube नहीं खुल पाया।" : "I couldn't open YouTube.");
        }
        // Observe + verify playback in the YouTube app (tap result if needed)
        if (ChikkiAccessibilityService.isEnabled()) {
            ChikkiAccessibilityService.verifyYouTubePlaying(query);
        }
        return new Result(true, hindi
                ? "YouTube पर " + query + " चला रही हूँ।"
                : "Playing " + query + " on YouTube.");
    }

    public static boolean openYouTubeSearch(Context context, String query) {
        try {
            String encoded = Uri.encode(query == null ? "" : query);
            PackageManager packageManager = context.getPackageManager();
            Intent intent = new Intent(Intent.ACTION_VIEW,
                    Uri.parse("https://www.youtube.com/results?search_query=" + encoded));
            intent.setPackage("com.google.android.youtube");
            if (packageManager.resolveActivity(intent, 0) != null) {
                intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                startIntent(context, intent);
                return true;
            }
            // No browser fallback: open the YouTube app itself, else fail
            // (caller speaks "couldn't open YouTube") — native apps only.
            return launchFirstInstalled(context, "com.google.android.youtube");
        } catch (Exception e) {
            return false;
        }
    }

    /**
     * Opens external apps the same way YouTube is opened: a VIEW intent pinned
     * to the app's package when installed, falling back to the browser.
     * Used by the web layer (bridge openTarget) and native voice commands.
     */
    public static boolean openExternalTarget(Context context, String target, String query) {
        String t = target == null ? "" : target.trim().toLowerCase(Locale.ROOT);
        String q = query == null ? "" : query.trim();
        String user = sanitizeUsername(q);
        try {
            switch (t) {
                case "youtube":
                    return openYouTubeSearch(context, q);
                case "whatsapp": {
                    String digits = q.replaceAll("[^0-9]", "");
                    return openWhatsApp(context, digits.length() >= 7 ? digits : "", "");
                }
                case "instagram": {
                    // Native app scheme first (instagram://app opens the app itself,
                    // instagram://user?username=X opens a profile); then the app
                    // itself. No browser fallback — native apps only.
                    String appUrl = user.isEmpty()
                            ? "instagram://app"
                            : "instagram://user?username=" + user;
                    if (viewWithPackagePinned(context, appUrl, "com.instagram.android")) {
                        return true;
                    }
                    return launchFirstInstalled(context, "com.instagram.android");
                }
                case "facebook":
                    return launchOrDeepLink(context,
                            user.isEmpty() ? "https://www.facebook.com/" : "https://www.facebook.com/" + user,
                            "com.facebook.katana", "com.facebook.lite");
                case "telegram":
                    return launchOrDeepLink(context,
                            user.isEmpty() ? "https://telegram.org/" : "https://t.me/" + user,
                            "org.telegram.messenger");
                case "snapchat":
                    return launchOrDeepLink(context,
                            user.isEmpty() ? "https://www.snapchat.com/" : "https://www.snapchat.com/add/" + user,
                            "com.snapchat.android");
                case "twitter":
                case "x":
                    return launchOrDeepLink(context,
                            user.isEmpty() ? "https://x.com/" : "https://x.com/" + user,
                            "com.twitter.android", "com.x.android");
                case "spotify": {
                    if (!q.isEmpty()) {
                        return launchOrDeepLink(context,
                                "https://open.spotify.com/search/" + Uri.encode(q),
                                "com.spotify.music");
                    }
                    return launchFirstInstalled(context, "com.spotify.music");
                }
                case "netflix":
                    return launchFirstInstalled(context, "com.netflix.mediaclient");
                case "gmail":
                    return launchFirstInstalled(context, "com.google.android.gm");
                case "chrome":
                    // Chrome search deep link pinned to the Chrome app (no browser selector)
                    if (!q.isEmpty()) {
                        return launchOrDeepLink(context,
                                "https://www.google.com/search?q=" + Uri.encode(q),
                                "com.android.chrome");
                    }
                    return launchFirstInstalled(context, "com.android.chrome");
                case "instagram_dm":
                    return openInstagramDm(context, q);
                case "maps":
                    return launchOrDeepLink(context,
                            q.isEmpty() ? "https://maps.google.com/" : "https://www.google.com/maps/search/" + Uri.encode(q),
                            "com.google.android.apps.maps");
                case "paytm":
                    return launchFirstInstalled(context, "net.one97.paytm");
                case "phonepe":
                    return launchFirstInstalled(context, "com.phonepe.app");
                case "playstore":
                case "play store":
                    return launchFirstInstalled(context, "com.android.vending");
                case "truecaller":
                    return launchFirstInstalled(context, "com.truecaller");
                default:
                    return false;
            }
        } catch (Exception e) {
            return false;
        }
    }

    /**
     * Opens an Instagram DM via the official ig.me deep link, pinned to the
     * Instagram app (falls back to launching the app itself — never a browser).
     */
    public static boolean openInstagramDm(Context context, String username) {
        String user = sanitizeUsername(username == null ? "" : username);
        if (user.isEmpty()) {
            return launchFirstInstalled(context, "com.instagram.android");
        }
        if (viewWithPackagePinned(context, "https://ig.me/m/" + user, "com.instagram.android")) {
            return true;
        }
        return launchFirstInstalled(context, "com.instagram.android");
    }

    /** Opens WhatsApp (app first, browser fallback) — chat with a number or just the app. */
    public static boolean openWhatsApp(Context context, String phone, String text) {
        return openWhatsAppIn(context, phone, text, false);
    }

    /** WhatsApp open with app preference: clone (Business, com.whatsapp.w4b) first when asked. */
    public static boolean openWhatsAppIn(Context context, String phone, String text, boolean preferClone) {
        try {
            String[] pkgs = preferClone
                    ? new String[]{"com.whatsapp.w4b", "com.whatsapp"}
                    : new String[]{"com.whatsapp", "com.whatsapp.w4b"};
            String digits = phone == null ? "" : phone.replaceAll("[^0-9]", "");
            String encodedText = Uri.encode(text == null ? "" : text);
            if (digits.isEmpty() && encodedText.isEmpty()) {
                // Plain "open WhatsApp": launch the app itself so it always opens.
                // No browser fallback — native apps only.
                return launchFirstInstalled(context, pkgs);
            }
            String url = !digits.isEmpty()
                    ? "https://wa.me/" + digits + (encodedText.isEmpty() ? "" : "?text=" + encodedText)
                    : "https://api.whatsapp.com/send?text=" + encodedText;
            // Deep link pinned to the preferred WhatsApp first; if the app
            // can't handle the link, launch the app itself.
            if (viewWithPackagePinned(context, url, pkgs)) {
                return true;
            }
            if (launchFirstInstalled(context, pkgs)) {
                return true;
            }
            return false; // app not installed: fail (never open a browser instead)
        } catch (Exception e) {
            return false;
        }
    }

    /** Opens any external URL with the system handler (app if installed, else browser/store). */
    public static boolean openUrlExternal(Context context, String url) {
        if (url == null || url.trim().isEmpty()) {
            return false;
        }
        String clean = url.trim();
        if (!clean.startsWith("http://") && !clean.startsWith("https://")) {
            clean = "https://" + clean;
        }
        try {
            Intent intent = new Intent(Intent.ACTION_VIEW, Uri.parse(clean));
            intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            startIntent(context, intent);
            return true;
        } catch (Exception e) {
            return false;
        }
    }

    private static boolean viewWithPackagePinned(Context context, String url, String... packages) {
        try {
            PackageManager packageManager = context.getPackageManager();
            for (String pkg : packages) {
                Intent intent = new Intent(Intent.ACTION_VIEW, Uri.parse(url));
                intent.setPackage(pkg);
                if (packageManager.resolveActivity(intent, 0) != null) {
                    intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                    startIntent(context, intent);
                    return true;
                }
            }
            return false;
        } catch (Exception e) {
            return false;
        }
    }

    /** Launches any installed app by package name (web-layer generic opener). */
    public static boolean openAppByPackage(Context context, String packageName) {
        if (packageName == null || packageName.trim().isEmpty()) {
            return false;
        }
        return launchPackage(context, context.getPackageManager(), packageName.trim()) != null;
    }

    private static boolean viewWithPackageFallback(Context context, String url, String... packages) {
        try {
            PackageManager packageManager = context.getPackageManager();
            for (String pkg : packages) {
                Intent intent = new Intent(Intent.ACTION_VIEW, Uri.parse(url));
                intent.setPackage(pkg);
                if (packageManager.resolveActivity(intent, 0) != null) {
                    intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                    startIntent(context, intent);
                    return true;
                }
            }
            Intent browser = new Intent(Intent.ACTION_VIEW, Uri.parse(url));
            browser.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            startIntent(context, browser);
            return true;
        } catch (Exception e) {
            return false;
        }
    }

    /**
     * Opens a deep link inside the target app when installed (pinned VIEW),
     * otherwise launches the app itself. Never falls back to a browser —
     * returns false when the app is not installed.
     */
    private static boolean launchOrDeepLink(Context context, String url, String... packages) {
        if (viewWithPackagePinned(context, url, packages)) {
            return true;
        }
        return launchFirstInstalled(context, packages);
    }

    private static boolean launchFirstInstalled(Context context, String... packages) {
        PackageManager packageManager = context.getPackageManager();
        for (String pkg : packages) {
            if (launchPackage(context, packageManager, pkg) != null) {
                return true;
            }
        }
        return false;
    }

    private static String sanitizeUsername(String raw) {
        if (raw == null) {
            return "";
        }
        String cleaned = raw.trim().replaceFirst("^@", "").split("\\s+")[0];
        return cleaned.replaceAll("[^A-Za-z0-9._-]", "");
    }

    /**
     * Handles "<app> par <query> dikhao/chalao" style commands for the same
     * external apps as YouTube. Returns null for a plain "open <app>".
     */
    /**
     * "WhatsApp par <number> ko <message> bhejo" — opens the wa.me chat deep
     * link with the message prefilled, then auto-types + taps Send via
     * Accessibility when that service is on. Plain "WhatsApp kholo" falls
     * through to the normal app launcher.
     */
    /**
     * "WhatsApp par <name/number> ko call karo" (voice) / "video call karo":
     * opens the chat first, then taps the Voice/Video call button via
     * Accessibility and verifies the call screen (End call button), so the
     * call actually starts hands-free. Falls back to opening the chat when
     * the Accessibility service is off.
     */
    private static Result handleWhatsAppCall(Context context, String cmd, boolean hindi) {
        boolean waMention = containsAny(cmd, "whatsapp", "व्हाट्सएप", "वाट्सएप", "वॉट्सऐप", "wa.me", "wa me");
        if (!containsAny(cmd, "call karo", "call lagao", "call kar", "video call", "voice call",
                "कॉल करो", "कॉल लगाओ", "वीडियो कॉल")) {
            return null;
        }
        boolean preferClone = cmd.contains("clone") || cmd.contains("business");
        boolean video = containsAny(cmd, "video call", "वीडियो कॉल", "video karo");
        String callLabel = video ? "Video call" : "Voice call";
        String digits = "";
        java.util.regex.Matcher dm = NUMBER_PATTERN.matcher(cmd);
        if (dm.find()) {
            digits = dm.group(1).replaceAll("[^0-9]", "");
        }
        if (digits.length() < 7) {
            digits = extractWaLinkDigits(cmd);
        }
        if (digits.length() >= 7 && !waMention) {
            // Plain number + call without WhatsApp mention = cellular call,
            // handled by the dialer block right after this handler.
            return null;
        }
        if (digits.length() >= 7) {
            boolean ok = openWhatsAppIn(context, digits, "", preferClone);
            if (!ok) {
                return new Result(true, hindi ? "WhatsApp नहीं खुल पाया।" : "I couldn't open WhatsApp.");
            }
            if (ChikkiAccessibilityService.isEnabled()) {
                java.util.List<ChikkiAccessibilityService.TaskStep> plan =
                        new java.util.ArrayList<>();
                plan.add(ChikkiAccessibilityService.TaskStep.clickTextOptional("Not now"));
                plan.add(ChikkiAccessibilityService.TaskStep.clickDescOrText(callLabel));
                plan.add(ChikkiAccessibilityService.TaskStep.verifyDesc("End call"));
                ChikkiAccessibilityService.runTaskPlan(plan, "WhatsApp");
                return new Result(true, hindi
                        ? "WhatsApp par " + digits + " ko " + (video ? "video" : "voice") + " call laga rahi hoon."
                        : "Starting your WhatsApp " + (video ? "video" : "voice") + " call to " + digits + ".");
            }
            return new Result(true, hindi
                    ? "WhatsApp chat खोल दी है — कॉल बटन दबाओ।"
                    : "Chat opened — tap the call button to call.");
        }
        String remainder = extractMessageRemainder(cmd, "");
        if (remainder == null) {
            return null;
        }
        String[] toks = remainder.split("\\s+");
        if (toks.length == 0 || toks[0].length() < 2) {
            return null;
        }
        String name = toks[0];
        if (!ChikkiAccessibilityService.isEnabled()) {
            return accessibilityUnavailable(context, hindi);
        }
        boolean launched = preferClone
                ? launchFirstInstalled(context, "com.whatsapp.w4b", "com.whatsapp")
                : launchFirstInstalled(context, "com.whatsapp", "com.whatsapp.w4b");
        if (!launched) {
            return new Result(true, hindi ? "WhatsApp नहीं खुल पाया।" : "I couldn't open WhatsApp.");
        }
        java.util.List<ChikkiAccessibilityService.TaskStep> plan =
                new java.util.ArrayList<>();
        plan.add(ChikkiAccessibilityService.TaskStep.clickTextOptional("Not now"));
        plan.add(ChikkiAccessibilityService.TaskStep.clickDescOrText("Search"));
        plan.add(ChikkiAccessibilityService.TaskStep.typeFocused(name));
        plan.add(ChikkiAccessibilityService.TaskStep.clickContact(name));
        plan.add(ChikkiAccessibilityService.TaskStep.clickDescOrText(callLabel));
        plan.add(ChikkiAccessibilityService.TaskStep.verifyDesc("End call"));
        ChikkiAccessibilityService.runTaskPlan(plan, "WhatsApp");
        return new Result(true, hindi
                ? "WhatsApp par " + name + " ko " + (video ? "video" : "voice") + " call laga rahi hoon."
                : "Starting your WhatsApp " + (video ? "video" : "voice") + " call to " + name + ".");
    }

    /** Removes wa.me / api.whatsapp.com URL tokens so they don't pollute the spoken message text. */
    private static String stripWaUrls(String cmd) {
        return cmd.replaceAll("(?i)(https?://)?(www\\.)?(wa\\.me|api\\.whatsapp\\.com|whatsapp\\.com)\\S*", " ");
    }

    /** Digits from a wa.me/<number> or api.whatsapp.com/send?phone=<number> link. */
    private static String extractWaLinkDigits(String cmd) {
        java.util.regex.Matcher m1 = java.util.regex.Pattern
                .compile("(?i)wa\\.me/(\\d+)").matcher(cmd);
        if (m1.find()) {
            return m1.group(1);
        }
        java.util.regex.Matcher m2 = java.util.regex.Pattern
                .compile("(?i)[?&]phone=(\\d+)").matcher(cmd);
        if (m2.find()) {
            return m2.group(1);
        }
        return "";
    }

    private static Result handleWhatsAppMessage(Context context, String cmd, boolean hindi) {
        if (!containsAny(cmd, "message", "sms", "bhejo", "send", "संदेश", "मैसेज", "भेजो")) {
            return null;
        }
        // Strip any wa.me link first so its residue never lands in the message;
        // take the number from the link itself when spoken digits are absent.
        boolean preferClone = cmd.contains("clone") || cmd.contains("business");
        String parsedCmd = stripWaUrls(cmd).replaceAll("\\s+", " ").trim();
        String digits = "";
        java.util.regex.Matcher dm = NUMBER_PATTERN.matcher(parsedCmd);
        if (dm.find()) {
            digits = dm.group(1).replaceAll("[^0-9]", "");
        }
        if (digits.length() < 7) {
            digits = extractWaLinkDigits(cmd);
        }
        String message = extractQuoted(parsedCmd);
        if (message == null) {
            message = extractMessageRemainder(parsedCmd, digits);
        }
        // Name-based PAOV plan (no number spoken): search the contact in
        // WhatsApp, open the chat, type, send, verify — via Accessibility.
        if (digits.length() < 7 && message != null && !message.trim().isEmpty()
                && ChikkiAccessibilityService.isEnabled()) {
            String remainder = extractMessageRemainder(parsedCmd, "");
            if (remainder != null) {
                String[] toks = remainder.split("\\s+");
                if (toks.length >= 2) {
                    String contactName = toks[0];
                    String planMessage = extractQuoted(parsedCmd) != null
                            ? extractQuoted(parsedCmd)
                            : remainder.substring(remainder.indexOf(toks[0]) + toks[0].length()).trim();
                    if (contactName.length() >= 2 && planMessage != null && !planMessage.isEmpty()) {
                        boolean launched = preferClone
                                ? launchFirstInstalled(context, "com.whatsapp.w4b", "com.whatsapp")
                                : launchFirstInstalled(context, "com.whatsapp", "com.whatsapp.w4b");
                        if (launched) {
                            java.util.List<ChikkiAccessibilityService.TaskStep> plan =
                                    new java.util.ArrayList<>();
                            plan.add(ChikkiAccessibilityService.TaskStep.clickTextOptional("Not now"));
                            plan.add(ChikkiAccessibilityService.TaskStep.clickDescOrText("Search"));
                            plan.add(ChikkiAccessibilityService.TaskStep.typeFocused(contactName));
                            plan.add(ChikkiAccessibilityService.TaskStep.clickContact(contactName));
                            plan.add(ChikkiAccessibilityService.TaskStep.typeFocused(planMessage));
                            plan.add(ChikkiAccessibilityService.TaskStep.clickSend());
                            plan.add(ChikkiAccessibilityService.TaskStep.verifyGone(planMessage));
                            ChikkiAccessibilityService.runTaskPlan(plan, "WhatsApp");
                            return new Result(true, hindi
                                    ? "WhatsApp par " + contactName + " ko message bhej rahi hoon।"
                                    : "Sending your WhatsApp message to " + contactName + ".");
                        }
                    }
                }
            }
        }
        if (digits.length() < 7 && (message == null || message.trim().isEmpty())) {
            return null;
        }
        boolean ok = openWhatsAppIn(context, digits.length() >= 7 ? digits : "",
                message == null ? "" : message.trim(), preferClone);
        if (!ok) {
            return new Result(true, hindi ? "WhatsApp नहीं खुल पाया।" : "I couldn't open WhatsApp.");
        }
        if (message != null && !message.trim().isEmpty()) {
            if (!ChikkiAccessibilityService.isEnabled()) {
                return new Result(true, hindi
                        ? "WhatsApp chat खोल दी है। अंदर message भेजने के लिए Accessibility ON करो — फोन की Settings में Chikki Accessibility चालू कर दो।"
                        : "Opened the WhatsApp chat. Turn ON Accessibility for Chikki in your phone Settings so I can type and send inside the chat.");
            }
            // Inside the chat now: type + Send + verify the input cleared
            // (PAOV plan with retries; first-run dialogs dismissed first).
            java.util.List<ChikkiAccessibilityService.TaskStep> plan =
                    new java.util.ArrayList<>();
            plan.add(ChikkiAccessibilityService.TaskStep.clickTextOptional("Not now"));
            plan.add(ChikkiAccessibilityService.TaskStep.typeFocused(message.trim()));
            plan.add(ChikkiAccessibilityService.TaskStep.clickSend());
            plan.add(ChikkiAccessibilityService.TaskStep.verifyGone(message.trim()));
            ChikkiAccessibilityService.runTaskPlan(plan, "WhatsApp");
            return new Result(true, hindi ? "WhatsApp message भेज रही हूँ।" : "Sending your WhatsApp message.");
        }
        return new Result(true, hindi ? "WhatsApp chat खोल दी है।" : "WhatsApp chat opened.");
    }

    /**
     * "Instagram par <username> ko message karo <text>" — opens the ig.me DM
     * deep link, then auto-types + taps Send via Accessibility when available.
     */
    private static Result handleInstagramMessage(Context context, String cmd, boolean hindi) {
        if (!containsAny(cmd, "instagram", "इंस्टाग्राम")
                || !containsAny(cmd, "message", "dm", "chat", "संदेश", "मैसेज")) {
            return null;
        }
        String cleaned = extractTargetQuery(cmd, new String[]{"instagram", "इंस्टाग्राम"});
        String withoutDmWords = cleaned
                .replaceAll("(?i)\\b(message|dm|chat|ko|karo|bhejo|send)\\b", " ")
                .replaceAll("\\s+", " ")
                .trim();
        if (withoutDmWords.isEmpty()) {
            return null; // plain DM open handled by handleExternalTargets below
        }
        String[] parts = withoutDmWords.split("\\s+");
        String username = sanitizeUsername(parts[0]);
        if (username.isEmpty()) {
            return null;
        }
        String message = extractQuoted(cmd);
        if (message == null && parts.length > 1) {
            StringBuilder sb = new StringBuilder();
            for (int i = 1; i < parts.length; i++) {
                if (sb.length() > 0) {
                    sb.append(' ');
                }
                sb.append(parts[i]);
            }
            message = sb.toString().trim();
        }
        // Full DM flow via Accessibility when a message is included:
        // Instagram app -> Direct -> Search -> open chat -> type -> Send -> verify.
        if (message != null && !message.trim().isEmpty()
                && ChikkiAccessibilityService.isEnabled()) {
            boolean launched = launchFirstInstalled(context, "com.instagram.android");
            if (launched) {
                java.util.List<ChikkiAccessibilityService.TaskStep> plan =
                        new java.util.ArrayList<>();
                plan.add(ChikkiAccessibilityService.TaskStep.clickDescOrText("Direct"));
                plan.add(ChikkiAccessibilityService.TaskStep.clickDescOrText("Search"));
                plan.add(ChikkiAccessibilityService.TaskStep.typeFocused(username));
                plan.add(ChikkiAccessibilityService.TaskStep.clickContact(username));
                plan.add(ChikkiAccessibilityService.TaskStep.typeFocused(message.trim()));
                plan.add(ChikkiAccessibilityService.TaskStep.clickSend());
                plan.add(ChikkiAccessibilityService.TaskStep.verifyGone(message.trim()));
                ChikkiAccessibilityService.runTaskPlan(plan, "Instagram");
                return new Result(true, hindi
                        ? "Instagram पर " + username + " को मैसेज भेज रही हूँ।"
                        : "Sending your Instagram message to " + username + ".");
            }
        }
        if (!openInstagramDm(context, username)) {
            return new Result(true, hindi ? "Instagram नहीं खुल पाया।" : "I couldn't open Instagram.");
        }
        if (message != null && !message.trim().isEmpty()
                && ChikkiAccessibilityService.isEnabled()) {
            ChikkiAccessibilityService.typeAndSendMessage(message.trim());
        }
        return new Result(true, hindi
                ? "Instagram पर " + username + " को मैसेज भेज रही हूँ।"
                : "Sending your Instagram message to " + username + ".");
    }

    private static String extractMessageRemainder(String cmd, String digits) {
        String cleaned = digits.isEmpty() ? cmd : cmd.replaceAll("[0-9+()\\-\\s]{7,}", " ");
        // Word-based stop-word removal (never substring): "clone me jake",
        // "sms bhejo" etc. must not leak into the contact name or message,
        // and contact names containing filler substrings stay intact.
        String[] stopWords = {"whatsapp", "व्हाट्सएप", "वाट्सएप", "वॉट्सऐप", "message", "मैसेज",
                "संदेश", "sms", "bhejo", "भेजो", "bhej", "send", "karo", "kar", "ko", "par", "pe",
                "me", "jake", "jaake", "jakar", "jaakar", "andar", "inside", "clone", "business",
                "open", "kholo", "karke", "bhejna", "do", "dena", "text",
                "call", "lagao", "video", "voice", "कॉल", "लगाओ", "phone"};
        java.util.Set<String> stop = new java.util.HashSet<>(java.util.Arrays.asList(stopWords));
        StringBuilder sb = new StringBuilder();
        for (String tok : cleaned.split("\\s+")) {
            if (tok.isEmpty() || stop.contains(tok.toLowerCase(java.util.Locale.ROOT))) {
                continue;
            }
            if (sb.length() > 0) {
                sb.append(' ');
            }
            sb.append(tok);
        }
        String out = sb.toString().trim();
        return out.isEmpty() ? null : out;
    }

    private static Result handleExternalTargets(Context context, String cmd, boolean hindi) {
        String[][] targets = {
                {"instagram|इंस्टाग्राम", "instagram", "Instagram"},
                {"whatsapp|व्हाट्सएप|वाट्सएप|वॉट्सऐप", "whatsapp", "WhatsApp"},
                {"facebook|फेसबुक", "facebook", "Facebook"},
                {"telegram|टेलीग्राम", "telegram", "Telegram"},
                {"snapchat|स्नैपचैट", "snapchat", "Snapchat"},
                {"spotify|स्पॉटिफाई", "spotify", "Spotify"},
                {"netflix|नेटफ्लिक्स", "netflix", "Netflix"},
        };
        for (String[] entry : targets) {
            String[] keywords = entry[0].split("\\|");
            if (indexOfAny(cmd, keywords) < 0) {
                continue;
            }
            boolean wantsAction = containsAny(cmd,
                    "play", "chalao", "चलाओ", "sunao", "सुनाओ", "search", "सर्च",
                    "dikhao", "दिखाओ", "khol", "खोल", "open");
            if (!wantsAction) {
                return null;
            }
            String query = extractTargetQuery(cmd, keywords);
            String target = entry[1];
            String label = entry[2];
            // Instagram DM intent: "Instagram par <user> ko message karo"
            if ("instagram".equals(target)
                    && containsAny(cmd, "message", "dm", "chat", "संदेश", "मैसेज")) {
                String cleaned = query
                        .replaceAll("(?i)\\b(message|dm|chat|ko|karo|message karo)\\b", " ")
                        .replaceAll("\\s+", " ")
                        .trim();
                String username = cleaned.isEmpty() ? "" : cleaned.split("\\s+")[0];
                if (!openInstagramDm(context, username)) {
                    return new Result(true, hindi ? label + " नहीं खुल पाया।" : "I couldn't open " + label + ".");
                }
                return new Result(true, hindi
                        ? label + " पर " + (username.isEmpty() ? "मैसेज" : username + " को मैसेज") + " खोल रही हूँ।"
                        : "Opening Instagram DM" + (username.isEmpty() ? "." : " with " + username + "."));
            }
            // Instagram Reels: open the app, then tap the Reels tab
            if ("instagram".equals(target) && containsAny(cmd, "reels", "रील्स", "रील")) {
                boolean ok = openExternalTarget(context, "instagram", "");
                if (ok && ChikkiAccessibilityService.isEnabled()) {
                    java.util.List<ChikkiAccessibilityService.TaskStep> plan =
                            new java.util.ArrayList<>();
                    plan.add(ChikkiAccessibilityService.TaskStep.clickDescOrText("Reels"));
                    ChikkiAccessibilityService.runTaskPlan(plan, "Instagram");
                }
                return new Result(true, hindi
                        ? "Instagram Reels चला रही हूँ।"
                        : "Playing Instagram Reels.");
            }
            if (query.isEmpty()) {
                return null; // plain "open <app>" is handled by the app launcher below
            }
            if (!openExternalTarget(context, target, query)) {
                return new Result(true, hindi ? label + " नहीं खुल पाया।" : "I couldn't open " + label + ".");
            }
            return new Result(true, hindi
                    ? label + " पर " + query + " खोल रही हूँ।"
                    : "Opening " + query + " in " + label + ".");
        }
        return null;
    }

    private static String extractTargetQuery(String cmd, String[] keywords) {
        String query = cmd;
        for (String keyword : keywords) {
            query = query.replace(keyword, " ");
        }
        String[] noise = {
                "par", "pe", "on", "open", "kholo", "khol", "खोलो", "खोल",
                "play", "chalao", "chala", "चलाओ", "चला", "sunao", "suna", "सुनाओ",
                "search", "karo", "kar do", "dikhao", "दिखाओ", "please", "app",
        };
        for (String token : noise) {
            query = query.replace(token, " ");
        }
        return query.replaceAll("\\s+", " ").trim();
    }

    private static String extractYouTubeQuery(String cmd) {
        String query = cmd;
        String[] noise = {
                "you tube", "youtube", "यूट्यूब", "par", "pe", "on", "open", "kholo", "khol",
                "खोलो", "खोल", "play", "chalao", "chala", "चलाओ", "चला", "sunao", "suna",
                "सुनाओ", "video", "वीडियो", "gaana", "gana", "गाना", "song", "search",
                "karo", "kar do", "dikhao", "दिखाओ", "please",
        };
        for (String token : noise) {
            query = query.replace(token, " ");
        }
        return query.replaceAll("\s+", " ").trim();
    }

    /**
     * Resolves and launches an application. Returns null when the command is not
     * an app-launch command at all, so it can be forwarded to the AI.
     */
    private static Result accessibilityUnavailable(Context context, boolean hindi) {
        open(context, new Intent(Settings.ACTION_ACCESSIBILITY_SETTINGS));
        return new Result(true, hindi
                ? "इसके लिए Accessibility सेवा चालू करें, फिर दोबारा बोलें। सेटिंग्स खोल रही हूँ।"
                : "Please enable the accessibility service, then try again. Opening settings.");
    }

    /**
     * Quick-settings toggles (Wi-Fi/Bluetooth/Airplane/Data) with an explicit
     * on/off intent, executed by tapping the real QS tile via Accessibility.
     */
    private static Result handleQuickToggle(Context context, String cmd, boolean hindi) {
        String kind = null;
        String label = "";
        if (containsAny(cmd, "wifi", "wi-fi", "वाईफाई", "वाई-फाई", "वाई फाई")) {
            kind = "wifi";
            label = "Wi-Fi";
        } else if (containsAny(cmd, "bluetooth", "ब्लूटूथ")) {
            kind = "bluetooth";
            label = "Bluetooth";
        } else if (containsAny(cmd, "airplane mode", "flight mode", "हवाई जहाज मोड", "प्लेन मोड")) {
            kind = "airplane";
            label = "Airplane mode";
        } else if (containsAny(cmd, "mobile data", "मोबाइल डेटा")) {
            kind = "data";
            label = "Mobile data";
        }
        if (kind == null) {
            return null;
        }
        Boolean turnOn = null;
        if (containsAny(cmd, "band karo", "बंद करो", "off karo", "off kar", "बन्द करो")) {
            turnOn = Boolean.FALSE;
        } else if (containsAny(cmd, "on karo", "चालू करो", "चालू", "on kar", "enable", "chaloo")) {
            turnOn = Boolean.TRUE;
        }
        if (turnOn == null) {
            return null; // no on/off intent: settings-page branches below handle it
        }
        if (!ChikkiAccessibilityService.isEnabled()) {
            return accessibilityUnavailable(context, hindi);
        }
        ChikkiAccessibilityService.toggleQuickSetting(kind, turnOn);
        return new Result(true, hindi
                ? label + (turnOn ? " चालू कर रही हूँ।" : " बंद कर रही हूँ।")
                : (turnOn ? "Turning on " : "Turning off ") + label + ".");
    }

    /**
     * Full device control via Accessibility: tap visible elements by text,
     * scroll the screen, type into the focused field, dark-mode, close apps.
     */
    private static Result handleAccessibilityControl(Context context, String cmd, boolean hindi) {
        // Dark mode: open Display settings, then tap the Dark theme row
        if (containsAny(cmd, "dark mode", "डार्क मोड", "dark theme")) {
            if (!ChikkiAccessibilityService.isEnabled()) {
                return accessibilityUnavailable(context, hindi);
            }
            open(context, new Intent(Settings.ACTION_DISPLAY_SETTINGS));
            ChikkiAccessibilityService.clickByTextDelayed("dark", 300);
            return new Result(true, hindi
                    ? "डार्क मोड सेटिंग्स खोल रही हूँ।"
                    : "Opening dark theme settings.");
        }

        // Like the current post / reel / video (any open app)
        if (containsAny(cmd, "like karo", "like kar", "लाइक करो", "like dabao")) {
            if (!ChikkiAccessibilityService.isEnabled()) {
                return accessibilityUnavailable(context, hindi);
            }
            java.util.List<ChikkiAccessibilityService.TaskStep> plan = new java.util.ArrayList<>();
            plan.add(ChikkiAccessibilityService.TaskStep.clickDescOrText("Like"));
            ChikkiAccessibilityService.runTaskPlan(plan, "App");
            return new Result(true, hindi ? "Like कर रही हूँ।" : "Liking it now.");
        }

        // Search inside the current app: tap its Search box and type the query
        if (containsAny(cmd, "search karo", "search kar", "खोजो", "ढूंढो")) {
            String searchText = extractQuoted(cmd);
            if (searchText == null) {
                searchText = extractAfterSearchKeyword(cmd);
            }
            if (searchText != null && !searchText.trim().isEmpty()) {
                if (!ChikkiAccessibilityService.isEnabled()) {
                    return accessibilityUnavailable(context, hindi);
                }
                java.util.List<ChikkiAccessibilityService.TaskStep> plan = new java.util.ArrayList<>();
                plan.add(ChikkiAccessibilityService.TaskStep.clickDescOrText("Search"));
                plan.add(ChikkiAccessibilityService.TaskStep.typeFocused(searchText.trim()));
                ChikkiAccessibilityService.runTaskPlan(plan, "App");
                return new Result(true, hindi
                        ? "Search कर रही हूँ: " + searchText.trim()
                        : "Searching for " + searchText.trim() + ".");
            }
        }

        // Scroll the current screen
        if (containsAny(cmd, "scroll", "स्क्रॉल")) {
            boolean up = containsAny(cmd, "upar", "ऊपर", "upward");
            if (!ChikkiAccessibilityService.isEnabled()) {
                return accessibilityUnavailable(context, hindi);
            }
            boolean ok = ChikkiAccessibilityService.scrollScreen(!up);
            return new Result(true, ok
                    ? (hindi ? "स्क्रॉल कर रही हूँ।" : "Scrolling.")
                    : (hindi ? "स्क्रॉल नहीं हो पाया।" : "Couldn't scroll."));
        }

        // Type text into the focused field: "... likho" / "type karo ..."
        if (containsAny(cmd, "likho", "likh do", "type karo", "type kar", "टाइप करो", "लिखो")) {
            String toType = extractQuoted(cmd);
            if (toType == null) {
                toType = extractAfterTypeKeyword(cmd);
            }
            if (toType != null && !toType.trim().isEmpty()) {
                if (!ChikkiAccessibilityService.isEnabled()) {
                    return accessibilityUnavailable(context, hindi);
                }
                boolean ok = ChikkiAccessibilityService.setTextOnFocused(toType.trim());
                return new Result(true, ok
                        ? (hindi ? "लिख रही हूँ।" : "Typing it now.")
                        : (hindi ? "किसी टेक्स्ट बॉक्स पर पहले टैप करो, फिर बोलो।"
                                : "Tap a text box first, then ask me to type."));
            }
        }

        // Tap / click a visible element by its text
        if (containsAny(cmd, "dabao", "दबाओ", "tap karo", "tap kar", "click karo", "click kar", "par tap")) {
            String target = extractQuoted(cmd);
            if (target == null) {
                target = extractTapTarget(cmd);
            }
            if (target != null && !target.trim().isEmpty()) {
                if (!ChikkiAccessibilityService.isEnabled()) {
                    return accessibilityUnavailable(context, hindi);
                }
                boolean ok = ChikkiAccessibilityService.clickByText(target.trim());
                return new Result(true, ok
                        ? (hindi ? target + " दबा रही हूँ।" : "Tapping " + target + ".")
                        : (hindi ? target + " स्क्रीन पर नहीं मिला।" : target + " not found on screen."));
            }
        }

        // Close an app: open its App info page (Force Stop is tapped there)
        if (containsAny(cmd, "band karo", "बंद करो", "close karo", "kill karo")
                && !containsAny(cmd, "dark mode")) {
            String pkg = resolveAliasPackage(context, cmd);
            if (pkg != null) {
                open(context, new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS,
                        Uri.parse("package:" + pkg)));
                return new Result(true, hindi
                        ? "ऐप की सेटिंग्स खोल रही हूँ, वहाँ Force Stop दबा दें।"
                        : "Opening app settings — tap Force Stop there to close it.");
            }
        }
        return null;
    }

    private static String extractQuoted(String cmd) {
        java.util.regex.Matcher m = Pattern.compile("[\"'\\u201C]([^\"'\\u201D]+)[\"'\\u201D]").matcher(cmd);
        return m.find() ? m.group(1) : null;
    }

    private static String extractAfterSearchKeyword(String cmd) {
        String[] keys = {"search karo", "search kar", "search", "खोजो", "ढूंढो", "खोज"};
        String lower = cmd.toLowerCase(Locale.ROOT);
        int best = -1;
        int bestLen = 0;
        for (String k : keys) {
            int idx = lower.indexOf(k);
            if (idx >= 0 && idx > best) {
                best = idx;
                bestLen = k.length();
            }
        }
        if (best < 0) {
            return null;
        }
        return cmd.substring(best + bestLen).replaceAll("^\\s*[:\\-]?\\s*", "").trim();
    }

    private static String extractAfterTypeKeyword(String cmd) {
        String[] keys = {"type karo", "type kar", "likho", "likh do", "टाइप करो", "लिखो"};
        String lower = cmd.toLowerCase(Locale.ROOT);
        int best = -1;
        int bestLen = 0;
        for (String k : keys) {
            int idx = lower.indexOf(k);
            if (idx >= 0 && idx > best) {
                best = idx;
                bestLen = k.length();
            }
        }
        if (best < 0) {
            return null;
        }
        return cmd.substring(best + bestLen).replaceAll("^\\s*[:\\-]?\\s*", "").trim();
    }

    private static String extractTapTarget(String cmd) {
        String[] noise = {"screen par", "screen pe", "par tap karo", "pe tap karo", "tap karo", "tap kar",
                "click karo", "click kar", "dabao", "दबाओ", "स्क्रीन पर", "पर टैप करो", "टैप करो", "please", "zara"};
        String out = cmd;
        for (String token : noise) {
            out = out.replace(token, " ");
        }
        out = out.replaceAll("\\s+", " ").trim();
        if (out.isEmpty() || out.split("\\s+").length > 6) {
            return null;
        }
        return out;
    }

    private static String resolveAliasPackage(Context context, String cmd) {
        PackageManager packageManager = context.getPackageManager();
        for (String[] entry : APP_ALIASES) {
            String[] keywords = entry[0].split("\\|");
            if (indexOfAny(cmd, keywords) < 0) {
                continue;
            }
            for (int i = 1; i < entry.length; i++) {
                try {
                    packageManager.getPackageInfo(entry[i], 0);
                    return entry[i];
                } catch (Exception ignored) {
                    // Try the next candidate package
                }
            }
            return null;
        }
        return null;
    }

    private static Result openApp(Context context, String cmd, boolean hindi) {
        // App launching ONLY on a clear open/launch command ("open Instagram",
        // "WhatsApp kholo", "Spotify chalao"). Plain questions must reach the
        // AI chat instead of the launcher ("...andar kya dala hai?" etc.).
        if (indexOfAny(cmd, OPEN_VERBS) < 0) {
            return null;
        }
        PackageManager packageManager = context.getPackageManager();

        // Camera is an action, not a launcher activity on many devices
        if (containsAny(cmd, "camera", "कैमरा")) {
            Intent capture = new Intent(MediaStore.ACTION_IMAGE_CAPTURE);
            if (capture.resolveActivity(packageManager) != null) {
                open(context, capture);
                return new Result(true, hindi ? "कैमरा खोल रही हूँ।" : "Opening the camera.");
            }
        }

        // Generic app categories (gallery, play store, music app, ...)
        for (String[] categoryEntry : APP_CATEGORIES) {
            String[] keywords = categoryEntry[0].split("\\|");
            if (indexOfAny(cmd, keywords) < 0) {
                continue;
            }
            String category = categoryEntry[1];
            String label = launchCategory(context, packageManager, category);
            if (label != null) {
                return new Result(true, spokenOpen(hindi, label));
            }
            return new Result(true, hindi ? "इस तरह का कोई ऐप इंस्टॉल नहीं है।" : "No app of that kind is installed.");
        }

        // Known package aliases
        boolean aliasMatched = false;
        for (String[] aliasEntry : APP_ALIASES) {
            String[] keywords = aliasEntry[0].split("\\|");
            if (indexOfAny(cmd, keywords) < 0) {
                continue;
            }
            aliasMatched = true;
            for (int i = 1; i < aliasEntry.length; i++) {
                String label = launchPackage(context, packageManager, aliasEntry[i]);
                if (label != null) {
                    return new Result(true, spokenOpen(hindi, label));
                }
            }
        }
        if (aliasMatched) {
            return new Result(true, hindi ? "वह ऐप इंस्टॉल नहीं है।" : "That app is not installed.");
        }

        // Dynamic match against every installed launchable app
        String appPart = cleanAppName(cmd);
        Intent mainIntent = new Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_LAUNCHER);
        List<ResolveInfo> apps = packageManager.queryIntentActivities(mainIntent, 0);
        String bestPackage = null;
        int bestScore = 0;
        for (ResolveInfo info : apps) {
            if (info.activityInfo == null) {
                continue;
            }
            String label = info.loadLabel(packageManager).toString().toLowerCase(Locale.ROOT).trim();
            if (label.isEmpty()) {
                continue;
            }
            int score = 0;
            if (!appPart.isEmpty() && appPart.contains(label)) {
                score = label.length() * 2;
            } else if (appPart.length() >= 3 && label.contains(appPart)) {
                score = appPart.length();
            }
            if (score > bestScore) {
                bestScore = score;
                bestPackage = info.activityInfo.packageName;
            }
        }
        if (bestPackage != null) {
            String label = launchPackage(context, packageManager, bestPackage);
            if (label != null) {
                return new Result(true, spokenOpen(hindi, label));
            }
        }

        boolean looksLikeOpenCommand = indexOfAny(cmd, OPEN_VERBS) >= 0;
        if (looksLikeOpenCommand && !appPart.isEmpty()) {
            return new Result(true, hindi ? "मुझे वह ऐप नहीं मिला।" : "I couldn't find that app.");
        }
        return null;
    }

    private static int indexOfAny(String haystack, String[] needles) {
        int best = -1;
        for (String needle : needles) {
            int index = haystack.indexOf(needle);
            if (index >= 0 && (best < 0 || index < best)) {
                best = index;
            }
        }
        return best;
    }

    private static String cleanAppName(String cmd) {
        String appPart = cmd;
        // Word-boundary removal: "open the YouTube" -> "youtube", without
        // damaging app names that contain the same letters.
        for (String verb : OPEN_VERBS) {
            appPart = appPart.replaceAll(
                    "(?<![\\p{L}])" + Pattern.quote(verb) + "(?![\\p{L}])", " ");
        }
        appPart = appPart.replaceAll(
                "(?<![\\p{L}])(the|a|an|app|application|please|plz|zara|mera|meri|mere|my|karo|kar do|kar de)(?![\\p{L}])",
                " ");
        return SPACE_PATTERN.matcher(appPart).replaceAll(" ").trim();
    }

    private static String spokenOpen(boolean hindi, String label) {
        return hindi ? label + " खोल रही हूँ।" : "Opening " + label + ".";
    }

    private static String launchPackage(Context context, PackageManager packageManager, String packageName) {
        try {
            Intent launch = packageManager.getLaunchIntentForPackage(packageName);
            if (launch == null) {
                return null;
            }
            open(context, launch);
            return appLabel(packageManager, packageName);
        } catch (Exception e) {
            return null;
        }
    }

    private static String launchCategory(Context context, PackageManager packageManager, String category) {
        try {
            Intent intent = new Intent(Intent.ACTION_MAIN).addCategory(category);
            List<ResolveInfo> activities = packageManager.queryIntentActivities(intent, 0);
            if (activities == null || activities.isEmpty() || activities.get(0).activityInfo == null) {
                return null;
            }
            ResolveInfo info = activities.get(0);
            Intent launch = new Intent(Intent.ACTION_MAIN)
                    .addCategory(Intent.CATEGORY_DEFAULT)
                    .setClassName(info.activityInfo.packageName, info.activityInfo.name);
            open(context, launch);
            return info.loadLabel(packageManager).toString();
        } catch (Exception e) {
            return null;
        }
    }

    private static String appLabel(PackageManager packageManager, String packageName) {
        try {
            return packageManager.getApplicationLabel(
                    packageManager.getApplicationInfo(packageName, 0)).toString();
        } catch (Exception e) {
            return "App";
        }
    }
}
