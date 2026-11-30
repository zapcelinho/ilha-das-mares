// Where the player has been: the big map hides the rest under clouds (like the old explorers' charts).
// The world is cut in 100 m cells; walking reveals a circle around the player. Saved as SaveData.explored.

export const EXPLORE_CELL = 100;
const key = (i: number, j: number) => `${i},${j}`;

export class Explored {
  readonly cells = new Set<string>();
  /** bounding box of the explored cells (cell indices) */
  min = [0, 0];
  max = [0, 0];

  constructor() { this.reset(); }

  /** a new game: the starting island is already known */
  reset() {
    this.cells.clear();
    this.min = [0, 0]; this.max = [0, 0];
    this.reveal(0, 0, 330);
  }

  /** Reveals every cell whose centre is within `r` m of (x, z). Returns true if something new was revealed. */
  reveal(x: number, z: number, r: number): boolean {
    const C = EXPLORE_CELL;
    const i0 = Math.floor((x - r) / C), i1 = Math.floor((x + r) / C), j0 = Math.floor((z - r) / C), j1 = Math.floor((z + r) / C);
    let changed = false;
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      if (Math.hypot((i + 0.5) * C - x, (j + 0.5) * C - z) > r) continue;
      const k = key(i, j);
      if (this.cells.has(k)) continue;
      this.cells.add(k);
      changed = true;
      this.min[0] = Math.min(this.min[0], i); this.min[1] = Math.min(this.min[1], j);
      this.max[0] = Math.max(this.max[0], i); this.max[1] = Math.max(this.max[1], j);
    }
    return changed;
  }

  private last = [NaN, NaN];
  /** called as the player moves: reveals around them every 20 m walked (cheap to call every frame) */
  walk(x: number, z: number) {
    if (Math.hypot(x - this.last[0], z - this.last[1]) < 20) return false;
    this.last[0] = x; this.last[1] = z;
    return this.reveal(x, z, 220);
  }

  hasCell(i: number, j: number) { return this.cells.has(key(i, j)); }
  has(x: number, z: number) { return this.hasCell(Math.floor(x / EXPLORE_CELL), Math.floor(z / EXPLORE_CELL)); }

  toJSON(): string[] { return [...this.cells]; }
  /** old saves have no list: the starting island plus wherever the player stands now */
  load(list: string[] | undefined, px: number, pz: number) {
    this.reset();
    for (const k of list ?? []) {
      const m = /^(-?\d+),(-?\d+)$/.exec(k);
      if (!m) continue;
      const i = Number(m[1]), j = Number(m[2]);
      this.reveal((i + 0.5) * EXPLORE_CELL, (j + 0.5) * EXPLORE_CELL, 1);
    }
    this.reveal(px, pz, 220);
  }
}
