package com.sugarplayer.app;

import android.content.Context;
import android.graphics.Color;
import android.graphics.PixelFormat;
import android.graphics.drawable.GradientDrawable;
import android.os.Build;
import android.os.Handler;
import android.os.Looper;
import android.provider.Settings;
import android.util.TypedValue;
import android.view.Gravity;
import android.view.MotionEvent;
import android.view.View;
import android.view.WindowManager;
import android.widget.LinearLayout;
import android.widget.TextView;

public class SugarDesktopLyricOverlay {
    public interface OverlayListener {
        void onLockedFromOverlay();
        void onUnlockedFromOverlay();
        void onClosedFromOverlay();
    }

    private final Context context;
    private final WindowManager windowManager;
    private final Handler mainHandler = new Handler(Looper.getMainLooper());
    private OverlayListener listener;

    private LinearLayout rootView;
    private LinearLayout toolbarView;
    private TextView mainLyricView;
    private TextView transLyricView;
    private WindowManager.LayoutParams params;
    private boolean isAttached = false;

    private String lyric = "Sugar Player";
    private String translation = "";
    private boolean enabled = false;
    private boolean locked = false;
    private boolean solidBackground = false;
    private String backgroundColor = "#1a2436";
    private float backgroundOpacity = 0.65f;
    private String textColor = "#e2e8f0";
    private String highlightColor = "#ffffff";
    private int fontSize = 20;

    public SugarDesktopLyricOverlay(Context context) {
        this.context = context.getApplicationContext();
        this.windowManager = (WindowManager) this.context.getSystemService(Context.WINDOW_SERVICE);
    }

    public void setListener(OverlayListener listener) {
        this.listener = listener;
    }

