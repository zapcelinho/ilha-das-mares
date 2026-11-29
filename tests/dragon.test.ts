import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { CollisionWorld } from '../src/world/collision';
import { Dragon } from '../src/entities/dragon';
import { caveInside, DragonCave } from '../src/world/dragonCave';
import { DRAGON_CAVE as C } from '../src/world/layout';
import { heightAt } from '../src/world/terrain';

const quiet = { roar() {}, fire() {}, inhale() {}, snore() {}, bite() {} };
const at = (ang: number, d: number) => new THREE.Vector3(C.center[0] + Math.sin(ang) * d, C.floor, C.center[1] + Math.cos(ang) * d);

function setup() {
  const col = new CollisionWorld();
  const cave = new DragonCave(col);
  const d = new Dragon(cave.lair, cave.lairYaw, { x: C.center[0], z: C.center[1], r: C.radius - 3.5 }, quiet);
  const run = (player: THREE.Vector3, secs: number, active = true) => {
    for (let t = 0; t < secs; t += 0.05) d.update(0.05, player, true, col, () => C.floor, active && caveInside(player.x, player.z) > 0.25);
  };
  return { col, cave, d, run };
}

describe('caverna do dragão', () => {
  it('o chão de dentro é plano', () => {
    for (const [a, r] of [[0, 0], [1, 8], [3, 12], [5, 10]]) {
      const p = at(a, r);
      expect(Math.abs(heightAt(p.x, p.z) - C.floor)).toBeLessThan(0.15);
    }
  });
  it('dentro conta como dentro, fora não', () => {
    expect(caveInside(C.center[0], C.center[1])).toBe(1);
    expect(caveInside(C.center[0] + 40, C.center[1])).toBe(0);
  });
  it('as paredes seguram o jogador, mas a boca deixa passar', () => {
    const { col } = setup();
    const side = C.mouthYaw + Math.PI / 2;
    const p = at(side, C.radius - 1);
    for (let i = 0; i < 20; i++) { p.addScaledVector(new THREE.Vector3(Math.sin(side), 0, Math.cos(side)), 0.4); col.resolve(p, 0.35, 1.7); }
    expect(Math.hypot(p.x - C.center[0], p.z - C.center[1])).toBeLessThan(C.radius + 0.5);
    const q = at(C.mouthYaw, C.radius - 1);
    for (let i = 0; i < 30; i++) { q.addScaledVector(new THREE.Vector3(Math.sin(C.mouthYaw), 0, Math.cos(C.mouthYaw)), 0.4); col.resolve(q, 0.35, 1.7); }
    expect(Math.hypot(q.x - C.center[0], q.z - C.center[1])).toBeGreaterThan(C.radius + C.wall);
  });
});

describe('dragão', () => {
  it('dorme até o jogador chegar perto e acorda rugindo', () => {
    const { d, run } = setup();
    run(at(C.mouthYaw, C.radius + C.wall + 6), 3); // outside
    expect(d.state).toBe('sleeping');
    run(at(C.mouthYaw, 4), 0.3);
    expect(['waking', 'chase']).toContain(d.state);
  });
  it('não sai da caverna e volta a dormir quando o jogador vai embora', () => {
    const { d, run } = setup();
    run(at(C.mouthYaw, 4), 3);
    expect(d.engaged).toBe(true);
    run(at(C.mouthYaw, C.radius + C.wall + 20), 25, true);
    expect(Math.hypot(d.pos.x - C.center[0], d.pos.z - C.center[1])).toBeLessThanOrEqual(C.radius - 3.5 + 1e-6);
    expect(d.state).toBe('sleeping');
  });
  it('a baforada só acerta quem está na frente dele', () => {
    const { d, run } = setup();
    let burns = 0;
    d.onFire = () => burns++;
    const front = at(C.mouthYaw, 3);
    run(front, 3);
    // put the player 8 m in front, ready to breathe
    const p = new THREE.Vector3(d.pos.x + Math.sin(d.yaw) * 8, C.floor, d.pos.z + Math.cos(d.yaw) * 8);
    (d as unknown as { breathCd: number }).breathCd = 0;
    run(p, 4);
    expect(burns).toBeGreaterThan(3);
    // behind it: nothing
    burns = 0;
    const back = new THREE.Vector3(d.pos.x - Math.sin(d.yaw) * 4.5, C.floor, d.pos.z - Math.cos(d.yaw) * 4.5);
    d.state = 'breath';
    for (let t = 0; t < 1; t += 0.05) d.update(0.05, back, true, new CollisionWorld(), () => C.floor, true);
    expect(burns).toBe(0);
  });
  it('morre só uma vez e para de lutar', () => {
    const { d } = setup();
    let deaths = 0;
    d.onDeath = () => deaths++;
    const from = at(C.mouthYaw, 5);
    while (d.alive) d.takeHit(50, from, 1);
    d.takeHit(50, from, 1);
    expect(deaths).toBe(1);
    expect(d.hp).toBe(0);
    expect(d.engaged).toBe(false);
  });
});
