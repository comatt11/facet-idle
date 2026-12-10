/**
 * Base layer (T4 owns): the turret sprites.
 * - Static base canvas: every base at its Seam rank plating, redrawn only when
 *   the layout or the look's base fields change. Under reduced motion the
 *   barrels sit here too, at rest.
 * - Per frame on the fx canvas (under bolts): every barrel, aimed, with
 *   recoil after each shot and its heat glow; a muzzle flash in the turret's
 *   bolt colour; new turrets dropping into place; the rank-up wave that
 *   re-plates the battery turret by turret when a Seam strikes.
 * Sprites are cached canvases (one per rank, barrel type and heat step), so a
 * frame is one drawImage per barrel plus a few batched fills.
 */
import { BARREL_MUZZLE_X, BARREL_PIVOT, TWIN_BORE_OFFSET, spriteCanvas } from '../sprites';
import { BARREL_SIZE, BASE_SIZE, type TurretLayout, type TurretPlace } from '../layout';
import type { BatteryLook } from '../look';
import { barrelSprite, basePalette, baseRows, heatStep, rankStyle, RANK_COUNT } from '../ranks';

/** Default bolt colour (muzzle flash when no socket colours). */
export const DEFAULT_BOLT = '#9b6bff';
/** Seconds the barrel stays pulled back after a shot, and how far (sprite px). */
export const RECOIL_S = 0.09;
const RECOIL_PX = 1;
/** Muzzle flash lifetime (s). */
export const MUZZLE_FLASH_S = 0.06;
/** New turret drop: fall time, height (CSS px) and settle bounce. */
export const DROP_S = 0.42;
const DROP_FROM = 46;
/** Drop-in only for small purchases; bigger jumps (loading, debug) snap. */
const MAX_DROPS = 10;
/** Rank-up wave: sweep time round the battery and each turret's pop. */
export const WAVE_S = 0.55;
const POP_S = 0.22;

type Img = HTMLCanvasElement;

const clampRank = (r: number) => Math.min(RANK_COUNT, Math.max(0, Math.floor(r) || 0));

/** Sprite canvases, built lazily and cached for the page. */
const baseCache = new Map<number, Img | null>();
const whiteCache = new Map<number, Img | null>();
const barrelCache = new Map<string, Img | null>();

export function baseSprite(rank: number): Img | null {
  const r = clampRank(rank);
  if (!baseCache.has(r)) baseCache.set(r, spriteCanvas(baseRows(r), basePalette(r)));
  return baseCache.get(r) ?? null;
}

/** A base silhouette in white, for the rank-up pop. */
function whiteSprite(rank: number): Img | null {
  const r = clampRank(rank);
  if (!whiteCache.has(r)) {
    const white: Record<string, string> = {};
    for (const k of Object.keys(basePalette(r))) white[k] = '#ffffff';
    whiteCache.set(r, spriteCanvas(baseRows(r), white));
  }
  return whiteCache.get(r) ?? null;
}

export function barrelCanvas(rank: number, barrel: 'single' | 'twin', heat: number): Img | null {
  const r = clampRank(rank);
  // Barrel metal follows the plating only; pips do not change it.
  const key = `${r === 0 ? -1 : rankStyle(r).plating}|${barrel}|${heatStep(heat)}`;
  if (!barrelCache.has(key)) {
    const { rows, palette } = barrelSprite(r, barrel, heat);
    barrelCache.set(key, spriteCanvas(rows, palette));
  }
  return barrelCache.get(key) ?? null;
}

interface Atlas {
  canvas: HTMLCanvasElement;
  cell: number;
  cols: number;
}
const atlasCache = new WeakMap<TurretLayout, Map<string, Atlas | null>>();

/**
 * Every turret's barrel pre-rotated to its aim, one square cell per turret in
 * device pixels, pivot at the cell centre. Built once per layout and barrel
 * look (rank plating, barrel type, heat step).
 */
