import { describe, expect, it } from 'vitest';
import { EQ_BAND_FREQUENCIES, EQ_PRESETS } from '@/services/equalizerEngine';
import { idbDelete, idbSet } from '@/services/storage';
import { resolveLyricsForTrack } from '@/services/lyricsService';
import { resolveCoverForTrack } from '@/services/coverService';
import type { EqPresetId, Track } from '@/types/music';

describe('24-band EQ & 5-tier priority chain', () => {
  it('defines 24 frequencies and all 10 required genre presets', () => {
    expect(EQ_BAND_FREQUENCIES.length).toBe(24);
    const required: EqPresetId[] = [
      'pop',
      'classical',
      'jazz',
      'rock',
      'country',
      'dance',
      'ballad',
      'vocal',
      'blues',
      'electronic'
    ];
    for (const id of required) {
      expect(EQ_PRESETS[id]).toHaveLength(24);
    }
  });

  it('resolves lyrics strictly in priority: custom > local > metadata > cached_online', async () => {
    const track: Track = {
      id: 'prio_lrc_1',
      fileName: 'Singer - Song.opus',
      relativePath: 'Singer - Song.opus',
      title: 'Song',
      artist: 'Singer',
      artists: ['Singer'],
      album: 'Alb',
      duration: 180,
      format: 'opus',
      size: 100,
      lastModified: 1,
      folderName: 'Music',
      localLrcKey: 'local_lrc_key_1',
      embeddedLyrics: '[00:01.00]Metadata Lyric'
    };

    await idbSet('custom_lyrics', track.id, '[00:01.00]Custom Lyric');
    await idbSet('local_lrc', 'local_lrc_key_1', new TextEncoder().encode('[00:01.00]Local Lyric').buffer);
    await idbSet('online_lyrics_cache', track.id, {
      rawLrc: '[00:01.00]Cached Online Lyric',
      updatedAt: Date.now()
    });

    // 1. Custom wins
    let res = await resolveLyricsForTrack(track);
    expect(res.source).toBe('custom');
    expect(res.lines[0].text).toBe('Custom Lyric');

    // 2. Remove custom -> Local wins
    await idbDelete('custom_lyrics', track.id);
    res = await resolveLyricsForTrack(track);
    expect(res.source).toBe('local');
    expect(res.lines[0].text).toBe('Local Lyric');

    // 3. Remove localLrcKey -> Metadata wins
    const noLocalTrack = { ...track, localLrcKey: undefined };
    res = await resolveLyricsForTrack(noLocalTrack);
    expect(res.source).toBe('metadata');
    expect(res.lines[0].text).toBe('Metadata Lyric');

    // 4. Remove embedded -> Cached online wins
    const noMetaTrack = { ...noLocalTrack, embeddedLyrics: undefined };
    res = await resolveLyricsForTrack(noMetaTrack);
    expect(res.source).toBe('cached_online');
    expect(res.lines[0].text).toBe('Cached Online Lyric');
  });

  it('resolves covers strictly in priority: custom > local > metadata > cached_online', async () => {
    const track: Track = {
      id: 'prio_cov_1',
      fileName: 'Singer - Song.flac',
      relativePath: 'Singer - Song.flac',
      title: 'Song',
      artist: 'Singer',
      artists: ['Singer'],
      album: 'Alb',
      duration: 180,
      format: 'flac',
      size: 100,
      lastModified: 1,
      folderName: 'Music',
      localCoverKey: 'local_cov_key_1',
      hasEmbeddedCover: true
    };

    const dummyBlob = new Blob([new Uint8Array([1, 2, 3])], { type: 'image/png' });
    await idbSet('custom_covers', track.id, dummyBlob);
    await idbSet('local_covers', 'local_cov_key_1', dummyBlob);
    await idbSet('embedded_covers', track.id, dummyBlob);
    await idbSet('online_covers_cache', track.id, dummyBlob);

    expect((await resolveCoverForTrack(track)).source).toBe('custom');

    await idbDelete('custom_covers', track.id);
    expect((await resolveCoverForTrack(track)).source).toBe('local');

    const noLocal = { ...track, localCoverKey: undefined };
    expect((await resolveCoverForTrack(noLocal)).source).toBe('metadata');

    const noMeta = { ...noLocal, hasEmbeddedCover: false };
    expect((await resolveCoverForTrack(noMeta)).source).toBe('cached_online');
  });
});
