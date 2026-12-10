import { useSignal } from '@preact/signals';
import { useEffect, useMemo, useRef } from 'preact/hooks';
import { formatNumber } from '@facet/engine';
import { useFireBed } from '../audio';
import { popTarget } from '../fx';
import { STAGE, layoutTurrets } from './layout';
import { createTurretRenderer, shotPlan, type TurretRenderer } from './render';
import { DEFAULT_LOOK, type BatteryLook } from './look';

/** Fallback shot interval from the Rapid Fire level (no engine rate given), down to a floor. */
export const BASE_SHOT_S = 1.4;
export const MIN_SHOT_S = 0.3;
export const shotPeriodS = (fireRateLevel: number): number =>
  Math.max(MIN_SHOT_S, BASE_SHOT_S / (1 + 0.12 * Math.max(0, fireRateLevel)));

/** At most one Dust release (+N pop, counter step) this often; hits in between keep accumulating. */
const PAYOUT_GAP_MS = 110;
/** At most one "CRIT +N" pop this often (4 per second). */
export const CRIT_POP_GAP_MS = 250;

interface Payout {
  id: number;
  x: number;
  y: number;
  text: string;
  crit: boolean;
}
let payoutId = 1;

interface TurretsProps {
  count: number;
  /** Rapid Fire upgrade level: faster shots. Fallback when shotsPerS is not given. */
  fireRateLevel: number;
  /**
   * Shots per second per turret from the engine (Derived.battery.shotsPerS). Wins over
   * fireRateLevel. Drawn at its true rate: bursts above 3.3/s, thicker bolts past the burst cap.
   */
  shotsPerS?: number;
  /** Draw a still battery: no shots, no chips. */
  still: boolean;
  /** Called on a bolt hit: releases held idle Dust and returns the amount (0 = nothing to show). */
  onHit?: () => number;
  /** Every bolt that lands, at stage-centre coords (the lode flashes the facet it hits). */
  onBolt?: ((x: number, y: number) => void) | undefined;
  /** What every render layer draws from (Derived.battery via lookFromBattery, or the lab). */
  look?: BatteryLook;
}

/**
 * Every owned turret (bought plus Extra Turret), ringed around the Mine gem and
 * shooting it. All turrets are shown: the layout adds rings and shrinks the
 * pixel size as the count grows (layout.ts), and a two-canvas renderer
 * draws them (render/), so hundreds stay within the frame budget.
 */
export function Turrets({
  count,
  fireRateLevel,
  shotsPerS,
  still,
  onHit,
  onBolt,
  look = DEFAULT_LOOK,
}: TurretsProps) {
  const baseRef = useRef<HTMLCanvasElement>(null);
  const fxRef = useRef<HTMLCanvasElement>(null);
  const renderer = useRef<TurretRenderer | null>(null);
  const payoutRef = useRef(onHit);
  payoutRef.current = onHit;
  const boltRef = useRef(onBolt);
  boltRef.current = onBolt;
  const lastPayout = useRef(0);
  const lastCrit = useRef(0);
  const payouts = useSignal<Payout[]>([]);
  const rate =
    shotsPerS !== undefined && shotsPerS > 0 ? shotsPerS : 1 / shotPeriodS(fireRateLevel);
  const plan = useMemo(() => shotPlan(rate), [rate]);
  const layout = useMemo(() => layoutTurrets(count), [count]);
  // Battery sound (T9): density and pitch follow the true fire rate, not the visual clamp.
  useFireBed({
    turrets: count,
    shotsPerS: rate,
    twin: look.barrel === 'twin',
    critChance: look.critChance,
    critTier: look.critTier,
    volley: look.volley,
    volleyFill: look.volleyFill,
    still,
  });

  useEffect(() => {
    const b = baseRef.current;
    const f = fxRef.current;
    if (!b || !f) return;
    const r = createTurretRenderer(b, f, (_t, hx, hy, crit) => {
      boltRef.current?.(hx, hy);
      const now = performance.now();
      const pay = payoutRef.current;
      if (!pay) return;
      // A crit gets its own gate (CRIT_POP_GAP_MS) so crit pops are not lost to the Dust gap.
      const critPop = crit && now - lastCrit.current >= CRIT_POP_GAP_MS;
      if (!critPop && now - lastPayout.current < PAYOUT_GAP_MS) return;
      lastPayout.current = now;
      const n = pay();
      if (n <= 0) return;
      if (critPop) lastCrit.current = now;
      const p: Payout = {
        id: payoutId++,
        x: STAGE.w / 2 + hx,
        y: STAGE.h / 2 + hy,
        text: critPop ? `CRIT +${formatNumber(n)}` : `+${formatNumber(n)}`,
        crit: critPop,
      };
      payouts.value = [...payouts.value.slice(-7), p];
      setTimeout(() => (payouts.value = payouts.value.filter((q) => q.id !== p.id)), 700);
      popTarget('dust', 0.35);
    });
    renderer.current = r;
    return () => {
      r.destroy();
      renderer.current = null;
    };
  }, [count > 0]);

  useEffect(() => {
    renderer.current?.setLook(look);
  }, [look, count > 0]);

  useEffect(() => {
    renderer.current?.update(layout, rate, still);
  }, [layout, rate, still, count > 0]);

  if (count <= 0) return null;
  return (
    <div
      class={`turrets${still ? ' turrets--still' : ''}`}
      aria-hidden="true"
      data-testid="turrets"
      data-count={count}
      data-drawn={layout.places.length}
      data-pixel={layout.pixel}
      data-period={plan.periodS.toFixed(2)}
      data-rate={plan.shotsPerS.toFixed(2)}
      data-burst={plan.burst}
      data-drawn-rate={plan.drawnPerS.toFixed(2)}
      data-thick={plan.thick.toFixed(2)}
    >
      <canvas ref={baseRef} class="turrets__canvas" data-testid="turrets-base" />
      <canvas ref={fxRef} class="turrets__canvas" />
      {payouts.value.map((p) => (
        <span
          key={p.id}
          class={`turret-payout${p.crit ? ' turret-payout--crit' : ''}`}
          style={{ left: `${p.x}px`, top: `${p.y}px` }}
        >
          {p.text}
        </span>
      ))}
    </div>
  );
}
