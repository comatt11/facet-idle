import { useRef } from 'preact/hooks';
import { formatNumber } from '@facet/engine';
import { fx } from '../fx';

/** Most miners drawn at once. Beyond this the crew shows a ×N badge instead. */
export const MAX_VISIBLE_MINERS = 8;

/** Where the pickaxe lands, in miner-local px (unflipped). Matches .miner__chips in miners.css. */
const IMPACT = { x: 37, y: 42 };
const CHIP_COLORS = ['#9b6bff', '#e6dbff', '#ffffff', '#ffd66b'];
/** At most one canvas chip burst this often, however many miners swing. */
const CHIP_GAP_MS = 160;
/**
 * Strike points on the trillion gem (size 136, centred), in fill order: the
 * lower edges first, then mid edges, apex, and the base corners from the floor.
 * Right-hand slots face left.
 */
const SLOTS: readonly (readonly [x: number, y: number])[] = [
  [-56, 40],
  [56, 40],
  [-42, 6],
  [42, 6],
  [-26, -28],
  [26, -28],
  [-90, 64],
  [90, 64],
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
 * MAX_VISIBLE_MINERS. Swings are CSS transform animations on their own layers;
 * the swing keyframes start at the moment of impact, so `animationiteration`
 * marks each hit and drives a small canvas chip burst (throttled).
 */
export function Miners({ count, still }: MinersProps) {
  const lastChip = useRef(0);
  const shown = Math.min(count, MAX_VISIBLE_MINERS);
  if (shown <= 0) return null;

  const onHit = (e: AnimationEvent) => {
    if (still) return;
    const arm = e.target as HTMLElement;
    if (!arm.classList?.contains('miner__arm')) return;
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
            <MinerBody />
            <span class="miner__arm">
              <Pickaxe />
            </span>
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

/** Body, head and helmet on a rock ledge. Faces right; the arm is a separate layer. 40×54. */
function MinerBody() {
  return (
    <svg class="miner__body" viewBox="0 0 40 54" width="40" height="54">
      {/* ledge */}
      <path d="M4 50l4-3h22l5 3-2 4H6z" fill="#3a3150" />
      <path d="M8 47h22l5 3H4z" fill="#564a72" />
      {/* boots */}
      <path d="M11 43h7v5h-9v-2.5z M22 43h7l2 2.5V48h-9z" fill="#5a3a26" />
      {/* legs */}
      <path d="M12 35h6v9h-6z M22 35h6v9h-6z" fill="#2c4fb8" />
      {/* overalls body */}
      <path d="M10 25q10-5 20 0l1 12H9z" fill="#3d7bff" />
      <path d="M10 25q10-5 20 0l0.4 4q-10-4-20.8 0z" fill="#6c9bff" />
      {/* bib + buttons */}
      <rect x="15" y="28" width="10" height="7" rx="1.5" fill="#2c4fb8" />
      <circle cx="16.5" cy="29.5" r="1" fill="#ffd66b" />
      <circle cx="23.5" cy="29.5" r="1" fill="#ffd66b" />
      {/* back arm */}
      <path d="M11 26l-3 8 3 1 3-7z" fill="#2c4fb8" />
      {/* head */}
      <circle cx="21" cy="17" r="7.5" fill="#f2b48a" />
      <circle cx="25.5" cy="17" r="1.3" fill="#2a1a12" />
      <path d="M22 21.5q3 1.5 5.5-0.5" stroke="#8a4a2c" stroke-width="1.2" fill="none" />
      <circle cx="27.6" cy="19" r="1.6" fill="#e8916a" />
      {/* beard stubble */}
      <path d="M14.5 19q2 4.8 7.5 5.3-4.5 1.2-8.3-2.3z" fill="#7a4a2e" />
      {/* helmet */}
      <path d="M12 15q1-9 9.5-9t9.5 8.5z" fill="#ffc83d" />
      <path d="M12 15q1-9 9.5-9 2.5 0 4.5 1-8 0-10 8z" fill="#ffe08a" />
      <path d="M10 14.5h23.5l-0.5 2H10.5z" fill="#d99a1e" />
      {/* lamp */}
      <circle cx="29" cy="10.5" r="2.6" fill="#fff6b0" stroke="#d99a1e" stroke-width="1" />
    </svg>
  );
}

/**
 * Arm and pickaxe, pointing right at rotate(0). The arm layer's transform-origin
 * is the shoulder (4px 6px in this 30×30 box). The head's lower tip ends near
 * IMPACT when the arm is at the strike angle.
 */
function Pickaxe() {
  return (
    <svg viewBox="0 0 30 30" width="30" height="30">
      {/* sleeve and hand */}
      <path d="M2 4l8-1 1 5-8 1z" fill="#3d7bff" />
      <circle cx="11" cy="6" r="2.4" fill="#f2b48a" />
      {/* handle */}
      <path d="M9 5.2h15v1.8H9z" fill="#9a6232" />
      {/* head: curved double point */}
      <path d="M22 1q5 1.5 5.5 5 0.6 3.8-3.8 9.5 1.5-5.5-0.5-8.5-1-1.6-1.2-6z" fill="#c9d2e3" />
      <path d="M22 1q5 1.5 5.5 5-2-2.5-5.3-2.2z" fill="#f3f6fb" />
      <path d="M22.3 3.5q-3-1.6-6.5-1 3.2-2.4 6.3-1.6z" fill="#9aa6bd" />
    </svg>
  );
}
