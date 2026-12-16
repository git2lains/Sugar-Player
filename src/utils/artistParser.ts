import type { ArtistCacheEntry, Track } from '@/types/music';

const MULTI_ARTIST_SPLIT_RE =
  /\s*(?:,|、|\/|&|\s+_\s+|\bfeat\.?\b|\bft\.?\b|\bwith\b)\s*|(?<=[\u4e00-\u9fa5])_(?=[\u4e00-\u9fa5])/i;
const TRACK_PREFIX_RE = /^\s*(?:\d{1,3}[\.\-\s_]+(?=\S)|\[\d+\]\s*)/;
const BRACKET_ARTIST_RE = /^【([^】]+)】\s*(.+)$/;
const SPACED_DASH_RE = /^(.+?)\s+[-–—]\s+(.+)$/;
const HALF_SPACED_DASH_RE = /^(.+?)(?:\s+[-–—]\s*|\s*[-–—]\s+)(.+)$/;
const UNSPACED_DASH_RE = /^([^-–—]+?)[-–—]([^-–—]+)$/;

export interface ParsedFilenameInfo {
  title: string;
  artist: string;
  artists: string[];
}

export function normalizeArtistName(raw: string): string {
  let s = raw.trim();
  if (!s) return '';
  // Normalize filesystem-safe abbreviations like G_E_M_邓紫棋 -> G.E.M. 邓紫棋, S_H_E -> S.H.E
  s = s.replace(/\b([A-Za-z])_([A-Za-z])_([A-Za-z])_(?=[\u4e00-\u9fa5A-Za-z])/g, '$1.$2.$3. ');
  s = s.replace(/\b([A-Za-z])_([A-Za-z])_([A-Za-z])\b/g, '$1.$2.$3');
  s = s.replace(/\s+/g, ' ').trim();
  return s;
}

export function splitArtists(rawArtist: string): string[] {
  const cleaned = rawArtist.trim();
  if (!cleaned) return ['Unknown Artist'];
  const parts = cleaned
    .split(MULTI_ARTIST_SPLIT_RE)
    .map((p) => normalizeArtistName(p))
    .filter(Boolean);
  return parts.length > 0 ? Array.from(new Set(parts)) : ['Unknown Artist'];
}

/**
 * Extract artist and title directly from audio filename.
 * Supports:
 *  - "Artist - Title.opus"
 *  - "01. Artist1, Artist2 - Title.flac"
 *  - "Artist1 _ Artist2 - Title.opus"
 *  - "Artist-Title.opus" / "Artist -Title.opus"
 *  - "【Artist】Title.mp3"
 */
export function parseArtistAndTitleFromFilename(fileName: string): ParsedFilenameInfo {
  const withoutExt = fileName.replace(/\.[^.]+$/, '').trim();
  const stripped = withoutExt.replace(TRACK_PREFIX_RE, '').trim();

  const match =
    stripped.match(BRACKET_ARTIST_RE) ||
    stripped.match(SPACED_DASH_RE) ||
    stripped.match(HALF_SPACED_DASH_RE) ||
    stripped.match(UNSPACED_DASH_RE);

  if (match) {
    const artistRaw = match[1].trim();
    const title = match[2].trim() || stripped;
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
 * Group tracks by parsed artist names (merging case variants cleanly) for local device caching.
 */
export function buildArtistCacheEntries(tracks: Track[]): ArtistCacheEntry[] {
  const map = new Map<string, { display: string; trackIds: string[] }>();
  const now = Date.now();

  for (const track of tracks) {
    const rawList =
      track.artists && track.artists.length > 0
        ? track.artists
        : parseArtistAndTitleFromFilename(track.fileName).artists;

    for (const rawArtist of rawList) {
      const display = normalizeArtistName(rawArtist) || 'Unknown Artist';
      const key = display.toLowerCase();
      const existing = map.get(key);
      if (existing) {
        if (!existing.trackIds.includes(track.id)) {
          existing.trackIds.push(track.id);
        }
      } else {
        map.set(key, { display, trackIds: [track.id] });
      }
    }
  }

  return Array.from(map.values())
    .map(({ display, trackIds }) => ({
      artist: display,
      trackIds,
      updatedAt: now
    }))
    .sort((a, b) => b.trackIds.length - a.trackIds.length || a.artist.localeCompare(b.artist));
}
