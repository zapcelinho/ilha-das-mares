// Weather of the continent biomes: snow falling in the cold (and on the high peaks), hot hazy air and blowing sand
// in the desert. `climateAt` is pure (tested); `BiomeWeather` owns the particles that drift around the camera.
import * as THREE from 'three';
import { clamp, damp, smoothstep } from '../core/math';
import { biomeWeights, continentBlend, continentalness } from './continents';
import { volcanoWeight } from './knownWorld';

/** How snowy (0..1) and how hot (0..1) the air is at a point of the world with ground height `h`. */
export function climateAt(x: number, z: number, h: number): { snow: number; heat: number } {
  const land = continentBlend(x, z) * smoothstep(-0.25, 0.02, continentalness(x, z));
  if (land <= 0) return { snow: 0, heat: 0 };
  const w = biomeWeights(x, z);
  const peaks = smoothstep(40, 54, h) * smoothstep(0.2, 0.5, w.montanha);
  // no snow on the warm volcano
  const snow = clamp(Math.max(smoothstep(0.3, 0.7, w.gelo), peaks), 0, 1) * land * (1 - volcanoWeight(x, z));
  const heat = smoothstep(0.3, 0.7, w.deserto) * land;
  return { snow, heat };
}

interface DriftCfg { count: number; R: number; H: number; size: number; color: number; fall: number; wind: number; low: boolean; additive?: boolean }

/** Particles wrapped in a box around the camera (one draw call): snow flakes or sand grains. */
class Drift {
  readonly points: THREE.Points;
  readonly mat: THREE.ShaderMaterial;
  constructor(c: DriftCfg) {
    const base = new Float32Array(c.count * 3), seed = new Float32Array(c.count);
    for (let i = 0; i < c.count; i++) {
      base[i * 3] = (Math.random() * 2 - 1) * c.R;
      base[i * 3 + 1] = Math.random() * c.H;
      base[i * 3 + 2] = (Math.random() * 2 - 1) * c.R;
      seed[i] = Math.random();
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(base, 3));
    g.setAttribute('aSeed', new THREE.BufferAttribute(seed, 1));
    this.mat = new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 }, uCam: { value: new THREE.Vector3() }, uAmt: { value: 0 }, uLight: { value: 1 },
        uScale: { value: 1 }, uColor: { value: new THREE.Color(c.color) },
        uR: { value: c.R }, uH: { value: c.H }, uSize: { value: c.size }, uFall: { value: c.fall }, uWind: { value: c.wind },
        uLow: { value: c.low ? 1 : 0 },
      },
      vertexShader: /* glsl */ `
        attribute float aSeed;
        uniform float uTime, uR, uH, uSize, uFall, uWind, uAmt, uScale, uLow; uniform vec3 uCam;
        varying float vA;
        void main(){
          vec3 p = position;
          float t = uTime;
          // fall (snow) or skim along the ground (sand), with a wavy drift
          p.y -= t * uFall * (0.6 + aSeed * 0.8);
          p.x += t * uWind * (0.7 + aSeed * 0.6) + sin(t * (0.6 + aSeed) + aSeed * 40.0) * 0.6;
          p.z += cos(t * (0.5 + aSeed * 0.7) + aSeed * 23.0) * 0.6 + t * uWind * 0.25;
          vec3 rel = vec3(mod(p.x - uCam.x + uR, 2.0 * uR) - uR, mod(p.y, uH), mod(p.z - uCam.z + uR, 2.0 * uR) - uR);
          vec3 wp = vec3(uCam.x + rel.x, uCam.y - (uLow > 0.5 ? 2.2 : uH * 0.45) + rel.y, uCam.z + rel.z);
          vec4 mv = viewMatrix * vec4(wp, 1.0);
          gl_Position = projectionMatrix * mv;
          float edge = 1.0 - smoothstep(uR * 0.55, uR, length(rel.xz));
          // only a share of the particles shows when the amount is low
          vA = edge * step(aSeed, uAmt) * (uLow > 0.5 ? (1.0 - smoothstep(0.4, 2.6, rel.y)) : 1.0);
          gl_PointSize = clamp(uSize * (0.7 + aSeed * 0.6) * uScale * 700.0 / max(-mv.z, 0.5), 1.0, 18.0);
        }`,
      fragmentShader: /* glsl */ `
        uniform vec3 uColor; uniform float uLight;
        varying float vA;
        void main(){
          float d = length(gl_PointCoord - 0.5);
          float a = smoothstep(0.5, 0.15, d) * vA;
          if (a < 0.02) discard;
          gl_FragColor = vec4(uColor * uLight, a * 0.85);
        }`,
      transparent: true, depthWrite: false, fog: false,
      blending: c.additive ? THREE.AdditiveBlending : THREE.NormalBlending,
    });
    this.points = new THREE.Points(g, this.mat);
    this.points.frustumCulled = false;
    this.points.renderOrder = 5;
    this.points.visible = false;
  }
  update(time: number, cam: THREE.Vector3, amt: number, light: number) {
    const u = this.mat.uniforms;
    this.points.visible = amt > 0.01;
    if (!this.points.visible) return;
    u.uTime.value = time; u.uCam.value.copy(cam); u.uAmt.value = amt; u.uLight.value = light;
    u.uScale.value = window.innerHeight / 900;
  }
}

/** Snowfall and desert dust around the camera, and the smoothed snow/heat amounts the environment tints with. */
export class BiomeWeather {
  readonly group = new THREE.Group();
  snow = 0;
  heat = 0;
  private target = { snow: 0, heat: 0 };
  private lastSample = -1;
  private flakes: Drift;
  private dust: Drift;

  constructor(lowQuality: boolean) {
    this.group.name = 'biomeWeather';
    this.flakes = new Drift({ count: lowQuality ? 700 : 1600, R: 22, H: 18, size: 0.11, color: 0xf6f4ff, fall: 1.1, wind: 0.5, low: false });
    this.dust = new Drift({ count: lowQuality ? 300 : 700, R: 18, H: 3, size: 0.035, color: 0xf0cf9c, fall: 0.05, wind: 4.5, low: true });
    this.group.add(this.flakes.points, this.dust.points);
  }

  /**
   * @param ground height of the ground under the player · @param storm 0..1 (the rain of the weather system:
   * over the snow it falls as a snowstorm) · @param day 0..1 light (dims the flakes at night)
   */
  update(dt: number, time: number, px: number, pz: number, ground: number, cam: THREE.Vector3, storm: number, day: number) {
    if (time - this.lastSample > 0.4 || this.lastSample < 0) {
      this.lastSample = time;
      this.target = climateAt(px, pz, ground);
    }
    this.snow = damp(this.snow, this.target.snow, 0.6, dt);
    this.heat = damp(this.heat, this.target.heat, 0.6, dt);
    const light = 0.35 + 0.65 * day;
    this.flakes.update(time, cam, this.snow * (0.5 + 0.5 * storm), light);
    this.dust.update(time, cam, this.heat * (0.4 + 0.6 * storm) * (0.5 + 0.5 * day), light);
  }
}
