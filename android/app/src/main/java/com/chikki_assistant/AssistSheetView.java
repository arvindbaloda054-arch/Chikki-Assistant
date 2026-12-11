package com.chikki_assistant;

import android.content.Context;
import android.graphics.Color;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.util.TypedValue;
import android.view.Gravity;
import android.widget.LinearLayout;
import android.widget.TextView;

/**
 * Compact Google Assistant style bottom sheet: glowing orb, status line and
 * live speech text. Used both by the VoiceInteractionSession and the floating
 * overlay activity.
 */
public class AssistSheetView extends LinearLayout implements AssistUiState.Listener {

    private final GlowOrbView orb;
    private final TextView statusView;
    private final TextView transcriptView;
    private Runnable onClose;

    public AssistSheetView(Context context) {
        super(context);
        setOrientation(VERTICAL);
        int pad = dp(20);
        setPadding(pad, dp(12), pad, dp(22));

        GradientDrawable background = new GradientDrawable();
        background.setColor(Color.parseColor("#F20B141F"));
        float radius = dp(28);
        background.setCornerRadii(new float[]{radius, radius, radius, radius, radius, radius, radius, radius});
        background.setStroke(dp(1), Color.parseColor("#4000F0FF"));
        setBackground(background);
        setElevation(dp(18));

        LinearLayout header = new LinearLayout(context);
        header.setOrientation(HORIZONTAL);
        header.setGravity(Gravity.CENTER_VERTICAL);

        TextView title = new TextView(context);
        title.setText("Chikki");
        title.setTextColor(Color.WHITE);
        title.setTextSize(TypedValue.COMPLEX_UNIT_SP, 16f);
        title.setTypeface(Typeface.DEFAULT_BOLD);
        header.addView(title, new LayoutParams(0, LayoutParams.WRAP_CONTENT, 1f));

        TextView close = new TextView(context);
        close.setText("✕");
        close.setTextColor(Color.parseColor("#99FFFFFF"));
        close.setTextSize(TypedValue.COMPLEX_UNIT_SP, 16f);
        close.setPadding(dp(10), dp(4), dp(4), dp(4));
        close.setOnClickListener(v -> {
            if (onClose != null) {
                onClose.run();
            }
        });
        header.addView(close);
        addView(header, new LayoutParams(LayoutParams.MATCH_PARENT, LayoutParams.WRAP_CONTENT));

        orb = new GlowOrbView(context);
        LayoutParams orbParams = new LayoutParams(dp(84), dp(84));
        orbParams.gravity = Gravity.CENTER_HORIZONTAL;
        orbParams.topMargin = dp(6);
        addView(orb, orbParams);

        statusView = new TextView(context);
        statusView.setTextColor(Color.WHITE);
        statusView.setTextSize(TypedValue.COMPLEX_UNIT_SP, 15f);
        statusView.setGravity(Gravity.CENTER);
        LayoutParams statusParams = new LayoutParams(LayoutParams.MATCH_PARENT, LayoutParams.WRAP_CONTENT);
        statusParams.topMargin = dp(4);
        addView(statusView, statusParams);

        transcriptView = new TextView(context);
        transcriptView.setTextColor(Color.parseColor("#B3E0F7FF"));
        transcriptView.setTextSize(TypedValue.COMPLEX_UNIT_SP, 13f);
        transcriptView.setGravity(Gravity.CENTER);
        transcriptView.setMaxLines(3);
        LayoutParams transcriptParams = new LayoutParams(LayoutParams.MATCH_PARENT, LayoutParams.WRAP_CONTENT);
        transcriptParams.topMargin = dp(6);
        addView(transcriptView, transcriptParams);

        refresh();
    }

    public void setOnCloseListener(Runnable listener) {
        onClose = listener;
    }

    private int dp(int value) {
        return Math.round(TypedValue.applyDimension(
                TypedValue.COMPLEX_UNIT_DIP, value, getResources().getDisplayMetrics()));
    }

    private void refresh() {
        statusView.setText(AssistUiState.getStatus());
        String transcript = AssistUiState.getTranscript();
        transcriptView.setText(transcript);
        transcriptView.setVisibility(transcript.isEmpty() ? GONE : VISIBLE);
        orb.setListening(AssistUiState.isListening());
    }

    @Override
    public void onAssistStateChanged() {
        post(this::refresh);
    }

    @Override
    protected void onAttachedToWindow() {
        super.onAttachedToWindow();
        AssistUiState.addListener(this);
        refresh();
    }

    @Override
    protected void onDetachedFromWindow() {
        AssistUiState.removeListener(this);
        super.onDetachedFromWindow();
    }
}
