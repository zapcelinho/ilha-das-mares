import * as THREE from 'three';
import { clamp, damp, smoothstep, TAU } from '../core/math';
import { atmosphereAt, type AtmoState } from './atmosphere';
import { hourOf, isNight, moonPhase, sunElevation, tideAmplitude, tideLevel } from './cycles';
import { Sky, buildClouds, cloudUniforms, hazeUniforms } from './sky';
import { terrainUniforms } from './terrain';
import type { Water } from './water';
import { lightUniforms, windUniforms } from '../render/materials';

/** Owns sun/moon light, sky, fog, clouds and weather; driven by the world clock. */
export class Environment {
  readonly sun = new THREE.DirectionalLight(0xffffff, 3);
  readonly hemi = new THREE.HemisphereLight(0xffffff, 0x888888, 1);
  readonly sky = new Sky();
  readonly clouds = buildClouds();
  readonly fog = new THREE.FogExp2(0xffffff, 0.0032);
  readonly atmo: AtmoState = atmosphereAt(0.5);
  readonly sunDir = new THREE.Vector3();
  readonly moonDir = new THREE.Vector3();
  /** 0 = day, 1 = full night */
  night = 0;
  rain = 0;
  rainTarget = 0;
  /** set each frame by BiomeWeather: snowy air (cold biome) and hot hazy air (desert), 0..1 */
  snow = 0;
  heat = 0;
  private _cold = new THREE.Color();
  private _warm = new THREE.Color();
  mystery = 0;
  fogScale = 1;
  waterLevel = 0;
  /** 0 outdoors .. 1 deep inside a cave: dims the sun and the sky light (set by the game every frame) */
  indoor = 0;
  private rainMesh: THREE.LineSegments;
  private rainPos: Float32Array;
  private shadowTarget = new THREE.Vector3();
  private _grey = new THREE.Color();

  constructor(scene: THREE.Scene, private water: Water) {
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(2048, 2048);
    const sc = this.sun.shadow.camera;
    sc.left = -45; sc.right = 45; sc.top = 45; sc.bottom = -45; sc.near = 1; sc.far = 300;
    this.sun.shadow.bias = -0.0004;
    this.sun.shadow.normalBias = 0.04;
    scene.add(this.sun, this.sun.target, this.hemi, this.sky.mesh, this.clouds);
    scene.fog = this.fog;
    // rain streaks around the camera
    const N = 2200;
    this.rainPos = new Float32Array(N * 6);
    for (let i = 0; i < N; i++) {
      const x = (Math.random() - 0.5) * 60, y = Math.random() * 30, z = (Math.random() - 0.5) * 60;
      this.rainPos.set([x, y, z, x + 0.05, y - 0.7, z + 0.03], i * 6);
    }
    const rg = new THREE.BufferGeometry();
    rg.setAttribute('position', new THREE.BufferAttribute(this.rainPos, 3));
    this.rainMesh = new THREE.LineSegments(rg, new THREE.LineBasicMaterial({ color: 0xcfd8ea, transparent: true, opacity: 0.0, depthWrite: false }));
    this.rainMesh.frustumCulled = false;
    this.rainMesh.visible = false;
    scene.add(this.rainMesh);
  }

  setShadowQuality(size: number, enabled: boolean) {
    this.sun.castShadow = enabled;
    if (this.sun.shadow.mapSize.x !== size) {
      this.sun.shadow.mapSize.set(size, size);
      this.sun.shadow.map?.dispose();
      (this.sun.shadow as any).map = null;
    }
  }

