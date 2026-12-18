import type { AudioFormat } from '@/types/music';
import { decodeTextAuto } from './encoding';

export interface ParsedAudioMetadata {
  title?: string;
  artist?: string;
  album?: string;
  lyrics?: string;
  coverBlob?: Blob;
  durationHint?: number;
  sampleRate?: number;
  bitrate?: number;
}

const MAX_HEADER_BYTES = 12 * 1024 * 1024; // Support high-res embedded covers up to 12MB

function readUint32BE(view: DataView, offset: number): number {
  return view.getUint32(offset, false);
}

function readUint32LE(view: DataView, offset: number): number {
  return view.getUint32(offset, true);
}

function readSyncSafeInt(bytes: Uint8Array, offset: number): number {
  return (
    ((bytes[offset] & 0x7f) << 21) |
    ((bytes[offset + 1] & 0x7f) << 14) |
    ((bytes[offset + 2] & 0x7f) << 7) |
    (bytes[offset + 3] & 0x7f)
  );
}

function decodeId3Text(bytes: Uint8Array): string {
  if (bytes.length === 0) return '';
  const enc = bytes[0];
  const payload = bytes.subarray(1);
  if (enc === 0 || enc === 1) {
    return decodeTextAuto(payload).replace(/\0+$/, '').trim();
  }
  if (enc === 2) {
    return new TextDecoder('utf-16be').decode(payload).replace(/\0+$/, '').trim();
  }
  return new TextDecoder('utf-8').decode(payload).replace(/\0+$/, '').trim();
}

function parseFlacPictureBlock(bytes: Uint8Array): Blob | undefined {
  if (bytes.length < 32) return undefined;
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let pos = 4;
  const mimeLen = readUint32BE(view, pos);
  pos += 4;
  if (pos + mimeLen + 4 > bytes.length) return undefined;
  const mime = new TextDecoder('ascii').decode(bytes.subarray(pos, pos + mimeLen)) || 'image/jpeg';
  pos += mimeLen;
  const descLen = readUint32BE(view, pos);
  pos += 4 + descLen;
  if (pos + 20 > bytes.length) return undefined;
  pos += 16;
  const dataLen = readUint32BE(view, pos);
  pos += 4;
  if (dataLen <= 0 || pos + dataLen > bytes.length) return undefined;
  return new Blob([bytes.slice(pos, pos + dataLen)], { type: mime });
}

function base64ToUint8Array(b64: string): Uint8Array {
  const clean = b64.replace(/\s+/g, '');
  const binary = atob(clean);
  const out = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    out[i] = binary.charCodeAt(i);
  }
  return out;
}

function parseVorbisCommentBlock(bytes: Uint8Array, meta: ParsedAudioMetadata): void {
  if (bytes.length < 8) return;
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let pos = 0;
  const vendorLen = readUint32LE(view, pos);
  pos += 4 + vendorLen;
  if (pos + 4 > bytes.length) return;
  const count = readUint32LE(view, pos);
  pos += 4;

  for (let i = 0; i < count && pos + 4 <= bytes.length; i++) {
    const len = readUint32LE(view, pos);
    pos += 4;
    if (len <= 0 || pos + len > bytes.length) break;
    const entry = new TextDecoder('utf-8').decode(bytes.subarray(pos, pos + len));
    pos += len;
    const eqIdx = entry.indexOf('=');
    if (eqIdx === -1) continue;
    const key = entry.slice(0, eqIdx).toUpperCase();
    const val = entry.slice(eqIdx + 1).trim();

    if (key === 'TITLE' && !meta.title) meta.title = val;
    else if (key === 'ARTIST' && !meta.artist) meta.artist = val;
    else if (key === 'ALBUM' && !meta.album) meta.album = val;
    else if (
      (key === 'LYRICS' || key === 'UNSYNCEDLYRICS' || key === 'SYNCEDLYRICS' || key === 'LRC') &&
      !meta.lyrics
    ) {
      meta.lyrics = val;
    } else if (key === 'METADATA_BLOCK_PICTURE' && !meta.coverBlob) {
      try {
        const picBytes = base64ToUint8Array(val);
        meta.coverBlob = parseFlacPictureBlock(picBytes);
      } catch {
        // Ignore malformed base64 picture
      }
    }
  }
}

