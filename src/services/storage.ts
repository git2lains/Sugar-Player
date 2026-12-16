import { toRaw } from 'vue';
import type {
  AppSettings,
  ArtistCacheEntry,
  EqSettings,
  Playlist,
  Track
} from '@/types/music';

const DB_NAME = 'sugar-player-db';
const DB_VERSION = 1;

export type StoreName =
  | 'tracks'
  | 'playlists'
  | 'artists_cache'
  | 'local_lrc'
  | 'local_covers'
  | 'embedded_covers'
  | 'custom_lyrics'
  | 'custom_covers'
  | 'online_lyrics_cache'
  | 'lyrics_translation_cache'
  | 'online_covers_cache'
  | 'ffmpeg_cache'
  | 'handles'
  | 'kv';

const ALL_STORES: StoreName[] = [
  'tracks',
  'playlists',
  'artists_cache',
  'local_lrc',
  'local_covers',
  'embedded_covers',
  'custom_lyrics',
  'custom_covers',
  'online_lyrics_cache',
  'lyrics_translation_cache',
  'online_covers_cache',
  'ffmpeg_cache',
  'handles',
  'kv'
];

let dbPromise: Promise<IDBDatabase> | null = null;

// Runtime in-memory map for File objects
const sessionFileMap = new Map<string, File>();

export function setSessionAudioFile(trackId: string, file: File): void {
  sessionFileMap.set(trackId, file);
}

export function getSessionAudioFile(trackId: string): File | undefined {
  return sessionFileMap.get(trackId);
}

export function clearSessionAudioFiles(): void {
  sessionFileMap.clear();
}

/**
 * Recursively unwrap Vue 3 reactive Proxies into plain structured-cloneable values
 * while preserving binary Blobs, ArrayBuffers, TypedArrays, Dates, and FileSystemHandles.
 */
export function toPlainCloneable<T>(value: T): T {
  const raw = toRaw(value);
  if (raw === null || typeof raw !== 'object') {
    return raw;
  }
  const tag = Object.prototype.toString.call(raw);
  if (
    raw instanceof Blob ||
    raw instanceof ArrayBuffer ||
    ArrayBuffer.isView(raw) ||
    raw instanceof Date ||
    tag === '[object Blob]' ||
    tag === '[object File]' ||
    tag === '[object ArrayBuffer]' ||
    tag === '[object Date]'
  ) {
    return raw;
  }
  // Preserve FileSystemHandle (directory / file handles)
  if (typeof (raw as { kind?: unknown }).kind === 'string' && typeof (raw as { isSameEntry?: unknown }).isSameEntry === 'function') {
    return raw;
  }
  if (Array.isArray(raw)) {
    return raw.map((item) => toPlainCloneable(item)) as unknown as T;
  }
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
    if (v !== undefined) {
      out[k] = toPlainCloneable(v);
    }
  }
  return out as T;
}

export function openDatabase(): Promise<IDBDatabase> {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      for (const name of ALL_STORES) {
        if (!db.objectStoreNames.contains(name)) {
          db.createObjectStore(name);
        }
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
  return dbPromise;
}

export async function idbGet<T>(store: StoreName, key: string): Promise<T | undefined> {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(store, 'readonly');
    const req = tx.objectStore(store).get(key);
    req.onsuccess = () => resolve(req.result as T | undefined);
    req.onerror = () => reject(req.error);
  });
}

export async function idbSet<T>(store: StoreName, key: string, value: T): Promise<void> {
  const db = await openDatabase();
  const safeValue = toPlainCloneable(value);
  return new Promise((resolve, reject) => {
    const tx = db.transaction(store, 'readwrite');
    tx.objectStore(store).put(safeValue, key);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function idbDelete(store: StoreName, key: string): Promise<void> {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(store, 'readwrite');
    tx.objectStore(store).delete(key);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function idbClear(store: StoreName): Promise<void> {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(store, 'readwrite');
    tx.objectStore(store).clear();
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function saveTracksToCache(tracks: Track[]): Promise<void> {
  await idbSet('kv', 'library_tracks', tracks);
}

export async function loadTracksFromCache(): Promise<Track[]> {
  return (await idbGet<Track[]>('kv', 'library_tracks')) ?? [];
}

export async function saveArtistCache(entries: ArtistCacheEntry[]): Promise<void> {
  await idbSet('artists_cache', 'all_artists', entries);
}

export async function loadArtistCache(): Promise<ArtistCacheEntry[]> {
  return (await idbGet<ArtistCacheEntry[]>('artists_cache', 'all_artists')) ?? [];
}

export async function savePlaylistsToCache(playlists: Playlist[]): Promise<void> {
  await idbSet('playlists', 'user_playlists', playlists);
}

export async function loadPlaylistsFromCache(): Promise<Playlist[]> {
  return (await idbGet<Playlist[]>('playlists', 'user_playlists')) ?? [];
}

export async function saveSettingsToCache(settings: AppSettings): Promise<void> {
  await idbSet('kv', 'app_settings', settings);
}

export async function loadSettingsFromCache(): Promise<AppSettings | undefined> {
  return idbGet<AppSettings>('kv', 'app_settings');
}

export async function saveEqSettingsToCache(eq: EqSettings): Promise<void> {
  await idbSet('kv', 'eq_settings', eq);
}

export async function loadEqSettingsFromCache(): Promise<EqSettings | undefined> {
  return idbGet<EqSettings>('kv', 'eq_settings');
}

export async function clearOnlineCaches(): Promise<void> {
  await Promise.all([
    idbClear('online_lyrics_cache'),
    idbClear('lyrics_translation_cache'),
    idbClear('online_covers_cache')
  ]);
}
