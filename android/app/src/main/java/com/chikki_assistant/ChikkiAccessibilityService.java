package com.chikki_assistant;

import android.accessibilityservice.AccessibilityService;
import android.view.accessibility.AccessibilityEvent;

/**
 * User-enabled accessibility service used for system navigation actions
 * (Home, Back, Recent apps, notification panel, quick settings).
 * It never reads window content.
 */
public class ChikkiAccessibilityService extends AccessibilityService {

    private static volatile ChikkiAccessibilityService instance;

    @Override
    public void onServiceConnected() {
        super.onServiceConnected();
        instance = this;
    }

    @Override
    public void onAccessibilityEvent(AccessibilityEvent event) {
        // No window content is inspected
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
}
