import * as THREE from 'three';
import { rng } from '../core/math';
import { windUniforms, lightUniforms } from '../render/materials';
import { FIELD_GLSL, type RollingField } from './rollingField';

/**
 * Dense grass carpet around the player (GPU-placed). A tile of random blade offsets wraps around the camera,
 * each blade reads height + ground color + density from textures, so it blends into the painted terrain.
 */
export class GrassField {
  readonly mesh: THREE.Mesh;
  readonly uniforms = {
    uCenter: { value: new THREE.Vector3() },
    uTile: { value: 64 },
    uRadius: { value: 30 },
    uGround: { value: null as THREE.Texture | null },
    uHeight: { value: null as THREE.Texture | null },
    uField: { value: new THREE.Vector4(0, 0, 1, 2) },
    uWater: { value: 0 },
  };
  private geo: THREE.InstancedBufferGeometry;

  constructor(field: RollingField, maxBlades = 140000) {
    // field textures: [0] ground rgb + density, [1] ground height
    this.uniforms.uGround.value = field.textures[0];
    this.uniforms.uHeight.value = field.textures[1];
    this.uniforms.uField = field.uniform;
    // one blade: tapered, slightly bent quad strip (5 verts), double-sided by winding
    const w = 0.05, hgt = 0.42;
    const pts = [[-w, 0], [w, 0], [-w * 0.65, hgt * 0.5], [w * 0.65, hgt * 0.5], [0, hgt]];
    const pos: number[] = [];
    const tri = (a: number, b: number, c: number) => { for (const k of [a, b, c]) pos.push(pts[k][0], pts[k][1], (pts[k][1] / hgt) ** 2 * 0.12); };
    tri(0, 1, 2); tri(2, 1, 3); tri(2, 3, 4);
    tri(0, 2, 1); tri(2, 3, 1); tri(2, 4, 3);
    const base = new THREE.BufferGeometry();
    base.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    this.geo = new THREE.InstancedBufferGeometry();
    this.geo.setAttribute('position', base.attributes.position);
    const off = new Float32Array(maxBlades * 4);
    const r = rng(1234);

    for (let i = 0; i < maxBlades; i++) {
      off[i * 4] = r() - 0.5;
      off[i * 4 + 1] = r() - 0.5;
      off[i * 4 + 2] = r();
      off[i * 4 + 3] = r();
    }
    this.geo.setAttribute('aOffset', new THREE.InstancedBufferAttribute(off, 4));
    this.geo.instanceCount = maxBlades;

    const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.9, metalness: 0 });
    mat.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, this.uniforms, { uTime: windUniforms.uTime, uWind: windUniforms.uWind, uSunDir: lightUniforms.uSunDir, uSunCol: lightUniforms.uSunCol });
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', `#include <common>
attribute vec4 aOffset;
uniform vec3 uCenter; uniform float uTile, uRadius, uWater, uTime, uWind; uniform vec4 uField;
${FIELD_GLSL}
uniform sampler2D uGround, uHeight;
varying vec3 vGrassCol; varying float vTip;`)
        .replace('#include <beginnormal_vertex>', 'vec3 objectNormal = vec3(0.0, 1.0, 0.0);')
        .replace('#include <begin_vertex>', `
vec2 o = aOffset.xy * uTile;
vec2 wp = o + floor((uCenter.xz - o) / uTile + 0.5) * uTile;
vec2 guv = fieldUV(uField, wp);
vec4 gr = texture2D(uGround, guv);
float gh = texture2D(uHeight, guv).r;
float dist = length(wp - uCenter.xz);
float fade = 1.0 - smoothstep(uRadius * 0.55, uRadius, dist);
float dens = gr.a * fade * step(uWater + 0.08, gh) * fieldInside(guv);
float keep = step(aOffset.z, dens);
float sc = keep * (0.6 + aOffset.w * 0.7) * (0.35 + 0.65 * fade);
float ang = aOffset.z * 61.0 + aOffset.w * 17.0;
float ca = cos(ang), sa = sin(ang);
vec3 p = position * sc;
p = vec3(p.x * ca - p.z * sa, p.y, p.x * sa + p.z * ca);
float t = position.y / 0.42;
float gust = 0.55 + 0.45 * sin(uTime * 0.6 + wp.x * 0.05 + wp.y * 0.03);
float sway = (sin(uTime * 1.9 + wp.x * 0.35 + wp.y * 0.21) * 0.7 + sin(uTime * 3.1 + wp.y * 0.6) * 0.3) * gust * uWind;
p.x += sway * 0.16 * t * t * sc;
p.z += sway * 0.08 * t * t * sc;
vec3 transformed = vec3(wp.x, gh - 0.02, wp.y) + p;
vGrassCol = gr.rgb;
vTip = t;`);
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', `#include <common>
uniform vec3 uSunDir, uSunCol;
varying vec3 vGrassCol; varying float vTip;`)
        .replace('#include <color_fragment>', `#include <color_fragment>
diffuseColor.rgb = mix(vGrassCol * 0.72, vGrassCol * 1.28 + vec3(0.02, 0.03, 0.0), vTip);`)
        .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
{ // light shining through the blade tips when facing the sun
  vec3 V = normalize(vViewPosition);
  vec3 S = normalize((viewMatrix * vec4(uSunDir, 0.0)).xyz);
  float back = pow(max(dot(V, S), 0.0), 3.0);
  totalEmissiveRadiance += uSunCol * diffuseColor.rgb * back * vTip * 0.45;
}`);
    };
    mat.customProgramCacheKey = () => 'grass-field';
    this.mesh = new THREE.Mesh(this.geo, mat);
    this.mesh.frustumCulled = false;
    this.mesh.receiveShadow = true;
    this.mesh.castShadow = false;
    this.mesh.name = 'grassField';
  }

  setDensity(blades: number, radius: number) {
    this.geo.instanceCount = blades;
    this.uniforms.uRadius.value = radius;
    this.uniforms.uTile.value = radius * 2 + 4;
    this.mesh.visible = blades > 0;
  }

  update(center: THREE.Vector3, waterLevel: number) {
    this.uniforms.uCenter.value.copy(center);
    this.uniforms.uWater.value = waterLevel;
  }
}
