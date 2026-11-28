import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { GTAOPass } from 'three/examples/jsm/postprocessing/GTAOPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { QUALITY, type QualityPreset, type Settings } from '../config/settings';

const GradeShader = {
  uniforms: {
    tDiffuse: { value: null }, uVignette: { value: 0.22 }, uSat: { value: 1.12 }, uShadowTint: { value: new THREE.Color(0.95, 0.93, 1.04) }, uUnder: { value: 0 },
    uSunPos: { value: new THREE.Vector2(0.5, 0.5) }, uSunVis: { value: 0 }, uSunTint: { value: new THREE.Color(1, 0.8, 0.55) }, uAspect: { value: 1.6 }, uTime: { value: 0 },
  },
  vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse; uniform float uVignette, uSat, uUnder, uSunVis, uAspect, uTime; uniform vec3 uShadowTint, uSunTint; uniform vec2 uSunPos; varying vec2 vUv;
    void main(){
      vec4 c = texture2D(tDiffuse, vUv);
      // atmospheric glow around the sun (scattering in the haze), strongest near the horizon
      vec2 sd = (vUv - uSunPos) * vec2(uAspect, 1.0);
      float sg = dot(sd, sd);
      c.rgb += uSunTint * (exp(-sg * 2.4) * 0.12 + exp(-sg * 18.0) * 0.12) * uSunVis;
      float l = dot(c.rgb, vec3(0.2126, 0.7152, 0.0722));
      // lilac shadows, never black
      c.rgb = mix(c.rgb * uShadowTint + vec3(0.006, 0.004, 0.012), c.rgb, smoothstep(0.0, 0.35, l));
      c.rgb = mix(vec3(l), c.rgb, uSat);
      // gentle filmic contrast around mid-grey + warm highlights (golden key light)
      c.rgb = 0.18 * pow(max(c.rgb, 0.0) / 0.18, vec3(1.07));
      c.rgb *= mix(vec3(1.0), vec3(1.05, 1.0, 0.93), smoothstep(0.35, 1.4, l));
      vec2 d = vUv - 0.5;
      c.rgb *= 1.0 - uVignette * smoothstep(0.25, 0.85, dot(d, d) * 2.2);
      c.rgb = mix(c.rgb, c.rgb * vec3(0.55, 0.85, 0.9), uUnder);
      // gentle split toning: cool lilac shadows, warm highlights
      float l2 = dot(c.rgb, vec3(0.2126, 0.7152, 0.0722));
      c.rgb += mix(vec3(-0.004, -0.002, 0.012), vec3(0.01, 0.004, -0.008), smoothstep(0.2, 0.8, l2));
      // fine animated grain breaks up banding in skies and fog
      float g = fract(sin(dot(vUv * 1000.0 + fract(uTime) * 17.0, vec2(12.9898, 78.233))) * 43758.5453);
      c.rgb += (g - 0.5) * 0.012;
      gl_FragColor = c;
    }`,
};

export class RenderPipeline {
  readonly renderer: THREE.WebGLRenderer;
  private composer: EffectComposer | null = null;
  private renderPass!: RenderPass;
  private bloom: UnrealBloomPass | null = null;
  private ao: GTAOPass | null = null;
  private grade!: ShaderPass;
  preset: QualityPreset = QUALITY.equilibrado;
  dynScale = 1;
  private frameTimes: number[] = [];
  private lastResize = 0;
  private usePost = true;

  constructor(canvas: HTMLCanvasElement, private scene: THREE.Scene, private camera: THREE.PerspectiveCamera) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', preserveDrawingBuffer: false, stencil: false });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.NeutralToneMapping;
    this.renderer.toneMappingExposure = 1;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
  }

  get gl() { return this.renderer.getContext(); }

  apply(settings: Settings) {
    const p = QUALITY[settings.quality];
    this.preset = p;
    this.renderer.shadowMap.enabled = p.shadows;
    this.usePost = settings.quality !== 'economico';
    this.renderer.toneMapping = THREE.NeutralToneMapping;
    this.buildComposer();
    this.resize(true);
  }

  private buildComposer() {
    this.composer?.dispose();
    this.composer = null; this.bloom = null; this.ao = null;
    // without post we render directly with MSAA from the context (tone mapping applied by the renderer)
    if (!this.usePost) return;
    const size = this.renderer.getDrawingBufferSize(new THREE.Vector2());
    const rt = new THREE.WebGLRenderTarget(Math.max(1, size.x), Math.max(1, size.y), { type: THREE.HalfFloatType, samples: this.preset.msaa });
    const composer = new EffectComposer(this.renderer, rt);
    this.renderPass = new RenderPass(this.scene, this.camera);
    composer.addPass(this.renderPass);
    if (this.preset.ao) {
      this.ao = new GTAOPass(this.scene, this.camera, size.x, size.y);
      this.ao.blendIntensity = 0.7;
      this.ao.updateGtaoMaterial({ radius: 0.6, distanceExponent: 1.2, thickness: 1, scale: 1 });
      composer.addPass(this.ao);
    }
    if (this.preset.bloom) {
      this.bloom = new UnrealBloomPass(new THREE.Vector2(size.x, size.y), 0.34, 0.55, 0.86);
      composer.addPass(this.bloom);
    }
    this.grade = new ShaderPass(GradeShader);
    composer.addPass(this.grade);
    composer.addPass(new OutputPass());
    this.composer = composer;
  }

  resize(force = false) {
    const w = window.innerWidth, h = window.innerHeight;
    // The preset is a cap, not a multiplier: on 150%-scaled laptop screens the old formula rendered ~2x the pixels.
    const pr = Math.min(window.devicePixelRatio || 1, this.preset.pixelRatio) * this.dynScale * this.userScale;
    const cur = this.renderer.getPixelRatio();
    const sz = this.renderer.getSize(new THREE.Vector2());
    if (!force && Math.abs(cur - pr) < 0.01 && sz.x === w && sz.y === h) return;
    this.renderer.setPixelRatio(pr);
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    if (this.composer) {
      this.composer.setPixelRatio(pr);
      this.composer.setSize(w, h);
    }
  }
  userScale = 1;

  /** Called when even the lowest dynamic resolution can't hold ~40 FPS (the game then lowers the preset). */
  onStruggle: () => void = () => {};
  private goodWindows = 0;
  private badWindows = 0;

  /**
   * Adaptive resolution. Judges 2-second windows by the median frame time (ignores one-off spikes),
   * changes in steps with a 4 s cooldown (each change reallocates render targets, which itself hitches)
   * and only scales back up after several healthy windows, so it doesn't oscillate.
   */
  adapt(frameMs: number, enabled: boolean) {
    if (!enabled) { if (this.dynScale !== 1) { this.dynScale = 1; this.resize(true); } return; }
    this.frameTimes.push(frameMs);
    if (this.frameTimes.length < 120) return;
    const sorted = this.frameTimes.slice().sort((a, b) => a - b);
    const med = sorted[sorted.length >> 1];
    this.frameTimes.length = 0;
    if (med > 19.5) { this.badWindows++; this.goodWindows = 0; } else if (med < 17.8) { this.goodWindows++; this.badWindows = 0; } else { this.goodWindows = 0; }
    const now = performance.now();
    if (now - this.lastResize < 4000) return;
    let next = this.dynScale;
    if (this.badWindows >= 1 && this.dynScale > 0.6) next = Math.max(0.6, this.dynScale - (med > 28 ? 0.2 : 0.1));
    else if (this.goodWindows >= 3 && this.dynScale < 1) next = Math.min(1, this.dynScale + 0.1);
    else if (this.badWindows >= 2 && this.dynScale <= 0.6 && med > 24) { this.badWindows = 0; this.lastResize = now; this.onStruggle(); return; }
    if (next !== this.dynScale) { this.dynScale = next; this.lastResize = now; this.goodWindows = 0; this.resize(true); }
  }

  setUnderwater(v: number) { if (this.grade) this.grade.uniforms.uUnder.value = v; }

  private _sp = new THREE.Vector3();
  private _fwd = new THREE.Vector3();
  /** Feed the sun's screen position to the grade (glow around the sun). */
  setSun(sunDir: THREE.Vector3, color: THREE.Color, strength: number, time: number) {
    if (!this.composer || !this.grade) return;
    const u = this.grade.uniforms;
    u.uTime.value = time;
    u.uAspect.value = this.camera.aspect;
    this.camera.getWorldDirection(this._fwd);
    const facing = this._fwd.dot(sunDir);
    this._sp.copy(this.camera.position).addScaledVector(sunDir, 1000).project(this.camera);
    u.uSunPos.value.set(this._sp.x * 0.5 + 0.5, this._sp.y * 0.5 + 0.5);
    u.uSunVis.value = facing > 0 ? Math.min(1, facing * 1.4) * strength : 0;
    u.uSunTint.value.copy(color);
  }

  render() {
    if (this.composer) this.composer.render();
    else this.renderer.render(this.scene, this.camera);
  }

  /** Render one frame and return a PNG data URL (photo mode / validation). */
  capture(): string {
    this.render();
    return this.renderer.domElement.toDataURL('image/png');
  }
}
