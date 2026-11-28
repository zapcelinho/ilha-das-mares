import * as THREE from 'three';
import { range, rng } from '../core/math';
import { POI } from '../world/layout';
import { heightAt } from '../world/terrain';
import { forestMask } from '../world/scatter';

/** Ambient life: seagulls over the coast, butterflies by day, fireflies at night. */
export class Fauna {
  readonly group = new THREE.Group();
  private gulls: { obj: THREE.Group; wingL: THREE.Mesh; wingR: THREE.Mesh; c: THREE.Vector3; r: number; s: number; a: number; h: number }[] = [];
  private butterflies: THREE.InstancedMesh;
  private bData: { p: THREE.Vector3; home: THREE.Vector3; ph: number; col: number }[] = [];
  private fireflies: THREE.Points;
  private fPos: Float32Array;
  private fHome: Float32Array;
  private m = new THREE.Matrix4();

  constructor() {
    this.group.name = 'fauna';
    const r = rng(404);
    const white = new THREE.MeshStandardMaterial({ color: 0xf6f2ee, roughness: 0.8, flatShading: true, side: THREE.DoubleSide });
    const grey = new THREE.MeshStandardMaterial({ color: 0xa8a8b8, roughness: 0.8, flatShading: true, side: THREE.DoubleSide });
    const wingGeo = new THREE.BufferGeometry();
    wingGeo.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0.12, 0, 0, -0.1, 0.75, 0.05, -0.12, 0, 0, -0.1, 0.75, 0.05, -0.12, 0.85, 0.0, -0.3], 3));
    wingGeo.computeVertexNormals();
    for (let i = 0; i < 9; i++) {
      const o = new THREE.Group();
      const body = new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.5, 5).rotateX(Math.PI / 2), white);
      o.add(body);
      const wingL = new THREE.Mesh(wingGeo, grey);
      const wingR = new THREE.Mesh(wingGeo, grey);
      wingR.scale.x = -1;
      o.add(wingL, wingR);
      o.scale.setScalar(1.3);
      this.group.add(o);
      const centers = [POI.camp, POI.flats, POI.islet, POI.pierEnd];
      const c = centers[i % centers.length];
      this.gulls.push({ obj: o, wingL, wingR, c: new THREE.Vector3(c[0], 0, c[1]), r: range(r, 14, 40), s: range(r, 0.15, 0.3) * (r() > 0.5 ? 1 : -1), a: r() * 6.28, h: range(r, 14, 26) });
    }
    // butterflies
    const bgeo = new THREE.BufferGeometry();
    bgeo.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0, 0.09, 0.02, 0.06, 0.1, 0.02, -0.05, 0, 0, 0, -0.09, 0.02, 0.06, -0.1, 0.02, -0.05], 3));
    bgeo.computeVertexNormals();
    this.butterflies = new THREE.InstancedMesh(bgeo, new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, roughness: 0.7 }), 40);
    const cols = [0xf2665a, 0xffd166, 0xe68c9b, 0xb48fd8, 0xfbe3c4];
    for (let i = 0; i < 40; i++) {
      let x = 0, z = 0;
      for (let k = 0; k < 20; k++) { x = range(r, -110, 110); z = range(r, -110, 120); if (heightAt(x, z) > 3 && forestMask(x, z) < 0.8) break; }
      const home = new THREE.Vector3(x, heightAt(x, z) + 1, z);
      this.bData.push({ p: home.clone(), home, ph: r() * 10, col: cols[i % cols.length] });
      this.butterflies.setColorAt(i, new THREE.Color(cols[i % cols.length]));
    }
    this.butterflies.frustumCulled = false;
    this.group.add(this.butterflies);
    // fireflies
    const N = 260;
    this.fPos = new Float32Array(N * 3);
    this.fHome = new Float32Array(N * 3);
    for (let i = 0; i < N; i++) {
      let x = 0, z = 0;
      for (let k = 0; k < 20; k++) { x = range(r, -100, 60); z = range(r, -90, 110); if (heightAt(x, z) > 2.5 && r() < forestMask(x, z) + 0.2) break; }
      const y = heightAt(x, z) + range(r, 0.4, 2.2);
      this.fHome.set([x, y, z], i * 3);
      this.fPos.set([x, y, z], i * 3);
    }
    const fg = new THREE.BufferGeometry();
    fg.setAttribute('position', new THREE.BufferAttribute(this.fPos, 3));
    this.fireflies = new THREE.Points(fg, new THREE.PointsMaterial({ color: 0xd8ff8a, size: 0.16, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending }));
    this.fireflies.frustumCulled = false;
    this.group.add(this.fireflies);
  }

  update(dt: number, time: number, night: number, rain: number) {
    for (const g of this.gulls) {
      g.a += g.s * dt;
      const x = g.c.x + Math.cos(g.a) * g.r, z = g.c.z + Math.sin(g.a) * g.r;
      const y = g.h + Math.sin(time * 0.5 + g.r) * 2;
      g.obj.position.set(x, y, z);
      g.obj.rotation.y = -g.a + (g.s > 0 ? Math.PI : 0);
      g.obj.rotation.z = -g.s * 1.2;
      const flap = Math.sin(time * 7 + g.r) * 0.5 * (Math.sin(time * 0.6 + g.r) > 0.3 ? 1 : 0.15);
      g.wingL.rotation.z = flap; g.wingR.rotation.z = -flap;
      g.obj.visible = night < 0.8 && rain < 0.6;
    }
    const day = 1 - night;
    this.butterflies.visible = day > 0.3 && rain < 0.4;
    if (this.butterflies.visible) {
      this.bData.forEach((b, i) => {
        b.ph += dt;
        b.p.set(b.home.x + Math.sin(b.ph * 0.4 + i) * 3, b.home.y + Math.sin(b.ph * 1.3) * 0.5, b.home.z + Math.cos(b.ph * 0.33 + i) * 3);
        const flap = Math.sin(b.ph * 18) * 0.9;
        this.m.makeRotationFromEuler(new THREE.Euler(0, b.ph * 0.4 + i, flap * 0.3));
        this.m.setPosition(b.p);
        const s = new THREE.Matrix4().makeScale(1 + Math.abs(flap) * 0.2, 1, 1);
        this.butterflies.setMatrixAt(i, this.m.multiply(s));
      });
      this.butterflies.instanceMatrix.needsUpdate = true;
    }
    const fm = this.fireflies.material as THREE.PointsMaterial;
    fm.opacity = night * (1 - rain) * (0.6 + 0.4 * Math.sin(time * 3));
    this.fireflies.visible = fm.opacity > 0.01;
    if (this.fireflies.visible) {
      for (let i = 0; i < this.fPos.length; i += 3) {
        const t = time * 0.5 + i;
        this.fPos[i] = this.fHome[i] + Math.sin(t * 0.7) * 1.2;
        this.fPos[i + 1] = this.fHome[i + 1] + Math.sin(t * 1.1) * 0.4;
        this.fPos[i + 2] = this.fHome[i + 2] + Math.cos(t * 0.6) * 1.2;
      }
      (this.fireflies.geometry.attributes.position as THREE.BufferAttribute).needsUpdate = true;
    }
  }
}
