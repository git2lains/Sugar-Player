import { Capacitor } from '@capacitor/core';
import type { Track } from '@/types/music';
import { parseArtistAndTitleFromFilename, splitArtists } from '@/utils/artistParser';
import { detectAudioFormat, extractAudioMetadata, isSupportedAudioFile } from '@/utils/audioMetadata';
import { idbSet, setSessionAudioFile } from './storage';
import { saveLastDirectoryHandle } from './permissions';
import SugarNativeAudio from '@/native/sugarNativeAudio';

export interface ScanResult {
  tracks: Track[];
  hasOpus: boolean;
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
    const meta = await extractAudioMetadata(file, format);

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
  return processFileEntries(entries, dirHandle.name);
}

export async function scanFromSavedDirectoryHandle(dirHandle: FileSystemDirectoryHandle): Promise<ScanResult> {
  const entries = await collectDirectoryRecursive(dirHandle, dirHandle.name);
  return processFileEntries(entries, dirHandle.name);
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

  return processFileEntries(entries, folderName);
}

/**
 * Scan native device music on Capacitor Android/iOS via SugarNativeAudio plugin.
 */
export async function scanNativeMobileLibrary(): Promise<ScanResult> {
  const res = await SugarNativeAudio.scanDeviceAudio();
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

    tracks.push({
      id: stableTrackId(item.path || item.uri, item.size || 0, 0),
      fileName: item.name,
      relativePath: item.path || item.name,
      title: item.title || parsedName.title,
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
