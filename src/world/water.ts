import * as THREE from 'three';
import { FIELD_GLSL, type RollingField } from './rollingField';

/** Stylized ocean: depth-tinted turquoise, shoreline foam, swell, sun glints. Shared uniforms for every surface. */
export class Water {
  readonly group = new THREE.Group();
  readonly shared = {
    uTime: { value: 0 },
    uSunDir: { value: new THREE.Vector3(0, 1, 0) },
    uSunColor: { value: new THREE.Color(1, 1, 1) },
    uAmbient: { value: new THREE.Color(0.6, 0.6, 0.7) },
    uHorizon: { value: new THREE.Color(0.8, 0.85, 0.9) },
    uZenith: { value: new THREE.Color(0.4, 0.6, 0.9) },
    /** coarse depth window (about 1.2 km) and the fine one shared with the grass (about 220 m) */
    uHeight: { value: null as THREE.Texture | null },
    uField: { value: new THREE.Vector4(0, 0, 1, 2) },
    uHeightFine: { value: null as THREE.Texture | null },
    uFieldFine: { value: new THREE.Vector4(0, 0, 1, 2) },
    uRain: { value: 0 },
  };
  readonly ocean: THREE.Mesh;
  private oceanMat: THREE.ShaderMaterial;
  private mats: THREE.ShaderMaterial[] = [];

  constructor(coarse: RollingField, fine: RollingField, fineHeightIndex: number) {
    this.shared.uHeight.value = coarse.textures[0];
    this.shared.uField = coarse.uniform;
    this.shared.uHeightFine.value = fine.textures[fineHeightIndex];
    this.shared.uFieldFine = fine.uniform;
    this.group.name = 'water';
    this.oceanMat = this.makeMaterial(0, 1);
    const geo = new THREE.PlaneGeometry(900, 900, 220, 220);
    geo.rotateX(-Math.PI / 2);
    this.ocean = new THREE.Mesh(geo, this.oceanMat);
    this.ocean.frustumCulled = false;
    this.ocean.renderOrder = 2;
    this.group.add(this.ocean);
    // the far ocean: a flat huge ring that reaches the horizon
    const far = new THREE.Mesh(new THREE.RingGeometry(440, 5000, 64, 1).rotateX(-Math.PI / 2), this.oceanMat);
    far.name = 'farOcean';
    far.renderOrder = 1;
    far.frustumCulled = false;
    this.ocean.add(far);
  }

