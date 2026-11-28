// Pure world-cycle math: day/night, moon phase and tides. No Three.js here so it can be unit tested.
import { TAU } from '../core/math';

export const CYCLES = {
  /** Real seconds per game day (open decision in the GDD: 16 min chosen for the prototype). */
  dayLengthSec: 960,
  /** Lunar cycle length in game days (GDD proposal: 8). */
  moonDays: 8,
  /** Hour of the first high tide (two tides per day, 12h period). */
  highTideHour: 11,
  minAmp: 0.6,
  maxAmp: 1.6,
};

export const hourOf = (days: number) => (((days % 1) + 1) % 1) * 24;
/** 0 = lua nova, 0.5 = lua cheia */
export const moonPhase = (days: number) => (((days / CYCLES.moonDays) % 1) + 1) % 1;
/** Spring tides at new and full moon, neap tides at the quarters. */
export const tideAmplitude = (days: number) =>
  CYCLES.minAmp + (CYCLES.maxAmp - CYCLES.minAmp) * Math.abs(Math.cos(TAU * moonPhase(days)));
export const tideLevel = (days: number) => tideAmplitude(days) * Math.cos((TAU * (hourOf(days) - CYCLES.highTideHour)) / 12);

/** Days until the next local tide minimum (search forward, 5 game-minute steps). */
export function daysUntilLowTide(days: number): number {
  const step = 5 / 1440;
  let prev = tideLevel(days);
  let falling = tideLevel(days + step) < prev;
  for (let t = step; t < 1; t += step) {
    const v = tideLevel(days + t);
    if (falling && v > prev) return t - step;
    if (v < prev) falling = true;
    prev = v;
  }
  return 0.5;
}
export function daysUntilHour(days: number, hour: number): number {
  const h = hourOf(days);
  let dh = hour - h;
  if (dh <= 0.01) dh += 24;
  return dh / 24;
}

export function moonPhaseName(days: number): string {
  const p = moonPhase(days);
  const names = ['Lua nova', 'Lua crescente', 'Quarto crescente', 'Crescente gibosa', 'Lua cheia', 'Minguante gibosa', 'Quarto minguante', 'Lua minguante'];
  return names[Math.round(p * 8) % 8];
}
export function tideName(days: number): string {
  const lvl = tideLevel(days), next = tideLevel(days + 0.004);
  const amp = tideAmplitude(days);
  const spring = amp > 1.35 ? ' (maré viva)' : amp < 0.85 ? ' (maré morta)' : '';
  if (lvl > amp * 0.75) return 'Maré alta' + spring;
  if (lvl < -amp * 0.75) return 'Maré baixa' + spring;
  return (next > lvl ? 'Maré enchendo' : 'Maré vazando') + spring;
}

/** Sun elevation in radians-ish units (-1..1 as sin of angle). Sunrise 6h, sunset 18h. */
export const sunElevation = (days: number) => Math.sin((TAU * (hourOf(days) - 6)) / 24);
export const isNight = (days: number) => sunElevation(days) < -0.05;

export function formatClock(days: number): string {
  const h = hourOf(days);
  const hh = Math.floor(h), mm = Math.floor((h - hh) * 60);
  return `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
}