function parseFlac(bytes: Uint8Array): ParsedAudioMetadata {
  const meta: ParsedAudioMetadata = {};
  if (
    bytes.length < 8 ||
    bytes[0] !== 0x66 ||
    bytes[1] !== 0x4c ||
    bytes[2] !== 0x61 ||
    bytes[3] !== 0x43
  ) {
    return meta;
  }

  let pos = 4;
  while (pos + 4 <= bytes.length) {
    const header = bytes[pos];
    const isLast = (header & 0x80) !== 0;
    const blockType = header & 0x7f;
    const blockLen = (bytes[pos + 1] << 16) | (bytes[pos + 2] << 8) | bytes[pos + 3];
    pos += 4;
    if (pos + blockLen > bytes.length) break;
    const block = bytes.subarray(pos, pos + blockLen);

    if (blockType === 0 && block.length >= 18) {
      const sampleRate = (block[10] << 12) | (block[11] << 4) | (block[12] >> 4);
      const totalSamples =
        (block[13] & 0x0f) * 0x1_0000_0000 +
        (block[14] << 24) +
        (block[15] << 16) +
        (block[16] << 8) +
        block[17];
      if (sampleRate > 0) {
        meta.sampleRate = sampleRate;
        if (totalSamples > 0) {
          meta.durationHint = totalSamples / sampleRate;
        }
      }
    } else if (blockType === 4) {
      parseVorbisCommentBlock(block, meta);
    } else if (blockType === 6 && !meta.coverBlob) {
      meta.coverBlob = parseFlacPictureBlock(block);
    }

    pos += blockLen;
    if (isLast) break;
  }
  return meta;
}

function parseLastOggGranulePosition(bytes: Uint8Array): number {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let lastValidGranule = 0;

  for (let i = 0; i + 27 <= bytes.length; i++) {
    if (
      bytes[i] === 0x4f &&
      bytes[i + 1] === 0x67 &&
      bytes[i + 2] === 0x67 &&
      bytes[i + 3] === 0x53
    ) {
      const pageSegments = bytes[i + 26];
      if (i + 27 + pageSegments > bytes.length) continue;
      let payloadLen = 0;
      for (let s = 0; s < pageSegments; s++) {
        payloadLen += bytes[i + 27 + s];
      }
      const pageTotal = 27 + pageSegments + payloadLen;
      if (i + pageTotal > bytes.length) continue;

      const granuleLow = view.getUint32(i + 6, true);
      const granuleHigh = view.getUint32(i + 10, true);
      if (!(granuleLow === 0xffffffff && granuleHigh === 0xffffffff)) {
        const granule = granuleHigh * 0x1_0000_0000 + granuleLow;
        if (granule > lastValidGranule) {
          lastValidGranule = granule;
        }
      }
      i += pageTotal - 1;
    }
  }
  return lastValidGranule;
}

