import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { CollisionWorld } from '../src/world/collision';
import { heightAt, islandHeight } from '../src/world/terrain';
import { POI } from '../src/world/layout';

describe('terreno', () => {
  it('acampamento fica acima de qualquer maré', () => {
    expect(heightAt(POI.camp[0], POI.camp[1])).toBeGreaterThan(2.2);
  });
  it('a praça das ruínas só aparece na maré baixa', () => {
    const h = heightAt(POI.plaza[0], POI.plaza[1]);
    expect(h).toBeLessThan(-0.5);
    expect(h).toBeGreaterThan(-1.3);
  });
  it('o mar aberto é fundo (não há piso artificial)', () => {
    expect(islandHeight(210, 0)).toBeLessThan(-8);
    expect(islandHeight(-200, 200)).toBeLessThan(-8);
  });
  it('a amostragem bate com a malha (sem degraus)', () => {
    let maxJump = 0;
    for (let x = -50; x < 50; x += 0.37) maxJump = Math.max(maxJump, Math.abs(heightAt(x + 0.05, 20) - heightAt(x, 20)));
    expect(maxJump).toBeLessThan(0.5);
  });
});

describe('colisões', () => {
  it('empurra a cápsula para fora de um cilindro', () => {
    const w = new CollisionWorld();
    w.addCircle(0, 0, 1, -5, 5);
    const p = new THREE.Vector3(0.5, 0, 0);
    expect(w.resolve(p, 0.3, 1.5)).toBe(true);
    expect(Math.hypot(p.x, p.z)).toBeGreaterThanOrEqual(1.29);
  });
  it('caixa rotacionada usa a mesma convenção do Three.js', () => {
    const w = new CollisionWorld();
    // caixa longa no eixo X local, girada 90° → longa no eixo Z do mundo
    w.addBox(0, 0, 3, 0.5, Math.PI / 2, -5, 40, { walkable: false });
    expect(w.pointBlocked(new THREE.Vector3(0, 30, 2.5), 0.1)).toBe(true);
    expect(w.pointBlocked(new THREE.Vector3(2.5, 30, 0), 0.1)).toBe(false);
  });
  it('não há fresta entre dois degraus encostados', () => {
    const w = new CollisionWorld();
    // dois degraus de 1 m encostados em x = 101, alturas 10,0 e 10,35
    w.addBox(100.5, 100, 0.5, 3, 0, 5, 10.0, { walkable: true });
    w.addBox(101.5, 100, 0.5, 3, 0, 5, 10.35, { walkable: true });
    for (let x = 100.2; x < 101.8; x += 0.02) {
      const g = w.groundAt(x, 100, 10.0, 0.55);
      expect(g.onCollider).not.toBeNull();
      expect(g.y).toBeGreaterThanOrEqual(10.0);
    }
  });
  it('topos caminháveis viram chão', () => {
    const w = new CollisionWorld();
    w.addBox(100, 100, 2, 2, 0, -5, 10.3, { walkable: true });
    const g = w.groundAt(100, 100, 10.2);
    expect(g.y).toBeCloseTo(10.3);
    expect(g.onCollider).not.toBeNull();
  });
});
