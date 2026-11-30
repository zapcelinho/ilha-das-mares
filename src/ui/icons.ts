// Item/tool icons rendered with Three.js from the game's own stylized models (no emoji, no image files).
// Every icon is a small 3D "product shot" taken once at load time with a dedicated offscreen renderer.
import * as THREE from 'three';
import { COL, crystalGeo, facet, merge, oreGeo, paint, rockGeo, shellGeo, solid, tf } from '../render/geo';
import { buildArrow, buildBow, buildShield, buildTool, buildTorchModel } from '../entities/toolModels';
import { prop } from '../render/assets';
import { ITEMS, type ItemId, type ToolId } from '../gameplay/items';
import { rng, range } from '../core/math';
import { workbenchGeo } from '../world/workbench';

export type IconId = ItemId | 'mao';
export const ICON_URLS: Partial<Record<IconId, string>> = {};

const mat = (o: THREE.MeshStandardMaterialParameters = {}) => new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.75, ...o });
const glowMat = () => mat({ roughness: 0.25, emissive: 0x47e6dc, emissiveIntensity: 1.1 });
const mesh = (g: THREE.BufferGeometry, m: THREE.Material = mat()) => new THREE.Mesh(g, m);

function logGeo(len: number, r: number, seed: number) {
  const g = facet(new THREE.CylinderGeometry(r, r * 1.05, len, 8, 1), seed, r * 0.06);
  return paint(g, (c, n) => {
    if (Math.abs(n.y) > 0.8) return (Math.hypot(c.x, c.z) < r * 0.45 ? new THREE.Color(0xd99a5e) : new THREE.Color(0xeab676));
    return COL.bark.clone().lerp(COL.barkDark, Math.abs(Math.sin(c.y * 9 + c.x * 5)) * 0.8);
  });
}

