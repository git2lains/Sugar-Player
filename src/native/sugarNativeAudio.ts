import { registerPlugin } from '@capacitor/core';
import type { PluginListenerHandle } from '@capacitor/core';

export interface SugarNativeAudioPlugin {
  requestAudioPermissions(): Promise<{ granted: boolean; status: string }>;
  checkAudioPermissions(): Promise<{ granted: boolean; status: string }>;
  scanDeviceAudio(): Promise<{
    files: Array<{
      uri: string;
      name: string;
      path: string;
      size: number;
      duration?: number;
      title?: string;
      artist?: string;
      album?: string;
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
    solidBackground: boolean;
    backgroundColor: string;
    backgroundOpacity: number;
    textColor: string;
  }): Promise<void>;
  addListener(
    eventName: 'mediaCommand',
    listenerFunc: (data: { action: 'play' | 'pause' | 'toggle' | 'next' | 'previous' | 'seek'; position?: number }) => void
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
