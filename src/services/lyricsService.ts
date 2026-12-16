import { Capacitor, CapacitorHttp } from '@capacitor/core';
import type { LyricLine, LyricsResult, Track } from '@/types/music';
import { decodeTextAuto } from '@/utils/encoding';
import { mergeTranslatedLyrics, parseLrc } from '@/utils/lrcParser';
import { idbGet, idbSet } from './storage';

interface CachedOnlineLyric {
  rawLrc: string;
  tlyric?: string;
  neteaseId?: number;
  updatedAt: number;
}

export interface NeteaseLyricResponse {
  neteaseId?: number;
  lrc?: string;
  tlyric?: string;
}

/**
 * Resolve track lyrics strictly following the 5-tier priority chain:
 *   1. Custom lyrics (user uploaded / edited)
 *   2. Local .lrc file (paired from same folder, auto ANSI & UTF-8 decoded)
 *   3. Embedded audio metadata lyrics
 *   4. Cached online lyrics (IndexedDB)
 *   5. Online NetEase Cloud Music match (and cache locally)
 */
export async function resolveLyricsForTrack(
  track: Track,
  apiBase = '/api/netease'
): Promise<LyricsResult> {
  // 1. Custom lyrics
  const customRaw = await idbGet<string>('custom_lyrics', track.id);
  if (customRaw && customRaw.trim()) {
    return buildResult('custom', customRaw, await idbGet<string>('lyrics_translation_cache', track.id));
  }

  // 2. Local .lrc file
  if (track.localLrcKey) {
    const localBytes = await idbGet<ArrayBuffer>('local_lrc', track.localLrcKey);
    if (localBytes) {
      const decoded = decodeTextAuto(localBytes);
      if (decoded.trim()) {
        return buildResult('local', decoded, await idbGet<string>('lyrics_translation_cache', track.id));
      }
    }
  }

  // 3. Embedded metadata lyrics
  if (track.embeddedLyrics && track.embeddedLyrics.trim()) {
    return buildResult('metadata', track.embeddedLyrics, await idbGet<string>('lyrics_translation_cache', track.id));
  }

  // 4. Cached online lyrics
  const cachedOnline = await idbGet<CachedOnlineLyric>('online_lyrics_cache', track.id);
  if (cachedOnline && cachedOnline.rawLrc.trim()) {
    const cachedTrans = cachedOnline.tlyric || (await idbGet<string>('lyrics_translation_cache', track.id));
    return buildResult('cached_online', cachedOnline.rawLrc, cachedTrans, cachedOnline.neteaseId);
  }

  // 5. Online NetEase Cloud Music match
  try {
    const online = await fetchNeteaseLyrics(track.title, track.artist, apiBase);
    if (online && online.lrc && online.lrc.trim()) {
      await idbSet<CachedOnlineLyric>('online_lyrics_cache', track.id, {
        rawLrc: online.lrc,
        tlyric: online.tlyric,
        neteaseId: online.neteaseId,
        updatedAt: Date.now()
      });
      if (online.tlyric) {
        await idbSet('lyrics_translation_cache', track.id, online.tlyric);
      }
      return buildResult('online', online.lrc, online.tlyric, online.neteaseId);
    }
  } catch {
    // Offline or blocked - gracefully fall through
  }

  return {
    source: 'none',
    rawLrc: '',
    lines: [],
    hasTranslation: false
  };
}

function buildResult(
  source: LyricsResult['source'],
  rawLrc: string,
  tlyric?: string,
  neteaseId?: number
): LyricsResult {
  const baseLines = parseLrc(rawLrc);
  const lines = tlyric ? mergeTranslatedLyrics(baseLines, tlyric) : baseLines;
  const hasTranslation = lines.some((l) => Boolean(l.translation));
  return {
    source,
    rawLrc,
    lines,
    hasTranslation,
    neteaseId
  };
}

export async function saveCustomLyrics(trackId: string, rawBytesOrText: ArrayBuffer | string): Promise<string> {
  const text = typeof rawBytesOrText === 'string' ? rawBytesOrText : decodeTextAuto(rawBytesOrText);
  await idbSet('custom_lyrics', trackId, text);
  return text;
}

