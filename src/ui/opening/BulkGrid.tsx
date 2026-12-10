/**
 * Bulk open: no fan, sorted grid highest rarity first, same per-rarity glow,
 * no shake or slow-mo. Cards fade in with a short stagger.
 *
 * Fusion Press (Y3): when the bulk open came from openBulk with fusions, the
 * grid plays them after it lands, one wave per input rarity. Each link marks its
 * three cards, slides two into the third, slams (flash, ring, shake that grows
 * 2 px per chain link, fusion.slam) and punches the fused gem into that slot.
 * The other two slots stay as husks. A "Fusion ×n" counter counts the slams.
 */
import { signal } from '@preact/signals';
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'preact/hooks';
import type { GemDef, PackTier, Rarity } from '@facet/content';
import type { FusionLink, OpenResult, RevealedCard } from '@facet/engine';
import { centerOf, collectTo, cssVar, fx, pendingBatch, pop, shake } from '../fx';
import type { PendingBatch } from '../fx';
import { Card } from './Card';
import { FAN_MS, FAN_STAGGER_MS } from './rarity';
import type { CardView } from './revealMachine';
import './fusion.css';

/** What a bulk open with the Fusion Press hands the grid (set by the Packs screen). */
export interface BulkFusionFeed {
  /** The bulk open's results: the same card objects the grid renders. */
  results: readonly OpenResult[];
  fusions: readonly FusionLink[];
  resolveGem: (id: string) => GemDef;
  /** Emit fusion.slam (audio, haptics). The grid owns the timing. */
  emit: (payload: { from: Rarity; chain: number }) => void;
}

/**
 * The latest bulk open's fusions. A signal rather than a prop so the reveal
 * machine and PackOpening stay unchanged: the grid matches it to its cards by
 * object identity and ignores a feed that is not for them.
 */
export const bulkFusion = signal<BulkFusionFeed | null>(null);

/** Timings at speed 1, ms. */
export const FUSION_MS = {
  /** After the grid's own fan-in. */
  settle: 380,
  mark: 260,
  gather: 300,
  /** Punch-in and husk fade before the next wave. */
  land: 420,
  /** Max stagger between links of one wave. */
  stagger: 160,
  /** A wave's links all start within this window. */
  waveSpread: 720,
} as const;

/** Shake per slam: 4 px plus 2 px per chain link. */
export const slamShakePx = (chain: number): number => 2 + 2 * chain;

type Mode = 'idle' | 'fusing' | 'mark' | 'gather' | 'husk' | 'out';

interface Slot {
  view: CardView;
  mode: Mode;
  /** Bumped when the slot's card is replaced (remounts the Card). */
  gen: number;
  chain: number;
}

interface Step {
  link: FusionLink;
  index: number;
  target: number;
  others: number[];
}

/** Waves of steps (one per input rarity, in order), or null if the feed is not for these cards. */
export function planFusions(
  cards: readonly CardView[],
  feed: BulkFusionFeed | null,
): Step[][] | null {
  if (!feed || feed.fusions.length === 0) return null;
  const at = new Map<RevealedCard, number>();
  cards.forEach((v, i) => at.set(v.card, i));
  const outSlot: number[] = [];
  const waves: Step[][] = [];
  let lastFrom: Rarity | null = null;
  for (const [index, link] of feed.fusions.entries()) {
    const slots: number[] = [];
    for (const input of link.inputs) {
      const slot =
        'pack' in input
          ? at.get(feed.results[input.pack]?.cards[input.card] as RevealedCard)
          : outSlot[input.fusion];
      if (slot === undefined) return null;
      slots.push(slot);
    }
    const [target, ...others] = slots as [number, ...number[]];
    outSlot[index] = target;
    if (link.from !== lastFrom) waves.push([]);
    lastFrom = link.from;
    waves[waves.length - 1]!.push({ link, index, target, others });
  }
  return waves;
}

