import { Capacitor } from '@capacitor/core';
import type { DesktopLyricConfig, Track } from '@/types/music';
import { EqualizerAudioEngine } from './equalizerEngine';
import { getSessionAudioFile } from './storage';
import { isFfmpegCoreCached, shouldPromptIosOpusFfmpeg, transcodeOpusToWavBlob } from './ffmpegOpusService';
import SugarNativeAudio from '@/native/sugarNativeAudio';
import { onDesktopAppQuitting, onDesktopMediaKey, updateDesktopLyric } from './desktopBridge';

export interface AudioEngineCallbacks {
  onTimeUpdate: (currentTime: number, duration: number) => void;
  onEnded: () => void;
  onPlayStateChange: (isPlaying: boolean) => void;
  onNext: () => void;
  onPrev: () => void;
    onOpusNeedsFfmpeg: (track: Track) => void;
  onOverlayEvent?: (action: 'locked' | 'unlocked' | 'closed') => void;
  onError: (message: string) => void;
}

class SugarAudioEngine {
  private audio: HTMLAudioElement | null = null;
  private eq = new EqualizerAudioEngine();
  private currentBlobUrl: string | null = null;
  private callbacks: AudioEngineCallbacks | null = null;
  private currentTrack: Track | null = null;
  private currentCoverUrl = '';
  private currentCoverBase64 = '';
  private currentLyricText = '';
  private currentLyricTranslation: string | undefined;
  private lastNativeStateSyncMs = 0;
  private loadSeq = 0;

  public init(callbacks: AudioEngineCallbacks): void {
    this.callbacks = callbacks;
    if (typeof window === 'undefined') return;
    if (!this.audio) {
      this.audio = new Audio();
      this.audio.crossOrigin = 'anonymous';
      this.audio.preload = 'metadata';

      this.audio.addEventListener('timeupdate', () => {
        if (!this.audio) return;
        this.callbacks?.onTimeUpdate(this.audio.currentTime || 0, this.audio.duration || 0);
        const now = Date.now();
        if (now - this.lastNativeStateSyncMs > 1500) {
          this.lastNativeStateSyncMs = now;
          this.syncMediaSessionState(!this.audio.paused);
        }
      });

      this.audio.addEventListener('loadedmetadata', () => {
        if (!this.audio) return;
        this.callbacks?.onTimeUpdate(this.audio.currentTime || 0, this.audio.duration || 0);
        this.syncMediaSessionState(true);
      });

      this.audio.addEventListener('ended', () => {
        this.callbacks?.onPlayStateChange(false);
        this.callbacks?.onEnded();
      });

      this.audio.addEventListener('play', () => {
        this.callbacks?.onPlayStateChange(true);
        this.syncMediaSessionState(true);
      });

      this.audio.addEventListener('pause', () => {
        this.callbacks?.onPlayStateChange(false);
        this.syncMediaSessionState(false);
      });

      this.audio.addEventListener('error', () => {
        this.callbacks?.onError('Audio playback error');
      });

      this.setupWebMediaSession();
      this.setupNativeRemoteListener();
    }
  }

  public getEqualizer(): EqualizerAudioEngine {
    return this.eq;
  }

  public async loadAndPlay(track: Track, simulateIosOpus: boolean): Promise<boolean> {
    if (!this.audio) return false;
    const seq = ++this.loadSeq;
    this.currentTrack = track;
    this.currentCoverBase64 = '';

    // Check iOS Opus FFmpeg requirement
    if (track.format === 'opus' && shouldPromptIosOpusFfmpeg(simulateIosOpus)) {
      const cached = await isFfmpegCoreCached();
      if (seq !== this.loadSeq) return false;
      if (!cached) {
        this.callbacks?.onOpusNeedsFfmpeg(track);
        return false;
      }
    }

    let sourceUrl = '';
    let newBlobUrl: string | null = null;
    const sessionFile = getSessionAudioFile(track.id);

    if (sessionFile) {
      let playableBlob: Blob = sessionFile;
      if (track.format === 'opus' && shouldPromptIosOpusFfmpeg(simulateIosOpus)) {
        try {
          playableBlob = await transcodeOpusToWavBlob(sessionFile);
        } catch {
          this.callbacks?.onOpusNeedsFfmpeg(track);
          return false;
        }
      }
      if (seq !== this.loadSeq) return false;
      newBlobUrl = URL.createObjectURL(playableBlob);
      sourceUrl = newBlobUrl;
    } else if (track.nativeUri) {
      sourceUrl = Capacitor.convertFileSrc(track.nativeUri);
    } else {
      this.callbacks?.onError('Local file handle expired; please re-authorize folder access.');
      return false;
    }

    this.eq.initAndConnect(this.audio);
    await this.eq.resumeContext();
    if (seq !== this.loadSeq) {
      if (newBlobUrl) URL.revokeObjectURL(newBlobUrl);
      return false;
    }

    const oldBlobUrl = this.currentBlobUrl;
    this.currentBlobUrl = newBlobUrl;

    this.audio.src = sourceUrl;
    this.audio.load();
    if (oldBlobUrl && oldBlobUrl !== newBlobUrl) {
      URL.revokeObjectURL(oldBlobUrl);
    }

    try {
      await this.audio.play();
    } catch (err) {
      // Rapid track switching interrupts previous play() with AbortError; ignore gracefully
      if ((err as Error)?.name === 'AbortError' || seq !== this.loadSeq) {
        return false;
      }
      throw err;
    }
    if (seq !== this.loadSeq) return false;
    this.syncMediaSessionMetadata();
    return true;
  }

