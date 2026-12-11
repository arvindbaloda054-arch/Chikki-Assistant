package com.chikki_assistant;

import android.app.Activity;
import android.graphics.Color;
import android.graphics.drawable.ColorDrawable;
import android.os.Bundle;
import android.util.TypedValue;
import android.view.Gravity;
import android.view.WindowManager;
import android.widget.FrameLayout;

/**
 * Floating bottom-sheet overlay used when "Hey Chikki" is triggered but Chikki
 * is not the Default Digital Assistant (so no VoiceInteractionSession exists).
 */
public class AssistSheetActivity extends Activity {

    private boolean closing = false;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        getWindow().setBackgroundDrawable(new ColorDrawable(Color.TRANSPARENT));
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_DIM_BEHIND);
        WindowManager.LayoutParams attributes = getWindow().getAttributes();
        attributes.dimAmount = 0.35f;
        getWindow().setAttributes(attributes);

        FrameLayout root = new FrameLayout(this);
        root.setBackgroundColor(Color.TRANSPARENT);

        AssistSheetView sheet = new AssistSheetView(this);
        int margin = dp(12);
        FrameLayout.LayoutParams params = new FrameLayout.LayoutParams(
                FrameLayout.LayoutParams.MATCH_PARENT, FrameLayout.LayoutParams.WRAP_CONTENT);
        params.gravity = Gravity.BOTTOM;
        params.setMargins(margin, margin, margin, dp(20));
        root.addView(sheet, params);

        sheet.setOnCloseListener(this::closeSheet);
        root.setOnClickListener(v -> closeSheet());

        setContentView(root);
    }

    @Override
    protected void onStart() {
        super.onStart();
        if (ChikkiWakeService.isRunning()) {
            return;
        }
        if (checkSelfPermission(android.Manifest.permission.RECORD_AUDIO)
                == android.content.pm.PackageManager.PERMISSION_GRANTED) {
            ChikkiWakeService.start(this);
        }
    }

    @Override
    protected void onStop() {
        super.onStop();
        if (!isChangingConfigurations()) {
            finish();
        }
    }

    /**
     * Dismisses the sheet. Background "Hey Chikki" listening keeps running;
     * the user can fully disable it from the app.
     */
    private void closeSheet() {
        if (closing) {
            return;
        }
        closing = true;
        finish();
    }

    private int dp(int value) {
        return Math.round(TypedValue.applyDimension(
                TypedValue.COMPLEX_UNIT_DIP, value, getResources().getDisplayMetrics()));
    }
}
