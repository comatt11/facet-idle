/**
 * Where Dust comes from: incomePerSecond split into named factors whose product
 * is the current income (coherence pass PR 2, the Mine "Power" panel).
 *
 * Every factor is recomputed from the same sources computeMods reads, so the
 * breakdown cannot drift silently: anything the named factors miss lands in an
 * 'other' factor, and the unit test asserts there is none.
 */
import type { Content, GemId, SetBonusDef } from '@facet/content';
import type { Mods } from './economy';
import {
  collectionMultiplier,
  incomePerSecond,
  seamMultiplier,
  totalMines,
  turretMult,
  volleyActive,
} from './economy';
import { GLINT_TUNING } from './systems/glint';
import { radiantIncomeMult } from './systems/radiant';
import { renown } from './systems/trophies';
import { BASE_MINE_DUST_PER_S } from './tuning';
import type { GameState } from './types';

export type IncomeFactorId =
  | 'turrets'
  | 'seam'
  | 'turretUpgrades'
  | 'boosters'
  | 'collection'
  | 'renown'
  | 'radiant'
  | 'prismLight'
  | 'burst'
  | 'other';

export interface IncomeFactor {
  id: IncomeFactorId;
  /**
   * 'base' is Dust per second before multipliers (turrets x base rate);
   * every other factor is a multiplier (1 = no effect).
   */
  kind: 'base' | 'mult';
  value: number;
}

export interface IncomeBreakdown {
  /** In display order. Product of every value equals `total`. */
  factors: IncomeFactor[];
  /** incomePerSecond right now (Volley and Frenzy included). */
  total: number;
  /** Turrets producing (bought plus Extra Turret). */
  turrets: number;
}

/** Product of the levels of upgrades or perks whose effect is incomeMult. */
function incomeMultOf(
  defs: readonly { id: string; effect: { kind: string; perLevel?: number } }[],
  levels: Readonly<Record<string, number>>,
): number {
  let m = 1;
  for (const d of defs) {
    const level = levels[d.id] ?? 0;
    if (level <= 0) continue;
    // Calibration (turretOutput) compounds; incomeMult is additive per level.
    if (d.effect.kind === 'incomeMult') m *= 1 + (d.effect.perLevel ?? 0) * level;
    else if (d.effect.kind === 'turretOutput') m *= (1 + (d.effect.perLevel ?? 0)) ** level;
  }
  return m;
}

export function incomeBreakdown(state: GameState, content: Content, mods: Mods): IncomeBreakdown {
  const turrets = totalMines(state, mods);
  const frenzy = state.glint.frenzyLeftS > 0 ? GLINT_TUNING.frenzyMult : 1;
  const volley = volleyActive(state, mods) && mods.volley ? mods.volley.mult : 1;

  const upgradeIncome = incomeMultOf(content.upgrades, state.run.upgrades);
  const prismLight = incomeMultOf(content.prismPerks, state.prismPerks);
  const renownMult = 1 + renown(state, content);
  const radiant = radiantIncomeMult(state, content);
  // Whatever else feeds mods.incomeMult (nothing today) shows as 'other'.
  const other = mods.incomeMult / (upgradeIncome * prismLight * renownMult * radiant);

  const factors: IncomeFactor[] = [
    { id: 'turrets', kind: 'base', value: turrets * BASE_MINE_DUST_PER_S },
    { id: 'seam', kind: 'mult', value: seamMultiplier(state.run.mines) },
    // Fire rate, bolts and crits from the Turrets tree; Frenzy is a burst, not an upgrade.
    { id: 'turretUpgrades', kind: 'mult', value: (turretMult(mods) / frenzy) * upgradeIncome },
    // Overdrive (turrets) and Windfall (Dust) boosters.
    { id: 'boosters', kind: 'mult', value: mods.turretBoost * mods.dustBoost },
    { id: 'collection', kind: 'mult', value: collectionMultiplier(state, content) },
    { id: 'renown', kind: 'mult', value: renownMult },
    { id: 'radiant', kind: 'mult', value: radiant },
    { id: 'prismLight', kind: 'mult', value: prismLight },
    { id: 'burst', kind: 'mult', value: volley * frenzy },
  ];
  if (Math.abs(other - 1) > 1e-9) factors.push({ id: 'other', kind: 'mult', value: other });
  return { factors, total: incomePerSecond(state, content, mods), turrets };
}

/** What a gem in the collection adds, shown on a NEW card in the pack reveal. */
export interface GemPayoff {
  /** Income increase this gem gives over the collection without it (0.042 = +4.2%). */
  incomeGain: number;
  /** Closest set the gem counts toward (its family+rarity set, else its family set). */
  set: { id: string; name: string; owned: number; total: number } | null;
}

function setMembers(set: SetBonusDef, content: Content): GemId[] {
  const c = set.condition;
  if (c.kind === 'familyRarity')
    return content.gems
      .filter((g) => g.family === c.family && g.rarity === c.rarity)
      .map((g) => g.id);
  if (c.kind === 'family')
    return content.gems.filter((g) => g.family === c.family).map((g) => g.id);
  return [];
}

export function gemPayoff(state: GameState, content: Content, gemId: GemId): GemPayoff {
  const gem = content.gems.find((g) => g.id === gemId);
  // Collection and Radiant together are the collection's share of income.
  const share = (s: GameState): number =>
    collectionMultiplier(s, content) * radiantIncomeMult(s, content);
  let incomeGain = 0;
  if (gemId in state.collection) {
    const rest = { ...state.collection };
    delete rest[gemId];
    const without = { ...state, collection: rest };
    incomeGain = share(state) / share(without) - 1;
  }

  let set: GemPayoff['set'] = null;
  if (gem?.family) {
    const family = gem.family;
    const def =
      content.sets.find(
        (x) =>
          x.condition.kind === 'familyRarity' &&
          x.condition.family === family &&
          x.condition.rarity === gem.rarity,
      ) ?? content.sets.find((x) => x.condition.kind === 'family' && x.condition.family === family);
    if (def) {
      const ids = setMembers(def, content);
      set = {
        id: def.id,
        name: def.name,
        owned: ids.filter((id) => id in state.collection).length,
        total: ids.length,
      };
    }
  }
  return { incomeGain, set };
}
