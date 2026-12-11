/**
 * Booster cards (Dallas, 2026-12-11): one card per completed set, each x10 to
 * every turret's output forever. The engine derives the multiplier from the
 * collection (Mods.turretBoost), so cards exist the moment a set is complete,
 * in a loaded save too. The UI only remembers which cards the player has seen
 * revealed, so a card earned anywhere (or in an old save) gets its reveal once.
 */
import { signal } from '@preact/signals';
import type { Content, SetBonusDef } from '@facet/content';
import { ECONOMY } from '@facet/engine';
import type { Collection } from '../collection/collection-math';
import { allSetProgress } from '../collection/collection-math';
import { familyColor } from '../packs/seals';

export const SEEN_KEY = 'facet.boosters.seen';

/** Booster x per card (ECONOMY.turretBoostPerSet). */
export const boostPerCard = (): number => ECONOMY.turretBoostPerSet;

/** Total turret multiplier for n cards. */
export const boostFor = (cards: number): number => ECONOMY.turretBoostPerSet ** cards;

/** Sets that are complete, in catalog order: the owned booster cards. */
export function boosterSets(content: Content, collection: Collection): SetBonusDef[] {
  return allSetProgress(content, collection)
    .filter((p) => p.complete)
    .map((p) => p.set);
}

/** Card face colour: the family's colour, a rainbow for Rainbow, gold for Museum. */
export function boosterColor(content: Content, set: SetBonusDef): string {
  const c = set.condition;
  if (c.kind === 'family' || c.kind === 'familyRarity') return familyColor(content, c.family);
  if (c.kind === 'rainbow') return '#ff5ab3';
  return '#ffc145';
}

/** Rarity-like tier of a card: commons < rares < complete < rainbow/museum. Drives the glow. */
export function boosterTier(set: SetBonusDef): 1 | 2 | 3 | 4 {
  const c = set.condition;
  if (c.kind === 'familyRarity') return c.rarity === 'common' ? 1 : 2;
  if (c.kind === 'family') return 3;
  return 4;
}

function readSeen(): string[] {
  try {
    const raw = globalThis.localStorage?.getItem(SEEN_KEY);
    const v: unknown = raw ? JSON.parse(raw) : [];
    return Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

/** Set ids whose booster card has been revealed on this device. */
export const seenBoosters = signal<readonly string[]>(readSeen());

/**
 * Mark cards as revealed. Ids no longer complete are dropped (a hard reset
 * empties the collection), so a set completed again reveals again.
 */
export function markSeen(ids: readonly string[], owned: readonly string[]): void {
  const keep = new Set(owned);
  const next = [...new Set([...seenBoosters.peek(), ...ids])].filter((id) => keep.has(id));
  seenBoosters.value = next;
  try {
    globalThis.localStorage?.setItem(SEEN_KEY, JSON.stringify(next));
  } catch {
    // Storage full or blocked: the reveal shows again next launch, harmless.
  }
}

/** Owned cards not yet revealed, in catalog order. */
export const pendingBoosters = (owned: readonly SetBonusDef[], seen: readonly string[]) => {
  const s = new Set(seen);
  return owned.filter((set) => !s.has(set.id));
};

/** Test hook. */
export function resetSeenBoosters(): void {
  seenBoosters.value = readSeen();
}
