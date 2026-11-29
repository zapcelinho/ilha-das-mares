import * as THREE from 'three';
import { CharacterRig, EXPLORER, type AnimInput } from '../entities/characterRig';
import { useExplorerRig } from '../entities/mixamoBody';

/**
 * The character "photo studio": a copy of the explorer standing in its own little scene with fixed, flattering
 * lights, idling (breathing, shifting weight). It feeds the HUD face and the full-body view of the character
 * panels, so the picture is always well lit — at night, in a cave or under water — and never frozen.
 * The body view turns 360° by dragging it (mouse or finger); a flick keeps it turning for a moment.
 */
const IDLE: AnimInput = { speed: 0, grounded: true, swimming: false, crouch: false, vy: 0, action: 'none', actionT: 0, combo: 0 };

/** One picture of the studio: a camera, a render target and the 2D canvas it is copied to (async readback). */
class StudioView {
  readonly cam: THREE.PerspectiveCamera;
  private rt: THREE.WebGLRenderTarget;
  private pixels: Uint8Array;
  private img: ImageData;
  private ctx: CanvasRenderingContext2D | null;
  private pending = false;
  private disposed = false;
  private frame = 0;

  constructor(readonly canvas: HTMLCanvasElement, readonly w: number, readonly h: number, fov: number, private every: number) {
    this.rt = new THREE.WebGLRenderTarget(w, h, { samples: 4 });
    this.rt.texture.colorSpace = THREE.SRGBColorSpace; // the GPU writes display-ready colours, no conversion in JS
    this.cam = new THREE.PerspectiveCamera(fov, w / h, 0.05, 20);
    canvas.width = w; canvas.height = h;
    this.ctx = canvas.getContext('2d');
    this.img = new ImageData(w, h);
    this.pixels = new Uint8Array(w * h * 4);
  }

  /** true when this frame should be drawn (skips frames and waits for the previous readback) */
  due() { return !this.disposed && !this.pending && ++this.frame % this.every === 0 && !!this.ctx; }

  render(r: THREE.WebGLRenderer, scene: THREE.Scene) {
    const prevTarget = r.getRenderTarget(), prevAlpha = r.getClearAlpha(), prevAuto = r.shadowMap.autoUpdate;
    const clear = new THREE.Color(); r.getClearColor(clear);
    r.shadowMap.autoUpdate = false; // the studio lights cast no shadows: don't redraw the world's shadow maps
    r.setRenderTarget(this.rt);
    r.setClearColor(0x000000, 0);
    r.clear();
    r.render(scene, this.cam);
    r.setRenderTarget(prevTarget);
    r.setClearColor(clear, prevAlpha);
    r.shadowMap.autoUpdate = prevAuto;

    this.pending = true;
    const { w, h } = this;
    r.readRenderTargetPixelsAsync(this.rt, 0, 0, w, h, this.pixels).then(() => {
      this.pending = false;
      if (this.disposed) return;
      // WebGL rows go bottom-up: flip while copying
      const d = this.img.data, row = w * 4;
      for (let y = 0; y < h; y++) d.set(this.pixels.subarray((h - 1 - y) * row, (h - y) * row), y * row);
      this.ctx!.putImageData(this.img, 0, 0);
    }).catch(() => { this.pending = false; });
  }

  dispose() { this.disposed = true; this.rt.dispose(); }
}

export class CharacterStudio {
  private scene = new THREE.Scene();
  private rig = new CharacterRig(EXPLORER);
  private face: StudioView | null = null;
  private body: StudioView | null = null;
  private detachDrag: (() => void) | null = null;
  private time = 0;
  private p = new THREE.Vector3();
  // body view turning: yaw (radians from the front), its speed while coasting, and whether a finger holds it
  private yaw = 0.35;
  private spin = 0;
  private dragging = false;

