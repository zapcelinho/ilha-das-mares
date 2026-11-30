import * as THREE from 'three';
import { clamp, damp, lerp, smoothstep } from './core/math';
import { Input } from './core/input';
import { detectQuality, loadSettings, saveSettings, QUALITY, type Settings } from './config/settings';
import { RenderPipeline } from './render/pipeline';
import { Particles } from './render/particles';
import { mergeStaticChildren } from './render/geo';
import { CollisionWorld } from './world/collision';
import { heightAt, surfaceAt, terrainUniforms } from './world/terrain';
import { WorldStream } from './world/worldStream';
import { IsleLife } from './world/isleLife';
import { ContinentLife } from './world/continentLife';
import { contRegionAt } from './world/continents';
import { isleOf } from './world/archipelago';
import { GrassField } from './world/grass';
import { Archery, BOW } from './gameplay/archery';
import { Creature, type CreatureKind } from './entities/creature';
import { Horse, HORSE } from './entities/horse';
import { Manuella } from './entities/manuella';
import { forestMask, scatter } from './world/scatter';
import { Water } from './world/water';
import { Environment } from './world/environment';
import { buildDecor } from './world/decor';
import { buildStructures, type Structures } from './world/structures';
import { MANUELLA, POI, REGIONS, TIDE_POOLS, type V2 } from './world/layout';
import { CYCLES, daysUntilHour, daysUntilLowTide, formatClock, hourOf, moonPhase, moonPhaseName, tideAmplitude, tideLevel, tideName } from './world/cycles';
import { Player, SWIM, type MoveIntent } from './entities/player';
import { Crab } from './entities/crab';
import { Dragon } from './entities/dragon';
import { DragonLair } from './gameplay/dragonLair';
import { glyph } from './ui/glyphs';
import { Npc } from './entities/npc';
import { Fauna } from './entities/fauna';
import { SeaLife } from './entities/seaLife';
import { CameraRig } from './camera/cameraRig';
import { Cinematic, type Shot } from './camera/cinematic';
import { Inventory } from './gameplay/inventory';
import { Progression, xpForLevel } from './gameplay/progression';
import { QuestLog, QUESTS } from './gameplay/quests';
import { ResourceSystem, RES, isTreeType, type ResNode } from './gameplay/resources';
import { FIRE, HOTBAR, ITEMS, RECIPES, TOOLS, type ItemId, type ToolId } from './gameplay/items';

/** "3 h", "1 h 30", "40 min" (game time) */
function fmtHours(h: number) {
  const total = Math.round(h * 60);
  if (total <= 0) return '0 min';
  if (total < 60) return `${total} min`;
  const H = Math.floor(total / 60), M = total % 60;
  return M >= 5 ? `${H} h ${String(M).padStart(2, '0')}` : `${H} h`;
}
import { AudioEngine } from './audio/audio';
import { Hud, type CompassMarker } from './ui/hud';
import { PickHighlight } from './ui/pickHighlight';
import { CharacterStudio } from './ui/studio';
import { ItemWheel } from './ui/itemWheel';
import { assignSlot, defaultWheel, loadWheel, saveWheel, trayCures, type WheelSlot } from './gameplay/loadout';
import { Panels, type PanelTab } from './ui/panels';
import { WorldMap } from './ui/map';
import { DialogBox, type DialogLine } from './ui/dialog';
import { TouchControls, isTouchDevice } from './ui/touch';
import { Minimap } from './ui/minimap';
import { FireSystem, type Fire, type FireKind } from './gameplay/fires';
import { ABILITIES, ABILITY_ORDER, SKILL_TREE, SkillTree, type AbilityId } from './gameplay/skills';
import { buildSanctuary, PILLAR_ORDER, SANCTUARY, type Sanctuary } from './world/sanctuary';
import { LumeOrb, SpellFx } from './render/spellFx';
import { AmbientMotes } from './render/motes';
import { BiomeWeather } from './world/biomeWeather';
import { Explored } from './gameplay/explored';
import { GOD_PLACES, godKit } from './gameplay/godMode';
import { KNOWN_REGIONS, LAKE, RIVER, VOLCANO } from './world/knownWorld';
import { MARK_TYPES, type MapMark, type MapMarker, type MarkType } from './ui/map';

const NAME_KEY = 'ilha-das-mares:nome';
/** the main character is Lucca; "Zap" was the old default name, so a save still holding it becomes Lucca too */
export const DEFAULT_NAME = 'Lucca';
function loadName() {
  try { const n = localStorage.getItem(NAME_KEY); return !n || n === 'Zap' ? DEFAULT_NAME : n; } catch { return DEFAULT_NAME; }
}
import { readSave, writeSave, type SaveData } from './save/save';
import { iconImg, renderIcons } from './ui/icons';
import { fitHeight, hasProp, loadProps, prop } from './render/assets';
import { loadExplorerRig, loadRigModel } from './entities/mixamoBody';
import { buildCampProps } from './world/campProps';
import { Workbenches } from './world/workbench';

type State = 'loading' | 'intro' | 'menu' | 'play' | 'panel' | 'dialog' | 'photo' | 'dead' | 'rest' | 'cutscene';

const $ = (id: string) => document.getElementById(id)!;
const _underCol = new THREE.Color();
type Enemy = Crab | Creature | Dragon;
/** enemy states that mean "fighting the player" (shown in the enemy card) */
const FOE_FIGHT_STATES = new Set<string>(['chase', 'windup', 'strike', 'recover', 'stunned', 'hurt']);
const START_DAYS = 3 + 14 / 24; // day 3, 14:00 — the full moon arrives tomorrow night

export class Game {
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(60, innerWidth / innerHeight, 0.1, 6000);
  readonly canvas = $('game') as HTMLCanvasElement;
  readonly pipeline: RenderPipeline;
  readonly input: Input;
  settings: Settings;
  readonly collision = new CollisionWorld();
  water!: Water;
  env!: Environment;
  resources!: ResourceSystem;
  structures!: Structures;
  particles = new Particles(700);
  player!: Player;
  npc!: Npc;
  /** every hostile: crabs, the bosses and the wild creatures (same combat surface) */
  crabs: Enemy[] = [];
  guardian!: Crab;
  /** the cave dragon (west of the woods) and its cave */
  lair!: DragonLair;
  fauna = new Fauna();
  seaLife: SeaLife | null = null;
  camRig!: CameraRig;
  readonly audio = new AudioEngine();
  readonly hud = new Hud();
  readonly panels: Panels;
  readonly map = new WorldMap();
  readonly minimap = new Minimap(this.map);
  /** player-placed map marks (saved) */
  marks: MapMark[] = [];
  /** mana: the energy of the sky fragments, spent by spells */
  mana = 50; maxMana = 50;
  fires!: FireSystem;
  benches!: Workbenches;
  readonly skills = new SkillTree();
  sanct!: Sanctuary;
  sentinel!: Crab;
  private spellFx = new SpellFx();
  private lume = new LumeOrb();
  private wheel = new ItemWheel(document.getElementById('hud')!);
  /** the item wheel's 8 spaces, filled by the player in the inventory (Tab) */
  wheelSlots: WheelSlot[] = defaultWheel();
  private lumeLeft = 0;
  private playerLight = new THREE.PointLight(0xffc27a, 0, 18, 1.5);
  private cooldowns: Record<AbilityId, number> = { lume: 0, cura: 0, pulso: 0, giro: 0, arremesso: 0 };
  private healLeft = 0;
  /** game hours left on the lit torch */
  torchHours = 0;
  private lastDays = -1;
  private pillarSeq: string[] = [];
  private motes!: AmbientMotes;
  private biomeWx!: BiomeWeather;
  get inSky() { return this.player.pos.y > SANCTUARY.y - 25 && Math.hypot(this.player.pos.x - SANCTUARY.x, this.player.pos.z - SANCTUARY.z) < 60; }
  playerName = loadName();
  readonly dialog = new DialogBox();
  readonly inv = new Inventory();
  readonly prog = new Progression();
  readonly quests = new QuestLog();
  flags = new Set<string>();
  discovered = new Set<string>();
  /** where the player has been: the big map hides the rest under clouds */
  readonly explored = new Explored();
  state: State = 'loading';
  days = START_DAYS;
  time = 0;
  playTime = 0;
  private cinematic: Cinematic | null = null;
  private menuOrbit = 0;
  private currentRegion = '';
  private lastSave = 0;
  private hitStop = 0;
  private pendingPick: { node: ResNode } | null = null;
  private gatherTarget: ResNode | null = null;
  private restTarget = 0;
  private fps = { frames: 0, acc: 0, value: 0, ms: 0 };
  private photoCam = { pos: new THREE.Vector3(), yaw: 0, pitch: 0 };
  photoClamp = true;
  private doorAnim = -1;
  private beam: THREE.Mesh | null = null;
  private socketCrystals: THREE.Object3D[] = [];
  private combatTimer = 0;
  private lastFrame = performance.now();
  pond: THREE.Mesh | null = null;
  private pools: { mesh: THREE.Mesh; level: number }[] = [];
  grass!: GrassField;
  readonly world = new WorldStream();
  isleLife!: IsleLife;
  /** trees, rocks and plants of the continents near the player */
  contLife!: ContinentLife;
  readonly archery = new Archery();
  manuella!: Manuella;
  horse!: Horse;
  private hoofPhase = 0;
  private hudTick = 0;
  private decorGlow!: THREE.MeshStandardMaterial;
  private underwater = 0;
  readonly touch: TouchControls;

  constructor() {
    this.pipeline = new RenderPipeline(this.canvas, this.scene, this.camera);
    this.input = new Input(this.canvas);
    this.touch = new TouchControls(this.input);
    this.settings = loadSettings(isTouchDevice() ? 'economico' : detectQuality(this.pipeline.gl));
    this.pipeline.onStruggle = () => this.lowerQuality();
    this.panels = new Panels({
      inv: this.inv, prog: this.prog, settings: this.settings,
      craft: (i) => this.craft(i), use: (id) => this.useItem(id),
      loadout: () => ({ equipped: this.player.equipped, wheel: this.wheelSlots }),
      setWheelSlot: (i, slot) => { this.wheelSlots = assignSlot(this.wheelSlots, i, slot); this.hud.curesUpdate(trayCures(this.wheelSlots), (id) => this.inv.count(id)); this.save(false); },
      owns: (t) => this.owns(t),
      bench: () => { const b = this.benches.nearest(this.player.pos); return b ? { portable: b.portable } : null; },
      pickUpBench: () => this.pickUpBench(),
      attachBody: (c) => this.attachBody(c),
      drawMap: (c, sharp) => this.drawMap(c, sharp), worldMap: this.map, applySettings: () => this.applySettings(),
      resume: () => this.closePanel(), save: () => this.save(true), toMenu: () => this.toMenu(),
      photo: () => { this.closePanel(); this.enterPhoto(); }, fullscreen: () => this.toggleFullscreen(),
      uiClick: () => this.audio.uiClick(), stats: () => this.statsLine(), gpu: gpuName(this.pipeline.gl),
      marks: () => this.marks,
      addMark: (x, z, type, label) => this.addMark(x, z, type, label),
      removeMark: (id) => { this.marks = this.marks.filter((m) => m.id !== id); this.save(false); },
      playerPos: () => [this.player.pos.x, this.player.pos.z],
      playerName: () => this.playerName,
      setPlayerName: (n) => this.setPlayerName(n),
      skills: this.skills,
      fragments: () => this.inv.count('fragmento'),
      learn: (id) => this.learnSkill(id),
      resetSkills: () => this.resetSkills(),
      resetBlocker: () => this.resetBlocker(),
      god: {
        giveAll: () => this.godGiveAll(),
        revealMap: () => this.godRevealMap(),
        levelUp: () => { for (let i = 0; i < 5; i++) { this.prog.xp = 0; this.prog.level++; } this.prog.onLevelUp(this.prog.level); this.save(false); },
        heal: () => { this.godHeal(); this.audio.uiClick(); this.hud.toast('Vida, energia e mana cheias.', 2); },
        teleport: (x, z) => this.godTeleport(x, z),
        setHour: (h) => { this.days = Math.floor(this.days) + h / 24; },
      },
    });
    this.hud.onAbility = (code) => { this.input.virtualKey(code, true); setTimeout(() => this.input.virtualKey(code, false), 60); };
    this.hud.setName(this.playerName);
  }

  // ======================= boot =======================
  async boot(progress: (p: number, msg: string) => void) {
    const tick = () => new Promise((r) => setTimeout(r, 0));
    progress(0.04, 'Separando as ferramentas…');
    await Promise.all([loadProps((f) => progress(0.04 + f * 0.04, 'Separando as ferramentas…')), loadExplorerRig(), loadRigModel('manuella')]);
    progress(0.08, 'Erguendo a ilha do mar…');
    await tick();
    // the world streams in around the player; at boot, around the starting beach
    this.world.terrain.prime(POI.playerStart[0], POI.playerStart[1]);
    this.scene.add(this.world.terrain.group);
    progress(0.25, 'Enchendo o oceano…');
    await tick();
    this.world.prime(POI.playerStart[0], POI.playerStart[1]);
    this.water = new Water(this.world.coarse, this.world.fine, 1);
    this.grass = new GrassField(this.world.fine);
    this.scene.add(this.grass.mesh, this.archery.group);
    this.scene.add(this.water.group);
    this.env = new Environment(this.scene, this.water);
    progress(0.4, 'Plantando o bosque…');
    await tick();
    const q = QUALITY[this.settings.quality];
    this.resources = new ResourceSystem(this.collision, q.vegetationDensity);
    this.scene.add(this.resources.group);
    this.pick = new PickHighlight(this.hud.root);
    this.scene.add(this.pick.group);
    this.isleLife = new IsleLife(this.resources);
    this.contLife = new ContinentLife(this.resources);
    const decor = buildDecor(this.collision, q.vegetationDensity);
    this.decorGlow = decor.glowMat;
    this.scene.add(decor.group);
    // static scenery: compute matrices once, skip per-frame updates
    for (const grp of [decor.group, this.resources.group]) grp.traverse((o) => { o.updateMatrix(); o.matrixAutoUpdate = false; });
    progress(0.6, 'Assentando pedras antigas…');
    await tick();
    this.structures = buildStructures(this.collision);
    this.scene.add(this.structures.group);
    {
      const s = this.structures;
      const keep = new Set<THREE.Object3D>([s.door.slabL, s.door.slabR, s.door.symbol, s.door.inner, ...s.door.sockets, ...s.campfire.flames, s.campfire.ember, s.lantern.glass]);
      if (s.waterfall) keep.add(s.waterfall.mesh);
      mergeStaticChildren(s.group, keep);
      // fires: the camp's stone ring gets the animated flame; its old cone flames retire
      s.campfire.flames.forEach((f) => (f.visible = false));
      this.fires = new FireSystem(this.collision, this.settings.quality === 'economico' ? 1 : 2);
      this.fires.addMain(s.campfire.pos, s.campfire.light, s.campfire.ember.material as THREE.MeshBasicMaterial, 16);
      // crafting happens at workbenches: the camp's one beside the fire, plus the portable ones the player sets down
      this.benches = new Workbenches(this.collision);
      this.benches.addCamp();
      this.scene.add(this.benches.group);
      this.scene.add(this.fires.group);
      this.buildChestModels();
      const campProps = buildCampProps(this.collision);
      if (campProps) this.scene.add(campProps);
      // Chapter II: the sanctuary in the sky (shown once the door opens)
      this.sanct = buildSanctuary(this.collision);
      this.sanct.group.visible = false;
      this.scene.add(this.sanct.group);
      this.scene.add(this.spellFx.group, this.lume.group, this.playerLight);
      this.motes = new AmbientMotes(this.settings.quality === 'economico' ? 160 : 420);
      this.scene.add(this.motes.points);
      this.biomeWx = new BiomeWeather(this.settings.quality === 'economico');
      this.scene.add(this.biomeWx.group);
    }
    this.pond = this.water.addPond(POI.pond[0], POI.pond[1], 15, this.structures.pondLevel);
    for (const [x, z, r] of TIDE_POOLS) {
      let rim = Infinity;
      for (let k = 0; k < 16; k++) rim = Math.min(rim, heightAt(x + Math.cos(k / 16 * 6.283) * r, z + Math.sin(k / 16 * 6.283) * r));
      const level = rim - 0.06;
      this.pools.push({ mesh: this.water.addPond(x, z, r * 1.08, level), level });
    }
    progress(0.72, 'Acordando os habitantes…');
    await tick();
    renderIcons();
    this.scene.add(this.particles.mesh, this.fauna.group);
    this.seaLife = new SeaLife();
    this.scene.add(this.seaLife.group);
    this.player = new Player(this.collision);
    // HUD face: drawn from the studio (its own copy of the explorer and its own light), never from the dark world
    this.studio = new CharacterStudio(this.pipeline.renderer);
    this.studio.attachFace(document.getElementById('pc-face') as HTMLCanvasElement);
    this.scene.add(this.player.object);
    this.npc = new Npc(this.collision);
    this.npc.addTo(this.scene);
    this.manuella = new Manuella(this.collision);
    this.scene.add(this.manuella.object, this.manuella.corral);
    this.horse = new Horse(this.collision);
    this.horse.place(this.manuella.horseHome.x, this.manuella.horseHome.z, Math.PI);
    this.horse.home.copy(this.horse.pos);
    this.scene.add(this.horse.object);
    this.spawnCrabs();
    this.camRig = new CameraRig(this.camera, this.collision);
    this.wheel.onTap = (slot) => { this.wheel.close(); this.fHeld = -1; if (slot) this.applyWheel(slot); };
    this.wirePlayer();
    this.inv.onChange = (id, d) => { if (d > 0) this.hud.pickup(id, d); this.hud.hotbarUpdate(this.player.equipped, (t) => this.owns(t)); };
    this.prog.onLevelUp = (lvl) => {
      this.audio.levelUp();
      this.hud.toast(`Nível de sobrevivência <b>${lvl}</b> — vida e energia aumentaram<br><small>+1 ponto de habilidade · abra a árvore com <span class="kbd">J</span></small>`, 4.5, true);
      this.applySkills();
      this.player.hp = this.player.maxHp;
    };
    this.prog.onSkillUp = (s, lvl) => this.hud.message(`<b style="color:#9fe6e0">▲</b> ${s[0].toUpperCase() + s.slice(1)} chegou ao nível ${lvl}`);
    this.quests.onAdvance = (done, next) => {
      this.prog.gain('exploracao', done.xp);
      this.audio.quest();
      this.hud.toast(`✦ ${done.title} — concluído`, 3.2, true);
      this.hud.setQuest(next.title, next.detail(this.questCtx()));
      this.save(false);
    };
    progress(0.86, 'Compilando a luz do entardecer…');
    await tick();
    this.applySettings();
    this.player.teleport(POI.playerStart[0], POI.playerStart[1], Math.PI * 0.85);
    // warm-up render so shaders compile before the reveal
    this.env.update(this.days, 0.016, 0, this.player.pos, this.camera, this.pipeline.renderer);
    this.camera.position.set(260, 60, 340);
    this.camera.lookAt(0, 10, 0);
    this.pipeline.renderer.compile(this.scene, this.camera);
    this.pipeline.render();
    progress(1, 'Pronto.');
    window.addEventListener('resize', () => this.pipeline.resize(true));
    this.bindUi();
    requestAnimationFrame(this.loop);
  }

