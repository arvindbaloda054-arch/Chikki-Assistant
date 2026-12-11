package com.chikki_assistant;

import android.animation.ValueAnimator;
import android.content.Context;
import android.graphics.Canvas;
import android.graphics.Color;
import android.graphics.Paint;
import android.view.View;
import android.view.animation.AccelerateDecelerateInterpolator;

/**
 * Animated glowing orb used in the assistant sheet.
 */
public class GlowOrbView extends View {

    private final Paint paint = new Paint(Paint.ANTI_ALIAS_FLAG);
    private ValueAnimator animator;
    private float phase = 0f;
    private boolean listening = true;

    public GlowOrbView(Context context) {
        super(context);
        paint.setStyle(Paint.Style.FILL);
    }

    public void setListening(boolean isListening) {
        listening = isListening;
        if (isListening) {
            start();
        } else {
            stop();
        }
    }

    private void start() {
        if (animator != null && animator.isRunning()) {
            return;
        }
        animator = ValueAnimator.ofFloat(0f, 1f);
        animator.setDuration(1200L);
        animator.setRepeatCount(ValueAnimator.INFINITE);
        animator.setInterpolator(new AccelerateDecelerateInterpolator());
        animator.addUpdateListener(animation -> {
            phase = (float) animation.getAnimatedValue();
            invalidate();
        });
        animator.start();
    }

    private void stop() {
        if (animator != null) {
            animator.cancel();
            animator = null;
        }
        phase = 0f;
        invalidate();
    }

    @Override
    protected void onDraw(Canvas canvas) {
        super.onDraw(canvas);
        float cx = getWidth() / 2f;
        float cy = getHeight() / 2f;
        float base = Math.min(cx, cy) * 0.45f;
        int[] colors = {Color.parseColor("#00F0FF"), Color.parseColor("#7C4DFF"), Color.parseColor("#00E5A0")};

        for (int i = 0; i < 3; i++) {
            float pulse = (float) (0.5 + 0.5 * Math.sin(phase * 2 * Math.PI + i * 1.2));
            float radius = base * (1f + 0.35f * pulse) * (1f - i * 0.22f);
            paint.setColor(colors[i]);
            paint.setAlpha((int) Math.min(255, 90 + 120 * pulse));
            canvas.drawCircle(cx, cy, radius, paint);
        }

        paint.setColor(Color.WHITE);
        paint.setAlpha(220);
        canvas.drawCircle(cx, cy, base * 0.28f, paint);
    }

    @Override
    protected void onAttachedToWindow() {
        super.onAttachedToWindow();
        if (listening) {
            start();
        }
    }

    @Override
    protected void onDetachedFromWindow() {
        stop();
        super.onDetachedFromWindow();
    }
}
