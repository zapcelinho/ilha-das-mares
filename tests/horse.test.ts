import { describe, expect, it } from 'vitest';
import { isSafeGround, nearestSafeGround, SAFE_GROUND } from '../src/gameplay/horseSafety';
import { CYCLES } from '../src/world/cycles';

// a round island 40 m across rising from the sea floor: height = 6 at the centre, sea level 0 at r = 30, −8 far out
const island = (x: number, z: number) => 6 - Math.hypot(x, z) * 0.2;

describe('Caju e a maré', () => {
  it('chão seguro fica acima da maré mais alta', () => {
    expect(SAFE_GROUND).toBeGreaterThan(CYCLES.maxAmp);
    expect(isSafeGround(island, 0, 0)).toBe(true);
    expect(isSafeGround(island, 25, 0)).toBe(false); // dry at low tide, flooded at high tide
  });
  it('preso no mar, acha a terra seca mais perto (do lado certo)', () => {
    const p = nearestSafeGround(island, 45, 0)!; // 45 m out, deep water
    expect(p).not.toBeNull();
    expect(isSafeGround(island, p.x, p.z)).toBe(true);
    expect(p.x).toBeGreaterThan(0); // walks back towards the near shore, not across the island
    expect(Math.hypot(p.x, p.z)).toBeGreaterThan(10); // and stops at the edge of the safe ground, not the hilltop
  });
  it('já em chão seguro, fica onde está', () => {
    expect(nearestSafeGround(island, 3, 4)).toEqual({ x: 3, z: 4 });
  });
  it('longe de tudo no mar aberto: não inventa um destino', () => {
    expect(nearestSafeGround(() => -10, 0, 0, 60)).toBeNull();
  });
});
