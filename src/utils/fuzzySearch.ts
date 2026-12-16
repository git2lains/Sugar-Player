import type { Track } from '@/types/music';

/**
 * Fuzzy search across track title, artist, album, and fileName.
 * Supports multi-token space-separated queries and subsequence fuzzy matching.
 */
export function fuzzyScore(query: string, target: string): number {
  const q = query.trim().toLowerCase();
  const t = target.toLowerCase();
  if (!q) return 1;
  if (!t) return 0;

  if (t === q) return 1000;
  const exactIdx = t.indexOf(q);
  if (exactIdx !== -1) {
    // Higher score if match appears earlier
    return 600 - Math.min(exactIdx, 200) + (q.length / t.length) * 100;
  }

  // Subsequence fuzzy matching (characters appear in order)
  let qi = 0;
  let score = 0;
  let consecutive = 0;
  for (let ti = 0; ti < t.length && qi < q.length; ti++) {
    if (t[ti] === q[qi]) {
      qi++;
      consecutive++;
      score += 10 + consecutive * 6;
    } else {
      consecutive = 0;
    }
  }

  if (qi < q.length) return 0;
  return score;
}

export function fuzzySearchTracks(tracks: Track[], rawQuery: string): Track[] {
  const tokens = rawQuery
    .trim()
    .toLowerCase()
    .split(/\s+/)
    .filter(Boolean);
  if (tokens.length === 0) return tracks;

  const scored: { track: Track; score: number }[] = [];

  for (const track of tracks) {
    let totalScore = 0;
    let allTokensMatched = true;

    for (const token of tokens) {
      const sTitle = fuzzyScore(token, track.title) * 1.6;
      const sArtist = fuzzyScore(token, track.artist) * 1.4;
      const sAlbum = fuzzyScore(token, track.album) * 1.0;
      const sFile = fuzzyScore(token, track.fileName) * 1.1;
      const best = Math.max(sTitle, sArtist, sAlbum, sFile);
      if (best <= 0) {
        allTokensMatched = false;
        break;
      }
      totalScore += best;
    }

    if (allTokensMatched) {
      scored.push({ track, score: totalScore });
    }
  }

  scored.sort((a, b) => b.score - a.score);
  return scored.map((item) => item.track);
}
