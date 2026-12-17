import { describe, expect, it } from 'vitest';
import { buildArtistCacheEntries, parseArtistAndTitleFromFilename } from '@/utils/artistParser';
import type { Track } from '@/types/music';

describe('artistParser', () => {
  it('parses standard Artist - Title filenames with track numbers', () => {
    const res = parseArtistAndTitleFromFilename('01. 周杰伦 - 七里香.flac');
    expect(res.title).toBe('七里香');
    expect(res.artists).toEqual(['周杰伦']);
  });

  it('parses multi-artist filenames and bracket format', () => {
    const res1 = parseArtistAndTitleFromFilename('Aimer, SawanoHiroyuki - RE:I AM.opus');
    expect(res1.artists).toEqual(['Aimer', 'SawanoHiroyuki']);
    expect(res1.title).toBe('RE:I AM');

    const res2 = parseArtistAndTitleFromFilename('【米津玄師】Lemon.mp3');
    expect(res2.artists).toEqual(['米津玄師']);
    expect(res2.title).toBe('Lemon');

    const res3 = parseArtistAndTitleFromFilename('Maroon 5 - Sugar_hires.opus');
    expect(res3.artists).toEqual(['Maroon 5']);
    expect(res3.title).toBe('Sugar');

    const res4 = parseArtistAndTitleFromFilename('A - Song [Hi-Res] (24bit-96kHz).flac');
    expect(res4.title).toBe('Song');
  });

  it('builds artist cache entries grouped by parsed artists', () => {
    const tracks: Track[] = [
      {
        id: 't1',
        fileName: 'A - Song1.flac',
        relativePath: 'A - Song1.flac',
        title: 'Song1',
        artist: 'A / B',
        artists: ['A', 'B'],
        album: 'Alb',
        duration: 180,
        format: 'flac',
        size: 1000,
        lastModified: 1,
        folderName: 'Music'
      },
      {
        id: 't2',
        fileName: 'A - Song2.opus',
        relativePath: 'A - Song2.opus',
        title: 'Song2',
        artist: 'A',
        artists: ['A'],
        album: 'Alb',
        duration: 200,
        format: 'opus',
        size: 1000,
        lastModified: 1,
        folderName: 'Music'
      }
    ];
    const cache = buildArtistCacheEntries(tracks);
    expect(cache[0].artist).toBe('A');
    expect(cache[0].trackIds).toEqual(['t1', 't2']);
    expect(cache[1].artist).toBe('B');
    expect(cache[1].trackIds).toEqual(['t1']);
  });
});