function parseOggOpusOrVorbis(bytes: Uint8Array): {
  meta: ParsedAudioMetadata;
  headerComplete: boolean;
  isOpus: boolean;
  preSkip: number;
} {
  const meta: ParsedAudioMetadata = {};
  let pos = 0;
  let isOpus = false;
  let preSkip = 0;
  const packetBuffers: Uint8Array[] = [];
  let currentPacket: Uint8Array[] = [];
  let reachedTruncatedPage = false;

  while (pos + 27 <= bytes.length && packetBuffers.length < 2) {
    if (
      bytes[pos] !== 0x4f ||
      bytes[pos + 1] !== 0x67 ||
      bytes[pos + 2] !== 0x67 ||
      bytes[pos + 3] !== 0x53
    ) {
      break;
    }
    const pageSegments = bytes[pos + 26];
    if (pos + 27 + pageSegments > bytes.length) {
      reachedTruncatedPage = true;
      break;
    }
    const segTable = bytes.subarray(pos + 27, pos + 27 + pageSegments);
    let dataOffset = pos + 27 + pageSegments;

    for (let i = 0; i < pageSegments; i++) {
      const segLen = segTable[i];
      if (dataOffset + segLen > bytes.length) {
        reachedTruncatedPage = true;
        break;
      }
      currentPacket.push(bytes.subarray(dataOffset, dataOffset + segLen));
      dataOffset += segLen;
      if (segLen < 255) {
        const total = currentPacket.reduce((acc, c) => acc + c.length, 0);
        const joined = new Uint8Array(total);
        let offset = 0;
        for (const chunk of currentPacket) {
          joined.set(chunk, offset);
          offset += chunk.length;
        }
        packetBuffers.push(joined);
        currentPacket = [];
      }
    }
    if (reachedTruncatedPage) break;
    pos = dataOffset;
  }

  for (const pkt of packetBuffers) {
    const magic8 = new TextDecoder('ascii').decode(pkt.subarray(0, 8));
    if (magic8 === 'OpusHead' && pkt.length >= 16) {
      isOpus = true;
      const view = new DataView(pkt.buffer, pkt.byteOffset, pkt.byteLength);
      preSkip = view.getUint16(10, true);
      const origSampleRate = view.getUint32(12, true);
      meta.sampleRate = origSampleRate > 0 ? origSampleRate : 48000;
    } else if (magic8 === 'OpusTags') {
      parseVorbisCommentBlock(pkt.subarray(8), meta);
    } else if (
      pkt.length >= 24 &&
      new TextDecoder('ascii').decode(pkt.subarray(1, 7)) === 'vorbis' &&
      pkt[0] === 1
    ) {
      const view = new DataView(pkt.buffer, pkt.byteOffset, pkt.byteLength);
      const sr = view.getUint32(12, true);
      const nominalBr = view.getUint32(20, true);
      if (sr > 0) meta.sampleRate = sr;
      if (nominalBr > 0) meta.bitrate = Math.round(nominalBr / 1000);
    } else if (
      pkt.length > 7 &&
      new TextDecoder('ascii').decode(pkt.subarray(1, 7)) === 'vorbis' &&
      pkt[0] === 3
    ) {
      parseVorbisCommentBlock(pkt.subarray(7), meta);
    }
  }

  const headerComplete = packetBuffers.length >= 2 || (!reachedTruncatedPage && bytes.length > 0 && pos >= bytes.length);
  return { meta, headerComplete, isOpus, preSkip };
}