function buildModel(id: IconId): THREE.Object3D {
  const g = new THREE.Group();
  switch (id) {
    case 'madeira': {
      const a = mesh(logGeo(1.2, 0.18, 1)); a.rotation.set(0, 0.3, Math.PI / 2);
      const b = mesh(logGeo(1.1, 0.16, 2)); b.rotation.set(0, -0.4, Math.PI / 2); b.position.set(0.05, 0.3, -0.08);
      const c = mesh(logGeo(1.15, 0.15, 3)); c.rotation.set(0, 0.1, Math.PI / 2); c.position.set(-0.05, 0.02, 0.32);
      g.add(a, b, c);
      break;
    }
    case 'pedra': g.add(mesh(rockGeo(5, 0.6, 0.35))); break;
    case 'fibra': {
      const r = rng(7);
      const blades: THREE.BufferGeometry[] = [];
      for (let i = 0; i < 18; i++) {
        const h = range(r, 1.0, 1.35);
        const b = new THREE.ConeGeometry(0.045, h, 3);
        b.translate(0, h / 2, 0);
        b.rotateZ(range(r, -0.28, 0.28)); b.rotateX(range(r, -0.2, 0.2));
        b.translate(range(r, -0.08, 0.08), -0.55, range(r, -0.08, 0.08));
        blades.push(paint(facet(b), (cc) => new THREE.Color(0x9aa84a).lerp(new THREE.Color(0xe8d27a), (cc.y + 0.5) * 0.7)));
      }
      g.add(mesh(merge(blades)));
      const rope = mesh(solid(new THREE.TorusGeometry(0.13, 0.035, 5, 12).rotateX(Math.PI / 2), COL.rope));
      rope.position.y = -0.05;
      g.add(rope);
      g.rotation.z = -0.5;
      break;
    }
    case 'fruta': {
      const cols = [0xd8344a, 0xf2665a, 0xc42a40];
      [[0, 0, 0], [0.26, 0.05, 0.08], [0.1, 0.25, -0.05], [-0.22, 0.04, 0.12]].forEach(([x, y, z], i) => {
        const b = mesh(solid(new THREE.IcosahedronGeometry(0.2, 1), cols[i % 3]), mat({ roughness: 0.35 }));
        b.position.set(x, y, z);
        g.add(b);
        const st = mesh(solid(new THREE.CylinderGeometry(0.012, 0.016, 0.22, 4), 0x5f7a3a));
        st.position.set(x * 0.6, y + 0.24, z * 0.6); st.rotation.z = -x * 1.5;
        g.add(st);
      });
      const leaf = mesh(solid(new THREE.ConeGeometry(0.12, 0.42, 3).scale(1, 1, 0.25), 0x5f9a55));
      leaf.position.set(0.12, 0.48, 0); leaf.rotation.z = -1.0;
      g.add(leaf);
      break;
    }
    case 'concha': {
      const s = mesh(shellGeo(3)); s.scale.setScalar(5); s.rotation.x = 0.9; g.add(s);
      // ribs
      for (let i = -3; i <= 3; i++) {
        const rib = mesh(solid(new THREE.BoxGeometry(0.03, 0.03, 0.62), 0xf4c8b6));
        rib.position.set(i * 0.1, 0.16 - Math.abs(i) * 0.02, 0.14); rib.rotation.set(0.9, i * 0.18, 0);
        g.add(rib);
      }
      break;
    }
    case 'cobre': g.add(mesh(oreGeo(9, new THREE.Color(0x4fbf98), 0.6))); break;
    case 'flor_lume': {
      g.add(mesh(solid(new THREE.CylinderGeometry(0.03, 0.04, 0.9, 5).translate(0, -0.1, 0), 0x3e7a5a)));
      const bulb = mesh(paint(facet(new THREE.IcosahedronGeometry(0.2, 0)).scale(1, 1.4, 1), () => COL.cyan), glowMat());
      bulb.position.y = 0.45; g.add(bulb);
      for (let i = 0; i < 4; i++) {
        const petal = mesh(solid(new THREE.ConeGeometry(0.1, 0.36, 3).scale(1, 1, 0.3), 0x7fe8dc), glowMat());
        petal.position.set(Math.cos(i * 1.57) * 0.16, 0.4, Math.sin(i * 1.57) * 0.16);
        petal.rotation.set(Math.sin(i * 1.57) * 0.9, 0, -Math.cos(i * 1.57) * 0.9);
        g.add(petal);
      }
      const leaf = mesh(solid(new THREE.ConeGeometry(0.12, 0.45, 3).scale(1, 1, 0.25), 0x4f8f6a));
      leaf.position.set(0.15, -0.2, 0); leaf.rotation.z = -1.1; g.add(leaf);
      break;
    }
    case 'fragmento': g.add(mesh(crystalGeo(51, 4, 1.4), glowMat())); break;
    case 'escudo': {
      const sh = buildShield();
      g.add(sh);
      g.rotation.set(0, 0.5, 0);
      break;
    }
    case 'peixe': case 'peixe_assado': {
      const roasted = id === 'peixe_assado';
      const fish = prop('Clownfish', { rigid: true, recolor: roasted ? { Clownfish_Main: 0xc9783e, Clownfish_Light: 0xe8b070, Clownfish_Dark: 0x6a3a20 } : undefined });
      if (fish) {
        fish.rotation.y = -0.4;
        g.add(fish);
        if (roasted) {
          // on a skewer
          const st = mesh(solid(new THREE.CylinderGeometry(0.09, 0.09, 6.2, 5), COL.wood));
          st.rotation.z = Math.PI / 2; st.position.y = -0.2;
          g.add(st);
        }
      } else g.add(mesh(solid(new THREE.IcosahedronGeometry(0.4, 1).scale(1.6, 0.8, 0.5), roasted ? 0xc9783e : 0xf08a3a)));
      g.rotation.z = 0.25;
      break;
    }
    case 'arco': {
      const b = buildBow();
      b.rotation.set(0, 0, 0); b.position.set(0, 0, 0);
      g.add(b);
      // a nocked arrow across the grip reads as "bow" at icon size
      const a = buildArrow(); a.rotation.set(0, Math.PI / 2, 0); a.position.set(-0.32, 0, 0); g.add(a);
      g.rotation.set(0, 0.35, -0.55);
      break;
    }
    case 'flecha': {
      for (let k = 0; k < 3; k++) {
        const a = buildArrow();
        a.rotation.set(-Math.PI / 2 + 0.25, 0, (k - 1) * 0.22);
        a.position.set((k - 1) * 0.06, -0.38, 0);
        g.add(a);
      }
      g.rotation.z = -0.6;
      break;
    }
    case 'couro': {
      // a folded hide: two jittered slabs, warm brown with a lighter edge
      const hide = (seed: number) => paint(facet(new THREE.BoxGeometry(0.9, 0.06, 0.62, 4, 1, 3), seed, 0.04), (c, n) =>
        (n.y > 0.5 ? new THREE.Color(0x9a6238).lerp(new THREE.Color(0xb87a48), Math.abs(Math.sin(c.x * 7 + c.z * 5))) : new THREE.Color(0x6e4228)));
      const a = mesh(hide(3)); const b = mesh(hide(4)); b.position.set(0.05, 0.08, 0.04); b.rotation.set(0.08, 0.3, -0.06);
      const tie = mesh(solid(new THREE.TorusGeometry(0.2, 0.025, 4, 12).rotateY(Math.PI / 2).scale(1, 0.5, 1.5), COL.rope)); tie.position.y = 0.06;
      g.add(a, b, tie);
      g.rotation.set(0.5, 0.3, 0);
      break;
    }
    case 'escama': {
      // a big coral scale: a flattened faceted teardrop, lighter at the rim
      const sc = facet(new THREE.ConeGeometry(0.42, 0.9, 6, 2).scale(1, 1, 0.3), 7, 0.02);
      paint(sc, (c, n) => new THREE.Color(0xc94a3c).lerp(new THREE.Color(0xf3b98a), Math.max(0, c.y + 0.1) * 0.6 + Math.max(0, n.z) * 0.15));
      const a = mesh(sc); a.rotation.set(0.3, 0.2, Math.PI);
      const b = mesh(sc.clone()); b.rotation.set(0.2, -0.5, Math.PI + 0.5); b.position.set(0.32, 0.12, -0.12); b.scale.setScalar(0.75);
      g.add(a, b);
      break;
    }
    case 'seda': {
      const ball = mesh(paint(facet(new THREE.IcosahedronGeometry(0.34, 1)), (_c, n) => new THREE.Color(0xf6f2ea).lerp(new THREE.Color(0xd8d0e8), Math.max(0, -n.y))), mat({ roughness: 0.35 }));
      g.add(ball);
      for (let k = 0; k < 4; k++) {
        const r = mesh(solid(new THREE.TorusGeometry(0.345, 0.012, 3, 24), 0xffffff), mat({ roughness: 0.3 }));
        r.rotation.set(k * 0.8, k * 1.1, 0); g.add(r);
      }
      const thread = mesh(solid(new THREE.CylinderGeometry(0.01, 0.01, 0.5, 4), 0xffffff)); thread.position.set(0.35, -0.3, 0); thread.rotation.z = 0.6; g.add(thread);
      break;
    }
    case 'figo_cacto': {
      // two pink prickly pears on a little green pad
      const pad = mesh(paint(facet(new THREE.SphereGeometry(0.42, 8, 6), 3).scale(1, 1.15, 0.32), (_c, n) => new THREE.Color(0x5f9a5c).lerp(new THREE.Color(0x9cc278), Math.max(0, n.y) * 0.6 + Math.max(0, n.z) * 0.2)));
      pad.position.set(-0.12, -0.12, -0.15); pad.rotation.z = 0.35;
      g.add(pad);
      [[0.12, 0.12, 0.12, 0.3], [-0.2, 0.26, 0.05, -0.25]].forEach(([x, y, z, rz]) => {
        const f = mesh(paint(facet(new THREE.IcosahedronGeometry(0.22, 1), 9).scale(1, 1.3, 1), (_c, n) => new THREE.Color(0xd8506e).lerp(new THREE.Color(0xf7a2a8), Math.max(0, n.y * 0.5 + n.x * 0.3))), mat({ roughness: 0.45 }));
        f.position.set(x, y, z); f.rotation.z = rz;
        g.add(f);
        const top = mesh(solid(new THREE.CylinderGeometry(0.06, 0.08, 0.05, 6), 0xf2d27a)); top.position.set(x - rz * 0.3, y + 0.28, z); top.rotation.z = rz;
        g.add(top);
      });
      break;
    }
    case 'gibao': {
      const leather = (c: number) => mat({ color: c, vertexColors: false });
      const body = new THREE.Mesh(facet(new THREE.CylinderGeometry(0.34, 0.4, 0.75, 8, 1, true), 2, 0.01), leather(0x8a5634));
      body.material.side = THREE.DoubleSide;
      const collar = new THREE.Mesh(new THREE.TorusGeometry(0.2, 0.05, 5, 14).rotateX(Math.PI / 2), leather(0x6e4228)); collar.position.y = 0.38;
      for (const s of [-1, 1]) {
        const sh = new THREE.Mesh(facet(new THREE.SphereGeometry(0.16, 8, 5, 0, Math.PI * 2, 0, Math.PI / 2)), leather(0x9a6238));
        sh.position.set(0.3 * s, 0.3, 0); sh.rotation.z = -0.6 * s; g.add(sh);
      }
      const lace = mesh(solid(new THREE.BoxGeometry(0.03, 0.55, 0.02), 0xf1e6cf)); lace.position.set(0, 0.02, 0.37);
      g.add(body, collar, lace);
      break;
    }
    case 'machado': case 'picareta': case 'porrete': case 'lanca': case 'vara': {
      const t = buildTool(id as ToolId)!;
      t.rotation.set(0, 0, 0); t.position.set(0, 0, 0);
      g.add(t);
      g.rotation.set(0, 0.5, -0.7);
      break;
    }
    case 'tonico': {
      const bottle = prop('Potion3_Filled', { recolor: { Liquid_Green: 0x5ff2e8 }, emissive: { Liquid_Green: [0x47e6dc, 1.1] } });
      if (bottle) { g.add(bottle); break; }
      const glass = new THREE.MeshPhysicalMaterial({ color: 0xdff6f4, roughness: 0.05, transmission: 0.6, transparent: true, opacity: 0.55, thickness: 0.2 });
      const body = new THREE.Mesh(new THREE.SphereGeometry(0.34, 16, 12), glass); body.position.y = -0.1;
      const liquid = mesh(paint(new THREE.SphereGeometry(0.3, 14, 10, 0, Math.PI * 2, Math.PI * 0.38, Math.PI * 0.62), () => COL.cyan), glowMat());
      liquid.position.y = -0.1;
      const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.12, 0.3, 12), glass); neck.position.y = 0.32;
      const cork = mesh(solid(new THREE.CylinderGeometry(0.1, 0.085, 0.14, 8), 0xc98a52)); cork.position.y = 0.52;
      const string = mesh(solid(new THREE.TorusGeometry(0.11, 0.018, 4, 10).rotateX(Math.PI / 2), COL.rope)); string.position.y = 0.4;
      g.add(liquid, body, neck, cork, string);
      break;
    }
    case 'bandagem': {
      const glbRoll = prop('Bandages', { recolor: { White: 0xeadbbd, Red: 0xc8644a } });
      if (glbRoll) { glbRoll.rotation.x = 0.5; g.add(glbRoll); break; }
      const roll = mesh(paint(facet(new THREE.CylinderGeometry(0.3, 0.3, 0.32, 14)), (c, n) => (Math.abs(n.y) > 0.8 ? (Math.hypot(c.x, c.z) < 0.08 ? new THREE.Color(0xb89a6a) : new THREE.Color(0xe6d6b0)) : new THREE.Color(0xeadbbd))));
      roll.rotation.x = Math.PI / 2 - 0.4;
      const tail = mesh(solid(new THREE.BoxGeometry(0.3, 0.02, 0.5), 0xeadbbd)); tail.position.set(0.1, -0.28, 0.25); tail.rotation.y = 0.4;
      g.add(roll, tail);
      break;
    }
    case 'amuleto': {
      g.add(mesh(solid(new THREE.TorusGeometry(0.42, 0.018, 4, 28, Math.PI * 1.25).rotateZ(Math.PI * 1.375), COL.rope)));
      const s = mesh(shellGeo(4)); s.scale.setScalar(2.6); s.position.set(0, -0.45, 0.04); s.rotation.x = -1.1; g.add(s);
      [[-0.2, -0.38], [0.2, -0.38], [-0.33, -0.2], [0.33, -0.2]].forEach(([x, y], i) => {
        const b = mesh(solid(new THREE.IcosahedronGeometry(0.06, 0), i % 2 ? 0xf2665a : 0x5ff2e8));
        b.position.set(x, y, 0.02); g.add(b);
      });
      break;
    }
    case 'lenha': {
      for (let i = 0; i < 4; i++) {
        const l = mesh(logGeo(0.8, 0.09 + (i % 2) * 0.02, 20 + i));
        l.rotation.set(0, 0.2 + i * 0.15, Math.PI / 2);
        l.position.set((i % 2) * 0.1 - 0.05, Math.floor(i / 2) * 0.17, (i % 2) * 0.17 - 0.08);
        g.add(l);
      }
      const tie = mesh(solid(new THREE.TorusGeometry(0.2, 0.025, 4, 12), COL.rope));
      tie.rotation.y = Math.PI / 2; tie.position.set(0, 0.08, 0.05); g.add(tie);
      break;
    }
    case 'tocha': {
      const t = buildTorchModel();
      t.root.rotation.set(0, 0, 0); t.root.position.set(0, -0.3, 0);
      g.add(t.root);
      const fl = mesh(paint(facet(new THREE.ConeGeometry(0.11, 0.32, 6)), (c) => new THREE.Color(0xffd36a).lerp(new THREE.Color(0xff6a2a), c.y + 0.3)), mat({ emissive: 0xff8a2a, emissiveIntensity: 1.6 }));
      fl.position.y = 0.48; g.add(fl);
      g.rotation.z = -0.5;
      break;
    }
    case 'bancada': {
      const b = mesh(workbenchGeo());
      b.position.y = -0.5; b.rotation.y = 0.5;
      g.add(b);
      break;
    }
    case 'fogueira_madeira': case 'fogueira_pedra': {
      if (id === 'fogueira_pedra') for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        const st = mesh(rockGeo(60 + i, 0.17, 0.1)); st.position.set(Math.cos(a) * 0.45, 0, Math.sin(a) * 0.45); g.add(st);
      }
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * Math.PI * 2;
        const l = mesh(logGeo(0.7, 0.05, 30 + i));
        l.position.set(Math.cos(a) * 0.12, 0.25, Math.sin(a) * 0.12);
        l.rotation.set(Math.sin(a) * 0.45, 0, -Math.cos(a) * 0.45);
        g.add(l);
      }
      const fl = mesh(paint(facet(new THREE.ConeGeometry(0.16, 0.45, 6)), (c) => new THREE.Color(0xffd36a).lerp(new THREE.Color(0xff6a2a), c.y + 0.3)), mat({ emissive: 0xff8a2a, emissiveIntensity: 1.6 }));
      fl.position.y = 0.3; g.add(fl);
      g.rotation.x = 0.25;
      break;
    }
    case 'nucleo': {
      g.add(mesh(paint(new THREE.OctahedronGeometry(0.42, 0), () => new THREE.Color(0xf2ecff)), mat({ roughness: 0.2, emissive: 0xb59bff, emissiveIntensity: 1.4 })));
      for (let i = 0; i < 2; i++) {
        const rg = mesh(solid(new THREE.TorusGeometry(0.62 + i * 0.16, 0.03, 5, 32), 0xe8e2f6), mat({ emissive: 0x7fe8ff, emissiveIntensity: 1.2 }));
        rg.rotation.set(1.1 + i * 0.7, i * 0.6, 0); g.add(rg);
      }
      break;
    }
    case 'mao': {
      const skin = new THREE.MeshStandardMaterial({ color: 0xf0b48a, roughness: 0.6 });
      const palm = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.46, 0.16, 2, 2, 1), skin);
      g.add(palm);
      for (let i = 0; i < 4; i++) {
        const len = [0.3, 0.36, 0.34, 0.27][i];
        const f = new THREE.Mesh(new THREE.CapsuleGeometry(0.048, len, 3, 8), skin);
        f.position.set(-0.15 + i * 0.1, 0.23 + len / 2 + 0.02, 0);
        f.rotation.z = (i - 1.5) * -0.08;
        g.add(f);
      }
      const thumb = new THREE.Mesh(new THREE.CapsuleGeometry(0.055, 0.22, 3, 8), skin);
      thumb.position.set(0.26, 0.02, 0.02); thumb.rotation.z = -0.9;
      g.add(thumb);
      const cuff = mesh(solid(new THREE.CylinderGeometry(0.24, 0.24, 0.12, 10), 0xeadbbd)); cuff.position.y = -0.3; cuff.scale.z = 0.6;
      const stripe = mesh(solid(new THREE.CylinderGeometry(0.245, 0.245, 0.04, 10), 0xc8644a)); stripe.position.y = -0.24; stripe.scale.z = 0.6;
      g.add(cuff, stripe);
      g.rotation.set(0.2, -0.35, 0.15);
      break;
    }
  }
  void tf;
  return g;
}

