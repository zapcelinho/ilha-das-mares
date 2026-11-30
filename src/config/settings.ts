// Player-facing settings, persisted in localStorage. Quality presets adapt rendering cost.
export type QualityLevel = 'economico' | 'equilibrado' | 'alto' | 'ultra';

export interface QualityPreset {
  label: string;
  pixelRatio: number;
  shadowMap: number;
  shadows: boolean;
  ao: boolean;
  bloom: boolean;
  msaa: number;
  vegetationDensity: number; // 0..1 multiplier on decorative scatter
  drawDistance: number; // fog density multiplier (lower = further)
  caustics: boolean;
  grassBlades: number; grassRadius: number;
}

export const QUALITY: Record<QualityLevel, QualityPreset> = {
  economico: { label: 'Econômico', pixelRatio: 1, shadowMap: 1024, shadows: true, ao: false, bloom: false, msaa: 0, vegetationDensity: 0.35, drawDistance: 1.35, caustics: false, grassBlades: 16000, grassRadius: 18 },
  equilibrado: { label: 'Equilibrado', pixelRatio: 1, shadowMap: 2048, shadows: true, ao: false, bloom: true, msaa: 2, vegetationDensity: 0.65, drawDistance: 1.1, caustics: true, grassBlades: 45000, grassRadius: 26 },
  alto: { label: 'Alto', pixelRatio: 1.25, shadowMap: 2048, shadows: true, ao: true, bloom: true, msaa: 4, vegetationDensity: 0.9, drawDistance: 1, caustics: true, grassBlades: 90000, grassRadius: 34 },
  ultra: { label: 'Ultra', pixelRatio: 1.5, shadowMap: 4096, shadows: true, ao: true, bloom: true, msaa: 4, vegetationDensity: 1, drawDistance: 0.85, caustics: true, grassBlades: 140000, grassRadius: 40 },
};

export interface Settings {
  quality: QualityLevel;
  resolutionScale: number; // multiplies preset pixel ratio
  dynamicResolution: boolean;
  showFps: boolean;
  fov: number;
  sensitivity: number;
  invertY: boolean;
  volMaster: number; volMusic: number; volSfx: number; volAmbience: number; muted: boolean;
  hudHidden: boolean;
  timeSpeed: number; // debug: multiplier on the day clock
  weather: 'auto' | 'limpo' | 'chuva';
  cameraShake: boolean;
  autoQuality: boolean; // lowers the preset by itself when the machine cannot keep up
  godMode: boolean; // testing: can't be hurt, endless energy and mana, the map teleports
  godFast: boolean; // testing: runs three times faster
}

const KEY = 'ilha-das-mares:settings:v1';

export function detectQuality(gl?: WebGL2RenderingContext | WebGLRenderingContext | null): QualityLevel {
  try {
    const mem = (navigator as any).deviceMemory ?? 8;
    const cores = navigator.hardwareConcurrency ?? 4;
    let gpu = '';
    if (gl) {
      const ext = gl.getExtension('WEBGL_debug_renderer_info');
      gpu = String(ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER)).toLowerCase();
    }
    const discrete = /nvidia|geforce|rtx|gtx|radeon rx|radeon pro|arc a/.test(gpu);
    const weak = /intel|uhd|hd graphics|mali|adreno|powervr|swiftshader|llvmpipe|basic render/.test(gpu);
    if (/swiftshader|llvmpipe|basic render/.test(gpu)) return 'economico';
    if (discrete && /rtx|rx 6|rx 7|rx 9|arc/.test(gpu) && cores >= 8) return 'alto';
    if (discrete) return 'alto';
    if (weak || mem < 4 || cores < 4) return 'equilibrado';
    return 'equilibrado';
  } catch {
    return 'equilibrado';
  }
}

export function defaultSettings(q: QualityLevel): Settings {
  return {
    quality: q, resolutionScale: 1, dynamicResolution: true, showFps: false, fov: 60, sensitivity: 1, invertY: false,
    volMaster: 0.8, volMusic: 0.55, volSfx: 0.8, volAmbience: 0.8, muted: false, hudHidden: false, timeSpeed: 1,
    weather: 'auto', cameraShake: true, autoQuality: true, godMode: false, godFast: false,
  };
}

export function loadSettings(detected: QualityLevel): Settings {
  const d = defaultSettings(detected);
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) return { ...d, ...JSON.parse(raw), timeSpeed: 1 };
  } catch { /* storage may be unavailable */ }
  return d;
}
export function saveSettings(s: Settings) {
  try { localStorage.setItem(KEY, JSON.stringify(s)); } catch { /* ignore */ }
}
