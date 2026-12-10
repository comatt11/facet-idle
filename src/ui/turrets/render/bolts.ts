/**
 * Bolts (T5 owns): the shot clock per turret, bolt segments and muzzle
 * flashes. Hits are computed from time, so hundreds of turrets cost O(n)
 * arithmetic per frame.
 *
 * True fire rate: the engine's shots/s is drawn as is up to one shot per
 * VISIBLE_MIN_PERIOD_S. Above that each visible cycle fires a burst of 2 to
 * BURST_MAX bolts (cycle period = burst / rate, so drawn bolts/s equals the
 * engine rate exactly); past the burst cap the bolts thicken instead.
 *
 * Crit bolts are picked by a hash of (turret, landing cycle, bolt in burst),
 * so a bolt keeps its crit look through its flight and its impact.
 */
import type { TurretPlace } from '../layout';
import { TWIN_BORE_OFFSET } from '../sprites';
import type { BatteryLook } from '../look';

/** Fraction of the shot cycle at which the last bolt of a burst leaves the muzzle; it lands at 1. */
export const FIRE_AT = 0.7;

/** Shortest visible shot cycle (one shot per turret per cycle below the burst threshold). */
export const VISIBLE_MIN_PERIOD_S = 0.3;
/** Most bolts a turret fires per visible cycle. */
export const BURST_MAX = 4;
/** Seconds between bolts inside a burst. */
export const BURST_GAP_S = 0.05;
/** Thickest bolt (x the normal width) once the burst cap is passed. */
export const MAX_THICK = 2.5;

/** Default bolt colour (no socketed gems). */
export const DEFAULT_BOLT = '#9b6bff';

export interface ShotPlan {
  /** Engine shots/s per turret this plan draws. */
  shotsPerS: number;
  /** Visible cycle length in seconds. */
  periodS: number;
  /** Bolts per cycle per turret (1 to BURST_MAX). */
  burst: number;
  /** Bolts drawn per second per turret (= shotsPerS up to the burst cap). */
  drawnPerS: number;
  /** Bolt width factor: 1 up to the burst cap, then grows with the rate the bursts cannot show. */
  thick: number;
  /** Gap between burst bolts in cycle units. */
  gapU: number;
}

export function shotPlan(shotsPerS: number): ShotPlan {
  const rate = shotsPerS > 0 && Number.isFinite(shotsPerS) ? shotsPerS : 1 / 1.4;
  const burst = Math.min(BURST_MAX, Math.max(1, Math.ceil(rate * VISIBLE_MIN_PERIOD_S - 1e-9)));
  const periodS = Math.max(VISIBLE_MIN_PERIOD_S, burst / rate);
  const drawnPerS = burst / periodS;
  const thick = rate > drawnPerS * 1.0001 ? Math.min(MAX_THICK, Math.sqrt(rate / drawnPerS)) : 1;
  return { shotsPerS: rate, periodS, burst, drawnPerS, thick, gapU: BURST_GAP_S / periodS };
}

/** Golden-ratio phase per turret: neighbours never fire together. */
export const turretPhase = (i: number): number => (i * 0.6180339887) % 1;

/** Cycle position of turret i at time tS: integer part counts cycles landed. */
export const turretCycle = (i: number, tS: number, periodS: number): number =>
  tS / periodS + turretPhase(i);

/** 0..1 hash of a shot: turret i, landing cycle n, bolt j of the burst. */
export function shotHash(i: number, n: number, j: number): number {
  let h =
    Math.imul(i + 0x9e37, 0x85ebca6b) ^ Math.imul(n | 0, 0xc2b2ae35) ^ Math.imul(j + 1, 0x27d4eb2f);
  h ^= h >>> 15;
  h = Math.imul(h, 0x2c1b3c6d);
  h ^= h >>> 12;
  h = Math.imul(h, 0x297a2d39);
  h ^= h >>> 15;
  return (h >>> 0) / 4294967296;
}

/** The crit roll uses a second hash so it is independent of impact scatter. */
export const isCrit = (i: number, n: number, j: number, chance: number): boolean =>
  chance > 0 && shotHash(i, n, j + 97) < chance;

/** Crit bolt colours by Hot Bolts step: gold, orange, white-hot. [body, core, glow]. */
const CRIT_COLORS: readonly (readonly [string, string, string])[] = [
  ['#ffc531', '#fff4b8', '#ffdf6b'],
  ['#ff7a1a', '#ffe1a6', '#ff9d42'],
  ['#fff6dc', '#ffffff', '#ffb347'],
];
export const critColors = (tier: number): readonly [string, string, string] =>
  CRIT_COLORS[Math.max(0, Math.min(CRIT_COLORS.length - 1, Math.round(tier)))]!;

/** Bolt length in CSS px at a pixel size. */
export const boltLength = (pixel: number): number => Math.max(4, 5 * pixel);

/** Paths for one frame: one per socket colour, plus crit bolts. */
export interface BoltBatch {
  byColor: Path2D[];
  crit: Path2D;
  count: number;
}

