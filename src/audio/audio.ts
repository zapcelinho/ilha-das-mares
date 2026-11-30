// Fully procedural audio (Web Audio API): ambience, foley, UI and a generative adaptive score.
// No external audio files — everything is synthesized, so there are no licensing concerns.
import type { Surface } from '../world/terrain';

type Bus = 'music' | 'sfx' | 'amb';

export interface AudioParams {
  listener: { x: number; y: number; z: number; fx: number; fz: number };
  ocean: number; wind: number; rain: number; night: number; combat: boolean;
  fire: { x: number; y: number; z: number }; waterfall: { x: number; y: number; z: number } | null;
  underwater: boolean;
}

const PENTA = [0, 2, 4, 7, 9];
const mtof = (m: number) => 440 * Math.pow(2, (m - 69) / 12);

export class AudioEngine {
  ctx: AudioContext | null = null;
  private master!: GainNode;
  private buses!: Record<Bus, GainNode>;
  private noise!: { white: AudioBuffer; pink: AudioBuffer; brown: AudioBuffer };
  private ocean?: { gain: GainNode; filter: BiquadFilterNode };
  private wind?: { gain: GainNode; filter: BiquadFilterNode };
  private rain?: { gain: GainNode };
  private firePanner?: PannerNode;
  private fireGain?: GainNode;
  private fallPanner?: PannerNode;
  private fallGain?: GainNode;
  private lowpass!: BiquadFilterNode;
  private nextBird = 0; private nextCricket = 0; private nextCrackle = 0; private nextBar = 0; private nextNote = 0;
  private chordIdx = 0;
  private time = 0;
  private combatLevel = 0;
  private nextBeat = 0;
  volumes = { master: 0.8, music: 0.55, sfx: 0.8, amb: 0.8, muted: false };
  musicIntensity = 1; // menu / cinematic can lift it

  get ready() { return !!this.ctx && this.ctx.state === 'running'; }

  /** Must be called from a user gesture. */
  async start() {
    if (this.ctx) { if (this.ctx.state !== 'running') await this.ctx.resume(); return; }
    const ctx = new AudioContext();
    this.ctx = ctx;
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -14; comp.ratio.value = 3;
    this.lowpass = ctx.createBiquadFilter();
    this.lowpass.type = 'lowpass'; this.lowpass.frequency.value = 20000;
    this.master = ctx.createGain();
    this.master.connect(this.lowpass).connect(comp).connect(ctx.destination);
    this.buses = { music: ctx.createGain(), sfx: ctx.createGain(), amb: ctx.createGain() };
    for (const b of Object.values(this.buses)) b.connect(this.master);
    this.noise = { white: this.makeNoise('white'), pink: this.makeNoise('pink'), brown: this.makeNoise('brown') };
    this.applyVolumes();
    // ocean
    {
      const src = this.loop(this.noise.brown);
      const filter = ctx.createBiquadFilter(); filter.type = 'lowpass'; filter.frequency.value = 500;
      const gain = ctx.createGain(); gain.gain.value = 0;
      src.connect(filter).connect(gain).connect(this.buses.amb);
      this.ocean = { gain, filter };
    }
    // wind
    {
      const src = this.loop(this.noise.pink);
      const filter = ctx.createBiquadFilter(); filter.type = 'bandpass'; filter.frequency.value = 500; filter.Q.value = 0.7;
      const gain = ctx.createGain(); gain.gain.value = 0;
      src.connect(filter).connect(gain).connect(this.buses.amb);
      this.wind = { gain, filter };
    }
    // rain
    {
      const src = this.loop(this.noise.white);
      const hp = ctx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 1400;
      const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 7000;
      const gain = ctx.createGain(); gain.gain.value = 0;
      src.connect(hp).connect(lp).connect(gain).connect(this.buses.amb);
      this.rain = { gain };
    }
    // campfire (positional)
    {
      this.firePanner = this.panner(4, 30);
      this.fireGain = ctx.createGain(); this.fireGain.gain.value = 0.25;
      const src = this.loop(this.noise.brown);
      const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 300;
      src.connect(f).connect(this.fireGain).connect(this.firePanner).connect(this.buses.amb);
    }
    // waterfall (positional)
    {
      this.fallPanner = this.panner(6, 70);
      this.fallGain = ctx.createGain(); this.fallGain.gain.value = 0.55;
      const src = this.loop(this.noise.pink);
      const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 900; f.Q.value = 0.4;
      src.connect(f).connect(this.fallGain).connect(this.fallPanner).connect(this.buses.amb);
    }
  }

