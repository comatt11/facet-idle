/**
 * Boosters (fragments rework, 2026-12-16): fragment counts and the modifiers of
 * owned boosters. Pure. The boosters system (systems/boosters.ts) deals offers
 * and pays drops; computeBaseMods calls applyBoosterMods.
 *
 * Fragments from sets are derived from the collection (a completed set stays
 * complete), so an old save has its set fragments at once. Drop fragments are
 * stored. Boosters formed = owned + the pending offer; the fragments not yet
 * formed are total - formed x BOOSTER_FRAGMENT_COST.
 */
import type { BoosterEffectId, BoosterRarity, Content } from '@facet/content';
import {
  BOOSTER_CAPS,
  BOOSTER_EFFECTS,
  BOOSTER_FRAGMENT_COST,
  boosterRarityIndex,
  LODE_TUNING,
  SET_FRAGMENTS,
} from '@facet/content';
import type { Mods } from './economy';
import { ECONOMY } from './tuning';
import type { GameState, OwnedBooster } from './types';

/** Fragments paid by completed sets. `sets` = completed set ids (Mods.sets). */
export function setFragments(content: Content, sets: ReadonlySet<string>): number {
  let n = 0;
  for (const set of content.sets) if (sets.has(set.id)) n += SET_FRAGMENTS[set.condition.kind];
  return n;
}

export interface FragmentStatus {
  /** All fragments ever earned: sets plus drops. */
  total: number;
  fromSets: number;
  fromDrops: number;
  /** Boosters formed or waiting to be picked (owned + offer). */
  formed: number;
  /** Fragments toward the next booster, 0..cost-1 (more when offers are queued behind). */
  progress: number;
  cost: number;
  /** Whole boosters still waiting behind the current offer. */
  queued: number;
}

export function fragmentStatus(
  s: Readonly<GameState>,
  content: Content,
  sets: ReadonlySet<string>,
): FragmentStatus {
  const fromSets = setFragments(content, sets);
  const fromDrops = s.boosters.dropFragments;
  const total = fromSets + fromDrops;
  const formed = s.boosters.owned.length + (s.boosters.offer ? 1 : 0);
  const left = Math.max(0, total - formed * BOOSTER_FRAGMENT_COST);
  return {
    total,
    fromSets,
    fromDrops,
    formed,
    progress: left % BOOSTER_FRAGMENT_COST,
    cost: BOOSTER_FRAGMENT_COST,
    queued: Math.floor(left / BOOSTER_FRAGMENT_COST),
  };
}

/** Value of an effect at a rarity: [main, second]. */
export function boosterValues(effect: BoosterEffectId, rarity: BoosterRarity): [number, number] {
  const def = BOOSTER_EFFECTS.find((e) => e.id === effect);
  if (!def) return [0, 0];
  const i = boosterRarityIndex(rarity);
  return [def.values[i], def.values2?.[i] ?? 0];
}

/** Combined strength of each effect over the owned boosters. */
export interface BoosterTotals {
  overdrive: number;
  windfall: number;
  critChance: number;
  critMult: number;
  bossMult: number;
  bossTimePct: number;
  volleySpeed: number;
  volleyBank: number;
  priceMult: number;
  luck: number;
  extraGems: number;
  /** Collector's Eye, 0..1: realm new-gem draw x (1 + this); surface packs BOOSTER_CAPS.surfaceNewGem x this. */
  newGemBoost: number;
  shardMult: number;
  prismGain: number;
  keyDropMult: number;
  refineKeys: number;
  offlineRate: number;
  offlineCapH: number;
  startTurrets: number;
}

export const neutralBoosterTotals = (): BoosterTotals => ({
  overdrive: 1,
  windfall: 1,
  critChance: 0,
  critMult: 0,
  bossMult: 1,
  bossTimePct: 0,
  volleySpeed: 1,
  volleyBank: 0,
  priceMult: 1,
  luck: 0,
  extraGems: 0,
  newGemBoost: 0,
  shardMult: 1,
  prismGain: 1,
  keyDropMult: 1,
  refineKeys: 0,
  offlineRate: 0,
  offlineCapH: 0,
  startTurrets: 0,
});

