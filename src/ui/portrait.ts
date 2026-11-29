import * as THREE from 'three';

/** Render layer that only the portrait camera looks at: the player's own meshes and the lights that touch them. */
export const PORTRAIT_LAYER = 1;

export interface PortraitOptions {
  /** render target size in pixels */
  width: number; height: number;
  /** 'face' = close-up of the head (HUD card); 'body' = whole character slowly turning (inventory) */
  mode: 'face' | 'body';
  /** frames between refreshes */
  every: number;
}
const FACE: PortraitOptions = { width: 112, height: 112, mode: 'face', every: 3 };

/**
 * Live picture of the player (HUD card face, inventory full body). A small camera renders only the portrait layer
 * (no terrain, grass or water, so it costs almost nothing) into a render target, which is read back asynchronously
 * and painted on a 2D canvas.
 */
export class Portrait {
  private rt: THREE.WebGLRenderTarget;
  private cam: THREE.PerspectiveCamera;
  private pixels: Uint8Array;
  private img: ImageData;
  private ctx: CanvasRenderingContext2D | null;
  private frame = 0;
  private pending = false;
  private disposed = false;
  private p = new THREE.Vector3();
  private clear = new THREE.Color();
  private o: PortraitOptions;

  constructor(private renderer: THREE.WebGLRenderer, canvas: HTMLCanvasElement, opts: Partial<PortraitOptions> = {}) {
    this.o = { ...FACE, ...opts };
    const { width: w, height: h } = this.o;
    this.rt = new THREE.WebGLRenderTarget(w, h, { samples: 4 });
    this.rt.texture.colorSpace = THREE.SRGBColorSpace; // the GPU writes display-ready colors, no conversion in JS
    this.cam = new THREE.PerspectiveCamera(this.o.mode === 'face' ? 24 : 30, w / h, 0.05, 12);
    this.cam.layers.set(PORTRAIT_LAYER);
    canvas.width = w; canvas.height = h;
    this.ctx = canvas.getContext('2d');
    this.img = new ImageData(w, h);
    this.pixels = new Uint8Array(w * h * 4);
  }

  /** put an object (and everything under it) on the portrait layer, keeping it on the normal one too */
  static show(o: THREE.Object3D) { o.traverse((c) => c.layers.enable(PORTRAIT_LAYER)); }

  dispose() { this.disposed = true; this.rt.dispose(); }

  /**
   * @param body the character root (tools picked up later are put on the portrait layer here too)
   * @param headObj the character's head group (the face looks along +Z of the character)
   * @param yaw the character's facing
   * @param time seconds, turns the body view slowly
   * @param showHead called around the render so a hidden head (first person) still shows
   */
  update(scene: THREE.Scene, body: THREE.Object3D, headObj: THREE.Object3D, yaw: number, time: number, showHead: (v: boolean) => (() => void)) {
    if (this.disposed || ++this.frame % this.o.every !== 0 || this.pending || !this.ctx) return;
    const fx = Math.sin(yaw), fz = Math.cos(yaw);
    if (this.o.mode === 'face') {
      headObj.getWorldPosition(this.p);
      this.p.y += 0.17; // centre of the face sphere
      // a little to the side and above, like a character-select portrait
      this.cam.position.set(this.p.x + fx * 1.45 + fz * 0.32, this.p.y + 0.12, this.p.z + fz * 1.45 - fx * 0.32);
      this.cam.lookAt(this.p.x, this.p.y + 0.02, this.p.z);
    } else {
      Portrait.show(body);
      body.getWorldPosition(this.p);
      const a = yaw + 0.5 + Math.sin(time * 0.4) * 0.6; // sways around the front
      this.cam.position.set(this.p.x + Math.sin(a) * 3.6, this.p.y + 1.25, this.p.z + Math.cos(a) * 3.6);
      this.cam.lookAt(this.p.x, this.p.y + 0.85, this.p.z);
    }
    this.cam.updateMatrixWorld();

    const r = this.renderer;
    const prevTarget = r.getRenderTarget();
    const prevAuto = r.shadowMap.autoUpdate, prevAlpha = r.getClearAlpha();
    r.getClearColor(this.clear);
    const prevBg = scene.background;
    const restore = showHead(true);
    r.shadowMap.autoUpdate = false; // reuse this frame's shadow maps
    scene.background = null;
    r.setRenderTarget(this.rt);
    r.setClearColor(0x000000, 0);
    r.clear();
    r.render(scene, this.cam);
    r.setRenderTarget(prevTarget);
    r.setClearColor(this.clear, prevAlpha);
    r.shadowMap.autoUpdate = prevAuto;
    scene.background = prevBg;
    restore();

    this.pending = true;
    const { width: w, height: h } = this.o;
    r.readRenderTargetPixelsAsync(this.rt, 0, 0, w, h, this.pixels).then(() => {
      this.pending = false;
      if (this.disposed) return;
      // WebGL rows go bottom-up: flip while copying
      const d = this.img.data, row = w * 4;
      for (let y = 0; y < h; y++) d.set(this.pixels.subarray((h - 1 - y) * row, (h - y) * row), y * row);
      this.ctx!.putImageData(this.img, 0, 0);
    }).catch(() => { this.pending = false; });
  }
}