  private panner(ref: number, max: number) {
    const p = this.ctx!.createPanner();
    p.panningModel = 'HRTF'; p.distanceModel = 'inverse'; p.refDistance = ref; p.maxDistance = max; p.rolloffFactor = 1.4;
    return p;
  }

  applyVolumes() {
    if (!this.ctx) return;
    const v = this.volumes;
    const t = this.ctx.currentTime;
    this.master.gain.setTargetAtTime(v.muted ? 0 : v.master, t, 0.05);
    this.buses.music.gain.setTargetAtTime(v.music * 0.5, t, 0.05);
    this.buses.sfx.gain.setTargetAtTime(v.sfx, t, 0.05);
    this.buses.amb.gain.setTargetAtTime(v.amb, t, 0.05);
  }

  private makeNoise(kind: 'white' | 'pink' | 'brown'): AudioBuffer {
    const ctx = this.ctx!;
    const len = ctx.sampleRate * 3;
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = buf.getChannelData(0);
    let b0 = 0, b1 = 0, b2 = 0, last = 0;
    for (let i = 0; i < len; i++) {
      const w = Math.random() * 2 - 1;
      if (kind === 'white') d[i] = w * 0.5;
      else if (kind === 'pink') { b0 = 0.99765 * b0 + w * 0.099; b1 = 0.963 * b1 + w * 0.2965; b2 = 0.57 * b2 + w * 1.0527; d[i] = (b0 + b1 + b2 + w * 0.1848) * 0.12; }
      else { last = (last + 0.02 * w) / 1.02; d[i] = last * 3.2; }
    }
    return buf;
  }
  private loop(buf: AudioBuffer) {
    const s = this.ctx!.createBufferSource();
    s.buffer = buf; s.loop = true; s.start(0, Math.random() * 2);
    return s;
  }

