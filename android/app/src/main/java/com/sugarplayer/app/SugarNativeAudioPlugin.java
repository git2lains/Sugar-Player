package com.sugarplayer.app;

import android.Manifest;
import android.app.Activity;
import android.content.ContentResolver;
import android.content.ContentUris;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.database.Cursor;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.media.MediaExtractor;
import android.media.MediaFormat;
import android.net.Uri;
import android.os.Build;
import android.provider.DocumentsContract;
import android.provider.MediaStore;
import android.provider.Settings;
import android.util.Base64;

import androidx.activity.result.ActivityResult;
import androidx.core.content.ContextCompat;

import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.ActivityCallback;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;

import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.nio.ByteBuffer;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.atomic.AtomicInteger;

@CapacitorPlugin(
    name = "SugarNativeAudio",
    permissions = {
        @Permission(
            alias = "audio",
            strings = {
                Manifest.permission.READ_MEDIA_AUDIO,
                Manifest.permission.READ_EXTERNAL_STORAGE
            }
        ),
        @Permission(
            alias = "notifications",
            strings = { Manifest.permission.POST_NOTIFICATIONS }
        )
    }
)
public class SugarNativeAudioPlugin extends Plugin {

    private final ExecutorService ioExecutor = Executors.newSingleThreadExecutor();
    private final AtomicInteger headerReadSeq = new AtomicInteger(0);
    private static SugarNativeAudioPlugin activeInstance = null;

    public static boolean dispatchBackPressed() {
        SugarNativeAudioPlugin inst = activeInstance;
        if (inst != null && inst.hasListeners("backPressed")) {
            inst.notifyListeners("backPressed", new JSObject());
            return true;
        }
        return false;
    }

    private static final List<String> EXCLUDED_PATH_FRAGMENTS = Arrays.asList(
        "/android/data/",
        "/android/obb/",
        "/notifications/",
        "/ringtones/",
        "/alarms/",
        "/ui/",
        "/tencent/",
        "/micromsg/",
        "/wechat/",
        "/whatsapp/",
        "/telegram/",
        "/dingtalk/",
        "/feishu/",
        "/record/",
        "/recordings/",
        "/sound_recorder/",
        "/callrecordings/",
        "/cache/",
        "/temp/",
        "/.thumbnails/"
    );

    @Override
    public void load() {
        super.load();
        activeInstance = this;
        SugarAudioService.setCommandCallback((action, posMs) -> {
            JSObject data = new JSObject();
            data.put("action", action);
            data.put("position", posMs / 1000.0);
            notifyListeners("mediaCommand", data);
        });
        SugarAudioService.setOverlayListener(new SugarDesktopLyricOverlay.OverlayListener() {
            @Override
            public void onLockedFromOverlay() {
                JSObject data = new JSObject();
                data.put("action", "locked");
                notifyListeners("overlayLyricEvent", data);
            }

            @Override
            public void onUnlockedFromOverlay() {
                JSObject data = new JSObject();
                data.put("action", "unlocked");
                notifyListeners("overlayLyricEvent", data);
            }

            @Override
            public void onClosedFromOverlay() {
                JSObject data = new JSObject();
                data.put("action", "closed");
                notifyListeners("overlayLyricEvent", data);
            }
        });
    }

