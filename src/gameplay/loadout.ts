// The item wheel (hold F): 8 spaces around a ring that the PLAYER fills in the inventory (Tab) with tools, weapons
// or healing items. Empty spaces stay empty. Letting go of F with the pointer in the middle cancels.
import { HOTBAR, ITEMS, TOOLS, type ItemId, type ToolId } from './items';

export const WHEEL_SLICES = 8;
const SLICE = (Math.PI * 2) / WHEEL_SLICES;

/** what a space of the wheel holds: a tool/weapon to equip, an item to use (food, bandages), or nothing */
export type WheelSlot = { kind: 'tool'; tool: ToolId } | { kind: 'item'; id: ItemId } | null;

/** centre angle of a slice (radians, 0 = right, +π/2 = down, like the screen); slice 0 at the top, clockwise */
export const sliceAngle = (i: number) => -Math.PI / 2 + i * SLICE;

/**
 * Slice the pointer points at, from the pointer offset (dx, dy) relative to the wheel centre.
 * Returns -1 inside the dead zone: the middle of the wheel means "cancel".
 */
export function sliceAt(dx: number, dy: number, deadZone = 24): number {
  if (Math.hypot(dx, dy) < deadZone) return -1;
  const a = Math.atan2(dy, dx) + Math.PI / 2; // 0 at the top, clockwise
  return ((Math.round(a / SLICE) % WHEEL_SLICES) + WHEEL_SLICES) % WHEEL_SLICES;
}

/** items that heal (food, bandages, tonics) */
export const isCure = (id: ItemId) => ITEMS[id].kind === 'consumivel';
const isTool = (s: string): s is ToolId => s in TOOLS;

/** a new game: just the bare hands at the top; the player fills the rest */
export function defaultWheel(): WheelSlot[] {
  const w: WheelSlot[] = new Array(WHEEL_SLICES).fill(null);
  w[0] = { kind: 'tool', tool: 'mao' };
  return w;
}

/** the same thing on two slots? */
export const sameSlot = (a: WheelSlot, b: WheelSlot) =>
  !!a && !!b && a.kind === b.kind && (a.kind === 'tool' ? a.tool === (b as { tool: ToolId }).tool : a.id === (b as { id: ItemId }).id);

/** Puts `slot` in space `i`; if it was already in another space it moves (a thing is never on the wheel twice). */
export function assignSlot(wheel: WheelSlot[], i: number, slot: WheelSlot): WheelSlot[] {
  const out = wheel.slice();
  if (slot) for (let k = 0; k < out.length; k++) if (sameSlot(out[k], slot)) out[k] = null;
  out[i] = slot;
  return out;
}

/** The two healing items shown in the HUD tray: the first two item spaces, clockwise from the top. */
export function trayCures(wheel: WheelSlot[]): (ItemId | null)[] {
  const ids = wheel.filter((s): s is { kind: 'item'; id: ItemId } => !!s && s.kind === 'item').map((s) => s.id);
  return [ids[0] ?? null, ids[1] ?? null];
}

/**
 * Wheel from a save. New saves store it (`wheel`); older saves had a fixed wheel (every tool + two healing slots):
 * those keep what they had, the tools they own first and then their two cures, so nothing they relied on vanishes.
 */
export function loadWheel(saved: unknown, oldCures: unknown, owns: (t: ToolId) => boolean): WheelSlot[] {
  const out: WheelSlot[] = new Array(WHEEL_SLICES).fill(null);
  if (Array.isArray(saved)) {
    for (let i = 0; i < WHEEL_SLICES; i++) {
      const s = saved[i] as { t?: string; id?: string } | null;
      if (!s || typeof s.id !== 'string') continue;
      if (s.t === 'tool' && isTool(s.id)) out[i] = { kind: 'tool', tool: s.id };
      else if (s.t === 'item' && s.id in ITEMS && isCure(s.id as ItemId)) out[i] = { kind: 'item', id: s.id as ItemId };
    }
    // never twice the same thing (hand-edited saves)
    for (let i = 0; i < WHEEL_SLICES; i++) for (let k = 0; k < i; k++) if (sameSlot(out[i], out[k])) out[i] = null;
    return out;
  }
  let n = 0;
  for (const t of HOTBAR) if (n < WHEEL_SLICES && owns(t)) out[n++] = { kind: 'tool', tool: t };
  const cures = Array.isArray(oldCures) ? oldCures : ['fruta', 'peixe_assado'];
  for (const c of cures.slice(0, 2)) {
    if (n >= WHEEL_SLICES || typeof c !== 'string' || !(c in ITEMS) || !isCure(c as ItemId)) continue;
    if (!out.some((s) => s?.kind === 'item' && s.id === c)) out[n++] = { kind: 'item', id: c as ItemId };
  }
  if (!out.some((s) => s?.kind === 'tool' && s.tool === 'mao')) {
    const free = out.indexOf(null);
    if (free >= 0) out[free] = { kind: 'tool', tool: 'mao' };
  }
  return out;
}

/** compact form for the save file */
export const saveWheel = (w: WheelSlot[]) => w.map((s) => (s ? { t: s.kind, id: s.kind === 'tool' ? s.tool : s.id } : null));
