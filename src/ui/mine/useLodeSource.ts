/**
 * Picks the Mine's lode source: the store, or the lab mock for
 * ?debug&lab=mine (&depth=30 &boss=1|wait &trait=rich &turrets=300 &break=5 &fail=1).
 */
import { useEffect, useMemo } from 'preact/hooks';
import { LODE_TRAITS, REALM_FAMILIES, type LodeTraitId } from '@facet/content';
import type { GameStore } from '@facet/engine';
import { createMockLode } from './mock-lode';
import { storeLodeSource, type LodeSource } from './lode-source';
import { realmLabParams } from './realm/look';

export interface MineLab {
  turrets: number | null;
}

export function mineLabParams(search: string): {
  depth: number;
  boss: 'fighting' | 'waiting' | undefined;
  trait: LodeTraitId | undefined;
  turrets: number | null;
  breakS: number;
  fail: boolean;
} | null {
  const q = new URLSearchParams(search);
  // The ult lab (?debug&lab=ults) fights a lab lode too.
  if (!q.has('debug') || (q.get('lab') !== 'mine' && q.get('lab') !== 'ults')) return null;
  const num = (k: string, d: number) => {
    const v = Number(q.get(k));
    return q.has(k) && Number.isFinite(v) && v > 0 ? v : d;
  };
  const b = q.get('boss');
  const t = q.get('trait');
  return {
    depth: Math.floor(num('depth', 30)),
    boss: b === '1' || b === 'fight' ? 'fighting' : b === 'wait' ? 'waiting' : undefined,
    trait: (LODE_TRAITS as readonly string[]).includes(t ?? '') ? (t as LodeTraitId) : undefined,
    turrets: q.has('turrets') ? Math.floor(num('turrets', 23)) : null,
    breakS: num('break', 5),
    fail: q.get('fail') === '1',
  };
}

export function useLodeSource(store: GameStore): { source: LodeSource; lab: MineLab | null } {
  const params = useMemo(
    () => (typeof location === 'undefined' ? null : mineLabParams(location.search)),
    [],
  );
  const source = useMemo<LodeSource>(() => {
    if (!params) return storeLodeSource(store);
    // &realm=fire: every lab lode sits in that realm's layer (&layer=0 keeps surface layers).
    const realm = realmLabParams(location.search);
    const m = createMockLode({
      depth: params.depth,
      ...(params.boss ? { boss: params.boss } : {}),
      breakS: params.breakS,
      bossFails: params.fail,
      ...(params.trait ? { trait: params.trait } : {}),
      traits: store.content.lodeTraits,
      ...(realm?.realm && !realm.surfaceLayer ? { family: REALM_FAMILIES[realm.realm][0]! } : {}),
    });
    return m;
  }, [store, params]);
  useEffect(() => {
    if (!('step' in source)) return;
    const mock = source as ReturnType<typeof createMockLode>;
    const step = (dt: number) => mock.step(dt);
    let last = performance.now();
    const id = setInterval(() => {
      const now = performance.now();
      step(Math.min(0.25, (now - last) / 1000));
      last = now;
    }, 100);
    return () => clearInterval(id);
  }, [source]);
  return { source, lab: params ? { turrets: params.turrets } : null };
}
