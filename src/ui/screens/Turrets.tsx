import { useSignal } from '@preact/signals';
import { useRef } from 'preact/hooks';
import { formatNumber } from '@facet/engine';
import { fx, popTarget } from '../fx';
import {
  BARREL,
  BARREL_MUZZLE_X,
  BARREL_PATHS,
  BARREL_PIVOT,
  BASE,
  BASE_PATHS,
  BASE_PIVOT,
  spriteSize,
} from './turret-sprite';

/** Most turrets drawn at once. Beyond this a ×N badge shows the total. */
export const MAX_VISIBLE_TURRETS = 12;
/** Screen px per sprite pixel. */
export const PIXEL = 2;
/** Ring the turrets stand on, around the gem centre (px). */
const RING = { rx: 128, ry: 90 };
/** Bolts stop this far short of the gem centre: on the gem's face. */
const HIT_RADIUS = 30;
/** Fill order: sides first, then low, then top. Degrees, 0 = right, 90 = down. */
const SLOT_ANGLES = [165, 15, 195, 345, 135, 45, 225, 315, 105, 75, 255, 285] as const;
const CHIP_COLORS = ['#9b6bff', '#e6dbff', '#ffffff', '#c79bff'];
/** At most one canvas chip burst this often, however many turrets fire. */
const CHIP_GAP_MS = 140;
/** At most one Dust release (+N pop, counter step) this often; hits in between keep accumulating. */
const PAYOUT_GAP_MS = 110;

interface Payout {
  id: number;
  x: number;
  y: number;
  text: string;
}
let payoutId = 1;

/** Shot interval: Rapid Fire levels shorten it, down to a floor. */
export const BASE_SHOT_S = 1.4;
export const MIN_SHOT_S = 0.3;
export const shotPeriodS = (fireRateLevel: number): number =>
  Math.max(MIN_SHOT_S, BASE_SHOT_S / (1 + 0.12 * Math.max(0, fireRateLevel)));

const BASE_SIZE = spriteSize(BASE);
const BARREL_SIZE = spriteSize(BARREL);

export interface TurretSlot {
  /** Base box top-left, relative to the gem centre. */
  left: number;
  top: number;
  /** Aim angle (deg) from the pivot toward the gem centre. */
  aim: number;
  /** Where the bolt starts and lands along the aim line (px from the pivot). */
  muzzle: number;
  hit: number;
}

export function turretSlot(i: number): TurretSlot {
  const a = ((SLOT_ANGLES[i % SLOT_ANGLES.length] ?? 0) * Math.PI) / 180;
  const cx = Math.round(Math.cos(a) * RING.rx);
  const cy = Math.round(Math.sin(a) * RING.ry);
  const left = cx - (BASE_SIZE.w * PIXEL) / 2;
  const top = cy - (BASE_SIZE.h * PIXEL) / 2;
  const px = left + (BASE_PIVOT.x + 0.5) * PIXEL;
  const py = top + (BASE_PIVOT.y + 0.5) * PIXEL;
  const aim = (Math.atan2(-py, -px) * 180) / Math.PI;
  const dist = Math.hypot(px, py);
  const muzzle = (BARREL_MUZZLE_X - BARREL_PIVOT.x) * PIXEL;
  return {
    left,
    top,
    aim: Math.round(aim * 10) / 10,
    muzzle,
    hit: Math.max(muzzle + 8, Math.round(dist - HIT_RADIUS)),
  };
}

/** Phase per turret, so the battery never fires in unison. */
export const turretDelayS = (i: number, periodS: number): number =>
  -Number(((i * 0.37 + (i % 3) * 0.11) % periodS).toFixed(2));

interface TurretsProps {
  count: number;
  /** Rapid Fire upgrade level: faster shots. */
  fireRateLevel: number;
  /** Draw a still battery: no shots, no chips. */
  still: boolean;
  /** Called on a bolt hit: releases held idle Dust and returns the amount (0 = nothing to show). */
  onHit?: () => number;
}

/**
 * Pixel-art turrets ringed around the Mine gem, one per owned turret (bought
 * plus Extra Turret), up to MAX_VISIBLE_TURRETS. Each turret's aim frame is
 * rotated toward the gem; the bolt, recoil and impact chips are transform and
 * opacity animations in that frame (compositor only). The cycle starts at the
 * impact, so `animationiteration` on the bolt marks each hit and drives a
 * throttled canvas chip burst.
 */