function parseId3v2(bytes: Uint8Array, startOffset = 0, totalFileSize?: number): ParsedAudioMetadata {
  const meta: ParsedAudioMetadata = {};
  if (
    startOffset + 10 > bytes.length ||
    bytes[startOffset] !== 0x49 ||
    bytes[startOffset + 1] !== 0x44 ||
    bytes[startOffset + 2] !== 0x33
  ) {
    return meta;
  }

  const version = bytes[startOffset + 3];
  const flags = bytes[startOffset + 5];
  const tagSize = readSyncSafeInt(bytes, startOffset + 6);
  const end = Math.min(bytes.length, startOffset + 10 + tagSize);
  let pos = startOffset + 10;

  if ((flags & 0x40) !== 0 && pos + 4 <= end) {
    const extSize =
      version === 4
        ? readSyncSafeInt(bytes, pos)
        : new DataView(bytes.buffer, bytes.byteOffset + pos, 4).getUint32(0, false);
    pos += version === 4 ? extSize : extSize + 4;
  }

  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  while (pos + 10 <= end) {
    const frameId = new TextDecoder('ascii').decode(bytes.subarray(pos, pos + 4));
    if (!/^[A-Z0-9]{4}$/.test(frameId)) break;
    const frameSize = version === 4 ? readSyncSafeInt(bytes, pos + 4) : readUint32BE(view, pos + 4);
    pos += 10;
    if (frameSize <= 0 || pos + frameSize > end) break;
    const frameData = bytes.subarray(pos, pos + frameSize);

    if (frameId === 'TIT2' && !meta.title) meta.title = decodeId3Text(frameData);
    else if (frameId === 'TPE1' && !meta.artist) meta.artist = decodeId3Text(frameData);
    else if (frameId === 'TALB' && !meta.album) meta.album = decodeId3Text(frameData);
    else if (frameId === 'USLT' && !meta.lyrics && frameData.length > 4) {
      const enc = frameData[0];
      let textStart = 4;
      if (enc === 1 || enc === 2) {
        while (textStart + 1 < frameData.length && !(frameData[textStart] === 0 && frameData[textStart + 1] === 0)) {
          textStart += 2;
        }
        textStart += 2;
      } else {
        while (textStart < frameData.length && frameData[textStart] !== 0) textStart++;
        textStart += 1;
      }
      if (textStart < frameData.length) {
        const textSlice = new Uint8Array(frameData.length - textStart + 1);
        textSlice[0] = enc;
        textSlice.set(frameData.subarray(textStart), 1);
        meta.lyrics = decodeId3Text(textSlice);
      }
    } else if (frameId === 'APIC' && !meta.coverBlob && frameData.length > 4) {
      const enc = frameData[0];
      let p = 1;
      while (p < frameData.length && frameData[p] !== 0) p++;
      const mime = new TextDecoder('ascii').decode(frameData.subarray(1, p)) || 'image/jpeg';
      p += 2;
      if (enc === 1 || enc === 2) {
        while (p + 1 < frameData.length && !(frameData[p] === 0 && frameData[p + 1] === 0)) p += 2;
        p += 2;
      } else {
        while (p < frameData.length && frameData[p] !== 0) p++;
        p += 1;
      }
      if (p < frameData.length) {
        meta.coverBlob = new Blob([frameData.slice(p)], { type: mime.includes('/') ? mime : 'image/jpeg' });
      }
    }

    pos += frameSize;
  }

  // Probe first MPEG-1/2 Layer III frame after ID3v2 tag for sampleRate & bitrate
  const srTable: Record<number, number[]> = {
    3: [44100, 48000, 32000],
    2: [22050, 24000, 16000],
    0: [11025, 12000, 8000]
  };
  const brV1L3 = [0, 32, 40, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320];
  const brV2L3 = [0, 8, 16, 24, 32, 40, 48, 56, 64, 80, 96, 112, 128, 144, 160];
  const probeLimit = Math.min(bytes.length - 4, end + 8192);
  for (let p = end; p <= probeLimit; p++) {
    if (bytes[p] === 0xff && (bytes[p + 1] & 0xe0) === 0xe0) {
      const verBits = (bytes[p + 1] >> 3) & 0x03;
      const layerBits = (bytes[p + 1] >> 1) & 0x03;
      const brIdx = (bytes[p + 2] >> 4) & 0x0f;
      const srIdx = (bytes[p + 2] >> 2) & 0x03;
      if (verBits !== 1 && layerBits !== 0 && brIdx > 0 && brIdx < 15 && srIdx < 3) {
        const sr = srTable[verBits]?.[srIdx];
        const br = verBits === 3 ? brV1L3[brIdx] : brV2L3[brIdx];
        meta.sampleRate = sr;
        meta.bitrate = br;
        // Check Xing/Info VBR header within the first frame for exact duration
        if (sr && sr > 0) {
          const xingSearchEnd = Math.min(bytes.length - 12, p + 48);
          for (let xp = p + 4; xp <= xingSearchEnd; xp++) {
            const tag = new TextDecoder('ascii').decode(bytes.subarray(xp, xp + 4));
            if (tag === 'Xing' || tag === 'Info') {
              const xFlags = readUint32BE(view, xp + 4);
              if ((xFlags & 0x1) !== 0) {
                const frames = readUint32BE(view, xp + 8);
                const samplesPerFrame = verBits === 3 ? 1152 : 576;
                if (frames > 0) {
                  meta.durationHint = (frames * samplesPerFrame) / sr;
                }
              }
              break;
            }
          }
          if (!meta.durationHint && totalFileSize && totalFileSize > end && br > 0) {
            meta.durationHint = ((totalFileSize - end) * 8) / (br * 1000);
          }
        }
        break;
      }
    }
  }

  return meta;
}

