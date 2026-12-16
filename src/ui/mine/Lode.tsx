/**
 * The breakable Mine gem (X2): the lode drawn as a chunky low-poly gem with
 * trait decorations, facet-line cracks at 75/50/25% HP, a hit flash on the
 * facet a bolt lands on, the shatter into its own facets on break, the boss
 * presentation (1.4x, timer ring, weak point) and the drop-in of the next one.
 */
import type { Ref } from 'preact';
import { memo } from 'preact/compat';
import { useEffect, useImperativeHandle, useMemo, useRef, useState } from 'preact/hooks';
import type { Content } from '@facet/content';
import { formatNumber } from '@facet/engine';
import { Gem } from '../art';
import { cutGeometry, toPoints, type Point } from '../art/cuts';
import { centerOf, collectToBehindModals, pendingBatch, shake } from '../fx';
import { haptic } from '../platform';
import { crackPaths, facetAt, lodeLook, prng, type LodeLook } from './lode-look';
import type { LodeSource } from './lode-source';
import { createShatter, stageOverlay, type Shatter } from './shatter';

export const GEM_PX = 136;
export const BOSS_SCALE = 1.4;
const HOLD_MS = 60;
const DROP_DELAY_MS = 240;
const BOSS_DROP_DELAY_MS = 700;
/**
 * A break this soon after a full shatter gets the light treatment (chips and
 * the payout, no facet burst, ring or haptic). A fresh run with carried-over
 * power breaks tens of lodes a second: full bursts then bury the stage and
 * the frame rate. Breaks a second or more apart are untouched.
 */
const RAPID_BREAK_MS = 900;
const FLASH_GAP_MS = 60;
const WEAK_RADIUS_PX = 46;

export interface LodeHandle {
  /** A bolt landed at stage-centre coords: flash the facet under it. */
  hit(x: number, y: number): void;
  /** The element taps squash. */
  body(): HTMLElement | null;
  /** True when the client point is on a showing boss weak point. */
  onWeakPoint(clientX: number, clientY: number): boolean;
}

interface LodeProps {
  source: LodeSource;
  content: Content;
  still: boolean;
  haptics: boolean;
  handle: Ref<LodeHandle>;
}

interface Payout {
  id: number;
  dust: number;
  shards: number;
  packs: number;
  boss: boolean;
}
let payoutId = 1;

