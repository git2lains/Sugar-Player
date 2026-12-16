import type { ArtistCacheEntry, Track } from '@/types/music';

const MULTI_ARTIST_SPLIT_RE = /\s*(?:,|、|\/|&|\bfeat\.?\b|\bft\.?\b|\bwith\b)\s*/i;
const TRACK_PREFIX_RE = /^\s*(?:\d{1,3}[\.\-\s_]+(?=\S)|\[\d+\]\s*)/;
const BRACKET_ARTIST_RE = /^【([^】]+)】\s*(.+)$/;
const DASH_SPLIT_RE = /^(.+?)\s+[-–—]\s+(.+)$/;

export interface ParsedFilenameInfo {
  title: string;
  artist: string;
  artists: string[];
}

export function splitArtists(rawArtist: string): string[] {
  const cleaned = rawArtist.trim();
  if (!cleaned) return ['Unknown Artist'];
  const parts = cleaned
    .split(MULTI_ARTIST_SPLIT_RE)
    .map((p) => p.trim())
    .filter(Boolean);
  return parts.length > 0 ? Array.from(new Set(parts)) : ['Unknown Artist'];
}

/**
 * Extract artist and title directly from audio filename.
 * Supports:
 *  - "Artist - Title.flac"
 *  - "01. Artist1, Artist2 - Title (Remix).opus"
 *  - "【Artist】Title.mp3"
 *  - "Title.wav" -> Unknown Artist
 */
export function parseArtistAndTitleFromFilename(fileName: string): ParsedFilenameInfo {
  const withoutExt = fileName.replace(/\.[^.]+$/, '').trim();
  const stripped = withoutExt.replace(TRACK_PREFIX_RE, '').trim();

  const bracketMatch = stripped.match(BRACKET_ARTIST_RE);
  if (bracketMatch) {
    const artistRaw = bracketMatch[1].trim();
    const title = bracketMatch[2].trim() || stripped;
    const artists = splitArtists(artistRaw);
    return {
      title,
      artist: artists.join(' / '),
      artists
    };
  }

  const dashMatch = stripped.match(DASH_SPLIT_RE);
  if (dashMatch) {
    const artistRaw = dashMatch[1].trim();
    const title = dashMatch[2].trim() || stripped;
    const artists = splitArtists(artistRaw);
    return {
      title,
      artist: artists.join(' / '),
      artists
    };
  }

  return {
    title: stripped || withoutExt || fileName,
    artist: 'Unknown Artist',
    artists: ['Unknown Artist']
  };
}

/**
 * Group tracks by parsed artist names for caching into device storage.
 */
export function buildArtistCacheEntries(tracks: Track[]): ArtistCacheEntry[] {
  const map = new Map<string, string[]>();
  const now = Date.now();

  for (const track of tracks) {
    const artistList =
      track.artists && track.artists.length > 0
        ? track.artists
        : parseArtistAndTitleFromFilename(track.fileName).artists;

    for (const artist of artistList) {
      const key = artist.trim() || 'Unknown Artist';
      const existing = map.get(key);
      if (existing) {
        if (!existing.includes(track.id)) {
          existing.push(track.id);
        }
      } else {
        map.set(key, [track.id]);
      }
    }
  }

  return Array.from(map.entries())
    .map(([artist, trackIds]) => ({
      artist,
      trackIds,
      updatedAt: now
    }))
    .sort((a, b) => b.trackIds.length - a.trackIds.length || a.artist.localeCompare(b.artist));
}
