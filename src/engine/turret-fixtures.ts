/**
 * Turret expansion fixtures (T0). UI threads (T3 Volley button, T4 battery
 * art, T5 shot FX, T6 sockets UI, T7 Armory UI, T8 upgrade feedback) render
 * against these through store.actions.replaceState(...) and the
 * ?debug&lab=turrets lab until the engine packages land. Pure data builders,
 * deterministic, no clock.
 */
import type { Content, EmplacementTypeId, Family, GemDef, GemId } from '@facet/content';
import { EMPLACEMENT_TYPES, FOCUS_SOCKET_COUNT, MARK_MAX, RARITIES } from '@facet/content';
import type { Phase2FixtureOptions } from './phase2-fixtures';
import { phase2FixtureState } from './phase2-fixtures';
import type { ArmoryState, GameState, SocketsState, VolleyState } from './types';

export const TURRET_FIXTURE_PRESETS = ['early', 'mid', 'maxed'] as const;
export type TurretFixturePreset = (typeof TURRET_FIXTURE_PRESETS)[number];

export const VOLLEY_FIXTURE_PHASES = ['none', 'charging', 'ready', 'banked', 'firing'] as const;
/**
 * none: Overcharge not owned. charging: meter at 60%, Auto-Volley on. ready: one
 * charge banked, Auto-Volley off. banked: two banked, meter at 60%. firing: a
 * Volley mid-burst.
 */
export type VolleyFixturePhase = (typeof VOLLEY_FIXTURE_PHASES)[number];

/** Turrets tree levels per preset (content ids; display names in content/upgrades.ts). */
const PRESET_UPGRADES: Record<TurretFixturePreset, Record<string, number>> = {
  early: { 'deeper-shafts': 3, 'second-mine': 1 },
  mid: {
    'deeper-shafts': 10,
    overclock: 3,
    'crit-cores': 3,
    'hot-bolts': 1,
    'second-mine': 2,
    'steady-hands': 2,
    'rich-veins': 1,
  },
  maxed: {
    'deeper-shafts': 25,
    overclock: 10,
    'twin-barrels': 1,
    'crit-cores': 10,
    'hot-bolts': 3,
    'second-mine': 5,
    'steady-hands': 10,
    'rich-veins': 1,
  },
};

const PRESET: Record<
  TurretFixturePreset,
  { mines: number; sockets: Family[]; marks: number; volley: VolleyFixturePhase; depth: number }
> = {
  early: { mines: 12, sockets: ['ember'], marks: 1, volley: 'none', depth: 24 },
  mid: { mines: 38, sockets: ['ember', 'storm'], marks: 3, volley: 'charging', depth: 61 },
  maxed: {
    mines: 84,
    sockets: ['ember', 'storm', 'lumen'],
    marks: MARK_MAX,
    volley: 'banked',
    depth: 140,
  },
};

export function fixtureVolley(phase: VolleyFixturePhase, intervalS = 60): VolleyState {
  switch (phase) {
    case 'none':
    case 'charging':
      return { nextInS: intervalS * 0.4, activeForS: 0, charges: 0 };
    case 'ready':
      return { nextInS: intervalS, activeForS: 0, charges: 1 };
    case 'banked':
      return { nextInS: intervalS * 0.4, activeForS: 0, charges: 2 };
    case 'firing':
      return { nextInS: intervalS, activeForS: 3.2, charges: 0 };
  }
}

/** Every type at `mark`, or per-type marks. */
export function fixtureArmory(
  marks: number | Partial<Record<EmplacementTypeId, number>> = 1,
): ArmoryState {
  return {
    marks: Object.fromEntries(
      EMPLACEMENT_TYPES.map((t) => [
        t,
        Math.min(MARK_MAX, Math.max(1, typeof marks === 'number' ? marks : (marks[t] ?? 1))),
      ]),
    ) as ArmoryState['marks'],
  };
}