    public boolean canDrawOverlays() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
            return Settings.canDrawOverlays(context);
        }
        return true;
    }

    public void updateConfig(
        String lyric,
        String translation,
        boolean enabled,
        boolean locked,
        boolean solidBackground,
        String backgroundColor,
        float backgroundOpacity,
        String textColor,
        String highlightColor,
        int fontSize
    ) {
        if (lyric != null && !lyric.isEmpty()) this.lyric = lyric;
        this.translation = translation != null ? translation : "";
        this.enabled = enabled;
        this.locked = locked;
        this.solidBackground = solidBackground;
        if (backgroundColor != null && !backgroundColor.isEmpty()) this.backgroundColor = backgroundColor;
        this.backgroundOpacity = Math.max(0f, Math.min(1f, backgroundOpacity));
        if (textColor != null && !textColor.isEmpty()) this.textColor = textColor;
        if (highlightColor != null && !highlightColor.isEmpty()) this.highlightColor = highlightColor;
        this.fontSize = Math.max(12, Math.min(40, fontSize));

        mainHandler.post(this::applyOnMainThread);
    }

    public void unlockFromNotification() {
        this.locked = false;
        mainHandler.post(() -> {
            if (enabled && canDrawOverlays()) {
                if (!isAttached) createAndAttach();
                refreshAppearance();
            }
            if (listener != null) listener.onUnlockedFromOverlay();
        });
    }

    public void updateLyricTextOnly(String lyric, String translation) {
        if (lyric != null && !lyric.isEmpty()) this.lyric = lyric;
        if (translation != null) this.translation = translation;
        if (!enabled || !isAttached) return;
        mainHandler.post(() -> {
            if (mainLyricView != null) mainLyricView.setText(this.lyric);
            if (transLyricView != null) {
                if (this.translation != null && !this.translation.isEmpty()) {
                    transLyricView.setText(this.translation);
                    transLyricView.setVisibility(View.VISIBLE);
                } else {
                    transLyricView.setVisibility(View.GONE);
                }
            }
        });
    }

    private void applyOnMainThread() {
        if (!enabled || !canDrawOverlays()) {
            detach();
            return;
        }
        if (!isAttached) {
            createAndAttach();
        }
        refreshAppearance();
    }

    private void createAndAttach() {
        if (windowManager == null) return;
        int overlayType = Build.VERSION.SDK_INT >= Build.VERSION_CODES.O
            ? WindowManager.LayoutParams.TYPE_APPLICATION_OVERLAY
            : WindowManager.LayoutParams.TYPE_PHONE;

        params = new WindowManager.LayoutParams(
            WindowManager.LayoutParams.WRAP_CONTENT,
            WindowManager.LayoutParams.WRAP_CONTENT,
            overlayType,
            buildFlags(),
            PixelFormat.TRANSLUCENT
        );
        params.gravity = Gravity.TOP | Gravity.CENTER_HORIZONTAL;
        params.x = 0;
        params.y = dp(72);

        rootView = new LinearLayout(context);
        rootView.setOrientation(LinearLayout.VERTICAL);
        rootView.setGravity(Gravity.CENTER_HORIZONTAL);
        rootView.setPadding(dp(18), dp(10), dp(18), dp(10));

        // Toolbar (visible only when unlocked)
        toolbarView = new LinearLayout(context);
        toolbarView.setOrientation(LinearLayout.HORIZONTAL);
        toolbarView.setGravity(Gravity.CENTER_VERTICAL);
        toolbarView.setPadding(0, 0, 0, dp(4));

        TextView lockBtn = new TextView(context);
        lockBtn.setText("Lock");
        lockBtn.setTextColor(Color.WHITE);
        lockBtn.setTextSize(TypedValue.COMPLEX_UNIT_SP, 11);
        lockBtn.setPadding(dp(8), dp(2), dp(8), dp(2));
        lockBtn.setBackground(pillBg(Color.argb(90, 255, 255, 255)));
        lockBtn.setOnClickListener(v -> {
            this.locked = true;
            refreshAppearance();
            if (listener != null) listener.onLockedFromOverlay();
        });

        TextView closeBtn = new TextView(context);
        closeBtn.setText("Close");
        closeBtn.setTextColor(Color.WHITE);
        closeBtn.setTextSize(TypedValue.COMPLEX_UNIT_SP, 11);
        closeBtn.setPadding(dp(8), dp(2), dp(8), dp(2));
        LinearLayout.LayoutParams closeLp = new LinearLayout.LayoutParams(
            LinearLayout.LayoutParams.WRAP_CONTENT,
            LinearLayout.LayoutParams.WRAP_CONTENT
        );
        closeLp.leftMargin = dp(8);
        closeBtn.setLayoutParams(closeLp);
        closeBtn.setBackground(pillBg(Color.argb(90, 255, 255, 255)));
        closeBtn.setOnClickListener(v -> {
            this.enabled = false;
            detach();
            if (listener != null) listener.onClosedFromOverlay();
        });

        toolbarView.addView(lockBtn);
        toolbarView.addView(closeBtn);
        rootView.addView(toolbarView);

        mainLyricView = new TextView(context);
        mainLyricView.setGravity(Gravity.CENTER);
        mainLyricView.setMaxWidth(dp(340));
        mainLyricView.setShadowLayer(8f, 0f, 2f, Color.argb(210, 0, 0, 0));
        rootView.addView(mainLyricView);

        transLyricView = new TextView(context);
        transLyricView.setGravity(Gravity.CENTER);
        transLyricView.setMaxWidth(dp(340));
        transLyricView.setShadowLayer(6f, 0f, 1.5f, Color.argb(190, 0, 0, 0));
        LinearLayout.LayoutParams transLp = new LinearLayout.LayoutParams(
            LinearLayout.LayoutParams.WRAP_CONTENT,
            LinearLayout.LayoutParams.WRAP_CONTENT
        );
        transLp.topMargin = dp(3);
        transLyricView.setLayoutParams(transLp);
        rootView.addView(transLyricView);

        // Dragging support when unlocked
        rootView.setOnTouchListener(new View.OnTouchListener() {
            private int startX, startY;
            private float touchX, touchY;

            @Override
            public boolean onTouch(View v, MotionEvent event) {
                if (locked || params == null) return false;
                switch (event.getAction()) {
                    case MotionEvent.ACTION_DOWN:
                        startX = params.x;
                        startY = params.y;
                        touchX = event.getRawX();
                        touchY = event.getRawY();
                        return true;
                    case MotionEvent.ACTION_MOVE:
                        params.x = startX + (int) (event.getRawX() - touchX);
                        params.y = Math.max(0, startY + (int) (event.getRawY() - touchY));
                        try {
                            windowManager.updateViewLayout(rootView, params);
                        } catch (Exception ignored) {}
                        return true;
                    default:
                        return false;
                }
            }
        });

        try {
            windowManager.addView(rootView, params);
            isAttached = true;
        } catch (Exception ignored) {
            isAttached = false;
        }
    }

    private void refreshAppearance() {
        if (!isAttached || rootView == null || params == null) return;

        params.flags = buildFlags();
        try {
            windowManager.updateViewLayout(rootView, params);
        } catch (Exception ignored) {}

        toolbarView.setVisibility(locked ? View.GONE : View.VISIBLE);

        if (solidBackground || !locked) {
            int parsedBg = parseColorSafe(backgroundColor, Color.rgb(26, 36, 54));
            float effectiveAlpha = solidBackground ? backgroundOpacity : Math.max(0.28f, backgroundOpacity * 0.55f);
            int alphaByte = Math.round(effectiveAlpha * 255f);
            int bgWithAlpha = Color.argb(alphaByte, Color.red(parsedBg), Color.green(parsedBg), Color.blue(parsedBg));
            GradientDrawable gd = new GradientDrawable();
            gd.setColor(bgWithAlpha);
            gd.setCornerRadius(dp(14));
            if (!locked) {
                gd.setStroke(dp(1), Color.argb(65, 255, 255, 255));
            }
            rootView.setBackground(gd);
        } else {
            // Salt-Player-style pure floating lyrics when locked & solidBackground=false
            rootView.setBackground(null);
        }

        mainLyricView.setText(lyric);
        mainLyricView.setTextColor(parseColorSafe(highlightColor, Color.WHITE));
        mainLyricView.setTextSize(TypedValue.COMPLEX_UNIT_SP, fontSize);

        if (translation != null && !translation.isEmpty()) {
            transLyricView.setText(translation);
            transLyricView.setTextColor(parseColorSafe(textColor, Color.LTGRAY));
            transLyricView.setTextSize(TypedValue.COMPLEX_UNIT_SP, Math.max(11, Math.round(fontSize * 0.75f)));
            transLyricView.setVisibility(View.VISIBLE);
        } else {
            transLyricView.setVisibility(View.GONE);
        }
    }

    private int buildFlags() {
        int base = WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE
            | WindowManager.LayoutParams.FLAG_LAYOUT_IN_SCREEN;
        if (locked) {
            base |= WindowManager.LayoutParams.FLAG_NOT_TOUCHABLE;
        }
        return base;
    }

    public void detach() {
        if (isAttached && rootView != null && windowManager != null) {
            try {
                windowManager.removeView(rootView);
            } catch (Exception ignored) {}
        }
        isAttached = false;
        rootView = null;
    }

    private GradientDrawable pillBg(int color) {
        GradientDrawable d = new GradientDrawable();
        d.setColor(color);
        d.setCornerRadius(dp(8));
        return d;
    }

    private int parseColorSafe(String hex, int fallback) {
        try {
            return Color.parseColor(hex);
        } catch (Exception e) {
            return fallback;
        }
    }

    private int dp(int v) {
        return Math.round(v * context.getResources().getDisplayMetrics().density);
    }
}