function parseMp4Ilst(bytes: Uint8Array): ParsedAudioMetadata {
  const meta: ParsedAudioMetadata = {};
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);

  function walk(start: number, end: number): void {
    let pos = start;
    while (pos + 8 <= end) {
      let size = readUint32BE(view, pos);
      const type = new TextDecoder('latin1').decode(bytes.subarray(pos + 4, pos + 8));
      let headerSize = 8;
      if (size === 1 && pos + 16 <= end) {
        size = Number(view.getBigUint64(pos + 8, false));
        headerSize = 16;
      } else if (size === 0) {
        size = end - pos;
      }
      if (size < headerSize || pos + size > end) break;
      const boxEnd = pos + size;
      const payloadStart = pos + headerSize;

      if (type === 'moov' || type === 'udta' || type === 'ilst') {
        walk(payloadStart, boxEnd);
      } else if (type === 'mvhd' && !meta.durationHint && payloadStart + 20 <= boxEnd) {
        const ver = bytes[payloadStart];
        if (ver === 0 && payloadStart + 20 <= boxEnd) {
          const timescale = readUint32BE(view, payloadStart + 12);
          const dur = readUint32BE(view, payloadStart + 16);
          if (timescale > 0 && dur > 0) meta.durationHint = dur / timescale;
        } else if (ver === 1 && payloadStart + 28 <= boxEnd) {
          const timescale = readUint32BE(view, payloadStart + 20);
          const dur = Number(view.getBigUint64(payloadStart + 24, false));
          if (timescale > 0 && dur > 0) meta.durationHint = dur / timescale;
        }
      } else if (type === 'meta') {
        walk(payloadStart + 4, boxEnd);
      } else if (type === '\xa9nam' || type === '\xa9ART' || type === '\xa9alb' || type === '\xa9lyr' || type === 'covr') {
        let dPos = payloadStart;
        while (dPos + 16 <= boxEnd) {
          const dSize = readUint32BE(view, dPos);
          const dType = new TextDecoder('latin1').decode(bytes.subarray(dPos + 4, dPos + 8));
          if (dSize < 8 || dPos + dSize > boxEnd) break;
          if (dType === 'data' && dSize > 16) {
            const typeIndicator = readUint32BE(view, dPos + 8);
            const rawData = bytes.subarray(dPos + 16, dPos + dSize);
            if (type === 'covr' && !meta.coverBlob) {
              const mime = typeIndicator === 14 ? 'image/png' : 'image/jpeg';
              meta.coverBlob = new Blob([rawData.slice()], { type: mime });
            } else if (type !== 'covr') {
              const text = new TextDecoder('utf-8').decode(rawData).trim();
              if (type === '\xa9nam' && !meta.title) meta.title = text;
              if (type === '\xa9ART' && !meta.artist) meta.artist = text;
              if (type === '\xa9alb' && !meta.album) meta.album = text;
              if (type === '\xa9lyr' && !meta.lyrics) meta.lyrics = text;
            }
          }
          dPos += dSize;
        }
      }
      pos = boxEnd;
    }
  }

  walk(0, bytes.length);
  return meta;
}

function parseWav(bytes: Uint8Array): ParsedAudioMetadata {
  const meta: ParsedAudioMetadata = {};
  if (bytes.length < 12) return meta;
  const riff = new TextDecoder('ascii').decode(bytes.subarray(0, 4));
  const wave = new TextDecoder('ascii').decode(bytes.subarray(8, 12));
  if (riff !== 'RIFF' || wave !== 'WAVE') return meta;

  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let pos = 12;
  let byteRate = 0;
  let dataSize = 0;

  while (pos + 8 <= bytes.length) {
    const chunkId = new TextDecoder('ascii').decode(bytes.subarray(pos, pos + 4));
    const chunkSize = readUint32LE(view, pos + 4);
    pos += 8;
    const chunkEnd = Math.min(bytes.length, pos + chunkSize);

    if (chunkId === 'fmt ' && pos + 12 <= chunkEnd) {
      const sr = readUint32LE(view, pos + 4);
      byteRate = readUint32LE(view, pos + 8);
      if (sr > 0) meta.sampleRate = sr;
      if (byteRate > 0) meta.bitrate = Math.round((byteRate * 8) / 1000);
    } else if (chunkId === 'data') {
      dataSize = chunkSize;
    } else if (chunkId.toLowerCase() === 'id3 ') {
      const id3Meta = parseId3v2(bytes, pos);
      Object.assign(meta, id3Meta);
    } else if (chunkId === 'LIST' && pos + 4 <= chunkEnd) {
      const listType = new TextDecoder('ascii').decode(bytes.subarray(pos, pos + 4));
      if (listType === 'INFO') {
        let infoPos = pos + 4;
        while (infoPos + 8 <= chunkEnd) {
          const infoId = new TextDecoder('ascii').decode(bytes.subarray(infoPos, infoPos + 4));
          const infoLen = readUint32LE(view, infoPos + 4);
          infoPos += 8;
          const infoEnd = Math.min(chunkEnd, infoPos + infoLen);
          const val = decodeTextAuto(bytes.subarray(infoPos, infoEnd)).replace(/\0+$/, '').trim();
          if (infoId === 'INAM' && !meta.title) meta.title = val;
          else if (infoId === 'IART' && !meta.artist) meta.artist = val;
          else if (infoId === 'IPRD' && !meta.album) meta.album = val;
          infoPos = infoEnd + (infoLen % 2);
        }
      }
    }

    pos += chunkSize + (chunkSize % 2);
  }

  if (byteRate > 0 && dataSize > 0) {
    meta.durationHint = dataSize / byteRate;
  }
  return meta;
}

