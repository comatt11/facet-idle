/**
 * Bolts (T5 owns): the shot clock per turret, bolt segments and muzzle
 * flashes. Burst fire above the visible rate, bolt thickening, crit bolts and
 * socket colours land here. Hits are computed from time, so hundreds of
 * turrets cost O(n) arithmetic per frame.
 */
import type { TurretPlace } from '../layout';
import type { BatteryLook } from '../look';

/** Fraction of the shot cycle at which the bolt leaves the muzzle; it lands at 1. */
export const FIRE_AT = 0.7;
const MUZZLE_FLASH = 0.06;

/** Golden-ratio phase per turret: neighbours never fire together. */
export const turretPhase = (i: number): number => (i * 0.6180339887) % 1;

/** Cycle position of turret i at time tS: integer part counts shots landed. */
export const turretCycle = (i: number, tS: number, periodS: number): number =>
  tS / periodS + turretPhase(i);

/** A square flash: centre x, y and half-size. */
export type Flash = [number, number, number];

/** Bolt length in CSS px at a pixel size. */
export const boltLength = (pixel: number): number => Math.max(4, 5 * pixel);

/**
 * Add turret t's bolt at cycle fraction u (when in flight) to `bolts`, and its
 * muzzle flash just after it fires.
 */
export function addBolt(
  t: TurretPlace,
  u: number,
  pixel: number,
  bolts: Path2D,
  flashes: Flash[],
): void {
  if (u < FIRE_AT) return;
  const len = boltLength(pixel);
  const k = (u - FIRE_AT) / (1 - FIRE_AT);
  const d = t.muzzle + (t.hit - t.muzzle) * k;
  const x = t.px + t.dx * d;
  const y = t.py + t.dy * d;
  bolts.moveTo(x - t.dx * len, y - t.dy * len);
  bolts.lineTo(x, y);
  if (u < FIRE_AT + MUZZLE_FLASH) {
    flashes.push([t.px + t.dx * t.muzzle, t.py + t.dy * t.muzzle, 1.5 * pixel]);
  }
}

/** Stroke every bolt: a coloured body with a white core. */
export function strokeBolts(
  fx: CanvasRenderingContext2D,
  bolts: Path2D,
  _look: BatteryLook,
  pixel: number,
): void {
  fx.lineCap = 'butt';
  fx.strokeStyle = '#9b6bff';
  fx.lineWidth = Math.max(2, 2.5 * pixel);
  fx.stroke(bolts);
  fx.strokeStyle = '#ffffff';
  fx.lineWidth = Math.max(1, 1.2 * pixel);
  fx.stroke(bolts);
}