export async function fetchNeteaseLyrics(
  title: string,
  artist: string,
  apiBase = '/api/netease'
): Promise<NeteaseLyricResponse | null> {
  const cleanTitle = title.replace(/(?:_hires|_H|_L)$/i, '').trim();
  const cleanArtist = artist === 'Unknown Artist' ? '' : artist;
  const query = `${cleanTitle} ${cleanArtist}`.trim();
  if (!query) return null;

  // 1. Try Cloudflare Pages Function / custom proxy endpoint
  try {
    const base = apiBase.replace(/\/$/, '');
    const url = `${base}?action=match&keywords=${encodeURIComponent(query)}`;
    const res = await fetch(url, { signal: AbortSignal.timeout(7000) });
    const ct = res.headers.get('content-type') || '';
    if (res.ok && ct.includes('application/json')) {
      const data = (await res.json()) as {
        id?: number;
        lrc?: string;
        tlyric?: string;
      };
      if (data && data.lrc) {
        return {
          neteaseId: data.id,
          lrc: data.lrc,
          tlyric: data.tlyric
        };
      }
    }
  } catch {
    // Fall through to native CapacitorHttp direct request
  }

  // 2. Native Capacitor (Android/iOS) direct NetEase Cloud Music fallback (bypasses browser CORS)
  if (Capacitor.isNativePlatform()) {
    try {
      const searchRes = await CapacitorHttp.get({
        url: `https://music.163.com/api/search/get/web?csrf_token=&s=${encodeURIComponent(query)}&type=1&offset=0&total=true&limit=1`,
        headers: { Referer: 'https://music.163.com/' }
      });
      const songId = searchRes.data?.result?.songs?.[0]?.id as number | undefined;
      if (!songId) return null;
      const lrcRes = await CapacitorHttp.get({
        url: `https://music.163.com/api/song/lyric?id=${songId}&lv=1&kv=1&tv=-1`,
        headers: { Referer: 'https://music.163.com/' }
      });
      const lrc = lrcRes.data?.lrc?.lyric as string | undefined;
      const tlyric = lrcRes.data?.tlyric?.lyric as string | undefined;
      if (lrc) {
        return { neteaseId: songId, lrc, tlyric };
      }
    } catch {
      return null;
    }
  }

  return null;
}

/**
 * Translate lyrics lines to Chinese (or target language) and persist in local IndexedDB cache.
 */
export async function translateAndCacheLyrics(
  track: Track,
  lines: LyricLine[],
  targetLang: 'zh-CN' | 'en' = 'zh-CN',
  apiBase = '/api/netease'
): Promise<LyricLine[]> {
  if (lines.length === 0) return lines;

  // Check cached translation first
  const cachedTlyric = await idbGet<string>('lyrics_translation_cache', track.id);
  if (cachedTlyric) {
    return mergeTranslatedLyrics(lines, cachedTlyric);
  }

  // Try NetEase tlyric if available
  try {
    const netease = await fetchNeteaseLyrics(track.title, track.artist, apiBase);
    if (netease?.tlyric) {
      await idbSet('lyrics_translation_cache', track.id, netease.tlyric);
      return mergeTranslatedLyrics(lines, netease.tlyric);
    }
  } catch {
    // Fallback to translation endpoint
  }

  // Batch translate via Cloudflare Function or public MyMemory / Google GTX compatible endpoint
  const tl = targetLang === 'zh-CN' ? 'zh-CN' : 'en';
  const translatedLines: LyricLine[] = [];
  const tlyricParts: string[] = [];

  // Join in batches of 15 lines to stay fast and respectful
  for (let i = 0; i < lines.length; i += 15) {
    const chunk = lines.slice(i, i + 15);
    const joined = chunk.map((c) => c.text).join('\n');
    let translatedText = '';
    try {
      const proxyRes = await fetch(
        `${apiBase.replace(/\/$/, '')}?action=translate&tl=${encodeURIComponent(tl)}&q=${encodeURIComponent(joined)}`,
        { signal: AbortSignal.timeout(7000) }
      );
      const ct = proxyRes.headers.get('content-type') || '';
      if (proxyRes.ok && ct.includes('application/json')) {
        const json = (await proxyRes.json()) as { translated?: string };
        translatedText = json.translated || '';
      }
    } catch {
      // ignore and fall through to MyMemory public API
    }

    if (!translatedText) {
      try {
        const langPair = tl === 'zh-CN' ? 'en|zh-CN' : 'zh-CN|en';
        const mmRes = await fetch(
          `https://api.mymemory.translated.net/get?q=${encodeURIComponent(joined)}&langpair=${encodeURIComponent(langPair)}`,
          { signal: AbortSignal.timeout(7000) }
        );
        if (mmRes.ok) {
          const mmJson = (await mmRes.json()) as { responseData?: { translatedText?: string } };
          translatedText = mmJson.responseData?.translatedText || '';
        }
      } catch {
        // ignore offline
      }
    }

    const splitTrans = translatedText ? translatedText.split('\n') : [];
    chunk.forEach((orig, idx) => {
      const tr = splitTrans[idx]?.trim() || '';
      const minutes = String(Math.floor(orig.time / 60)).padStart(2, '0');
      const seconds = (orig.time % 60).toFixed(2).padStart(5, '0');
      if (tr) {
        tlyricParts.push(`[${minutes}:${seconds}]${tr}`);
      }
      translatedLines.push({
        ...orig,
        translation: tr || orig.translation
      });
    });
  }

  if (tlyricParts.length > 0) {
    await idbSet('lyrics_translation_cache', track.id, tlyricParts.join('\n'));
  }

  return translatedLines;
}
