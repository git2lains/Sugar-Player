import { describe, expect, it } from 'vitest';
import { unbiasedRandomInt, unbiasedShuffle } from '@/utils/shuffle';

describe('unbiased shuffle', () => {
  it('preserves all elements as a valid permutation and pins active item at index 0', () => {
    const items = ['a', 'b', 'c', 'd', 'e', 'f'];
    const shuffled = unbiasedShuffle(items, 'd');
    expect(shuffled[0]).toBe('d');
    expect(shuffled.slice().sort()).toEqual(items.slice().sort());
  });

  it('produces uniform distribution across buckets via rejection sampling', () => {
    const n = 5;
    const trials = 5000;
    const counts = new Array(n).fill(0);
    for (let i = 0; i < trials; i++) {
      counts[unbiasedRandomInt(n)]++;
    }
    // Expected count per bucket = 1000; allow reasonable statistical tolerance (+/- 20%)
    for (const c of counts) {
      expect(c).toBeGreaterThan(800);
      expect(c).toBeLessThan(1200);
    }
  });
});