export function Lode({ source, content, still, haptics, handle }: LodeProps) {
  const lode = source.lode.value;
  const view = source.view.value;
  const fighting = lode.boss !== null;
  const current = useMemo(
    () =>
      lodeLook(
        {
          depth: lode.depth,
          trait: lode.trait,
          skin: lode.skin,
          boss: fighting,
          farming: lode.farming,
          family: view.family,
        },
        content,
      ),
    [lode.depth, lode.trait, lode.skin, fighting, lode.farming, view.family, content],
  );
  const [shown, setShown] = useState<LodeLook>(current);
  const [gone, setGone] = useState(false);
  const breaking = useRef(false);
  const lastBurstAt = useRef(-Infinity);
  const bodyRef = useRef<HTMLSpanElement>(null);
  const stageRef = useRef<HTMLSpanElement>(null);
  const weakRef = useRef<HTMLSpanElement>(null);
  const shatter = useRef<Shatter | null>(null);
  const lastFlash = useRef(0);
  const shownRef = useRef(shown);
  shownRef.current = shown;
  const currentRef = useRef(current);
  currentRef.current = current;
  const [payouts, setPayouts] = useState<Payout[]>([]);
  const [failNote, setFailNote] = useState(false);

  useEffect(() => {
    if (still) return;
    const s = createShatter();
    shatter.current = s;
    const draw = (ctx: CanvasRenderingContext2D, dt: number) => s.draw(ctx, dt);
    stageOverlay.draw = draw;
    return () => {
      if (stageOverlay.draw === draw) stageOverlay.draw = null;
      shatter.current = null;
    };
  }, [still]);

  const dropIn = (boss: boolean) => {
    const b = bodyRef.current;
    if (!b || still || typeof b.animate !== 'function') return;
    b.animate(
      [
        { transform: 'translateY(-150px) scale(0.6)', opacity: 0 },
        { transform: 'translateY(0) scale(1.18, 0.8)', opacity: 1, offset: 0.55 },
        { transform: 'translateY(-6px) scale(0.94, 1.07)', offset: 0.75 },
        { transform: 'none', opacity: 1 },
      ],
      { duration: boss ? 620 : 420, easing: 'cubic-bezier(0.3, 0.7, 0.4, 1)' },
    );
  };

  // A new lode without a break (Refine, boss fail, fixture swap): just swap.
  useEffect(() => {
    if (breaking.current || current.key === shown.key) return;
    setShown(current);
    setGone(false);
    dropIn(current.boss);
  }, [current.key]);

  useEffect(() => {
    const offBreak = source.events.on('lode.break', (e) => {
      const look = shownRef.current;
      const pay: Payout = {
        id: payoutId++,
        dust: e.dust,
        shards: e.shards,
        packs: e.packs.length,
        boss: e.boss,
      };
      setPayouts((p) => [...p.slice(-2), pay]);
      setTimeout(() => setPayouts((p) => p.filter((x) => x.id !== pay.id)), e.boss ? 1800 : 1100);
      const nowMs = performance.now();
      const rapid = nowMs - lastBurstAt.current < RAPID_BREAK_MS;
      if (haptics && !rapid) void haptic(e.boss ? 'success' : 'medium');
      if (still) {
        setShown(currentRef.current);
        return;
      }
      if (rapid) {
        // The lode swap is left to the running break (or the swap effect).
        shatter.current?.chips(0, 0, [...look.colors, '#ffffff'], 6, 300);
        const stage = stageRef.current;
        if (stage && source.credits) {
          const at = centerOf(stage);
          if (e.dust > 0) {
            const batch = pendingBatch({ dust: e.dust });
            collectToBehindModals('dust', at, {
              count: 1,
              colors: [look.colors[1], '#ffffff'],
              size: 4,
              durationMs: 640,
              onArrive: () => batch.releaseAll(),
            });
          }
          if (e.shards > 0) {
            const batch = pendingBatch({ shards: e.shards });
            collectToBehindModals('shards', at, {
              count: 1,
              colors: ['#4fe3ff', '#ffffff'],
              size: 4,
              durationMs: 760,
              onArrive: () => batch.releaseAll(),
            });
          }
        }
        return;
      }
      lastBurstAt.current = nowMs;
      breaking.current = true;
      const body = bodyRef.current;
      body?.classList.add('lode__body--hold');
      setTimeout(() => {
        body?.classList.remove('lode__body--hold');
        setGone(true);
        const stage = stageRef.current;
        const size = GEM_PX * (e.boss ? BOSS_SCALE : 1);
        shatter.current?.burst(look, {
          x: 0,
          y: 0,
          size,
          power: e.boss ? 1.5 : 1,
          ...(e.boss ? { slowMs: 500 } : {}),
        });
        const sh = shatter.current;
        if (sh) {
          const n = e.boss ? 3 : 1;
          sh.chips(0, 0, [...look.colors, '#ffffff'], 16 * n, e.boss ? 420 : 320);
          sh.ring(e.boss ? 190 : 120, look.colors[1], e.boss ? 0.7 : 0.42, e.boss ? 6 : 4);
          if (e.boss) sh.ring(140, '#ffd166', 0.9, 4);
        }
        if (stage) {
          const at = centerOf(stage);
          if (e.boss) shake(stage.closest('.mine__stage') ?? stage, 10, 420);
          const credit = source.credits;
          if (e.dust > 0) {
            const batch = credit ? pendingBatch({ dust: e.dust }) : null;
            collectToBehindModals('dust', at, {
              count: e.boss ? 10 : 5,
              colors: [...look.colors, '#ffffff'],
              size: 4,
              durationMs: 640,
              onArrive: () => batch?.releaseAll(),
            });
          }
          if (e.shards > 0) {
            const batch = credit ? pendingBatch({ shards: e.shards }) : null;
            collectToBehindModals('shards', at, {
              count: Math.min(8, 2 + Math.floor(e.shards / 2)),
              colors: ['#4fe3ff', '#ffffff'],
              size: 4,
              durationMs: 760,
              onArrive: () => batch?.releaseAll(),
            });
          }
          if (e.packs.length > 0) {
            collectToBehindModals('packs', at, {
              count: 3 * e.packs.length,
              colors: ['#ffd166', '#ffffff'],
              size: 6,
              durationMs: 900,
            });
          }
        }
        setTimeout(
          () => {
            breaking.current = false;
            setShown(currentRef.current);
            setGone(false);
            dropIn(currentRef.current.boss);
          },
          e.boss ? BOSS_DROP_DELAY_MS : DROP_DELAY_MS,
        );
      }, HOLD_MS);
    });
    const offStart = source.events.on('boss.start', () => {
      setFailNote(false);
      if (still) return;
      shatter.current?.ring(160, '#ff3b5c', 0.7, 6);
    });
    const offFail = source.events.on('boss.fail', () => {
      setFailNote(true);
      if (haptics) void haptic('warning');
      const b = bodyRef.current;
      if (still || !b || typeof b.animate !== 'function') return;
      b.animate(
        [
          { transform: 'none', opacity: 1 },
          { transform: 'translateY(60px) scale(0.8)', opacity: 0 },
        ],
        { duration: 450, easing: 'ease-in' },
      );
    });
    return () => {
      offBreak();
      offStart();
      offFail();
    };
  }, [source, still, haptics]);

  // Pop and chip on each new crack stage.
  const stage = breaking.current || gone ? 3 : view.crackStage;
  const lastStage = useRef(stage);
  useEffect(() => {
    if (stage > lastStage.current && !breaking.current && !still) {
      const b = bodyRef.current;
      b?.animate?.(
        [{ transform: 'none' }, { transform: 'scale(1.08) rotate(-3deg)' }, { transform: 'none' }],
        { duration: 200, easing: 'ease-out' },
      );
      shatter.current?.chips(0, 0, [...shownRef.current.colors], 8, 220);
    }
    lastStage.current = stage;
  }, [stage]);

  // Weak point placement: a new spot each time one appears.
  const weakShowing = (lode.boss?.weakPointLeftS ?? 0) > 0;
  const weakSpot = useRef<Point>([0, 0]);
  const weakWas = useRef(false);
  if (weakShowing && !weakWas.current) {
    const r = prng(Math.floor(performance.now()));
    const a = r() * Math.PI * 2;
    const d = 30 + r() * 30;
    weakSpot.current = [Math.cos(a) * d, Math.sin(a) * d * 0.8];
  }
  weakWas.current = weakShowing;

  useImperativeHandle(
    handle,
    () => ({
      hit(x, y) {
        if (still || breaking.current) return;
        const now = performance.now();
        if (now - lastFlash.current < FLASH_GAP_MS) return;
        lastFlash.current = now;
        const look = shownRef.current;
        const scale = (GEM_PX * (look.boss ? BOSS_SCALE : 1)) / 100;
        const f = cutGeometry(look.cut).facets[facetAt(look.cut, 50 + x / scale, 50 + y / scale)];
        if (!f) return;
        // Drawn on the turret canvas: an SVG flash repainted the gem layer every hit.
        shatter.current?.flash(
          f.points.map(([px, py]) => [(px - 50) * scale, (py - 50) * scale] as Point),
          0.14,
        );
      },
      body: () => bodyRef.current,
      onWeakPoint(cx, cy) {
        const el = weakRef.current;
        if (!el) return false;
        const r = el.getBoundingClientRect();
        return (
          Math.hypot(cx - (r.left + r.width / 2), cy - (r.top + r.height / 2)) <= WEAK_RADIUS_PX
        );
      },
    }),
    [still],
  );

  const hotOutline = useMemo(() => toPoints(cutGeometry(shown.cut).outline), [shown.cut]);
  const boss = lode.boss;
  const ringFrac = boss ? Math.max(0, boss.timeLeftS / boss.durationS) : 0;

  return (
    <span
      class={`lode${shown.boss ? ' lode--boss' : ''}${still ? ' lode--still' : ''}`}
      ref={stageRef}
      data-testid="lode"
      data-depth={lode.depth}
      data-trait={shown.trait}
      data-crack={stage}
      data-boss={shown.boss ? 'true' : 'false'}
    >
      {boss && (
        <svg
          class="lode__timer"
          viewBox="0 0 240 240"
          aria-hidden="true"
          data-testid="boss-timer-ring"
        >
          <circle cx="120" cy="120" r="112" class="lode__timer-track" />
          <circle
            cx="120"
            cy="120"
            r="112"
            pathLength={100}
            class={`lode__timer-fill${boss.timeLeftS <= 10 ? ' lode__timer-fill--low' : ''}`}
            style={{ strokeDashoffset: `${(100 * (1 - ringFrac)).toFixed(2)}` }}
          />
        </svg>
      )}
      <span class="mine__gem lode__gem" aria-hidden="true">
        <span ref={bodyRef} class={`lode__body${gone ? ' lode__body--gone' : ''}`}>
          <LodeArt look={shown} stage={stage} />
          <svg class="lode__over lode__flash-layer" viewBox="0 0 100 100" aria-hidden="true">
            <polygon class="lode__hot" points={hotOutline} fill="#fff" />
          </svg>
        </span>
      </span>
      {weakShowing && !gone && (
        <span
          ref={weakRef}
          class="lode__weak"
          data-testid="boss-weak-point"
          style={{
            translate: `${weakSpot.current[0].toFixed(0)}px ${weakSpot.current[1].toFixed(0)}px`,
          }}
          aria-hidden="true"
        />
      )}
      {payouts.map((p) => (
        <span
          key={p.id}
          class={`lode__payout${p.boss ? ' lode__payout--boss' : ''}`}
          aria-hidden="true"
        >
          {p.boss && <b>Boss broken</b>}
          {p.dust > 0 && <span>+{formatNumber(p.dust)} Dust</span>}
          {p.shards > 0 && (
            <span class="lode__payout-shards">
              +{formatNumber(p.shards)} {p.shards === 1 ? 'Shard' : 'Shards'}
            </span>
          )}
          {p.packs > 0 && (
            <span class="lode__payout-packs">
              +{p.packs} pack{p.packs > 1 ? 's' : ''}
            </span>
          )}
        </span>
      ))}
      {failNote && !boss && (
        <span class="lode__fail" data-testid="boss-fail-note">
          Boss held. Nothing lost.
        </span>
      )}
    </span>
  );
}

