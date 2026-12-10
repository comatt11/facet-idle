/**
 * Turret lab (T0): ?debug&lab=turrets drives the Mine battery from URL
 * parameters on a mock, never the save:
 *   turrets=60 rank=6 rate=10 (shots/s) twin=1 crit=0.3 crittier=2
 *   sockets=ember,storm,lumen volley=none|charge|ready|fire fill=0.5
 * Every turret package (T3 to T8) checks its look here. Without the
 * parameters the battery is the store's.
 */
import { useMemo } from 'preact/hooks';
import type { Content, Family } from '@facet/content';
import { FAMILIES, RARITIES } from '@facet/content';
import { batteryHeat } from '@facet/engine';
import type { BatteryLook, VolleyPhase } from './look';
import { DEFAULT_LOOK } from './look';

export interface TurretLabParams {
  turrets: number;
  rank: number;
  /** Shots per second per turret (the engine's true rate). */
  rate: number;
  twin: boolean;
  crit: number;
  critTier: number;
  sockets: Family[];
  volley: VolleyPhase;
  fill: number;
}

const VOLLEY: Record<string, VolleyPhase> = {
  none: 'none',
  charge: 'charging',
  ready: 'ready',
  fire: 'firing',
};

const numParam = (q: URLSearchParams, k: string, d: number, min: number, max: number): number => {
  const v = Number(q.get(k));
  return q.has(k) && Number.isFinite(v) ? Math.min(max, Math.max(min, v)) : d;
};

export function turretLabParams(search: string): TurretLabParams | null {
  const q = new URLSearchParams(search);
  if (!q.has('debug') || q.get('lab') !== 'turrets') return null;
  const sockets = (q.get('sockets') ?? '')
    .split(',')
    .filter((f): f is Family => (FAMILIES as readonly string[]).includes(f))
    .slice(0, 3);
  return {
    turrets: Math.round(numParam(q, 'turrets', 60, 0, 1000)),
    rank: Math.round(numParam(q, 'rank', 6, 0, 40)),
    rate: numParam(q, 'rate', 1 / 1.4, 0.05, 1000),
    twin: q.get('twin') === '1',
    crit: numParam(q, 'crit', 0, 0, 1),
    critTier: Math.round(numParam(q, 'crittier', 0, 0, 3)),
    sockets,
    volley: VOLLEY[q.get('volley') ?? 'none'] ?? 'none',
    fill: numParam(q, 'fill', 0.5, 0, 1),
  };
}

/** Bolt colour of a family in the lab: its best gem's first colour. */
function familyColor(content: Content, family: Family): string | null {
  let best: { rank: number; color: string } | null = null;
  for (const g of content.gems) {
    if (g.family !== family) continue;
    const rank = RARITIES.indexOf(g.rarity);
    if (!best || rank > best.rank) best = { rank, color: g.colors[0] };
  }
  return best?.color ?? null;
}

export function labLook(p: TurretLabParams, content: Content): BatteryLook {
  return {
    ...DEFAULT_LOOK,
    rank: p.rank,
    barrel: p.twin ? 'twin' : 'single',
    heat: batteryHeat(p.rate),
    boltColors: p.sockets.map((f) => familyColor(content, f)).filter((c): c is string => !!c),
    boltElements: p.sockets.filter((f) => familyColor(content, f) !== null),
    critChance: p.crit,
    critTier: p.critTier,
    volley: p.volley,
    volleyFill: p.volley === 'firing' ? 0 : p.volley === 'charging' ? p.fill : 1,
  };
}

export interface TurretLab {
  params: TurretLabParams;
  look: BatteryLook;
}

/** The lab's mock battery, or null outside ?debug&lab=turrets. */
export function useTurretLab(content: Content): TurretLab | null {
  return useMemo(() => {
    if (typeof location === 'undefined') return null;
    const params = turretLabParams(location.search);
    return params ? { params, look: labLook(params, content) } : null;
  }, [content]);
}
