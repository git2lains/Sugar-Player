import type { LyricLine } from '@/types/music';

const TIME_TAG_RE = /\[(\d{1,3}):(\d{2})(?:[\.:](\d{1,3}))?\]/g;
const META_TAG_RE = /^\[(ti|ar|al|by|offset|re|ve):.*\]$/i;

export function parseLrc(raw: string): LyricLine[] {
  if (!raw || !raw.trim()) return [];
  const lines = raw.replace(/\r\n/g, '\n').replace(/\r/g, '\n').split('\n');
  const parsed: LyricLine[] = [];
  let offsetSeconds = 0;

  for (const rawLine of lines) {
    const trimmed = rawLine.trim();
    if (!trimmed) continue;

    const offsetMatch = trimmed.match(/^\[offset:([+-]?\d+)\]$/i);
    if (offsetMatch) {
      offsetSeconds = Number(offsetMatch[1]) / 1000;
      continue;
    }
    if (META_TAG_RE.test(trimmed)) continue;

    TIME_TAG_RE.lastIndex = 0;
    const timestamps: number[] = [];
    let match: RegExpExecArray | null;
    while ((match = TIME_TAG_RE.exec(trimmed)) !== null) {
      const min = Number(match[1]);
      const sec = Number(match[2]);
      const fracRaw = match[3] || '0';
      const frac = fracRaw.length === 3 ? Number(fracRaw) / 1000 : Number(fracRaw) / Math.pow(10, fracRaw.length);
      timestamps.push(Math.max(0, min * 60 + sec + frac + offsetSeconds));
    }

    const text = trimmed.replace(TIME_TAG_RE, '').trim();
    if (timestamps.length > 0) {
      for (const time of timestamps) {
        if (text) {
          parsed.push({ time, text });
        }
      }
    }
  }

  if (parsed.length === 0) {
    // Plain text fallback (unsynced lyrics)
    const plainLines = lines
      .map((l) => l.trim())
      .filter((l) => l && !META_TAG_RE.test(l));
    return plainLines.map((text, idx) => ({ time: idx * 3, text }));
  }

  parsed.sort((a, b) => a.time - b.time);
  return parsed;
}

/**
 * Merge main LRC lines with translated LRC lines by closest timestamp within tolerance.
 */
export function mergeTranslatedLyrics(main: LyricLine[], tlyricRaw: string): LyricLine[] {
  const trans = parseLrc(tlyricRaw);
  if (trans.length === 0) return main;

  return main.map((line) => {
    let bestMatch: LyricLine | null = null;
    let bestDiff = 0.6;
    for (const t of trans) {
      const diff = Math.abs(t.time - line.time);
      if (diff <= bestDiff) {
        bestDiff = diff;
        bestMatch = t;
      }
    }
    return bestMatch ? { ...line, translation: bestMatch.text } : line;
  });
}

export function findActiveLyricIndex(lines: LyricLine[], currentTime: number): number {
  if (lines.length === 0) return -1;
  let low = 0;
  let high = lines.length - 1;
  let ans = -1;
  while (low <= high) {
    const mid = (low + high) >> 1;
    if (lines[mid].time <= currentTime + 0.08) {
      ans = mid;
      low = mid + 1;
    } else {
      high = mid - 1;
    }
  }
  return ans;
}
