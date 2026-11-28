import * as THREE from 'three';
import { smoothstep } from '../core/math';

export interface Shot {
  dur: number;
  from: THREE.Vector3; to: THREE.Vector3;
  lookFrom: THREE.Vector3; lookTo: THREE.Vector3;
  fovFrom?: number; fovTo?: number;
  caption?: string; captionAt?: number; captionFor?: number;
  title?: boolean;
}

/** Plays a list of eased camera shots with captions. */
export class Cinematic {
  private t = 0;
  private i = 0;
  done = false;
  private captionShown = -1;
  constructor(private shots: Shot[], private camera: THREE.PerspectiveCamera, private caption: (text: string | null, title?: boolean) => void) {}

  get progress() { return this.i / this.shots.length; }

  update(dt: number) {
    if (this.done) return;
    const s = this.shots[this.i];
    this.t += dt;
    const k = smoothstep(0, 1, Math.min(1, this.t / s.dur));
    const e = k * 0.85 + (this.t / s.dur) * 0.15; // keep a little constant drift
    this.camera.position.lerpVectors(s.from, s.to, Math.min(1, e));
    const look = new THREE.Vector3().lerpVectors(s.lookFrom, s.lookTo, Math.min(1, e));
    this.camera.lookAt(look);
    if (s.fovFrom) { this.camera.fov = s.fovFrom + ((s.fovTo ?? s.fovFrom) - s.fovFrom) * k; this.camera.updateProjectionMatrix(); }
    if (s.caption) {
      const at = s.captionAt ?? 0.8, dur = s.captionFor ?? s.dur - 1.6;
      if (this.t > at && this.t < at + dur && this.captionShown !== this.i) { this.captionShown = this.i; this.caption(s.caption, s.title); }
      if (this.t > at + dur && this.captionShown === this.i) { this.captionShown = -2; this.caption(null); }
    }
    if (this.t >= s.dur) {
      this.t = 0;
      this.i++;
      if (this.captionShown !== -2) this.caption(null);
      this.captionShown = -1;
      if (this.i >= this.shots.length) this.done = true;
    }
  }
  skip() { this.done = true; this.caption(null); }
}
