package com.chikkiassistant;

import android.accessibilityservice.AccessibilityService;
import android.accessibilityservice.GestureDescription;
import android.graphics.Path;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.view.accessibility.AccessibilityEvent;
import android.view.accessibility.AccessibilityNodeInfo;

import java.util.Locale;

/**
 * User-enabled accessibility service for full device control by voice:
 * system navigation (Home, Back, Recent apps, notification panel, quick
 * settings), tapping screen elements by their visible text, scrolling,
 * typing into focused fields, and quick-settings toggles (Wi-Fi,
 * Bluetooth, airplane mode, mobile data). Window content is only read
 * while executing a user voice command.
 */
public class ChikkiAccessibilityService extends AccessibilityService {

    private static volatile ChikkiAccessibilityService instance;

    // Last foreground app package (for context-aware replies; empty = Chikki itself)
    private static volatile String currentForegroundPackage = "";

    public static String getCurrentForegroundPackage() {
        String pkg = currentForegroundPackage;
        if (pkg == null || "com.chikkiassistant".equals(pkg)) {
            return "";
        }
        return pkg;
    }

    private final Handler handler = new Handler(Looper.getMainLooper());

    @Override
    public void onServiceConnected() {
        super.onServiceConnected();
        instance = this;
    }

    @Override
    public void onAccessibilityEvent(AccessibilityEvent event) {
        // Track which app is in front for context-aware replies (package
        // name only — no content is read here).
        try {
            if (event != null
                    && event.getEventType() == AccessibilityEvent.TYPE_WINDOW_STATE_CHANGED
                    && event.getPackageName() != null) {
                currentForegroundPackage = event.getPackageName().toString();
            }
        } catch (Exception ignored) {
            // Event inspection is best-effort context only
        }
    }

    @Override
    public void onInterrupt() {
        // Nothing to interrupt
    }

    @Override
    public void onDestroy() {
        if (instance == this) {
            instance = null;
        }
        super.onDestroy();
    }

    public static boolean isEnabled() {
        return instance != null;
    }

    /**
     * Runs a global action from any thread. Named differently from the
     * inherited instance method {@link AccessibilityService#performGlobalAction(int)}.
     */
    public static boolean runGlobalAction(int action) {
        ChikkiAccessibilityService service = instance;
        if (service == null) {
            return false;
        }
        try {
            return service.performGlobalAction(action);
        } catch (Exception e) {
            return false;
        }
    }

    // ------------------------------------------------------------ tap by text

    /** Taps the first visible element whose text/content-description matches. */
    public static boolean clickByText(String query) {
        ChikkiAccessibilityService service = instance;
        if (service == null || query == null || query.trim().isEmpty()) {
            return false;
        }
        try {
            return service.performClickByText(query);
        } catch (Exception e) {
            return false;
        }
    }

    /** Like clickByText but retries briefly (slow-loading screens). */
    public static void clickByTextDelayed(String query, long delayMs) {
        ChikkiAccessibilityService service = instance;
        if (service == null || query == null || query.trim().isEmpty()) {
            return;
        }
        service.handler.postDelayed(() -> service.tryClickByTextWithRetry(query, 0), delayMs);
    }

    private void tryClickByTextWithRetry(String query, int attempt) {
        boolean ok = false;
        try {
            ok = performClickByText(query);
        } catch (Exception ignored) {
            // Screen may still be loading — retry below
        }
        if (!ok && attempt < 5) {
            handler.postDelayed(() -> tryClickByTextWithRetry(query, attempt + 1), 200);
        }
    }

    private boolean performClickByText(String query) {
        AccessibilityNodeInfo root = getRootInActiveWindow();
        if (root == null) {
            return false;
        }
        AccessibilityNodeInfo target = findByText(root, query.trim());
        if (target == null) {
            return false;
        }
        AccessibilityNodeInfo node = target;
        for (int depth = 0; node != null && depth < 8; depth++) {
            if (node.isClickable()) {
                return node.performAction(AccessibilityNodeInfo.ACTION_CLICK);
            }
            node = node.getParent();
        }
        return false;
    }

    private AccessibilityNodeInfo findByText(AccessibilityNodeInfo node, String query) {
        if (node == null) {
            return null;
        }
        String q = query.toLowerCase(Locale.ROOT);
        CharSequence text = node.getText();
        CharSequence desc = node.getContentDescription();
        if (text != null && text.toString().toLowerCase(Locale.ROOT).contains(q)) {
            return node;
        }
        if (desc != null && desc.toString().toLowerCase(Locale.ROOT).contains(q)) {
            return node;
        }
        for (int i = 0; i < node.getChildCount(); i++) {
            AccessibilityNodeInfo found = findByText(node.getChild(i), query);
            if (found != null) {
                return found;
            }
        }
        return null;
    }

