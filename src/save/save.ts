// Save/load via localStorage (small JSON). One slot + autosave.
export interface SaveData {
  version: 1;
  savedAt: number;
  days: number;
  player: { x: number; y: number; z: number; yaw: number; hp: number; equipped: string };
  inventory: Record<string, number>;
  progression: unknown;
  quest: number;
  flags: string[];
  resources: [number, number][];
  playTime: number;
  /** player-placed map marks (added later; optional for old saves) */
  marks?: { id: number; x: number; z: number; type: 'interesse' | 'recurso' | 'perigo' | 'base' | 'misterio'; label: string }[];
  mana?: number;
  fires?: { main: number; built: { kind: 'pedra' | 'madeira'; x: number; z: number; fuel: number }[] };
  skills?: { learned: string[]; resets: number };
  torch?: { hours: number; lit: boolean };
  sky?: { pillars: string[] };
  /** quest by id (index shifts when steps are inserted); horse spot */
  questId?: string;
  horse?: { x: number; z: number; yaw: number };
  /** the two healing slots of the item wheel (added later) */
  cures?: string[];
}

const KEY = 'ilha-das-mares:save:v1';

export function writeSave(d: SaveData): boolean {
  try { localStorage.setItem(KEY, JSON.stringify(d)); return true; } catch { return false; }
}
export function readSave(): SaveData | null {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return null;
    const d = JSON.parse(raw) as SaveData;
    return d && d.version === 1 ? d : null;
  } catch { return null; }
}
export function clearSave() { try { localStorage.removeItem(KEY); } catch { /* ignore */ } }