export function BulkGrid({
  cards,
  tier,
  reducedMotion,
  speed,
}: {
  cards: CardView[];
  tier: PackTier;
  reducedMotion: boolean;
  speed: number;
}) {
  // peek: the Packs screen sets the feed before the machine hands over these cards.
  const plan = useMemo(() => {
    const feed = bulkFusion.peek();
    return { waves: planFusions(cards, feed), feed };
  }, [cards]);
  // A new bulk open replaces `cards`: restart the slots from them.
  const [shown, setShown] = useState(plan);
  const [slots, setSlots] = useState<Slot[]>(() => initialSlots(cards, plan.waves));
  const [count, setCount] = useState(0);
  const [best, setBest] = useState(0);
  if (shown !== plan) {
    setShown(plan);
    setSlots(initialSlots(cards, plan.waves));
    setCount(0);
    setBest(0);
  }
  const grid = useRef<HTMLDivElement>(null);
  const counter = useRef<HTMLSpanElement>(null);
  const els = useRef<(HTMLDivElement | null)[]>([]);

  const held = useRef<PendingBatch | null>(null);
  useLayoutEffect(() => {
    const waves = plan.waves;
    const f = plan.feed;
    if (!waves || !f) return;
    // Fused gems were credited by the engine: hold their Shards and new gems until they land.
    const outs = waves.flat().map((s) => f.fusions[s.index]!.output);
    held.current = pendingBatch({
      shards: outs.reduce((a, c) => a + c.shards, 0),
      collection: outs.filter((c) => c.isNew).length,
    });
    return () => {
      held.current?.releaseAll();
      held.current = null;
    };
  }, [plan]);

  useEffect(() => {
    const waves = plan.waves;
    const f = plan.feed;
    if (!waves || !f) return;
    const timers: ReturnType<typeof setTimeout>[] = [];
    const after = (ms: number, fn: () => void) => timers.push(setTimeout(fn, ms));
    const ms = (v: number) => Math.max(0, Math.round(v / speed));
    const set = (i: number, patch: Partial<Slot>) =>
      setSlots((ss) => ss.map((s, j) => (j === i ? { ...s, ...patch } : s)));

    const finish = () => {
      setSlots((ss) => finalSlots(ss, waves, f));
      const all = waves.flat();
      setCount(all.length);
      setBest(Math.max(...all.map((s) => s.link.chain)));
      held.current?.releaseAll();
    };

    if (reducedMotion) {
      finish();
      const top = waves.flat().reduce((a, s) => (s.link.chain > a.link.chain ? s : a));
      f.emit({ from: top.link.from, chain: top.link.chain });
      return () => timers.forEach(clearTimeout);
    }

    const slam = (step: Step) => {
      const { link, target, others } = step;
      const out = f.fusions[step.index]!.output;
      for (const o of others) {
        els.current[o]?.getAnimations?.().forEach((a) => a.cancel());
        set(o, { mode: 'husk' });
      }
      els.current[target]?.getAnimations?.().forEach((a) => a.cancel());
      setSlots((ss) =>
        ss.map((s, j) =>
          j === target
            ? {
                view: {
                  card: out,
                  gem: f.resolveGem(out.gemId),
                  order: s.view.order,
                  revealed: true,
                },
                mode: 'out',
                gen: s.gen + 1,
                chain: link.chain,
              }
            : s,
        ),
      );
      setCount((c) => c + 1);
      setBest((b) => Math.max(b, link.chain));
      pop(counter.current, 0.8 + 0.2 * link.chain);
      f.emit({ from: link.from, chain: link.chain });
      shake(grid.current, slamShakePx(link.chain), 260 + 40 * link.chain);
      const el = els.current[target];
      if (!el) return;
      const at = centerOf(el);
      const gem = f.resolveGem(out.gemId);
      const rarity = cssVar(`--rarity-${gem.rarity}`, gem.colors[0]);
      const ps = fx();
      ps?.ring({
        x: at.x,
        y: at.y,
        radius: 70 + 18 * link.chain,
        color: rarity,
        lifeMs: 420,
        width: 5,
      });
      ps?.burst({
        x: at.x,
        y: at.y,
        count: 16 + 6 * link.chain,
        colors: [gem.colors[0], gem.colors[1], '#ffffff'],
        speed: 280,
        gravity: 520,
        lifeMs: 800,
        size: 4,
        shape: 'shard',
      });
      ps?.burst({
        x: at.x,
        y: at.y,
        count: 10,
        colors: ['#ffffff', rarity],
        speed: 160,
        gravity: -60,
        lifeMs: 600,
        size: 2.5,
        shape: 'star',
      });
      if (out.shards > 0)
        after(ms(260), () =>
          collectTo('shards', at, {
            count: Math.min(8, 2 + Math.round(Math.log2(1 + out.shards))),
            colors: [cssVar('--accent', '#b388ff'), '#ffffff'],
            onArrive: () => held.current?.release('shards', out.shards),
          }),
        );
      if (out.isNew)
        after(ms(260), () =>
          collectTo('collection', at, {
            count: 6,
            colors: [rarity, '#ffffff'],
            onArrive: () => held.current?.release('collection', 1),
          }),
        );
    };

    const gather = (step: Step) => {
      const to = els.current[step.target];
      if (!to) return;
      const c = centerOf(to);
      for (const o of step.others) {
        const el = els.current[o];
        if (!el?.animate) continue;
        const from = centerOf(el);
        el.animate(
          [
            { transform: 'translate(0,0) scale(1)' },
            {
              transform: `translate(${c.x - from.x}px,${c.y - from.y}px) scale(0.55) rotate(${o % 2 ? 8 : -8}deg)`,
              opacity: 0.85,
            },
          ],
          {
            duration: ms(FUSION_MS.gather),
            easing: 'cubic-bezier(0.55,0,0.9,0.35)',
            fill: 'forwards',
          },
        );
      }
      to.animate?.(
        [
          { transform: 'scale(1)' },
          { transform: 'scale(0.88)', offset: 0.7 },
          { transform: 'scale(0.82)' },
        ],
        { duration: ms(FUSION_MS.gather), easing: 'ease-in', fill: 'forwards' },
      );
    };

    let t = ms(FAN_MS + FAN_STAGGER_MS * Math.min(cards.length, 12) + FUSION_MS.settle);
    for (const wave of waves) {
      const stagger = Math.min(FUSION_MS.stagger, FUSION_MS.waveSpread / wave.length);
      // The grid is sorted highest rarity first, so waves climb from the bottom: follow them.
      const first = wave[0]!;
      after(Math.max(0, t - ms(220)), () =>
        els.current[first.target]?.scrollIntoView?.({ block: 'center', behavior: 'smooth' }),
      );
      wave.forEach((step, k) => {
        const start = t + ms(stagger * k);
        after(start, () => {
          for (const i of [step.target, ...step.others]) set(i, { mode: 'mark' });
        });
        after(start + ms(FUSION_MS.mark), () => {
          for (const i of [step.target, ...step.others]) set(i, { mode: 'gather' });
          gather(step);
        });
        after(start + ms(FUSION_MS.mark + FUSION_MS.gather), () => slam(step));
      });
      t += ms(stagger * (wave.length - 1) + FUSION_MS.mark + FUSION_MS.gather + FUSION_MS.land);
    }
    after(t, finish);
    return () => {
      timers.forEach(clearTimeout);
      for (const el of els.current) el?.getAnimations?.().forEach((a) => a.cancel());
    };
  }, [plan]);

  const total = plan.waves?.flat().length ?? 0;
  return (
    <div class="bulk-wrap" data-fusions={total || undefined}>
      {total > 0 && (
        <div
          class="fusion-counter"
          data-testid="fusion-counter"
          data-live={count > 0 ? '' : undefined}
          aria-live="polite"
        >
          <span ref={counter} class="fusion-counter__pill">
            <span class="fusion-counter__label">Fusion</span>
            <span class="fusion-counter__n">×{count}</span>
            {best >= 2 && <span class="fusion-counter__chain">chain {best}</span>}
          </span>
        </div>
      )}
      <div ref={grid} class="bulk" data-testid="bulk-grid">
        {slots.map((s, i) => (
          <div
            key={i}
            ref={(el) => {
              els.current[i] = el;
            }}
            class="fuse-slot"
            data-mode={s.mode === 'idle' ? undefined : s.mode}
            data-chain={s.mode === 'out' ? s.chain : undefined}
            data-testid={s.mode === 'out' ? 'fusion-output' : undefined}
          >
            {s.mode !== 'husk' && (
              <Card
                key={`${s.view.card.gemId}-${i}-${s.gen}`}
                view={s.view}
                tier={tier}
                stage={null}
                fanned
                index={s.gen > 0 ? 0 : Math.min(i, 12)}
                reducedMotion={reducedMotion}
                speed={speed}
                lite
              />
            )}
          </div>
        ))}
      </div>
    </div>
  );
}

function initialSlots(cards: readonly CardView[], waves: Step[][] | null): Slot[] {
  const fusing = new Set<number>();
  for (const s of waves?.flat() ?? []) for (const i of [s.target, ...s.others]) fusing.add(i);
  return cards.map((view, i) => ({
    view,
    mode: fusing.has(i) ? 'fusing' : 'idle',
    gen: 0,
    chain: 0,
  }));
}

/** Every link applied: outputs in their slots, husks where inputs left. */
function finalSlots(ss: readonly Slot[], waves: Step[][], f: BulkFusionFeed): Slot[] {
  const next = ss.map((s) => ({ ...s }));
  for (const step of waves.flat()) {
    for (const o of step.others) next[o] = { ...next[o]!, mode: 'husk' };
    const out = f.fusions[step.index]!.output;
    const cur = next[step.target]!;
    const already = cur.mode === 'out' && cur.chain >= step.link.chain;
    if (!already)
      next[step.target] = {
        view: { card: out, gem: f.resolveGem(out.gemId), order: cur.view.order, revealed: true },
        mode: 'out',
        gen: cur.gen + 1,
        chain: step.link.chain,
      };
  }
  return next;
}
