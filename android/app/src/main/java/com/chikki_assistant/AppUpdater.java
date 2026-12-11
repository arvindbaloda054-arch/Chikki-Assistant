package com.chikki_assistant;

import android.app.Activity;
import android.app.AlertDialog;
import android.app.DownloadManager;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.content.SharedPreferences;
import android.content.pm.PackageInfo;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Build;
import android.os.Environment;
import android.os.Handler;
import android.os.Looper;
import android.provider.Settings;
import android.widget.Toast;

import androidx.core.content.ContextCompat;
import androidx.core.content.FileProvider;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.BufferedReader;
import java.io.File;
import java.io.InputStreamReader;
import java.net.HttpURLConnection;
import java.net.URL;
import java.util.Locale;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/**
 * Checks GitHub Releases for a newer build, downloads the APK and hands it to
 * the Android package installer.
 */
public final class AppUpdater {

    private static final String PREFS_NAME = "chikki_updater";
    private static final String KEY_LAST_INSTALLED = "last_installed_release";
    private static final String APK_FILE_NAME = "chikki-update.apk";

    private static final ExecutorService EXECUTOR = Executors.newSingleThreadExecutor();
    private static final Handler MAIN_HANDLER = new Handler(Looper.getMainLooper());

    private static long downloadId = -1L;
    private static BroadcastReceiver downloadReceiver;

    private AppUpdater() {
    }

    public static void checkForUpdates(Activity activity) {
        checkForUpdates(activity, false);
    }

    public static void checkForUpdates(Activity activity, boolean manual) {
        EXECUTOR.execute(() -> {
            try {
                ReleaseInfo release = fetchLatestRelease();
                if (release == null || release.apkUrl == null) {
                    if (manual) {
                        MAIN_HANDLER.post(() -> Toast.makeText(activity,
                                "Update check failed. GitHub release nahi mila.", Toast.LENGTH_LONG).show());
                    }
                    return;
                }
                // Always compare against the actually installed build tag so a
                // previously failed install can never suppress the popup.
                if (compareTags(release.tag, BuildConfig.CURRENT_RELEASE_TAG) <= 0) {
                    if (manual) {
                        MAIN_HANDLER.post(() -> Toast.makeText(activity,
                                "Aap latest version (" + BuildConfig.CURRENT_RELEASE_TAG + ") par hain.",
                                Toast.LENGTH_LONG).show());
                    }
                    return;
                }
                MAIN_HANDLER.post(() -> showUpdateDialog(activity, release));
            } catch (Exception e) {
                if (manual) {
                    MAIN_HANDLER.post(() -> Toast.makeText(activity,
                            "Update check failed. Internet check karein.", Toast.LENGTH_LONG).show());
                }
            }
        });
    }

    private static final class ReleaseInfo {
        final String tag;
        final String apkUrl;

        ReleaseInfo(String tag, String apkUrl) {
            this.tag = tag;
            this.apkUrl = apkUrl;
        }
    }

    private static ReleaseInfo fetchLatestRelease() throws Exception {
        String repo = BuildConfig.GITHUB_REPO_URL
                .replace("https://github.com/", "")
                .replace("http://github.com/", "")
                .replaceAll("/+$", "");
        URL url = new URL("https://api.github.com/repos/" + repo + "/releases/latest");
        HttpURLConnection connection = (HttpURLConnection) url.openConnection();
        connection.setRequestProperty("Accept", "application/vnd.github+json");
        connection.setRequestProperty("User-Agent", "Chikki-Assistant-Android");
        connection.setConnectTimeout(15000);
        connection.setReadTimeout(15000);

        StringBuilder body = new StringBuilder();
        try (BufferedReader reader = new BufferedReader(new InputStreamReader(connection.getInputStream()))) {
            String line;
            while ((line = reader.readLine()) != null) {
                body.append(line);
            }
        } finally {
            connection.disconnect();
        }

        JSONObject json = new JSONObject(body.toString());
        String tag = json.optString("tag_name", "");
        String apkUrl = null;
        String fallbackApkUrl = null;
        JSONArray assets = json.optJSONArray("assets");
        if (assets != null) {
            for (int i = 0; i < assets.length(); i++) {
                JSONObject asset = assets.optJSONObject(i);
                if (asset == null) {
                    continue;
                }
                String name = asset.optString("name", "");
                String lowerName = name.toLowerCase(Locale.ROOT);
                if (!lowerName.endsWith(".apk")) {
                    continue;
                }
                String downloadUrl = asset.optString("browser_download_url", null);
                // Prefer the properly signed release APK over any debug APK
                if (lowerName.contains("release")) {
                    apkUrl = downloadUrl;
                    break;
                }
                if (fallbackApkUrl == null) {
                    fallbackApkUrl = downloadUrl;
                }
            }
        }
        if (apkUrl == null) {
            apkUrl = fallbackApkUrl;
        }
        if (tag.isEmpty() || apkUrl == null || apkUrl.isEmpty()) {
            return null;
        }
        return new ReleaseInfo(tag, apkUrl);
    }