  private spawnCrabs() {
    const cands: V2[] = [[-12, 128], [38, 114], [66, 84], [92, 72], [86, 18], [118, -56], [150, -84], [-84, 122], [20, 126], [136, 44], [104, 8]];
    let seed = 10;
    for (const [x, z] of cands) {
      const h = heightAt(x, z);
      if (h < -1.3 || h > 3.2) continue;
      const c = new Crab(new THREE.Vector3(x, h, z), false, seed++);
      this.crabs.push(c);
    }
    this.guardian = new Crab(new THREE.Vector3(POI.plaza[0] + 2, heightAt(POI.plaza[0] + 2, POI.plaza[1]), POI.plaza[1]), true, 99);
    this.guardian.aggroRange = 13;
    this.crabs.push(this.guardian);
    // Chapter II boss: a crystal-shelled construct guarding the sky core
    const S = SANCTUARY;
    this.sentinel = new Crab(new THREE.Vector3(S.x + 6, S.y, S.z - 2), true, 777);
    this.sentinel.maxHp = this.sentinel.hp = 260;
    this.sentinel.aggroRange = 16;
    this.sentinel.object.scale.setScalar(1.85);
    this.sentinel.object.traverse((o) => {
      const m = o as THREE.Mesh;
      if (!m.isMesh) return;
      const src = m.material as THREE.MeshStandardMaterial;
      if (!src.isMeshStandardMaterial || src.emissiveIntensity > 1) return;
      const c = src.clone();
      c.color = (c.color ?? new THREE.Color(1, 1, 1)).clone().lerp(new THREE.Color(0xb8a8ff), 0.55);
      c.emissive = new THREE.Color(0x5b3fd0); c.emissiveIntensity = 0.35;
      m.material = c;
    });
    this.sentinel.object.visible = false;
    this.crabs.push(this.sentinel);
    for (const c of this.crabs) {
      this.scene.add(c.object);
      (c as Crab).onAttack = (cr) => this.crabAttack(cr);
      (c as Crab).onAlert = () => { this.audio.crabAlert(); this.combatTimer = 6; };
      (c as Crab).onDeath = (cr) => this.crabDied(cr);
    }
    this.spawnCreatures();
    this.spawnDragon();
  }

  private spawnDragon() {
    const a = this.audio;
    this.lair = new DragonLair(this.scene, this.collision, {
      roar: (k) => a.dragonRoar(k), fire: () => a.dragonFire(), inhale: () => a.dragonInhale(), snore: () => a.dragonSnore(), bite: () => a.dragonBite(),
    });
    const d = this.lair.dragon;
    d.onAttack = (c) => this.crabAttack(c);
    d.onAlert = () => { this.combatTimer = 6; this.hud.message('O dragão acordou!'); };
    d.onDeath = (c) => this.crabDied(c);
    d.onFire = () => this.dragonFlames();
    d.onShake = (v) => { if (this.settings.cameraShake) this.camRig.addShake(v); };
    this.crabs.push(d);
  }

  /** the player stands in the dragon's fire (one tick of damage) */
  private dragonFlames() {
    const p = this.player, d = this.lair.dragon;
    if (p.dead) return;
    const head = p.pos.clone().add(new THREE.Vector3(0, 1.6, 0));
    if (p.invuln > 0 && p.action === 'roll') { this.hud.damageNumber(head, this.camera, 'Esquiva!', 'weak'); return; }
    if (p.mounted) this.dismount(true);
    const dx = d.mouthPos.x - p.pos.x, dz = d.mouthPos.z - p.pos.z;
    const facing = (dx * p.forward.x + dz * p.forward.z) / (Math.hypot(dx, dz) || 1) > 0.3;
    const taken = (this.skills.has('casca') ? 0.85 : 1) * (this.inv.has('gibao') ? 0.8 : 1);
    if (p.blocking && facing) {
      const shield = this.inv.has('escudo');
      p.useStamina(shield ? 4 : 7);
      const dmg = Math.round(7 * (shield ? 0.25 : 0.55) * taken);
      if (p.damage(dmg)) this.hud.damageNumber(head, this.camera, `-${dmg}`, 'weak');
      this.audio.block();
    } else {
      const dmg = Math.round(7 * taken);
      if (p.damage(dmg)) {
        this.audio.hurt();
        this.hud.damageNumber(head, this.camera, `-${dmg}`);
        if (this.settings.cameraShake) this.camRig.addShake(0.15);
      }
    }
    this.particles.burst(head, 3, 0xff8a3a, { speed: 1.5, up: 2, size: 0.07, gravity: -1, life: 0.6 });
    if (p.dead) this.onDeath();
  }

  /** wolves in the woods, spiders around the cliff, snakes in the tall grass — none near the camp */
  private spawnCreatures() {
    const safe = [{ p: POI.camp, r: 48 }, { p: MANUELLA.corral, r: 22 }];
    const add = (kind: CreatureKind, spots: { x: number; z: number; y: number }[], perSpot = 1) => {
      for (const s of spots) for (let k = 0; k < perSpot; k++) {
        const c = new Creature(kind, new THREE.Vector3(s.x + k * 1.6, s.y, s.z + k * 1.2));
        c.onAttack = (cr) => this.crabAttack(cr);
        c.onAlert = () => { this.audio.crabAlert(); this.combatTimer = 6; };
        c.onDeath = (cr) => this.crabDied(cr);
        this.scene.add(c.object);
        this.crabs.push(c);
      }
    };
    add('lobo', scatter({ count: 4, seed: 4401, minH: 3, maxH: 30, minNormalY: 0.85, area: { center: POI.forest, radius: 70 }, mask: (x, z) => forestMask(x, z), minSpacing: 30, keepOut: safe }), 2);
    add('aranha', scatter({ count: 5, seed: 4402, minH: 4, maxH: 30, minNormalY: 0.7, area: { center: POI.cliff, radius: 55 }, minSpacing: 14, keepOut: safe }));
    add('cobra', scatter({ count: 6, seed: 4403, minH: 2.8, maxH: 8, minNormalY: 0.85, minSpacing: 18, keepOut: safe }));
  }

  private wirePlayer() {
    const p = this.player;
    p.onStep = (s) => {
      const surf = p.swimming || p.wading > 0.1 ? 'water' : this.surfaceUnderPlayer();
      this.audio.step(surf, s);
      if (surf === 'sand' || surf === 'path') this.particles.burst(p.pos.clone().add(new THREE.Vector3(0, 0.05, 0)), 2, 0xe8cfa6, { speed: 0.8, up: 1.2, size: 0.05, life: 0.5, gravity: 6 });
      // water splashes: few, soft blue-white and short, so they read as water and not as sparkles under a light
      if (surf === 'snow') this.particles.burst(p.pos.clone().add(new THREE.Vector3(0, 0.05, 0)), 3, 0xf2f2fa, { speed: 0.7, up: 1.0, size: 0.06, life: 0.6, gravity: 4 });
      if (surf === 'water') this.particles.burst(new THREE.Vector3(p.pos.x, this.env.waterLevel + 0.05, p.pos.z), 3, 0xa9d6dc, { speed: 1.2, up: 1.8, size: 0.05, life: 0.4 });
    };
    p.onLand = (v) => { this.audio.land(); if (v > 9) this.camRig.addShake(0.3); };
    p.onSplash = () => { this.audio.splash(); this.particles.burst(new THREE.Vector3(p.pos.x, this.env.waterLevel, p.pos.z), 14, 0xe8fbff, { speed: 2.5, up: 4, size: 0.08 }); };
    p.onExhausted = () => this.hud.toast('Sem energia para nadar! Pare de se mexer para recuperar e voltar à superfície.', 3.5);
    p.onBowTired = () => { this.audio.denied(); this.hud.message('Os braços cansaram: o arco abaixou. Descanse um pouco.'); };
    p.onStrike = (kind) => this.onStrike(kind);
  }

