import * as THREE from 'three';
import { rockGeo } from './geo';
import { MAT } from './materials';

const halo = (color: number, size: number) => {
  const m = new THREE.ShaderMaterial({
    uniforms: { uColor: { value: new THREE.Color(color) }, uPower: { value: 1 }, uPush: { value: size * 0.6 } },
    // The glow quad is slid towards the camera (same size on screen) so it no longer slices through the floor,
    // walls or the player's head right next to the orb: that slicing showed up as a hard, square-edged "shadow".
    vertexShader: `varying vec2 vUv; uniform float uPush;
      void main(){
        vUv = uv;
        vec4 mv = modelViewMatrix * vec4(0.0, 0.0, 0.0, 1.0);
        float dist = -mv.z;
        float push = clamp(dist - 0.35, 0.0, uPush);
        float k = dist > 0.001 ? (dist - push) / dist : 1.0;
        mv.xyz *= k;
        mv.xy += position.xy * k;
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: 'uniform vec3 uColor; uniform float uPower; varying vec2 vUv; void main(){ float d = length(vUv-0.5)*2.0; float a = pow(max(0.0,1.0-d),2.0)*uPower; if(a<0.004) discard; gl_FragColor = vec4(uColor*a, a); }',
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false,
  });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(size, size), m);
  mesh.frustumCulled = false;
  return { mesh, mat: m };
};

/** "Lume": a little sun that follows the player. */
export class LumeOrb {
  readonly group = new THREE.Group();
  private core: THREE.Mesh;
  private glow: ReturnType<typeof halo>;
  private pos = new THREE.Vector3();
  power = 0;
  constructor() {
    this.core = new THREE.Mesh(new THREE.IcosahedronGeometry(0.16, 1), new THREE.MeshBasicMaterial({ color: 0xfff6d8, fog: false }));
    this.glow = halo(0xffe7a8, 2.4);
    this.group.add(this.core, this.glow.mesh);
    this.group.visible = false;
  }
  update(dt: number, time: number, anchor: THREE.Vector3, yaw: number, active: boolean) {
    this.power += ((active ? 1 : 0) - this.power) * Math.min(1, dt * 4);
    this.group.visible = this.power > 0.02;
    const target = new THREE.Vector3(anchor.x - Math.sin(yaw) * 0.6 + Math.cos(yaw) * 0.7, anchor.y + 2.3 + Math.sin(time * 2.1) * 0.15, anchor.z - Math.cos(yaw) * 0.6 - Math.sin(yaw) * 0.7);
    if (this.pos.lengthSq() === 0) this.pos.copy(target);
    this.pos.lerp(target, Math.min(1, dt * 5));
    this.group.position.copy(this.pos);
    this.core.scale.setScalar(Math.max(0.01, this.power) * (1 + Math.sin(time * 6) * 0.06));
    this.glow.mat.uniforms.uPower.value = this.power * (0.8 + 0.2 * Math.sin(time * 4.3));
  }
  get position() { return this.pos; }
}

interface Wave { mesh: THREE.Mesh; mat: THREE.MeshBasicMaterial; t: number; life: number; radius: number }
interface Shot { mesh: THREE.Mesh; vel: THREE.Vector3; life: number; dmg: number; stun: boolean; done: boolean }

/** Expanding rings (pulse, spin) and thrown stones. */
export class SpellFx {
  readonly group = new THREE.Group();
  private waves: Wave[] = [];
  readonly shots: Shot[] = [];
  private stoneGeo = rockGeo(4242, 0.18, 0.2);
  private ringGeo = new THREE.RingGeometry(0.85, 1, 48).rotateX(-Math.PI / 2);

  wave(at: THREE.Vector3, radius: number, color: number, life = 0.6) {
    const mat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false });
    const mesh = new THREE.Mesh(this.ringGeo, mat);
    mesh.position.copy(at).add(new THREE.Vector3(0, 0.15, 0));
    mesh.frustumCulled = false;
    this.group.add(mesh);
    this.waves.push({ mesh, mat, t: 0, life, radius });
  }

  throwStone(from: THREE.Vector3, dir: THREE.Vector3, dmg: number, stun: boolean) {
    const mesh = new THREE.Mesh(this.stoneGeo, MAT.painted);
    mesh.position.copy(from);
    mesh.castShadow = true;
    this.group.add(mesh);
    this.shots.push({ mesh, vel: dir.clone().multiplyScalar(24).add(new THREE.Vector3(0, 2.2, 0)), life: 1.6, dmg, stun, done: false });
  }

  /** hit(pos) returns true when the stone struck something (it then disappears). */
  update(dt: number, ground: (x: number, z: number) => number, hit: (shot: Shot) => boolean) {
    for (let i = this.waves.length - 1; i >= 0; i--) {
      const w = this.waves[i];
      w.t += dt;
      const k = w.t / w.life;
      const s = 0.3 + (1 - Math.pow(1 - Math.min(1, k), 3)) * w.radius;
      w.mesh.scale.set(s, 1, s);
      w.mat.opacity = Math.max(0, 0.9 * (1 - k));
      if (k >= 1) { this.group.remove(w.mesh); w.mat.dispose(); this.waves.splice(i, 1); }
    }
    for (let i = this.shots.length - 1; i >= 0; i--) {
      const s = this.shots[i];
      s.life -= dt;
      s.vel.y -= 9 * dt;
      s.mesh.position.addScaledVector(s.vel, dt);
      s.mesh.rotation.x += dt * 14; s.mesh.rotation.z += dt * 9;
      if (!s.done && hit(s)) s.done = true;
      const g = ground(s.mesh.position.x, s.mesh.position.z);
      if (s.done || s.life <= 0 || s.mesh.position.y < g) { this.group.remove(s.mesh); this.shots.splice(i, 1); }
    }
  }
}
