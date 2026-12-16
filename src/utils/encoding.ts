/**
 * Auto-detect UTF-8 (with or without BOM), UTF-16LE/BE, and ANSI (GB18030/GBK/Windows-1252)
 * so Chinese & Western local .lrc files always decode cleanly without mojibake.
 */
export function decodeTextAuto(input: ArrayBuffer | Uint8Array): string {
  const bytes = input instanceof Uint8Array ? input : new Uint8Array(input);
  if (bytes.length === 0) return '';

  // UTF-8 BOM
  if (bytes.length >= 3 && bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf) {
    return new TextDecoder('utf-8').decode(bytes.subarray(3));
  }
  // UTF-16 LE BOM
  if (bytes.length >= 2 && bytes[0] === 0xff && bytes[1] === 0xfe) {
    return new TextDecoder('utf-16le').decode(bytes.subarray(2));
  }
  // UTF-16 BE BOM
  if (bytes.length >= 2 && bytes[0] === 0xfe && bytes[1] === 0xff) {
    return new TextDecoder('utf-16be').decode(bytes.subarray(2));
  }

  // Strict UTF-8 check
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  } catch {
    // Fallback to ANSI (GB18030 covers GBK/GB2312 & ASCII superset)
    try {
      return new TextDecoder('gb18030').decode(bytes);
    } catch {
      return new TextDecoder('windows-1252').decode(bytes);
    }
  }
}

export async function readFileTextAuto(file: Blob): Promise<string> {
  const buf = await file.arrayBuffer();
  return decodeTextAuto(buf);
}
