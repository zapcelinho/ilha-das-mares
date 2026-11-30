// World layout: every named place of the island lives here, so regions/quests/map share one source of truth.
export type V2 = [number, number];

export const WORLD = {
  half: 220, // terrain spans -half..half (meters)
  cell: 2,
  /** the current pushes the player back beyond this (float32 precision is still fine there, see docs/TECNICO.md) */
  boundaryRadius: 12000,
  seed: 7,
};

export const POI = {
  camp: [-62, 96] as V2,
  campfire: [-58, 98] as V2,
  /** the camp's crafting workbench, beside the fire (where the first tools are made) */
  workbench: [-63.2, 97.2] as V2,
  pier: [-30, 116] as V2,
  pierEnd: [-30, 146] as V2,
  forest: [-25, 15] as V2,
  cliff: [12, -72] as V2,
  redTree: [10, -74] as V2,
  pond: [-22, -48] as V2,
  flats: [112, 34] as V2,
  sunDoor: [134, 22] as V2,
  plaza: [124, 26] as V2,
  deepPit: [148, 62] as V2,
  ringRuin: [98, 56] as V2,
  islet: [150, -98] as V2,
  sandbarA: [104, -42] as V2,
  sandbarB: [140, -86] as V2,
  playerStart: [-54, 103] as V2,
  dragonCave: [-94, -40] as V2,
} as const;

/**
 * The dragon's cave (west of the woods): a hollow rock hill. Inside, a round chamber with a flat floor;
 * the mouth faces the island (mouthYaw, same convention as rotation.y: direction (sin, cos)).
 */
export const DRAGON_CAVE = {
  center: POI.dragonCave,
  /** chamber radius at the floor (m) */
  radius: 15,
  /** chamber height at the middle (m) */
  height: 10,
  /** rock thickness around the chamber (m) */
  wall: 5,
  floor: 6.2,
  mouthYaw: 1.15,
};

export interface Region { id: string; name: string; center: V2; radius: number; subtitle: string }
export const REGIONS: Region[] = [
  { id: 'enseada', name: 'Enseada do Acampamento', center: POI.camp, radius: 45, subtitle: 'onde a jornada começa' },
  { id: 'penhasco', name: 'Penhasco do Vigia', center: POI.cliff, radius: 40, subtitle: 'a árvore rubra observa o mar' },
  { id: 'lagoa', name: 'Lagoa da Cascata', center: POI.pond, radius: 20, subtitle: 'água doce sob a pedra' },
  { id: 'ruinas', name: 'Ruínas das Marés', center: POI.flats, radius: 60, subtitle: 'o mar guarda o que a lua esconde' },
  { id: 'ilhota', name: 'Ilhota do Coral', center: POI.islet, radius: 32, subtitle: 'só a maré baixa abre o caminho' },
  { id: 'caverna', name: 'Caverna do Dragão', center: POI.dragonCave, radius: 26, subtitle: 'algo enorme ronca lá dentro' },
  { id: 'floresta', name: 'Bosque das Copas', center: POI.forest, radius: 75, subtitle: 'madeira, fibras e frutas' },
];

/** Dirt paths (polyline, meters) — also flatten terrain slightly. */
export const PATHS: V2[][] = [
  [[-58, 92], [-48, 70], [-38, 45], [-28, 18], [-12, -10], [-2, -35], [4, -50]],
  [[-50, 100], [-20, 98], [15, 92], [50, 78], [80, 62]],
  [[-38, 45], [-36, -10], [-28, -34]],
  [[-36, -10], [-56, -20], [-74, -31]],
];

/** Rock pools on the tidal flats: they keep water when the sea retreats. [x, z, radius] */
export const TIDE_POOLS: [number, number, number][] = [
  [96, 22, 4.5], [104, 50, 3.5], [116, 58, 5], [88, 40, 3], [132, 46, 4], [110, 8, 3.8], [124, 66, 3.2], [140, 34, 2.8],
];

/** Manuella's corral (first mount), a short walk inland from the camp. Adjust here if the terrain changes. */
export const MANUELLA = {
  corral: [-36, 76] as V2,
  radius: 7,
  /** gate opening faces the camp */
  gateYaw: 0,
};
