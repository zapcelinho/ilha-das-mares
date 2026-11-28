import * as THREE from 'three';
import { RES, type ResNode, type ResourceSystem } from '../gameplay/resources';

const MAX_OUTLINED = 3; // nearest collectibles that get a soft outline
const MAX_PARTS = 2;    // parts per node we outline (trunk + canopy, bush, rock…)
const RANGE = 7;        // meters: how close the player must be to notice a collectible

/**
 * Makes collectibles readable: the nearest ones get a light outline (inverted hull — a slightly bigger copy drawn
 * from the inside, so only its rim shows) and the closest one shows its name floating above it.
 */
export class PickHighlight {
  readonly group = new THREE.Group();
  private hulls: THREE.Mesh[] = [];
  private mat = new THREE.MeshBasicMaterial({ color: 0xfff1cf, side: THREE.BackSide, transparent: true, opacity: 0.75, depthWrite: false, fog: true });
  private label = document.createElement('div');
  private labelName = document.createElement('div');
  private found: ResNode[] = [];
  private dist: number[] = [];
  private tmpM = new THREE.Matrix4();
  private tmpC = new THREE.Vector3();
  private tmpS = new THREE.Matrix4();
  private tmpT = new THREE.Matrix4();
  private tmpP = new THREE.Vector3();
  private lastName = '';

  constructor(hudRoot: HTMLElement) {
    this.group.name = 'pickHighlight';
    for (let i = 0; i < MAX_OUTLINED * MAX_PARTS; i++) {
      const m = new THREE.Mesh(undefined, this.mat);
      m.matrixAutoUpdate = false;
      m.visible = false;
      m.renderOrder = 3;
      m.frustumCulled = false;
      this.hulls.push(m);
      this.group.add(m);
    }
    this.label.className = 'pick-label hidden';
    this.labelName.className = 'pick-name';
    const tag = document.createElement('div');
    tag.className = 'pick-tag';
    tag.textContent = 'coletável';
    this.label.append(this.labelName, tag);
    hudRoot.appendChild(this.label);
  }

  hide() {
    for (const h of this.hulls) h.visible = false;
    this.label.classList.add('hidden');
  }

  update(res: ResourceSystem, player: THREE.Vector3, night: boolean, camera: THREE.Camera, time: number, enabled: boolean) {
    if (!enabled) { this.hide(); return; }
    // nearest few nodes in range (insertion into a tiny sorted list, no allocations)
    this.found.length = 0; this.dist.length = 0;
    for (const n of res.nodes) {
      if (!n.alive || (RES[n.type].nightOnly && !night)) continue;
      const d = Math.hypot(n.x - player.x, n.z - player.z);
      if (d > RANGE || Math.abs(n.y - player.y) > 4) continue;
      let k = this.found.length;
      while (k > 0 && this.dist[k - 1] > d) k--;
      if (k >= MAX_OUTLINED) continue;
      this.found.splice(k, 0, n); this.dist.splice(k, 0, d);
      if (this.found.length > MAX_OUTLINED) { this.found.pop(); this.dist.pop(); }
    }
    this.mat.opacity = 0.55 + Math.sin(time * 3) * 0.15;
    let h = 0;
    for (const n of this.found) {
      for (let p = 0; p < Math.min(MAX_PARTS, n.parts.length); p++) {
        const part = n.parts[p];
        const geo = part.set.mesh.geometry;
        if (!geo.boundingSphere) geo.computeBoundingSphere();
        const bs = geo.boundingSphere!;
        // grow around the part's own center, so the rim has about the same thickness on small and big items
        const grow = 1 + Math.min(0.14, Math.max(0.02, 0.045 / Math.max(0.12, bs.radius)));
        this.tmpC.copy(bs.center);
        this.tmpT.makeTranslation(this.tmpC.x, this.tmpC.y, this.tmpC.z);
        this.tmpS.makeScale(grow, grow, grow);
        this.tmpM.copy(part.set.base(part.idx)).multiply(this.tmpT).multiply(this.tmpS);
        this.tmpT.makeTranslation(-this.tmpC.x, -this.tmpC.y, -this.tmpC.z);
        this.tmpM.multiply(this.tmpT);
        const hull = this.hulls[h++];
        hull.geometry = geo;
        hull.matrix.copy(this.tmpM);
        hull.matrixWorldNeedsUpdate = true;
        hull.visible = true;
      }
    }
    for (; h < this.hulls.length; h++) this.hulls[h].visible = false;

    // name over the closest one
    const n = this.found[0];
    if (!n) { this.label.classList.add('hidden'); return; }
    this.tmpP.set(n.x, n.y + Math.min(n.height, 3.2) + 0.35, n.z).project(camera);
    if (this.tmpP.z > 1 || Math.abs(this.tmpP.x) > 1.1 || Math.abs(this.tmpP.y) > 1.1) { this.label.classList.add('hidden'); return; }
    const name = RES[n.type].name;
    if (name !== this.lastName) { this.labelName.textContent = name; this.lastName = name; }
    this.label.classList.remove('hidden');
    this.label.style.transform = `translate(${(this.tmpP.x * 0.5 + 0.5) * window.innerWidth}px, ${(-this.tmpP.y * 0.5 + 0.5) * window.innerHeight}px) translate(-50%, -100%)`;
    this.label.style.opacity = String(Math.min(1, (RANGE - this.dist[0]) / 2));
  }
}
