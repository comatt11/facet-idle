import { useRef } from 'preact/hooks';
import { formatNumber } from '@facet/engine';
import { fx } from '../fx';
import { FRAMES, FRAME_NAMES, SPRITE_H, SPRITE_IMPACT, SPRITE_W } from './miner-sprite';

/** Most miners drawn at once. Beyond this the crew shows a ×N badge instead. */
export const MAX_VISIBLE_MINERS = 12;

/** Screen px per sprite pixel. */
export const PIXEL = 2;
/** Where the pickaxe lands, in miner-local px (unflipped). Matches .miner__chips in miners.css. */
const IMPACT = { x: (SPRITE_IMPACT.x + 0.5) * PIXEL, y: (SPRITE_IMPACT.y + 0.5) * PIXEL };
const CHIP_COLORS = ['#9b6bff', '#e6dbff', '#ffffff', '#ffd66b'];
/** At most one canvas chip burst this often, however many miners swing. */
const CHIP_GAP_MS = 160;
/**
 * Strike points on the trillion gem (size 136, centred), in fill order: the
 * lower edges first, then mid edges, apex, and the base corners from the floor.
 * Right-hand slots face left.
 */
const SLOTS: readonly (readonly [x: number, y: number])[] = [
  [-54, 44],
  [54, 44],
  [-38, 12],
  [38, 12],
  [-22, -18],
  [22, -18],
  [-80, 64],
  [80, 64],
  [-8, -44],
  [8, -44],
  [-112, 64],
  [112, 64],
];

export interface MinerSlot {
  left: number;
  top: number;
  flip: boolean;
}

/**
 * Box position of slot i relative to the gem centre. The miner is scaled and
 * mirrored around its impact point (transform-origin in miners.css), so the
 * box only needs the impact point placed on the strike point.
 */
export function minerSlot(i: number): MinerSlot {
  const [x, y] = SLOTS[i % SLOTS.length] ?? [0, 0];
  return { left: x - IMPACT.x, top: y - IMPACT.y, flip: x > 0 };
}

/** Swing period and phase per miner, so the crew never chops in unison. */
export function minerTiming(i: number): { periodS: number; delayS: number } {
  const periodS = 1.05 + ((i * 7) % 5) * 0.08;
  const delayS = -((i * 0.43) % periodS);
  return { periodS: Number(periodS.toFixed(2)), delayS: Number(delayS.toFixed(2)) };
}

interface MinersProps {
  count: number;
  /** Draw a still crew: no swing, no chips. */
  still: boolean;
}

/**
 * The crew chipping at the Mine gem: one small character per owned miner, up to
 * MAX_VISIBLE_MINERS. Pixel-art sprite (miner-sprite.ts) with three swing
 * frames stacked and stepped by opacity animations (compositor only). The cycle
 * starts on the strike frame, so `animationiteration` on it marks each hit and
 * drives a small canvas chip burst (throttled).
 */
export function Miners({ count, still }: MinersProps) {
  const lastChip = useRef(0);
  const shown = Math.min(count, MAX_VISIBLE_MINERS);
  if (shown <= 0) return null;

  const onHit = (e: AnimationEvent) => {
    if (still) return;
    const arm = e.target as Element;
    if (!arm.classList?.contains('miner__frame--strike')) return;
    const now = performance.now();
    if (now - lastChip.current < CHIP_GAP_MS) return;
    lastChip.current = now;
    const ps = fx();
    const chips = arm.parentElement?.querySelector('.miner__chips');
    if (!ps || !chips) return;
    const r = chips.getBoundingClientRect();
    if (r.width === 0 && r.height === 0 && r.left === 0) return;
    ps.burst({
      x: r.left,
      y: r.top,
      count: 3,
      colors: CHIP_COLORS,
      speed: 140,
      gravity: 600,
      lifeMs: 480,
      size: 2.5,
      shape: 'shard',
    });
  };

  return (
    <div
      class={`miners${still ? ' miners--still' : ''}`}
      aria-hidden="true"
      data-testid="miners"
      data-count={count}
      onAnimationIteration={onHit}
    >
      {Array.from({ length: shown }, (_, i) => {
        const s = minerSlot(i);
        const t = minerTiming(i);
        return (
          <span
            key={i}
            class={`miner${s.flip ? ' miner--flip' : ''}`}
            style={{
              left: `${s.left}px`,
              top: `${s.top}px`,
              '--swing': `${t.periodS}s`,
              '--swing-delay': `${t.delayS}s`,
            }}
          >
            {FRAME_NAMES.map((f) => (
              <svg
                key={f}
                class={`miner__frame miner__frame--${f}`}
                viewBox={`0 0 ${SPRITE_W} ${SPRITE_H}`}
                width={SPRITE_W * PIXEL}
                height={SPRITE_H * PIXEL}
                shape-rendering="crispEdges"
              >
                {FRAMES[f].map((p) => (
                  <path key={p.fill} fill={p.fill} d={p.d} />
                ))}
              </svg>
            ))}
            <span class="miner__chips">
              <i />
              <i />
              <i />
            </span>
          </span>
        );
      })}
      {count > MAX_VISIBLE_MINERS && (
        <span class="miners__badge" data-testid="miners-badge">
          ×{formatNumber(count)}
        </span>
      )}
    </div>
  );
}
