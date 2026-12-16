package com.sugarplayer.app;

import android.Manifest;
import android.content.ContentResolver;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.database.Cursor;
import android.net.Uri;
import android.os.Build;
import android.provider.MediaStore;

import androidx.core.content.ContextCompat;

import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.PermissionState;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;

import java.util.ArrayList;
import java.util.List;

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

    @Override
    public void load() {
        super.load();
        SugarAudioService.setCommandCallback((action, posMs) -> {
            JSObject data = new JSObject();
            data.put("action", action);
            data.put("position", posMs / 1000.0);
            notifyListeners("mediaCommand", data);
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
    public void scanDeviceAudio(PluginCall call) {
        if (!hasAudioPermission()) {
            call.reject("Audio storage permission denied");
            return;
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
            MediaStore.Audio.Media.DURATION,
            MediaStore.Audio.Media.SIZE,
            MediaStore.Audio.Media.DATA
        };

        try (Cursor cursor = resolver.query(collection, projection, MediaStore.Audio.Media.IS_MUSIC + "!= 0", null, null)) {
            if (cursor != null) {
                int idCol = cursor.getColumnIndexOrThrow(MediaStore.Audio.Media._ID);
                int nameCol = cursor.getColumnIndexOrThrow(MediaStore.Audio.Media.DISPLAY_NAME);
                int titleCol = cursor.getColumnIndexOrThrow(MediaStore.Audio.Media.TITLE);
                int artistCol = cursor.getColumnIndexOrThrow(MediaStore.Audio.Media.ARTIST);
                int albumCol = cursor.getColumnIndexOrThrow(MediaStore.Audio.Media.ALBUM);
                int durCol = cursor.getColumnIndexOrThrow(MediaStore.Audio.Media.DURATION);
                int sizeCol = cursor.getColumnIndexOrThrow(MediaStore.Audio.Media.SIZE);
                int dataCol = cursor.getColumnIndexOrThrow(MediaStore.Audio.Media.DATA);

                List<String> exts = List.of(".flac", ".wav", ".m4a", ".mp3", ".opus", ".ogg");
                while (cursor.moveToNext()) {
                    String name = cursor.getString(nameCol);
                    if (name == null) continue;
                    String lower = name.toLowerCase();
                    boolean supported = false;
                    for (String ext : exts) {
                        if (lower.endsWith(ext)) {
                            supported = true;
                            break;
                        }
                    }
                    if (!supported) continue;

                    long id = cursor.getLong(idCol);
                    Uri contentUri = Uri.withAppendedPath(collection, String.valueOf(id));
                    JSObject item = new JSObject();
                    item.put("uri", contentUri.toString());
                    item.put("name", name);
                    item.put("path", cursor.getString(dataCol));
                    item.put("title", cursor.getString(titleCol));
                    item.put("artist", cursor.getString(artistCol));
                    item.put("album", cursor.getString(albumCol));
                    item.put("duration", cursor.getLong(durCol) / 1000.0);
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
    public void updatePlaybackState(PluginCall call) {
        Intent svc = new Intent(getContext(), SugarAudioService.class);
        svc.putExtra("title", call.getString("title", "Sugar Player"));
        svc.putExtra("artist", call.getString("artist", ""));
        svc.putExtra("lyric", call.getString("currentLyric", ""));
        svc.putExtra("isPlaying", Boolean.TRUE.equals(call.getBoolean("isPlaying", false)));
        svc.putExtra("durationMs", (long) (call.getDouble("duration", 0.0) * 1000));
        svc.putExtra("positionMs", (long) (call.getDouble("position", 0.0) * 1000));
        String coverB64 = call.getString("coverBase64", "");
        if (coverB64 != null && !coverB64.isEmpty()) {
            svc.putExtra("coverBase64", coverB64);
        }
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            getContext().startForegroundService(svc);
        } else {
            getContext().startService(svc);
        }
        call.resolve();
    }

    @PluginMethod
    public void updateNotificationLyric(PluginCall call) {
        Intent svc = new Intent(getContext(), SugarAudioService.class);
        svc.putExtra("lyric", call.getString("lyric", ""));
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            getContext().startForegroundService(svc);
        } else {
            getContext().startService(svc);
        }
        call.resolve();
    }
}
