package com.arvind.chikkiai;

import android.Manifest;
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
 * Native command router: handles device actions and app launching locally,
 * before a query is forwarded to the AI layer.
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

    private static final String[][] APP_ALIASES = {
            {"whatsapp", "com.whatsapp"},
            {"व्हाट्सएप", "com.whatsapp"},
            {"वाट्सएप", "com.whatsapp"},
            {"वॉट्सऐप", "com.whatsapp"},
            {"youtube", "com.google.android.youtube"},
            {"यूट्यूब", "com.google.android.youtube"},
            {"free fire", "com.dts.freefireth"},
            {"फ्री फायर", "com.dts.freefireth"},
            {"instagram", "com.instagram.android"},
            {"इंस्टाग्राम", "com.instagram.android"},
            {"facebook", "com.facebook.katana"},
            {"फेसबुक", "com.facebook.katana"},
            {"chrome", "com.android.chrome"},
            {"क्रोम", "com.android.chrome"},
            {"gmail", "com.google.android.gm"},
            {"जीमेल", "com.google.android.gm"},
            {"maps", "com.google.android.apps.maps"},
            {"मैप", "com.google.android.apps.maps"},
            {"नक्शा", "com.google.android.apps.maps"},
            {"telegram", "org.telegram.messenger"},
            {"टेलीग्राम", "org.telegram.messenger"},
            {"spotify", "com.spotify.music"},
            {"स्पॉटिफाई", "com.spotify.music"},
            {"paytm", "net.one97.paytm"},
            {"पेटीएम", "net.one97.paytm"},
            {"phonepe", "com.phonepe.app"},
            {"फोनपे", "com.phonepe.app"},
    };

    private static final String[] APP_VERBS = {
            "खोलो", "खोल", "चलाओ", "चला दो", "चला", "ओपन", "शुरू",
            "kholo", "khol do", "khol", "chalao", "chala do", "chala", "open", "start", "launch",
    };

    private static boolean torchOn = false;

    private CommandRouter() {
    }

    public static Result route(Context context, String rawCommand) {
        if (rawCommand == null || rawCommand.trim().isEmpty()) {
            return new Result(false, null);
        }
        String cmd = rawCommand.toLowerCase(Locale.ROOT).trim();

        if (containsAny(cmd, "flashlight", "torch", "टॉर्च", "टार्च")) {
            boolean on = toggleTorch(context);
            return new Result(true, on ? "टॉर्च ऑन कर दी।" : "टॉर्च ऑफ कर दी।");
        }
        if (containsAny(cmd, "wifi", "wi-fi", "वाईफाई", "वाई-फाई", "वाई फाई")) {
            open(context, new Intent(Settings.ACTION_WIFI_SETTINGS));
            return new Result(true, "वाई-फाई सेटिंग्स खोल रही हूँ।");
        }
        if (containsAny(cmd, "bluetooth", "ब्लूटूथ")) {
            open(context, new Intent(Settings.ACTION_BLUETOOTH_SETTINGS));
            return new Result(true, "ब्लूटूथ सेटिंग्स खोल रही हूँ।");
        }
        if (containsAny(cmd, "volume", "आवाज़", "आवाज", "वॉल्यूम", "म्यूट", "mute")) {
            return changeVolume(context, cmd);
        }
        if (containsAny(cmd, "alarm", "अलार्म")) {
            return setAlarm(context, cmd);
        }
        if (containsAny(cmd, "कॉल", "call ", "dial", "फोन कर", "phone कर")) {
            return call(context, cmd);
        }

        String appResult = openApp(context, cmd);
        if (appResult != null) {
            return new Result(true, appResult);
        }
        return new Result(false, null);
    }

    private static boolean containsAny(String haystack, String... needles) {
        for (String needle : needles) {
            if (haystack.contains(needle)) {
                return true;
            }
        }
        return false;
    }

    private static void open(Context context, Intent intent) {
        intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        try {
            context.startActivity(intent);
        } catch (Exception ignored) {
            // No activity available for this intent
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

    private static Result changeVolume(Context context, String cmd) {
        AudioManager audioManager = (AudioManager) context.getSystemService(Context.AUDIO_SERVICE);
        if (audioManager == null) {
            return new Result(true, "वॉल्यूम कंट्रोल उपलब्ध नहीं है।");
        }
        if (containsAny(cmd, "mute", "म्यूट", "silent", "साइलेंट")) {
            audioManager.setStreamVolume(AudioManager.STREAM_MUSIC, 0, AudioManager.FLAG_SHOW_UI);
            return new Result(true, "आवाज़ म्यूट कर दी।");
        }
        if (containsAny(cmd, "up", "बढ़ा", "बढा", "badha", "increase", "तेज़", "तेज")) {
            audioManager.adjustStreamVolume(AudioManager.STREAM_MUSIC, AudioManager.ADJUST_RAISE, AudioManager.FLAG_SHOW_UI);
            return new Result(true, "आवाज़ बढ़ा दी।");
        }
        audioManager.adjustStreamVolume(AudioManager.STREAM_MUSIC, AudioManager.ADJUST_LOWER, AudioManager.FLAG_SHOW_UI);
        return new Result(true, "आवाज़ कम कर दी।");
    }

    private static Result setAlarm(Context context, String cmd) {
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
        return new Result(true, String.format(Locale.getDefault(), "अलार्म %02d:%02d पर सेट कर दिया।", hour, minute));
    }

    private static Result call(Context context, String cmd) {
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
            return new Result(true, "कॉल लगा रही हूँ।");
        }
        open(context, new Intent(Intent.ACTION_DIAL));
        return new Result(true, "डायलर खोल रही हूँ। जिसे कॉल करना है उसे चुनें।");
    }

    private static String openApp(Context context, String cmd) {
        PackageManager packageManager = context.getPackageManager();

        if (containsAny(cmd, "settings", "सेटिंग", "सेटिंग्स")) {
            open(context, new Intent(Settings.ACTION_SETTINGS));
            return "सेटिंग्स खोल रही हूँ।";
        }
        if (containsAny(cmd, "camera", "कैमरा")) {
            Intent capture = new Intent(MediaStore.ACTION_IMAGE_CAPTURE);
            if (capture.resolveActivity(packageManager) != null) {
                open(context, capture);
                return "कैमरा खोल रही हूँ।";
            }
        }

        String appPart = cmd;
        for (String verb : APP_VERBS) {
            appPart = appPart.replace(verb, " ");
        }
        appPart = appPart.replaceAll("\\s+", " ").trim();

        for (String[] alias : APP_ALIASES) {
            if (cmd.contains(alias[0])) {
                if (launchPackage(context, packageManager, alias[1])) {
                    return "ऐप खोल रही हूँ।";
                }
            }
        }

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
                score = label.length();
            } else if (appPart.length() >= 3 && label.contains(appPart)) {
                score = appPart.length();
            }
            if (score > bestScore) {
                bestScore = score;
                bestPackage = info.activityInfo.packageName;
            }
        }

        if (bestPackage != null && launchPackage(context, packageManager, bestPackage)) {
            return "ऐप खोल रही हूँ।";
        }
        return null;
    }

    private static boolean launchPackage(Context context, PackageManager packageManager, String packageName) {
        Intent launch = packageManager.getLaunchIntentForPackage(packageName);
        if (launch == null) {
            return false;
        }
        open(context, launch);
        return true;
    }
}
