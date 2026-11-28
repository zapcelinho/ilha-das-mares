import * as THREE from 'three';

/**
 * A square window of world data baked into float textures that follows the player (the water's depth, the grass
 * ground). When the player strays from the window's center a new window is sampled a few rows per frame in the
 * background and swapped in all at once, so there is never a half-updated texture on screen.
 */
export class RollingField {
  readonly textures: THREE.DataTexture[];
  /** shader uniform: (center x, center z, half span, texels per side) — read it with FIELD_GLSL */
  readonly uniform = { value: new THREE.Vector4(0, 0, 1, 2) };
  private readonly step: number;
  private readonly chans: number;
  private job: { ox: number; oz: number; row: number; data: Uint16Array[] } | null = null;
  private readonly tmp: Float32Array;
  private ready = false;

  constructor(
    readonly size: number,
    readonly span: number,
    /** channels of each texture (1 = red only, 4 = rgba) */
    private readonly layout: (1 | 4)[],
    /** writes the channels of every texture, in order, into `out` */
    private readonly sample: (x: number, z: number, out: Float32Array) => void,
    /** how far (m) the player may move from the window center before a new window is prepared */
    readonly recenter: number,
  ) {
    this.step = span / (size - 1);
    this.chans = layout.reduce((a, b) => a + b, 0);
    this.tmp = new Float32Array(this.chans);
    this.textures = layout.map((c) => {
      const t = new THREE.DataTexture(new Uint16Array(size * size * c), size, size, c === 1 ? THREE.RedFormat : THREE.RGBAFormat, THREE.HalfFloatType);
      t.magFilter = t.minFilter = THREE.LinearFilter;
      t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
      t.needsUpdate = true;
      return t;
    });
  }

  get center(): [number, number] { return [this.uniform.value.x, this.uniform.value.y]; }

  private start(x: number, z: number) {
    const ox = Math.round(x / this.step) * this.step, oz = Math.round(z / this.step) * this.step;
    this.job = { ox, oz, row: 0, data: this.layout.map((c) => new Uint16Array(this.size * this.size * c)) };
  }

  private work(deadline: number) {
    const j = this.job!;
    const N = this.size, half = this.span / 2, H = THREE.DataUtils.toHalfFloat, out = this.tmp;
    while (j.row < N) {
      const z = j.oz - half + j.row * this.step;
      for (let i = 0; i < N; i++) {
        this.sample(j.ox - half + i * this.step, z, out);
        let c = 0;
        for (let t = 0; t < this.layout.length; t++) {
          const ch = this.layout[t], k = (j.row * N + i) * ch, d = j.data[t];
          for (let q = 0; q < ch; q++) d[k + q] = H(out[c++]);
        }
      }
      j.row++;
      if (performance.now() > deadline) break;
    }
    if (j.row < N) return;
    this.textures.forEach((t, k) => { (t.image.data as Uint16Array).set(j.data[k]); t.needsUpdate = true; });
    this.uniform.value.set(j.ox, j.oz, half, N);
    this.job = null;
    this.ready = true;
  }

  /** Builds the window around (x, z) right now (boot, teleport, loading a save). */
  buildNow(x: number, z: number) {
    this.start(x, z);
    this.work(Infinity);
  }

  /** Keeps the window around (x, z), spending at most `budgetMs` this frame. */
  update(x: number, z: number, budgetMs: number) {
    if (!this.ready) { this.buildNow(x, z); return; }
    if (!this.job) {
      const [cx, cz] = this.center;
      if (Math.hypot(x - cx, z - cz) < this.recenter) return;
      this.start(x, z);
    }
    this.work(performance.now() + budgetMs);
  }

  /** True when (x, z) is well inside the current window. */
  covers(x: number, z: number, margin = 0) {
    const [cx, cz] = this.center, h = this.span / 2 - margin;
    return Math.abs(x - cx) < h && Math.abs(z - cz) < h;
  }
}

/** GLSL helpers: uv of a world point inside a RollingField window, and whether it is inside. */
export const FIELD_GLSL = /* glsl */ `
vec2 fieldUV(vec4 f, vec2 xz){ return ((xz - f.xy + f.z) / (2.0 * f.z) * (f.w - 1.0) + 0.5) / f.w; }
float fieldInside(vec2 uv){ vec2 e = min(uv, 1.0 - uv); return step(0.0, min(e.x, e.y)); }
float fieldEdge(vec2 uv, float k){ vec2 e = min(uv, 1.0 - uv); return smoothstep(0.0, k, min(e.x, e.y)); }
`;
