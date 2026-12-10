/**
 * Impacts (T5 owns): the flash where a bolt lands, rock chips, and the white
 * flash squares (muzzle and impact). Crit stars and element impact particles
 * land here.
 */
import type { TurretPlace } from '../layout';
import type { BatteryLook } from '../look';
import type { Flash } from './bolts';

const IMPACT_FLASH = 0.08;
const MAX_CHIPS = 160;

interface Chip {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
}

/** Impact flash at the hit point during the first part of the next cycle. */
export function addImpactFlash(
  u: number,
  hx: number,
  hy: number,
  pixel: number,
  flashes: Flash[],
): void {
  if (u < IMPACT_FLASH) flashes.push([hx, hy, 2.5 * pixel * (1 - u / IMPACT_FLASH) + 1]);
}

/** Fill every flash square. */
export function fillFlashes(
  fx: CanvasRenderingContext2D,
  flashes: readonly Flash[],
  _look: BatteryLook,
): void {
  fx.fillStyle = '#ffffff';
  for (const [x, y, r] of flashes) fx.fillRect(x - r, y - r, r * 2, r * 2);
}

export interface Chips {
  /** Two chips fly back from a landed bolt (capped). */
  spawn(t: TurretPlace, hx: number, hy: number): void;
  draw(fx: CanvasRenderingContext2D, dt: number, pixel: number): void;
  clear(): void;
}

export function createChips(): Chips {
  let chips: Chip[] = [];
  return {
    spawn(t, hx, hy) {
      if (chips.length >= MAX_CHIPS) return;
      for (let k = 0; k < 2; k++) {
        chips.push({
          x: hx,
          y: hy,
          vx: -t.dx * 70 + (Math.random() * 2 - 1) * 60,
          vy: -t.dy * 70 - 40 + (Math.random() * 2 - 1) * 40,
          life: 0.35,
        });
      }
    },
    draw(fx, dt, pixel) {
      if (!chips.length) return;
      fx.fillStyle = '#e6dbff';
      const s = Math.max(1, pixel);
      chips = chips.filter((ch) => {
        ch.life -= dt;
        if (ch.life <= 0) return false;
        ch.vy += 300 * dt;
        ch.x += ch.vx * dt;
        ch.y += ch.vy * dt;
        fx.fillRect(ch.x, ch.y, s, s);
        return true;
      });
    },
    clear() {
      chips = [];
    },
  };
}