  makeMaterial(level: number, swell: number, foam = 1): THREE.ShaderMaterial {
    const uniforms = {
      ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog),
      ...this.shared,
      uLevel: { value: level },
      uSwell: { value: swell },
      uFoam: { value: foam },
    };
    const m = new THREE.ShaderMaterial({
      uniforms,
      transparent: true,
      side: THREE.DoubleSide, // the surface is visible from below when diving
      fog: true,
      vertexShader: /* glsl */ `
        uniform float uTime, uLevel, uSwell;
        uniform vec4 uField, uFieldFine;
        uniform sampler2D uHeight, uHeightFine;
        varying vec3 vW; varying float vDepth;
        #include <fog_pars_vertex>
        ${FIELD_GLSL}
        float terrainH(vec2 xz){
          vec2 uc = fieldUV(uField, xz);
          float h = fieldInside(uc) > 0.5 ? texture2D(uHeight, uc).r : -15.0;
          vec2 uf = fieldUV(uFieldFine, xz);
          float wf = fieldEdge(uf, 0.06);
          return wf > 0.0 ? mix(h, texture2D(uHeightFine, uf).r, wf) : h;
        }
        void main(){
          vec4 w = modelMatrix * vec4(position, 1.0);
          float depth = uLevel - terrainH(w.xz);
          float sw = smoothstep(0.5, 8.0, depth) * uSwell;
          w.y += (sin(w.x * 0.08 + uTime * 0.9) * 0.18 + sin(w.z * 0.11 - uTime * 0.7) * 0.14 + sin((w.x + w.z) * 0.21 + uTime * 1.6) * 0.05) * sw;
          vW = w.xyz; vDepth = depth;
          vec4 mvPosition = viewMatrix * w;
          gl_Position = projectionMatrix * mvPosition;
          #include <fog_vertex>
        }`,
      fragmentShader: /* glsl */ `
        uniform float uTime, uLevel, uRain, uFoam;
        uniform vec4 uField, uFieldFine;
        uniform vec3 uSunDir, uSunColor, uAmbient, uHorizon, uZenith;
        uniform sampler2D uHeight, uHeightFine;
        varying vec3 vW; varying float vDepth;
        #include <common>
        #include <fog_pars_fragment>
        ${FIELD_GLSL}
        float terrainH(vec2 xz){
          vec2 uc = fieldUV(uField, xz);
          float h = fieldInside(uc) > 0.5 ? texture2D(uHeight, uc).r : -15.0;
          vec2 uf = fieldUV(uFieldFine, xz);
          float wf = fieldEdge(uf, 0.06);
          return wf > 0.0 ? mix(h, texture2D(uHeightFine, uf).r, wf) : h;
        }
        float h2(vec2 p){ return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5); }
        float vnoise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f);
          return mix(mix(h2(i), h2(i+vec2(1,0)), f.x), mix(h2(i+vec2(0,1)), h2(i+vec2(1,1)), f.x), f.y); }
        float waves(vec2 p){
          return vnoise(p * 0.35 + vec2(uTime * 0.25, uTime * 0.1)) * 0.6
               + vnoise(p * 0.9 - vec2(uTime * 0.18, -uTime * 0.31)) * 0.3
               + vnoise(p * 2.3 + vec2(uTime * 0.5, uTime * 0.2)) * 0.1;
        }
        void main(){
          float depth = uLevel - terrainH(vW.xz);
          vec3 V = normalize(cameraPosition - vW);
          float e = 0.15;
          float w0 = waves(vW.xz), wx = waves(vW.xz + vec2(e, 0.0)), wz = waves(vW.xz + vec2(0.0, e));
          float strength = 0.55 + uRain * 0.6;
          vec3 N = normalize(vec3((w0 - wx) * strength / e * 0.35, 1.0, (w0 - wz) * strength / e * 0.35));
          // facets: quantize the normal a little for the low-poly read
          vec3 shallow = vec3(0.30, 0.82, 0.80);
          vec3 turq = vec3(0.18, 0.60, 0.62);
          vec3 deep = vec3(0.08, 0.30, 0.44);
          float dd = max(depth, 0.0);
          vec3 col = mix(shallow, turq, smoothstep(0.15, 2.8, dd));
          col = mix(col, deep, smoothstep(2.8, 14.0, dd));
          // light the body color
          float ndl = max(dot(N, uSunDir), 0.0);
          col *= uAmbient + uSunColor * (0.35 + 0.25 * ndl) * 0.55;
          // sky reflection with fresnel
          float fres = pow(1.0 - max(dot(N, V), 0.0), 4.0);
          vec3 R = reflect(-V, N);
          vec3 skyc = mix(uHorizon, uZenith, clamp(R.y * 1.6, 0.0, 1.0));
          col = mix(col, skyc, clamp(fres * 0.85 + 0.05, 0.0, 0.9));
          // sun glints
          vec3 H = normalize(uSunDir + V);
          float spec = pow(max(dot(N, H), 0.0), 220.0) * 3.0 + pow(max(dot(N, H), 0.0), 40.0) * 0.12;
          col += uSunColor * spec * step(0.0, uSunDir.y + 0.05) * (1.0 - uRain * 0.8);
          // foam: shoreline band + incoming wave lines
          float n = vnoise(vW.xz * 1.3 + uTime * 0.3);
          float shore = 1.0 - smoothstep(0.0, 0.32 + n * 0.25, dd);
          float lines = smoothstep(0.86, 0.97, sin(dd * 6.0 - uTime * 1.7 + n * 2.5)) * (1.0 - smoothstep(0.2, 0.9, dd));
          float foam = clamp(shore + lines * 0.45, 0.0, 1.0) * smoothstep(0.3, 0.55, n + shore * 0.4) * uFoam;
          vec3 foamCol = vec3(1.0, 0.98, 0.95) * (uAmbient * 0.9 + uSunColor * 0.45);
          col = mix(col, foamCol, foam * 0.92);
          float alpha = mix(0.32, 0.94, smoothstep(0.0, 2.4, dd));
          alpha = max(alpha, foam * 0.95);
          alpha = mix(alpha, 1.0, fres * 0.35);
          gl_FragColor = vec4(col, alpha);
          if (cameraPosition.y < uLevel - 0.02) {
            // seen from below: a bright, rippling ceiling (total internal reflection hides the world above)
            float rip = 0.75 + 0.25 * waves(vW.xz * 1.6);
            vec3 under = vec3(0.32, 0.72, 0.74) * (uAmbient + uSunColor * 0.55) * rip;
            gl_FragColor = vec4(under, 0.94);
          }
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
          #include <fog_fragment>
        }`,
    });
    this.mats.push(m);
    return m;
  }

  /** A small fresh-water surface at a fixed level (the lagoon). */
  addPond(x: number, z: number, radius: number, level: number) {
    const mat = this.makeMaterial(level, 0, 0.25);
    const mesh = new THREE.Mesh(new THREE.CircleGeometry(radius, 40).rotateX(-Math.PI / 2), mat);
    mesh.position.set(x, level, z);
    mesh.renderOrder = 2;
    this.group.add(mesh);
    return mesh;
  }

  update(time: number, level: number, cameraPos: THREE.Vector3) {
    this.shared.uTime.value = time;
    this.oceanMat.uniforms.uLevel.value = level;
    // keep the dense grid under the camera, snapped to avoid swimming vertices
    const snap = 900 / 220;
    this.ocean.position.set(Math.round(cameraPos.x / snap) * snap, level, Math.round(cameraPos.z / snap) * snap);
  }
}