export function detectAudioFormat(fileName: string): AudioFormat {
  const ext = fileName.split('.').pop()?.toLowerCase() ?? '';
  if (ext === 'flac') return 'flac';
  if (ext === 'wav') return 'wav';
  if (ext === 'm4a' || ext === 'mp4' || ext === 'aac') return 'm4a';
  if (ext === 'mp3') return 'mp3';
  if (ext === 'opus') return 'opus';
  if (ext === 'ogg') return 'ogg';
  return 'other';
}

export function isSupportedAudioFile(fileName: string): boolean {
  const ext = fileName.split('.').pop()?.toLowerCase() ?? '';
  return ['flac', 'wav', 'm4a', 'mp3', 'opus', 'ogg'].includes(ext);
}

export function parseAudioMetadataFromBytes(
  bytes: Uint8Array,
  format: AudioFormat,
  totalFileSize?: number
): ParsedAudioMetadata {
  if (format === 'flac') return parseFlac(bytes);
  if (format === 'opus' || format === 'ogg') {
    const { meta, isOpus, preSkip } = parseOggOpusOrVorbis(bytes);
    if (!meta.durationHint) {
      const lastGranule = parseLastOggGranulePosition(bytes);
      if (lastGranule > 0) {
        if (isOpus) {
          meta.durationHint = Math.max(0, lastGranule - preSkip) / 48000;
        } else if (meta.sampleRate && meta.sampleRate > 0) {
          meta.durationHint = lastGranule / meta.sampleRate;
        }
      }
    }
    return meta;
  }
  if (format === 'mp3') return parseId3v2(bytes, 0, totalFileSize);
  if (format === 'm4a') return parseMp4Ilst(bytes);
  if (format === 'wav') return parseWav(bytes);
  return {};
}

async function readSliceAsUint8Array(file: Blob, start: number, end: number): Promise<Uint8Array> {
  const slice = file.slice(start, end);
  if (typeof slice.arrayBuffer === 'function') {
    return new Uint8Array(await slice.arrayBuffer());
  }
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(new Uint8Array(reader.result as ArrayBuffer));
    reader.onerror = () => reject(reader.error);
    reader.readAsArrayBuffer(slice);
  });
}

/**
 * Extract metadata progressively so normal files only read 512KB while tracks with
 * huge embedded pictures (e.g. >4MB OpusTags) expand smoothly up to 12MB.
 */