    static int compareTags(String a, String b) {
        String[] partsA = a.replaceAll("^v", "").split("[.-]");
        String[] partsB = b.replaceAll("^v", "").split("[.-]");
        int length = Math.max(partsA.length, partsB.length);
        for (int i = 0; i < length; i++) {
            int valueA = i < partsA.length ? parseIntSafe(partsA[i]) : 0;
            int valueB = i < partsB.length ? parseIntSafe(partsB[i]) : 0;
            if (valueA != valueB) {
                return valueA > valueB ? 1 : -1;
            }
        }
        return 0;
    }

    private static int parseIntSafe(String value) {
        try {
            return Integer.parseInt(value.trim());
        } catch (Exception e) {
            return 0;
        }
    }

    private static void showUpdateDialog(Activity activity, ReleaseInfo release) {
        if (activity.isFinishing() || activity.isDestroyed()) {
            return;
        }
        new AlertDialog.Builder(activity)
                .setTitle("New Update Available")
                .setMessage("Chikki AI " + release.tag + " available hai. Abhi update karein?")
                .setPositiveButton("Update Now", (dialog, which) -> startUpdate(activity, release))
                .setNegativeButton("Later", null)
                .setCancelable(true)
                .show();
    }

    private static void startUpdate(Activity activity, ReleaseInfo release) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O
                && !activity.getPackageManager().canRequestPackageInstalls()) {
            Toast.makeText(activity, "APK install karne ke liye \"Install unknown apps\" allow karein", Toast.LENGTH_LONG).show();
            try {
                Intent settings = new Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,
                        Uri.parse("package:" + activity.getPackageName()));
                activity.startActivity(settings);
            } catch (Exception ignored) {
                // Settings screen unavailable
            }
            return;
        }
        downloadAndInstall(activity, release);
    }

    private static void downloadAndInstall(Activity activity, ReleaseInfo release) {
        try {
            File directory = activity.getExternalFilesDir(Environment.DIRECTORY_DOWNLOADS);
            if (directory != null) {
                File existing = new File(directory, APK_FILE_NAME);
                if (existing.exists()) {
                    //noinspection ResultOfMethodCallIgnored
                    existing.delete();
                }
            }
            DownloadManager.Request request = new DownloadManager.Request(Uri.parse(release.apkUrl));
            request.setTitle("Chikki AI update");
            request.setDescription("Downloading " + release.tag + "...");
            request.setMimeType("application/vnd.android.package-archive");
            request.setNotificationVisibility(DownloadManager.Request.VISIBILITY_VISIBLE_NOTIFY_COMPLETED);
            request.setDestinationInExternalFilesDir(activity, Environment.DIRECTORY_DOWNLOADS, APK_FILE_NAME);

            DownloadManager downloadManager = (DownloadManager) activity.getSystemService(Context.DOWNLOAD_SERVICE);
            if (downloadManager == null) {
                Toast.makeText(activity, "Download manager उपलब्ध नहीं है", Toast.LENGTH_LONG).show();
                return;
            }
            downloadId = downloadManager.enqueue(request);
            registerDownloadReceiver(activity, release.tag);
            Toast.makeText(activity, "Update download ho raha hai...", Toast.LENGTH_SHORT).show();
        } catch (Exception e) {
            Toast.makeText(activity, "Download start nahi ho paya", Toast.LENGTH_LONG).show();
        }
    }

    private static void registerDownloadReceiver(Activity activity, String releaseTag) {
        unregisterDownloadReceiver(activity);
        downloadReceiver = new BroadcastReceiver() {
            @Override
            public void onReceive(Context context, Intent intent) {
                long id = intent.getLongExtra(DownloadManager.EXTRA_DOWNLOAD_ID, -1L);
                if (id != downloadId) {
                    return;
                }
                unregisterDownloadReceiver(activity);
                installApk(activity, releaseTag);
            }
        };
        IntentFilter filter = new IntentFilter(DownloadManager.ACTION_DOWNLOAD_COMPLETE);
        ContextCompat.registerReceiver(activity, downloadReceiver, filter, ContextCompat.RECEIVER_EXPORTED);
    }

    private static void unregisterDownloadReceiver(Activity activity) {
        if (downloadReceiver == null) {
            return;
        }
        try {
            activity.unregisterReceiver(downloadReceiver);
        } catch (Exception ignored) {
            // Already unregistered
        }
        downloadReceiver = null;
    }

    private static String packageSigner(Context context, String packageOrPath, boolean isArchive) {
        try {
            PackageManager packageManager = context.getPackageManager();
            int flags = Build.VERSION.SDK_INT >= Build.VERSION_CODES.P
                    ? PackageManager.GET_SIGNING_CERTIFICATES
                    : PackageManager.GET_SIGNATURES;
            PackageInfo info = isArchive
                    ? packageManager.getPackageArchiveInfo(packageOrPath, flags)
                    : packageManager.getPackageInfo(packageOrPath, flags);
            if (info == null) {
                return null;
            }
            android.content.pm.Signature[] signatures;
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P && info.signingInfo != null) {
                signatures = info.signingInfo.getApkContentsSigners();
            } else {
                signatures = info.signatures;
            }
            if (signatures == null || signatures.length == 0) {
                return null;
            }
            java.security.MessageDigest digest = java.security.MessageDigest.getInstance("SHA-256");
            byte[] hash = digest.digest(signatures[0].toByteArray());
            StringBuilder builder = new StringBuilder();
            for (byte b : hash) {
                builder.append(String.format(Locale.ROOT, "%02x", b));
            }
            return builder.toString();
        } catch (Exception e) {
            return null;
        }
    }

    private static void showSignatureMismatchDialog(Activity activity) {
        if (activity.isFinishing() || activity.isDestroyed()) {
            return;
        }
        new AlertDialog.Builder(activity)
                .setTitle("Update install nahi ho sakta")
                .setMessage("Purani Chikki app alag signing key se installed hai. Ek baar purani app "
                        + "uninstall karni hogi (zaroori data ka backup le lijiye), phir GitHub release se "
                        + "naya APK install karein. Uske baad in-app updates apne aap chalte rahenge.")
                .setPositiveButton("Open App Settings", (dialog, which) -> {
                    try {
                        activity.startActivity(new Intent(
                                Settings.ACTION_APPLICATION_DETAILS_SETTINGS,
                                Uri.parse("package:" + activity.getPackageName()))
                                .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK));
                    } catch (Exception ignored) {
                        // Settings unavailable
                    }
                })
                .setNegativeButton("Cancel", null)
                .show();
    }

    private static void installApk(Activity activity, String releaseTag) {
        File apk = new File(activity.getExternalFilesDir(Environment.DIRECTORY_DOWNLOADS), APK_FILE_NAME);
        if (!apk.exists()) {
            Toast.makeText(activity, "Downloaded APK नहीं मिला", Toast.LENGTH_LONG).show();
            return;
        }

        // Android refuses to update an app that was signed with a different key.
        // Detect it before opening the installer and explain the one-time fix.
        String installedSigner = packageSigner(activity, activity.getPackageName(), false);
        String apkSigner = packageSigner(activity, apk.getAbsolutePath(), true);
        if (installedSigner != null && apkSigner != null && !installedSigner.equals(apkSigner)) {
            showSignatureMismatchDialog(activity);
            return;
        }
        Uri apkUri = FileProvider.getUriForFile(activity, activity.getPackageName() + ".fileprovider", apk);
        Intent intent = new Intent(Intent.ACTION_VIEW);
        intent.setDataAndType(apkUri, "application/vnd.android.package-archive");
        intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_GRANT_READ_URI_PERMISSION);
        try {
            activity.startActivity(intent);
            // Remember only after the installer actually opened
            activity.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
                    .edit()
                    .putString(KEY_LAST_INSTALLED, releaseTag)
                    .apply();
        } catch (Exception e) {
            Toast.makeText(activity, "Installer open nahi ho paya", Toast.LENGTH_LONG).show();
        }
    }
}
