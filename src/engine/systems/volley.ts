/**
 * Volley (turret expansion). Owned by T3.
 *
 * The Overcharge node (content id 'rich-veins', Mods.volley) as a charge: the
 * meter fills one charge every Mods.volley.intervalS; a Volley gives
 * Mods.volley.mult x fire rate for durationS.
 *
 * Contract (T0): the Overcharge timer moved here from store.ts unchanged. It
 * runs in preTick, before income is credited, exactly as it did. With
 * Auto-Volley on (Settings.automation.volley, the default) a full meter fires at
 * once: today's cycle, so the simulator output is identical to schema 3.
 *
 * T3 adds: Auto-Volley off banks charges up to Mods.volley.bank, fireVolley()
 * spends one, a full meter on a full bank fires one by itself (no charge is
 * ever wasted). Banked charges live in run.volley and reset on Refine.
 */
import type { Mods } from '../economy';
import { NotImplementedError } from '../errors';
import type { GameState, VolleyView } from '../types';
import type { EngineSystem, SystemContext } from './types';

/** Advance the meter and any burst by dtS (the schema 3 Overcharge timer). */
export function advanceVolley(s: GameState, dtS: number, ctx: SystemContext): void {
  const v = ctx.mods.volley;
  if (!v) return;
  const st = s.run.volley;
  if (st.activeForS > 0) {
    st.activeForS = Math.max(0, st.activeForS - dtS);
    if (st.activeForS === 0) ctx.events.emit('volley.end', {});
    return;
  }
  st.nextInS -= dtS;
  if (st.nextInS <= 0) {
    st.activeForS = v.durationS;
    st.nextInS = v.intervalS;
    s.stats.volleysFired += 1;
    ctx.events.emit('volley.fire', { auto: true, durationS: v.durationS, mult: v.mult });
  }
}

/** Fire one banked charge by hand. */
export function fireVolley(_s: GameState, _ctx: SystemContext): void {
  throw new NotImplementedError('fireVolley', 'T3 Volley');
}

/** Derived.battery.volley. */
export function volleyView(s: Readonly<GameState>, m: Mods): VolleyView {
  const v = m.volley;
  const st = s.run.volley;
  const intervalS = v?.intervalS ?? 0;
  return {
    owned: v !== null,
    auto: s.settings.automation.volley,
    charges: st.charges,
    bank: v?.bank ?? 0,
    fill:
      v === null || intervalS <= 0
        ? 0
        : st.activeForS > 0
          ? 0
          : Math.min(1, Math.max(0, 1 - st.nextInS / intervalS)),
    nextInS: Math.max(0, st.nextInS),
    active: v !== null && st.activeForS > 0,
    activeForS: v !== null ? st.activeForS : 0,
    durationS: v?.durationS ?? 0,
    mult: v?.mult ?? 1,
  };
}

export const volleySystem: EngineSystem = {
  id: 'volley',
  preTick(s, dtS, ctx) {
    advanceVolley(s, dtS, ctx);
  },
};
