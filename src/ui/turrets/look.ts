/**
 * BatteryLook: the one input every turret render layer draws from (T0).
 * Built from Derived.battery (lookFromBattery) or by the ?debug&lab=turrets
 * lab. DEFAULT_LOOK draws the battery exactly as before the turret expansion.
 *
 * Owners: rank/barrel/heat on the base layer (T4), bolt colours, crits and
 * burst fire in bolts and impacts (T5), the Volley phase in volley-fx (T3).
 */
import type { Family } from '@facet/content';
import type { BatteryView } from '@facet/engine';

export type VolleyPhase = 'none' | 'charging' | 'ready' | 'firing';

export interface BatteryLook {
  /** Seam rank: plating palette and chevrons (T4). 0 = the starting plating. */
  rank: number;
  /** Twin Barrels owned: twin-barrel sprite and two parallel bolts. */
  barrel: 'single' | 'twin';
  /** 0..1 barrel heat from the true fire rate (Derived.battery.heat). */
  heat: number;
  /** Bolt colours; turret i uses boltColors[i % n]. Empty = the default violet. */
  boltColors: readonly string[];
  /** Socket element (gem family) per bolt colour, same order: picks the impact (T5). Missing = plain. */
  boltElements?: readonly Family[];
  /** Chance a bolt crits (crit bolts are picked by a hash of the shot index, T5). */
  critChance: number;
  /** Hot Bolts step: 0 gold, then orange, then white. */
  critTier: number;
  volley: VolleyPhase;
  /** 0..1 Volley meter (core glow while charging). */
  volleyFill: number;
}

export const DEFAULT_LOOK: BatteryLook = {
  rank: 0,
  barrel: 'single',
  heat: 0,
  boltColors: [],
  critChance: 0,
  critTier: 0,
  volley: 'none',
  volleyFill: 0,
};

export function lookFromBattery(b: BatteryView): BatteryLook {
  const v = b.volley;
  return {
    rank: b.rank,
    barrel: b.twin ? 'twin' : 'single',
    heat: b.heat,
    boltColors: b.boltColors,
    boltElements: b.sockets
      .filter((x) => x.colors !== null && x.family !== null)
      .map((x) => x.family!),
    critChance: b.critChance,
    critTier: b.critTier,
    volley: !v.owned ? 'none' : v.active ? 'firing' : v.charges > 0 ? 'ready' : 'charging',
    volleyFill: v.fill,
  };
}

/** Fields the static base layer depends on: a change redraws it. */
export const baseLayerKey = (l: BatteryLook): string =>
  `${l.rank}|${l.barrel}|${l.boltColors.join(',')}`;