export function Turrets({ count, fireRateLevel, still, onHit: payout }: TurretsProps) {
  const lastChip = useRef(0);
  const lastPayout = useRef(0);
  const rootRef = useRef<HTMLDivElement>(null);
  const payouts = useSignal<Payout[]>([]);
  const shown = Math.min(count, MAX_VISIBLE_TURRETS);
  if (shown <= 0) return null;
  const period = shotPeriodS(fireRateLevel);

  const onHit = (e: AnimationEvent) => {
    if (still) return;
    const bolt = e.target as Element;
    if (!bolt.classList?.contains('turret__bolt')) return;
    const now = performance.now();
    const at = bolt.parentElement?.querySelector('.turret__impact');
    const r = at?.getBoundingClientRect();
    const placed = !!r && !(r.width === 0 && r.height === 0 && r.left === 0);
    const x = r ? r.left + r.width / 2 : 0;
    const y = r ? r.top + r.height / 2 : 0;

    if (payout && now - lastPayout.current >= PAYOUT_GAP_MS) {
      lastPayout.current = now;
      const n = payout();
      const root = rootRef.current?.getBoundingClientRect();
      if (n > 0 && placed && root) {
        const p: Payout = {
          id: payoutId++,
          x: x - root.left,
          y: y - root.top,
          text: `+${formatNumber(n)}`,
        };
        payouts.value = [...payouts.value.slice(-7), p];
        setTimeout(() => (payouts.value = payouts.value.filter((q) => q.id !== p.id)), 700);
        popTarget('dust', 0.35);
      }
    }

    if (now - lastChip.current < CHIP_GAP_MS) return;
    lastChip.current = now;
    const ps = fx();
    if (!ps || !placed) return;
    ps.burst({
      x,
      y,
      count: 3,
      colors: CHIP_COLORS,
      speed: 150,
      gravity: 600,
      lifeMs: 460,
      size: 2.5,
      shape: 'shard',
    });
  };

  return (
    <div
      class={`turrets${still ? ' turrets--still' : ''}`}
      aria-hidden="true"
      data-testid="turrets"
      data-count={count}
      data-period={period.toFixed(2)}
      onAnimationIteration={onHit}
      ref={rootRef}
    >
      {Array.from({ length: shown }, (_, i) => {
        const s = turretSlot(i);
        return (
          <span
            key={i}
            class="turret"
            style={{
              left: `${s.left}px`,
              top: `${s.top}px`,
              '--shot': `${period.toFixed(2)}s`,
              '--shot-delay': `${turretDelayS(i, period)}s`,
              '--muzzle': `${s.muzzle}px`,
              '--hit': `${s.hit}px`,
            }}
          >
            <svg
              class="turret__base"
              viewBox={`0 0 ${BASE_SIZE.w} ${BASE_SIZE.h}`}
              width={BASE_SIZE.w * PIXEL}
              height={BASE_SIZE.h * PIXEL}
              shape-rendering="crispEdges"
            >
              {BASE_PATHS.map((p) => (
                <path key={p.fill} fill={p.fill} d={p.d} />
              ))}
            </svg>
            <span
              class="turret__aim"
              style={{
                left: `${(BASE_PIVOT.x + 0.5) * PIXEL}px`,
                top: `${(BASE_PIVOT.y + 0.5) * PIXEL}px`,
                rotate: `${s.aim}deg`,
              }}
            >
              <span class="turret__bolt" />
              <span class="turret__impact">
                <i />
                <i />
                <i />
              </span>
              <svg
                class="turret__barrel"
                viewBox={`0 0 ${BARREL_SIZE.w} ${BARREL_SIZE.h}`}
                width={BARREL_SIZE.w * PIXEL}
                height={BARREL_SIZE.h * PIXEL}
                shape-rendering="crispEdges"
                style={{
                  left: `${-BARREL_PIVOT.x * PIXEL}px`,
                  top: `${-BARREL_PIVOT.y * PIXEL}px`,
                }}
              >
                {BARREL_PATHS.map((p) => (
                  <path key={p.fill} fill={p.fill} d={p.d} />
                ))}
              </svg>
            </span>
          </span>
        );
      })}
      {payouts.value.map((p) => (
        <span key={p.id} class="turret-payout" style={{ left: `${p.x}px`, top: `${p.y}px` }}>
          {p.text}
        </span>
      ))}
      {count > MAX_VISIBLE_TURRETS && (
        <span class="turrets__badge" data-testid="turrets-badge">
          ×{formatNumber(count)}
        </span>
      )}
    </div>
  );
}