  public async play(): Promise<void> {
    if (!this.audio) return;
    this.eq.initAndConnect(this.audio);
    await this.eq.resumeContext();
    await this.audio.play();
  }

  public pause(): void {
    this.audio?.pause();
  }

  public seek(seconds: number): void {
    if (!this.audio || !Number.isFinite(seconds)) return;
    this.audio.currentTime = Math.max(0, Math.min(seconds, this.audio.duration || seconds));
    this.syncMediaSessionState(!this.audio.paused);
  }

  public setVolume(vol: number): void {
    if (!this.audio) return;
    this.audio.volume = Math.max(0, Math.min(1, vol));
  }

  public updateCoverForSystemMedia(coverUrl: string): void {
    this.currentCoverUrl = coverUrl;
    this.currentCoverBase64 = '';
    this.syncMediaSessionMetadata();

    if (!coverUrl || Capacitor.getPlatform() === 'web') return;
    void this.blobUrlToBase64(coverUrl).then((b64) => {
      if (this.currentCoverUrl === coverUrl && b64) {
        this.currentCoverBase64 = b64;
        this.syncMediaSessionState(!(this.audio?.paused ?? true));
      }
    });
  }

  private async blobUrlToBase64(url: string): Promise<string> {
    try {
      // Downscale cover image to <= 384px JPEG (~25KB) so Capacitor bridge & Binder stay lightweight
      if (typeof document !== 'undefined') {
        const img = await new Promise<HTMLImageElement>((resolve, reject) => {
          const el = new Image();
          el.crossOrigin = 'anonymous';
          el.onload = () => resolve(el);
          el.onerror = reject;
          el.src = url;
        });
        const maxDim = 384;
        const scale = Math.min(1, maxDim / Math.max(img.width || maxDim, img.height || maxDim));
        const w = Math.max(1, Math.round((img.width || maxDim) * scale));
        const h = Math.max(1, Math.round((img.height || maxDim) * scale));
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.drawImage(img, 0, 0, w, h);
          const dataUrl = canvas.toDataURL('image/jpeg', 0.82);
          const commaIdx = dataUrl.indexOf(',');
          if (commaIdx >= 0) return dataUrl.slice(commaIdx + 1);
        }
      }
      const res = await fetch(url);
      const blob = await res.blob();
      return await new Promise<string>((resolve) => {
        const reader = new FileReader();
        reader.onloadend = () => {
          const dataUrl = typeof reader.result === 'string' ? reader.result : '';
          const commaIdx = dataUrl.indexOf(',');
          resolve(commaIdx >= 0 ? dataUrl.slice(commaIdx + 1) : '');
        };
        reader.onerror = () => resolve('');
        reader.readAsDataURL(blob);
      });
    } catch {
      return '';
    }
  }

  public async updateSystemLyric(
    lyric: string,
    translation: string | undefined,
    config: DesktopLyricConfig
  ): Promise<void> {
    this.currentLyricText = lyric;
    this.currentLyricTranslation = translation;
    // Sync to Tauri desktop lyric floating window
    updateDesktopLyric({
      lyric,
      translation,
      config
    });

    // Sync to Capacitor Android/iOS native notification bar / desktop overlay
    try {
      await SugarNativeAudio.updateNotificationLyric({
        lyric,
        translation,
        enabled: config.enabled,
        locked: config.locked,
        solidBackground: config.solidBackground,
        backgroundColor: config.backgroundColor,
        backgroundOpacity: config.backgroundOpacity,
        textColor: config.textColor,
        highlightColor: config.highlightColor,
        fontSize: config.fontSize
      });
    } catch {
      // Ignore on web
    }
  }

  public async refreshSystemLyricConfig(config: DesktopLyricConfig): Promise<void> {
    const fallbackText = this.currentLyricText || this.currentTrack?.title || '';
    await this.updateSystemLyric(fallbackText, this.currentLyricTranslation, config);
  }

  private setupWebMediaSession(): void {
    if (typeof navigator === 'undefined' || !('mediaSession' in navigator)) return;
    const ms = navigator.mediaSession;
    const trySet = (action: MediaSessionAction, handler: MediaSessionActionHandler) => {
      try {
        ms.setActionHandler(action, handler);
      } catch {
        // Unsupported action on current browser
      }
    };

    trySet('play', () => {
      void this.play();
    });
    trySet('pause', () => {
      this.pause();
    });
    trySet('previoustrack', () => {
      this.callbacks?.onPrev();
    });
    trySet('nexttrack', () => {
      this.callbacks?.onNext();
    });
    trySet('seekto', (details) => {
      if (details.seekTime !== undefined) {
        this.seek(details.seekTime);
      }
    });
  }

  private setupNativeRemoteListener(): void {
    SugarNativeAudio.addListener('mediaCommand', (data) => {
      if (data.action === 'play') void this.play();
      else if (data.action === 'pause') this.pause();
      else if (data.action === 'toggle') {
        if (this.audio?.paused) void this.play();
        else this.pause();
      } else if (data.action === 'next') this.callbacks?.onNext();
      else if (data.action === 'previous') this.callbacks?.onPrev();
      else if (data.action === 'seek' && data.position !== undefined) this.seek(data.position);
    }).catch(() => {});

    SugarNativeAudio.addListener('overlayLyricEvent', (data) => {
      if (data.action === 'locked' || data.action === 'unlocked' || data.action === 'closed') {
        this.callbacks?.onOverlayEvent?.(data.action);
      }
    }).catch(() => {});

    // Tauri global media key & quit bridge
    onDesktopMediaKey((cmd) => {
      if (cmd === 'toggle') {
        if (this.audio?.paused) void this.play();
        else this.pause();
      } else if (cmd === 'next') this.callbacks?.onNext();
      else if (cmd === 'previous') this.callbacks?.onPrev();
    });

    onDesktopAppQuitting(() => {
      this.pause();
    });
  }

  private syncMediaSessionMetadata(): void {
    if (!this.currentTrack) return;
    if (typeof navigator !== 'undefined' && 'mediaSession' in navigator) {
      const artwork: MediaImage[] = this.currentCoverUrl
        ? [{ src: this.currentCoverUrl, sizes: '512x512', type: 'image/png' }]
        : [];
      navigator.mediaSession.metadata = new MediaMetadata({
        title: this.currentTrack.title,
        artist: this.currentTrack.artist,
        album: this.currentTrack.album,
        artwork
      });
    }
    this.syncMediaSessionState(!(this.audio?.paused ?? true));
  }

  private syncMediaSessionState(isPlaying: boolean): void {
    if (!this.currentTrack) return;
    const duration = this.audio?.duration || this.currentTrack.duration || 0;
    const position = this.audio?.currentTime || 0;

    if (typeof navigator !== 'undefined' && 'mediaSession' in navigator) {
      navigator.mediaSession.playbackState = isPlaying ? 'playing' : 'paused';
      if (typeof navigator.mediaSession.setPositionState === 'function' && duration > 0) {
        try {
          navigator.mediaSession.setPositionState({
            duration,
            playbackRate: 1,
            position: Math.min(position, duration)
          });
        } catch {
          // Ignore invalid state
        }
      }
    }

    // Push to native Android/iOS foreground service / lock screen
    void SugarNativeAudio.updatePlaybackState({
      title: this.currentTrack.title,
      artist: this.currentTrack.artist,
      album: this.currentTrack.album,
      isPlaying,
      duration,
      position,
      coverBase64: this.currentCoverBase64 || undefined,
      currentLyric: this.currentLyricText
    }).catch(() => {});
  }
}

export const audioEngine = new SugarAudioEngine();
