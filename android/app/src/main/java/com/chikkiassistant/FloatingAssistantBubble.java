package com.chikkiassistant;

import android.animation.ValueAnimator;
import android.content.Context;
import android.graphics.Canvas;
import android.graphics.Paint;
import android.graphics.PixelFormat;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.os.Build;
import android.os.Handler;
import android.os.Looper;
import android.provider.Settings;
import android.util.TypedValue;
import android.view.Gravity;
import android.view.View;
import android.view.WindowManager;
import android.widget.LinearLayout;
import android.widget.TextView;

/**
 * Maya-style floating assistant bubble shown over other apps when the
 * wake word is heard in the background: glowing pill at the bottom of the
 * screen with an animated waveform and live status text. Tap opens the
 * full app; it hides itself shortly after the reply finishes speaking.
 */
public final class FloatingAssistantBubble {

    private static View bubbleView;
    private static WindowManager windowManager;
    private static TextView statusView;
    private static WaveformView waveform;
    private static Runnable pendingHide;

    private static final Handler HANDLER = new Handler(Looper.getMainLooper());

    private FloatingAssistantBubble() {
    }

    public static synchronized boolean isShowing() {
        return bubbleView != null;
    }

    public static synchronized void show(Context context, String status, Runnable onClick) {
        try {
            if (!Settings.canDrawOverlays(context)) {
                return;
            }
            if (bubbleView != null) {
                updateStatus(status);
                cancelPendingHide();
                return;
            }
            WindowManager wm = (WindowManager) context.getSystemService(Context.WINDOW_SERVICE);
            if (wm == null) {
                return;
            }
            windowManager = wm;

            LinearLayout root = new LinearLayout(context);
            root.setOrientation(LinearLayout.VERTICAL);
            int padH = dp(context, 16);
            int padV = dp(context, 10);
            root.setPadding(padH, padV, padH, padV);
            GradientDrawable bg = new GradientDrawable();
            bg.setColor(0xE60B1B33);
            bg.setCornerRadius(dp(context, 24));
            bg.setStroke(dp(context, 1), 0xFF22D3EE);
            root.setBackground(bg);
            root.setElevation(dp(context, 8));

            TextView title = new TextView(context);
            title.setText("Chikki");
            title.setTextColor(0xFF67E8F9);
            title.setTextSize(TypedValue.COMPLEX_UNIT_SP, 12);
            title.setGravity(Gravity.CENTER_HORIZONTAL);
            title.setTypeface(Typeface.DEFAULT_BOLD);

            waveform = new WaveformView(context);
            LinearLayout.LayoutParams waveLp = new LinearLayout.LayoutParams(
                    LinearLayout.LayoutParams.WRAP_CONTENT, dp(context, 26));
            waveLp.gravity = Gravity.CENTER_HORIZONTAL;
            waveform.setLayoutParams(waveLp);

            statusView = new TextView(context);
            statusView.setText(status);
            statusView.setTextColor(0xFFCBD5E1);
            statusView.setTextSize(TypedValue.COMPLEX_UNIT_SP, 12);
            statusView.setGravity(Gravity.CENTER_HORIZONTAL);

            root.addView(title);
            root.addView(waveform);
            root.addView(statusView);
            root.setOnClickListener(v -> {
                hide();
                if (onClick != null) {
                    onClick.run();
                }
            });

            int type = Build.VERSION.SDK_INT >= Build.VERSION_CODES.O
                    ? WindowManager.LayoutParams.TYPE_APPLICATION_OVERLAY
                    : WindowManager.LayoutParams.TYPE_PHONE;
            WindowManager.LayoutParams params = new WindowManager.LayoutParams(
                    WindowManager.LayoutParams.WRAP_CONTENT,
                    WindowManager.LayoutParams.WRAP_CONTENT,
                    type,
                    WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE,
                    PixelFormat.TRANSLUCENT);
            params.gravity = Gravity.BOTTOM | Gravity.CENTER_HORIZONTAL;
            params.y = dp(context, 28);
            wm.addView(root, params);
            bubbleView = root;
            waveform.startAnimation();
        } catch (Exception ignored) {
            // Overlay not available — caller falls back to the sheet activity
        }
    }

    public static synchronized void updateStatus(String status) {
        try {
            if (statusView != null) {
                statusView.setText(status);
            }
        } catch (Exception ignored) {
            // Bubble already gone
        }
    }

    public static synchronized void hideDelayed(long delayMs) {
        cancelPendingHide();
        pendingHide = FloatingAssistantBubble::hide;
        HANDLER.postDelayed(pendingHide, delayMs);
    }

    public static synchronized void hide() {
        cancelPendingHide();
        try {
            if (waveform != null) {
                waveform.stopAnimation();
            }
        } catch (Exception ignored) {
            // Animator already stopped
        }
        waveform = null;
        try {
            if (bubbleView != null && windowManager != null) {
                windowManager.removeView(bubbleView);
            }
        } catch (Exception ignored) {
            // Already removed
        }
        bubbleView = null;
        statusView = null;
        windowManager = null;
    }

    private static void cancelPendingHide() {
        if (pendingHide != null) {
            HANDLER.removeCallbacks(pendingHide);
            pendingHide = null;
        }
    }

    private static int dp(Context c, int v) {
        return Math.round(TypedValue.applyDimension(
                TypedValue.COMPLEX_UNIT_DIP, v, c.getResources().getDisplayMetrics()));
    }

    static class WaveformView extends View {
        private final Paint paint = new Paint(Paint.ANTI_ALIAS_FLAG);
        private ValueAnimator animator;
        private float phase = 0f;

        WaveformView(Context context) {
            super(context);
            paint.setColor(0xFF22D3EE);
            paint.setStyle(Paint.Style.FILL);
            setMinimumWidth(dp(context, 120));
        }

        void startAnimation() {
            stopAnimation();
            animator = ValueAnimator.ofFloat(0f, 1f);
            animator.setDuration(900);
            animator.setRepeatCount(ValueAnimator.INFINITE);
            animator.setRepeatMode(ValueAnimator.RESTART);
            animator.addUpdateListener(a -> {
                phase += 0.35f;
                invalidate();
            });
            animator.start();
        }

        void stopAnimation() {
            if (animator != null) {
                animator.cancel();
                animator = null;
            }
        }

        @Override
        protected void onDraw(Canvas canvas) {
            super.onDraw(canvas);
            int bars = 18;
            float w = getWidth();
            float h = getHeight();
            if (w <= 0 || h <= 0) {
                return;
            }
            float barW = w / (bars * 2f);
            float cx = w / 2f;
            paint.setColor(0xFF22D3EE);
            for (int i = 0; i < bars; i++) {
                float offset = i - (bars - 1) / 2f;
                float amp = (float) (0.35 + 0.65 * Math.abs(Math.sin(phase + offset * 0.55)));
                float barH = Math.max(3f, h * 0.8f * amp * (1f - Math.abs(offset) / (bars * 1.6f)));
                float x = cx + offset * barW * 2f;
                float corner = barW * 0.9f;
                canvas.drawRoundRect(
                        x - barW / 2f, (h - barH) / 2f,
                        x + barW / 2f, (h + barH) / 2f,
                        corner, corner, paint);
            }
        }
    }
}