/** The best gem of a family in content (highest rarity, then first). */
function bestOf(content: Content, family: Family): GemDef | undefined {
  let best: GemDef | undefined;
  for (const g of content.gems)
    if (
      g.family === family &&
      (!best || RARITIES.indexOf(g.rarity) > RARITIES.indexOf(best.rarity))
    )
      best = g;
  return best;
}

/**
 * Sockets holding the best gem of each family, in order (at most
 * FOCUS_SOCKET_COUNT); `open` sockets open (default: as many as families).
 * Adds the gems to `s.collection` (stars, radiant) so points are real.
 */
export function fixtureSockets(
  s: GameState,
  content: Content,
  families: readonly Family[],
  o: { open?: number; stars?: number; radiant?: boolean } = {},
): SocketsState {
  const gems: (GemId | null)[] = Array.from({ length: FOCUS_SOCKET_COUNT }, () => null);
  families.slice(0, FOCUS_SOCKET_COUNT).forEach((f, i) => {
    const g = bestOf(content, f);
    if (!g) return;
    gems[i] = g.id;
    const prev = s.collection[g.id];
    s.collection = {
      ...s.collection,
      [g.id]: {
        stars: o.stars ?? 5,
        overflow: prev?.overflow ?? 0,
        firstFound: prev?.firstFound ?? s.createdAt,
        seen: true,
        radiant: o.radiant ?? false,
      },
    };
  });
  const open = Math.min(FOCUS_SOCKET_COUNT, Math.max(o.open ?? families.length, 0));
  return {
    gems,
    open: Array.from({ length: FOCUS_SOCKET_COUNT }, (_, i) => i < open),
    rewarded: families.slice(0, FOCUS_SOCKET_COUNT),
  };
}

export interface TurretFixtureOptions extends Phase2FixtureOptions {
  preset?: TurretFixturePreset;
  /** Families to socket, in socket order (default by preset). */
  sockets?: Family[];
  /** Sockets open (default: as many as socketed families). */
  socketsOpen?: number;
  /** Every Mark, or per type (default by preset). */
  marks?: number | Partial<Record<EmplacementTypeId, number>>;
  volley?: VolleyFixturePhase;
  /** Turrets tree levels on top of the preset's. */
  upgrades?: Record<string, number>;
}

/**
 * A battery save on top of phase2FixtureState. early: 12 turrets, Rapid Fire 3,
 * one Ember socket. mid: 38 turrets (7 Seams), most of the Turrets tree,
 * Overcharge charging, Ember and Storm sockets, Marks III. maxed: 84 turrets,
 * the full tree with Twin Barrels, three sockets, Marks V, two Volleys banked.
 */
export function turretFixtureState(content: Content, o: TurretFixtureOptions = {}): GameState {
  const preset = PRESET[o.preset ?? 'mid'];
  const s = phase2FixtureState(content, { mines: o.mines ?? preset.mines, ...o });
  s.run.mines = o.mines ?? preset.mines;
  s.run.upgrades = { ...PRESET_UPGRADES[o.preset ?? 'mid'], ...o.upgrades };
  s.records = { ...s.records, bestDepth: Math.max(s.records.bestDepth, preset.depth) };
  s.sockets = fixtureSockets(s, content, o.sockets ?? preset.sockets, {
    ...(o.socketsOpen !== undefined ? { open: o.socketsOpen } : {}),
  });
  s.armory = fixtureArmory(o.marks ?? preset.marks);
  const phase = o.volley ?? preset.volley;
  if (phase === 'none') delete s.run.upgrades['rich-veins'];
  else s.run.upgrades['rich-veins'] = 1;
  s.run.volley = fixtureVolley(phase);
  s.settings = {
    ...s.settings,
    automation: { ...s.settings.automation, volley: phase === 'charging' || phase === 'none' },
  };
  s.stats = { ...s.stats, volleysFired: phase === 'none' ? 0 : 140, marksBought: 0 };
  s.stats.marksBought = Object.values(s.armory.marks).reduce((a, m) => a + (m - 1), 0);
  return s;
}