/** The gem SVG plus trait decorations and cracks. Memoised: redraws only on a new look or stage. */
const LodeArt = memo(function LodeArt({ look, stage }: { look: LodeLook; stage: number }) {
  const g = cutGeometry(look.cut);
  const cracks = useMemo(() => crackPaths(look.cut, look.seed), [look.cut, look.seed]);
  const size = GEM_PX;
  return (
    <span class="lode__art" data-cut={look.cut}>
      <Gem cut={look.cut} colors={look.colors} rarity={look.boss ? 'mythic' : 'epic'} size={size} />
      {look.trait === 'geode' && !look.boss && <GeodeCrust look={look} />}
      <svg class="lode__over" viewBox="0 0 100 100" aria-hidden="true">
        {!look.boss && <TraitDecor look={look} outline={g.outline} />}
        {look.boss && <BossDecor outline={g.outline} />}
        {cracks.slice(0, stage).map((d, i) => (
          <g key={i} class="lode__crack">
            <path d={d} class="lode__crack-dark" />
            <path d={d} class="lode__crack-lit" />
          </g>
        ))}
      </svg>
    </span>
  );
});

function outward(outline: readonly Point[], i: number, len: number): [Point, Point, Point] {
  const n = outline.length;
  const p = outline[i % n]!;
  const prev = outline[(i - 1 + n) % n]!;
  const next = outline[(i + 1) % n]!;
  const dx = p[0] - 50;
  const dy = p[1] - 50;
  const l = Math.hypot(dx, dy) || 1;
  const base1: Point = [p[0] + (prev[0] - p[0]) * 0.18, p[1] + (prev[1] - p[1]) * 0.18];
  const base2: Point = [p[0] + (next[0] - p[0]) * 0.18, p[1] + (next[1] - p[1]) * 0.18];
  return [base1, [p[0] + (dx / l) * len, p[1] + (dy / l) * len], base2];
}

