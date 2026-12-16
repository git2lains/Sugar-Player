import { describe, expect, it } from 'vitest';
import { detectAudioFormat, parseAudioMetadataFromBytes } from '@/utils/audioMetadata';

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
});
