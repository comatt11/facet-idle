/**
 * Canvas renderer for the turret battery. Two canvases over the gem:
 * - base: every turret's sprite (base + aimed barrel), redrawn only when the
 *   layout changes;
 * - fx: bolts, muzzle and impact flashes, chips, redrawn each frame in a few
 *   batched paths.
 * Hits are computed from time, so hundreds of turrets cost O(n) arithmetic per
 * frame and no DOM work.
 */
import { stageOverlay } from '../mine/shatter';
import { BARREL, BARREL_PIVOT, BASE, spriteCanvas } from './turret-sprite';
import {
  BARREL_SIZE,
  BASE_SIZE,
  STAGE,
  type TurretLayout,
  type TurretPlace,
} from './turret-layout';

/** Fraction of the shot cycle at which the bolt leaves the muzzle; it lands at 1. */
export const FIRE_AT = 0.7;
const MUZZLE_FLASH = 0.06;
const IMPACT_FLASH = 0.08;
const MAX_CHIPS = 160;
const DPR_CAP = 2;

/** Golden-ratio phase per turret: neighbours never fire together. */
export const turretPhase = (i: number): number => (i * 0.6180339887) % 1;

/** Cycle position of turret i at time tS: integer part counts shots landed. */
export const turretCycle = (i: number, tS: number, periodS: number): number =>
  tS / periodS + turretPhase(i);

interface Chip {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
}

export interface TurretRenderer {
  update(layout: TurretLayout, periodS: number, still: boolean): void;
  destroy(): void;
}

export function createTurretRenderer(
  baseCanvas: HTMLCanvasElement,
  fxCanvas: HTMLCanvasElement,
  onHit: (p: TurretPlace, hitX: number, hitY: number) => void,
): TurretRenderer {
  const base = baseCanvas.getContext('2d');
  const fx = fxCanvas.getContext('2d');
  const baseSprite = spriteCanvas(BASE);
  const barrelSprite = spriteCanvas(BARREL);
  const dpr = Math.min(DPR_CAP, typeof devicePixelRatio === 'number' ? devicePixelRatio : 1);
  for (const c of [baseCanvas, fxCanvas]) {
    c.width = Math.round(STAGE.w * dpr);
    c.height = Math.round(STAGE.h * dpr);
  }
  const origin = (ctx: CanvasRenderingContext2D) =>
    ctx.setTransform(dpr, 0, 0, dpr, (STAGE.w / 2) * dpr, (STAGE.h / 2) * dpr);

  let layout: TurretLayout = { pixel: 2, rings: 0, places: [] };
  let period = 1.4;
  let raf = 0;
  let last = 0;
  let lastCycle: number[] = [];
  let chips: Chip[] = [];

  const drawBase = () => {
    if (!base || !baseSprite || !barrelSprite) return;
    base.setTransform(1, 0, 0, 1, 0, 0);
    base.clearRect(0, 0, baseCanvas.width, baseCanvas.height);
    origin(base);
    base.imageSmoothingEnabled = false;
    const p = layout.pixel;
    const bw = BASE_SIZE.w * p;
    const bh = BASE_SIZE.h * p;
    // Lower turrets overlap the ones behind them.
    const order = layout.places.slice().sort((a, b) => a.y - b.y);
    for (const t of order) {
      base.drawImage(baseSprite, t.x - bw / 2, t.y - bh / 2, bw, bh);
    }
    for (const t of order) {
      base.save();
      base.translate(t.px, t.py);
      base.rotate(t.aim);
      base.drawImage(
        barrelSprite,
        -(BARREL_PIVOT.x + 0.5) * p,
        -(BARREL_PIVOT.y + 0.5) * p,
        BARREL_SIZE.w * p,
        BARREL_SIZE.h * p,
      );
      base.restore();
    }
  };

  const clearFx = () => {
    if (!fx) return;
    fx.setTransform(1, 0, 0, 1, 0, 0);
    fx.clearRect(0, 0, fxCanvas.width, fxCanvas.height);
  };

  const frame = (now: number) => {
    raf = requestAnimationFrame(frame);
    if (!fx) return;
    const dt = last ? Math.min(0.05, (now - last) / 1000) : 0;
    last = now;
    const tS = now / 1000;
    const p = layout.pixel;
    const boltLen = Math.max(4, 5 * p);

    clearFx();
    origin(fx);
    const bolts = new Path2D();
    const flashes: [number, number, number][] = [];
    const places = layout.places;
    for (let i = 0; i < places.length; i++) {
      const t = places[i]!;
      const c = turretCycle(i, tS, period);
      const cyc = Math.floor(c);
      const u = c - cyc;
      const prev = lastCycle[i];
      const hx = t.px + t.dx * t.hit;
      const hy = t.py + t.dy * t.hit;
      if (prev !== undefined && cyc > prev) {
        onHit(t, hx, hy);
        if (chips.length < MAX_CHIPS) {
          for (let k = 0; k < 2; k++) {
            chips.push({
              x: hx,
              y: hy,
              vx: -t.dx * 70 + (Math.random() * 2 - 1) * 60,
              vy: -t.dy * 70 - 40 + (Math.random() * 2 - 1) * 40,
              life: 0.35,
            });
          }
        }
      }
      lastCycle[i] = cyc;
      if (u >= FIRE_AT) {
        const k = (u - FIRE_AT) / (1 - FIRE_AT);
        const d = t.muzzle + (t.hit - t.muzzle) * k;
        const x = t.px + t.dx * d;
        const y = t.py + t.dy * d;
        bolts.moveTo(x - t.dx * boltLen, y - t.dy * boltLen);
        bolts.lineTo(x, y);
        if (u < FIRE_AT + MUZZLE_FLASH) {
          flashes.push([t.px + t.dx * t.muzzle, t.py + t.dy * t.muzzle, 1.5 * p]);
        }
      } else if (u < IMPACT_FLASH) {
        flashes.push([hx, hy, 2.5 * p * (1 - u / IMPACT_FLASH) + 1]);
      }
    }
    fx.lineCap = 'butt';
    fx.strokeStyle = '#9b6bff';
    fx.lineWidth = Math.max(2, 2.5 * p);
    fx.stroke(bolts);
    fx.strokeStyle = '#ffffff';
    fx.lineWidth = Math.max(1, 1.2 * p);
    fx.stroke(bolts);

    fx.fillStyle = '#ffffff';
    for (const [x, y, r] of flashes) fx.fillRect(x - r, y - r, r * 2, r * 2);

    if (chips.length) {
      fx.fillStyle = '#e6dbff';
      const s = Math.max(1, p);
      chips = chips.filter((ch) => {
        ch.life -= dt;
        if (ch.life <= 0) return false;
        ch.vy += 300 * dt;
        ch.x += ch.vx * dt;
        ch.y += ch.vy * dt;
        fx.fillRect(ch.x, ch.y, s, s);
        return true;
      });
    }
    // Lode shatter pieces (src/ui/mine/shatter.ts) share this canvas.
    stageOverlay.draw?.(fx, dt);
    for (const layer of stageOverlay.layers) layer(fx, dt);
  };

  const stop = () => {
    if (raf) cancelAnimationFrame(raf);
    raf = 0;
    last = 0;
  };

  return {
    update(next, periodS, still) {
      const resized = next.places.length !== layout.places.length;
      layout = next;
      if (periodS !== period || resized) lastCycle = [];
      period = periodS;
      drawBase();
      stop();
      clearFx();
      chips = [];
      if (!still && typeof requestAnimationFrame === 'function') raf = requestAnimationFrame(frame);
    },
    destroy: stop,
  };
}
