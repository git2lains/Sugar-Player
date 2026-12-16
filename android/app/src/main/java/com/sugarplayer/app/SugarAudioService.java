package com.sugarplayer.app;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Intent;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.media.MediaMetadata;
import android.media.session.MediaSession;
import android.media.session.PlaybackState;
import android.os.Build;
import android.os.IBinder;
import android.util.Base64;
import android.view.KeyEvent;

import androidx.annotation.Nullable;
import androidx.core.app.NotificationCompat;

public class SugarAudioService extends Service {
    public static final String CHANNEL_ID = "sugar_player_playback";
    public static final int NOTIFICATION_ID = 1001;

    public static final String ACTION_PLAY_PAUSE = "com.sugarplayer.app.ACTION_PLAY_PAUSE";
    public static final String ACTION_NEXT = "com.sugarplayer.app.ACTION_NEXT";
    public static final String ACTION_PREV = "com.sugarplayer.app.ACTION_PREV";

    private MediaSession mediaSession;
    private String currentTitle = "Sugar Player";
    private String currentArtist = "";
    private String currentLyric = "";
    private boolean isPlaying = false;
    private Bitmap currentCover = null;

    public interface CommandCallback {
        void onCommand(String action, long positionMs);
    }

    private static CommandCallback commandCallback;

    public static void setCommandCallback(CommandCallback callback) {
        commandCallback = callback;
    }

    @Override
    public void onCreate() {
        super.onCreate();
        createChannel();
        initMediaSession();
    }

    private void createChannel() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            NotificationChannel channel = new NotificationChannel(
                CHANNEL_ID,
                "Sugar Player Playback",
                NotificationManager.IMPORTANCE_LOW
            );
            channel.setDescription("Background audio playback, lock-screen cover, and notification lyrics");
            NotificationManager manager = getSystemService(NotificationManager.class);
            if (manager != null) {
                manager.createNotificationChannel(channel);
            }
        }
    }

    private void initMediaSession() {
        mediaSession = new MediaSession(this, "SugarPlayerSession");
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

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        if (intent != null && intent.getAction() != null) {
            String act = intent.getAction();
            if (ACTION_PLAY_PAUSE.equals(act) && commandCallback != null) {
                commandCallback.onCommand("toggle", 0);
            } else if (ACTION_NEXT.equals(act) && commandCallback != null) {
                commandCallback.onCommand("next", 0);
            } else if (ACTION_PREV.equals(act) && commandCallback != null) {
                commandCallback.onCommand("previous", 0);
            }
        } else if (intent != null) {
            if (intent.hasExtra("title")) currentTitle = intent.getStringExtra("title");
            if (intent.hasExtra("artist")) currentArtist = intent.getStringExtra("artist");
            if (intent.hasExtra("lyric")) currentLyric = intent.getStringExtra("lyric");
            if (intent.hasExtra("isPlaying")) isPlaying = intent.getBooleanExtra("isPlaying", false);
            long durationMs = intent.getLongExtra("durationMs", 0);
            long positionMs = intent.getLongExtra("positionMs", 0);
            String coverBase64 = intent.getStringExtra("coverBase64");
            if (coverBase64 != null && !coverBase64.isEmpty()) {
                try {
                    byte[] decoded = Base64.decode(coverBase64, Base64.DEFAULT);
                    currentCover = BitmapFactory.decodeByteArray(decoded, 0, decoded.length);
                } catch (Exception ignored) {}
            }
            updateMediaSession(durationMs, positionMs);
        }

        startForeground(NOTIFICATION_ID, buildNotification());
        return START_STICKY;
    }

    private void updateMediaSession(long durationMs, long positionMs) {
        if (mediaSession == null) return;
        MediaMetadata.Builder metaBuilder = new MediaMetadata.Builder()
            .putString(MediaMetadata.METADATA_KEY_TITLE, currentTitle)
            .putString(MediaMetadata.METADATA_KEY_ARTIST, currentArtist)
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

        PlaybackState state = new PlaybackState.Builder()
            .setActions(actions)
            .setState(
                isPlaying ? PlaybackState.STATE_PLAYING : PlaybackState.STATE_PAUSED,
                positionMs,
                1.0f
            )
            .build();
        mediaSession.setPlaybackState(state);
    }

    private Notification buildNotification() {
        Intent openIntent = new Intent(this, MainActivity.class);
        PendingIntent contentIntent = PendingIntent.getActivity(
            this,
            0,
            openIntent,
            PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT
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

        String subText = (currentLyric != null && !currentLyric.isEmpty()) ? currentLyric : currentArtist;

        NotificationCompat.Builder builder = new NotificationCompat.Builder(this, CHANNEL_ID)
            .setContentTitle(currentTitle)
            .setContentText(subText)
            .setSubText(currentArtist)
            .setSmallIcon(android.R.drawable.ic_media_play)
            .setContentIntent(contentIntent)
            .setOngoing(isPlaying)
            .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
            .addAction(android.R.drawable.ic_media_previous, "Previous", prevIntent)
            .addAction(
                isPlaying ? android.R.drawable.ic_media_pause : android.R.drawable.ic_media_play,
                isPlaying ? "Pause" : "Play",
                toggleIntent
            )
            .addAction(android.R.drawable.ic_media_next, "Next", nextIntent);

        if (currentCover != null) {
            builder.setLargeIcon(currentCover);
        }

        return builder.build();
    }

    @Override
    public void onDestroy() {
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
