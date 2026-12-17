package com.sugarplayer.app;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Intent;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.graphics.drawable.Icon;
import android.media.MediaMetadata;
import android.media.session.MediaSession;
import android.media.session.PlaybackState;
import android.os.Build;
import android.os.Bundle;
import android.os.IBinder;
import android.os.SystemClock;
import android.util.Base64;
import android.view.KeyEvent;

import androidx.annotation.NonNull;
import androidx.annotation.Nullable;

public class SugarAudioService extends Service {
    public static final String CHANNEL_ID = "sugar_player_playback";
    public static final int NOTIFICATION_ID = 1001;

    public static final String ACTION_UNLOCK_LYRICS = "com.sugarplayer.app.ACTION_UNLOCK_LYRICS";
    public static final String ACTION_PLAY_PAUSE = "com.sugarplayer.app.ACTION_PLAY_PAUSE";
    public static final String ACTION_NEXT = "com.sugarplayer.app.ACTION_NEXT";
    public static final String ACTION_PREV = "com.sugarplayer.app.ACTION_PREV";
    public static final String ACTION_EXIT_APP = "com.sugarplayer.app.ACTION_EXIT_APP";
    public static final String ACTION_UPDATE_LYRIC_CONFIG = "com.sugarplayer.app.ACTION_UPDATE_LYRIC_CONFIG";

    private static final String CUSTOM_UNLOCK_LYRICS = "sugar_unlock_lyrics";
    private static final String CUSTOM_EXIT_APP = "sugar_exit_app";

    private MediaSession mediaSession;
    private SugarDesktopLyricOverlay desktopOverlay;
    private String currentTitle = "Sugar Player";
    private String currentArtist = "";
    private String currentAlbum = "";
    private String currentLyric = "";
    private boolean isPlaying = false;
    private long lastDurationMs = 0;
    private Bitmap currentCover = null;
    private boolean foregroundStarted = false;
    private static volatile Bitmap pendingCoverBitmap = null;

    public static void setPendingCoverBitmap(@Nullable Bitmap bmp) {
        pendingCoverBitmap = bmp;
    }

    public interface CommandCallback {
        void onCommand(String action, long positionMs);
    }

    private static CommandCallback commandCallback;
    private static SugarDesktopLyricOverlay.OverlayListener overlayListener;

    public static void setCommandCallback(CommandCallback callback) {
        commandCallback = callback;
    }

    public static void setOverlayListener(SugarDesktopLyricOverlay.OverlayListener listener) {
        overlayListener = listener;
    }

    @Override
    public void onCreate() {
        super.onCreate();
        createChannel();
        initMediaSession();
        desktopOverlay = new SugarDesktopLyricOverlay(this);
        desktopOverlay.setListener(new SugarDesktopLyricOverlay.OverlayListener() {
            @Override
            public void onLockedFromOverlay() {
                if (overlayListener != null) overlayListener.onLockedFromOverlay();
            }

            @Override
            public void onUnlockedFromOverlay() {
                if (overlayListener != null) overlayListener.onUnlockedFromOverlay();
            }

            @Override
            public void onClosedFromOverlay() {
                if (overlayListener != null) overlayListener.onClosedFromOverlay();
            }
        });
    }

