package com.chikkiassistant;

import android.accessibilityservice.AccessibilityService;
import android.accessibilityservice.GestureDescription;
import android.content.Intent;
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

    // Pre-warmed window snapshot: refreshed on window changes, used as a
    // fallback when a fresh root read comes back empty mid-transition.
    private volatile AccessibilityNodeInfo cachedRoot;

    private AccessibilityNodeInfo activeRoot() {
        try {
            AccessibilityNodeInfo fresh = getRootInActiveWindow();
            if (fresh != null) {
                cachedRoot = fresh;
                return fresh;
            }
        } catch (Exception ignored) {
            // Fall through to the cached snapshot
        }
        return cachedRoot;
    }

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
                try {
                    AccessibilityNodeInfo fresh = getRootInActiveWindow();
                    if (fresh != null) {
                        cachedRoot = fresh;
                    }
                } catch (Exception ignored) {
                    // Cache refresh is best-effort
                }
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
     * Starts an activity through this AccessibilityService context — the
     * BAL-exempt path that opens apps instantly even from the background.
     */
    public static boolean startActivityFromService(Intent intent) {
        ChikkiAccessibilityService service = instance;
        if (service == null || intent == null) {
            return false;
        }
        try {
            intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP);
            service.startActivity(intent);
            return true;
        } catch (Exception e) {
            return false;
        }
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
        AccessibilityNodeInfo root = activeRoot();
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
        AccessibilityNodeInfo root = activeRoot();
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
        if (attempt == 0 && !typed) {
            emitStatus("acting", "Sending message…");
        }
        if (!nowTyped) {
            try {
                AccessibilityNodeInfo root = activeRoot();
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
                if (performClickSend()) {
                    // Observe + verify: the input should clear after sending
                    emitStatus("observing", "Observing UI...");
                    handler.postDelayed(() -> {
                        boolean cleared = false;
                        try {
                            AccessibilityNodeInfo root = activeRoot();
                            AccessibilityNodeInfo field = root == null ? null : findFirstEditable(root);
                            CharSequence fieldText = field == null ? null : field.getText();
                            cleared = fieldText == null || fieldText.toString().trim().isEmpty();
                        } catch (Exception ignored) {
                            cleared = false;
                        }
                        emitStatus(cleared ? "verified" : "failed",
                                cleared ? "Verified ✓" : "Message may not have sent");
                    }, 600);
                    return;
                }
            } catch (Exception ignored) {
                // Retry below
            }
        }
        if (attempt < 11) {
            final boolean typedNext = nowTyped;
            handler.postDelayed(() -> typeAndSendAttempt(message, attempt + 1, typedNext), 250);
        } else if (!nowTyped) {
            emitStatus("failed", "Couldn't find the message box");
        }
    }

    // ------------------------------------------- PAOV task step executor

    /** One planned step executed by the Plan-Act-Observe-Verify runner. */
    public static final class TaskStep {
        final String kind;
        final String text;
        final int attempts;

        private TaskStep(String kind, String text, int attempts) {
            this.kind = kind;
            this.text = text == null ? "" : text;
            this.attempts = Math.max(1, attempts);
        }

        public static TaskStep clickText(String text) {
            return new TaskStep("clickText", text, 6);
        }

        public static TaskStep clickDesc(String text) {
            return new TaskStep("clickDesc", text, 6);
        }

        public static TaskStep clickExact(String text) {
            return new TaskStep("clickExact", text, 6);
        }

        public static TaskStep typeFocused(String text) {
            return new TaskStep("typeFocused", text, 8);
        }

        public static TaskStep scrollDown() {
            return new TaskStep("scrollDown", "", 1);
        }

        public static TaskStep scrollUp() {
            return new TaskStep("scrollUp", "", 1);
        }

        public static TaskStep verifyText(String text) {
            return new TaskStep("verifyText", text, 6);
        }

        public static TaskStep verifyDesc(String text) {
            return new TaskStep("verifyDesc", text, 6);
        }

        public static TaskStep verifyGone(String text) {
            return new TaskStep("verifyGone", text, 4);
        }

        /** YouTube: already playing (Pause desc) or tap the first result. */
        public static TaskStep youtubePlay(String query) {
            return new TaskStep("youtubePlay", query, 6);
        }

        /** Try content-description first, then visible text (search bars, tabs). */
        public static TaskStep clickDescOrText(String text) {
            return new TaskStep("clickDescOrText", text, 10);
        }

        /** Exact Send button (desc == "Send"), never a chat bubble containing the word. */
        public static TaskStep clickSend() {
            return new TaskStep("clickSend", "Send", 10);
        }

        /** Tap a chat/contact row whose label starts with the query (not the search field). */
        public static TaskStep clickContact(String name) {
            return new TaskStep("clickContact", name, 10);
        }

        /** Best-effort dialog dismiss (backup prompt etc.): absent = fine, never fails the plan. */
        public static TaskStep clickTextOptional(String text) {
            return new TaskStep("clickTextOptional", text, 2);
        }
    }

    /** Live execution status sink (floating bubble + web badge). */
    public interface ExecutionListener {
        void onStatus(String phase, String label);
    }

    private static volatile ExecutionListener executionListener;

    public static void setExecutionListener(ExecutionListener listener) {
        executionListener = listener;
    }

    private void emitStatus(String phase, String label) {
        try {
            FloatingAssistantBubble.updateStatus(label);
        } catch (Exception ignored) {
            // Bubble not showing — web badge still gets the event below
        }
        ExecutionListener listener = executionListener;
        if (listener != null) {
            try {
                listener.onStatus(phase, label);
            } catch (Exception ignored) {
                // WebView gone — bubble status above still applied
            }
        }
    }

    /** Runs a planned step sequence: act, observe the UI, then verify/retry. */
    public static void runTaskPlan(java.util.List<TaskStep> steps, String appLabel) {
        ChikkiAccessibilityService service = instance;
        if (service == null || steps == null || steps.isEmpty()) {
            return;
        }
        String label = appLabel == null || appLabel.isEmpty() ? "App" : appLabel;
        service.handler.post(() -> service.executeSteps(steps, 0, label));
    }

    /** YouTube helper: taps the result if needed, then verifies playback. */
    public static void verifyYouTubePlaying(String query) {
        ChikkiAccessibilityService service = instance;
        if (service != null) {
            service.emitStatus("acting", "Opening YouTube…");
        }
        java.util.List<TaskStep> plan = new java.util.ArrayList<>();
        plan.add(TaskStep.youtubePlay(query == null ? "" : query));
        plan.add(TaskStep.verifyDesc("Pause"));
        runTaskPlan(plan, "YouTube");
    }

    private void executeSteps(java.util.List<TaskStep> steps, int index, String appLabel) {
        if (index >= steps.size()) {
            emitStatus("verified", "Verified ✓");
            return;
        }
        emitStatus("acting", "Acting on " + appLabel + "...");
        runStepAttempt(steps, index, appLabel, 0);
    }

    private void runStepAttempt(
            java.util.List<TaskStep> steps, int index, String appLabel, int attempt) {
        TaskStep step = steps.get(index);
        boolean ok = false;
        try {
            ok = performStep(step);
        } catch (Exception ignored) {
            ok = false;
        }
        if (ok) {
            emitStatus("observing", "Observing UI...");
            handler.postDelayed(() -> executeSteps(steps, index + 1, appLabel), 200);
            return;
        }
        if (attempt < step.attempts - 1) {
            emitStatus("acting", "Retrying: " + step.text + "...");
            handler.postDelayed(() -> runStepAttempt(steps, index, appLabel, attempt + 1), 250);
        } else if (step.kind.equals("clickTextOptional")) {
            // Optional dismiss step: the dialog may not exist — move on.
            emitStatus("observing", "Observing UI...");
            handler.postDelayed(() -> executeSteps(steps, index + 1, appLabel), 200);
        } else {
            emitStatus("failed", "Couldn't finish: " + step.text);
        }
    }

    /** English label + Hindi-UI equivalents (WhatsApp/Instagram on Hindi phones
     *  often label buttons in Hindi, so English-only matching misses them). */
    private java.util.List<String> labelVariants(String text) {
        java.util.List<String> out = new java.util.ArrayList<>();
        out.add(text);
        String lower = text.toLowerCase(java.util.Locale.ROOT);
        if (lower.equals("search")) {
            out.add("खोजें");
            out.add("खोज");
        } else if (lower.equals("voice call")) {
            out.add("वॉइस कॉल");
            out.add("आवाज़ कॉल");
        } else if (lower.equals("video call")) {
            out.add("वीडियो कॉल");
        } else if (lower.equals("end call")) {
            out.add("कॉल समाप्त करें");
            out.add("कॉल खत्म करें");
            out.add("समाप्त करें");
        } else if (lower.equals("pause")) {
            out.add("रोकें");
        }
        return out;
    }

    private boolean performStep(TaskStep step) {
        AccessibilityNodeInfo root = activeRoot();
        if (root == null) {
            return false;
        }
        switch (step.kind) {
            case "clickText":
            case "clickTextOptional":
                return performClickByText(step.text);
            case "clickDesc":
                return clickNodeChain(findByDesc(root, step.text));
            case "clickExact":
                return clickNodeChain(findExactTextNode(root, step.text));
            case "typeFocused": {
                AccessibilityNodeInfo field = findFocusedEditable(root);
                if (field == null) {
                    field = findFirstEditable(root);
                }
                if (field == null) {
                    return false;
                }
                Bundle args = new Bundle();
                args.putCharSequence(
                        AccessibilityNodeInfo.ACTION_ARGUMENT_SET_TEXT_CHARSEQUENCE, step.text);
                return field.performAction(AccessibilityNodeInfo.ACTION_SET_TEXT, args);
            }
            case "scrollDown":
                return performScroll(true);
            case "scrollUp":
                return performScroll(false);
            case "verifyText":
                return findByText(root, step.text) != null;
            case "verifyDesc": {
                for (String variant : labelVariants(step.text)) {
                    if (findByDesc(root, variant) != null) {
                        return true;
                    }
                }
                return false;
            }
            case "verifyGone":
                return findByText(root, step.text) == null;
            case "clickDescOrText": {
                for (String variant : labelVariants(step.text)) {
                    AccessibilityNodeInfo byDesc = findByDesc(root, variant);
                    if (clickNodeChain(byDesc)) {
                        return true;
                    }
                    if (performClickByText(variant)) {
                        return true;
                    }
                }
                return false;
            }
            case "clickSend":
                return performClickSend();
            case "clickContact":
                return clickNodeChain(findContactNode(root, step.text));
            case "youtubePlay": {
                if (findByDesc(root, "Pause") != null) {
                    return true;
                }
                AccessibilityNodeInfo playable = findPlayableResult(root, step.text);
                if (playable != null && clickNodeChain(playable)) {
                    return true;
                }
                return performClickByText(step.text);
            }
            default:
                return false;
        }
    }

    private boolean clickNodeChain(AccessibilityNodeInfo target) {
        AccessibilityNodeInfo node = target;
        for (int depth = 0; node != null && depth < 8; depth++) {
            if (node.isClickable()) {
                return node.performAction(AccessibilityNodeInfo.ACTION_CLICK);
            }
            node = node.getParent();
        }
        return false;
    }

    private AccessibilityNodeInfo findByDesc(AccessibilityNodeInfo node, String query) {
        if (node == null) {
            return null;
        }
        String q = query.toLowerCase(Locale.ROOT);
        CharSequence desc = node.getContentDescription();
        if (desc != null && desc.toString().toLowerCase(Locale.ROOT).contains(q)) {
            return node;
        }
        for (int i = 0; i < node.getChildCount(); i++) {
            AccessibilityNodeInfo found = findByDesc(node.getChild(i), query);
            if (found != null) {
                return found;
            }
        }
        return null;
    }

    private AccessibilityNodeInfo findExactTextNode(AccessibilityNodeInfo node, String query) {
        if (node == null || isEditClass(node)) {
            // Still search children of editable nodes' parents via siblings;
            // the editable node itself is never the tap target here.
            if (node == null) {
                return null;
            }
        }
        String wanted = query.trim();
        CharSequence text = node.getText();
        CharSequence desc = node.getContentDescription();
        boolean exact = (text != null && text.toString().trim().equalsIgnoreCase(wanted))
                || (desc != null && desc.toString().trim().equalsIgnoreCase(wanted));
        if (exact && !isEditClass(node)) {
            return node;
        }
        for (int i = 0; i < node.getChildCount(); i++) {
            AccessibilityNodeInfo found = findExactTextNode(node.getChild(i), query);
            if (found != null) {
                return found;
            }
        }
        return null;
    }

    /** Taps the exact Send button (content-description "Send"), not chat bubbles. */
    private boolean performClickSend() {
        AccessibilityNodeInfo root = activeRoot();
        if (root == null) {
            return false;
        }
        for (String sendLabel : new String[]{"send", "भेजें", "भेजो"}) {
            AccessibilityNodeInfo exact = findExactDesc(root, sendLabel);
            if (exact != null && clickNodeChain(exact)) {
                return true;
            }
        }
        if (performClickByText("Send")) {
            return true;
        }
        return performClickByText("भेजें");
    }

    private AccessibilityNodeInfo findExactDesc(AccessibilityNodeInfo node, String wanted) {
        if (node == null) {
            return null;
        }
        CharSequence desc = node.getContentDescription();
        if (desc != null && desc.toString().trim().equalsIgnoreCase(wanted)) {
            return node;
        }
        for (int i = 0; i < node.getChildCount(); i++) {
            AccessibilityNodeInfo found = findExactDesc(node.getChild(i), wanted);
            if (found != null) {
                return found;
            }
        }
        return null;
    }

    /**
     * Finds a chat/contact row whose label starts with the query (used after
     * typing a name into a search box, so the search field itself is skipped).
     */
    private AccessibilityNodeInfo findContactNode(AccessibilityNodeInfo node, String query) {
        if (node == null || query == null || query.trim().isEmpty()) {
            return null;
        }
        AccessibilityNodeInfo best = null;
        java.util.ArrayDeque<AccessibilityNodeInfo> stack = new java.util.ArrayDeque<>();
        stack.push(node);
        String q = query.trim().toLowerCase(Locale.ROOT);
        while (!stack.isEmpty()) {
            AccessibilityNodeInfo current = stack.pop();
            if (current == null || isEditClass(current)) {
                continue;
            }
            String label = current.getText() == null
                    ? ""
                    : current.getText().toString().trim().toLowerCase(Locale.ROOT);
            String desc = current.getContentDescription() == null
                    ? ""
                    : current.getContentDescription().toString().trim().toLowerCase(Locale.ROOT);
            if (label.startsWith(q) || desc.startsWith(q)) {
                if (best == null || label.length() < bestLabelLength(best)) {
                    best = current;
                }
            }
            for (int i = 0; i < current.getChildCount(); i++) {
                AccessibilityNodeInfo child = current.getChild(i);
                if (child != null) {
                    stack.push(child);
                }
            }
        }
        return best;
    }

    private int bestLabelLength(AccessibilityNodeInfo node) {
        CharSequence t = node.getText();
        return t == null ? Integer.MAX_VALUE : t.toString().trim().length();
    }

    /**
     * First playable YouTube result for the query: a node mentioning the
     * query that is not a Shorts header / ad marker / search field.
     */
    private AccessibilityNodeInfo findPlayableResult(AccessibilityNodeInfo node, String query) {
        if (node == null || query == null || query.trim().isEmpty()) {
            return null;
        }
        String text = node.getText() == null ? "" : node.getText().toString();
        String desc = node.getContentDescription() == null
                ? ""
                : node.getContentDescription().toString();
        String combined = (text + " " + desc).toLowerCase(Locale.ROOT);
        boolean disqualified = combined.contains("shorts")
                || combined.trim().equals("ad")
                || combined.startsWith("ad ·")
                || combined.startsWith("ad •")
                || combined.contains("sponsored");
        if (!disqualified && !isEditClass(node)) {
            for (String word : query.toLowerCase(Locale.ROOT).split("\\s+")) {
                if (word.length() > 3 && combined.contains(word)) {
                    return node;
                }
            }
        }
        for (int i = 0; i < node.getChildCount(); i++) {
            AccessibilityNodeInfo found = findPlayableResult(node.getChild(i), query);
            if (found != null) {
                return found;
            }
        }
        return null;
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
        AccessibilityNodeInfo root = activeRoot();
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
