import type { CoverResult, Track } from '@/types/music';
import { idbGet, idbSet } from './storage';

/**
 * Resolve album cover strictly following the 5-tier priority chain:
 *   1. Custom cover (user uploaded)
 *   2. Local image file (same folder cover/folder/trackname image)
 *   3. Embedded audio metadata picture
 *   4. Cached online cover (IndexedDB Blob)
 *   5. Online cover match (NetEase / iTunes) -> cached locally as Blob
 */
export async function resolveCoverForTrack(
  track: Track,
  apiBase = '/api/netease'
): Promise<CoverResult> {
  // 1. Custom cover
  const customBlob = await idbGet<Blob>('custom_covers', track.id);
  if (customBlob) {
    return {
      source: 'custom',
      url: URL.createObjectURL(customBlob),
      revokeOnUnmount: true
    };
  }

  // 2. Local image file
  if (track.localCoverKey) {
    const localBlob = await idbGet<Blob>('local_covers', track.localCoverKey);
    if (localBlob) {
      return {
        source: 'local',
        url: URL.createObjectURL(localBlob),
        revokeOnUnmount: true
      };
    }
  }

  // 3. Embedded metadata cover (or Android MediaStore album cover)
  if (track.hasEmbeddedCover) {
    const metaBlob = await idbGet<Blob>('embedded_covers', track.id);
    if (metaBlob) {
      return {
        source: 'metadata',
        url: URL.createObjectURL(metaBlob),
        revokeOnUnmount: true
      };
    }
  }

  if (track.nativeCoverUri) {
    try {
      const res = await fetch(track.nativeCoverUri);
      if (res.ok) {
        const blob = await res.blob();
        if (blob.size > 0) {
          return {
            source: 'metadata',
            url: URL.createObjectURL(blob),
            revokeOnUnmount: true
          };
        }
      }
    } catch {
      // Fall through to cached online / online match
    }
  }

  // 4. Cached online cover
  const cachedBlob = await idbGet<Blob>('online_covers_cache', track.id);
  if (cachedBlob) {
    return {
      source: 'cached_online',
      url: URL.createObjectURL(cachedBlob),
      revokeOnUnmount: true
    };
  }

  // 5. Online cover match & cache to local IndexedDB
  try {
    const coverBlob = await fetchOnlineCoverBlob(track.title, track.artist, apiBase);
    if (coverBlob) {
      await idbSet('online_covers_cache', track.id, coverBlob);
      return {
        source: 'online',
        url: URL.createObjectURL(coverBlob),
        revokeOnUnmount: true
      };
    }
  } catch {
    // Offline fallback
  }

  return {
    source: 'none',
    url: ''
  };
}

export async function saveCustomCover(trackId: string, file: Blob): Promise<void> {
  await idbSet('custom_covers', trackId, file);
}

/**
 * Resolve cover thumbnail strictly from local caches (IndexedDB or nativeCoverUri)
 * without triggering network requests during list scrolling.
 */
export async function resolveCachedCoverThumbnail(
  track: Track
): Promise<{ url: string; revoke: boolean } | null> {
  const customBlob = await idbGet<Blob>('custom_covers', track.id).catch(() => undefined);
  if (customBlob) {
    return { url: URL.createObjectURL(customBlob), revoke: true };
  }

  if (track.localCoverKey) {
    const localBlob = await idbGet<Blob>('local_covers', track.localCoverKey).catch(() => undefined);
    if (localBlob) {
      return { url: URL.createObjectURL(localBlob), revoke: true };
    }
  }

  if (track.hasEmbeddedCover) {
    const metaBlob = await idbGet<Blob>('embedded_covers', track.id).catch(() => undefined);
    if (metaBlob) {
      return { url: URL.createObjectURL(metaBlob), revoke: true };
    }
  }

  const cachedOnline = await idbGet<Blob>('online_covers_cache', track.id).catch(() => undefined);
  if (cachedOnline) {
    return { url: URL.createObjectURL(cachedOnline), revoke: true };
  }

  if (track.nativeCoverUri) {
    return { url: track.nativeCoverUri, revoke: false };
  }

  return null;
}

async function fetchOnlineCoverBlob(
  title: string,
  artist: string,
  apiBase = '/api/netease'
): Promise<Blob | null> {
  const cleanArtist = artist === 'Unknown Artist' ? '' : artist;
  const query = `${title} ${cleanArtist}`.trim();
  if (!query) return null;

  // Try NetEase proxy first
  try {
    const base = apiBase.replace(/\/$/, '');
    const res = await fetch(`${base}?action=cover&keywords=${encodeURIComponent(query)}`, {
      signal: AbortSignal.timeout(7000)
    });
    if (res.ok) {
      const data = (await res.json()) as { coverUrl?: string };
      if (data.coverUrl) {
        const imgRes = await fetch(data.coverUrl, { signal: AbortSignal.timeout(7000) });
        if (imgRes.ok) {
          return await imgRes.blob();
        }
      }
    }
  } catch {
    // Fall through to iTunes Search API
  }

  // Public CORS-enabled iTunes Search API fallback
  try {
    const itunesUrl = `https://itunes.apple.com/search?term=${encodeURIComponent(query)}&entity=song&limit=1`;
    const res = await fetch(itunesUrl, { signal: AbortSignal.timeout(6000) });
    if (res.ok) {
      const json = (await res.json()) as { results?: Array<{ artworkUrl100?: string }> };
      const art = json.results?.[0]?.artworkUrl100?.replace('100x100bb', '600x600bb');
      if (art) {
        const imgRes = await fetch(art, { signal: AbortSignal.timeout(7000) });
        if (imgRes.ok) {
          return await imgRes.blob();
        }
      }
    }
  } catch {
    return null;
  }

  return null;
}