function TraitDecor({ look, outline }: { look: LodeLook; outline: readonly Point[] }) {
  const n = outline.length;
  switch (look.trait) {
    case 'rich': {
      const r = prng(look.seed);
      const veins = [0, 1].map(() => {
        const a = outline[Math.floor(r() * n)]!;
        const b = outline[Math.floor(r() * n)]!;
        const m: Point = [50 + (r() - 0.5) * 20, 50 + (r() - 0.5) * 20];
        return `M${a[0].toFixed(1)},${a[1].toFixed(1)} Q${m[0].toFixed(1)},${m[1].toFixed(1)} ${b[0].toFixed(1)},${b[1].toFixed(1)}`;
      });
      return (
        <g class="lode__rich">
          {veins.map((d, i) => (
            <g key={i}>
              <path d={d} class="lode__vein-dark" />
              <path d={d} class="lode__vein" />
            </g>
          ))}
          {[0, 1, 2].map((i) => {
            const p = outline[Math.floor(r() * n)]!;
            return (
              <circle
                key={i}
                cx={50 + (p[0] - 50) * 0.55}
                cy={50 + (p[1] - 50) * 0.55}
                r="2.2"
                fill="#fffbe0"
              />
            );
          })}
        </g>
      );
    }
    case 'shardbearing': {
      const idx = [0, Math.floor(n / 3), Math.floor((2 * n) / 3)];
      return (
        <g class="lode__spikes">
          {idx.map((i) => {
            const [a, tip, b] = outward(outline, i, 14);
            return (
              <g key={i}>
                <polygon points={toPoints([a, tip, b])} fill="#4fe3ff" />
                <polygon points={toPoints([a, tip, outline[i % n]!])} fill="#d8fbff" />
              </g>
            );
          })}
        </g>
      );
    }
    case 'brittle':
      return (
        <g class="lode__brittle">
          <polygon points={toPoints(outline)} fill="#fff" fill-opacity="0.22" />
          {crackPaths('round', look.seed + 3).map((d, i) => (
            <path
              key={i}
              d={d}
              fill="none"
              stroke="#fff"
              stroke-opacity="0.55"
              stroke-width="0.6"
            />
          ))}
        </g>
      );
    case 'armored':
      return (
        <g class="lode__armor">
          <polygon
            points={toPoints(outline)}
            fill="none"
            stroke="#2b3440"
            stroke-width="7"
            stroke-linejoin="round"
          />
          <polygon
            points={toPoints(outline)}
            fill="none"
            stroke="#9fb3c8"
            stroke-width="4.5"
            stroke-linejoin="round"
          />
          {outline
            .filter((_, i) => i % 2 === 0)
            .map(([x, y], i) => (
              <circle
                key={i}
                cx={x + (50 - x) * 0.04}
                cy={y + (50 - y) * 0.04}
                r="1.8"
                fill="#e8eef5"
                stroke="#2b3440"
                stroke-width="0.6"
              />
            ))}
        </g>
      );
    default:
      return null;
  }
}

