import { defineStore } from 'pinia';
import type { AppSettings, DesktopLyricConfig, LanguageCode, ThemeMode } from '@/types/music';
import { setAppLanguage } from '@/i18n';
import { loadSettingsFromCache, saveSettingsToCache } from '@/services/storage';
import { isFfmpegCoreCached } from '@/services/ffmpegOpusService';

const DEFAULT_DESKTOP_LYRIC: DesktopLyricConfig = {
  enabled: false,
  locked: false,
  solidBackground: false,
  backgroundColor: '#1e1b4b',
  backgroundOpacity: 0.72,
  textColor: '#e2e8f0',
  highlightColor: '#ff7eb6',
  fontSize: 20,
  x: 120,
  y: 72
};

export const useSettingsStore = defineStore('settings', {
  state: (): AppSettings => ({
    theme: 'dark',
    language: 'zh-CN',
    desktopLyric: { ...DEFAULT_DESKTOP_LYRIC },
    neteaseApiBase: '/api/netease',
    simulateIosOpusCheck: false,
    ffmpegCached: false
  }),
  actions: {
    async init(): Promise<void> {
      const saved = await loadSettingsFromCache();
      if (saved) {
        this.theme = saved.theme ?? 'dark';
        this.language = saved.language ?? 'zh-CN';
        this.desktopLyric = { ...DEFAULT_DESKTOP_LYRIC, ...(saved.desktopLyric ?? {}) };
        this.neteaseApiBase = saved.neteaseApiBase || '/api/netease';
        this.simulateIosOpusCheck = Boolean(saved.simulateIosOpusCheck);
      }
      this.ffmpegCached = await isFfmpegCoreCached().catch(() => false);
      this.applyTheme();
      setAppLanguage(this.language);
    },
    applyTheme(): void {
      if (typeof document !== 'undefined') {
        document.documentElement.setAttribute('data-theme', this.theme);
      }
    },
    toggleTheme(): void {
      this.theme = this.theme === 'dark' ? 'light' : 'dark';
      this.applyTheme();
      void this.persist();
    },
    setTheme(mode: ThemeMode): void {
      this.theme = mode;
      this.applyTheme();
      void this.persist();
    },
    toggleLanguage(): void {
      this.language = this.language === 'zh-CN' ? 'en-US' : 'zh-CN';
      setAppLanguage(this.language);
      void this.persist();
    },
    setLanguage(lang: LanguageCode): void {
      this.language = lang;
      setAppLanguage(lang);
      void this.persist();
    },
    updateDesktopLyric(patch: Partial<DesktopLyricConfig>): void {
      this.desktopLyric = { ...this.desktopLyric, ...patch };
      const electronBridge = (window as unknown as {
        sugarElectron?: {
          setDesktopLyricVisible?: (visible: boolean) => void;
          setDesktopLyricLocked?: (locked: boolean) => void;
        };
      }).sugarElectron;
      if (patch.enabled !== undefined) {
        electronBridge?.setDesktopLyricVisible?.(patch.enabled);
      }
      if (patch.locked !== undefined) {
        electronBridge?.setDesktopLyricLocked?.(patch.locked);
      }
      void this.persist();
    },
    resetDesktopLyricPosition(): void {
      this.desktopLyric = {
        ...this.desktopLyric,
        x: DEFAULT_DESKTOP_LYRIC.x,
        y: DEFAULT_DESKTOP_LYRIC.y,
        locked: false
      };
      void this.persist();
    },
    setNeteaseApiBase(url: string): void {
      this.neteaseApiBase = url.trim() || '/api/netease';
      void this.persist();
    },
    setSimulateIosOpusCheck(val: boolean): void {
      this.simulateIosOpusCheck = val;
      void this.persist();
    },
    setFfmpegCached(val: boolean): void {
      this.ffmpegCached = val;
      void this.persist();
    },
    async persist(): Promise<void> {
      await saveSettingsToCache({
        theme: this.theme,
        language: this.language,
        desktopLyric: { ...this.desktopLyric },
        neteaseApiBase: this.neteaseApiBase,
        simulateIosOpusCheck: this.simulateIosOpusCheck,
        ffmpegCached: this.ffmpegCached
      });
    }
  }
});