/** Stack owned boosters: multipliers multiply, points, counts and seconds add. */
export function boosterTotals(owned: readonly OwnedBooster[]): BoosterTotals {
  const t = neutralBoosterTotals();
  for (const b of owned) {
    const [v, w] = boosterValues(b.effect, b.rarity);
    switch (b.effect) {
      case 'overdrive':
        t.overdrive *= v;
        break;
      case 'windfall':
        t.windfall *= v;
        break;
      case 'critical-mass':
        t.critChance += v / 100;
        t.critMult += w;
        break;
      case 'titan-breaker':
        t.bossMult *= v;
        t.bossTimePct += w;
        break;
      case 'supercharger':
        t.volleySpeed *= v;
        t.volleyBank += w;
        break;
      case 'haggler':
        t.priceMult *= 1 - v / 100;
        break;
      case 'lucky-star':
        t.luck += v;
        break;
      case 'deep-pockets':
        t.extraGems += v;
        break;
      case 'collectors-eye':
        // Copies combine toward 1 (x2 on the realm new-gem draw), never past it.
        t.newGemBoost = 1 - (1 - t.newGemBoost) * (1 - v / 100);
        break;
      case 'shatterstorm':
        t.shardMult *= v;
        break;
      case 'bright-lens':
        t.prismGain += v / 100;
        break;
      case 'keymaster':
        t.keyDropMult *= v;
        t.refineKeys += w;
        break;
      case 'night-owl':
        t.offlineRate += v / 100;
        t.offlineCapH += w;
        break;
      case 'running-start':
        t.startTurrets += v;
        break;
    }
  }
  t.extraGems = Math.min(BOOSTER_CAPS.extraGems, t.extraGems);
  t.luck = Math.min(BOOSTER_CAPS.luck, t.luck);
  t.volleySpeed = Math.min(BOOSTER_CAPS.volleySpeed, t.volleySpeed);
  t.volleyBank = Math.min(BOOSTER_CAPS.volleyBank, t.volleyBank);
  return t;
}

/**
 * Apply owned boosters to the base modifiers. computeBaseMods calls this after
 * upgrades and perks and before the luck and crit clamps. Windfall is Dust only:
 * baseIncome takes dustBoost, and Mods.damage.mult divides it back out so lode
 * damage (income x damage factor) does not grow; core Dust (damage / factor) does.
 */
export function applyBoosterMods(s: Readonly<GameState>, m: Mods): BoosterTotals {
  const t = ECONOMY.boostersOn ? boosterTotals(s.boosters.owned) : neutralBoosterTotals();
  m.boosters = s.boosters.owned.length;
  m.turretBoost *= t.overdrive;
  m.dustBoost *= t.windfall;
  m.damage.mult /= t.windfall;
  m.critMult += t.critMult;
  m.damage.bossMult *= t.bossMult;
  m.damage.colossusMult *= t.bossMult;
  m.damage.bossTimeS += (LODE_TUNING.bossDurationS * t.bossTimePct) / 100;
  if (m.volley)
    m.volley = {
      ...m.volley,
      intervalS: m.volley.intervalS / t.volleySpeed,
      bank: m.volley.bank + t.volleyBank,
    };
  m.priceMult *= t.priceMult;
  m.boosterLuck += t.luck;
  m.extraSlots += t.extraGems;
  m.newGemBoost = t.newGemBoost;
  m.shardMult *= t.shardMult;
  m.prismGainMult *= t.prismGain;
  m.keyDropMult *= t.keyDropMult;
  m.refineKeys += t.refineKeys;
  m.offlineRate = Math.min(1, m.offlineRate + t.offlineRate);
  m.offlineCapS += t.offlineCapH * 3600;
  m.startTurrets += t.startTurrets;
  return t;
}
