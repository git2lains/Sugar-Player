import fs from 'node:fs';
import path from 'node:path';
import { reactive } from 'vue';
import { createPinia, setActivePinia } from 'pinia';
import { describe, expect, it } from 'vitest';
import { buildArtistCacheEntries, parseArtistAndTitleFromFilename } from '@/utils/artistParser';
import { extractAudioMetadata } from '@/utils/audioMetadata';
import { parseLrc } from '@/utils/lrcParser';
import {
  loadArtistCache,
  loadTracksFromCache,
  saveArtistCache,
  saveTracksToCache
} from '@/services/storage';
import { usePlayerStore } from '@/stores/playerStore';
import type { Track } from '@/types/music';

const DATASET_DIR = 'D:\\lains\\Desktop\\OPUS';
const hasDataset = fs.existsSync(DATASET_DIR);

describe.skipIf(!hasDataset)('D:\\lains\\Desktop\\OPUS real dataset verification', () => {
  it('parses all 649 filenames, handles unspaced dashes and G_E_M_ normalization, and caches Vue proxies to IndexedDB', async () => {
    const files = fs.readdirSync(DATASET_DIR).filter((f) => f.endsWith('.opus'));
    expect(files.length).toBeGreaterThanOrEqual(600);

    const tracks: Track[] = files.map((fileName, idx) => {
      const parsed = parseArtistAndTitleFromFilename(fileName);
      return {
        id: `opus_${idx}`,
        fileName,
        relativePath: fileName,
        title: parsed.title,
        artist: parsed.artist,
        artists: parsed.artists,
        album: 'OPUS Collection',
        duration: 210,
        format: 'opus',
        size: 5_000_000,
        lastModified: 1,
        folderName: 'OPUS'
      };
    });

    // Verify specific edge-case filenames from dataset
    const twins = tracks.find((t) => t.fileName === 'Twins-恋爱大过天.opus');
    expect(twins?.artists).toEqual(['Twins']);
    expect(twins?.title).toBe('恋爱大过天');

    const mayday = tracks.find((t) => t.fileName === '五月天 -后来的我们.opus');
    expect(mayday?.artists).toEqual(['五月天']);
    expect(mayday?.title).toBe('后来的我们');

    const collab = tracks.find((t) => t.fileName === '林俊杰 _ G_E_M_邓紫棋 - 手心的蔷薇.opus');
    expect(collab?.artists).toEqual(['林俊杰', 'G.E.M. 邓紫棋']);

    const artists = buildArtistCacheEntries(tracks);
    const gemEntry = artists.find((a) => a.artist === 'G.E.M. 邓紫棋');
    expect(gemEntry).toBeDefined();
    // Includes both G.E.M. 邓紫棋 and G_E_M_邓紫棋 tracks + collaboration
    expect(gemEntry!.trackIds.length).toBeGreaterThanOrEqual(12);

    // Ensure Vue reactive Proxies serialize into IndexedDB without DataCloneError
    const state = reactive({ tracks, artists });
    await saveTracksToCache(state.tracks);
    await saveArtistCache(state.artists);

    const loadedTracks = await loadTracksFromCache();
    const loadedArtists = await loadArtistCache();
    expect(loadedTracks.length).toBe(files.length);
    expect(loadedArtists.length).toBe(artists.length);
  });

  it('extracts embedded lyrics & covers from real opus tracks including >4MB OpusTags packets', async () => {
    const targets = [
      'A-Lin - 幸福了 然后呢.opus',
      'G.E.M. 邓紫棋 - 句号.opus',
      'Queen - Bohemian Rhapsody.opus',
      'F.I.R.飞儿乐团,彭佳慧 - 心之火.opus',
      '张艾嘉 - 爱的代价.opus'
    ];

    for (const fileName of targets) {
      const buf = fs.readFileSync(path.join(DATASET_DIR, fileName));
      const blob = new Blob([buf], { type: 'audio/ogg' });
      const meta = await extractAudioMetadata(blob, 'opus');
      expect(meta.lyrics, `${fileName} should have embedded lyrics`).toBeTruthy();
      expect(meta.coverBlob, `${fileName} should have embedded cover`).toBeDefined();
      const lines = parseLrc(meta.lyrics!);
      expect(lines.length, `${fileName} should parse > 5 lyric lines`).toBeGreaterThan(5);
    }
  });

  it('survives 25 rapid consecutive shufflePlayAll() calls across 649 tracks without uncaught rejection', async () => {
    setActivePinia(createPinia());
    const player = usePlayerStore();
    const files = fs.readdirSync(DATASET_DIR).filter((f) => f.endsWith('.opus'));
    player.tracks = files.map((fileName, idx) => {
      const parsed = parseArtistAndTitleFromFilename(fileName);
      return {
        id: `opus_${idx}`,
        fileName,
        relativePath: fileName,
        title: parsed.title,
        artist: parsed.artist,
        artists: parsed.artists,
        album: 'OPUS Collection',
        duration: 210,
        format: 'opus',
        size: 5_000_000,
        lastModified: 1,
        folderName: 'OPUS',
        nativeUri: `content://media/external/audio/media/${idx}`
      };
    });

    await expect(
      Promise.all(Array.from({ length: 25 }, () => player.shufflePlayAll()))
    ).resolves.toBeDefined();
    expect(player.queueTrackIds.length).toBe(files.length);
    expect(player.currentTrackId).toBe(player.queueTrackIds[0]);
  });
});
