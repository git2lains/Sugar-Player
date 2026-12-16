/**
 * Unbiased integer sampler in [0, maxExclusive) using rejection sampling
 * backed by CSPRNG (crypto.getRandomValues) to eliminate modulo bias.
 */
export function unbiasedRandomInt(maxExclusive: number): number {
  if (!Number.isInteger(maxExclusive) || maxExclusive <= 0) {
    throw new RangeError('maxExclusive must be a positive integer');
  }
  if (maxExclusive === 1) return 0;

  const UINT32_RANGE = 0x1_0000_0000; // 2^32
  const limit = Math.floor(UINT32_RANGE / maxExclusive) * maxExclusive;
  const buf = new Uint32Array(1);

  if (typeof globalThis.crypto !== 'undefined' && typeof globalThis.crypto.getRandomValues === 'function') {
    while (true) {
      globalThis.crypto.getRandomValues(buf);
      const val = buf[0];
      if (val < limit) {
        return val % maxExclusive;
      }
    }
  }

  // Safe rejection-sampling fallback for non-crypto environments
  while (true) {
    const val = Math.floor(Math.random() * UINT32_RANGE);
    if (val < limit) {
      return val % maxExclusive;
    }
  }
}

/**
 * Unbiased Fisher-Yates shuffle using rejection-sampled random indices.
 * Optionally pins `pinnedItem` at index 0 for seamless current-track transitions.
 */
export function unbiasedShuffle<T>(items: readonly T[], pinnedItem?: T): T[] {
  const result = items.slice();
  if (result.length <= 1) return result;

  if (pinnedItem !== undefined) {
    const pinIdx = result.indexOf(pinnedItem);
    if (pinIdx > 0) {
      [result[0], result[pinIdx]] = [result[pinIdx], result[0]];
    }
    const start = pinIdx >= 0 ? 1 : 0;
    for (let i = result.length - 1; i > start; i--) {
      const j = start + unbiasedRandomInt(i - start + 1);
      [result[i], result[j]] = [result[j], result[i]];
    }
    return result;
  }

  for (let i = result.length - 1; i > 0; i--) {
    const j = unbiasedRandomInt(i + 1);
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}