  // ======================= UI wiring =======================
  private bindUi() {
    $('btn-new').addEventListener('click', () => { this.audio.uiClick(); this.newGame(); });
    $('btn-continue').addEventListener('click', () => { this.audio.uiClick(); this.continueGame(); });
    $('btn-menu-settings').addEventListener('click', () => { this.audio.uiClick(); this.openPanel('config'); });
    $('btn-menu-help').addEventListener('click', () => { this.audio.uiClick(); this.openPanel('controles'); });
    $('btn-skip').addEventListener('click', () => this.cinematic?.skip());
    $('btn-revive').addEventListener('click', () => this.revive());
    $('panel-close').addEventListener('click', () => { this.audio.uiClick(); this.closeAnyPanel(); });
    // the minimap opens the full map
    $('minimap').addEventListener('click', (e) => { e.stopPropagation(); if (this.state === 'play') { this.audio.uiClick(); this.openPanel('mapa'); } });
    // clicking the dimmed backdrop outside the panel also closes it
    $('panel').addEventListener('click', (e) => { if (e.target === $('panel')) this.closeAnyPanel(); });
    document.querySelectorAll('.btn').forEach((b) => b.addEventListener('mouseenter', () => this.audio.uiHover()));
    this.canvas.addEventListener('click', () => { if (this.state === 'play' || this.state === 'photo') this.input.requestLock(); });
    document.addEventListener('pointerlockchange', () => {
      // losing pointer lock while playing = the pause menu (Esc in browsers, or leaving the window); the game goes on
      // a late lock (asked for just before a menu opened) must not hide the cursor over the menu
      if (document.pointerLockElement && (this.state === 'panel' || this.state === 'menu' || this.state === 'dead')) { this.releaseMouse(); return; }
      if (!document.pointerLockElement && !this.ignoreUnlock) {
        if (this.state === 'play') this.openPanel('pausa');
        else if (this.state === 'dialog') this.escapeDialog();
      }
      this.ignoreUnlock = false;
    });
    // minimized / another tab: the browser stops drawing, but the island's clock keeps running (online-style)
    let hiddenAt = 0;
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) { hiddenAt = performance.now(); return; }
      if (hiddenAt) this.catchUp((performance.now() - hiddenAt) / 1000);
      hiddenAt = 0;
    });
    $('photo-shot').addEventListener('click', () => this.takePhoto());
    $('photo-exit').addEventListener('click', () => this.exitPhoto());
    const hour = $('photo-hour') as HTMLInputElement;
    hour.addEventListener('input', () => { this.days = Math.floor(this.days) + Number(hour.value) / 24; });
    ($('photo-fov') as HTMLInputElement).addEventListener('input', (e) => { this.camera.fov = Number((e.target as HTMLInputElement).value); this.camera.updateProjectionMatrix(); });
    ($('photo-vig') as HTMLInputElement).addEventListener('input', () => { /* handled in grade */ });
    const save = readSave();
    if (save) {
      $('btn-continue').classList.remove('hidden');
      $('btn-new').classList.remove('primary');
      const d = new Date(save.savedAt);
      $('menu-save-info').textContent = `Último salvamento: ${d.toLocaleDateString('pt-BR')} ${d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })} · Dia ${Math.floor(save.days)}`;
    }
  }
  private ignoreUnlock = false;
  /** the player is in the world (playing, talking or with a menu open): monsters keep hunting, like an online game */
  private get worldLive() { return this.state === 'play' || this.state === 'panel' || this.state === 'dialog'; }
  /** show the cursor (menus, death screen) without the unlock being read as "Esc → pause" */
  /** time spent with the game hidden: the day, the tides, fires and respawns move on by that much */
  catchUp(seconds: number) {
    if (seconds < 1 || !(this.state === 'play' || this.state === 'panel' || this.state === 'dialog' || this.state === 'rest')) return;
    this.time += seconds;
    this.playTime += seconds;
    if (this.state !== 'rest') this.days += (seconds / CYCLES.dayLengthSec) * this.settings.timeSpeed;
  }
  private releaseMouse() {
    if (!document.pointerLockElement) return;
    this.ignoreUnlock = true;
    this.input.exitLock();
  }

  // ======================= flow =======================
  /** Called after the user's first click (audio unlock). */
  async enter() {
    await this.audio.start().catch(() => {});
    this.applyAudio();
    this.playIntro();
  }

  private captionEl = $('caption');
  private setCaption = (text: string | null, title = false) => {
    if (!text) { this.captionEl.classList.remove('show'); return; }
    this.captionEl.className = 'caption' + (title ? ' title' : '');
    this.captionEl.innerHTML = text;
    void this.captionEl.offsetWidth;
    this.captionEl.classList.add('show');
  };

  playIntro() {
    this.state = 'intro';
    this.env.fogScale = 0.55;
    this.days = 3 + 17.1 / 24;
    this.audio.musicIntensity = 1.3;
    $('letterbox').classList.add('on');
    $('btn-skip').classList.remove('hidden');
    const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
    const ph = this.player.pos;
    const shots: Shot[] = [
      { dur: 8, from: V(300, 70, 380), to: V(185, 38, 245), lookFrom: V(0, 18, 0), lookTo: V(40, 6, 20), fovFrom: 50, fovTo: 55, caption: 'Dizem que a magia caiu do céu…', captionAt: 1.2, captionFor: 5.5 },
      { dur: 8, from: V(70, 7, 96), to: V(112, 4.5, 50), lookFrom: V(110, 1, 30), lookTo: V(136, 3, 22), fovFrom: 55, fovTo: 50, caption: '…e que o mar guarda o que a lua esconde.', captionAt: 1, captionFor: 5.5 },
      { dur: 7, from: V(78, 24, -12), to: V(52, 40, -46), lookFrom: V(14, 34, -70), lookTo: V(8, 42, -76), fovFrom: 55, fovTo: 50 },
      { dur: 9, from: V(-18, 22, 132), to: V(ph.x + 3.5, ph.y + 2.1, ph.z + 5.5), lookFrom: V(-50, 4, 100), lookTo: V(ph.x, ph.y + 1.3, ph.z), fovFrom: 55, fovTo: 45, caption: 'Zap Adventures<small>A Ilha das Marés</small>', captionAt: 3.5, captionFor: 5.2, title: true },
    ];
    this.cinematic = new Cinematic(shots, this.camera, this.setCaption);
  }

  private showMenu() {
    this.env.fogScale = 0.8;
    this.state = 'menu';
    this.cinematic = null;
    $('letterbox').classList.remove('on');
    $('btn-skip').classList.add('hidden');
    this.setCaption(null);
    $('menu').classList.remove('hidden');
    this.hud.show(false);
    this.audio.musicIntensity = 1.1;
    this.camera.fov = 50; this.camera.updateProjectionMatrix();
  }

  newGame() {
    $('menu').classList.add('hidden');
    this.days = START_DAYS;
    this.playTime = 0;
    this.flags.clear();
    this.discovered.clear();
    this.explored.reset();
    this.marks = [];
    this.wheelSlots = defaultWheel();
    this.benches.load(undefined);
    this.skills.load(undefined);
    this.fires.load(undefined, 16);
    this.torchHours = 0; this.player.setTorch(false);
    this.lumeLeft = 0; this.healLeft = 0; this.pillarSeq = []; this.crouchOn = false;
    this.inv.load({});
    this.prog.load({ level: 1, xp: 0, skills: { lenhador: { level: 1, xp: 0 }, mineracao: { level: 1, xp: 0 }, coleta: { level: 1, xp: 0 }, combate: { level: 1, xp: 0 }, exploracao: { level: 1, xp: 0 } } });
    this.quests.index = 0;
    this.player.mounted = false;
    this.horse.mode = 'free';
    this.horse.place(this.manuella.horseHome.x, this.manuella.horseHome.z, Math.PI);
    this.horse.home.copy(this.horse.pos);
    this.player.teleport(POI.playerStart[0], POI.playerStart[1], Math.PI * 0.85);
    this.player.hp = this.player.maxHp = this.prog.maxHp;
    this.player.maxStamina = this.prog.maxStamina; this.player.stamina = this.player.maxStamina;
    this.player.equip('mao');
    this.applySkills();
    this.mana = this.maxMana;
    this.resetSky();
    this.startPlay();
    this.hud.toast(this.touch.enabled
      ? `Analógico à esquerda para andar · arraste o dedo para girar a câmera · ${glyph('mao')} interage`
      : 'Clique na tela para controlar a câmera · <span class="kbd">Tab</span> inventário · <span class="kbd">Esc</span> menu', 6);
    this.save(false);
  }

  continueGame() {
    const s = readSave();
    if (!s) return this.newGame();
    $('menu').classList.add('hidden');
    this.loadFrom(s);
    this.startPlay();
    this.hud.toast('Jornada retomada.', 2.5);
  }

  private startPlay() {
    this.env.fogScale = QUALITY[this.settings.quality].drawDistance;
    this.state = 'play';
    this.audio.musicIntensity = 0.85;
    this.camera.fov = this.settings.fov; this.camera.updateProjectionMatrix();
    this.camRig.yaw = this.player.yaw + Math.PI;
    this.camRig.pitch = 0.25;
    this.camRig.snap(this.player.pos);
    this.hud.show(true);
    this.hud.hidden = this.settings.hudHidden;
    this.hud.hotbarUpdate(this.player.equipped, (t) => this.owns(t));
    this.hud.setQuest(this.quests.current.title, this.quests.current.detail(this.questCtx()));
    this.applyDoorState();
    this.input.requestLock();
  }

  private toMenu() {
    this.save(false);
    this.closePanel(false);
    this.hud.show(false);
    this.releaseMouse();
    this.days = 3 + 17.1 / 24;
    this.showMenu();
    $('btn-continue').classList.remove('hidden');
    $('btn-new').classList.remove('primary');
  }

  openPanel(tab: PanelTab) {
    if (this.state === 'play') this.releaseMouse();
    const from = this.state;
    this.panelReturn = from === 'menu' ? 'menu' : 'play';
    if (from !== 'menu') this.state = 'panel';
    this.panelOpenedAt = this.time;
    this.panels.show(tab);
    this.audio.uiOpen();
  }
  private panelReturn: 'menu' | 'play' = 'play';
  /** Esc during a conversation: it ends and the pause menu opens (with the mouse free) */
  private escapeDialog() {
    if (this.state !== 'dialog') return;
    this.state = 'play';
    this.openPanel('pausa');
    this.dialog.close(); // its onEnd sees the panel and doesn't grab the mouse again
  }
  private panelOpenedAt = -1;
  /** Close whatever panel is open, from the title menu or from play. */
  closeAnyPanel() {
    if (!this.panels.open) return;
    if (this.state === 'panel') this.closePanel();
    else this.panels.close();
  }
  closePanel(lock = true) {
    this.panels.close();
    if (this.panelReturn === 'menu') return;
    this.state = 'play';
    if (lock) this.input.requestLock();
  }

  // ======================= items / crafting =======================
  owns(t: ToolId) { return t === 'mao' || this.inv.has(t as ItemId); }
  amuletBonus() { return this.inv.has('amuleto') ? 25 : 0; }
  craft(i: number) {
    const r = RECIPES[i];
    if (!this.benches.nearest(this.player.pos)) { this.audio.denied(); this.hud.toast('Para fabricar, chegue perto de uma bancada.', 2.4); return; }
    if (this.inv.craft(r)) {
      this.audio.craft();
      this.prog.gain('coleta', 8);
      this.hud.toast(`${ITEMS[r.out].icon} ${ITEMS[r.out].name} fabricado!`, 2.2);
      if (ITEMS[r.out].kind === 'ferramenta') this.player.equip(r.out as ToolId);
      if (r.out === 'amuleto') { this.player.maxHp = this.prog.maxHp + 25; this.player.hp += 25; }
      this.hud.hotbarUpdate(this.player.equipped, (t) => this.owns(t));
    }
  }
  useItem(id: ItemId) {
    const def = ITEMS[id];
    if (id === 'tocha') { this.toggleTorch(); return; }
    if (id === 'lenha') {
      const f = this.fires.nearest(this.player.pos, 4);
      if (f) this.feedFire(f); else this.hud.toast('Chegue perto de uma fogueira para pôr lenha.', 2.2);
      return;
    }
    if (id === 'fogueira_madeira' || id === 'fogueira_pedra') { this.placeFire(id === 'fogueira_pedra' ? 'pedra' : 'madeira'); return; }
    if (id === 'bancada') { this.placeBench(); return; }
    if (def.kind !== 'consumivel' || !def.heal) return;
    if (this.player.hp >= this.player.maxHp) { this.hud.toast('Você já está com a vida cheia.', 1.6); return; }
    if (this.inv.remove(id)) {
      this.player.hp = Math.min(this.player.maxHp, this.player.hp + def.heal);
      this.audio.eat();
      this.hud.message(`${def.icon} +${def.heal} de vida`);
    }
  }

  // ======================= workbenches =======================
  /** sets the portable bench down in front of Lucca, facing him */
  private placeBench() {
    if (this.inSky) { this.hud.toast('Aqui em cima não dá para montar a bancada.', 2.4); return; }
    const p = this.player;
    const x = p.pos.x + p.forward.x * 2.1, z = p.pos.z + p.forward.z * 2.1;
    const why = this.benches.canPlace(x, z, this.env.waterLevel);
    if (why) { this.audio.denied(); this.hud.toast(why, 2.6); return; }
    if (!this.inv.remove('bancada')) return;
    if (this.state === 'panel') this.closePanel();
    this.benches.add(x, z, Math.atan2(p.pos.x - x, p.pos.z - z), true);
    this.player.startAction('interact');
    this.audio.craft();
    this.particles.burst(new THREE.Vector3(x, heightAt(x, z) + 0.6, z), 14, 0xd9a86a, { speed: 1.4, up: 2.5, size: 0.05, gravity: -1, life: 0.9 });
    this.hud.toast('Bancada montada. Aperte E nela para fabricar; lá mesmo você a guarda de volta na mochila.', 3.4);
    this.save(false);
  }
  /** packs the portable bench you are standing at back into the bag */
  private pickUpBench() {
    const b = this.benches.nearest(this.player.pos);
    if (!b || !b.portable) return;
    this.benches.remove(b);
    this.inv.add('bancada', 1);
    if (this.state === 'panel') this.closePanel();
    this.audio.pickup();
    this.hud.toast('Bancada guardada na mochila.', 2);
    this.save(false);
  }

  // ======================= fires & torch =======================
  private placeFire(kind: FireKind) {
    if (this.inSky) { this.hud.toast('O chão daqui de cima não segura fogo.', 2.4); return; }
    const p = this.player;
    const x = p.pos.x + p.forward.x * 2.2, z = p.pos.z + p.forward.z * 2.2;
    const why = this.fires.canPlace(x, z, this.env.waterLevel);
    if (why) { this.audio.denied(); this.hud.toast(why, 2.6); return; }
    const item: ItemId = kind === 'pedra' ? 'fogueira_pedra' : 'fogueira_madeira';
    if (!this.inv.remove(item)) return;
    if (this.state === 'panel') this.closePanel();
    this.fires.place(kind, x, z);
    this.player.startAction('interact');
    this.audio.craft();
    this.particles.burst(new THREE.Vector3(x, heightAt(x, z) + 0.4, z), 16, 0xffa040, { speed: 1.5, up: 3, size: 0.05, gravity: -0.5, life: 1.2 });
    this.hud.toast(`${FIRE[kind].name} montada e acesa (${FIRE[kind].start} h de lenha).<br><small>Ponha lenha (E perto dela) para mantê-la acesa.</small>`, 3.5);
    this.save(false);
  }
  private feedFire(f: Fire) {
    if (!this.inv.has('lenha')) { this.audio.denied(); this.hud.toast('Você não tem lenha. Fabrique lenha com madeira numa bancada.', 2.6); return; }
    const was = this.fires.lit(f);
    const add = this.fires.addLog(f);
    if (add <= 0) { this.hud.toast('A fogueira já está cheia de lenha.', 2); return; }
    this.inv.remove('lenha');
    this.audio.chop();
    this.particles.burst(new THREE.Vector3(f.pos.x, f.pos.y + 0.5, f.pos.z), 14, 0xffb050, { speed: 1.6, up: 3.5, size: 0.05, gravity: -0.4, life: 1.3 });
    this.hud.message(`${iconImg('lenha')} ${was ? '+' + fmtHours(add) + ' de fogo' : 'Fogo aceso!'} · ${fmtHours(f.fuel)} restantes`);
    this.save(false);
  }
  private toggleTorch() {
    const p = this.player;
    if (p.torchLit) { p.setTorch(false); this.hud.message(`${glyph('tocha')} Tocha apagada`); return; }
    if (p.swimming) { this.hud.toast('Não dá para acender a tocha dentro da água.', 2); return; }
    if (this.torchHours <= 0) {
      if (!this.inv.remove('tocha')) { this.audio.denied(); this.hud.toast('Você não tem tochas. Fabrique uma numa bancada (madeira, fibra e lenha).', 2.8); return; }
      this.torchHours = FIRE.torchHours;
    }
    p.setTorch(true);
    this.audio.uiClick();
    this.hud.message(`${glyph('chama')} Tocha acesa · ${fmtHours(this.torchHours)}`);
  }
  private fireMenu(f: Fire) {
    this.state = 'dialog'; // the mouse stays captured: E goes through the dialog
    const lit = this.fires.lit(f);
    const name = f.main ? 'Fogueira do acampamento' : FIRE[f.kind].name;
    const logs = this.inv.count('lenha');
    let next: (() => void) | null = null;
    const opts: { label: string; action: () => void }[] = [];
    if (lit) opts.push({ label: 'Descansar…', action: () => { next = () => this.restMenu(f); } });
    opts.push({ label: logs ? `${lit ? 'Pôr lenha' : 'Acender'} (+${fmtHours(FIRE[f.kind].perLog)}) · ${logs} lenha` : 'Sem lenha', action: () => { if (logs) this.feedFire(f); else this.hud.toast('Fabrique lenha com madeira no inventário (Tab).', 2.6); } });
    const raw = this.inv.count('peixe');
    if (lit && raw) opts.push({ label: `Assar peixe (${raw})`, action: () => {
      this.inv.remove('peixe', raw); this.inv.add('peixe_assado', raw);
      this.audio.craft(); this.prog.gain('coleta', 2 * raw);
      this.particles.burst(new THREE.Vector3(f.pos.x, f.pos.y + 0.6, f.pos.z), 10, 0xffc070, { speed: 1, up: 2.5, size: 0.05, gravity: -0.3, life: 1.2 });
      this.hud.message(`${iconImg('peixe_assado')} ${raw} peixe${raw > 1 ? 's' : ''} assado${raw > 1 ? 's' : ''}`);
    } });
    if (lit && this.skills.learned.size) opts.push({ label: `Refazer árvore (${this.skills.resetCost()} conchas)`, action: () => { next = () => this.openPanel('habilidades'); } });
    if (!f.main) opts.push({ label: 'Desmontar', action: () => { this.fires.remove(f); if (f.kind === 'pedra') this.inv.add('pedra', 4); this.inv.add('madeira', 1); this.save(false); } });
    opts.push({ label: 'Sair', action: () => {} });
    this.dialog.start(name, [{
      text: lit ? `O fogo estala. Lenha para ${fmtHours(f.fuel)}${f.kind === 'pedra' ? ' (o anel de pedra segura o fogo por mais tempo)' : ''}. ${tideName(this.days)}, ${formatClock(this.days)}.`
        : f.drowned ? 'A maré apagou este fogo. Ponha lenha seca para reacender.' : 'Só cinzas frias. Ponha lenha para acender o fogo de novo.',
      options: opts,
    }], () => {
      if (this.state === 'dialog') { this.state = 'play'; this.input.requestLock(); }
      if (next) { const n = next as () => void; setTimeout(n, 0); }
    });
  }

  // ======================= class tree & abilities =======================
  private applySkills() {
    const k = this.skills, p = this.player;
    p.speedMul = (k.has('corrida') ? 1.12 : 1) * (this.settings.godFast ? 3 : 1);
    p.rollCostMul = k.has('passos') ? 0.65 : 1;
    p.parryWindow = k.has('aparar') ? 0.45 : 0.28;
    p.maxHp = this.prog.maxHp + this.amuletBonus();
    p.maxStamina = this.prog.maxStamina + (k.has('folego') ? 25 : 0);
    this.maxMana = 50 + (k.has('mente') ? 30 : 0) + (this.prog.level - 1) * 3;
    p.hp = Math.min(p.hp, p.maxHp);
    this.mana = Math.min(this.mana, this.maxMana);
  }
  private learnSkill(id: string) {
    const node = SKILL_TREE.find((s) => s.id === id);
    if (!node) return;
    const why = this.skills.blocker(node, this.prog.level, this.inv.count('fragmento'));
    if (why) { this.audio.denied(); this.hud.toast(why, 2); return; }
    if (node.needs?.fragmento) this.inv.remove('fragmento', node.needs.fragmento);
    this.skills.learn(id);
    this.applySkills();
    this.audio.levelUp();
    this.hud.toast(`${glyph(node.icon)} <b>${node.name}</b> aprendida!${node.ability ? `<br><small>Use com a tecla <span class="kbd">${ABILITIES[node.ability].key}</span></small>` : ''}`, 3.2, true);
    this.save(false);
  }
  private resetBlocker(): string | null {
    if (!this.skills.learned.size) return 'nada para refazer';
    const f = this.fires.nearest(this.player.pos, 4);
    if (!f || !this.fires.lit(f)) return 'só junto a uma fogueira acesa';
    if (!this.inv.has('concha', this.skills.resetCost())) return `faltam conchas (${this.inv.count('concha')}/${this.skills.resetCost()})`;
    return null;
  }
  private resetSkills() {
    const why = this.resetBlocker();
    if (why) { this.hud.toast(`Não dá para refazer agora: ${why}.`, 2.4); return; }
    this.inv.remove('concha', this.skills.resetCost());
    this.skills.reset();
    this.lumeLeft = 0;
    this.applySkills();
    this.hud.toast('Árvore refeita. Seus pontos voltaram.', 2.6);
    this.save(false);
  }
  private manaCost(a: AbilityId) {
    const base = ABILITIES[a].mana ?? 0;
    return Math.round(base * (this.skills.has('mare_viva') ? 0.7 : 1));
  }
  /** spells are 50% stronger on spring-tide nights with "Maré viva" */
  private spellPower() {
    const spring = tideAmplitude(this.days) > 1.35 && this.env.night > 0.5;
    return this.skills.has('mare_viva') && spring ? 1.5 : 1;
  }
  private castAbility(a: AbilityId) {
    const p = this.player;
    if (p.dead || this.state !== 'play') return;
    if (!this.skills.abilities().includes(a)) return;
    if (this.cooldowns[a] > 0) return;
    const def = ABILITIES[a];
    if (a === 'lume' && this.lumeLeft > 0) { this.lumeLeft = 0; this.cooldowns.lume = 0.5; return; }
    const mana = this.manaCost(a);
    if (mana && this.mana < mana) { this.audio.denied(); this.hud.toast(`Mana insuficiente (${Math.floor(this.mana)}/${mana}).`, 1.6); return; }
    if (def.stamina && p.stamina < def.stamina) { this.audio.denied(); this.hud.toast('Energia insuficiente.', 1.4); return; }
    const pow = this.spellPower();
    const at = p.pos.clone();
    switch (a) {
      case 'lume':
        this.lumeLeft = 120 * pow;
        this.audio.fragment();
        this.particles.burst(at.clone().add(new THREE.Vector3(0, 2, 0)), 16, 0xffe7a8, { speed: 1.5, up: 1.5, size: 0.05, gravity: -1, life: 1 });
        break;
      case 'cura':
        this.healLeft = 40 * pow;
        this.audio.quest();
        this.spellFx.wave(at, 2.2, 0x7fe8ff, 0.8);
        break;
      case 'pulso': {
        const R = 6 * (pow > 1 ? 1.2 : 1);
        this.spellFx.wave(at, R, 0x7fd8ff, 0.55);
        this.spellFx.wave(at, R * 0.7, 0xb59bff, 0.45);
        this.audio.door();
        if (this.settings.cameraShake) this.camRig.addShake(0.35);
        for (const c of this.crabs) {
          if (!c.alive || !c.object.visible) continue;
          const d = Math.hypot(c.pos.x - at.x, c.pos.z - at.z);
          if (d > R + c.radius) continue;
          const dealt = c.takeHit(28 * pow, at, 1.82); // magic ignores the shell (0.55 * 1.82 ≈ 1)
          if (c.alive) c.stun();
          this.hud.damageNumber(c.pos.clone().add(new THREE.Vector3(0, c.radius, 0)), this.camera, String(dealt), 'crit');
          this.prog.gain('combate', 4);
          this.combatTimer = 6;
        }
        this.particles.burst(at.clone().add(new THREE.Vector3(0, 0.3, 0)), 30, 0x9fe6ff, { speed: 7, up: 2, size: 0.07, gravity: 4, life: 0.8, spread: 2 });
        break;
      }
      case 'giro': {
        p.useStamina(def.stamina!);
        p.startAction('attack');
        this.spinT = 0.45;
        this.spellFx.wave(at, TOOLS[p.equipped].reach * this.reachMul() + 1.4, 0xffe2b0, 0.35);
        this.audio.whoosh();
        const reach = TOOLS[p.equipped].reach * this.reachMul() + 1.2;
        for (const c of this.crabs) {
          if (!c.alive || !c.object.visible) continue;
          const d = Math.hypot(c.pos.x - at.x, c.pos.z - at.z);
          if (d > reach + c.radius) continue;
          const dmg = TOOLS[p.equipped].damage * 1.4 * this.meleeMul();
          const dealt = c.takeHit(dmg, at, TOOLS[p.equipped].stoneBonus);
          this.hud.damageNumber(c.pos.clone().add(new THREE.Vector3(0, c.radius, 0)), this.camera, String(dealt), '');
          this.audio.hit();
          this.combatTimer = 6;
        }
        break;
      }
      case 'arremesso': {
        if (!this.inv.remove('pedra')) { this.audio.denied(); this.hud.toast('Você precisa de pedras para arremessar.', 1.8); return; }
        const dir = this.camRig.lookDir.clone();
        dir.y = Math.max(-0.2, Math.min(0.5, dir.y));
        dir.normalize();
        const certeiro = this.skills.has('certeiro');
        this.spellFx.throwStone(at.clone().add(new THREE.Vector3(p.forward.x * 0.5, 1.5, p.forward.z * 0.5)), dir, 16 * (certeiro ? 1.6 : 1), certeiro);
        p.yaw = Math.atan2(dir.x, dir.z);
        p.startAction('attack');
        this.audio.whoosh();
        break;
      }
    }
    if (mana) this.mana -= mana;
    this.cooldowns[a] = def.cd;
  }
  private spinT = 0;
  /** crouch is a toggle (C / R3 / touch button) */
  private crouchOn = false;

  // ======================= fishing =======================
  private fishing: { t: number; biteAt: number; bite: number; spot: THREE.Vector3; kind: 'mar' | 'lagoa' } | null = null;
  private bobber: THREE.Mesh | null = null;
  private fishLine: THREE.Line | null = null;
  private ensureFishingGear() {
    if (this.bobber) return;
    const g = new THREE.SphereGeometry(0.07, 10, 8);
    const pos = g.attributes.position, col: number[] = [];
    for (let k = 0; k < pos.count; k++) { const c = new THREE.Color(pos.getY(k) > 0.005 ? 0xe8564a : 0xfaf3e6); col.push(c.r, c.g, c.b); }
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    this.bobber = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55 }));
    this.fishLine = new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3()]),
      new THREE.LineBasicMaterial({ color: 0xf8f0e0, transparent: true, opacity: 0.7 }));
    this.fishLine.frustumCulled = false;
    this.bobber.visible = this.fishLine.visible = false;
    this.scene.add(this.bobber, this.fishLine);
  }
  /** first water surface 2–5.5 m in front of the player (sea or the pond) */
  private waterAhead(): { spot: THREE.Vector3; kind: 'mar' | 'lagoa' } | null {
    const p = this.player, pond = this.structures.pondLevel;
    for (let d = 2.2; d <= 5.5; d += 0.5) {
      const x = p.pos.x + p.forward.x * d, z = p.pos.z + p.forward.z * d;
      // top surface including piers, rocks and boats: no casting onto the deck
      const h = this.collision.groundAt(x, z, p.pos.y + 1).y;
      if (Math.hypot(x - POI.pond[0], z - POI.pond[1]) < 14 && h < pond - 0.2) return { spot: new THREE.Vector3(x, pond, z), kind: 'lagoa' };
      if (h < this.env.waterLevel - 0.25) return { spot: new THREE.Vector3(x, this.env.waterLevel, z), kind: 'mar' };
    }
    return null;
  }
  private nextBite() {
    // fish bite sooner at night and when the tide is up
    const k = (this.env.night > 0.5 ? 0.75 : 1) * (this.env.waterLevel > 0 ? 0.8 : 1);
    return (3.5 + Math.random() * 6) * k;
  }
  private fishClick() {
    const p = this.player;
    if (this.fishing) {
      if (this.fishing.bite > 0) this.catchFish();
      else this.hud.message('Você recolheu a linha.');
      this.endFishing();
      return;
    }
    if (p.swimming || this.inSky) { this.audio.denied(); return; }
    const w = this.waterAhead();
    if (!w) { this.audio.denied(); this.hud.toast('Fique de frente para a água (mar ou lagoa) para lançar a linha.', 2.2); return; }
    if (!p.startFishing()) return;
    this.ensureFishingGear();
    this.fishing = { t: 0, biteAt: this.nextBite(), bite: 0, spot: w.spot, kind: w.kind };
    this.audio.whoosh();
    this.hud.message('Linha na água… espere a boia afundar e clique.');
  }
  private catchFish() {
    const f = this.fishing!;
    const names = f.kind === 'lagoa' ? ['uma carpa', 'um lambari', 'uma tilápia'] : ['um peixe-palhaço', 'um cirurgião-azul', 'um baiacu', 'uma garoupa'];
    const n = Math.random() < (this.env.night > 0.5 ? 0.3 : 0.15) ? 2 : 1;
    this.inv.add('peixe', n);
    this.audio.splash(); this.audio.pickup();
    this.particles.burst(f.spot.clone(), 14, 0xdff6ff, { speed: 2, up: 3, size: 0.05, gravity: -6, life: 0.8 });
    this.hud.message(`${iconImg('peixe')} Você pescou ${names[Math.floor(Math.random() * names.length)]}${n > 1 ? ' — e veio outro junto!' : '!'}`);
    this.prog.gain('coleta', 5 * n);
  }
  private endFishing() {
    this.fishing = null;
    this.player.stopFishing();
    if (this.bobber) this.bobber.visible = false;
    if (this.fishLine) this.fishLine.visible = false;
  }
  private updateFishing(dt: number, moving: boolean) {
    const f = this.fishing, p = this.player;
    if (!f) return;
    if (moving || p.equipped !== 'vara' || p.swimming || p.dead || !p.fishing) {
      if (p.action === 'hurt') this.hud.message('A linha escapou com o susto.');
      this.endFishing();
      return;
    }
    f.t += dt;
    if (f.kind === 'mar') f.spot.y = this.env.waterLevel;
    const bob = this.bobber!, line = this.fishLine!;
    const cast = Math.min(1, f.t / 0.5);
    const tip = p.rodTip;
    // flies from the rod tip in an arc, then floats
    const pos = new THREE.Vector3().lerpVectors(tip, f.spot, cast);
    pos.y += Math.sin(cast * Math.PI) * 1.2;
    if (cast >= 1) {
      pos.y = f.spot.y + Math.sin(f.t * 2.4) * 0.025;
      if (f.bite > 0) {
        f.bite -= dt;
        pos.y = f.spot.y - 0.1 + Math.sin(f.t * 30) * 0.04;
        if (f.bite <= 0) { this.hud.message('O peixe roubou a isca… espere outro.'); f.biteAt = f.t + this.nextBite(); }
      } else if (f.t >= f.biteAt) {
        f.bite = 1.4;
        this.audio.splash();
        this.particles.burst(f.spot.clone(), 8, 0xdff6ff, { speed: 1.2, up: 2, size: 0.04, gravity: -6, life: 0.6 });
        this.hud.message('<b>Fisgou! Clique agora!</b>');
      }
    }
    bob.position.copy(pos);
    bob.visible = line.visible = true;
    const a = line.geometry.attributes.position as THREE.BufferAttribute;
    a.setXYZ(0, tip.x, tip.y, tip.z); a.setXYZ(1, pos.x, pos.y + 0.06, pos.z); a.needsUpdate = true;
  }
  /** game hours elapsed in the previous frame */
  private frameHours = 0;
  private meleeMul() { return this.skills.has('golpe_firme') ? 1.15 : 1; }
  private reachMul() { return this.skills.has('alcance') ? 1.25 : 1; }

  /** per-frame: cooldowns, heal over time, lume, torch fuel, thrown stones */
  private updateAbilities(dt: number, dHours: number) {
    const p = this.player;
    for (const a of ABILITY_ORDER) this.cooldowns[a] = Math.max(0, this.cooldowns[a] - dt);
    if (this.healLeft > 0 && !p.dead) {
      const h = Math.min(this.healLeft, 10 * dt * this.spellPower());
      this.healLeft -= h;
      p.hp = Math.min(p.maxHp, p.hp + h);
      if (Math.random() < dt * 14) this.particles.burst(p.pos.clone().add(new THREE.Vector3((Math.random() - 0.5) * 0.8, 0.3, (Math.random() - 0.5) * 0.8)), 1, 0x7fe8ff, { speed: 0.2, up: 2.4, size: 0.05, gravity: -0.6, life: 1.1 });
    }
    if (this.spinT > 0) { this.spinT -= dt; p.yaw += dt * 22; }
    this.lumeLeft = Math.max(0, this.lumeLeft - dt);
    this.lume.update(dt, this.time, p.pos, p.yaw, this.lumeLeft > 0);
    // torch: burns game hours, dies in water
    if (p.torchLit) {
      this.torchHours = Math.max(0, this.torchHours - dHours);
      if (p.swimming) { p.setTorch(false); this.torchHours = 0; this.hud.toast('A tocha apagou na água.', 2); }
      else if (this.torchHours <= 0) {
        if (this.inv.remove('tocha')) { this.torchHours = FIRE.torchHours; this.hud.message(`${glyph('chama')} A tocha queimou até o fim — você acendeu outra.`); }
        else { p.setTorch(false); this.hud.toast('A tocha queimou até o fim.', 2.4); }
      }
    }
    // one light follows the player: the Lume orb wins over the torch
    const L = this.playerLight;
    const flick = 0.88 + Math.sin(this.time * 17) * 0.06 + Math.sin(this.time * 6.1) * 0.06;
    const night = Math.max(this.env.night, this.env.indoor * 0.75);
    if (this.lume.power > 0.02) {
      L.color.setHex(0xffe9b8);
      L.position.copy(this.lume.position);
      L.distance = 26;
      L.intensity = this.lume.power * (3 + night * 9);
    } else if (p.torchLit) {
      L.color.setHex(0xffa75a);
      p.torch.tip.getWorldPosition(L.position);
      L.position.y += 0.2;
      L.distance = 16;
      L.intensity = (1.2 + night * 6.5) * flick;
    } else L.intensity = 0;
    // thrown stones
    this.spellFx.update(dt, (x, z) => this.groundY(x, z), (s) => {
      for (const c of this.crabs) {
        if (!c.alive || !c.object.visible) continue;
        const pos = s.mesh.position;
        if (Math.hypot(c.pos.x - pos.x, c.pos.z - pos.z) < c.radius + 0.4 && pos.y < c.pos.y + c.radius * 1.6 + 0.5) {
          const dealt = c.takeHit(s.dmg, p.pos, 1.3);
          if (s.stun && c.alive) c.stun();
          this.hud.damageNumber(c.pos.clone().add(new THREE.Vector3(0, c.radius, 0)), this.camera, String(dealt), s.stun ? 'crit' : '');
          this.particles.burst(pos.clone(), 8, 0xa496ae, { speed: 3, up: 2, size: 0.07 });
          this.audio.shellHit();
          this.prog.gain('combate', 3);
          this.combatTimer = 6;
          return true;
        }
      }
      return false;
    });
    // HUD ability bar
    const list = this.skills.abilities().map((a) => {
      const d = ABILITIES[a];
      const mana = this.manaCost(a);
      const usable = (!mana || this.mana >= mana) && (!d.stamina || p.stamina >= d.stamina) && (a !== 'arremesso' || this.inv.has('pedra'));
      return { id: a, icon: glyph(d.icon), key: d.key, code: d.code, name: d.name, cdLeft: this.cooldowns[a], cd: d.cd, usable, active: a === 'lume' && this.lumeLeft > 0 };
    });
    this.hud.setAbilities(list);
    // status chips: torch + nearby fire
    const chips: string[] = [];
    if (p.torchLit) chips.push(`<span>${glyph('tocha')} Tocha · ${fmtHours(this.torchHours)}</span>`);
    if (this.lumeLeft > 0) chips.push(`<span>${glyph('lampada')} Lume · ${Math.ceil(this.lumeLeft)} s</span>`);
    const nf = this.fires.nearest(p.pos, 8);
    if (nf) chips.push(`<span>${glyph(this.fires.lit(nf) ? 'chama' : 'lenha')} ${nf.main ? 'Fogueira' : FIRE[nf.kind].name} · ${this.fires.lit(nf) ? fmtHours(nf.fuel) : 'apagada'}</span>`);
    this.hud.setStatus(chips.join(''));
  }
  /** ground height including the sky island */
  private groundY(x: number, z: number) {
    if (this.sanct?.group.visible) { const g = this.sanct.groundAt(x, z); if (g !== null) return g; }
    return Math.max(heightAt(x, z), this.env.waterLevel - 0.05);
  }

  // ======================= combat =======================
  private onStrike(kind: string) {
    const p = this.player;
    if (kind === 'gather' && this.gatherTarget) { this.applyGather(this.gatherTarget); return; }
    // attack: crabs first
    let hitAny = false;
    const tool = TOOLS[p.equipped];
    for (const c of this.crabs) {
      if (!c.alive) continue;
      const dx = c.pos.x - p.pos.x, dz = c.pos.z - p.pos.z;
      const d = Math.hypot(dx, dz);
      if (d > tool.reach * this.reachMul() + c.radius) continue;
      const dot = (dx * p.forward.x + dz * p.forward.z) / (d || 1);
      if (dot < 0.35 && d > c.radius) continue;
      const combo = p.combo === 2 ? 1.35 : 1;
      const dmg = tool.damage * combo * (1 + (this.prog.skills.combate.level - 1) * 0.04) * this.meleeMul();
      const stunned = c.state === 'stunned';
      const dealt = c.takeHit(dmg, p.pos, tool.stoneBonus);
      hitAny = true;
      const at = c.pos.clone().add(new THREE.Vector3(0, c.radius, 0));
      this.hud.damageNumber(at, this.camera, String(dealt), stunned ? 'crit' : dealt < dmg * 0.7 ? 'weak' : '');
      this.particles.burst(at, 8, dealt < dmg * 0.7 ? 0xa496ae : 0xffd39a, { speed: 3, up: 3, size: 0.08 });
      if (dealt < dmg * 0.7) this.audio.shellHit(); else this.audio.hit();
      this.hitStop = 0.06;
      if (this.settings.cameraShake) this.camRig.addShake(0.25);
      this.prog.gain('combate', 3);
      this.combatTimer = 6;
    }
    if (!hitAny) {
      // swinging a fitting tool at a resource also works
      const node = this.resources.findTarget(p.pos, p.forward, this.env.night > 0.5, tool.reach);
      if (node && RES[node.type].tools !== 'any') this.applyGather(node);
      else this.audio.whoosh();
    }
  }

  // ======================= horse =======================
  private mount() {
    const p = this.player;
    if (p.dead || p.swimming || (p.action !== 'none' && p.action !== 'block')) return;
    this.endFishing();
    p.endBlock();
    p.mounted = true;
    this.crouchOn = false;
    this.horse.mode = 'ridden';
    this.audio.whoosh();
    if (!this.flags.has('rode_once')) {
      this.flags.add('rode_once');
      this.hud.toast(`<b>Shift</b> galopa · <b>Espaço</b> salta · <b>E</b> desce · com o arco dá para atirar montado`, 5);
    }
  }
  /** `fall`: knocked off by a hit */
  dismount(fall = false) {
    const p = this.player, h = this.horse;
    if (!p.mounted) return;
    p.mounted = false;
    h.mode = 'free';
    h.settle(); // grazes here, or walks off ground the tide will cover
    // step down on the left side
    const sx = -Math.cos(h.yaw), sz = Math.sin(h.yaw);
    p.teleport(h.pos.x + sx * 1.4, h.pos.z + sz * 1.4, h.yaw);
    this.camRig.snap(p.pos);
    if (fall) this.hud.message(`Você caiu do ${HORSE.name}!`);
  }
  private callHorse() {
    const p = this.player, h = this.horse;
    const d = h.pos.distanceTo(p.pos);
    // fingers to the lips and a whistle (the hand pose is skipped if busy, e.g. mid-swing; the sound always plays)
    p.startAction('whistle');
    this.audio.whistle();
    if (d > 160) {
      // too far to hear: trots in from behind you
      h.place(p.pos.x - p.forward.x * 12, p.pos.z - p.forward.z * 12, p.yaw);
      h.call(p.pos);
    } else h.call(p.pos);
    this.hud.message(`Você assobiou. ${HORSE.name} vem correndo!`);
  }
  private updateRiding(dt: number, intent: MoveIntent) {
    const p = this.player, h = this.horse;
    h.update(dt, this.env.waterLevel, { x: intent.x, z: intent.z, sprint: intent.sprint, jump: intent.jump }, p.pos);
    p.pos.copy(h.saddle); p.pos.y -= 0.32;
    if (p.action !== 'aim') p.yaw = h.yaw;
    p.rideSpeed = h.speed;
    // hoof beats
    if (h.grounded && h.speed > 0.6) {
      const prev = this.hoofPhase;
      this.hoofPhase += dt * h.speed * (h.speed > 7 ? 0.32 : 0.55);
      if (Math.floor(prev) !== Math.floor(this.hoofPhase)) this.audio.step(this.surfaceUnderPlayer(), Math.min(1, h.speed / 8));
    }
  }
  private talkManuella() {
    const m = this.manuella;
    m.talking = true;
    m.greet();
    this.state = 'dialog'; // the mouse stays captured: E goes through the dialog
    let lines: DialogLine[];
    let gives = false;
    if (!this.flags.has('has_horse')) {
      gives = true;
      lines = [
        { text: 'Oi! Você é quem o mar trouxe? A vó Nai falou de você a manhã inteira!' },
        { text: `Esse aqui é o ${HORSE.name}. Ele é o meu melhor amigo… mas ele quer correr pela ilha toda, e eu preciso ficar aqui cuidando do curral.` },
        { text: `Você leva ele nas suas aventuras? Ele é rápido, corajoso e sabe voltar pra casa. Prometo que ele cuida de você!` },
        { text: 'É só chegar pertinho e apertar E pra montar. Shift faz ele galopar e Espaço faz ele pular. Se ficar longe, assobia com a tecla B que ele vem correndo!' },
      ];
    } else {
      const night = this.env.night > 0.5;
      lines = [{ text: night
        ? `Já tá escuro… tem lobo no bosque de noite, viu? Vai com o ${HORSE.name} que é mais rápido!`
        : `Cuida bem do ${HORSE.name}, tá? Ele adora galopar na areia quando a maré tá baixa.` }];
    }
    this.dialog.start('Manuella', lines, () => {
      m.talking = false;
      if (gives && !this.flags.has('has_horse')) {
        this.flags.add('has_horse');
        this.audio.quest();
        this.hud.toast(`${HORSE.name} agora é seu companheiro!<br><small>E perto dele para montar · B para chamar</small>`, 5, true);
        this.save(false);
      }
      if (this.state === 'dialog') { this.state = 'play'; this.input.requestLock(); }
    });
  }

  // ======================= archery =======================
  /** where the crosshair points: first creature or ground along the camera ray (max 90 m) */
  private aimPoint(): THREE.Vector3 {
    const o = this.camera.position, d = new THREE.Vector3();
    this.camera.getWorldDirection(d);
    let best = 90;
    for (const c of this.crabs) {
      if (!c.alive || !c.object.visible) continue;
      const center = c.pos.clone(); center.y += c.radius * 0.8;
      const t = center.clone().sub(o).dot(d);
      if (t < 1 || t > best) continue;
      if (o.clone().addScaledVector(d, t).distanceTo(center) < c.radius + 0.3) best = t;
    }
    for (let t = 2; t < best; t += 1) {
      const p = o.clone().addScaledVector(d, t);
      if (p.y < this.groundY(p.x, p.z)) { best = t; break; }
    }
    return o.clone().addScaledVector(d, best);
  }
  private shootArrow(draw: number) {
    const p = this.player;
    if (!this.inv.remove('flecha')) return;
    const origin = p.pos.clone().add(new THREE.Vector3(p.forward.x * 0.45, 1.45, p.forward.z * 0.45));
    const target = this.aimPoint();
    const dist = origin.distanceTo(target);
    const dir = target.clone().sub(origin).normalize();
    // a little lift so long shots land where the crosshair is
    dir.y += 0.012 * Math.min(1, dist / 40);
    const speed = 20 + 34 * draw;
    const dmg = (9 + 23 * draw) * (this.skills.has('alcance') ? 1.1 : 1) * (this.skills.has('certeiro') ? 1.3 : 1);
    this.archery.fire(origin, dir, speed, dmg);
    this.audio.whoosh();
    this.prog.gain('combate', 1);
    if (!this.inv.has('flecha')) this.hud.message('Acabaram as flechas.');
  }
  private updateArchery(dt: number) {
    const p = this.player;
    const picked = this.archery.update(dt, (x, z) => this.groundY(x, z), this.crabs, (t, dmg, at) => {
      const c = t as Crab;
      const stunned = c.state === 'stunned';
      const dealt = c.takeHit(dmg, p.pos, 1);
      this.hud.damageNumber(at, this.camera, String(dealt), stunned || dmg > 26 ? 'crit' : '');
      this.particles.burst(at, 8, 0xffd39a, { speed: 3, up: 2, size: 0.06 });
      this.audio.hit();
      if (this.skills.has('certeiro') && c.alive && dmg > 24) c.stun();
      this.prog.gain('combate', 3);
      this.combatTimer = 6;
    }, p.pos, this.camera.position);
    if (picked > 0) { this.inv.add('flecha', picked); }
    // camera tucks in and the view narrows while drawing
    this.camRig.aiming = p.action === 'aim';
    const fovT = this.settings.fov - 14 * this.camRig.aimK;
    if (Math.abs(this.camera.fov - fovT) > 0.05) { this.camera.fov = fovT; this.camera.updateProjectionMatrix(); }
  }

  private crabAttack(c: Enemy) {
    const p = this.player;
    if (p.dead) return;
    const dx = p.pos.x - c.pos.x, dz = p.pos.z - c.pos.z;
    const d = Math.hypot(dx, dz);
    if (c instanceof Crab) this.audio.crabClack(); else if (!(c instanceof Dragon)) this.audio.whoosh();
    const reach = c instanceof Creature ? c.spec.reach : c instanceof Dragon ? c.reach : 1.5;
    if (d > c.radius + reach || Math.abs(p.pos.y - c.pos.y) > 2) return;
    if (p.mounted) { this.dismount(true); }
    const facingCrab = (-dx * p.forward.x + -dz * p.forward.z) / (d || 1) > 0.3;
    const head = p.pos.clone().add(new THREE.Vector3(0, 1.6, 0));
    if (p.invuln > 0 && p.action === 'roll') { this.hud.damageNumber(head, this.camera, 'Esquiva!', 'weak'); return; }
    if (p.parrying && facingCrab) {
      c.stun();
      if (this.skills.has('aparar')) p.stamina = Math.min(p.maxStamina, p.stamina + 20);
      this.audio.parry();
      this.hud.damageNumber(head, this.camera, 'Aparado!', 'crit');
      this.particles.burst(c.pos.clone().add(new THREE.Vector3(0, 0.8, 0)), 12, 0xfff2b0, { speed: 4, up: 3, size: 0.06 });
      this.prog.gain('combate', 6);
      this.hitStop = 0.12;
      return;
    }
    const taken = (this.skills.has('casca') ? 0.85 : 1) * (this.inv.has('gibao') ? 0.8 : 1);
    if (p.blocking && facingCrab) {
      const shield = this.inv.has('escudo');
      p.useStamina(shield ? 10 : 18);
      const dmg = Math.round(c.damage * (shield ? 0.1 : 0.25) * taken);
      if (p.damage(dmg)) this.hud.damageNumber(head, this.camera, `-${dmg}`, 'weak');
      this.audio.block();
      p.pos.addScaledVector(new THREE.Vector3(dx, 0, dz).normalize(), 0.4);
      return;
    }
    if (p.damage(Math.round(c.damage * taken))) {
      this.audio.hurt();
      this.hud.damageNumber(head, this.camera, `-${Math.round(c.damage * taken)}`);
      if (this.settings.cameraShake) this.camRig.addShake(0.5);
      p.vel.addScaledVector(new THREE.Vector3(dx, 0, dz).normalize(), 6);
      if (p.dead) this.onDeath();
    }
  }

  private crabDied(c: Enemy) {
    this.audio.crabDie();
    this.particles.burst(c.pos.clone().add(new THREE.Vector3(0, 0.8, 0)), 22, 0xa496ae, { speed: 4, up: 5, size: 0.12 });
    if (c === this.sentinel) {
      this.prog.gain('combate', 120);
      this.flags.add('sentinel_dead');
      this.sanct.barrier.mesh.visible = false;
      this.sanct.barrier.collider.active = false;
      this.particles.burst(this.sanct.center.clone().add(new THREE.Vector3(0, 2.5, 0)), 40, 0xb59bff, { speed: 5, up: 3, size: 0.07, gravity: 2, life: 1.5, spread: 3 });
      this.inv.add('fragmento', 1);
      this.audio.pickup();
      this.hud.toast('A Sentinela de Cristal se apaga… a barreira em volta do núcleo cai.<br><small>Ela deixou um Fragmento do céu.</small>', 4.5, true);
      c.respawnAt = 1e12;
      setTimeout(() => { if (!c.alive) c.object.visible = false; }, 2500);
      this.save(false);
      return;
    }
    if (c instanceof Dragon) {
      this.prog.gain('combate', 200);
      this.flags.add('dragon_dead');
      for (const [id, n] of [['escama', 3], ['cobre', 5], ['concha', 4]] as [ItemId, number][]) this.inv.add(id, n);
      this.audio.levelUp();
      this.hud.toast('O dragão da caverna tomba sobre o seu tesouro…<br><small>Você pegou 3 escamas de dragão e um punhado do tesouro.</small>', 5, true);
      c.respawnAt = 1e12;
      this.save(false);
      return;
    }
    if (c instanceof Creature) {
      this.prog.gain('combate', c.spec.xp);
      for (const [id, n] of c.rollDrops()) this.inv.add(id, n);
      this.audio.pickup();
      c.respawnAt = this.time + c.spec.respawn;
      setTimeout(() => { if (!c.alive) c.object.visible = false; }, 3500);
      return;
    }
    this.prog.gain('combate', c.guardian ? 60 : 18);
    const drops: [ItemId, number][] = c.guardian ? [['pedra', 4], ['concha', 3], ['cobre', 2]] : [['pedra', 1], ['concha', 1]];
    for (const [id, n] of drops) this.inv.add(id, n);
    this.audio.pickup();
    if (c.guardian) {
      this.flags.add('guardian_dead');
      this.hud.toast('O Guardião de Pedra se desfaz em areia e musgo…', 4, true);
    }
    c.respawnAt = this.time + (c.guardian ? 1e9 : 150);
    setTimeout(() => { if (!c.alive) c.object.visible = false; }, 2500);
  }

  private onDeath() {
    // a monster can still get you with a menu or a conversation open
    if (this.panels.open) this.panels.close();
    if (this.dialog.open) { this.state = 'dead'; this.dialog.close(); }
    this.state = 'dead';
    this.releaseMouse();
    setTimeout(() => $('death').classList.remove('hidden'), 1200);
  }
  private revive() {
    $('death').classList.add('hidden');
    this.player.dead = false;
    this.player.hp = this.player.maxHp * 0.6;
    this.player.teleport(POI.campfire[0] + 2.5, POI.campfire[1] + 1.5, Math.PI);
    this.camRig.snap(this.player.pos);
    // lose a bit of the gathered resources (cozy penalty)
    for (const id of ['madeira', 'pedra', 'fibra'] as ItemId[]) { const n = Math.floor(this.inv.count(id) * 0.25); if (n) this.inv.remove(id, n); }
    this.state = 'play';
    this.input.requestLock();
  }

  // ======================= gathering & interactions =======================
  private applyGather(n: ResNode) {
    const def = RES[n.type];
    const tool = this.player.equipped;
    if (def.tools !== 'any' && !def.tools.includes(tool)) {
      this.audio.denied();
      this.hud.toast(def.needMsg ?? 'Ferramenta errada.', 2.6);
      if (n.type === 'ferro') { this.audio.mine(); this.resources.hit(n); n.hp = def.hits; }
      return;
    }
    const at = new THREE.Vector3(n.x, n.y + Math.min(1.2, n.height * 0.4), n.z);
    this.particles.burst(at, 7, def.chip, { speed: 2.5, up: 3, size: 0.08 });
    if (def.sound === 'wood') this.audio.chop(); else if (def.sound === 'stone') this.audio.mine(); else if (def.sound === 'shell') this.audio.shell(); else this.audio.leaf();
    if (isTreeType(n.type)) this.particles.burst(at.clone().setY(n.y + n.height * 0.8), 6, n.type === 'pinheiro' ? 0xe4e8f2 : 0x7fb35a, { speed: 2, up: 0.5, size: 0.1, gravity: 3, life: 1.6 });
    if (this.resources.hit(n)) {
      const fromDir = new THREE.Vector3(n.x - this.player.pos.x, 0, n.z - this.player.pos.z).normalize();
      this.resources.harvest(n, this.time, fromDir);
      const qty = def.qty[0] + Math.floor(Math.random() * (def.qty[1] - def.qty[0] + 1));
      if (qty > 0) this.inv.add(def.item, qty);
      if (n.type === 'palmeira' && Math.random() < 0.6) this.inv.add('fruta', 1);
      this.prog.gain(def.skill, def.xp);
      if (isTreeType(n.type)) { this.audio.treeFall(); this.flags.add('cut_tree'); }
      else this.audio.pickup();
    }
  }

  private interactTarget(): { label: string; warn?: boolean; act: () => void } | null {
    const p = this.player;
    const pos = p.pos;
    const near = (x: number, z: number, r: number) => Math.hypot(x - pos.x, z - pos.z) < r;
    if (p.mounted) return { label: `Descer do ${HORSE.name}`, act: () => this.dismount() };
    // NPC
    if (near(this.npc.pos.x, this.npc.pos.z, 2.6) && Math.abs(this.npc.pos.y - pos.y) < 2) return { label: `Conversar com ${this.npc.name}`, act: () => this.talkNpc() };
    if (near(this.manuella.pos.x, this.manuella.pos.z, 2.4)) return { label: 'Conversar com Manuella', act: () => this.talkManuella() };
    if (near(this.horse.pos.x, this.horse.pos.z, 2.6) && !p.swimming) {
      if (this.flags.has('has_horse')) return { label: `Montar no ${HORSE.name}`, act: () => this.mount() };
      return { label: `${HORSE.name} é o cavalo da Manuella — fale com ela`, warn: true, act: () => {} };
    }
    // fragments
    for (const f of this.structures.fragments) {
      if (this.flags.has(`frag_${f.id}`) || !f.mesh.visible) continue;
      if (near(f.pos.x, f.pos.z, 2.2) && Math.abs(f.pos.y - pos.y) < 2.2) {
        if (f.pos.y < this.env.waterLevel - 0.3 || (f.id === 1 && this.env.waterLevel > -1.3)) return { label: 'O altar ainda está submerso… só a maré viva (lua cheia ou nova) baixa o bastante', warn: true, act: () => {} };
        return { label: `Pegar ${f.name}`, act: () => this.takeFragment(f.id) };
      }
    }
    // sky sanctuary
    if (this.inSky) {
      const sk = this.sanct;
      if (near(sk.portal.pos.x, sk.portal.pos.z, 3.2)) return { label: 'Voltar pelo portal para a Porta do Sol', act: () => this.travel(false) };
      if (near(sk.hint.x, sk.hint.z, 2.2)) return { label: 'Ler a inscrição', act: () => this.hud.toast('“A lua nasce fina, enche-se de luz e então se despede.<br>Desperte-nos na ordem em que ela vive.”', 6) };
      if (near(sk.monolith.x, sk.monolith.z, 2.4)) return { label: 'Tocar o monólito', act: () => this.readMonolith() };
      for (const pl of sk.pillars) if (near(pl.pos.x, pl.pos.z, 2.3)) {
        if (this.flags.has('pillars_done') || pl.active) return { label: `Pilar da ${pl.name} — desperto`, act: () => {} };
        return { label: `Despertar o pilar da ${pl.name}`, act: () => this.touchPillar(pl.phase) };
      }
      if (this.flags.has('sentinel_dead') && !this.flags.has('core_taken') && near(sk.center.x, sk.center.z, 4.2)) return { label: 'Pegar o Núcleo Celeste', act: () => this.takeCore() };
      return null;
    }
    // sun door
    const door = this.structures.door.pos;
    if (this.flags.has('door_open') && this.doorAnim > 6 && near(door.x, door.z, 4.6)) return { label: 'Atravessar a Porta do Sol', act: () => this.travel(true) };
    if (!this.flags.has('door_open') && near(door.x, door.z, 4.2)) {
      const n = this.inv.count('fragmento');
      return n >= 3 ? { label: 'Encaixar os três fragmentos na Porta do Sol', act: () => this.openDoor() }
        : { label: `A Porta do Sol tem três pedestais vazios (${n}/3 fragmentos)`, warn: true, act: () => this.hud.toast('Três pedestais. Três encaixes do tamanho de um cristal…', 3) };
    }
    // chest
    const ch = this.structures.chest.pos;
    if (!this.flags.has('chest_open') && near(ch.x, ch.z, 2.2)) return { label: 'Abrir o baú', act: () => this.openChest() };
    // workbenches (the camp's and the portable ones)
    const bench = this.benches.nearest(pos, 2.4);
    if (bench) return { label: bench.portable ? 'Fabricar na sua bancada' : 'Fabricar na bancada', act: () => this.openPanel('fabricacao') };
    // fires (camp + built)
    const fire = this.fires.nearest(pos, 3.2);
    if (fire) {
      const lit = this.fires.lit(fire);
      const nm = fire.main ? 'Fogueira' : FIRE[fire.kind].name;
      return { label: lit ? `${nm} · ${fmtHours(fire.fuel)} de lenha — descansar ou pôr lenha` : `${nm} apagada — ${this.inv.has('lenha') ? 'acender com lenha' : 'precisa de lenha'}`, warn: !lit && !this.inv.has('lenha'), act: () => this.fireMenu(fire) };
    }
    // sign
    const s = this.structures.sign;
    if (near(s.x, s.z, 2)) return { label: 'Ler a placa', act: () => this.hud.toast('“Ruínas a leste — só na maré baixa. Bosque ao norte. — N.”', 4) };
    // resources
    const node = this.resources.findTarget(pos, p.forward, this.env.night > 0.5);
    if (node) {
      const def = RES[node.type];
      const ok = def.tools === 'any' || def.tools.includes(p.equipped);
      const needTool = def.tools !== 'any' && def.tools.length && !ok && this.owns(def.tools[0]);
      const label = ok ? `${def.verb} · ${def.name}` : needTool ? `${def.name} — equipe ${TOOLS[def.tools[0] as ToolId].name} (segure F)` : `${def.name} — ${def.needMsg ?? ''}`;
      return { label, warn: !ok, act: () => this.startGather(node) };
    }
    return null;
  }

  private startGather(n: ResNode) {
    const def = RES[n.type];
    if (def.tools === 'any') {
      if (this.player.startAction('interact')) this.pendingPick = { node: n };
      return;
    }
    if (!def.tools.includes(this.player.equipped)) {
      // auto-equip if owned
      const t = def.tools[0] as ToolId | undefined;
      if (t && this.owns(t)) { this.player.equip(t); this.hud.hotbarUpdate(t, (x) => this.owns(x)); }
      else { this.audio.denied(); this.hud.toast(def.needMsg ?? 'Ferramenta errada.', 2.6); return; }
    }
    this.gatherTarget = n;
    const dx = n.x - this.player.pos.x, dz = n.z - this.player.pos.z;
    this.player.yaw = Math.atan2(dx, dz);
    this.player.startAction('gather');
  }

  private talkNpc() {
    this.npc.talking = true;
    this.npc.greet();
    this.state = 'dialog'; // the mouse stays captured: E goes through the dialog
    const q = this.quests.current.id;
    let lines: DialogLine[];
    if (!this.flags.has('talked_nai')) {
      lines = [
        { text: 'Ah, finalmente acordou! O mar te trouxe junto com a madeira de ontem. Eu sou Nai — pesco nesta enseada desde antes de você nascer.' },
        { text: 'Está vendo aquelas pedras lá longe, a leste? São ruínas. Quando a maré baixa, elas aparecem… e com elas, coisas que brilham.' },
        { text: 'Mas ninguém vai longe de mãos vazias. Junte madeira de praia, pedras soltas e capim. Com isso, um machado de pedra se faz num instante.' },
        { text: 'E cuidado com as pedras que andam na areia. Caranguejos de casca de pedra. De frente eles são moles; por trás, a casca é dura feito rocha.' },
      ];
      this.flags.add('talked_nai');
    } else if (q === 'mare' || q === 'guardiao') {
      lines = [{ text: `Agora a maré está ${tideLevel(this.days) < 0 ? 'baixa — corre que ela volta!' : 'alta. Descanse na fogueira se quiser esperar a vazante.'} A maré baixa duas vezes por dia, perto das 5h e das 17h.` },
        { text: 'Na praça das ruínas mora um caranguejo enorme. Dizem que ele guarda uma porta com o desenho do sol. Bloqueie no instante do golpe dele e ele fica tonto.' }];
    } else if (q === 'fragmentos') {
      lines = [{ text: 'Fragmentos do céu… minha avó dizia que a magia caiu de lá de cima. Um deles só aparece quando a lua está cheia ou nova e o mar baixa de verdade — a maré viva.' },
        { text: 'E lá no penhasco, perto da árvore vermelha, algo brilha à noite. Eu vejo daqui, quando acendo a fogueira.' }];
    } else if (this.flags.has('door_open')) {
      lines = [{ text: 'Você viu a luz no céu? Aquela luz violeta… sempre esteve lá. Talvez a magia nunca tenha sido magia. Talvez alguém lá em cima esteja esperando.' }];
    } else {
      lines = [{ text: this.env.night > 0.5 ? 'Noite boa para histórias. Mas também para os caranguejos — à noite eles ficam bravos.' : 'O mar está calmo hoje. Bom dia para coletar.' }];
    }
    this.dialog.start(this.npc.name, lines, () => {
      this.npc.talking = false;
      if (this.state === 'dialog') { this.state = 'play'; this.input.requestLock(); }
    });
  }

  private restMenu(f: Fire) {
    this.state = 'dialog'; // the mouse stays captured: E goes through the dialog
    this.save(false);
    const go = (deltaDays: number) => { this.restTarget = this.days + deltaDays; this.state = 'rest'; this.player.sitting = true; };
    const opt = (label: string, dd: number) => ({ label: dd * 24 > f.fuel ? `${label} (o fogo apaga antes)` : label, action: () => go(dd) });
    this.dialog.start(f.main ? 'Fogueira' : FIRE[f.kind].name, [{
      text: `Jogo salvo. ${tideName(this.days)}, ${formatClock(this.days)}. Lenha para ${fmtHours(f.fuel)}. Quanto tempo quer descansar?`,
      options: [
        opt('Até a maré baixa', daysUntilLowTide(this.days) + 0.005),
        opt('Até o anoitecer', daysUntilHour(this.days, 19.5)),
        opt('Até o amanhecer', daysUntilHour(this.days, 6.5)),
        { label: 'Só aquecer as mãos', action: () => {} },
      ],
    }], () => {
      this.player.hp = this.player.maxHp;
      if (this.state === 'dialog') { this.state = 'play'; this.input.requestLock(); }
    });
  }

  private takeFragment(id: number) {
    const f = this.structures.fragments[id];
    this.flags.add(`frag_${id}`);
    f.mesh.visible = false;
    f.light.intensity = 0;
    this.inv.add('fragmento', 1);
    this.audio.fragment();
    this.particles.burst(f.pos.clone().add(new THREE.Vector3(0, 0.6, 0)), 30, 0x5ff2e8, { speed: 3, up: 4, size: 0.07, gravity: 2, life: 1.6 });
    this.prog.gain('exploracao', 40);
    this.hud.toast(`${iconImg("fragmento", "ico big")} ${f.name}<br><small>Morno ao toque. Ele pulsa no ritmo da maré.</small>`, 4, true);
    this.player.startAction('interact');
  }

  private openChest() {
    this.flags.add('chest_open');
    this.audio.chest();
    this.inv.add('concha', 4); this.inv.add('cobre', 2); this.inv.add('fibra', 3);
    this.hud.toast('Dentro do baú: conchas, cobre… e um bilhete: “A porta abre com o que cai do céu.”', 4.5);
    this.prog.gain('exploracao', 30);
    this.setChestOpen(true);
  }

  /** Swap the procedural islet chest for the imported closed/open pair (keeps the old one if the GLBs failed). */
  private chestModels: { closed: THREE.Object3D; open: THREE.Object3D } | null = null;
  private buildChestModels() {
    if (!hasProp('Chest_Closed') || !hasProp('Chest_Open')) return;
    const ch = this.structures.chest;
    const closed = prop('Chest_Closed')!, open = prop('Chest_Open')!;
    const s = fitHeight(closed, 0.78);
    open.scale.setScalar(s);
    for (const m of [closed, open]) { m.position.copy(ch.pos); m.rotation.y = ch.group.rotation.y; this.scene.add(m); }
    ch.group.visible = false;
    this.chestModels = { closed, open };
    this.setChestOpen(false);
  }
  private setChestOpen(open: boolean) {
    this.structures.chest.lid.rotation.x = open ? -1.2 : 0;
    if (this.chestModels) { this.chestModels.closed.visible = !open; this.chestModels.open.visible = open; }
  }

  private openDoor() {
    this.inv.remove('fragmento', 3);
    this.flags.add('door_open');
    this.doorAnim = 0;
    this.audio.door();
    this.player.startAction('interact');
    this.applyDoorState();
    // short cutscene: pull back from the door and follow the beam into the sky
    const d = this.structures.door.pos;
    const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
    this.state = 'cutscene';
    this.releaseMouse();
    this.hud.show(false);
    $('letterbox').classList.add('on');
    this.cinematic = new Cinematic([
      { dur: 5, from: V(d.x - 6, d.y + 1.6, d.z + 5), to: V(d.x - 13, d.y + 2.6, d.z + 8), lookFrom: V(d.x + 2, d.y + 2.2, d.z), lookTo: V(d.x + 2, d.y + 3, d.z), fovFrom: 50, fovTo: 55 },
      { dur: 6, from: V(d.x - 30, d.y + 6, d.z + 22), to: V(d.x - 40, d.y + 20, d.z + 34), lookFrom: V(d.x + 2, d.y + 3, d.z), lookTo: V(d.x + 16, d.y + 30, d.z - 14), fovFrom: 55, fovTo: 62, caption: 'A luz subiu… e algo, lá em cima, respondeu.', captionAt: 1.5, captionFor: 4 },
    ], this.camera, this.setCaption);
  }

  private applyDoorState() {
    const open = this.flags.has('door_open');
    const d = this.structures.door;
    d.collider.active = !open;
    // crystals on the sockets
    if (open && this.socketCrystals.length === 0) {
      for (const s of d.sockets) {
        const c = this.structures.fragments[0].mesh.children[0].clone();
        c.position.copy(s.position).add(new THREE.Vector3(0, 0.25, 0));
        c.scale.setScalar(0.7);
        this.structures.group.add(c);
        this.socketCrystals.push(c);
      }
    }
    for (const f of this.structures.fragments) {
      const taken = this.flags.has(`frag_${f.id}`);
      f.mesh.visible = !taken;
      f.light.intensity = taken ? 0 : 2.5;
    }
    if (open && this.doorAnim < 0) this.doorAnim = 99; // already open (loaded save)
    this.sanct.group.visible = open && this.doorAnim > 3;
    if (!open) { this.doorAnim = -1; d.slabL.position.z = d.pos.z - 0.95; d.slabR.position.z = d.pos.z + 0.95; }
    this.setChestOpen(this.flags.has('chest_open'));
  }

  private updateDoor(dt: number) {
    const d = this.structures.door;
    const mat = d.symbol.material as THREE.MeshStandardMaterial;
    if (this.doorAnim < 0) { mat.emissiveIntensity = this.inv.count('fragmento') * 0.15 * (0.6 + 0.4 * Math.sin(this.time * 2)); return; }
    this.doorAnim += dt;
    const t = this.doorAnim;
    const open = smoothstep(1.5, 5.5, t);
    d.slabL.position.z = d.pos.z - 0.95 - open * 1.7;
    d.slabR.position.z = d.pos.z + 0.95 + open * 1.7;
    mat.emissiveIntensity = smoothstep(0, 1.5, t) * (2.2 + Math.sin(this.time * 3) * 0.4);
    d.light.intensity = smoothstep(0.5, 3, t) * 9;
    (d.inner.material as THREE.MeshBasicMaterial).opacity = smoothstep(1.5, 4.5, t) * (0.55 + 0.1 * Math.sin(this.time * 2.5));
    if (!this.beam) {
      // the beam climbs from the door to the underside of the sky sanctuary
      const from = new THREE.Vector3(d.pos.x + 6, 2, d.pos.z);
      const to = new THREE.Vector3(SANCTUARY.x, SANCTUARY.y - 18, SANCTUARY.z);
      const len = from.distanceTo(to);
      const g = new THREE.CylinderGeometry(0.6, 1.4, len, 12, 1, true);
      g.translate(0, len / 2, 0);
      this.beam = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: 0xa98cff, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false }));
      this.beam.position.copy(from);
      this.beam.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), to.clone().sub(from).normalize());
      this.scene.add(this.beam);
    }
    this.sanct.group.visible = t > 3;
    (this.beam.material as THREE.MeshBasicMaterial).opacity = smoothstep(3, 6, t) * (0.35 + 0.1 * Math.sin(this.time * 4));
    this.env.sky.uniforms.uMystery.value = Math.max(this.env.sky.uniforms.uMystery.value, smoothstep(3, 7, t) * 1.4);
    if (t < 6 && this.settings.cameraShake) this.camRig.addShake(dt * 0.8);
    if (t > 6.5 && !this.flags.has('ending_seen')) {
      this.flags.add('ending_seen');
      this.hud.toast('A luz subiu ao céu — e uma ilha flutuante apareceu lá em cima.<br><small>Capítulo I concluído · atravesse a Porta do Sol</small>', 8, true);
      this.audio.quest();
      this.save(false);
    }
  }

  // ======================= Chapter II: the sky sanctuary =======================
  /** Sync the sanctuary with the story flags (new game / load). */
  private resetSky() {
    const sk = this.sanct;
    sk.group.visible = this.flags.has('door_open');
    const done = this.flags.has('pillars_done');
    sk.pillars.forEach((p) => { p.active = done || this.pillarSeq.includes(p.phase); });
    this.paintPillars();
    const barrierUp = !this.flags.has('sentinel_dead');
    sk.barrier.mesh.visible = barrierUp; sk.barrier.collider.active = barrierUp;
    sk.core.group.visible = !this.flags.has('core_taken');
    const s = this.sentinel;
    if (this.flags.has('sentinel_dead')) { s.hp = 0; (s as any).state = 'dead'; s.object.visible = false; s.respawnAt = 1e12; }
    else { s.hp = s.maxHp; s.pos.copy(s.home); (s as any).state = 'disguised'; s.object.visible = false; }
  }
  private get sentinelAwake() { return this.flags.has('pillars_done') && !this.flags.has('sentinel_dead'); }
  private paintPillars() {
    for (const p of this.sanct.pillars) {
      p.crystal.emissiveIntensity = p.active ? 2.2 : 0.15;
      p.plate.emissiveIntensity = p.active ? 1.6 : 0.25;
    }
  }
  private travel(up: boolean) {
    const f = $('flash');
    f.classList.add('on');
    setTimeout(() => f.classList.remove('on'), 120);
    this.audio.door();
    if (up) {
      this.sanct.group.visible = true;
      this.player.teleport(this.sanct.arrival.x, this.sanct.arrival.z, Math.PI / 2);
      this.camRig.yaw = this.player.yaw + Math.PI;
      if (!this.flags.has('reached_sky')) {
        this.flags.add('reached_sky');
        this.hud.toast('Santuário Celeste<br><small>uma ilha que flutua sobre o mar — feita por mãos que não eram daqui</small>', 5, true);
      } else this.hud.toast('Santuário Celeste', 2.5, true);
    } else {
      const d = this.structures.door.pos;
      this.player.teleport(d.x - 1.5, d.z, -Math.PI / 2);
      this.camRig.yaw = this.player.yaw + Math.PI;
    }
    this.camRig.snap(this.player.pos);
    this.save(false);
  }
  private touchPillar(phase: string) {
    const sk = this.sanct;
    const expected = PILLAR_ORDER[this.pillarSeq.length];
    const pl = sk.pillars.find((p) => p.phase === phase)!;
    this.player.startAction('interact');
    if (phase !== expected) {
      // wrong order: the pillars go dark and the stone answers with a jolt
      this.pillarSeq = [];
      sk.pillars.forEach((p) => (p.active = false));
      this.paintPillars();
      this.audio.denied();
      this.player.damage(8);
      this.particles.burst(pl.pos.clone().add(new THREE.Vector3(0, 3, 0)), 14, 0xff8a7a, { speed: 3, up: 2, size: 0.06 });
      this.hud.toast('Os pilares se apagam. Não era essa a ordem…', 2.8);
      return;
    }
    this.pillarSeq.push(phase);
    pl.active = true;
    this.paintPillars();
    this.audio.fragment();
    this.particles.burst(pl.pos.clone().add(new THREE.Vector3(0, 3.3, 0)), 24, 0xb59bff, { speed: 2.5, up: 3, size: 0.06, gravity: 1, life: 1.4 });
    if (this.pillarSeq.length === 3) {
      this.flags.add('pillars_done');
      this.audio.quest();
      if (this.settings.cameraShake) this.camRig.addShake(0.6);
      this.hud.toast('Os três pilares cantam juntos… algo se move perto do núcleo!', 4, true);
      const s = this.sentinel;
      s.pos.copy(s.home); s.hp = s.maxHp;
      (s as any).state = 'chase';
      s.object.visible = true;
      this.combatTimer = 8;
    }
    this.save(false);
  }
  private takeCore() {
    this.flags.add('core_taken');
    this.sanct.core.group.visible = false;
    this.inv.add('nucleo', 1);
    this.inv.add('fragmento', 2);
    this.audio.fragment();
    this.player.startAction('interact');
    this.prog.gain('exploracao', 80);
    this.mana = this.maxMana;
    this.particles.burst(this.sanct.core.pos.clone(), 40, 0xd8ccff, { speed: 4, up: 4, size: 0.07, gravity: 1, life: 1.8 });
    this.hud.toast(`${iconImg('nucleo', 'ico big')} Núcleo Celeste<br><small>Ele zumbe como uma máquina. Junto vieram dois Fragmentos do céu — energia para a magia (J).</small>`, 6, true);
    this.save(false);
  }
  private readMonolith() {
    const lines: DialogLine[] = this.flags.has('core_taken')
      ? [{ text: 'As linhas de luz no monólito se reorganizam ao seu toque, como se lessem você de volta.' },
        { text: '“Registro 7: os semeadores desceram. As marés seguem o pulso das torres. A população abaixo chama nossa energia de magia.”' },
        { text: 'Magia… nunca foi magia. É tecnologia — de alguém que ainda está lá em cima, além da luz violeta.' }]
      : [{ text: 'Linhas de luz correm pela pedra escura como água num leito. Parecem esperar algo do núcleo no centro do santuário.' }];
    this.state = 'dialog'; // the mouse stays captured: E goes through the dialog
    this.dialog.start('Monólito', lines, () => { if (this.state === 'dialog') { this.state = 'play'; this.input.requestLock(); } });
  }

  // ======================= photo mode =======================
  enterPhoto() {
    this.state = 'photo';
    this.photoCam.pos.copy(this.camera.position);
    const dir = new THREE.Vector3(); this.camera.getWorldDirection(dir);
    this.photoCam.yaw = Math.atan2(dir.x, dir.z);
    this.photoCam.pitch = Math.asin(clamp(dir.y, -1, 1));
    $('photo-ui').classList.remove('hidden');
    ($('photo-hour') as HTMLInputElement).value = String(hourOf(this.days));
    ($('photo-fov') as HTMLInputElement).value = String(this.camera.fov);
    this.hud.show(false);
    this.input.requestLock();
  }
  exitPhoto() {
    $('photo-ui').classList.add('hidden');
    this.camera.fov = this.settings.fov; this.camera.updateProjectionMatrix();
    this.state = 'play';
    this.hud.show(true);
    this.input.requestLock();
  }
  takePhoto() {
    const ui = $('photo-ui');
    ui.style.visibility = 'hidden';
    const url = this.pipeline.capture();
    ui.style.visibility = '';
    const a = document.createElement('a');
    a.href = url;
    a.download = `ilha-das-mares-${new Date().toISOString().replace(/[:.]/g, '-')}.png`;
    a.click();
    const f = $('flash'); f.classList.add('on'); setTimeout(() => f.classList.remove('on'), 60);
    this.audio.uiClick();
  }

  // ======================= save =======================
  save(manual: boolean) {
    if (this.state === 'loading' || this.state === 'intro') return;
    const p = this.player;
    const d: SaveData = {
      version: 1, savedAt: Date.now(), days: this.days,
      player: { x: p.pos.x, y: p.pos.y, z: p.pos.z, yaw: p.yaw, hp: p.hp, equipped: p.equipped },
      inventory: this.inv.toJSON(), progression: this.prog.toJSON(), quest: this.quests.index, questId: this.quests.current.id,
      horse: { x: this.horse.pos.x, z: this.horse.pos.z, yaw: this.horse.yaw },
      wheel: saveWheel(this.wheelSlots),
      benches: this.benches.toJSON(),
      flags: [...this.flags, ...[...this.discovered].map((r) => `region_${r}`)], resources: this.resources.toJSON(this.time) as [number, number][], playTime: this.playTime,
      marks: this.marks, mana: this.mana, explored: this.explored.toJSON(),
      fires: this.fires.toJSON(), skills: this.skills.toJSON(), torch: { hours: this.torchHours, lit: this.player.torchLit },
      sky: { pillars: this.pillarSeq },
    };    const ok = writeSave(d);
    this.lastSave = this.time;
    if (manual) this.hud.toast(ok ? 'Jogo salvo.' : 'Não foi possível salvar (armazenamento bloqueado).', 2);
  }
  private loadFrom(s: SaveData) {
    this.days = s.days;
    this.playTime = s.playTime ?? 0;
    this.marks = (s.marks ?? []).filter((m) => m && MARK_TYPES[m.type]);
    this.inv.load(s.inventory);
    this.skills.load(s.skills);
    this.fires.load(s.fires, 16);
    this.torchHours = s.torch?.hours ?? 0;
    this.player.setTorch(!!s.torch?.lit && this.torchHours > 0);
    this.pillarSeq = s.sky?.pillars ?? [];
    this.prog.load(s.progression as any);
    {
      // saves from before the Manuella step stored only the index: shift it past the new step
      const byId = s.questId ? QUESTS.findIndex((q) => q.id === s.questId) : -1;
      this.quests.index = byId >= 0 ? byId : s.quest >= 1 ? s.quest + 1 : s.quest;
    }
    this.flags = new Set(s.flags.filter((f) => !f.startsWith('region_')));
    this.discovered = new Set(s.flags.filter((f) => f.startsWith('region_')).map((f) => f.slice(7)));
    this.explored.load(s.explored, s.player.x, s.player.z);
    if (s.horse && this.flags.has('has_horse')) { this.horse.place(s.horse.x, s.horse.z, s.horse.yaw); this.horse.settle(); }
    this.wheelSlots = loadWheel(s.wheel, s.cures, (t) => this.owns(t));
    this.benches.load(s.benches);
    this.resources.load(s.resources, this.time);
    this.player.maxHp = this.prog.maxHp + this.amuletBonus();
    this.player.maxStamina = this.prog.maxStamina;
    this.applySkills();
    this.mana = Math.min(this.maxMana, s.mana ?? this.maxMana);
    this.resetSky();
    // saved on the sky island: arrive at its portal pad (the heightfield doesn't know the island)
    const inSky = s.player.y > SANCTUARY.y - 25 && this.flags.has('door_open');
    if (inSky) this.player.teleport(this.sanct.arrival.x, this.sanct.arrival.z, -Math.PI / 2);
    else this.player.teleport(s.player.x, s.player.z, s.player.yaw);
    this.player.hp = Math.max(30, s.player.hp);
    this.player.equip(this.owns(s.player.equipped as ToolId) ? (s.player.equipped as ToolId) : 'mao');
    if (this.flags.has('dragon_dead')) { const d = this.lair.dragon; d.hp = 0; d.state = 'dead'; d.respawnAt = 1e12; } // lies on its hoard
    if (this.flags.has('guardian_dead')) { this.guardian.hp = 0; (this.guardian as any).state = 'dead'; this.guardian.object.visible = false; this.guardian.respawnAt = 1e12; }
    this.applyDoorState();
  }

  // ======================= settings =======================
  /** Automatic fallback when the machine can't hold ~40 FPS even at the lowest dynamic resolution. */
  private lowerQuality() {
    if (!this.settings.autoQuality || this.state !== 'play') return;
    const order: Settings['quality'][] = ['ultra', 'alto', 'equilibrado', 'economico'];
    const i = order.indexOf(this.settings.quality);
    if (i < 0 || i >= order.length - 1) return;
    this.settings.quality = order[i + 1];
    this.pipeline.dynScale = 0.85;
    this.applySettings();
    this.hud.toast(`Qualidade ajustada para <b>${QUALITY[this.settings.quality].label}</b> para o jogo rodar mais liso`, 3.5);
  }

  applySettings() {
    const s = this.settings;
    saveSettings(s);
    const q = QUALITY[s.quality];
    this.pipeline.userScale = s.resolutionScale;
    this.pipeline.apply(s);
    this.grass?.setDensity(q.grassBlades, q.grassRadius);
    this.env?.setShadowQuality(q.shadowMap, q.shadows);
    if (this.env) this.env.fogScale = q.drawDistance;
    terrainUniforms.uCaustics.value = q.caustics ? 1 : 0;
    if (this.state === 'play' || this.state === 'panel') { this.camera.fov = s.fov; this.camera.updateProjectionMatrix(); }
    this.hud.showFps(s.showFps);
    this.hud.hidden = s.hudHidden;
    document.getElementById('god-badge')?.classList.toggle('hidden', !s.godMode);
    if (this.player) { this.player.invincible = s.godMode; this.applySkills(); }
    this.applyAudio();
  }
  private applyAudio() {
    const s = this.settings;
    Object.assign(this.audio.volumes, { master: s.volMaster, music: s.volMusic, sfx: s.volSfx, amb: s.volAmbience, muted: s.muted });
    this.audio.applyVolumes();
  }
  toggleFullscreen() {
    if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
    else document.documentElement.requestFullscreen().catch(() => {});
  }

  // ======================= helpers =======================
  private questCtx() {
    return { inv: this.inv, flags: this.flags, fragments: [0, 1, 2].filter((i) => this.flags.has(`frag_${i}`)).length, npcPos: [this.npc.pos.x, this.npc.pos.z] as V2 };
  }
  private surfaceUnderPlayer() {
    const p = this.player.pos;
    const g = this.collision.groundAt(p.x, p.z, p.y + 0.1);
    if (g.onCollider) return g.onCollider.tag === 'pier' ? 'wood' : 'stone';
    return surfaceAt(p.x, p.z, this.env.waterLevel);
  }
  private statsLine() {
    const h = Math.floor(this.playTime / 3600), m = Math.floor((this.playTime % 3600) / 60);
    return `Tempo de jogo ${h}h${String(m).padStart(2, '0')} · ${QUALITY[this.settings.quality].label}`;
  }
  private drawMap(c: HTMLCanvasElement, sharp = true) {
    const q = this.quests.current;
    const mk = q.marker?.(this.questCtx());
    const markers: MapMarker[] = mk ? [{ x: mk[0], z: mk[1], label: q.title, color: '#f2665a' }] : [];
    markers.push(...this.marks.map((m) => ({ x: m.x, z: m.z, label: m.label, color: MARK_TYPES[m.type].color, icon: MARK_TYPES[m.type].glyph })));
    markers.unshift(...this.characterMarkers());
    this.map.draw(c, this.env.waterLevel, { x: this.player.pos.x, z: this.player.pos.z, yaw: this.player.yaw }, markers, this.discovered, sharp, this.explored);
  }
  /**
   * The monster shown in the enemy card: an engaged boss wins; otherwise the closest monster that has seen
   * the player (chasing/attacking/hurt) or was hit a moment ago. The card lingers 2 s after the fight ends.
   */
  private foeShown: Enemy | null = null;
  /** always-lit copy of the explorer for the HUD face and the character panels' turnable full body */
  private studio: CharacterStudio | null = null;
  private attachBody(canvas: HTMLCanvasElement | null) { this.studio?.attachBody(canvas); }
  private lastHp = 0;
  private pick!: PickHighlight;
  private foeLinger = 0;
  private foeInFight(at: THREE.Vector3, boss: Enemy | null, dt: number): { name: string; hp: number; maxHp: number; boss: boolean } | null {
    let best: Enemy | null = boss, bestD = Infinity;
    if (!best) for (const c of this.crabs) {
      if (!c.alive || !FOE_FIGHT_STATES.has(c.state) || !c.object.visible) continue;
      const d = c.pos.distanceTo(at);
      if (d < 28 && d < bestD) { bestD = d; best = c; }
    }
    if (best) { this.foeShown = best; this.foeLinger = 2; }
    else if (this.foeShown && (this.foeLinger -= dt) <= 0) this.foeShown = null;
    const f = this.foeShown;
    if (!f) return null;
    const isBoss = f === this.guardian || f === this.sentinel || f instanceof Dragon;
    const name = f instanceof Creature || f instanceof Dragon ? f.name : f === this.sentinel ? 'Sentinela de Cristal' : f === this.guardian ? 'Guardião de Pedra' : 'Caranguejo-rocha';
    return { name, hp: f.alive ? f.hp : 0, maxHp: f.maxHp, boss: isBoss };
  }
  /** People and the horse shown on the map and the minimap (drawn under the other pins). */
  private characterMarkers(): MapMarker[] {
    const out: MapMarker[] = [
      { x: this.npc.pos.x, z: this.npc.pos.z, label: 'Dona Nai', color: '#3e9297', glyph: 'person' },
      { x: this.manuella.pos.x, z: this.manuella.pos.z, label: 'Manuella', color: '#d9768a', glyph: 'person' },
    ];
    if (!this.player.mounted) out.push({ x: this.horse.pos.x, z: this.horse.pos.z, label: HORSE.name, color: '#a8703f', glyph: 'horse' });
    return out;
  }
  private addMark(x: number, z: number, type: MarkType, label: string) {
    const id = this.marks.reduce((a, m) => Math.max(a, m.id), 0) + 1;
    this.marks.push({ id, x, z, type, label: label.trim().slice(0, 24) || MARK_TYPES[type].name });
    this.audio.uiClick();
    this.save(false);
  }
  private setPlayerName(n: string) {
    this.playerName = n.trim().slice(0, 18) || DEFAULT_NAME;
    try { localStorage.setItem(NAME_KEY, this.playerName); } catch { /* ignore */ }
    this.hud.setName(this.playerName);
  }
  private weatherTarget(): number {
    const s = this.settings.weather;
    if (s === 'chuva') return 1;
    if (s === 'limpo') return 0;
    const day = Math.floor(this.days);
    if (day <= 3) return 0;
    const r = Math.abs(Math.sin(day * 91.17) * 43758.5) % 1;
    const h = hourOf(this.days);
    const start = 10 + r * 8;
    return r < 0.3 && h > start && h < start + 2.5 ? 1 : 0;
  }

  // ======================= main loop =======================
  private loop = () => {
    requestAnimationFrame(this.loop);
    const now = performance.now();
    const rawDt = Math.min(0.05, (now - this.lastFrame) / 1000);
    this.lastFrame = now;
    this.frame(rawDt);
    // fps
    this.fps.frames++; this.fps.acc += rawDt; this.fps.ms = damp(this.fps.ms, rawDt * 1000, 5, rawDt);
    if (this.fps.acc > 0.5) {
      this.fps.value = this.fps.frames / this.fps.acc; this.fps.frames = 0; this.fps.acc = 0;
      if (this.settings.showFps) {
        const info = this.pipeline.renderer.info;
        this.hud.setFps(`${this.fps.value.toFixed(0)} FPS · ${this.panels['host'].gpu.split(' —')[0]} · ${this.fps.ms.toFixed(1)} ms · ${info.render.calls} draws · ${(info.render.triangles / 1000).toFixed(0)}k tris · res ${(this.pipeline.dynScale * 100).toFixed(0)}%`);
      }
    }
    if (this.state === 'play') this.pipeline.adapt(rawDt * 1000, this.settings.dynamicResolution);
  };

  /** One simulation + render step (also used by the test hooks). */
  frame(rawDt: number) {
    const input = this.input;
    input.pollGamepad();
    let dt = rawDt;
    if (this.hitStop > 0) { this.hitStop -= rawDt; dt = rawDt * 0.05; }
    else if (this.wheel.open) dt = rawDt * 0.3; // the world slows down while choosing an item
    this.time += rawDt;

    // global keys
    this.handleKeys();
    this.touch.setVisible(this.state === 'play');

    const st = this.state;
    if (st === 'intro' && this.cinematic) {
      this.cinematic.update(rawDt);
      if (this.cinematic.done) this.showMenu();
    } else if (st === 'cutscene' && this.cinematic) {
      this.cinematic.update(rawDt);
      this.player.update(dt, { x: 0, z: 0, sprint: false, jump: false, crouch: false, aimYaw: this.player.yaw }, this.env.waterLevel);
      this.updateWorld(dt);
      if (this.cinematic.done) {
        this.cinematic = null;
        this.state = 'play';
        $('letterbox').classList.remove('on');
        this.hud.show(true);
        this.camRig.snap(this.player.pos);
        this.input.requestLock();
      }
    } else if (st === 'menu') {
      // slow drift over the cove: pier, camp, forest and the red tree on the cliff
      this.menuOrbit += rawDt * 0.05;
      const s = Math.sin(this.menuOrbit), c2 = Math.cos(this.menuOrbit * 0.7);
      this.camera.position.set(-4 + s * 10, 11 + c2 * 1.2, 152 + s * 4);
      this.camera.lookAt(-44 + s * 4, 6, 88);
    }

    // online-style: the world never stops — not in conversations, not with a menu open
    if (st === 'play' || st === 'rest' || st === 'panel' || st === 'dialog') {
      this.playTime += rawDt;
      const speed = st === 'rest' ? 1 / 0.12 * (CYCLES.dayLengthSec / 24 / 40) : this.settings.timeSpeed;
      if (st === 'rest') {
        this.days = Math.min(this.restTarget, this.days + rawDt * (1 / 24) / 0.18); // ~1 game hour per 0.18 s
        if (this.days >= this.restTarget) {
          this.state = 'play';
          this.player.sitting = false;
          this.player.hp = this.player.maxHp;
          this.hud.toast(`${formatClock(this.days)} · ${tideName(this.days)}`, 2.5);
          this.input.requestLock();
          this.save(false);
        }
      } else this.days += (dt / CYCLES.dayLengthSec) * speed;
      if (st === 'dialog') {
        this.hud.setPrompt(null); this.pick?.hide();
        this.dialog.update(rawDt);
        this.updateWorld(dt);
        this.cameraFollow(dt, true);
      } else if (st === 'panel') {
        // the hero just stands there while you browse the menu; the keys belong to the menu
        this.input.enabled = false;
        this.updatePlay(dt);
        this.input.enabled = true;
      } else this.updatePlay(dt);
    } else if (st === 'photo') {
      this.updatePhoto(rawDt);
    } else if (st === 'dead') {
      this.updateWorld(dt);
      this.cameraFollow(dt, true);
    }
    if (st === 'intro' || st === 'menu' || st === 'loading') this.updateWorld(dt, true);

    // game hours passed this frame (fires and torch burn by the world clock, so resting burns too)
    {
      const dh = this.lastDays >= 0 ? (this.days - this.lastDays) * 24 : 0;
      this.lastDays = this.days;
      this.frameHours = dh > 0 && dh < 48 ? dh : 0;
    }

    // environment + render
    const focus = st === 'intro' || st === 'menu' ? new THREE.Vector3(this.camera.position.x, 0, this.camera.position.z) : this.player.pos;
    this.env.rainTarget = st === 'intro' || st === 'menu' ? 0 : this.weatherTarget();
    this.env.indoor = this.lair?.indoor ?? 0;
    this.env.update(this.days, rawDt, this.time, focus, this.camera, this.pipeline.renderer);
    this.underwater = damp(this.underwater, this.camera.position.y < this.env.waterLevel - 0.05 ? 1 : 0, 10, rawDt);
    this.pipeline.setUnderwater(this.underwater * 0.6);
    if (this.underwater > 0.01) {
      // under the surface: short turquoise visibility
      const f = this.env.fog;
      f.color.lerp(_underCol.setRGB(0.12, 0.42, 0.48), this.underwater);
      f.density = f.density + (0.06 - f.density) * this.underwater;
    }
    {
      const sd = this.env.sunDir;
      const up = smoothstep(-0.04, 0.08, sd.y);
      const low = 1 + (1 - smoothstep(0.05, 0.5, sd.y)) * 0.8; // golden hour glows more
      this.pipeline.setSun(sd, this.env.atmo.sun, up * low * (1 - this.env.rain * 0.8) * (1 - this.underwater), this.time);
    }
    this.updateAudio(rawDt);
    this.hud.update(rawDt);
    this.pipeline.render();
    if (this.studio) {
      if (this.studio.bodyCanvas && this.state !== 'panel') this.studio.attachBody(null);
      this.studio.update(rawDt, !this.settings.hudHidden && (this.state === 'play' || this.state === 'dialog' || this.state === 'rest'));
    }
    // took damage this frame: the face card and the screen flash red
    if (this.player) {
      if (this.player.hp < this.lastHp - 0.5 && !this.player.dead) this.hud.hurtFlash((this.lastHp - this.player.hp) / this.player.maxHp);
      this.lastHp = this.player.hp;
    }
    input.endFrame();
  }

  private handleKeys() {
    const i = this.input;
    const st = this.state;
    const k = (c: string) => i.wasPressed(c);
    if (st === 'dialog') {
      if (k('Escape') || i.padPressed(1)) { this.escapeDialog(); return; }
      for (let n = 1; n <= 9; n++) if (k(`Digit${n}`) || k(`Numpad${n}`)) this.dialog.pick(n - 1);
      if (k('KeyW') || k('ArrowUp') || k('KeyA') || k('ArrowLeft') || i.padPressed(12) || i.wheel < 0) this.dialog.move(-1);
      if (k('KeyS') || k('ArrowDown') || k('KeyD') || k('ArrowRight') || i.padPressed(13) || i.wheel > 0) this.dialog.move(1);
      if (k('KeyE') || k('Enter') || k('Space') || k('NumpadEnter') || i.mouseClicked(0) || i.padPressed(0) || i.padPressed(3)) this.dialog.advance();
      // the press that closed the dialog must not also talk again, jump or swing this frame
      i.consume(['KeyE', 'Enter', 'NumpadEnter', 'Space', 'KeyW', 'KeyS', 'KeyA', 'KeyD'], [0, 2, 3]);
      i.wheel = 0;
      return;
    }
    if (st === 'panel') {
      // the same Esc that released the pointer lock (and opened the pause) must not close it again
      const esc = k('Escape') && this.time - this.panelOpenedAt > 0.25;
      const charPage = this.panels.tab === 'inventario' || this.panels.tab === 'fabricacao' || this.panels.tab === 'personagem' || this.panels.tab === 'habilidades';
      // Esc in Settings / Controls (opened from the pause) goes back to the pause menu
      if ((esc || i.padPressed(1)) && this.panels.goBack()) return;
      if (esc || i.padPressed(1) || ((k('Tab') || k('KeyI')) && charPage) || (k('KeyM') && this.panels.tab === 'mapa') || (k('KeyK') && this.panels.tab === 'personagem') || (k('KeyJ') && this.panels.tab === 'habilidades')) this.closePanel();
      else if (k('Tab') || k('KeyI')) this.panels.show('inventario');
      else if (k('KeyM')) this.panels.show('mapa');
      else if (k('KeyJ')) this.panels.show('habilidades');
      return;
    }
    if (st === 'menu' && this.panels.open && (k('Escape') || i.padPressed(1))) { this.panels.close(); return; }
    if (st === 'photo') {
      if (k('KeyP') || k('Escape')) this.exitPhoto();
      if (k('KeyF')) this.takePhoto();
      return;
    }
    if ((st === 'intro' || st === 'cutscene') && (k('Escape') || k('Space') || k('Enter'))) this.cinematic?.skip();
    if (st !== 'play') return;
    if (k('Tab') || k('KeyI') || i.padPressed(9)) this.openPanel('inventario');
    else if (k('KeyM') || i.padPressed(8)) this.openPanel('mapa');
    else if (k('KeyK')) this.openPanel('personagem');
    else if (k('KeyJ')) this.openPanel('habilidades');
    else if (k('Escape')) this.openPanel('pausa');
    else if (k('KeyP')) this.enterPhoto();
    if (k('KeyH')) { this.settings.hudHidden = !this.settings.hudHidden; this.hud.hidden = this.settings.hudHidden; saveSettings(this.settings); }
    if (k('KeyT')) this.toggleTorch();
    if (k('KeyB') && this.flags.has('has_horse') && !this.player.mounted) this.callHorse();
    for (const a of ABILITY_ORDER) if (k(ABILITIES[a].code)) this.castAbility(a);
    if (k('KeyV')) { this.camRig.firstPerson = !this.camRig.firstPerson; }
    // (F = item wheel / quick heal: handled in itemWheelInput; 1–7 stay as hidden shortcuts for the tools)
    HOTBAR.forEach((t, idx) => {
      if (k(`Digit${idx + 1}`)) {
        if (this.owns(t)) { this.player.equip(t); this.audio.uiClick(); }
        else this.hud.toast(`Você ainda não tem: ${TOOLS[t].name}`, 1.8);
        this.hud.hotbarUpdate(this.player.equipped, (x) => this.owns(x));
      }
    });
    if (i.wheel && i.isDown('ShiftLeft')) {
      // shift+wheel cycles tools
      const owned = HOTBAR.filter((t) => this.owns(t));
      const cur = owned.indexOf(this.player.equipped);
      this.player.equip(owned[(cur + (i.wheel > 0 ? 1 : -1) + owned.length) % owned.length]);
      this.hud.hotbarUpdate(this.player.equipped, (x) => this.owns(x));
    }
  }

  // ======================= item wheel (hold F) =======================
  private fHeld = -1;
  /**
   * Hold F (or RB on a controller): the item wheel opens and the mouse/right stick points at a tool or a healing slot;
   * letting go picks it. A quick tap on F uses healing slot 1. On touch, the loadout button toggles the wheel and a
   * tap on a slice picks it. Returns true while the wheel owns the mouse (the camera must not turn).
   */
  private itemWheelInput(dt: number): boolean {
    const i = this.input, w = this.wheel, p = this.player;
    const down = i.isDown('KeyF') || i.pad(5);
    if (this.state !== 'play' || p.dead) { if (w.open) w.close(); this.fHeld = -1; return false; }
    if (i.usingTouch) {
      if (i.wasPressed('KeyF')) { if (w.open) w.close(); else this.openWheel(); }
      return false;
    }
    if (down) {
      if (this.fHeld < 0) this.fHeld = 0;
      this.fHeld += dt;
      if (!w.open && this.fHeld > 0.2) this.openWheel();
    } else if (this.fHeld >= 0) {
      const wasOpen = w.open;
      const pick = w.close();
      this.fHeld = -1;
      if (wasOpen) { if (pick) this.applyWheel(pick); } else this.quickHeal(); // quick tap (in the middle / empty space = cancel)
    }
    if (!w.open) return false;
    w.move(i.mouseDX, i.mouseDY);
    if (i.usingPad) w.point(i.padLook.x, i.padLook.y);
    return true;
  }
  private openWheel() {
    if (this.player.action === 'aim') this.player.cancelAim();
    this.wheel.show({ slots: this.wheelSlots, equipped: this.player.equipped, owns: (t) => this.owns(t), count: (id) => this.inv.count(id) });
    this.audio.uiHover();
  }
  private applyWheel(e: NonNullable<WheelSlot>) {
    if (e.kind === 'tool') {
      if (!this.owns(e.tool)) { this.audio.denied(); this.hud.toast(`Você não tem mais: ${TOOLS[e.tool].name}`, 1.8); return; }
      if (e.tool !== this.player.equipped) { this.player.equip(e.tool); this.audio.uiClick(); this.hud.hotbarUpdate(e.tool); }
    } else if (!this.inv.has(e.id)) { this.audio.denied(); this.hud.message(`Sem ${ITEMS[e.id].name} na bolsa.`); }
    else this.useItem(e.id);
  }
  /** quick tap on F: eat the first healing item of the wheel you still have */
  private quickHeal() {
    const id = this.wheelSlots.map((s) => (s?.kind === 'item' ? s.id : null)).find((x) => x && this.inv.has(x));
    if (id) { this.useItem(id); return; }
    this.audio.denied();
    this.hud.message(trayCures(this.wheelSlots)[0] ? 'Acabaram as curas da roda.' : 'Nenhuma cura na roda: escolha comida ou bandagens para ela no inventário (Tab).');
  }

  private updatePlay(dt: number) {
    const i = this.input, p = this.player;
    const sens = 0.0022 * this.settings.sensitivity;
    const wheelOpen = this.itemWheelInput(dt);
    let lookDX = wheelOpen ? 0 : i.mouseDX * sens + i.padLook.x * 2.4 * dt;
    let lookDY = wheelOpen ? 0 : i.mouseDY * sens * (this.settings.invertY ? -1 : 1) + i.padLook.y * 1.8 * dt * (this.settings.invertY ? -1 : 1);
    if (this.state === 'rest') { lookDX = 0.04 * dt; lookDY = 0; }
    if (this.state === 'panel') { lookDX = 0; lookDY = 0; }
    // movement relative to camera
    let mx = 0, mz = 0;
    if (this.state === 'play') {
      if (i.isDown('KeyW') || i.isDown('ArrowUp')) mz += 1;
      if (i.isDown('KeyS') || i.isDown('ArrowDown')) mz -= 1;
      if (i.isDown('KeyA') || i.isDown('ArrowLeft')) mx -= 1;
      if (i.isDown('KeyD') || i.isDown('ArrowRight')) mx += 1;
      mx += i.padMove.x + i.touchMove.x; mz -= i.padMove.y + i.touchMove.y;
    }
    const len = Math.hypot(mx, mz);
    if (len > 1) { mx /= len; mz /= len; }
    // C toggles crouching: stays down until C is pressed again
    // in deep water C/Ctrl dive and Space swims up instead
    if (this.state === 'play' && !p.swimming && (i.wasPressed('KeyC') || i.padPressed(11))) this.crouchOn = !this.crouchOn;
    if (p.swimming) this.crouchOn = false;
    this.touch.setCrouch(this.crouchOn);
    const fwd = new THREE.Vector3(this.camRig.lookDir.x, 0, this.camRig.lookDir.z).normalize();
    const right = new THREE.Vector3(-fwd.z, 0, fwd.x);
    const intent: MoveIntent = {
      x: fwd.x * mz + right.x * mx, z: fwd.z * mz + right.z * mx,
      sprint: i.isDown('ShiftLeft') || i.isDown('ShiftRight') || i.pad(10),
      jump: i.wasPressed('Space') || i.padPressed(0),
      crouch: this.crouchOn,
      aimYaw: this.camRig.aimYaw,
      rise: this.state === 'play' && (i.isDown('Space') || i.pad(0)),
      dive: this.state === 'play' && (i.isDown('KeyC') || i.isDown('ControlLeft') || i.pad(11)),
    };
    if (this.state === 'play' && !p.dead && !this.wheel.open) {
      const ready = i.locked || i.usingPad || i.usingTouch;
      if (p.equipped === 'arco' && !this.fishing) {
        // bow: hold the right button (or LB / the shield button on touch) to aim and pull the string,
        // left button (or X / the attack button) looses the arrow; holding the bow up costs energy
        const aimHeld = ready && (i.mouse(2) || i.pad(4));
        if ((i.mouseClicked(2) || i.padPressed(4)) && ready && p.action !== 'aim') {
          if (!this.inv.has('flecha')) { this.audio.denied(); this.hud.toast('Sem flechas. Fabrique no inventário (madeira, pedra e fibra).', 2.4); }
          else if (p.startAim(true)) this.audio.uiHover();
          else if (p.stamina < BOW.minStamina || p.staminaLock > 0) { this.audio.denied(); this.hud.message('Sem energia para puxar o arco.'); }
        }
        if (p.action === 'aim' && !aimHeld) p.cancelAim();
        if (p.action === 'aim' && (i.mouseClicked(0) || i.padPressed(2))) {
          // the string must be pulled a little first; then each click shoots and the next arrow is nocked
          if (p.draw > 0.15) {
            const d = p.loose()!;
            this.shootArrow(d);
            if (!this.inv.has('flecha')) p.cancelAim();
          }
        } else if ((i.mouseClicked(0) || i.padPressed(2)) && ready && p.action !== 'aim') {
          this.hud.toast(this.touch.enabled ? `Segure ${glyph('escudo')} para mirar e toque ${glyph('espada')} para atirar.` : 'Segure o <b>botão direito</b> para mirar e clique com o <b>esquerdo</b> para atirar.', 2.6);
        }
      } else if ((i.mouseClicked(0) || i.padPressed(2)) && ready && !p.mounted && (p.equipped === 'vara' || this.fishing)) this.fishClick();
      else if ((i.mouseClicked(0) || i.padPressed(2)) && ready && !p.mounted) {
        const target = this.resources.findTarget(p.pos, p.forward, this.env.night > 0.5, TOOLS[p.equipped].reach);
        const nearCrab = this.crabs.some((c) => c.alive && c.state !== 'disguised' && c.pos.distanceTo(p.pos) < 6);
        if (target && !nearCrab && RES[target.type].tools !== 'any' && (RES[target.type].tools as ToolId[]).includes(p.equipped)) this.startGather(target);
        else if (p.startAction('attack')) this.audio.whoosh();
      }
      if ((i.mouse(2) || i.pad(4)) && !p.mounted && p.equipped !== 'arco') { if (p.action !== 'block' && p.action !== 'roll' && p.action !== 'aim') p.startAction('block'); }
      else p.endBlock();
      if (i.wasPressed('KeyQ') || i.wasPressed('AltLeft') || i.padPressed(1)) { if (p.startAction('roll')) this.audio.whoosh(); }
      const target = this.interactTarget();
      this.hud.setPrompt(target ? `<kbd>E</kbd>${target.label}` : null, target?.warn);
      this.touch.setUseReady(!!target);
      this.pick.update(this.resources, p.pos, this.env.night > 0.5, this.camera, this.time, !this.inSky);
      if (target && (i.wasPressed('KeyE') || i.padPressed(3))) { this.audio.uiClick(); target.act(); }
    } else { this.hud.setPrompt(null); this.pick?.hide(); }

    p.hasShield = this.inv.has('escudo');
    if (p.mounted) this.updateRiding(dt, intent);
    this.camRig.extraDist = p.mounted ? 2.4 : 0;
    p.update(dt, intent, this.env.waterLevel);
    this.hud.breath(p.breath, SWIM.maxBreath, p.exhausted, p.drowning);
    this.camRig.allowUnderwater = p.underwater;
    if (p.dead && (this.state === 'play' || this.state === 'panel')) {
      this.hud.toast(p.drowning ? 'Você ficou sem ar…' : 'Você caiu…', 2.5);
      this.onDeath();
    }
    this.updateFishing(dt, Math.hypot(intent.x, intent.z) > 0.3 || intent.jump);
    this.mana = Math.min(this.maxMana, this.mana + dt * (this.env.night > 0.5 ? 2 : 1) * (this.skills.has('mente') ? 1.5 : 1));
    this.updateAbilities(dt, this.frameHours);
    if (this.settings.godMode && !p.dead) this.godHeal();
    this.updateArchery(dt);
    // fell off the sky island: the sea catches you, the portal pulls you back
    if (this.flags.has('reached_sky') && p.pos.y < SANCTUARY.y - 40 && Math.hypot(p.pos.x - SANCTUARY.x, p.pos.z - SANCTUARY.z) < 40) {
      this.player.damage(10);
      this.player.teleport(this.sanct.arrival.x, this.sanct.arrival.z, Math.PI / 2);
      this.camRig.snap(this.player.pos);
      this.hud.toast('Você caiu da beira… a luz do portal te puxou de volta.', 3);
    }
    // pending pick-ups (interact animation)
    if (this.pendingPick && p.action === 'interact' && p.actionT > 0.45) {
      const n = this.pendingPick.node;
      this.pendingPick = null;
      if (n.alive) this.applyGather(n);
    } else if (this.pendingPick && p.action !== 'interact') this.pendingPick = null;
    if (p.action !== 'gather') this.gatherTarget = this.gatherTarget && p.action === 'none' ? null : this.gatherTarget;

    this.camRig.update(dt, p.pos, { dx: lookDX, dy: lookDY, zoom: i.isDown('ShiftLeft') ? 0 : i.wheel }, this.env.waterLevel, (v) => p.rig.setHeadVisible(v));
    this.updateWorld(dt);
    this.updateHud();
    this.quests.update(this.questCtx());
    this.checkRegion();
    if (this.time - this.lastSave > 60) this.save(false);
  }

  private cameraFollow(dt: number, slowOrbit: boolean) {
    this.camRig.update(dt, this.player.pos, { dx: slowOrbit ? 0.02 * dt : 0, dy: 0, zoom: 0 }, this.env.waterLevel, (v) => this.player.rig.setHeadVisible(v));
  }

  private updateWorld(dt: number, ambientOnly = false) {
    const night = this.env.night;
    const p = this.player;
    // stream the endless world around the player (in the sky sanctuary, around the spot below it)
    const jumped = this.world.update(p.pos.x, p.pos.z);
    this.isleLife.update(p.pos.x, p.pos.z, this.time, jumped);
    this.contLife.update(p.pos.x, p.pos.z, this.time, jumped);
    this.resources.update(dt, this.time, night, p.pos);
    this.particles.update(dt, (x, z) => this.groundY(x, z));
    this.grass.mesh.visible = !this.inSky;
    this.fauna.update(dt, this.time, night, this.env.rain);
    this.seaLife?.update(dt, this.time, night, this.env.waterLevel);
    this.npc.update(dt, this.days, p.pos, this.env.waterLevel);
    this.manuella.update(dt, p.pos);
    this.manuella.object.visible = this.manuella.pos.distanceTo(p.pos) < 110 || this.state === 'menu';
    if (!p.mounted) this.horse.update(dt, this.env.waterLevel, null, p.pos);
    {
      // grass carpet follows the camera, biased forward so the view ahead is full
      const cam = this.camera.position, fwd = new THREE.Vector3();
      this.camera.getWorldDirection(fwd);
      fwd.y = 0; fwd.normalize().multiplyScalar(this.grass.uniforms.uRadius.value * 0.35);
      this.grass.update(new THREE.Vector3(cam.x + fwd.x, 0, cam.z + fwd.z), this.env.waterLevel);
    }
    this.npc.object.visible = this.state === 'menu' || this.state === 'intro' || this.npc.pos.distanceTo(p.pos) < 90;
    if (!ambientOnly) {
      for (const c of this.crabs) {
        if (c === this.lair.dragon) continue; // updated by its lair below
        if (c === this.sentinel) {
          // the sentinel stands on the sky island and only wakes with the pillars
          if (!this.sentinelAwake && c.alive) { c.object.visible = false; continue; }
          const sg = (x: number, z: number) => this.sanct.groundAt(x, z) ?? SANCTUARY.y;
          c.object.visible = c.alive || c.object.visible;
          c.nightBoost = 1;
          c.update(dt, p.pos, !p.dead, this.collision, sg, c.alive && this.worldLive && this.inSky);
          // keep it on the island
          const dx = c.pos.x - SANCTUARY.x, dz = c.pos.z - SANCTUARY.z, d = Math.hypot(dx, dz);
          if (d > SANCTUARY.radius - 2) { c.pos.x = SANCTUARY.x + dx / d * (SANCTUARY.radius - 2); c.pos.z = SANCTUARY.z + dz / d * (SANCTUARY.radius - 2); }
          continue;
        }
        if (!c.alive) {
          if (this.time > c.respawnAt && c.pos.distanceTo(p.pos) > 30) c.revive();
          c.update(dt, p.pos, false, this.collision, (x, z) => heightAt(x, z), false);
          continue;
        }
        const near = c.pos.distanceTo(p.pos) < 85;
        c.object.visible = near;
        if (!near && c.state === 'disguised') continue;
        const submerged = this.env.waterLevel - heightAt(c.pos.x, c.pos.z) > (c.guardian ? 1.3 : 0.8) && c.state === 'disguised';
        c.nightBoost = night > 0.5 ? 1.5 : 1;
        if (c instanceof Creature) c.aggroRange = night > 0.5 ? c.spec.aggroNight : c.spec.aggroDay;
        c.update(dt, p.pos, !p.dead, this.collision, (x, z) => heightAt(x, z), !submerged && this.worldLive, this.env.waterLevel);
      }
      const g = this.guardian, sn = this.sentinel;
      const snEngaged = this.sentinelAwake && sn.alive && sn.pos.distanceTo(p.pos) < 30;
      const dr = this.lair.dragon;
      this.lair.update(dt, this.time, p.pos, !p.dead, this.collision, this.worldLive);
      dr.nightBoost = night > 0.5 ? 1.25 : 1;
      const drEngaged = dr.engaged && dr.pos.distanceTo(p.pos) < 30;
      const engaged = snEngaged || drEngaged || (g.alive && g.state !== 'disguised' && g.state !== 'idle' && g.pos.distanceTo(p.pos) < 25);
      this.hud.foe(this.foeInFight(p.pos, snEngaged ? sn : drEngaged ? dr : engaged ? g : null, dt));
      if (engaged) this.combatTimer = 4;
      this.combatTimer = Math.max(0, this.combatTimer - dt);
    }
    // lights by time of day
    const s = this.structures;
    const flick = 0.85 + Math.sin(this.time * 13) * 0.08 + Math.sin(this.time * 7.3) * 0.07;
    const fireNews = this.fires.update(ambientOnly ? 0 : this.frameHours, this.time, this.env.waterLevel, p.pos, night,
      (at) => this.particles.burst(at, 1, 0xffa040, { speed: 0.3, up: 2.2, size: 0.04, gravity: -0.5, life: 1.6 }));
    for (const m of fireNews) this.hud.message(`${glyph('lenha')} ${m}`);
    if (this.sanct.group.visible) this.sanct.update(this.time, this.inSky);
    this.motes.update(dt, this.time, this.camera.position, night, this.inSky);
    this.biomeWx.update(dt, this.time, p.pos.x, p.pos.z, heightAt(p.pos.x, p.pos.z), this.camera.position, this.env.rain, 1 - night);
    this.env.snow = this.inSky ? 0 : this.biomeWx.snow;
    this.env.heat = this.inSky ? 0 : this.biomeWx.heat;
    s.lantern.light.intensity = night * 5 * flick;
    (s.lantern.glass.material as THREE.MeshStandardMaterial).emissiveIntensity = 0.3 + night * 2.5;
    this.decorGlow.emissiveIntensity = night * 1.6;
    // the night-only fragment
    const f2 = s.fragments[2];
    if (!this.flags.has('frag_2')) { f2.mesh.visible = night > 0.45; f2.light.intensity = night > 0.45 ? 3 * night : 0; }
    for (const f of s.fragments) if (f.mesh.visible) { f.mesh.children[0].rotation.y += dt * 0.6; f.mesh.children[0].position.y = Math.sin(this.time * 2 + f.id) * 0.06; }
    for (const p of this.pools) p.mesh.visible = this.env.waterLevel < p.level - 0.02;
    // boat bobs on the tide
    s.boats.forEach((b, i) => {
      b.position.y = this.env.waterLevel + Math.sin(this.time * 0.8 + i * 2) * 0.07;
      b.rotation.z = Math.sin(this.time * 0.6 + i) * 0.035;
      b.rotation.x = Math.sin(this.time * 0.5 + i) * 0.02;
    });
    if (s.waterfall) { s.waterfall.mat.uniforms.uTime.value = this.time; s.waterfall.mat.uniforms.uLight.value.copy(this.env.atmo.hemiSky).multiplyScalar(0.6 + (1 - night) * 0.5); }
    if (Math.random() < dt * 10 && s.waterfall) this.particles.burst(s.waterfall.base.clone().add(new THREE.Vector3((Math.random() - 0.5) * 2, 0, (Math.random() - 0.5) * 2)), 1, 0xf4ffff, { speed: 1.2, up: 2.5, size: 0.07, life: 0.7 });
    this.updateDoor(dt);
  }

  private updateHud() {
    const p = this.player;
    this.hud.bars(p.hp, p.maxHp, p.stamina, p.maxStamina, this.prog.level, this.prog.xp, xpForLevel(this.prog.level), this.mana, this.maxMana);
    this.updateMinimap();
    // text widgets refresh at ~12 Hz (DOM writes are the costly part of the HUD)
    if (this.time - this.hudTick < 0.08) return;
    this.hudTick = this.time;
    this.hud.setClock(formatClock(this.days), Math.floor(this.days), tideName(this.days), moonPhaseName(this.days), this.env.night > 0.5);
    const q = this.quests.current;
    const ctx = this.questCtx();
    this.hud.setQuest(q.title, q.detail(ctx));
    const markers: CompassMarker[] = [];
    const mk = q.marker?.(ctx);
    if (mk) markers.push({ x: mk[0], z: mk[1], label: q.title, kind: 'poi' });
    markers.push({ x: POI.campfire[0], z: POI.campfire[1], label: 'Acampamento', kind: 'home' });
    for (const m of this.marks) markers.push({ x: m.x, z: m.z, label: m.label, kind: 'mark', icon: glyph(MARK_TYPES[m.type].glyph) });
    this.hud.compass(this.camRig.aimYaw, markers, p.pos.x, p.pos.z);
    this.hud.hotbarUpdate(p.equipped, (t) => this.owns(t));
    this.hud.curesUpdate(trayCures(this.wheelSlots), (id) => this.inv.count(id));
    // ruins reached at low tide
    if (!this.flags.has('reached_ruins') && Math.hypot(p.pos.x - POI.plaza[0], p.pos.z - POI.plaza[1]) < 22 && this.env.waterLevel < -0.2) this.flags.add('reached_ruins');
  }

  private updateMinimap() {
    const p = this.player, q = this.quests.current;
    const markers: MapMarker[] = [...this.characterMarkers(), { x: POI.campfire[0], z: POI.campfire[1], label: 'Acampamento', color: '#f6b08f', icon: 'chama' }];
    for (const m of this.marks) markers.push({ x: m.x, z: m.z, label: m.label, color: MARK_TYPES[m.type].color, icon: MARK_TYPES[m.type].glyph });
    const mk = q.marker?.(this.questCtx());
    if (mk) markers.push({ x: mk[0], z: mk[1], label: q.title, color: '#f2665a' });
    this.minimap.update({
      waterLevel: this.env.waterLevel, px: p.pos.x, pz: p.pos.z, playerYaw: p.yaw, camYaw: this.camRig.aimYaw,
      markers, time: formatClock(this.days), hour: hourOf(this.days), moonPhase: moonPhase(this.days),
      moonName: moonPhaseName(this.days), night: this.env.night,
      tide: tideLevel(this.days), tideAmp: tideAmplitude(this.days), tideRising: tideLevel(this.days + 0.004) > tideLevel(this.days), tideName: tideName(this.days),
    });
  }

  private checkRegion() {
    const p = this.player.pos;
    this.explored.walk(p.x, p.z);
    const home = REGIONS.find((rg) => Math.hypot(p.x - rg.center[0], p.z - rg.center[1]) < rg.radius);
    // beyond the starting island: the procedural islands of the archipelago
    const isle = home ? null : isleOf(p.x, p.z, 0.95);
    const r = home ?? (isle ? { id: isle.id, name: isle.name, subtitle: isle.subtitle } : contRegionAt(p.x, p.z) ?? undefined);
    const id = r?.id ?? '';
    if (id && id !== this.currentRegion) {
      if (!this.discovered.has(id)) {
        this.discovered.add(id);
        this.prog.gain('exploracao', 25);
        this.audio.quest();
      }
      this.hud.showRegion(r!.name, r!.subtitle);
    }
    this.currentRegion = id;
  }

  private updatePhoto(dt: number) {
    const i = this.input;
    const c = this.photoCam;
    c.yaw -= i.mouseDX * 0.002 * this.settings.sensitivity;
    c.pitch = clamp(c.pitch - i.mouseDY * 0.002 * this.settings.sensitivity * (this.settings.invertY ? -1 : 1), -1.4, 1.4);
    const fwd = new THREE.Vector3(Math.sin(c.yaw) * Math.cos(c.pitch), Math.sin(c.pitch), Math.cos(c.yaw) * Math.cos(c.pitch));
    const right = new THREE.Vector3(-Math.cos(c.yaw), 0, Math.sin(c.yaw));
    const sp = (i.isDown('ShiftLeft') ? 18 : 5) * dt;
    if (i.isDown('KeyW')) c.pos.addScaledVector(fwd, sp);
    if (i.isDown('KeyS')) c.pos.addScaledVector(fwd, -sp);
    if (i.isDown('KeyA')) c.pos.addScaledVector(right, sp);
    if (i.isDown('KeyD')) c.pos.addScaledVector(right, -sp);
    if (i.isDown('Space')) c.pos.y += sp;
    if (i.isDown('ControlLeft') || i.isDown('KeyC')) c.pos.y -= sp;
    // keep within a sane radius of the player
    const off = c.pos.clone().sub(this.player.pos);
    if (this.photoClamp && off.length() > 60) c.pos.copy(this.player.pos).addScaledVector(off.normalize(), 60);
    c.pos.y = Math.max(c.pos.y, heightAt(c.pos.x, c.pos.z) + 0.3);
    this.camera.position.copy(c.pos);
    this.camera.lookAt(c.pos.clone().add(fwd));
    this.player.rig.setHeadVisible(true);
    this.player.update(0.0001, { x: 0, z: 0, sprint: false, jump: false, crouch: false, aimYaw: 0 }, this.env.waterLevel);
    this.updateWorld(dt);
  }

  private updateAudio(dt: number) {
    if (!this.audio.ready) return;
    const cam = this.camera.position;
    const dir = new THREE.Vector3(); this.camera.getWorldDirection(dir);
    // how much sea is around the listener
    let sea = 0;
    for (let k = 0; k < 8; k++) {
      const a = (k / 8) * Math.PI * 2;
      if (heightAt(cam.x + Math.cos(a) * 25, cam.z + Math.sin(a) * 25) < this.env.waterLevel) sea++;
    }
    const wf = this.structures.waterfall;
    this.audio.update(dt, {
      listener: { x: cam.x, y: cam.y, z: cam.z, fx: dir.x, fz: dir.z },
      ocean: lerp(0.15, 1, sea / 8), wind: clamp((cam.y - 5) / 30, 0, 1), rain: this.env.rain, night: this.env.night,
      combat: this.combatTimer > 0 && this.worldLive,
      fire: { x: this.structures.campfire.pos.x, y: this.structures.campfire.pos.y + 0.5, z: this.structures.campfire.pos.z },
      waterfall: wf ? { x: wf.base.x, y: wf.base.y + 2, z: wf.base.z } : null,
      underwater: this.underwater > 0.5,
    });
  }

  // ======================= god mode (testing; panel in the pause menu) =======================
  /** full life, energy, mana and air; can't be hurt; spells ready */
  private godHeal() {
    const p = this.player;
    p.hp = p.maxHp; p.stamina = p.maxStamina; p.staminaLock = 0; p.exhausted = false;
    p.breath = SWIM.maxBreath;
    this.mana = this.maxMana;
    if (this.settings.godMode) for (const a of ABILITY_ORDER) this.cooldowns[a] = 0;
  }
  private godGiveAll() {
    const notify = this.inv.onChange;
    this.inv.onChange = () => {}; // no pick-up feed for thirty items at once
    for (const [id, n] of godKit()) { const have = this.inv.count(id); if (have < n) this.inv.add(id, n - have); }
    this.inv.onChange = notify;
    this.applySkills();
    this.hud.hotbarUpdate(this.player.equipped, (t) => this.owns(t));
    this.hud.curesUpdate(trayCures(this.wheelSlots), (id) => this.inv.count(id));
    this.audio.quest();
    this.hud.toast('Todos os itens e ferramentas na mochila.', 2.5);
    this.panels.render();
  }
  private godRevealMap() {
    this.explored.reveal(0, -1900, 4700); // the island, the whole home continent and the sea around it
    for (const r of REGIONS) this.discovered.add(r.id);
    for (const r of [...KNOWN_REGIONS, LAKE, RIVER, VOLCANO]) this.discovered.add(r.id);
    this.audio.quest();
    this.hud.toast('Mapa revelado: sem nuvens e com todos os nomes.', 2.5);
    this.save(false);
  }
  private godTeleport(x: number, z: number) {
    const p = this.player;
    if (p.mounted) this.dismount();
    p.teleport(x, z);
    this.world.prime(x, z);
    this.camRig.snap(p.pos);
    this.closePanel();
    const place = GOD_PLACES.find((g) => Math.hypot(g.x - x, g.z - z) < 1);
    this.hud.toast(place ? `Teleportado: <b>${place.name}</b>` : `Teleportado para ${Math.round(x)}, ${Math.round(z)}`, 2);
  }

  // ======================= dev / test hooks =======================
  debug() {
    return {
      game: this,
      step: (sec = 1, fps = 30) => { for (let t = 0; t < sec; t += 1 / fps) this.frame(1 / fps); return this.state; },
      setHour: (h: number) => { this.days = Math.floor(this.days) + h / 24; this.frame(0.016); return formatClock(this.days); },
      setDay: (d: number) => { this.days = d; this.frame(0.016); return { clock: formatClock(this.days), tide: tideLevel(this.days).toFixed(2), amp: tideAmplitude(this.days).toFixed(2), moon: moonPhaseName(this.days) }; },
      teleport: (x: number, z: number, yaw?: number) => { this.player.teleport(x, z, yaw); this.camRig.snap(this.player.pos); this.frame(0.016); return this.player.pos.toArray(); },
      view: (pos: [number, number, number], look: [number, number, number]) => { this.state = 'photo'; this.photoClamp = false; this.photoCam.pos.set(...pos); const d = new THREE.Vector3(...look).sub(new THREE.Vector3(...pos)).normalize(); this.photoCam.yaw = Math.atan2(d.x, d.z); this.photoCam.pitch = Math.asin(d.y); this.frame(0.016); },
      cam: (yaw: number, pitch: number, dist?: number) => { this.camRig.yaw = yaw; this.camRig.pitch = pitch; if (dist) this.camRig.distance = dist; this.frame(0.016); },
      shot: async (name: string) => { const url = this.pipeline.capture(); await fetch(`/__shot?name=${encodeURIComponent(name)}`, { method: 'POST', body: url }); return name; },
      give: (id: ItemId, n = 1) => this.inv.add(id, n),
      key: (code: string) => { this.input.virtualKey(code, true); this.frame(0.016); this.input.virtualKey(code, false); this.frame(0.016); },
      flag: (f: string) => this.flags.add(f),
      info: () => ({ state: this.state, pos: this.player.pos.toArray().map((v) => +v.toFixed(2)), clock: formatClock(this.days), tide: +this.env.waterLevel.toFixed(2), hp: this.player.hp, quest: this.quests.current.id, fps: +this.fps.value.toFixed(1), calls: this.pipeline.renderer.info.render.calls, tris: this.pipeline.renderer.info.render.triangles }),
      quests: QUESTS.map((q) => q.id),
    };
  }
}

/** Human-readable GPU the browser is actually using (helps spot laptops running on the integrated GPU). */
function gpuName(gl: WebGLRenderingContext | WebGL2RenderingContext): string {
  try {
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const raw = String(ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER));
    const name = raw.replace(/^ANGLE \([^,]+,\s*/, '').split(/ \(0x| Direct3D| vs_| OpenGL|,/)[0].replace(/\((R|TM)\)/g, '').replace(/\s+/g, ' ').trim();
    return /intel|uhd|iris/i.test(name) ? `${name} — integrada (mais lenta)` : name;
  } catch { return 'desconhecida'; }
}
