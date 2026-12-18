export type AudioFormat = 'flac' | 'wav' | 'm4a' | 'mp3' | 'opus' | 'ogg' | 'other';

export type PlayMode = 'list_loop' | 'no_loop' | 'random' | 'single_loop';

export type ThemeMode = 'light' | 'dark';

export type LanguageCode = 'zh-CN' | 'en-US';

export type LyricSourceType = 'custom' | 'local' | 'metadata' | 'cached_online' | 'online' | 'none';

export type CoverSourceType = 'custom' | 'local' | 'metadata' | 'cached_online' | 'online' | 'none';

export type EqPresetId =
  | 'flat'
  | 'pop'
  | 'classical'
  | 'jazz'
  | 'rock'
  | 'country'
  | 'dance'
  | 'ballad'
  | 'vocal'
  | 'blues'
  | 'electronic';

export interface LyricLine {
  time: number; // seconds
  text: string;
  translation?: string;
}

export interface LyricsResult {
  source: LyricSourceType;
  rawLrc: string;
  lines: LyricLine[];
  hasTranslation: boolean;
  neteaseId?: number;
}

export interface CoverResult {
  source: CoverSourceType;
  url: string;
  revokeOnUnmount?: boolean;
}

export interface Track {
  id: string;
  fileName: string;
  relativePath: string;
  title: string;
  artist: string;
  artists: string[];
  album: string;
  duration: number;
  format: AudioFormat;
  size: number;
  sampleRate?: number;
  bitrate?: number;
  lastModified: number;
  folderName: string;
  /** Matched local .lrc file handle or content reference key */
  localLrcKey?: string;
  /** Matched local cover image key */
  localCoverKey?: string;
  /** Embedded metadata lyrics if any */
  embeddedLyrics?: string;
  /** Whether embedded cover exists in audio tags */
  hasEmbeddedCover?: boolean;
  /** Native file URI (for Capacitor mobile devices) */
  nativeUri?: string;
  /** Native Android album art URI (for MediaStore album thumbnails) */
  nativeCoverUri?: string;
  /** Cached online NetEase song id */
  neteaseId?: number;
}

export interface Playlist {
  id: string;
  name: string;
  description?: string;
  trackIds: string[];
  createdAt: number;
  updatedAt: number;
}

export interface ArtistCacheEntry {
  artist: string;
  trackIds: string[];
  updatedAt: number;
}

export interface EqSettings {
  enabled: boolean;
  preset: EqPresetId;
  /** 24 band gains in dB (-12 to +12) */
  bands: number[];
  /** Preamp gain in dB (-12 to +12) */
  preamp: number;
  /** Bass enhancement in dB (-12 to +12) */
  bass: number;
  /** Mid enhancement in dB (-12 to +12) */
  mid: number;
  /** Treble enhancement in dB (-12 to +12) */
  treble: number;
  /** Surround stereo width intensity (0 to 100) */
  surround: number;
  /** Channel balance (-1 left to +1 right) */
  balance: number;
}

export interface DesktopLyricConfig {
  enabled: boolean;
  locked: boolean;
  solidBackground: boolean;
  backgroundColor: string;
  backgroundOpacity: number; // 0 to 1
  textColor: string;
  highlightColor: string;
  fontSize: number;
  x: number;
  y: number;
}

export interface UiAppearanceConfig {
  backgroundColor: string;
  glassOpacity: number; // 0.12 to 0.92
  glassBlur: number; // 8 to 40 px
  albumArtBackdrop: boolean;
}

export interface ScanFolderItem {
  id: string;
  name: string;
  path: string;
  uri?: string;
  enabled: boolean;
}

export type DesktopCloseAction = 'ask' | 'minimize' | 'exit';

export interface AppSettings {
  theme: ThemeMode;
  language: LanguageCode;
  uiAppearance: UiAppearanceConfig;
  desktopLyric: DesktopLyricConfig;
  scanFolders: ScanFolderItem[];
  neteaseApiBase: string;
  simulateIosOpusCheck: boolean;
  ffmpegCached: boolean;
  closeAction?: DesktopCloseAction;
}
