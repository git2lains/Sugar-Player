import { describe, expect, it } from 'vitest';
import { decodeTextAuto } from '@/utils/encoding';
import { findActiveLyricIndex, mergeTranslatedLyrics, parseLrc } from '@/utils/lrcParser';

describe('encoding & lrcParser', () => {
  it('decodes UTF-8 with and without BOM', () => {
    const utf8 = new TextEncoder().encode('[00:01.00]晴天 - Sugar Player');
    expect(decodeTextAuto(utf8)).toBe('[00:01.00]晴天 - Sugar Player');

    const bomBytes = new Uint8Array([0xef, 0xbb, 0xbf, ...utf8]);
    expect(decodeTextAuto(bomBytes)).toBe('[00:01.00]晴天 - Sugar Player');
  });

  it('decodes ANSI (GBK/GB18030) bytes without mojibake', () => {
    // GBK bytes for "中文歌词"
    const gbkBytes = new Uint8Array([0xd6, 0xd0, 0xce, 0xc4, 0xb8, 0xe8, 0xb4, 0xca]);
    expect(decodeTextAuto(gbkBytes)).toBe('中文歌词');
  });

  it('parses LRC timestamps, merges translations, and binary-searches active line', () => {
    const raw = '[00:05.00]Hello\n[00:10.50][00:20.00]World';
    const lines = parseLrc(raw);
    expect(lines.length).toBe(3);
    expect(lines[1].text).toBe('World');

    const merged = mergeTranslatedLyrics(lines, '[00:05.00]你好\n[00:10.50]世界');
    expect(merged[0].translation).toBe('你好');
    expect(merged[1].translation).toBe('世界');

    expect(findActiveLyricIndex(merged, 6)).toBe(0);
    expect(findActiveLyricIndex(merged, 11)).toBe(1);
    expect(findActiveLyricIndex(merged, 21)).toBe(2);
  });
});