  update(days: number, dt: number, time: number, focus: THREE.Vector3, camera: THREE.Camera, renderer: THREE.WebGLRenderer) {
    const h = hourOf(days);
    // sun path: rises in the east (+x), sets in the west (-x), tilted south
    const a = (TAU * (h - 6)) / 24;
    this.sunDir.set(Math.cos(a), Math.sin(a), 0.35).normalize();
    // moon roughly opposite, offset by phase
    const ph = moonPhase(days);
    const ma = a + Math.PI + (ph - 0.5) * 1.2;
    this.moonDir.set(Math.cos(ma), Math.sin(ma) * 0.9 + 0.15, -0.3).normalize();
    const e = sunElevation(days);
    this.night = smoothstep(0.02, -0.2, e);
    // atmosphere palette
    atmosphereAt(e, this.atmo);
    // weather
    this.rain = damp(this.rain, this.rainTarget, 0.25, dt);
    const r = this.rain;
    const grey = this._grey.setHex(0x8e96a6).multiplyScalar(1 - this.night * 0.75);
    this.atmo.horizon.lerp(grey, r * 0.6);
    this.atmo.zenith.lerp(grey, r * 0.7);
    this.atmo.fog.lerp(grey, r * 0.65);
    this.atmo.sunIntensity *= 1 - r * 0.65;
    // biome air: pale lilac-white haze in the snow, warm golden haze over the desert (by day)
    if (this.snow > 0.001) {
      const cold = this._cold.setHex(0xdcdcef).multiplyScalar(1 - this.night * 0.72);
      this.atmo.fog.lerp(cold, this.snow * 0.45);
      this.atmo.horizon.lerp(cold, this.snow * 0.3);
    }
    if (this.heat > 0.001) {
      const warm = this._warm.setHex(0xf4d3a2);
      const k = this.heat * (1 - this.night);
      this.atmo.fog.lerp(warm, k * 0.5);
      this.atmo.horizon.lerp(warm, k * 0.35);
      this.atmo.sunIntensity *= 1 + k * 0.08;
    }

    // light from sun by day, from moon by night (one shadow-casting light)
    const useMoon = e < -0.02;
    const L = useMoon ? this.moonDir : this.sunDir;
    const moonBright = 0.35 + 0.65 * Math.abs(Math.cos(TAU * (ph - 0.5)) * 0.5 + 0.5) ; // full moon brighter
    this.sun.color.copy(this.atmo.sun);
    this.sun.intensity = useMoon ? this.atmo.sunIntensity * moonBright * smoothstep(-0.05, 0.25, this.moonDir.y) * 1.4 : this.atmo.sunIntensity * smoothstep(-0.02, 0.06, e);
    this.sun.intensity *= 1 - this.indoor * 0.88;
    this.shadowTarget.set(Math.round(focus.x), focus.y, Math.round(focus.z));
    this.sun.target.position.copy(this.shadowTarget);
    this.sun.position.copy(this.shadowTarget).addScaledVector(L, 150);
    // texel snapping to avoid shimmering shadows
    const sc = this.sun.shadow.camera;
    sc.updateMatrixWorld();
    this.hemi.color.copy(this.atmo.hemiSky);
    this.hemi.groundColor.copy(this.atmo.hemiGround);
    this.hemi.intensity = this.atmo.hemiIntensity * (1 - r * 0.2) * (1 - this.indoor * 0.62);
    renderer.toneMappingExposure = this.atmo.exposure;

    // sky
    const u = this.sky.uniforms;
    u.uZenith.value.copy(this.atmo.zenith);
    u.uHorizon.value.copy(this.atmo.horizon);
    u.uSunDir.value.copy(this.sunDir);
    u.uSunColor.value.copy(this.atmo.sun).multiplyScalar(smoothstep(-0.15, 0.05, e));
    u.uMoonDir.value.copy(this.moonDir);
    u.uMoonPhase.value = ph;
    u.uNight.value = this.night;
    u.uTime.value = time;
    u.uRain.value = r;
    this.mystery = this.night * (1 - r * 0.7);
    u.uMystery.value = this.mystery;
    this.sky.mesh.position.copy(camera.position);

    // fog
    this.fog.color.copy(this.atmo.fog);
    this.fog.density = 0.0022 * this.fogScale * (1 + r * 1.6) * (1 + this.night * 0.25) * (1 + this.snow * (0.5 + r)) * (1 + this.heat * 0.45);
    hazeUniforms.uHaze.value.copy(this.atmo.fog);
    hazeUniforms.uHazeAmt.value = 0.5 + r * 0.3 + this.night * 0.2;

    // clouds drift + tint
    this.clouds.rotation.y += dt * 0.004;

    // tide
    this.waterLevel = tideLevel(days);
    terrainUniforms.uWaterLevel.value = this.waterLevel;
    terrainUniforms.uTideHigh.value = tideAmplitude(days);
    terrainUniforms.uSkyRefl.value.copy(this.atmo.horizon).lerp(this.atmo.zenith, 0.35);
    terrainUniforms.uTime.value = time;
    terrainUniforms.uSunColor.value.copy(this.atmo.sun).multiplyScalar(this.sun.intensity * 0.35 * (useMoon ? 0.4 : 1));
    windUniforms.uTime.value = time;
    windUniforms.uWind.value = 1 + r * 1.5;

    // water lighting
    const ws = this.water.shared;
    ws.uSunDir.value.copy(L);
    lightUniforms.uSunDir.value.copy(L);
    lightUniforms.uSunCol.value.copy(this.atmo.sun).multiplyScalar(this.sun.intensity / 2.5);
    // clouds: painterly shader fed by the sky palette
    cloudUniforms.uSunDir.value.copy(this.night > 0.5 ? this.moonDir : this.sunDir);
    cloudUniforms.uSunCol.value.copy(this.atmo.sun);
    cloudUniforms.uZenith.value.copy(this.atmo.zenith);
    cloudUniforms.uHorizon.value.copy(this.atmo.horizon);
    cloudUniforms.uNight.value = this.night;
    cloudUniforms.uRain.value = this.rain;
    ws.uSunColor.value.copy(this.atmo.sun).multiplyScalar(this.sun.intensity / 3);
    ws.uAmbient.value.copy(this.atmo.hemiSky).multiplyScalar(this.atmo.hemiIntensity * 0.75);
    ws.uHorizon.value.copy(this.atmo.horizon);
    ws.uZenith.value.copy(this.atmo.zenith);
    ws.uRain.value = r;
    this.water.update(time, this.waterLevel, camera.position);

    // rain particles
    this.rainMesh.visible = r > 0.02;
    if (this.rainMesh.visible) {
      // over the snow the rain falls as snow, over the desert it blows as sand (BiomeWeather): no streaks there
      (this.rainMesh.material as THREE.LineBasicMaterial).opacity = clamp(r, 0, 1) * 0.45 * (1 - Math.max(this.snow, this.heat));
      const p = this.rainPos;
      const fall = dt * 22;
      for (let i = 0; i < p.length; i += 6) {
        p[i + 1] -= fall; p[i + 4] -= fall;
        if (p[i + 4] < -2) { const y = 28 + Math.random() * 4; p[i + 1] = y; p[i + 4] = y - 0.7; }
      }
      (this.rainMesh.geometry.attributes.position as THREE.BufferAttribute).needsUpdate = true;
      this.rainMesh.position.set(camera.position.x, camera.position.y - 10, camera.position.z);
    }
  }

  get isNight() { return this.night > 0.5; }
  static isNightAt(days: number) { return isNight(days); }
}
