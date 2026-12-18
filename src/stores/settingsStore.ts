import { defineStore } from 'pinia';
import type {
  AppSettings,
  DesktopCloseAction,
  DesktopLyricConfig,
  LanguageCode,
  ScanFolderItem,
  ThemeMode,
  UiAppearanceConfig
} from '@/types/music';
import { setAppLanguage } from '@/i18n';
import { loadSettingsFromCache, saveSettingsToCache } from '@/services/storage';
import { isFfmpegCoreCached } from '@/services/ffmpegOpusService';
import { audioEngine } from '@/services/audioEngine';
import {
  setDesktopCloseBehavior,
  setDesktopLyricLocked,
  setDesktopLyricVisible
} from '@/services/desktopBridge';

const DEFAULT_DESKTOP_LYRIC: DesktopLyricConfig = {
  enabled: false,
  locked: false,
  solidBackground: false,
  backgroundColor: '#1a2436',
  backgroundOpacity: 0.65,
  textColor: '#e2e8f0',
  highlightColor: '#ffffff',
  fontSize: 20,
  x: 120,
  y: 72
};

function defaultUiAppearance(theme: ThemeMode): UiAppearanceConfig {
  return {
    backgroundColor: theme === 'dark' ? '#0d1522' : '#e9edf3',
    glassOpacity: theme === 'dark' ? 0.34 : 0.46,
    glassBlur: 32,
    albumArtBackdrop: true
  };
}

export const useSettingsStore = defineStore('settings', {
  state: (): AppSettings => ({
    theme: 'dark',
    language: 'zh-CN',
    uiAppearance: defaultUiAppearance('dark'),
    desktopLyric: { ...DEFAULT_DESKTOP_LYRIC },
    scanFolders: [],
    neteaseApiBase: '/api/netease',
    simulateIosOpusCheck: false,
    ffmpegCached: false,
    closeAction: 'ask' as DesktopCloseAction
  }),
  actions: {
    async init(): Promise<void> {
      const saved = await loadSettingsFromCache();
      if (saved) {
        this.theme = saved.theme ?? 'dark';
        this.language = saved.language ?? 'zh-CN';
        this.uiAppearance = {
          ...defaultUiAppearance(this.theme),
          ...(saved.uiAppearance ?? {})
        };
        this.desktopLyric = { ...DEFAULT_DESKTOP_LYRIC, ...(saved.desktopLyric ?? {}) };
        this.scanFolders = Array.isArray(saved.scanFolders) ? saved.scanFolders : [];
        this.neteaseApiBase = saved.neteaseApiBase || '/api/netease';
        this.simulateIosOpusCheck = Boolean(saved.simulateIosOpusCheck);
        this.closeAction = saved.closeAction ?? 'ask';
      }
      this.ffmpegCached = await isFfmpegCoreCached().catch(() => false);
      this.applyTheme();
      setAppLanguage(this.language);
      setDesktopCloseBehavior(this.closeAction ?? 'ask');
      if (this.desktopLyric.enabled) {
        setDesktopLyricVisible(true);
        setDesktopLyricLocked(this.desktopLyric.locked);
      }
    },
    applyTheme(): void {
      if (typeof document === 'undefined') return;
      const root = document.documentElement;
      const opacity = Math.max(0, Math.min(0.95, this.uiAppearance.glassOpacity));
      const blur = Math.max(0, this.uiAppearance.glassBlur);
      root.setAttribute('data-theme', this.theme);
      root.style.setProperty('--user-bg-base', this.uiAppearance.backgroundColor);
      root.style.setProperty('--glass-opacity', String(opacity));
      root.style.setProperty(
        '--glass-elevated-opacity',
        String(opacity <= 0 ? 0 : Math.min(0.95, opacity * 1.35 + 0.08))
      );
      root.style.setProperty('--glass-specular', opacity <= 0 ? '0' : '1');
      root.style.setProperty('--glass-blur', `${blur}px`);
    },
    toggleTheme(): void {
      const prevDefault = defaultUiAppearance(this.theme).backgroundColor.toLowerCase();
      this.theme = this.theme === 'dark' ? 'light' : 'dark';
      if (this.uiAppearance.backgroundColor.toLowerCase() === prevDefault) {
        this.uiAppearance.backgroundColor = defaultUiAppearance(this.theme).backgroundColor;
        this.uiAppearance.glassOpacity = defaultUiAppearance(this.theme).glassOpacity;
      }
      this.applyTheme();
      void this.persist();
    },
    setTheme(mode: ThemeMode): void {
      const prevDefault = defaultUiAppearance(this.theme).backgroundColor.toLowerCase();
      this.theme = mode;
      if (this.uiAppearance.backgroundColor.toLowerCase() === prevDefault) {
        this.uiAppearance.backgroundColor = defaultUiAppearance(mode).backgroundColor;
        this.uiAppearance.glassOpacity = defaultUiAppearance(mode).glassOpacity;
      }
      this.applyTheme();
      void this.persist();
    },
    updateUiAppearance(patch: Partial<UiAppearanceConfig>): void {
      this.uiAppearance = { ...this.uiAppearance, ...patch };
      this.applyTheme();
      void this.persist();
    },
    resetUiAppearance(): void {
      this.uiAppearance = defaultUiAppearance(this.theme);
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
      if (patch.enabled !== undefined) {
        setDesktopLyricVisible(patch.enabled);
      }
      if (patch.locked !== undefined) {
        setDesktopLyricLocked(patch.locked);
      }
      void audioEngine.refreshSystemLyricConfig(this.desktopLyric);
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
    addScanFolder(folder: Omit<ScanFolderItem, 'id' | 'enabled'>): void {
      const exists = this.scanFolders.some((f) => f.path === folder.path);
      if (exists) return;
      this.scanFolders.push({
        id: `fld_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 5)}`,
        enabled: true,
        ...folder
      });
      void this.persist();
    },
    toggleScanFolder(id: string): void {
      const item = this.scanFolders.find((f) => f.id === id);
      if (!item) return;
      item.enabled = !item.enabled;
      void this.persist();
    },
    removeScanFolder(id: string): void {
      this.scanFolders = this.scanFolders.filter((f) => f.id !== id);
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
    setCloseAction(action: DesktopCloseAction): void {
      this.closeAction = action;
      setDesktopCloseBehavior(action);
      void this.persist();
    },
    async persist(): Promise<void> {
      await saveSettingsToCache({
        theme: this.theme,
        language: this.language,
        uiAppearance: { ...this.uiAppearance },
        desktopLyric: { ...this.desktopLyric },
        scanFolders: this.scanFolders.map((f) => ({ ...f })),
        neteaseApiBase: this.neteaseApiBase,
        simulateIosOpusCheck: this.simulateIosOpusCheck,
        ffmpegCached: this.ffmpegCached,
        closeAction: this.closeAction
      });
    }
  }
});