    private void createChannel() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            NotificationChannel channel = new NotificationChannel(
                CHANNEL_ID,
                "Sugar Player Playback",
                NotificationManager.IMPORTANCE_LOW
            );
            channel.setDescription("Media playback controls, unlock lyrics, and lock-screen artwork");
            channel.setShowBadge(false);
            NotificationManager manager = getSystemService(NotificationManager.class);
            if (manager != null) {
                manager.createNotificationChannel(channel);
            }
        }
    }

    private void initMediaSession() {
        mediaSession = new MediaSession(this, "SugarPlayerSession");
        mediaSession.setFlags(
            MediaSession.FLAG_HANDLES_MEDIA_BUTTONS | MediaSession.FLAG_HANDLES_TRANSPORT_CONTROLS
        );
        mediaSession.setCallback(new MediaSession.Callback() {
            @Override
            public void onPlay() {
                if (commandCallback != null) commandCallback.onCommand("play", 0);
            }

            @Override
            public void onPause() {
                if (commandCallback != null) commandCallback.onCommand("pause", 0);
            }

            @Override
            public void onSkipToNext() {
                if (commandCallback != null) commandCallback.onCommand("next", 0);
            }

            @Override
            public void onSkipToPrevious() {
                if (commandCallback != null) commandCallback.onCommand("previous", 0);
            }

            @Override
            public void onSeekTo(long pos) {
                if (commandCallback != null) commandCallback.onCommand("seek", pos);
            }

            @Override
            public void onCustomAction(@NonNull String action, @Nullable Bundle extras) {
                if (CUSTOM_UNLOCK_LYRICS.equals(action)) {
                    handleUnlockLyrics();
                } else if (CUSTOM_EXIT_APP.equals(action)) {
                    handleExitApplication();
                }
            }

            @Override
            public boolean onMediaButtonEvent(Intent mediaButtonIntent) {
                KeyEvent keyEvent = mediaButtonIntent.getParcelableExtra(Intent.EXTRA_KEY_EVENT);
                if (keyEvent != null && keyEvent.getAction() == KeyEvent.ACTION_DOWN) {
                    int code = keyEvent.getKeyCode();
                    if (code == KeyEvent.KEYCODE_HEADSETHOOK || code == KeyEvent.KEYCODE_MEDIA_PLAY_PAUSE) {
                        if (commandCallback != null) commandCallback.onCommand("toggle", 0);
                        return true;
                    } else if (code == KeyEvent.KEYCODE_MEDIA_NEXT) {
                        if (commandCallback != null) commandCallback.onCommand("next", 0);
                        return true;
                    } else if (code == KeyEvent.KEYCODE_MEDIA_PREVIOUS) {
                        if (commandCallback != null) commandCallback.onCommand("previous", 0);
                        return true;
                    }
                }
                return super.onMediaButtonEvent(mediaButtonIntent);
            }
        });
        mediaSession.setActive(true);
    }

    private void handleUnlockLyrics() {
        if (desktopOverlay != null) {
            desktopOverlay.unlockFromNotification();
        }
    }

    private void handleExitApplication() {
        if (commandCallback != null) {
            commandCallback.onCommand("pause", 0);
        }
        if (desktopOverlay != null) {
            desktopOverlay.detach();
        }
        if (mediaSession != null) {
            mediaSession.setActive(false);
            mediaSession.release();
            mediaSession = null;
        }
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.N) {
            stopForeground(STOP_FOREGROUND_REMOVE);
        } else {
            stopForeground(true);
        }
        foregroundStarted = false;
        stopSelf();
        MainActivity.exitApplication();
    }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        if (intent == null) {
            ensureForegroundNotification();
            return START_STICKY;
        }

        String act = intent.getAction();
        if (ACTION_UNLOCK_LYRICS.equals(act)) {
            handleUnlockLyrics();
            return START_STICKY;
        } else if (ACTION_EXIT_APP.equals(act)) {
            handleExitApplication();
            return START_NOT_STICKY;
        } else if (ACTION_PLAY_PAUSE.equals(act)) {
            if (commandCallback != null) commandCallback.onCommand("toggle", 0);
            return START_STICKY;
        } else if (ACTION_NEXT.equals(act)) {
            if (commandCallback != null) commandCallback.onCommand("next", 0);
            return START_STICKY;
        } else if (ACTION_PREV.equals(act)) {
            if (commandCallback != null) commandCallback.onCommand("previous", 0);
            return START_STICKY;
        } else if (ACTION_UPDATE_LYRIC_CONFIG.equals(act)) {
            desktopOverlay.updateConfig(
                intent.getStringExtra("lyric"),
                intent.getStringExtra("translation"),
                intent.getBooleanExtra("enabled", false),
                intent.getBooleanExtra("locked", false),
                intent.getBooleanExtra("solidBackground", false),
                intent.getStringExtra("backgroundColor"),
                intent.getFloatExtra("backgroundOpacity", 0.65f),
                intent.getStringExtra("textColor"),
                intent.getStringExtra("highlightColor"),
                intent.getIntExtra("fontSize", 20)
            );
            ensureForegroundNotification();
            return START_STICKY;
        }

        boolean shouldNotify = !foregroundStarted;
        if (intent.hasExtra("title")) {
            String newTitle = intent.getStringExtra("title");
            if (newTitle != null && !newTitle.equals(currentTitle)) {
                currentTitle = newTitle;
                shouldNotify = true;
            }
        }
        if (intent.hasExtra("artist")) {
            String newArtist = intent.getStringExtra("artist");
            if (newArtist != null && !newArtist.equals(currentArtist)) {
                currentArtist = newArtist;
                shouldNotify = true;
            }
        }
        if (intent.hasExtra("album")) {
            String newAlbum = intent.getStringExtra("album");
            if (newAlbum != null && !newAlbum.equals(currentAlbum)) {
                currentAlbum = newAlbum;
                shouldNotify = true;
            }
        }
        if (intent.hasExtra("isPlaying")) {
            boolean newPlaying = intent.getBooleanExtra("isPlaying", false);
            if (newPlaying != isPlaying) {
                isPlaying = newPlaying;
                shouldNotify = true;
            }
        }
        if (intent.hasExtra("lyric")) {
            String newLyric = intent.getStringExtra("lyric");
            if (newLyric != null && !newLyric.equals(currentLyric)) {
                currentLyric = newLyric;
                desktopOverlay.updateLyricTextOnly(currentLyric, null);
            }
        }

        long durationMs = intent.getLongExtra("durationMs", lastDurationMs);
        if (durationMs > 0) lastDurationMs = durationMs;
        long positionMs = intent.getLongExtra("positionMs", 0);

        if (intent.getBooleanExtra("hasCoverBitmap", false)) {
            Bitmap bmp = pendingCoverBitmap;
            if (bmp != null && !bmp.isRecycled()) {
                currentCover = bmp;
                shouldNotify = true;
            }
        } else if (intent.getBooleanExtra("clearCover", false)) {
            if (currentCover != null) {
                currentCover = null;
                shouldNotify = true;
            }
        }

        updateMediaSession(lastDurationMs, positionMs);

        if (!foregroundStarted) {
            startForeground(NOTIFICATION_ID, buildMediaStyleNotification());
            foregroundStarted = true;
        } else if (shouldNotify) {
            NotificationManager manager = getSystemService(NotificationManager.class);
            if (manager != null) {
                manager.notify(NOTIFICATION_ID, buildMediaStyleNotification());
            }
        }
        return START_STICKY;
    }

    private void ensureForegroundNotification() {
        if (!foregroundStarted) {
            startForeground(NOTIFICATION_ID, buildMediaStyleNotification());
            foregroundStarted = true;
        }
    }

    private void updateMediaSession(long durationMs, long positionMs) {
        if (mediaSession == null) return;
        MediaMetadata.Builder metaBuilder = new MediaMetadata.Builder()
            .putString(MediaMetadata.METADATA_KEY_TITLE, currentTitle)
            .putString(MediaMetadata.METADATA_KEY_ARTIST, currentArtist)
            .putString(MediaMetadata.METADATA_KEY_ALBUM, currentAlbum)
            .putLong(MediaMetadata.METADATA_KEY_DURATION, durationMs);

        if (currentCover != null) {
            metaBuilder.putBitmap(MediaMetadata.METADATA_KEY_ALBUM_ART, currentCover);
        }
        mediaSession.setMetadata(metaBuilder.build());

        long actions = PlaybackState.ACTION_PLAY
            | PlaybackState.ACTION_PAUSE
            | PlaybackState.ACTION_PLAY_PAUSE
            | PlaybackState.ACTION_SKIP_TO_NEXT
            | PlaybackState.ACTION_SKIP_TO_PREVIOUS
            | PlaybackState.ACTION_SEEK_TO;

        PlaybackState.Builder stateBuilder = new PlaybackState.Builder()
            .setActions(actions)
            .setState(
                isPlaying ? PlaybackState.STATE_PLAYING : PlaybackState.STATE_PAUSED,
                positionMs,
                isPlaying ? 1.0f : 0.0f,
                SystemClock.elapsedRealtime()
            );

        // Android 13+ SystemUI MediaStyle custom slots: Unlock Lyrics (left of prev) & Exit (right of next)
        stateBuilder.addCustomAction(
            new PlaybackState.CustomAction.Builder(
                CUSTOM_UNLOCK_LYRICS,
                "Unlock Lyrics",
                R.drawable.ic_media_unlock
            ).build()
        );
        stateBuilder.addCustomAction(
            new PlaybackState.CustomAction.Builder(
                CUSTOM_EXIT_APP,
                "Exit",
                R.drawable.ic_media_close
            ).build()
        );

        mediaSession.setPlaybackState(stateBuilder.build());
    }

    @SuppressWarnings("deprecation")
    private Notification buildMediaStyleNotification() {
        Intent openIntent = new Intent(this, MainActivity.class);
        PendingIntent contentIntent = PendingIntent.getActivity(
            this,
            0,
            openIntent,
            PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT
        );

        PendingIntent unlockIntent = PendingIntent.getService(
            this, 4, new Intent(this, SugarAudioService.class).setAction(ACTION_UNLOCK_LYRICS),
            PendingIntent.FLAG_IMMUTABLE
        );
        PendingIntent prevIntent = PendingIntent.getService(
            this, 1, new Intent(this, SugarAudioService.class).setAction(ACTION_PREV),
            PendingIntent.FLAG_IMMUTABLE
        );
        PendingIntent toggleIntent = PendingIntent.getService(
            this, 2, new Intent(this, SugarAudioService.class).setAction(ACTION_PLAY_PAUSE),
            PendingIntent.FLAG_IMMUTABLE
        );
        PendingIntent nextIntent = PendingIntent.getService(
            this, 3, new Intent(this, SugarAudioService.class).setAction(ACTION_NEXT),
            PendingIntent.FLAG_IMMUTABLE
        );
        PendingIntent exitIntent = PendingIntent.getService(
            this, 5, new Intent(this, SugarAudioService.class).setAction(ACTION_EXIT_APP),
            PendingIntent.FLAG_IMMUTABLE
        );

        Notification.Builder builder = Build.VERSION.SDK_INT >= Build.VERSION_CODES.O
            ? new Notification.Builder(this, CHANNEL_ID)
            : new Notification.Builder(this);

        Notification.Action unlockAction = new Notification.Action.Builder(
            Icon.createWithResource(this, R.drawable.ic_media_unlock),
            "Unlock",
            unlockIntent
        ).build();

        Notification.Action prevAction = new Notification.Action.Builder(
            Icon.createWithResource(this, R.drawable.ic_media_prev),
            "Previous",
            prevIntent
        ).build();

        Notification.Action toggleAction = new Notification.Action.Builder(
            Icon.createWithResource(
                this,
                isPlaying ? R.drawable.ic_media_pause : R.drawable.ic_media_play
            ),
            isPlaying ? "Pause" : "Play",
            toggleIntent
        ).build();

        Notification.Action nextAction = new Notification.Action.Builder(
            Icon.createWithResource(this, R.drawable.ic_media_next),
            "Next",
            nextIntent
        ).build();

        Notification.Action exitAction = new Notification.Action.Builder(
            Icon.createWithResource(this, R.drawable.ic_media_close),
            "Exit",
            exitIntent
        ).build();

        Notification.MediaStyle mediaStyle = new Notification.MediaStyle()
            .setMediaSession(mediaSession.getSessionToken())
            .setShowActionsInCompactView(1, 2, 3);

        // Action order: [0: Unlock] [1: Prev] [2: Play/Pause] [3: Next] [4: Exit X]
        builder
            .setContentTitle(currentTitle)
            .setContentText(currentArtist)
            .setSubText(currentAlbum)
            .setSmallIcon(R.drawable.ic_music_note)
            .setContentIntent(contentIntent)
            .setOngoing(isPlaying)
            .setVisibility(Notification.VISIBILITY_PUBLIC)
            .addAction(unlockAction)
            .addAction(prevAction)
            .addAction(toggleAction)
            .addAction(nextAction)
            .addAction(exitAction)
            .setStyle(mediaStyle);

        if (currentCover != null) {
            builder.setLargeIcon(currentCover);
        }

        return builder.build();
    }

    @Override
    public void onDestroy() {
        if (desktopOverlay != null) {
            desktopOverlay.detach();
        }
        if (mediaSession != null) {
            mediaSession.release();
        }
        super.onDestroy();
    }

    @Nullable
    @Override
    public IBinder onBind(Intent intent) {
        return null;
    }
}
