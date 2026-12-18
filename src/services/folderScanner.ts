import { Capacitor } from '@capacitor/core';
import type { Track } from '@/types/music';
import { cleanTrackTitle, parseArtistAndTitleFromFilename, splitArtists } from '@/utils/artistParser';
import {
  detectAudioFormat,
  extractAudioMetadata,
  isSupportedAudioFile,
  parseAudioMetadataFromBytes
} from '@/utils/audioMetadata';
import { getSessionAudioFile, idbSet, setSessionAudioFile } from './storage';
import { saveLastDirectoryHandle } from './permissions';
import SugarNativeAudio from '@/native/sugarNativeAudio';

export interface ScanResult {
  tracks: Track[];
  hasOpus: boolean;
  folderName?: string;
}

const IMAGE_EXTS = new Set(['jpg', 'jpeg', 'png', 'webp', 'bmp']);

function getDirAndBase(relativePath: string): { dir: string; baseName: string; ext: string } {
  const norm = relativePath.replace(/\\/g, '/');
  const lastSlash = norm.lastIndexOf('/');
  const dir = lastSlash >= 0 ? norm.slice(0, lastSlash) : '';
  const fileName = lastSlash >= 0 ? norm.slice(lastSlash + 1) : norm;
  const dot = fileName.lastIndexOf('.');
  const baseName = dot >= 0 ? fileName.slice(0, dot) : fileName;
  const ext = dot >= 0 ? fileName.slice(dot + 1).toLowerCase() : '';
  return { dir, baseName, ext };
}