export function barrelAtlas(
  layout: TurretLayout,
  rank: number,
  barrel: 'single' | 'twin',
  heat: number,
  dpr: number,
): Atlas | null {
  const r = clampRank(rank);
  const key = `${r === 0 ? -1 : rankStyle(r).plating}|${barrel}|${heatStep(heat)}|${dpr}`;
  let byKey = atlasCache.get(layout);
  if (!byKey) atlasCache.set(layout, (byKey = new Map<string, Atlas | null>()));
  if (byKey.has(key)) return byKey.get(key) ?? null;
  const sprite = barrelCanvas(r, barrel, heat);
  const n = layout.places.length;
  let out: Atlas | null = null;
  if (sprite && n > 0 && typeof document !== 'undefined') {
    const p = layout.pixel;
    const reach = Math.hypot(BARREL_SIZE.w - BARREL_PIVOT.x, BARREL_SIZE.h / 2) + 1;
    const cell = 2 * Math.ceil(reach * p * dpr) + 2;
    const cols = Math.max(1, Math.min(n, Math.floor(4096 / cell)));
    const canvas = document.createElement('canvas');
    canvas.width = cols * cell;
    canvas.height = Math.ceil(n / cols) * cell;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.imageSmoothingEnabled = false;
      layout.places.forEach((t, i) => {
        const x = (i % cols) * cell + cell / 2;
        const y = Math.floor(i / cols) * cell + cell / 2;
        ctx.setTransform(dpr * t.dx, dpr * t.dy, -dpr * t.dy, dpr * t.dx, x, y);
        ctx.drawImage(
          sprite,
          -(BARREL_PIVOT.x + 0.5) * p,
          -(BARREL_PIVOT.y + 0.5) * p,
          BARREL_SIZE.w * p,
          BARREL_SIZE.h * p,
        );
      });
      out = { canvas, cell, cols };
    }
  }
  // Keep a few looks per layout (the current one, and the old one during a wave).
  if (byKey.size >= 4) byKey.delete(byKey.keys().next().value as string);
  byKey.set(key, out);
  return out;
}

/** Bolt colour of turret i (socket colours cycle round the battery). */
export const boltColor = (look: BatteryLook, i: number): string =>
  look.boltColors.length ? look.boltColors[i % look.boltColors.length]! : DEFAULT_BOLT;

/** Seconds since turret i's latest bolt left the muzzle, from its cycle fraction u (0..1). */
export const muzzleAgeFromCycle = (u: number, periodS: number, fireAt: number): number =>
  (u >= fireAt ? u - fireAt : u + 1 - fireAt) * periodS;

/** Recoil pull-back in sprite px for a muzzle age: snaps back, then eases home. */
export function recoilPx(ageS: number): number {
  if (!(ageS >= 0) || ageS >= RECOIL_S) return 0;
  const k = ageS / RECOIL_S;
  return RECOIL_PX * (1 - k) * (1 - k);
}

/** Drop offset (CSS px, negative = above) at age a seconds: fall with gravity, one small bounce. */
export function dropOffset(a: number): number {
  if (a >= DROP_S) return 0;
  const fall = DROP_S * 0.72;
  if (a < fall) {
    const k = a / fall;
    return -DROP_FROM * (1 - k * k);
  }
  const k = (a - fall) / (DROP_S - fall);
  return -5 * Math.sin(Math.PI * k);
}

/** 0..1 position of a turret in the rank-up sweep: round the gem from the left, inner rings first. */
export function waveDelay(t: TurretPlace, maxR: number): number {
  const ang = (Math.atan2(t.y, t.x) + Math.PI * 2) % (Math.PI * 2);
  // Start on the left (angle pi), clockwise on screen.
  const round = ((ang - Math.PI + Math.PI * 2) % (Math.PI * 2)) / (Math.PI * 2);
  const ring = maxR > 0 ? Math.hypot(t.x, t.y) / maxR : 0;
  return Math.min(1, round * 0.8 + ring * 0.2);
}

/**
 * Barrels recoil per frame only while a sprite pixel is at least this many CSS
 * px (up to 91 turrets). Smaller, a 1-pixel kick does not read, so barrels stay
 * on the static layer and hundreds of turrets cost nothing per frame.
 */
export const RECOIL_MIN_PIXEL = 1.5;
export const barrelsMove = (layout: TurretLayout): boolean => layout.pixel >= RECOIL_MIN_PIXEL;

/** Draw the static layer: bases (and barrels at rest when `barrels`). */
export function drawBaseLayer(
  ctx: CanvasRenderingContext2D,
  layout: TurretLayout,
  look: BatteryLook,
  opts: { barrels: boolean; skip?: ReadonlySet<number>; rank?: number } = { barrels: true },
): void {
  ctx.imageSmoothingEnabled = false;
  const p = layout.pixel;
  const bw = BASE_SIZE.w * p;
  const bh = BASE_SIZE.h * p;
  const base = baseSprite(opts.rank ?? look.rank);
  const barrel = barrelCanvas(opts.rank ?? look.rank, look.barrel, look.heat);
  if (!base || !barrel) return;
  // Lower turrets overlap the ones behind them.
  const order = layout.places
    .map((t, i) => ({ t, i }))
    .filter(({ i }) => !opts.skip?.has(i))
    .sort((a, b) => a.t.y - b.t.y);
  for (const { t } of order) ctx.drawImage(base, t.x - bw / 2, t.y - bh / 2, bw, bh);
  if (!opts.barrels) return;
  for (const { t } of order) {
    ctx.save();
    ctx.translate(t.px, t.py);
    ctx.rotate(t.aim);
    ctx.drawImage(
      barrel,
      -(BARREL_PIVOT.x + 0.5) * p,
      -(BARREL_PIVOT.y + 0.5) * p,
      BARREL_SIZE.w * p,
      BARREL_SIZE.h * p,
    );
    ctx.restore();
  }
}