function BossDecor({ outline }: { outline: readonly Point[] }) {
  const n = outline.length;
  const corners = [0, Math.round(n / 3), Math.round((2 * n) / 3)];
  return (
    <g class="lode__boss-decor">
      {corners.map((i) => {
        const [a, tip, b] = outward(outline, i, 12);
        return (
          <polygon
            key={i}
            points={toPoints([a, tip, b])}
            fill="#2a0612"
            stroke="#ff3b5c"
            stroke-width="0.8"
          />
        );
      })}
      <polygon
        points={toPoints(outline)}
        fill="none"
        stroke="#2a0612"
        stroke-width="3.5"
        stroke-linejoin="round"
      />
    </g>
  );
}

/** Geode: a rock crust over the lower half, crystal showing above. */
function GeodeCrust({ look }: { look: LodeLook }) {
  const g = cutGeometry(look.cut);
  const r = prng(look.seed + 11);
  const rock = g.outline.map(
    ([x, y]) => [50 + (x - 50) * (1.1 + r() * 0.06), 50 + (y - 50) * (1.1 + r() * 0.06)] as Point,
  );
  const id = `geode-${look.seed}`;
  const edge: Point[] = [[-5, 105]];
  for (let x = -5; x <= 105; x += 11) edge.push([x, 52 + (r() * 2 - 1) * 7]);
  edge.push([105, 105]);
  return (
    <svg class="lode__geode" viewBox="0 0 100 100" aria-hidden="true">
      <clipPath id={id}>
        <polygon points={toPoints(edge)} />
      </clipPath>
      <g clip-path={`url(#${id})`}>
        <polygon
          points={toPoints(rock)}
          fill="#6b5646"
          stroke="#2c221b"
          stroke-width="2.5"
          stroke-linejoin="round"
        />
        {[0, 1, 2, 3, 4].map((i) => (
          <circle key={i} cx={20 + r() * 60} cy={62 + r() * 30} r={1.5 + r() * 2} fill="#4a3a2f" />
        ))}
      </g>
    </svg>
  );
}