function stableTrackId(relativePath: string, size: number, lastModified: number): string {
  // FNV-1a deterministic 32-bit hash for stable cache keys across sessions
  const raw = `${relativePath}::${size}::${lastModified}`;
  let hash = 0x811c9dc5;
  for (let i = 0; i < raw.length; i++) {
    hash ^= raw.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return `trk_${(hash >>> 0).toString(36)}`;
}

async function processFileEntries(
  entries: Array<{ file: File; relativePath: string }>,
  folderName: string
): Promise<ScanResult> {
  const lrcByKey = new Map<string, File>();
  const coverByKey = new Map<string, File>();
  const folderCoverByDir = new Map<string, File>();
  const audioEntries: Array<{ file: File; relativePath: string }> = [];

  for (const item of entries) {
    const { dir, baseName, ext } = getDirAndBase(item.relativePath);
    if (item.file.name.startsWith('._') || item.file.name.startsWith('.')) continue;
    if (ext === 'lrc') {
      lrcByKey.set(`${dir}::${baseName.toLowerCase()}`, item.file);
    } else if (IMAGE_EXTS.has(ext)) {
      const lowerBase = baseName.toLowerCase();
      coverByKey.set(`${dir}::${lowerBase}`, item.file);
      if (['cover', 'folder', 'front', 'album', 'poster'].includes(lowerBase)) {
        folderCoverByDir.set(dir, item.file);
      }
    } else if (isSupportedAudioFile(item.file.name)) {
      audioEntries.push(item);
    }
  }

  const tracks: Track[] = [];
  let hasOpus = false;

  for (const item of audioEntries) {
    const { file, relativePath } = item;
    const { dir, baseName } = getDirAndBase(relativePath);
    const format = detectAudioFormat(file.name);
    if (format === 'opus') hasOpus = true;

    const id = stableTrackId(relativePath, file.size, file.lastModified);
    setSessionAudioFile(id, file);

    // Filename-based artist & title identification (primary rule for Artist categorization)
    const parsedName = parseArtistAndTitleFromFilename(file.name);
    // Fast initial header peek (512KB) during folder scan so importing 600+ lossless files stays instant;
    // tracks with multi-MB embedded covers expand lazily to 12MB upon playback in refreshTrackAssets().
    const meta = await extractAudioMetadata(file, format, 512 * 1024);

    const title = meta.title?.trim() || parsedName.title;
    const artists =
      parsedName.artist !== 'Unknown Artist'
        ? parsedName.artists
        : meta.artist
          ? splitArtists(meta.artist)
          : ['Unknown Artist'];

    let localLrcKey: string | undefined;
    const matchedLrc = lrcByKey.get(`${dir}::${baseName.toLowerCase()}`);
    if (matchedLrc) {
      localLrcKey = `lrc_${id}`;
      const buf = await matchedLrc.arrayBuffer();
      await idbSet('local_lrc', localLrcKey, buf);
    }

    let localCoverKey: string | undefined;
    const matchedCover = coverByKey.get(`${dir}::${baseName.toLowerCase()}`) || folderCoverByDir.get(dir);
    if (matchedCover) {
      localCoverKey = `cov_${id}`;
      await idbSet('local_covers', localCoverKey, matchedCover);
    }

    let hasEmbeddedCover = false;
    if (meta.coverBlob) {
      hasEmbeddedCover = true;
      await idbSet('embedded_covers', id, meta.coverBlob);
    }

    const computedBitrate =
      meta.bitrate ||
      (meta.durationHint && meta.durationHint > 0 ? Math.round((file.size * 8) / (meta.durationHint * 1000)) : undefined);

    tracks.push({
      id,
      fileName: file.name,
      relativePath,
      title,
      artist: artists.join(' / '),
      artists,
      album: meta.album?.trim() || folderName || 'Local Music',
      duration: meta.durationHint || 0,
      format,
      size: file.size,
      sampleRate: meta.sampleRate,
      bitrate: computedBitrate,
      lastModified: file.lastModified,
      folderName,
      localLrcKey,
      localCoverKey,
      embeddedLyrics: meta.lyrics,
      hasEmbeddedCover
    });
  }

  return { tracks, hasOpus };
}


async function collectDirectoryRecursive(
  dirHandle: FileSystemDirectoryHandle,
  prefix = ''
): Promise<Array<{ file: File; relativePath: string }>> {
  const out: Array<{ file: File; relativePath: string }> = [];
  const entries = (dirHandle as unknown as {
    values(): AsyncIterable<FileSystemHandle>;
  }).values();

  for await (const handle of entries) {
    const rel = prefix ? `${prefix}/${handle.name}` : handle.name;
    if (handle.kind === 'file') {
      const file = await (handle as FileSystemFileHandle).getFile();
      out.push({ file, relativePath: rel });
    } else if (handle.kind === 'directory') {
      const sub = await collectDirectoryRecursive(handle as FileSystemDirectoryHandle, rel);
      out.push(...sub);
    }
  }
  return out;
}

export function supportsDirectoryPicker(): boolean {
  return typeof window !== 'undefined' && typeof (window as unknown as { showDirectoryPicker?: unknown }).showDirectoryPicker === 'function';
}

export async function scanWithDirectoryPicker(): Promise<ScanResult | null> {
  const picker = (window as unknown as { showDirectoryPicker: (opts?: { mode?: 'read' }) => Promise<FileSystemDirectoryHandle> }).showDirectoryPicker;
  const dirHandle = await picker({ mode: 'read' });
  await saveLastDirectoryHandle(dirHandle);
  const entries = await collectDirectoryRecursive(dirHandle, dirHandle.name);
  const res = await processFileEntries(entries, dirHandle.name);
  return { ...res, folderName: dirHandle.name };
}

export async function scanFromSavedDirectoryHandle(dirHandle: FileSystemDirectoryHandle): Promise<ScanResult> {
  const res = await processFileEntries(await collectDirectoryRecursive(dirHandle, dirHandle.name), dirHandle.name);
  return { ...res, folderName: dirHandle.name };
}

export async function scanFromFileList(fileList: FileList): Promise<ScanResult> {
  const entries: Array<{ file: File; relativePath: string }> = [];
  let folderName = 'Local Files';

  for (let i = 0; i < fileList.length; i++) {
    const file = fileList[i];
    const rel = (file as File & { webkitRelativePath?: string }).webkitRelativePath || file.name;
    if (i === 0 && rel.includes('/')) {
      folderName = rel.split('/')[0];
    }
    entries.push({ file, relativePath: rel });
  }

  const res = await processFileEntries(entries, folderName);
  return { ...res, folderName };
}

/**
 * Scan native device music on Capacitor Android/iOS via SugarNativeAudio plugin.
 * Supports filtering to user-configured scan folders.
 */
export async function scanNativeMobileLibrary(folderFilters?: string[]): Promise<ScanResult> {
  const res = await SugarNativeAudio.scanDeviceAudio(
    folderFilters && folderFilters.length > 0 ? { folders: folderFilters } : undefined
  );
  const tracks: Track[] = [];
  let hasOpus = false;

  for (const item of res.files) {
    const format = detectAudioFormat(item.name);
    if (format === 'opus') hasOpus = true;
    const parsedName = parseArtistAndTitleFromFilename(item.name);
    const artists =
      parsedName.artist !== 'Unknown Artist'
        ? parsedName.artists
        : item.artist
          ? splitArtists(item.artist)
          : ['Unknown Artist'];

    const rawBase = item.name.replace(/\.[^.]+$/, '').trim();
    const rawMediaTitle = item.title?.trim() || '';
    const useMediaTitle =
      rawMediaTitle.length > 0 &&
      rawMediaTitle.toLowerCase() !== '<unknown>' &&
      rawMediaTitle.toLowerCase() !== rawBase.toLowerCase();
    const title = cleanTrackTitle(useMediaTitle ? rawMediaTitle : parsedName.title || item.name);

    tracks.push({
      id: stableTrackId(item.path || item.uri, item.size || 0, 0),
      fileName: item.name,
      relativePath: item.path || item.name,
      title,
      artist: artists.join(' / '),
      artists,
      album: item.album || 'Device Music',
      duration: item.duration || 0,
      format,
      size: item.size || 0,
      lastModified: Date.now(),
      folderName: 'Device Storage',
      nativeUri: item.uri,
      nativeCoverUri: item.albumArtUri ? Capacitor.convertFileSrc(item.albumArtUri) : undefined
    });
  }

  return { tracks, hasOpus };
}

function base64ToUint8(b64: string): Uint8Array {
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) {
    out[i] = bin.charCodeAt(i);
  }
  return out;
}

