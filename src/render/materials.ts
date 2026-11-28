import * as THREE from 'three';

export const windUniforms = {
  uTime: { value: 0 },
  uWind: { value: 1 },
};

/** Sun (or moon) direction/color in world space, updated by the Environment every frame. */
export const lightUniforms = {
  uSunDir: { value: new THREE.Vector3(0, 1, 0) },
  uSunCol: { value: new THREE.Color(1, 1, 1) },
};

/** Vertex sway for foliage: weight grows with local height, phase from instance/world position.
 *  `translucency` adds light passing through leaves when the camera looks towards the sun. */
function patchWind(mat: THREE.Material, amount: number, key: string, translucency = 0) {
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uTime = windUniforms.uTime;
    sh.uniforms.uWind = windUniforms.uWind;
    sh.uniforms.uSunDir = lightUniforms.uSunDir;
    sh.uniforms.uSunCol = lightUniforms.uSunCol;
    if (translucency > 0) {
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', '#include <common>\nuniform vec3 uSunDir; uniform vec3 uSunCol;')
        .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
{
  vec3 V = normalize(vViewPosition);
  vec3 S = normalize((viewMatrix * vec4(uSunDir, 0.0)).xyz);
  float back = pow(max(dot(V, S), 0.0), 4.0);
  // soft wrap light on the shadow side keeps canopies from going flat-dark
  float wrapL = max(0.0, dot(normal, S) * 0.5 + 0.5);
  totalEmissiveRadiance += uSunCol * diffuseColor.rgb * (back * ${translucency.toFixed(2)} + wrapL * 0.06);
}`);
    }
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nuniform float uTime; uniform float uWind;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
{
  vec3 ip = vec3(0.0);
  #ifdef USE_INSTANCING
    ip = (instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
  #endif
  ip += (modelMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
  float ph = ip.x * 0.21 + ip.z * 0.17;
  float wgt = max(transformed.y, 0.0) * ${amount.toFixed(3)} * uWind;
  float gust = 0.6 + 0.4 * sin(uTime * 0.35 + ip.x * 0.02);
  transformed.x += (sin(uTime * 1.6 + ph) * 0.7 + sin(uTime * 2.7 + ph * 1.7 + transformed.y) * 0.3) * wgt * gust;
  transformed.z += (cos(uTime * 1.3 + ph * 1.3) * 0.5) * wgt * gust;
}`);
  };
  mat.customProgramCacheKey = () => key;
}

export const MAT = {
  /** static vertex-colored props */
  painted: new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.92, metalness: 0 }),
  foliage: new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.85, metalness: 0 }),
  grass: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, side: THREE.FrontSide }),
  palmLeaves: new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.85, side: THREE.DoubleSide }),
  glow: new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.3, emissive: 0x47e6dc, emissiveIntensity: 1.4 }),
  cloth: new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 1, side: THREE.DoubleSide }),
};
patchWind(MAT.foliage, 0.022, 'wind-foliage', 0.5);
patchWind(MAT.grass, 0.35, 'wind-grass', 0.4);
patchWind(MAT.palmLeaves, 0.03, 'wind-palm', 0.6);
patchWind(MAT.cloth, 0.03, 'wind-cloth');


const stdCache = new Map<string, THREE.MeshStandardMaterial>();
/** Shared flat-shaded material per color/params (identical materials can then be merged into one draw call). */
export function std(color: THREE.ColorRepresentation, extra: THREE.MeshStandardMaterialParameters = {}) {
  const key = `${new THREE.Color(color).getHexString()}|${JSON.stringify(extra)}`;
  let m = stdCache.get(key);
  if (!m) {
    m = new THREE.MeshStandardMaterial({ color, roughness: 0.85, metalness: 0, flatShading: true, ...extra });
    stdCache.set(key, m);
  }
  return m;
}
