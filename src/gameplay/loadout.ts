// What the player carries "at hand": the item wheel (tools/weapons around a ring + two healing slots at the bottom).
import { HOTBAR, ITEMS, type ItemId, type ToolId } from './items';

/** Wheel layout: 9 equal slices, slice 0 centred at the top, going clockwise (screen y grows downwards). */
export const WHEEL_SLICES = 9;
const SLICE = (Math.PI * 2) / WHEEL_SLICES;
/** slices 4 and 5 sit at the bottom: the two healing slots */
export const CURE_SLICES = [4, 5] as const;
/** the other slices hold the tools, in HOTBAR order: hand at the top, then clockwise */
export const TOOL_SLICES = [0, 1, 2, 3, 6, 7, 8] as const;

export type WheelEntry = { kind: 'tool'; tool: ToolId } | { kind: 'cure'; slot: 0 | 1 };

/** what each slice holds */
export function wheelEntries(): WheelEntry[] {
  const out: WheelEntry[] = new Array(WHEEL_SLICES);
  TOOL_SLICES.forEach((s, i) => { out[s] = { kind: 'tool', tool: HOTBAR[i] }; });
  out[CURE_SLICES[0]] = { kind: 'cure', slot: 0 };
  out[CURE_SLICES[1]] = { kind: 'cure', slot: 1 };
  return out;
}

/** centre angle of a slice (radians, 0 = right, +π/2 = down, like the screen) */
export const sliceAngle = (i: number) => -Math.PI / 2 + i * SLICE;

/**
 * Slice the pointer points at, from the pointer offset (dx, dy) relative to the wheel centre.
 * Returns -1 inside the dead zone (nothing chosen yet).
 */
export function sliceAt(dx: number, dy: number, deadZone = 24): number {
  if (Math.hypot(dx, dy) < deadZone) return -1;
  const a = Math.atan2(dy, dx) + Math.PI / 2; // 0 at the top, clockwise
  return ((Math.round(a / SLICE) % WHEEL_SLICES) + WHEEL_SLICES) % WHEEL_SLICES;
}

/** items that heal and can go in a healing slot */
export const isCure = (id: ItemId) => ITEMS[id].kind === 'consumivel';

/** default healing slots for new games and old saves */
export const DEFAULT_CURES: [ItemId, ItemId] = ['fruta', 'peixe_assado'];

/** keep only valid healing items (old or edited saves) */
export function sanitizeCures(v: unknown): [ItemId, ItemId] {
  const a = Array.isArray(v) ? v : [];
  const ok = (x: unknown, d: ItemId): ItemId => (typeof x === 'string' && x in ITEMS && isCure(x as ItemId) ? (x as ItemId) : d);
  return [ok(a[0], DEFAULT_CURES[0]), ok(a[1], DEFAULT_CURES[1])];
}
