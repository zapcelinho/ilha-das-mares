import { describe, expect, it } from 'vitest';
import { BOW, bowStaminaCost } from '../src/gameplay/archery';

describe('arco', () => {
  it('segurar o arco puxado gasta energia, mais quanto mais puxado', () => {
    expect(bowStaminaCost(0, 1)).toBeCloseTo(BOW.holdCost);
    expect(bowStaminaCost(1, 1)).toBeGreaterThan(bowStaminaCost(0.5, 1));
    expect(bowStaminaCost(2, 1)).toBeCloseTo(bowStaminaCost(1, 1)); // puxada limitada a 100%
  });
  it('com 100 de energia dá para segurar o arco todo puxado por alguns segundos', () => {
    const secs = 100 / bowStaminaCost(1, 1);
    expect(secs).toBeGreaterThan(6);
    expect(secs).toBeLessThan(12);
  });
});