export interface BaseFx {
  /** Next layout: new turrets (small purchases at the same pixel size) drop in. */
  setLayout(prev: TurretLayout, next: TurretLayout, nowS: number, animate: boolean): void;
  /** Next look: a higher rank starts the rank-up wave. */
  setLook(prev: BatteryLook, next: BatteryLook, nowS: number, animate: boolean): void;
  /** Turrets the static layer leaves out (still dropping). */
  skip(): ReadonlySet<number>;
  /** Rank the static layer draws (the old rank while a wave sweeps). */
  staticRank(look: BatteryLook): number;
  /**
   * Draw this frame's moving parts on fx (origin at the gem centre). Returns
   * true when a drop or wave just finished and the static layer must redraw.
   */
  frame(
    fx: CanvasRenderingContext2D,
    layout: TurretLayout,
    look: BatteryLook,
    nowS: number,
    muzzleAgeS: (i: number) => number,
    dpr: number,
  ): boolean;
  clear(): void;
}

export function createBaseFx(): BaseFx {
  const waveScratch: boolean[] = [];
  /** Turret index -> drop start time. */
  const drops = new Map<number, number>();
  let wave: { from: number; to: number; t0: number } | null = null;
  const flashRects = new Map<string, number[]>();

  return {
    setLayout(prev, next, nowS, animate) {
      if (!animate || prev.pixel !== next.pixel) {
        drops.clear();
        return;
      }
      const added = next.places.length - prev.places.length;
      if (added <= 0) {
        for (const i of [...drops.keys()]) if (i >= next.places.length) drops.delete(i);
        return;
      }
      if (added > MAX_DROPS || (prev.places.length === 0 && added > 1)) return;
      for (let k = 0; k < added; k++) drops.set(prev.places.length + k, nowS + k * 0.06);
    },
    setLook(prev, next, nowS, animate) {
      const from = clampRank(prev.rank);
      const to = clampRank(next.rank);
      if (to === from) return;
      // Reduced motion, or a lower rank (a Refine): no wave.
      if (!animate || to < from) {
        wave = null;
        return;
      }
      // A second Seam mid-wave sweeps again from the oldest plating still showing.
      wave = { from: wave ? wave.from : from, to, t0: nowS };
    },
    skip: () => new Set(drops.keys()),
    staticRank: (look) => (wave ? wave.from : look.rank),
    frame(fx, layout, look, nowS, muzzleAgeS, dpr) {
      let done = false;
      const p = layout.pixel;
      const places = layout.places;
      const bw = BASE_SIZE.w * p;
      const bh = BASE_SIZE.h * p;
      fx.imageSmoothingEnabled = false;

      // Rank-up wave: reached turrets show the new plating with a white pop.
      let oldRank = -1;
      const pending = waveScratch;
      pending.length = 0;
      if (wave) {
        const age = nowS - wave.t0;
        if (age >= WAVE_S + POP_S) {
          wave = null;
          done = true;
        } else {
          oldRank = wave.from;
          const nb = baseSprite(wave.to);
          const white = whiteSprite(wave.to);
          let maxR = 0;
          for (const t of places) maxR = Math.max(maxR, Math.hypot(t.x, t.y));
          for (let i = 0; i < places.length; i++) {
            if (drops.has(i)) continue;
            const t = places[i]!;
            const a = age - waveDelay(t, maxR) * WAVE_S;
            if (a < 0) pending[i] = true;
            if (a < 0 || !nb) continue;
            const k = Math.min(1, a / POP_S);
            const s = 1 + 0.35 * (1 - k) * (1 - k);
            fx.drawImage(nb, t.x - (bw * s) / 2, t.y - (bh * s) / 2, bw * s, bh * s);
            if (white && k < 1) {
              fx.globalAlpha = 1 - k;
              fx.drawImage(white, t.x - (bw * s) / 2, t.y - (bh * s) / 2, bw * s, bh * s);
              fx.globalAlpha = 1;
            }
          }
        }
      }

      // Drop-ins: bases fall into their slot; a puff of rock on landing.
      const dropY = new Map<number, number>();
      if (drops.size) {
        const base = baseSprite(wave ? wave.from : look.rank);
        fx.fillStyle = '#7a6d99';
        for (const [i, t0] of drops) {
          const t = places[i];
          if (!t) {
            drops.delete(i);
            continue;
          }
          const a = nowS - t0;
          if (a >= DROP_S + 0.25) {
            drops.delete(i);
            if (!drops.size) done = true;
            continue;
          }
          const dy = a < 0 ? -DROP_FROM : dropOffset(a);
          dropY.set(i, dy);
          if (a < 0) continue;
          if (base && a < DROP_S) fx.drawImage(base, t.x - bw / 2, t.y - bh / 2 + dy, bw, bh);
          if (base && a >= DROP_S) fx.drawImage(base, t.x - bw / 2, t.y - bh / 2, bw, bh);
          // Landing puff: four rock pixels thrown sideways.
          const land = a - DROP_S * 0.72;
          if (land > 0 && land < 0.3) {
            const k = land / 0.3;
            const s = Math.max(1, p) * (1 - k * 0.5);
            const yy = t.y + bh / 2 - p - 4 * k * (1 - k) * 6;
            for (const side of [-1, 1]) {
              for (const reach of [0.55, 0.9]) {
                fx.fillRect(t.x + side * (bw / 2) * (reach + k * 0.6) - s / 2, yy, s, s);
              }
            }
          }
        }
      }

      // Barrels: aimed, recoiling, glowing with heat. Each frame is one
      // unrotated 1:1 blit per turret from a pre-rotated atlas.
      const moving = barrelsMove(layout);
      // Static barrels: only the ones a wave has re-plated are redrawn here.
      const waving = oldRank >= 0;
      const atlas =
        moving || waving || drops.size
          ? barrelAtlas(layout, look.rank, look.barrel, look.heat, dpr)
          : null;
      const oldAtlas =
        moving && oldRank >= 0 ? barrelAtlas(layout, oldRank, look.barrel, look.heat, dpr) : null;
      if (atlas) {
        const m = fx.getTransform();
        const S = atlas.cell;
        fx.setTransform(1, 0, 0, 1, 0, 0);
        for (let i = 0; i < places.length; i++) {
          if (!moving && (waving ? pending[i] : true) && !drops.has(i)) continue;
          const t = places[i]!;
          const dy = dropY.get(i) ?? 0;
          if (dy === -DROP_FROM && (drops.get(i) ?? 0) > nowS) continue;
          const r = moving ? recoilPx(muzzleAgeS(i)) * p : 0;
          const src = oldAtlas && pending[i] ? oldAtlas : atlas;
          const cx = Math.round(m.e + dpr * (t.px - t.dx * r) - S / 2);
          const cy = Math.round(m.f + dpr * (t.py + dy - t.dy * r) - S / 2);
          fx.drawImage(
            src.canvas,
            (i % src.cols) * S,
            Math.floor(i / src.cols) * S,
            S,
            S,
            cx,
            cy,
            S,
            S,
          );
        }
        fx.setTransform(m);
      }

      // Muzzle flashes in the bolt colour: a pixel plus that shrinks.
      flashRects.clear();
      const bores = look.barrel === 'twin' ? [-TWIN_BORE_OFFSET, TWIN_BORE_OFFSET] : [0];
      const reach = (BARREL_MUZZLE_X - BARREL_PIVOT.x) * p;
      for (let i = 0; i < places.length; i++) {
        const a = muzzleAgeS(i);
        if (!(a >= 0) || a >= MUZZLE_FLASH_S) continue;
        const t = places[i]!;
        const k = a / MUZZLE_FLASH_S;
        const arm = p * (k < 0.5 ? 1.5 : 1);
        const core = p * (k < 0.5 ? 1 : 0.5);
        const col = boltColor(look, i);
        let list = flashRects.get(col);
        if (!list) flashRects.set(col, (list = []));
        const dy = dropY.get(i) ?? 0;
        for (const b of bores) {
          // Perpendicular to the aim: (-dy, dx).
          const cx = t.px + t.dx * (reach + p * 0.5) - t.dy * b * p;
          const cy = t.py + dy + t.dy * (reach + p * 0.5) + t.dx * b * p;
          list.push(cx - core - arm, cy - core, 2 * (core + arm), 2 * core);
          list.push(cx - core, cy - core - arm, 2 * core, 2 * (core + arm));
        }
      }
      for (const [col, r] of flashRects) {
        fx.fillStyle = col;
        for (let k = 0; k < r.length; k += 4) fx.fillRect(r[k]!, r[k + 1]!, r[k + 2]!, r[k + 3]!);
      }
      if (flashRects.size) {
        // White-hot centre on top.
        fx.fillStyle = '#ffffff';
        for (const r of flashRects.values()) {
          for (let k = 0; k < r.length; k += 8) {
            const cx = r[k]! + r[k + 2]! / 2;
            const cy = r[k + 1]! + r[k + 3]! / 2;
            const c = Math.max(0.5, r[k + 3]! / 4);
            fx.fillRect(cx - c, cy - c, 2 * c, 2 * c);
          }
        }
      }
      return done;
    },
    clear() {
      drops.clear();
      wave = null;
    },
  };
}