    // ------------------------------------------------------------------ scroll

    /** Swipes up (content down) or down (content up) in the screen centre. */
    public static boolean scrollScreen(boolean down) {
        ChikkiAccessibilityService service = instance;
        if (service == null) {
            return false;
        }
        try {
            return service.performScroll(down);
        } catch (Exception e) {
            return false;
        }
    }

    private boolean performScroll(boolean down) {
        int w = getResources().getDisplayMetrics().widthPixels;
        int h = getResources().getDisplayMetrics().heightPixels;
        float cx = w / 2f;
        float startY = down ? h * 0.75f : h * 0.25f;
        float endY = down ? h * 0.25f : h * 0.75f;
        Path path = new Path();
        path.moveTo(cx, startY);
        path.lineTo(cx, endY);
        GestureDescription.StrokeDescription stroke =
                new GestureDescription.StrokeDescription(path, 0, 350);
        GestureDescription gesture = new GestureDescription.Builder().addStroke(stroke).build();
        return dispatchGesture(gesture, null, null);
    }

    // -------------------------------------------------------------------- type

    /** Types into the focused (or first) editable field on screen. */
    public static boolean setTextOnFocused(String text) {
        ChikkiAccessibilityService service = instance;
        if (service == null || text == null) {
            return false;
        }
        try {
            return service.performSetText(text);
        } catch (Exception e) {
            return false;
        }
    }

    private boolean performSetText(String text) {
        AccessibilityNodeInfo root = getRootInActiveWindow();
        if (root == null) {
            return false;
        }
        AccessibilityNodeInfo target = findFocusedEditable(root);
        if (target == null) {
            target = findFirstEditable(root);
        }
        if (target == null) {
            return false;
        }
        Bundle args = new Bundle();
        args.putCharSequence(AccessibilityNodeInfo.ACTION_ARGUMENT_SET_TEXT_CHARSEQUENCE, text);
        return target.performAction(AccessibilityNodeInfo.ACTION_SET_TEXT, args);
    }

    private AccessibilityNodeInfo findFocusedEditable(AccessibilityNodeInfo node) {
        if (node == null) {
            return null;
        }
        if (node.isFocused() && (node.isEditable() || isEditClass(node))) {
            return node;
        }
        for (int i = 0; i < node.getChildCount(); i++) {
            AccessibilityNodeInfo found = findFocusedEditable(node.getChild(i));
            if (found != null) {
                return found;
            }
        }
        return null;
    }

    private AccessibilityNodeInfo findFirstEditable(AccessibilityNodeInfo node) {
        if (node == null) {
            return null;
        }
        if (node.isEditable() || isEditClass(node)) {
            return node;
        }
        for (int i = 0; i < node.getChildCount(); i++) {
            AccessibilityNodeInfo found = findFirstEditable(node.getChild(i));
            if (found != null) {
                return found;
            }
        }
        return null;
    }

    private boolean isEditClass(AccessibilityNodeInfo node) {
        CharSequence cls = node.getClassName();
        return cls != null && cls.toString().contains("EditText");
    }

    // --------------------------------------------------------- message send

    /**
     * Types a message into the open chat's text field and taps Send.
     * Used after a WhatsApp/Instagram deep link opens the conversation:
     * polls briefly while the chat screen loads (no fixed sleeps between
     * steps beyond the poll interval itself).
     */
    public static void typeAndSendMessage(String message) {
        ChikkiAccessibilityService service = instance;
        if (service == null || message == null || message.trim().isEmpty()) {
            return;
        }
        service.handler.postDelayed(() -> service.typeAndSendAttempt(message, 0, false), 900);
    }

    private void typeAndSendAttempt(String message, int attempt, boolean typed) {
        boolean nowTyped = typed;
        if (!nowTyped) {
            try {
                AccessibilityNodeInfo root = getRootInActiveWindow();
                AccessibilityNodeInfo field = root == null ? null : findFocusedEditable(root);
                if (field == null && root != null) {
                    field = findFirstEditable(root);
                }
                if (field != null) {
                    Bundle args = new Bundle();
                    args.putCharSequence(AccessibilityNodeInfo.ACTION_ARGUMENT_SET_TEXT_CHARSEQUENCE, message);
                    nowTyped = field.performAction(AccessibilityNodeInfo.ACTION_SET_TEXT, args);
                }
            } catch (Exception ignored) {
                // Chat screen still loading — retry below
            }
        }
        if (nowTyped) {
            try {
                if (performClickByText("Send")) {
                    return;
                }
            } catch (Exception ignored) {
                // Retry below
            }
        }
        if (attempt < 11) {
            final boolean typedNext = nowTyped;
            handler.postDelayed(() -> typeAndSendAttempt(message, attempt + 1, typedNext), 450);
        }
    }