    private boolean hasAudioPermission() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            return ContextCompat.checkSelfPermission(getContext(), Manifest.permission.READ_MEDIA_AUDIO)
                == PackageManager.PERMISSION_GRANTED;
        }
        return ContextCompat.checkSelfPermission(getContext(), Manifest.permission.READ_EXTERNAL_STORAGE)
            == PackageManager.PERMISSION_GRANTED;
    }

    @PluginMethod
    public void checkAudioPermissions(PluginCall call) {
        boolean granted = hasAudioPermission();
        JSObject ret = new JSObject();
        ret.put("granted", granted);
        ret.put("status", granted ? "granted" : "prompt");
        call.resolve(ret);
    }

    @PluginMethod
    public void requestAudioPermissions(PluginCall call) {
        if (hasAudioPermission()) {
            JSObject ret = new JSObject();
            ret.put("granted", true);
            ret.put("status", "granted");
            call.resolve(ret);
            return;
        }
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            requestPermissionForAliases(new String[]{"audio", "notifications"}, call, "audioPermCallback");
        } else {
            requestPermissionForAlias("audio", call, "audioPermCallback");
        }
    }

    @PermissionCallback
    private void audioPermCallback(PluginCall call) {
        boolean granted = hasAudioPermission();
        JSObject ret = new JSObject();
        ret.put("granted", granted);
        ret.put("status", granted ? "granted" : "denied");
        call.resolve(ret);
    }

    @PluginMethod
    public void checkOverlayPermission(PluginCall call) {
        boolean granted = Build.VERSION.SDK_INT < Build.VERSION_CODES.M
            || Settings.canDrawOverlays(getContext());
        JSObject ret = new JSObject();
        ret.put("granted", granted);
        call.resolve(ret);
    }

    @PluginMethod
    public void requestOverlayPermission(PluginCall call) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M && !Settings.canDrawOverlays(getContext())) {
            Intent intent = new Intent(
                Settings.ACTION_MANAGE_OVERLAY_PERMISSION,
                Uri.parse("package:" + getContext().getPackageName())
            );
            intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            getContext().startActivity(intent);
            JSObject ret = new JSObject();
            ret.put("granted", false);
            call.resolve(ret);
            return;
        }
        JSObject ret = new JSObject();
        ret.put("granted", true);
        call.resolve(ret);
    }

    private boolean isNonMusicPath(String rawPath) {
        if (rawPath == null || rawPath.isEmpty()) return false;
        String lower = rawPath.toLowerCase().replace('\\', '/');
        for (String frag : EXCLUDED_PATH_FRAGMENTS) {
            if (lower.contains(frag)) return true;
        }
        // Skip hidden folders or macOS AppleDouble files (._*)
        String[] parts = lower.split("/");
        for (String seg : parts) {
            if (seg.startsWith(".") && seg.length() > 1) return true;
        }
        return false;
    }

    @PluginMethod
    public void minimizeApp(PluginCall call) {
        MainActivity.moveToBackground();
        call.resolve();
    }

    @PluginMethod
    public void pickScanFolder(PluginCall call) {
        Intent intent = new Intent(Intent.ACTION_OPEN_DOCUMENT_TREE);
        intent.addFlags(
            Intent.FLAG_GRANT_READ_URI_PERMISSION
            | Intent.FLAG_GRANT_PERSISTABLE_URI_PERMISSION
        );
        startActivityForResult(call, intent, "handleFolderPicked");
    }

    @ActivityCallback
    private void handleFolderPicked(PluginCall call, ActivityResult result) {
        if (call == null) return;
        if (result.getResultCode() != Activity.RESULT_OK || result.getData() == null) {
            call.resolve(new JSObject().put("cancelled", true));
            return;
        }
        Uri treeUri = result.getData().getData();
        if (treeUri == null) {
            call.resolve(new JSObject().put("cancelled", true));
            return;
        }
        try {
            int takeFlags = result.getData().getFlags() & Intent.FLAG_GRANT_READ_URI_PERMISSION;
            getContext().getContentResolver().takePersistableUriPermission(treeUri, takeFlags);
        } catch (Exception ignored) {}

        String docId = DocumentsContract.getTreeDocumentId(treeUri);
        String relPath = docId;
        int colon = docId.indexOf(':');
        if (colon >= 0) {
            relPath = docId.substring(colon + 1);
        }
        String normPath = relPath.replace('\\', '/').replaceAll("^/+|/+$", "");
        String name = normPath.contains("/")
            ? normPath.substring(normPath.lastIndexOf('/') + 1)
            : (normPath.isEmpty() ? "Internal Storage" : normPath);

        JSObject ret = new JSObject();
        ret.put("cancelled", false);
        ret.put("uri", treeUri.toString());
        ret.put("path", normPath.isEmpty() ? "/" : "/" + normPath);
        ret.put("name", name);
        call.resolve(ret);
    }

    @PluginMethod
    public void scanDeviceAudio(PluginCall call) {
        if (!hasAudioPermission()) {
            call.reject("Audio storage permission denied");
            return;
        }
        List<String> folderFilters = new ArrayList<>();
        JSArray reqFolders = call.getArray("folders");
        if (reqFolders != null) {
            for (int i = 0; i < reqFolders.length(); i++) {
                try {
                    String f = reqFolders.getString(i);
                    if (f != null && !f.trim().isEmpty()) {
                        String norm = f.trim().toLowerCase().replace('\\', '/');
                        if (!norm.equals("/")) {
                            if (!norm.startsWith("/")) norm = "/" + norm;
                            if (!norm.endsWith("/")) norm = norm + "/";
                            folderFilters.add(norm);
                        }
                    }
                } catch (Exception ignored) {}
            }
        }
        JSArray files = new JSArray();
        ContentResolver resolver = getContext().getContentResolver();
        Uri collection = MediaStore.Audio.Media.EXTERNAL_CONTENT_URI;
        String[] projection = new String[]{
            MediaStore.Audio.Media._ID,
            MediaStore.Audio.Media.DISPLAY_NAME,
            MediaStore.Audio.Media.TITLE,
            MediaStore.Audio.Media.ARTIST,
            MediaStore.Audio.Media.ALBUM,
            MediaStore.Audio.Media.ALBUM_ID,
            MediaStore.Audio.Media.DURATION,
            MediaStore.Audio.Media.SIZE,
            MediaStore.Audio.Media.DATA
        };

        // Strict query: real music tracks >= 30s and >= 200KB, never ringtones/alarms/notifications
        String selection = MediaStore.Audio.Media.IS_MUSIC + " != 0 AND "
            + MediaStore.Audio.Media.IS_RINGTONE + " = 0 AND "
            + MediaStore.Audio.Media.IS_ALARM + " = 0 AND "
            + MediaStore.Audio.Media.IS_NOTIFICATION + " = 0 AND "
            + MediaStore.Audio.Media.DURATION + " >= 30000 AND "
            + MediaStore.Audio.Media.SIZE + " >= 200000";

        try (Cursor cursor = resolver.query(collection, projection, selection, null, MediaStore.Audio.Media.TITLE + " ASC")) {
            if (cursor != null) {
                int idCol = cursor.getColumnIndexOrThrow(MediaStore.Audio.Media._ID);
                int nameCol = cursor.getColumnIndexOrThrow(MediaStore.Audio.Media.DISPLAY_NAME);
                int titleCol = cursor.getColumnIndexOrThrow(MediaStore.Audio.Media.TITLE);
                int artistCol = cursor.getColumnIndexOrThrow(MediaStore.Audio.Media.ARTIST);
                int albumCol = cursor.getColumnIndexOrThrow(MediaStore.Audio.Media.ALBUM);
                int albumIdCol = cursor.getColumnIndexOrThrow(MediaStore.Audio.Media.ALBUM_ID);
                int durCol = cursor.getColumnIndexOrThrow(MediaStore.Audio.Media.DURATION);
                int sizeCol = cursor.getColumnIndexOrThrow(MediaStore.Audio.Media.SIZE);
                int dataCol = cursor.getColumnIndexOrThrow(MediaStore.Audio.Media.DATA);

                List<String> exts = List.of(".flac", ".wav", ".m4a", ".mp3", ".opus", ".ogg");
                Uri albumArtBase = Uri.parse("content://media/external/audio/albumart");

                while (cursor.moveToNext()) {
                    String name = cursor.getString(nameCol);
                    String path = cursor.getString(dataCol);
                    if (name == null || isNonMusicPath(path)) continue;

                    if (!folderFilters.isEmpty() && path != null) {
                        String lowerPath = path.toLowerCase().replace('\\', '/');
                        boolean inSelectedFolder = false;
                        for (String filter : folderFilters) {
                            if (lowerPath.contains(filter)) {
                                inSelectedFolder = true;
                                break;
                            }
                        }
                        if (!inSelectedFolder) continue;
                    }

                    String lower = name.toLowerCase();
                    boolean supported = false;
                    for (String ext : exts) {
                        if (lower.endsWith(ext)) {
                            supported = true;
                            break;
                        }
                    }
                    if (!supported) continue;

                    long durationMs = cursor.getLong(durCol);
                    // OGG is commonly used for Android/game sound effects; require >= 60s for .ogg
                    if (lower.endsWith(".ogg") && durationMs < 60000) continue;

                    long id = cursor.getLong(idCol);
                    long albumId = cursor.getLong(albumIdCol);
                    Uri contentUri = Uri.withAppendedPath(collection, String.valueOf(id));
                    Uri artUri = ContentUris.withAppendedId(albumArtBase, albumId);

                    JSObject item = new JSObject();
                    item.put("uri", contentUri.toString());
                    item.put("name", name);
                    item.put("path", path);
                    item.put("title", cursor.getString(titleCol));
                    item.put("artist", cursor.getString(artistCol));
                    item.put("album", cursor.getString(albumCol));
                    item.put("albumArtUri", artUri.toString());
                    item.put("duration", durationMs / 1000.0);
                    item.put("size", cursor.getLong(sizeCol));
                    files.put(item);
                }
            }
        } catch (Exception e) {
            call.reject("Media scan error: " + e.getMessage());
            return;
        }

        JSObject ret = new JSObject();
        ret.put("files", files);
        call.resolve(ret);
    }

    @PluginMethod
    public void readTrackHeaderBytes(PluginCall call) {
        final String uriStr = call.getString("uri", "");
        final int maxBytes = Math.min(call.getInt("maxBytes", 512 * 1024), 8 * 1024 * 1024);
        if (uriStr == null || uriStr.isEmpty()) {
            call.resolve(new JSObject().put("base64", ""));
            return;
        }
        final int seq = headerReadSeq.incrementAndGet();
        ioExecutor.execute(() -> {
            // Skip stale queued reads if user rapidly shuffled to another track
            if (seq != headerReadSeq.get()) {
                call.resolve(new JSObject().put("base64", ""));
                return;
            }
            try (InputStream is = getContext().getContentResolver().openInputStream(Uri.parse(uriStr))) {
                if (is == null) {
                    call.resolve(new JSObject().put("base64", ""));
                    return;
                }
                ByteArrayOutputStream baos = new ByteArrayOutputStream();
                byte[] buf = new byte[16384];
                int total = 0;
                while (total < maxBytes) {
                    if (seq != headerReadSeq.get()) {
                        call.resolve(new JSObject().put("base64", ""));
                        return;
                    }
                    int toRead = Math.min(buf.length, maxBytes - total);
                    int read = is.read(buf, 0, toRead);
                    if (read == -1) break;
                    baos.write(buf, 0, read);
                    total += read;
                }
                String b64 = Base64.encodeToString(baos.toByteArray(), Base64.NO_WRAP);
                call.resolve(new JSObject().put("base64", b64));
            } catch (Throwable e) {
                call.resolve(new JSObject().put("base64", ""));
            }
        });
    }

    private Bitmap decodeSampledBitmap(byte[] data, int maxDim) {
        BitmapFactory.Options bounds = new BitmapFactory.Options();
        bounds.inJustDecodeBounds = true;
        BitmapFactory.decodeByteArray(data, 0, data.length, bounds);
        int sampleSize = 1;
        int h = bounds.outHeight;
        int w = bounds.outWidth;
        while (h / sampleSize > maxDim || w / sampleSize > maxDim) {
            sampleSize *= 2;
        }
        BitmapFactory.Options opts = new BitmapFactory.Options();
        opts.inSampleSize = sampleSize;
        opts.inPreferredConfig = Bitmap.Config.RGB_565;
        return BitmapFactory.decodeByteArray(data, 0, data.length, opts);
    }

    @PluginMethod
    public void getSystemInsets(PluginCall call) {
        JSObject ret = new JSObject();
        ret.put("top", MainActivity.getSafeTopDp());
        ret.put("bottom", MainActivity.getSafeBottomDp());
        call.resolve(ret);
    }

    @PluginMethod
    public void setSystemBarStyle(PluginCall call) {
        boolean lightIcons = Boolean.TRUE.equals(call.getBoolean("lightIcons", false));
        MainActivity.setSystemBarsLight(lightIcons);
        call.resolve();
    }

    @PluginMethod
    public void probeAudioTrackSpecs(PluginCall call) {
        final String uriStr = call.getString("uri", "");
        final double posSec = call.getDouble("position", -1.0);
        if (uriStr == null || uriStr.isEmpty()) {
            call.resolve(new JSObject());
            return;
        }
        ioExecutor.execute(() -> {
            MediaExtractor extractor = new MediaExtractor();
            JSObject ret = new JSObject();
            try {
                extractor.setDataSource(getContext(), Uri.parse(uriStr), null);
                int count = extractor.getTrackCount();
                int audioTrackIdx = -1;
                for (int i = 0; i < count; i++) {
                    MediaFormat fmt = extractor.getTrackFormat(i);
                    String mime = fmt.getString(MediaFormat.KEY_MIME);
                    if (mime != null && mime.startsWith("audio/")) {
                        audioTrackIdx = i;
                        if (fmt.containsKey(MediaFormat.KEY_SAMPLE_RATE)) {
                            ret.put("sampleRate", fmt.getInteger(MediaFormat.KEY_SAMPLE_RATE));
                        }
                        if (fmt.containsKey(MediaFormat.KEY_BIT_RATE)) {
                            int br = fmt.getInteger(MediaFormat.KEY_BIT_RATE);
                            if (br > 0) ret.put("bitrate", Math.round(br / 1000f));
                        }
                        break;
                    }
                }
                if (audioTrackIdx >= 0 && posSec >= 0.0) {
                    extractor.selectTrack(audioTrackIdx);
                    long seekUs = Math.max(0L, (long) (posSec * 1_000_000.0));
                    extractor.seekTo(seekUs, MediaExtractor.SEEK_TO_PREVIOUS_SYNC);
                    ByteBuffer scratch = Build.VERSION.SDK_INT >= Build.VERSION_CODES.P
                        ? null
                        : ByteBuffer.allocate(65536);
                    long firstUs = -1L;
                    long lastUs = -1L;
                    long totalBytes = 0L;
                    int frames = 0;
                    while (frames < 280) {
                        long sampleUs = extractor.getSampleTime();
                        if (sampleUs < 0L) break;
                        long sampleSize = Build.VERSION.SDK_INT >= Build.VERSION_CODES.P
                            ? extractor.getSampleSize()
                            : extractor.readSampleData(scratch, 0);
                        if (sampleSize <= 0L) break;
                        if (firstUs < 0L) firstUs = sampleUs;
                        lastUs = sampleUs;
                        totalBytes += sampleSize;
                        frames++;
                        if (lastUs - firstUs >= 3_000_000L) break;
                        if (!extractor.advance()) break;
                    }
                    if (totalBytes > 0L && lastUs > firstUs) {
                        double winSec = (lastUs - firstUs) / 1_000_000.0;
                        int instantKbps = (int) Math.round((totalBytes * 8.0) / (winSec * 1000.0));
                        if (instantKbps > 0) {
                            ret.put("instantBitrate", instantKbps);
                        }
                    }
                }
            } catch (Throwable ignored) {
            } finally {
                try {
                    extractor.release();
                } catch (Throwable ignored) {}
            }
            call.resolve(ret);
        });
    }

    @PluginMethod
    public void updatePlaybackState(PluginCall call) {
        Intent svc = new Intent(getContext(), SugarAudioService.class);
        svc.putExtra("title", call.getString("title", "Sugar Player"));
        svc.putExtra("artist", call.getString("artist", ""));
        svc.putExtra("album", call.getString("album", ""));
        svc.putExtra("lyric", call.getString("currentLyric", ""));
        svc.putExtra("isPlaying", Boolean.TRUE.equals(call.getBoolean("isPlaying", false)));
        svc.putExtra("durationMs", (long) (call.getDouble("duration", 0.0) * 1000));
        svc.putExtra("positionMs", (long) (call.getDouble("position", 0.0) * 1000));

        // Decode and pass cover bitmap in-process (never via Binder Intent extras to avoid TransactionTooLargeException)
        String coverB64 = call.getString("coverBase64", "");
        if (coverB64 != null && !coverB64.isEmpty()) {
            try {
                byte[] decoded = Base64.decode(coverB64, Base64.DEFAULT);
                Bitmap bmp = decodeSampledBitmap(decoded, 512);
                if (bmp != null) {
                    SugarAudioService.setPendingCoverBitmap(bmp);
                    svc.putExtra("hasCoverBitmap", true);
                }
            } catch (Throwable ignored) {}
        }
        startForegroundCompat(svc);
        call.resolve();
    }

    @PluginMethod
    public void updateNotificationLyric(PluginCall call) {
        boolean enabled = Boolean.TRUE.equals(call.getBoolean("enabled", false));
        if (enabled && Build.VERSION.SDK_INT >= Build.VERSION_CODES.M && !Settings.canDrawOverlays(getContext())) {
            // Prompt user once to grant "Display over other apps" if enabling desktop lyrics
            Intent permIntent = new Intent(
                Settings.ACTION_MANAGE_OVERLAY_PERMISSION,
                Uri.parse("package:" + getContext().getPackageName())
            );
            permIntent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            getContext().startActivity(permIntent);
        }

        Intent svc = new Intent(getContext(), SugarAudioService.class);
        svc.setAction(SugarAudioService.ACTION_UPDATE_LYRIC_CONFIG);
        svc.putExtra("lyric", call.getString("lyric", ""));
        svc.putExtra("translation", call.getString("translation", ""));
        svc.putExtra("enabled", enabled);
        svc.putExtra("locked", Boolean.TRUE.equals(call.getBoolean("locked", false)));
        svc.putExtra("solidBackground", Boolean.TRUE.equals(call.getBoolean("solidBackground", false)));
        svc.putExtra("backgroundColor", call.getString("backgroundColor", "#1a2436"));
        svc.putExtra("backgroundOpacity", call.getDouble("backgroundOpacity", 0.65).floatValue());
        svc.putExtra("textColor", call.getString("textColor", "#e2e8f0"));
        svc.putExtra("highlightColor", call.getString("highlightColor", "#ffffff"));
        svc.putExtra("fontSize", call.getInt("fontSize", 20));
        startForegroundCompat(svc);
        call.resolve();
    }

    private void startForegroundCompat(Intent svc) {
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                getContext().startForegroundService(svc);
            } else {
                getContext().startService(svc);
            }
        } catch (Exception ignored) {
            // Prevent ForegroundServiceStartNotAllowedException / Binder crash on rapid transitions
        }
    }
}