export function newBoltBatch(colors: number): BoltBatch {
  const byColor: Path2D[] = [];
  for (let k = 0; k < Math.max(1, colors); k++) byColor.push(new Path2D());
  return { byColor, crit: new Path2D(), count: 0 };
}

/** Twin bolt offset from the barrel axis, CSS px: on the twin sprite's bores. */
export const twinOffset = (pixel: number): number => TWIN_BORE_OFFSET * pixel;

/**
 * Large batteries (small pixel sizes) draw cheaper bolts: twin bolts merge into
 * one wider bolt (they overlap at that size anyway), crits lose the glow and
 * plain bolts the white core.
 */
export const detailedBolts = (pixel: number): boolean => pixel >= 2;

/**
 * Add one in-flight bolt of turret t at flight position k (0 at the muzzle,
 * 1 on the gem). Twin barrels draw two parallel bolts (one wide bolt when
 * `twin` is false for a large battery, see strokeBolts).
 */
export function addBolt(
  t: TurretPlace,
  k: number,
  pixel: number,
  twin: boolean,
  path: Path2D,
  thick = 1,
): void {
  // Thicker bolts grow longer too, so they read as heavier shots, not blocks.
  const len = boltLength(pixel) * (1 + (thick - 1) * 1.2);
  const d = t.muzzle + (t.hit - t.muzzle) * k;
  const x = t.px + t.dx * d;
  const y = t.py + t.dy * d;
  if (!twin) {
    path.moveTo(x - t.dx * len, y - t.dy * len);
    path.lineTo(x, y);
    return;
  }
  const off = twinOffset(pixel);
  const ox = -t.dy * off;
  const oy = t.dx * off;
  path.moveTo(x - t.dx * len + ox, y - t.dy * len + oy);
  path.lineTo(x + ox, y + oy);
  path.moveTo(x - t.dx * len - ox, y - t.dy * len - oy);
  path.lineTo(x - ox, y - oy);
}

/**
 * Seconds since turret's latest bolt left the muzzle, burst-aware (barrel
 * recoil and muzzle flash timing). `cycle` is turretCycle(i, tS, plan.periodS).
 */
export function muzzleAgeS(cycle: number, plan: ShotPlan): number {
  let best = Infinity;
  for (let j = 0; j < plan.burst; j++) {
    const since = cycle - (FIRE_AT - j * plan.gapU);
    const age = since - Math.floor(since);
    if (age < best) best = age;
  }
  return best * plan.periodS;
}

/** Flight position 0..1 of a bolt whose cycle fraction is u, or -1 when not in flight. */
export const flight = (u: number): number => (u < FIRE_AT ? -1 : (u - FIRE_AT) / (1 - FIRE_AT));

/** Stroke every bolt: a coloured body with a white core; crits in their Hot Bolts colour. */
export function strokeBolts(
  fx: CanvasRenderingContext2D,
  batch: BoltBatch,
  look: BatteryLook,
  pixel: number,
  thick: number,
): void {
  if (!batch.count) return;
  const detailed = detailedBolts(pixel);
  // Merged twin bolts: one bolt as wide as the pair.
  const merged = look.barrel === 'twin' && !detailed;
  // Large batteries: wide strokes are the main raster cost, so they thicken less.
  const th = detailed ? thick : 1 + (thick - 1) * 0.4;
  const body = Math.max(2, 2.5 * pixel) * th + (merged ? twinOffset(pixel) * 2 : 0);
  const core = Math.max(1, 1 * pixel) * (1 + (th - 1) * 0.5) * (merged ? 1.6 : 1);
  fx.lineCap = 'butt';
  fx.lineWidth = body;
  const colors = look.boltColors;
  for (let k = 0; k < batch.byColor.length; k++) {
    fx.strokeStyle = colors.length ? colors[k % colors.length]! : DEFAULT_BOLT;
    fx.stroke(batch.byColor[k]!);
  }
  const [cBody, cCore, cGlow] = critColors(look.critTier);
  if (look.critChance > 0) {
    // The glow is a wide translucent stroke: skipped once bolts are already thick.
    if (detailed && th < 1.5) {
      fx.globalAlpha = 0.35;
      fx.strokeStyle = cGlow;
      fx.lineWidth = body * 2.2;
      fx.stroke(batch.crit);
      fx.globalAlpha = 1;
    }
    fx.strokeStyle = cBody;
    fx.lineWidth = body * 1.3;
    fx.stroke(batch.crit);
  }
  // White cores only on detailed batteries: at small pixel sizes the core is
  // a sub-pixel line, and stroking every bolt twice blew the frame budget.
  if (detailed) {
    fx.strokeStyle = '#ffffff';
    fx.lineWidth = core;
    for (const p of batch.byColor) fx.stroke(p);
  }
  if (look.critChance > 0) {
    fx.strokeStyle = cCore;
    fx.lineWidth = core * 1.3;
    fx.stroke(batch.crit);
  }
}
