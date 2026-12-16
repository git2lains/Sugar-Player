import { FFmpeg } from '@ffmpeg/ffmpeg';
import { idbGet, idbSet } from './storage';
import { isIosDevice } from './permissions';

const CORE_JS_KEY = 'ffmpeg_core_js';
const CORE_WASM_KEY = 'ffmpeg_core_wasm';

const CORE_JS_URL = 'https://unpkg.com/@ffmpeg/core@0.12.6/dist/esm/ffmpeg-core.js';
const CORE_WASM_URL = 'https://unpkg.com/@ffmpeg/core@0.12.6/dist/esm/ffmpeg-core.wasm';

let ffmpegInstance: FFmpeg | null = null;
let ffmpegLoaded = false;

export async function isFfmpegCoreCached(): Promise<boolean> {
  const [jsBlob, wasmBlob] = await Promise.all([
    idbGet<Blob>('ffmpeg_cache', CORE_JS_KEY),
    idbGet<Blob>('ffmpeg_cache', CORE_WASM_KEY)
  ]);
  return Boolean(jsBlob && wasmBlob);
}

export function shouldPromptIosOpusFfmpeg(simulateIos: boolean): boolean {
  return simulateIos || isIosDevice();
}

async function fetchWithProgress(
  url: string,
  onProgress: (ratio: number) => void
): Promise<Blob> {
  const res = await fetch(url);
  if (!res.ok) {
    throw new Error(`Failed to fetch FFmpeg asset: ${res.status}`);
  }
  const contentLength = Number(res.headers.get('content-length') || 0);
  if (!res.body || !contentLength) {
    const blob = await res.blob();
    onProgress(1);
    return blob;
  }

  const reader = res.body.getReader();
  const chunks: Uint8Array[] = [];
  let received = 0;

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    if (value) {
      chunks.push(value);
      received += value.length;
      onProgress(Math.min(1, received / contentLength));
    }
  }

  const total = new Uint8Array(received);
  let offset = 0;
  for (const c of chunks) {
    total.set(c, offset);
    offset += c.length;
  }
  return new Blob([total]);
}

export async function downloadAndCacheFfmpeg(
  onProgress?: (percent: number) => void
): Promise<void> {
  onProgress?.(5);
  const jsBlob = await fetchWithProgress(CORE_JS_URL, (r) => onProgress?.(5 + Math.round(r * 20)));
  const wasmBlob = await fetchWithProgress(CORE_WASM_URL, (r) => onProgress?.(25 + Math.round(r * 70)));

  await idbSet('ffmpeg_cache', CORE_JS_KEY, new Blob([jsBlob], { type: 'text/javascript' }));
  await idbSet('ffmpeg_cache', CORE_WASM_KEY, new Blob([wasmBlob], { type: 'application/wasm' }));
  onProgress?.(100);
}

async function ensureFfmpegLoaded(): Promise<FFmpeg> {
  if (ffmpegInstance && ffmpegLoaded) return ffmpegInstance;

  const [jsBlob, wasmBlob] = await Promise.all([
    idbGet<Blob>('ffmpeg_cache', CORE_JS_KEY),
    idbGet<Blob>('ffmpeg_cache', CORE_WASM_KEY)
  ]);

  if (!jsBlob || !wasmBlob) {
    throw new Error('FFmpeg core is not cached yet.');
  }

  ffmpegInstance = new FFmpeg();
  const coreURL = URL.createObjectURL(new Blob([jsBlob], { type: 'text/javascript' }));
  const wasmURL = URL.createObjectURL(new Blob([wasmBlob], { type: 'application/wasm' }));

  await ffmpegInstance.load({
    coreURL,
    wasmURL
  });
  ffmpegLoaded = true;
  return ffmpegInstance;
}

/**
 * Transcode .opus file into standard PCM WAV Blob using cached FFmpeg WASM
 * so iOS WKWebView/AVAudioSession can play it seamlessly with full EQ support.
 */
export async function transcodeOpusToWavBlob(opusFile: Blob): Promise<Blob> {
  const ff = await ensureFfmpegLoaded();
  const inputName = 'input.opus';
  const outputName = 'output.wav';
  const inputBytes = new Uint8Array(await opusFile.arrayBuffer());

  await ff.writeFile(inputName, inputBytes);
  await ff.exec(['-i', inputName, '-ar', '48000', '-ac', '2', '-f', 'wav', outputName]);
  const outData = await ff.readFile(outputName);

  await ff.deleteFile(inputName).catch(() => {});
  await ff.deleteFile(outputName).catch(() => {});

  const bytes = outData instanceof Uint8Array ? outData : new TextEncoder().encode(String(outData));
  return new Blob([bytes.slice()], { type: 'audio/wav' });
}
