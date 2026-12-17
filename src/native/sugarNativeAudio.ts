import { registerPlugin } from '@capacitor/core';
import type { PluginListenerHandle } from '@capacitor/core';

export interface SugarNativeAudioPlugin {
  requestAudioPermissions(): Promise<{ granted: boolean; status: string }>;
  checkAudioPermissions(): Promise<{ granted: boolean; status: string }>;
  checkOverlayPermission(): Promise<{ granted: boolean }>;
  requestOverlayPermission(): Promise<{ granted: boolean }>;
  minimizeApp(): Promise<void>;
  getSystemInsets(): Promise<{ top: number; bottom: number }>;
  setSystemBarStyle(options: { lightIcons: boolean }): Promise<void>;
  probeAudioTrackSpecs(options: {
    uri: string;
    position?: number;
  }): Promise<{ sampleRate?: number; bitrate?: number; instantBitrate?: number }>;
  pickScanFolder(): Promise<{ cancelled: boolean; uri?: string; path?: string; name?: string }>;
  readTrackHeaderBytes(options: { uri: string; maxBytes?: number }): Promise<{ base64: string }>;
  scanDeviceAudio(options?: { folders?: string[] }): Promise<{
    files: Array<{
      uri: string;
      name: string;
      path: string;
      size: number;
      duration?: number;
      title?: string;
      artist?: string;
      album?: string;
      albumArtUri?: string;
    }>;
  }>;
  updatePlaybackState(options: {
    title: string;
    artist: string;
    album: string;
    isPlaying: boolean;
    duration: number;
    position: number;
    coverBase64?: string;
    currentLyric?: string;
    lyricBgColor?: string;
    lyricTextColor?: string;
    lyricSolidBg?: boolean;
  }): Promise<void>;
  updateNotificationLyric(options: {
    lyric: string;
    translation?: string;
    enabled: boolean;
    locked: boolean;
    solidBackground: boolean;
    backgroundColor: string;
    backgroundOpacity: number;
    textColor: string;
    highlightColor: string;
    fontSize: number;
  }): Promise<void>;
  addListener(
    eventName: 'mediaCommand' | 'overlayLyricEvent' | 'backPressed',
    listenerFunc: (data: {
      action?: 'play' | 'pause' | 'toggle' | 'next' | 'previous' | 'seek' | 'locked' | 'unlocked' | 'closed';
      position?: number;
    }) => void
  ): Promise<PluginListenerHandle>;
}

const SugarNativeAudio = registerPlugin<SugarNativeAudioPlugin>('SugarNativeAudio', {
  web: async () => ({
    async requestAudioPermissions() {
      return { granted: true, status: 'granted' };
    },
    async checkAudioPermissions() {
      return { granted: true, status: 'granted' };
    },
    async checkOverlayPermission() {
      return { granted: true };
    },
    async requestOverlayPermission() {
      return { granted: true };
    },
    async minimizeApp() {},
    async getSystemInsets() {
      return { top: 0, bottom: 0 };
    },
    async setSystemBarStyle() {},
    async probeAudioTrackSpecs() {
      return {};
    },
    async pickScanFolder() {
      return { cancelled: true };
    },
    async readTrackHeaderBytes() {
      return { base64: '' };
    },
    async scanDeviceAudio() {
      return { files: [] };
    },
    async updatePlaybackState() {
      // Handled by Web MediaSession API in audioEngine.ts
    },
    async updateNotificationLyric() {
      // Handled by DesktopLyricsOverlay / Electron IPC on Web & Desktop
    },
    async addListener() {
      return {
        remove: async () => {}
      };
    }
  })
});

export default SugarNativeAudio;