    // -------------------------------------------------------- quick settings

    /**
     * Opens the notification/quick-settings shade and flips a tile
     * (wifi / bluetooth / airplane / data) to the requested state, clicking
     * only when the current state differs. Panel closes afterwards.
     */
    public static void toggleQuickSetting(String kind, boolean turnOn) {
        ChikkiAccessibilityService service = instance;
        if (service == null || kind == null) {
            return;
        }
        service.handler.post(() -> {
            try {
                service.performGlobalAction(GLOBAL_ACTION_NOTIFICATIONS);
                service.toggleAttempt(kind, turnOn, 0);
            } catch (Exception ignored) {
                // Panel may not open on this device; voice reply still spoken
            }
        });
    }

    private void toggleAttempt(String kind, boolean turnOn, int attempt) {
        AccessibilityNodeInfo root = getRootInActiveWindow();
        AccessibilityNodeInfo tile = root == null ? null : findQuickTile(root, kind);
        if (tile != null) {
            Boolean state = quickTileState(tile);
            AccessibilityNodeInfo clickable = clickableAncestor(tile);
            if (clickable != null && (state == null || state.booleanValue() != turnOn)) {
                clickable.performAction(AccessibilityNodeInfo.ACTION_CLICK);
            }
            handler.postDelayed(() -> {
                try {
                    performGlobalAction(GLOBAL_ACTION_BACK);
                } catch (Exception ignored) {
                    // Panel already closed
                }
            }, 250);
            return;
        }
        if (attempt < 6) {
            handler.postDelayed(() -> toggleAttempt(kind, turnOn, attempt + 1), 150);
        } else {
            try {
                performGlobalAction(GLOBAL_ACTION_BACK);
            } catch (Exception ignored) {
                // Panel already closed
            }
        }
    }

    private String[] labelsForKind(String kind) {
        switch (kind) {
            case "wifi":
                return new String[]{"wi-fi", "wifi"};
            case "bluetooth":
                return new String[]{"bluetooth"};
            case "airplane":
                return new String[]{"airplane mode", "flight mode", "aeroplane"};
            case "data":
                return new String[]{"mobile data", "cellular data", "cellular", "data"};
            default:
                return new String[]{kind};
        }
    }

    private AccessibilityNodeInfo findQuickTile(AccessibilityNodeInfo node, String kind) {
        if (node == null) {
            return null;
        }
        String[] labels = labelsForKind(kind);
        String text = node.getText() == null ? "" : node.getText().toString().toLowerCase(Locale.ROOT);
        String desc = node.getContentDescription() == null
                ? ""
                : node.getContentDescription().toString().toLowerCase(Locale.ROOT);
        for (String label : labels) {
            if (text.contains(label) || desc.contains(label)) {
                return node;
            }
        }
        for (int i = 0; i < node.getChildCount(); i++) {
            AccessibilityNodeInfo found = findQuickTile(node.getChild(i), kind);
            if (found != null) {
                return found;
            }
        }
        return null;
    }

    private Boolean quickTileState(AccessibilityNodeInfo tile) {
        AccessibilityNodeInfo node = tile;
        for (int depth = 0; node != null && depth < 4; depth++) {
            String desc = node.getContentDescription() == null
                    ? ""
                    : node.getContentDescription().toString().toLowerCase(Locale.ROOT);
            if (desc.contains(", on") || desc.endsWith(" on") || desc.contains("turned on")) {
                return Boolean.TRUE;
            }
            if (desc.contains(", off") || desc.endsWith(" off") || desc.contains("turned off")) {
                return Boolean.FALSE;
            }
            if (node.isCheckable()) {
                return node.isChecked() ? Boolean.TRUE : Boolean.FALSE;
            }
            node = node.getParent();
        }
        return null;
    }

    private AccessibilityNodeInfo clickableAncestor(AccessibilityNodeInfo node) {
        AccessibilityNodeInfo current = node;
        for (int depth = 0; current != null && depth < 8; depth++) {
            if (current.isClickable()) {
                return current;
            }
            current = current.getParent();
        }
        return null;
    }
}
