import { describe, expect, it } from 'vitest';
import { detectAudioFormat, parseAudioMetadataFromBytes } from '@/utils/audioMetadata';
import { resolveCachedCoverThumbnail } from '@/services/coverService';
import { idbSet } from '@/services/storage';
import type { Track } from '@/types/music';

describe('audioMetadata', () => {
  it('detects all required audio formats including opus', () => {
    expect(detectAudioFormat('song.flac')).toBe('flac');
    expect(detectAudioFormat('song.wav')).toBe('wav');
    expect(detectAudioFormat('song.m4a')).toBe('m4a');
    expect(detectAudioFormat('song.mp3')).toBe('mp3');
    expect(detectAudioFormat('song.opus')).toBe('opus');
  });

  it('extracts Vorbis comments from FLAC header bytes', () => {
    const comment1 = new TextEncoder().encode('TITLE=Sugar Song');
    const comment2 = new TextEncoder().encode('ARTIST=Sugar Band');
    const comment3 = new TextEncoder().encode('LYRICS=[00:01.00]Sweet');
    const vendor = new TextEncoder().encode('SugarEncoder');

    const blockLen = 4 + vendor.length + 4 + (4 + comment1.length) + (4 + comment2.length) + (4 + comment3.length);
    const bytes = new Uint8Array(4 + 4 + blockLen);
    // fLaC magic
    bytes.set([0x66, 0x4c, 0x61, 0x43], 0);
    // last block flag (0x80) | type 4 (VORBIS_COMMENT)
    bytes[4] = 0x84;
    bytes[5] = (blockLen >> 16) & 0xff;
    bytes[6] = (blockLen >> 8) & 0xff;
    bytes[7] = blockLen & 0xff;

    const view = new DataView(bytes.buffer);
    let p = 8;
    view.setUint32(p, vendor.length, true);
    p += 4;
    bytes.set(vendor, p);
    p += vendor.length;
    view.setUint32(p, 3, true);
    p += 4;
    for (const c of [comment1, comment2, comment3]) {
      view.setUint32(p, c.length, true);
      p += 4;
      bytes.set(c, p);
      p += c.length;
    }

    const meta = parseAudioMetadataFromBytes(bytes, 'flac');
    expect(meta.title).toBe('Sugar Song');
    expect(meta.artist).toBe('Sugar Band');
    expect(meta.lyrics).toBe('[00:01.00]Sweet');
  });

  it('extracts ID3v2 TIT2 and TPE1 tags from MP3 bytes', () => {
    const titlePayload = new Uint8Array([0x03, ...new TextEncoder().encode('MP3 Track')]);
    const artistPayload = new Uint8Array([0x03, ...new TextEncoder().encode('MP3 Singer')]);
    const tagSize = 10 + titlePayload.length + 10 + artistPayload.length;
    const bytes = new Uint8Array(10 + tagSize);
    bytes.set([0x49, 0x44, 0x33, 0x03, 0x00, 0x00], 0); // ID3v2.3
    bytes[6] = (tagSize >> 21) & 0x7f;
    bytes[7] = (tagSize >> 14) & 0x7f;
    bytes[8] = (tagSize >> 7) & 0x7f;
    bytes[9] = tagSize & 0x7f;

    const view = new DataView(bytes.buffer);
    let p = 10;
    bytes.set(new TextEncoder().encode('TIT2'), p);
    view.setUint32(p + 4, titlePayload.length, false);
    bytes.set(titlePayload, p + 10);
    p += 10 + titlePayload.length;

    bytes.set(new TextEncoder().encode('TPE1'), p);
    view.setUint32(p + 4, artistPayload.length, false);
    bytes.set(artistPayload, p + 10);

    const meta = parseAudioMetadataFromBytes(bytes, 'mp3');
    expect(meta.title).toBe('MP3 Track');
    expect(meta.artist).toBe('MP3 Singer');
  });

  it('extracts Opus duration from OpusHead preSkip and final Ogg granule position', () => {
    const opusHead = new Uint8Array(19);
    opusHead.set(new TextEncoder().encode('OpusHead'), 0);
    opusHead[8] = 1; // version
    opusHead[9] = 2; // channels
    const headView = new DataView(opusHead.buffer);
    headView.setUint16(10, 312, true); // pre-skip
    headView.setUint32(12, 48000, true); // input sample rate

    const makeOggPage = (payload: Uint8Array, granule: number): Uint8Array => {
      const page = new Uint8Array(27 + 1 + payload.length);
      page.set(new TextEncoder().encode('OggS'), 0);
      const v = new DataView(page.buffer);
      v.setUint32(6, granule >>> 0, true);
      v.setUint32(10, Math.floor(granule / 0x1_0000_0000), true);
      page[26] = 1;
      page[27] = payload.length;
      page.set(payload, 28);
      return page;
    };

    const page1 = makeOggPage(opusHead, 0);
    const opusTags = new Uint8Array(16);
    opusTags.set(new TextEncoder().encode('OpusTags'), 0);
    const page2 = makeOggPage(opusTags, 0);
    const audioPayload = new Uint8Array(16);
    // 10 seconds at 48kHz + 312 pre-skip = 480312
    const page3 = makeOggPage(audioPayload, 480312);

    const bytes = new Uint8Array(page1.length + page2.length + page3.length);
    bytes.set(page1, 0);
    bytes.set(page2, page1.length);
    bytes.set(page3, page1.length + page2.length);

    const meta = parseAudioMetadataFromBytes(bytes, 'opus');
    expect(meta.sampleRate).toBe(48000);
    expect(meta.durationHint).toBeCloseTo(10, 2);
  });

  it('extracts M4A duration from moov -> mvhd box', () => {
    // moov (8 + mvhd(32)) = 40 bytes
    const bytes = new Uint8Array(40);
    const v = new DataView(bytes.buffer);
    v.setUint32(0, 40, false);
    bytes.set(new TextEncoder().encode('moov'), 4);
    v.setUint32(8, 32, false);
    bytes.set(new TextEncoder().encode('mvhd'), 12);
    bytes[16] = 0; // version 0
    v.setUint32(16 + 12, 1000, false); // timescale = 1000
    v.setUint32(16 + 16, 125000, false); // duration = 125s

    const meta = parseAudioMetadataFromBytes(bytes, 'm4a');
    expect(meta.durationHint).toBeCloseTo(125, 2);
  });

  it('resolves cached cover thumbnails from IndexedDB without network calls', async () => {
    const track: Track = {
      id: 'trk_cover_test',
      fileName: 'a.opus',
      relativePath: 'a.opus',
      title: 'Test',
      artist: 'Artist',
      artists: ['Artist'],
      album: 'Album',
      duration: 120,
      format: 'opus',
      size: 1000,
      lastModified: 1,
      folderName: 'Test',
      hasEmbeddedCover: true
    };
    await idbSet('embedded_covers', track.id, new Blob([new Uint8Array([1, 2, 3])], { type: 'image/jpeg' }));
    const res = await resolveCachedCoverThumbnail(track);
    expect(res).not.toBeNull();
    expect(res?.url).toBeTruthy();
    expect(res?.revoke).toBe(true);
  });
});