/** Render every icon once (offscreen), store data URLs, and swap ITEMS[].icon for <img> markup. */
export function renderIcons(size = 160) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  let renderer: THREE.WebGLRenderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true, preserveDrawingBuffer: true });
  } catch { return; }
  renderer.setPixelRatio(1);
  renderer.setSize(size, size, false);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.toneMappingExposure = 1.15;
  renderer.setClearColor(0x000000, 0);
  const scene = new THREE.Scene();
  scene.add(new THREE.HemisphereLight(0xfff1e0, 0x8f7fae, 1.4));
  const key = new THREE.DirectionalLight(0xfff0d8, 2.6); key.position.set(2, 3, 3); scene.add(key);
  const rim = new THREE.DirectionalLight(0x9fe6ff, 1.4); rim.position.set(-3, 1.5, -2); scene.add(rim);
  const cam = new THREE.PerspectiveCamera(28, 1, 0.1, 50);
  const ids: IconId[] = [...(Object.keys(ITEMS) as ItemId[]), 'mao'];
  for (const id of ids) {
    const model = buildModel(id);
    const pivot = new THREE.Group();
    pivot.add(model);
    pivot.rotation.set(0.35, -0.6, 0);
    scene.add(pivot);
    pivot.updateMatrixWorld(true);
    // frame by the silhouette the camera actually sees (x/y extent), not the 3D diagonal,
    // so long thin tools fill the icon too
    const box = new THREE.Box3().setFromObject(pivot);
    const center = box.getCenter(new THREE.Vector3());
    const size = box.getSize(new THREE.Vector3());
    pivot.position.sub(center);
    const half = Math.max(size.x, size.y) / 2 * 1.12;
    const dist = half / Math.tan(THREE.MathUtils.degToRad(cam.fov / 2)) + size.z / 2;
    cam.position.set(0, 0, dist);
    cam.lookAt(0, 0, 0);
    renderer.render(scene, cam);
    ICON_URLS[id] = canvas.toDataURL('image/png');
    scene.remove(pivot);
    // imported props share geometry with the live game: only free our own
    pivot.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh && !m.geometry.userData.prop) m.geometry.dispose(); });
  }
  renderer.dispose();
  renderer.forceContextLoss();
  for (const id of Object.keys(ITEMS) as ItemId[]) if (ICON_URLS[id]) ITEMS[id].icon = iconImg(id);
}

export function iconImg(id: IconId, cls = 'ico') {
  const url = ICON_URLS[id];
  return url ? `<img class="${cls}" src="${url}" alt="" draggable="false">` : '';
}