/**
 * Lazily extract full embedded lyrics & high-res cover art (up to 12MB headers)
 * for both Web File objects and Android/iOS nativeUri tracks on playback.
 */
export async function hydrateTrackMetadataOnDemand(track: Track): Promise<Track> {
  const cleanedInitialTitle = cleanTrackTitle(track.title);
  if (track.embeddedLyrics && track.hasEmbeddedCover) {
    return cleanedInitialTitle !== track.title ? { ...track, title: cleanedInitialTitle } : track;
  }

  let updated = { ...track, title: cleanedInitialTitle };
  try {
    const sessionFile = getSessionAudioFile(track.id);
    if (sessionFile) {
      const meta = await extractAudioMetadata(sessionFile, track.format, 12 * 1024 * 1024);
      if (meta.title?.trim()) updated.title = cleanTrackTitle(meta.title.trim());
      if (meta.lyrics && !updated.embeddedLyrics) {
        updated.embeddedLyrics = meta.lyrics;
      }
      if (meta.coverBlob && !updated.hasEmbeddedCover) {
        await idbSet('embedded_covers', track.id, meta.coverBlob);
        updated.hasEmbeddedCover = true;
      }
      if (meta.sampleRate && !updated.sampleRate) updated.sampleRate = meta.sampleRate;
      if (meta.durationHint && meta.durationHint > 0 && !updated.duration) {
        updated.duration = meta.durationHint;
      }
      if (meta.bitrate && !updated.bitrate) {
        updated.bitrate = meta.bitrate;
      } else if (!updated.bitrate && updated.duration > 0 && updated.size > 0) {
        updated.bitrate = Math.round((updated.size * 8) / (updated.duration * 1000));
      }
      return updated;
    }

    if (track.nativeUri) {
      // Progressive read: 512KB first (handles ~85% of tracks); expand to 8MB only if header incomplete
      const caps = track.format === 'opus' || track.format === 'ogg'
        ? [512 * 1024, 8 * 1024 * 1024]
        : [1024 * 1024];

      for (const maxBytes of caps) {
        const res = await SugarNativeAudio.readTrackHeaderBytes({
          uri: track.nativeUri,
          maxBytes
        });
        if (!res.base64) break;
        const bytes = base64ToUint8(res.base64);
        const meta = parseAudioMetadataFromBytes(bytes, track.format);
        if (meta.title?.trim()) updated.title = cleanTrackTitle(meta.title.trim());
        if (meta.lyrics && !updated.embeddedLyrics) {
          updated.embeddedLyrics = meta.lyrics;
        }
        if (meta.coverBlob && !updated.hasEmbeddedCover) {
          await idbSet('embedded_covers', track.id, meta.coverBlob);
          updated.hasEmbeddedCover = true;
        }
        if (meta.sampleRate && !updated.sampleRate) updated.sampleRate = meta.sampleRate;
        if (meta.bitrate && !updated.bitrate) updated.bitrate = meta.bitrate;
        if (meta.lyrics || meta.coverBlob || bytes.length < maxBytes) {
          break;
        }
      }
    }
  } catch {
    // Graceful fallback if file permission expired
  }
  return updated;
}