export async function extractAudioMetadata(
  file: Blob,
  format: AudioFormat,
  maxBytes = MAX_HEADER_BYTES
): Promise<ParsedAudioMetadata> {
  try {
    if (format === 'opus' || format === 'ogg') {
      const tiers = [512 * 1024, 5 * 1024 * 1024, maxBytes].filter((n, idx, arr) => {
        const clamped = Math.min(file.size, n);
        return idx === 0 || clamped > Math.min(file.size, arr[idx - 1]);
      });

      let resultMeta: ParsedAudioMetadata = {};
      let isOpusStream = format === 'opus';
      let preSkip = 0;

      for (const cap of tiers) {
        const sliceLen = Math.min(file.size, cap);
        const bytes = await readSliceAsUint8Array(file, 0, sliceLen);
        const parsed = parseOggOpusOrVorbis(bytes);
        resultMeta = parsed.meta;
        isOpusStream = parsed.isOpus || format === 'opus';
        preSkip = parsed.preSkip;
        if (parsed.headerComplete || sliceLen >= file.size || cap >= maxBytes) {
          break;
        }
      }

      if (!resultMeta.durationHint && file.size > 0) {
        const tailStart = Math.max(0, file.size - 64 * 1024);
        const tailBytes = await readSliceAsUint8Array(file, tailStart, file.size);
        const lastGranule = parseLastOggGranulePosition(tailBytes);
        if (lastGranule > 0) {
          if (isOpusStream) {
            resultMeta.durationHint = Math.max(0, lastGranule - preSkip) / 48000;
          } else if (resultMeta.sampleRate && resultMeta.sampleRate > 0) {
            resultMeta.durationHint = lastGranule / resultMeta.sampleRate;
          }
        }
      }
      return resultMeta;
    }

    const sliceLen = Math.min(file.size, Math.min(maxBytes, 4 * 1024 * 1024));
    const bytes = await readSliceAsUint8Array(file, 0, sliceLen);
    const parsed = parseAudioMetadataFromBytes(bytes, format, file.size);
    if (format === 'm4a' && (!parsed.title || !parsed.coverBlob || !parsed.durationHint) && file.size > sliceLen) {
      const tailStart = Math.max(0, file.size - sliceLen);
      const tailBytes = await readSliceAsUint8Array(file, tailStart, file.size);
      const tailParsed = parseMp4Ilst(tailBytes);
      return {
        title: parsed.title || tailParsed.title,
        artist: parsed.artist || tailParsed.artist,
        album: parsed.album || tailParsed.album,
        lyrics: parsed.lyrics || tailParsed.lyrics,
        coverBlob: parsed.coverBlob || tailParsed.coverBlob,
        durationHint: parsed.durationHint || tailParsed.durationHint,
        sampleRate: parsed.sampleRate || tailParsed.sampleRate,
        bitrate: parsed.bitrate || tailParsed.bitrate
      };
    }
    return parsed;
  } catch {
    return {};
  }
}

/**
 * Sample instantaneous bitrate (in kbps) around a playback position for Ogg/Opus Web files.
 */
export async function probeInstantOggBitrate(
  file: Blob,
  positionSec: number,
  durationSec: number
): Promise<number> {
  if (!file || file.size <= 0 || durationSec <= 0) return 0;
  try {
    const ratio = Math.max(0, Math.min(0.96, positionSec / durationSec));
    const start = Math.floor(file.size * ratio);
    const end = Math.min(file.size, start + 64 * 1024);
    const bytes = await readSliceAsUint8Array(file, start, end);
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);

    let firstGranule = -1;
    let lastGranule = -1;
    let totalBytes = 0;

    for (let i = 0; i + 27 <= bytes.length; i++) {
      if (
        bytes[i] === 0x4f &&
        bytes[i + 1] === 0x67 &&
        bytes[i + 2] === 0x67 &&
        bytes[i + 3] === 0x53
      ) {
        const granuleLow = view.getUint32(i + 6, true);
        const granuleHigh = view.getUint32(i + 10, true);
        const granule = granuleHigh * 0x1_0000_0000 + granuleLow;
        const pageSegments = bytes[i + 26];
        if (i + 27 + pageSegments > bytes.length) break;
        let pagePayload = 0;
        for (let s = 0; s < pageSegments; s++) {
          pagePayload += bytes[i + 27 + s];
        }
        const pageTotal = 27 + pageSegments + pagePayload;
        if (i + pageTotal > bytes.length) break;

        if (granule > 0) {
          if (firstGranule < 0) firstGranule = granule;
          if (granule > firstGranule) {
            totalBytes += pageTotal;
            lastGranule = granule;
          }
        }
        i += pageTotal - 1;
      }
    }

    if (firstGranule >= 0 && lastGranule > firstGranule && totalBytes > 0) {
      const winSec = (lastGranule - firstGranule) / 48000;
      if (winSec > 0.05) {
        return Math.round((totalBytes * 8) / (winSec * 1000));
      }
    }
  } catch {
    // Fallback cleanly
  }
  return 0;
}
