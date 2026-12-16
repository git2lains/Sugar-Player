import { describe, expect, it } from 'vitest';
import { fuzzySearchTracks } from '@/utils/fuzzySearch';
import type { Track } from '@/types/music';

const mockTracks: Track[] = [
  {
    id: '1',
    fileName: '周杰伦 - 稻香.flac',
    relativePath: '周杰伦 - 稻香.flac',
    title: '稻香',
    artist: '周杰伦',
    artists: ['周杰伦'],
    album: '魔杰座',
    duration: 223,
    format: 'flac',
    size: 2048,
    lastModified: 1,
    folderName: 'Music'
  },
  {
    id: '2',
    fileName: 'Daft Punk - Instant Crush.opus',
    relativePath: 'Daft Punk - Instant Crush.opus',
    title: 'Instant Crush',
    artist: 'Daft Punk',
    artists: ['Daft Punk'],
    album: 'Random Access Memories',
    duration: 337,
    format: 'opus',
    size: 1024,
    lastModified: 1,
    folderName: 'Music'
  }
];

describe('fuzzySearchTracks', () => {
  it('matches subsequence and multi-token queries', () => {
    expect(fuzzySearchTracks(mockTracks, 'icrush').map((t) => t.id)).toEqual(['2']);
    expect(fuzzySearchTracks(mockTracks, '周 稻').map((t) => t.id)).toEqual(['1']);
    expect(fuzzySearchTracks(mockTracks, 'daft').map((t) => t.id)).toEqual(['2']);
  });
});
