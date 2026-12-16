export interface ExtractedPalette {
  primary: string;
  secondary: string;
  tertiary: string;
}

const DEFAULT_DARK_PALETTE: ExtractedPalette = {
  primary: 'rgb(28, 45, 72)',
  secondary: 'rgb(22, 34, 54)',
  tertiary: 'rgb(38, 48, 62)'
};

const DEFAULT_LIGHT_PALETTE: ExtractedPalette = {
  primary: 'rgb(198, 210, 224)',
  secondary: 'rgb(218, 224, 232)',
  tertiary: 'rgb(206, 216, 214)'
};

/**
 * Sample an album cover image URL on an offscreen 24x24 canvas and extract
 * softened atmospheric dominant colors for Salt-Player-style diffused backdrops.
 */
export async function extractCoverPalette(
  imageUrl: string,
  theme: 'light' | 'dark' = 'dark'
): Promise<ExtractedPalette> {
  const fallback = theme === 'light' ? DEFAULT_LIGHT_PALETTE : DEFAULT_DARK_PALETTE;
  if (!imageUrl || typeof document === 'undefined') return fallback;

  try {
    const img = await loadImage(imageUrl);
    const canvas = document.createElement('canvas');
    const size = 24;
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) return fallback;

    ctx.drawImage(img, 0, 0, size, size);
    const data = ctx.getImageData(0, 0, size, size).data;

    // Split image into 3 horizontal zones to capture top/mid/bottom color richness
    const zoneAvg = (startY: number, endY: number): [number, number, number] => {
      let r = 0;
      let g = 0;
      let b = 0;
      let count = 0;
      for (let y = startY; y < endY; y++) {
        for (let x = 0; x < size; x++) {
          const i = (y * size + x) * 4;
          const a = data[i + 3];
          if (a < 64) continue;
          r += data[i];
          g += data[i + 1];
          b += data[i + 2];
          count++;
        }
      }
      if (count === 0) return theme === 'light' ? [210, 216, 224] : [26, 38, 58];
      return [Math.round(r / count), Math.round(g / count), Math.round(b / count)];
    };

    const soften = ([r, g, b]: [number, number, number], factor: number): string => {
      if (theme === 'dark') {
        // Clamp brightness so dark glass text always remains crisp and readable
        const sr = Math.min(130, Math.round(r * factor));
        const sg = Math.min(135, Math.round(g * factor));
        const sb = Math.min(155, Math.round(b * factor));
        return `rgb(${sr}, ${sg}, ${sb})`;
      }
      // Mix toward soft mist white in light mode
      const mix = (v: number) => Math.round(v * 0.35 + 232 * 0.65);
      return `rgb(${mix(r)}, ${mix(g)}, ${mix(b)})`;
    };

    const c1 = zoneAvg(0, 8);
    const c2 = zoneAvg(8, 16);
    const c3 = zoneAvg(16, 24);

    return {
      primary: soften(c1, 0.72),
      secondary: soften(c2, 0.6),
      tertiary: soften(c3, 0.66)
    };
  } catch {
    return fallback;
  }
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = (e) => reject(e);
    img.src = src;
  });
}
