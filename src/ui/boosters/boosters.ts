/**
 * Boosters UI helpers (fragments rework, Dallas 2026-12-16). Fragments come from
 * completed sets and rare drops; five form a booster, which rolls a rarity and
 * deals three effects; the player keeps one (BoosterForge). The engine owns the
 * state (state.boosters); the UI only remembers whether the player put the
 * current offer off for later this session.
 */
import { signal } from '@preact/signals';
import type { BoosterEffectId, BoosterRarity } from '@facet/content';
import {
  BOOSTER_EFFECTS,
  BOOSTER_RARITIES,
  boosterEffectDef,
  boosterRarityIndex,
} from '@facet/content';
import type { BoosterTotals, OwnedBooster } from '@facet/engine';
import { boosterTotals, formatNumber } from '@facet/engine';

/** localStorage flag: never open the forge by itself (e2e specs about other systems). */
export const DEFER_KEY = 'facet.boosters.defer';

const readDeferAll = (): boolean => {
  try {
    return globalThis.localStorage?.getItem(DEFER_KEY) === '1';
  } catch {
    return false;
  }
};

/** The offer the player put off ("Later"), as a key; the forge stays shut until a new offer. */
export const deferredOffer = signal<string | null>(null);
/** Forge opened from the Power panel (overrides a deferral). */
export const forgeRequested = signal(false);
/** True while the forge overlay is on screen (other moments wait on it). */
export const forgeOpen = signal(false);

export const offerKey = (
  o: { rarity: string; effects: readonly string[] } | null,
): string | null => (o ? `${o.rarity}:${o.effects.join(',')}` : null);

export const autoForgeOff = (): boolean => readDeferAll();

/** Rarity colours (match the gem rarity tokens). */
export const RARITY_COLOR: Readonly<Record<BoosterRarity, string>> = {
  rare: '#4da3ff',
  epic: '#b061ff',
  legendary: '#ffb02e',
  mythic: '#ff4dbd',
};

/** The rarity's value of an effect, as the card shows it (x25, -50%, +15...). */
export function valueLabel(effect: BoosterEffectId, rarity: BoosterRarity): string {
  const def = boosterEffectDef(effect);
  const v = def.values[boosterRarityIndex(rarity)];
  switch (def.format) {
    case 'mult':
      return `x${v}`;
    case 'price':
      return `-${v}%`;
    case 'pct':
      return `+${v}%`;
    case 'points':
      return `+${v}`;
    case 'count':
      return `+${v}`;
  }
}

/** Combined value of every owned copy of an effect, short. */
export function totalLabel(effect: BoosterEffectId, t: BoosterTotals): string {
  const x = (n: number) => `x${formatNumber(n)}`;
  switch (effect) {
    case 'overdrive':
      return x(t.overdrive);
    case 'windfall':
      return x(t.windfall);
    case 'critical-mass':
      return `+${Math.round(t.critChance * 100)}% crit`;
    case 'titan-breaker':
      return x(t.bossMult);
    case 'supercharger':
      return x(Math.round(t.volleySpeed * 100) / 100);
    case 'haggler':
      return `-${Math.round((1 - t.priceMult) * 1000) / 10}%`;
    case 'lucky-star':
      return `+${t.luck} luck`;
    case 'deep-pockets':
      return `+${t.extraGems} gem${t.extraGems === 1 ? '' : 's'}`;
    case 'collectors-eye':
      return `+${Math.round(t.newGemChance * 100)}%`;
    case 'shatterstorm':
      return x(t.shardMult);
    case 'bright-lens':
      return `+${formatNumber(Math.round((t.prismGain - 1) * 100))}%`;
    case 'keymaster':
      return x(t.keyDropMult);
    case 'night-owl':
      return `+${Math.round(t.offlineRate * 100)}% · +${t.offlineCapH} h`;
    case 'running-start':
      return `+${t.startTurrets}`;
  }
}

export interface BoosterGroup {
  effect: BoosterEffectId;
  count: number;
  best: BoosterRarity;
  total: string;
}

/** Owned boosters grouped by effect, in pool order, with their combined value. */
export function boosterGroups(owned: readonly OwnedBooster[]): BoosterGroup[] {
  const t = boosterTotals(owned);
  const out: BoosterGroup[] = [];
  for (const def of BOOSTER_EFFECTS) {
    const mine = owned.filter((b) => b.effect === def.id);
    if (mine.length === 0) continue;
    const best = BOOSTER_RARITIES[Math.max(...mine.map((b) => boosterRarityIndex(b.rarity)))]!;
    out.push({ effect: def.id, count: mine.length, best, total: totalLabel(def.id, t) });
  }
  return out;
}

/** Test hook. */
export function resetBoosterUi(): void {
  deferredOffer.value = null;
  forgeRequested.value = false;
  forgeOpen.value = false;
}