  // ---------- primitive voices ----------
  private env(g: GainNode, t: number, a: number, peak: number, d: number) {
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak), t + a);
    g.gain.exponentialRampToValueAtTime(0.0001, t + a + d);
  }
  private tone(freq: number, dur: number, opts: { type?: OscillatorType; gain?: number; bus?: Bus; attack?: number; slide?: number; when?: number; detune?: number; filter?: number } = {}) {
    if (!this.ctx) return;
    const ctx = this.ctx;
    const t = opts.when ?? ctx.currentTime;
    const o = ctx.createOscillator();
    o.type = opts.type ?? 'sine';
    o.frequency.setValueAtTime(freq, t);
    if (opts.slide) o.frequency.exponentialRampToValueAtTime(Math.max(20, freq * opts.slide), t + dur);
    if (opts.detune) o.detune.value = opts.detune;
    const g = ctx.createGain();
    this.env(g, t, opts.attack ?? 0.005, opts.gain ?? 0.3, dur);
    let node: AudioNode = o;
    if (opts.filter) { const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = opts.filter; o.connect(f); node = f; }
    node.connect(g).connect(this.buses[opts.bus ?? 'sfx']);
    o.start(t); o.stop(t + (opts.attack ?? 0.005) + dur + 0.05);
  }
  private burst(dur: number, opts: { freq?: number; q?: number; type?: BiquadFilterType; gain?: number; bus?: Bus; when?: number; kind?: 'white' | 'pink' | 'brown'; attack?: number; sweep?: number } = {}) {
    if (!this.ctx) return;
    const ctx = this.ctx;
    const t = opts.when ?? ctx.currentTime;
    const s = ctx.createBufferSource();
    s.buffer = this.noise[opts.kind ?? 'white'];
    const f = ctx.createBiquadFilter();
    f.type = opts.type ?? 'bandpass'; f.frequency.setValueAtTime(opts.freq ?? 1000, t); f.Q.value = opts.q ?? 1;
    if (opts.sweep) f.frequency.exponentialRampToValueAtTime(opts.freq! * opts.sweep, t + dur);
    const g = ctx.createGain();
    this.env(g, t, opts.attack ?? 0.003, opts.gain ?? 0.3, dur);
    s.connect(f).connect(g).connect(this.buses[opts.bus ?? 'sfx']);
    s.start(t, Math.random() * 2); s.stop(t + dur + 0.1);
  }

  // ---------- foley ----------
  step(surface: Surface, strength: number) {
    const g = 0.08 + strength * 0.1;
    switch (surface) {
      case 'sand': this.burst(0.12, { freq: 900, q: 0.6, gain: g * 0.9, kind: 'pink' }); break;
      case 'grass': this.burst(0.1, { freq: 2600, q: 0.8, gain: g * 0.7 }); this.burst(0.06, { freq: 500, q: 1, gain: g * 0.5, kind: 'brown' }); break;
      case 'path': this.burst(0.09, { freq: 1300, q: 1.2, gain: g * 0.9, kind: 'pink' }); break;
      case 'rock': case 'stone': this.burst(0.05, { freq: 2400, q: 2.5, gain: g * 0.9 }); this.tone(180 + Math.random() * 40, 0.05, { gain: g * 0.4, type: 'triangle' }); break;
      case 'wood': this.tone(140 + Math.random() * 30, 0.09, { gain: g * 0.9, type: 'triangle', filter: 900 }); this.burst(0.04, { freq: 1800, gain: g * 0.3 }); break;
      case 'snow': {
        // crunch: a dull thump and two quick grainy squeaks
        const t = this.ctx?.currentTime ?? 0;
        this.burst(0.09, { freq: 450, q: 0.9, gain: g * 0.8, kind: 'brown' });
        this.burst(0.05, { freq: 3200, q: 1.6, gain: g * 0.45, kind: 'pink', when: t + 0.02 });
        this.burst(0.06, { freq: 2500, q: 1.4, gain: g * 0.35, kind: 'pink', when: t + 0.07 });
        break;
      }
      case 'water': this.burst(0.22, { freq: 1100, q: 0.7, gain: g * 1.2, sweep: 0.5 }); break;
    }
  }
  splash() { this.burst(0.5, { freq: 1500, q: 0.5, gain: 0.35, sweep: 0.3, kind: 'pink' }); this.tone(300, 0.2, { slide: 0.5, gain: 0.08 }); }
  land() { this.burst(0.12, { freq: 400, q: 0.8, gain: 0.25, kind: 'brown' }); }
  whoosh() { this.burst(0.25, { freq: 600, q: 1.5, gain: 0.18, sweep: 3, kind: 'pink', attack: 0.05 }); }
  chop() {
    this.tone(160, 0.16, { type: 'triangle', gain: 0.4, slide: 0.6, filter: 1200 });
    this.burst(0.08, { freq: 2200, q: 2, gain: 0.25 });
  }
  treeFall() {
    this.burst(1.2, { freq: 300, q: 0.6, gain: 0.35, kind: 'brown', attack: 0.3, sweep: 0.5 });
    this.burst(0.9, { freq: 3000, q: 0.5, gain: 0.12, attack: 0.2, kind: 'pink', when: (this.ctx?.currentTime ?? 0) + 0.3 });
    this.tone(70, 0.6, { gain: 0.4, slide: 0.6, when: (this.ctx?.currentTime ?? 0) + 1.1 });
  }
  mine() {
    this.tone(1400 + Math.random() * 300, 0.18, { type: 'triangle', gain: 0.18, slide: 0.95 });
    this.tone(2900, 0.08, { gain: 0.08 });
    this.burst(0.06, { freq: 3500, q: 3, gain: 0.25 });
  }
  denied() { this.tone(220, 0.12, { type: 'square', gain: 0.05, filter: 800 }); this.tone(180, 0.15, { type: 'square', gain: 0.05, filter: 800, when: (this.ctx?.currentTime ?? 0) + 0.09 }); }
  leaf() { this.burst(0.18, { freq: 3000, q: 0.7, gain: 0.2, kind: 'pink' }); }
  shell() { this.tone(2200, 0.1, { gain: 0.08 }); this.tone(3300, 0.08, { gain: 0.05, when: (this.ctx?.currentTime ?? 0) + 0.04 }); }
  pickup() {
    const t = this.ctx?.currentTime ?? 0;
    [76, 81, 88].forEach((n, i) => this.tone(mtof(n), 0.18, { gain: 0.09, type: 'sine', when: t + i * 0.05 }));
  }
  craft() {
    const t = this.ctx?.currentTime ?? 0;
    this.burst(0.1, { freq: 900, gain: 0.2, kind: 'pink' });
    [72, 76, 79, 84].forEach((n, i) => this.tone(mtof(n), 0.5, { gain: 0.08, type: 'triangle', when: t + 0.1 + i * 0.07 }));
  }
  eat() { this.burst(0.08, { freq: 1500, gain: 0.15, when: this.ctx?.currentTime }); this.burst(0.08, { freq: 1300, gain: 0.15, when: (this.ctx?.currentTime ?? 0) + 0.15 }); }
  hit() { this.tone(110, 0.15, { gain: 0.45, slide: 0.5, type: 'triangle' }); this.burst(0.1, { freq: 1800, q: 1.5, gain: 0.3 }); }
  shellHit() { this.tone(900, 0.12, { type: 'square', gain: 0.06, filter: 2500 }); this.burst(0.06, { freq: 3200, q: 3, gain: 0.25 }); }
  hurt() { this.tone(240, 0.22, { type: 'sawtooth', gain: 0.07, slide: 0.6, filter: 1200 }); this.burst(0.12, { freq: 600, gain: 0.25, kind: 'brown' }); }
  block() { this.tone(500, 0.12, { type: 'triangle', gain: 0.2 }); this.burst(0.05, { freq: 2600, gain: 0.2 }); }
  parry() {
    const t = this.ctx?.currentTime ?? 0;
    this.tone(1760, 0.5, { gain: 0.12, type: 'triangle' }); this.tone(2640, 0.4, { gain: 0.06, when: t + 0.02 });
    this.burst(0.08, { freq: 4000, gain: 0.3 });
  }
  crabClack() { this.burst(0.04, { freq: 2500, q: 6, gain: 0.25 }); this.burst(0.04, { freq: 2200, q: 6, gain: 0.2, when: (this.ctx?.currentTime ?? 0) + 0.07 }); }
  /** the dragon wakes or is hurt badly: a deep growl that rises and falls, with a breathy rasp on top */
  dragonRoar(scale = 1) {
    const t = this.ctx?.currentTime ?? 0;
    this.tone(70, 1.6 * scale, { type: 'sawtooth', gain: 0.3, attack: 0.25, slide: 0.55, filter: 420 });
    this.tone(104, 1.4 * scale, { type: 'sawtooth', gain: 0.18, attack: 0.3, slide: 0.6, filter: 650, detune: 12 });
    this.burst(1.5 * scale, { freq: 500, q: 0.8, gain: 0.35, kind: 'brown', attack: 0.25, sweep: 0.5 });
    this.burst(1.1 * scale, { freq: 1800, q: 0.7, gain: 0.08, kind: 'pink', attack: 0.3, sweep: 0.6, when: t + 0.1 });
  }
  /** one chunk of the fire breath (called every ~0.3 s while it lasts): roaring flame noise */
  dragonFire() {
    this.burst(0.42, { freq: 700, q: 0.5, gain: 0.32, kind: 'brown', attack: 0.04 });
    this.burst(0.36, { freq: 2600, q: 0.6, gain: 0.1, kind: 'pink', attack: 0.04 });
  }
  /** the intake before the fire: air rushing in */
  dragonInhale() { this.burst(0.9, { freq: 400, q: 0.7, gain: 0.18, kind: 'pink', attack: 0.6, sweep: 4 }); }
  /** a sleeping dragon's slow snore */
  dragonSnore() { this.burst(1.3, { freq: 180, q: 1.2, gain: 0.16, kind: 'brown', attack: 0.5, sweep: 0.7 }); }
  dragonBite() { this.burst(0.08, { freq: 900, q: 2, gain: 0.35 }); this.tone(90, 0.25, { type: 'triangle', gain: 0.3, slide: 0.5 }); }
  crabAlert() { this.tone(300, 0.3, { type: 'sawtooth', slide: 1.6, gain: 0.06, filter: 1500 }); this.crabClack(); }
  crabDie() { this.burst(0.6, { freq: 400, gain: 0.3, kind: 'brown', sweep: 0.4 }); this.tone(200, 0.6, { slide: 0.4, gain: 0.12, type: 'triangle' }); }
  uiHover() { this.tone(1800, 0.04, { gain: 0.025 }); }
  uiClick() { this.tone(900, 0.06, { gain: 0.06, type: 'triangle' }); this.tone(1350, 0.05, { gain: 0.04, when: (this.ctx?.currentTime ?? 0) + 0.03 }); }
  uiOpen() { this.burst(0.2, { freq: 1200, q: 0.8, gain: 0.08, kind: 'pink', sweep: 2 }); }
  quest() {
    const t = this.ctx?.currentTime ?? 0;
    [67, 71, 74, 79].forEach((n, i) => this.tone(mtof(n), 0.9, { gain: 0.09, type: 'triangle', when: t + i * 0.12 }));
    this.tone(mtof(43), 1.5, { gain: 0.12, when: t, attack: 0.05 });
  }
  levelUp() {
    const t = this.ctx?.currentTime ?? 0;
    [72, 76, 79, 84, 88].forEach((n, i) => this.tone(mtof(n), 0.6, { gain: 0.08, when: t + i * 0.08 }));
  }
  fragment() {
    const t = this.ctx?.currentTime ?? 0;
    [84, 91, 96, 103].forEach((n, i) => this.tone(mtof(n), 1.6, { gain: 0.06, when: t + i * 0.15, attack: 0.02 }));
    this.tone(mtof(48), 2.5, { gain: 0.1, attack: 0.4 });
  }
  door() {
    const t = this.ctx?.currentTime ?? 0;
    this.burst(4, { freq: 120, q: 0.5, gain: 0.5, kind: 'brown', attack: 1.2 });
    this.tone(mtof(36), 5, { gain: 0.2, attack: 1.5, type: 'sawtooth', filter: 400 });
    [60, 67, 72, 79, 84].forEach((n, i) => this.tone(mtof(n), 3, { gain: 0.05, when: t + 1.5 + i * 0.25, attack: 0.1 }));
  }
  /** two-note call whistle ("fiu-fiuuu"): pure tones with a breathy edge, delayed to match the hand reaching the lips */
  whistle(delay = 0.22) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime + delay;
    this.tone(1500, 0.16, { gain: 0.1, attack: 0.02, slide: 1.45, when: t });
    this.tone(1350, 0.42, { gain: 0.11, attack: 0.03, slide: 1.75, when: t + 0.22 });
    this.burst(0.16, { freq: 2400, q: 4, gain: 0.04, when: t });
    this.burst(0.42, { freq: 3000, q: 4, gain: 0.04, sweep: 1.6, when: t + 0.22 });
  }
  chest() { this.tone(220, 0.3, { type: 'triangle', slide: 1.4, gain: 0.15, filter: 800 }); this.pickup(); }

  // ---------- update: ambience + music ----------
  update(dt: number, p: AudioParams) {
    if (!this.ctx || this.ctx.state !== 'running') return;
    const ctx = this.ctx;
    const t = ctx.currentTime;
    this.time += dt;
    const L = ctx.listener;
    if (L.positionX) {
      L.positionX.setTargetAtTime(p.listener.x, t, 0.05); L.positionY.setTargetAtTime(p.listener.y, t, 0.05); L.positionZ.setTargetAtTime(p.listener.z, t, 0.05);
      L.forwardX.setTargetAtTime(p.listener.fx, t, 0.05); L.forwardY.setTargetAtTime(0, t, 0.05); L.forwardZ.setTargetAtTime(p.listener.fz, t, 0.05);
    }
    if (this.firePanner?.positionX) {
      this.firePanner.positionX.value = p.fire.x; this.firePanner.positionY.value = p.fire.y; this.firePanner.positionZ.value = p.fire.z;
    }
    if (this.fallPanner?.positionX && p.waterfall) {
      this.fallPanner.positionX.value = p.waterfall.x; this.fallPanner.positionY.value = p.waterfall.y; this.fallPanner.positionZ.value = p.waterfall.z;
    }
    // ocean swell
    const swell = 0.55 + 0.45 * Math.sin(this.time * 0.75) * Math.sin(this.time * 0.23 + 1);
    this.ocean!.gain.gain.setTargetAtTime(p.ocean * (0.25 + 0.35 * swell), t, 0.3);
    this.ocean!.filter.frequency.setTargetAtTime(350 + swell * 500, t, 0.3);
    this.wind!.gain.gain.setTargetAtTime(0.05 + p.wind * 0.18 + p.rain * 0.1, t, 0.5);
    this.wind!.filter.frequency.setTargetAtTime(380 + Math.sin(this.time * 0.13) * 160 + p.wind * 300, t, 0.5);
    this.rain!.gain.gain.setTargetAtTime(p.rain * 0.22, t, 0.5);
    this.lowpass.frequency.setTargetAtTime(p.underwater ? 600 : 20000, t, 0.1);

    // creatures
    if (this.time > this.nextBird && p.night < 0.4 && p.rain < 0.5) {
      this.nextBird = this.time + 1.5 + Math.random() * 4;
      const base = 2400 + Math.random() * 1600;
      const n = 2 + Math.floor(Math.random() * 4);
      for (let i = 0; i < n; i++) this.tone(base * (1 + Math.random() * 0.2), 0.07, { gain: 0.025 * (1 - p.night), slide: 1.3 + Math.random() * 0.4, bus: 'amb', when: t + i * 0.11 });
      if (p.ocean > 0.5 && Math.random() < 0.3) this.tone(900, 0.35, { type: 'sawtooth', gain: 0.015, slide: 0.7, filter: 2000, bus: 'amb' }); // gull
    }
    if (this.time > this.nextCricket && p.night > 0.5 && p.rain < 0.5) {
      this.nextCricket = this.time + 0.4 + Math.random() * 0.9;
      const f = 4200 + Math.random() * 600;
      for (let i = 0; i < 3; i++) this.tone(f, 0.035, { gain: 0.012 * p.night, bus: 'amb', when: t + i * 0.06 });
    }
    if (this.time > this.nextCrackle) {
      this.nextCrackle = this.time + 0.05 + Math.random() * 0.3;
      if (this.fireGain && this.firePanner) {
        const s = ctx.createBufferSource(); s.buffer = this.noise.white;
        const f = ctx.createBiquadFilter(); f.type = 'highpass'; f.frequency.value = 2500;
        const g = ctx.createGain(); this.env(g, t, 0.001, 0.15 + Math.random() * 0.2, 0.03);
        s.connect(f).connect(g).connect(this.firePanner);
        s.start(t, Math.random() * 2); s.stop(t + 0.06);
      }
    }
    this.updateMusic(p);
  }

  private updateMusic(p: AudioParams) {
    const ctx = this.ctx!;
    const t = ctx.currentTime;
    this.combatLevel += ((p.combat ? 1 : 0) - this.combatLevel) * 0.02;
    const night = p.night;
    // chord progression (I – vi – IV – V feel, in D major / B minor at night)
    const root = night > 0.5 ? 59 - 12 : 62 - 12;
    const prog = night > 0.5 ? [[0, 3, 7], [-4, 0, 3], [-2, 2, 5], [-5, -1, 2]] : [[0, 4, 7], [-3, 0, 4], [-7, -3, 0], [-5, -1, 2]];
    const barLen = night > 0.5 ? 6.4 : 4.8;
    if (t > this.nextBar - 0.05) {
      if (this.nextBar < t) this.nextBar = t + 0.05;
      const chord = prog[this.chordIdx % prog.length];
      this.chordIdx++;
      for (const n of chord) {
        const f = mtof(root + 12 + n);
        this.tone(f, barLen * 0.95, { type: 'triangle', gain: 0.045 * this.musicIntensity, attack: 1.2, bus: 'music', when: this.nextBar, filter: 900 });
        this.tone(f * 1.003, barLen * 0.95, { type: 'sine', gain: 0.04 * this.musicIntensity, attack: 1.5, bus: 'music', when: this.nextBar });
      }
      this.tone(mtof(root + chord[0]), barLen, { type: 'sine', gain: 0.07 * this.musicIntensity, attack: 0.6, bus: 'music', when: this.nextBar });
      this.nextBar += barLen;
    }
    // sparse kalimba-like melody
    if (t > this.nextNote) {
      const gap = night > 0.5 ? 0.9 : 0.6;
      this.nextNote = t + gap * (1 + Math.floor(Math.random() * 3));
      if (Math.random() < 0.55) {
        const deg = PENTA[Math.floor(Math.random() * PENTA.length)] + (Math.random() < 0.3 ? 12 : 0);
        const f = mtof(root + 24 + deg + (night > 0.5 ? -3 : 0));
        this.tone(f, 1.2, { type: 'sine', gain: 0.05 * this.musicIntensity, bus: 'music' });
        this.tone(f * 2, 0.5, { type: 'sine', gain: 0.012 * this.musicIntensity, bus: 'music' });
      }
    }
    // combat pulse
    if (this.combatLevel > 0.1 && t > this.nextBeat) {
      this.nextBeat = t + 0.42;
      this.tone(60, 0.18, { gain: 0.25 * this.combatLevel, slide: 0.5, bus: 'music' });
      this.burst(0.05, { freq: 6000, q: 1, gain: 0.04 * this.combatLevel, bus: 'music', when: t + 0.21 });
    }
  }
}