  constructor(private renderer: THREE.WebGLRenderer) {
    useExplorerRig(this.rig); // the same Meshy model as the player (keeps the procedural body if it didn't load)
    this.scene.add(this.rig.root);
    // golden key light from the front-left, soft lilac fill, cyan rim from behind: the game's light, always on
    this.scene.add(new THREE.HemisphereLight(0xfff1e0, 0x9a8bc0, 1.5));
    const key = new THREE.DirectionalLight(0xffe7c4, 2.4); key.position.set(-1.6, 2.6, 3); this.scene.add(key);
    const fill = new THREE.DirectionalLight(0xc9b8f0, 0.7); fill.position.set(2.5, 1, 1.5); this.scene.add(fill);
    const rim = new THREE.DirectionalLight(0x9fe6ff, 1.6); rim.position.set(1.5, 2, -3); this.scene.add(rim);
    this.rig.root.traverse((o) => { o.castShadow = false; o.receiveShadow = false; });
    this.rig.animate(0, IDLE);
  }

  /** the round face in the HUD card */
  attachFace(canvas: HTMLCanvasElement) {
    this.face?.dispose();
    this.face = new StudioView(canvas, 128, 128, 22, 3);
  }

  /** the full body in the character panels (null when that panel closes) */
  attachBody(canvas: HTMLCanvasElement | null) {
    this.body?.dispose();
    this.detachDrag?.();
    this.body = null; this.detachDrag = null;
    if (!canvas) return;
    this.body = new StudioView(canvas, 300, 380, 28, 2);
    this.detachDrag = this.dragToTurn(canvas);
  }
  get bodyCanvas() { return this.body?.canvas ?? null; }

  /** drag sideways to turn the character all the way around; a flick keeps it spinning for a moment */
  private dragToTurn(el: HTMLCanvasElement) {
    el.style.touchAction = 'none';
    el.style.cursor = 'grab';
    el.title = 'Arraste para girar';
    let lastX = 0, lastT = 0;
    const down = (e: PointerEvent) => { this.dragging = true; lastX = e.clientX; lastT = performance.now(); this.spin = 0; try { el.setPointerCapture(e.pointerId); } catch { /* pointer already gone */ } el.style.cursor = 'grabbing'; };
    const move = (e: PointerEvent) => {
      if (!this.dragging) return;
      const now = performance.now(), dx = e.clientX - lastX;
      this.yaw += dx * 0.012;
      this.spin = (dx * 0.012) / Math.max(0.008, (now - lastT) / 1000);
      lastX = e.clientX; lastT = now;
    };
    const up = (e: PointerEvent) => { if (!this.dragging) return; this.dragging = false; el.style.cursor = 'grab'; if (el.hasPointerCapture(e.pointerId)) el.releasePointerCapture(e.pointerId); };
    el.addEventListener('pointerdown', down); el.addEventListener('pointermove', move);
    el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up);
    return () => { el.removeEventListener('pointerdown', down); el.removeEventListener('pointermove', move); el.removeEventListener('pointerup', up); el.removeEventListener('pointercancel', up); };
  }

  /**
   * @param showFace false while the HUD face isn't visible (menus, hidden HUD)
   */
  update(dt: number, showFace: boolean) {
    const wantFace = showFace && this.face?.due();
    const wantBody = !!this.body && this.body.canvas.isConnected && this.body.due();
    if (this.body && !this.body.canvas.isConnected) this.attachBody(null);
    this.time += dt;
    // the idle never stops (breathing, weight shifts), even on frames that aren't drawn
    this.rig.animate(dt, IDLE);
    if (!wantFace && !wantBody) return;
    this.rig.root.updateMatrixWorld(true);

    if (wantFace && this.face) {
      // head-and-shoulders, a little to the side and above, like a character-select portrait
      this.rig.head.getWorldPosition(this.p);
      this.p.y += 0.17;
      this.face.cam.position.set(this.p.x + 0.36, this.p.y + 0.1, this.p.z + 1.55);
      this.face.cam.lookAt(this.p.x, this.p.y - 0.02, this.p.z);
      this.face.render(this.renderer, this.scene);
    }
    if (wantBody && this.body) {
      // turning: follow the finger, and after a flick coast to a stop
      if (!this.dragging) {
        this.yaw += this.spin * dt;
        this.spin *= Math.exp(-3.2 * dt);
      }
      const a = this.yaw, r = 4.1;
      this.body.cam.position.set(Math.sin(a) * r, 1.05, Math.cos(a) * r);
      this.body.cam.lookAt(0, 0.9, 0);
      this.body.render(this.renderer, this.scene);
    }
  }

  dispose() { this.face?.dispose(); this.attachBody(null); }
}
