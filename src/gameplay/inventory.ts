import { ITEMS, RECIPES, type ItemId, type Recipe } from './items';

export class Inventory {
  private counts = new Map<ItemId, number>();
  onChange: (id: ItemId, delta: number) => void = () => {};

  count(id: ItemId) { return this.counts.get(id) ?? 0; }
  has(id: ItemId, n = 1) { return this.count(id) >= n; }
  add(id: ItemId, n = 1) {
    if (n <= 0) return;
    this.counts.set(id, this.count(id) + n);
    this.onChange(id, n);
  }
  remove(id: ItemId, n = 1): boolean {
    if (!this.has(id, n)) return false;
    const v = this.count(id) - n;
    if (v <= 0) this.counts.delete(id); else this.counts.set(id, v);
    this.onChange(id, -n);
    return true;
  }
  entries(): [ItemId, number][] {
    return [...this.counts.entries()].filter(([id]) => ITEMS[id]).sort((a, b) => ITEMS[a[0]].kind.localeCompare(ITEMS[b[0]].kind));
  }
  canCraft(r: Recipe): boolean {
    if (r.unique && this.has(r.out)) return false;
    return Object.entries(r.needs).every(([id, n]) => this.has(id as ItemId, n as number));
  }
  missingFor(r: Recipe): string[] {
    return Object.entries(r.needs)
      .filter(([id, n]) => !this.has(id as ItemId, n as number))
      .map(([id, n]) => `${ITEMS[id as ItemId].name} ${this.count(id as ItemId)}/${n}`);
  }
  craft(r: Recipe): boolean {
    if (!this.canCraft(r)) return false;
    for (const [id, n] of Object.entries(r.needs)) this.remove(id as ItemId, n as number);
    this.add(r.out, r.qty);
    return true;
  }
  recipes() { return RECIPES; }
  toJSON(): Record<string, number> { return Object.fromEntries(this.counts); }
  load(data: Record<string, number>) {
    this.counts.clear();
    for (const [k, v] of Object.entries(data ?? {})) if (k in ITEMS && v > 0) this.counts.set(k as ItemId, v);
  }
}
