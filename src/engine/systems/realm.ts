/**
 * Elemental Realms: Attune, Essence, Sigils, the realm card slot (E2 realm engine).
 *
 * Contract (E0): state (GameState.realm), surface-set counting, rule strengths
 * (economy.ts ruleStrengths, filled into Mods.realm), inPlayFamilies (the pack and
 * choice pools already use it) and realmView are real, so the UI renders
 * fixtures now. The store's attune action does the generic part (validation
 * through planAttune, run / Prism / Prism-perk reset, realm bookkeeping, hooks,
 * events); planAttune and buyEssencePerk are stubs.
 *
 * E2: planAttune (unlock and Essence rules, the Prism perks Standing Orders keeps),
 * buyEssencePerk, the attune hook (first Elemental pack, Head of the Line, Sigil
 * Essence), Sigils on the realm Complete set, realm.unlocked, cycle-score Prisms
 * and the cycleRefines count (refine hook), the realm card slot and Elemental
 * tier (packs.ts), the 7-layer cycle (lode.ts, sole owner), Essence perk effects,
 * the 'realmBoss' pack unlock (economy.ts tiersMeetingUnlock).
 */
import type {
  Content,
  EssencePerkId,
  Family,
  PrismPerkId,
  RealmId,
  SetBonusDef,
} from '@facet/content';
import {
  ATTUNE_UNLOCK_SETS,
  ESSENCE_PRISM_DIVISOR,
  REALM_FAMILY,
  REALMS,
  REALMS_SEGMENT_FROM_SETS,
  SURFACE_FAMILIES,
  isSurfaceFamily,
} from '@facet/content';
import type { Mods } from '../economy';
import { collectionScore, gemById, isSetComplete, ruleStrengths } from '../economy';
import { NotImplementedError } from '../errors';
import type { GameState, RealmView } from '../types';
import type { EngineSystem, SystemContext } from './types';

const OWNER = 'E2 realm engine';

/** A set made only of surface gems (the 20 launch sets). Elemental sets are the rest. */
export function isSurfaceSet(set: SetBonusDef): boolean {
  const c = set.condition;
  switch (c.kind) {
    case 'familyRarity':
    case 'family':
      return isSurfaceFamily(c.family);
    case 'rainbow':
    case 'museum':
      return true;
    case 'concord':
    case 'atlas':
      return false;
  }
}

/** Surface sets complete now. Attune unlocks at ATTUNE_UNLOCK_SETS. */
export function surfaceSetsComplete(s: Readonly<GameState>, content: Content): number {
  let n = 0;
  for (const set of content.sets) if (isSurfaceSet(set) && isSetComplete(s, set, content)) n++;
  return n;
}

/**
 * Families whose gems can drop now: the six surface families, plus the attuned
 * realm's family. Gems of other realms never drop (realm switch).
 */
export function inPlayFamilies(s: Readonly<GameState>): readonly Family[] {
  const cur = s.realm.current;
  return cur ? [...SURFACE_FAMILIES, REALM_FAMILY[cur]] : SURFACE_FAMILIES;
}

/** Whether a family gem can drop now (see inPlayFamilies). Relics (null) are not family gems. */
export function familyInPlay(s: Readonly<GameState>, family: Family | null): boolean {
  if (family === null) return false;
  if (isSurfaceFamily(family)) return true;
  const cur = s.realm.current;
  return cur !== null && REALM_FAMILY[cur] === family;
}

/** Score gained since the last Attune (0 on the surface). */
export function cycleScore(s: Readonly<GameState>, content: Content): number {
  return s.realm.current === null
    ? 0
    : Math.max(0, collectionScore(s, content) - s.realm.cycleScoreBase);
}

/** Essence from the Prism part of the formula: floor(sqrt(cycle Prisms / ESSENCE_PRISM_DIVISOR)). Plan numbers; E2 owns it. */
export const essenceForPrisms = (prisms: number): number =>
  Math.floor(Math.sqrt(Math.max(0, prisms) / ESSENCE_PRISM_DIVISOR));

/** What an Attune does beyond the generic reset. Returned by planAttune. */
export interface AttunePlan {
  /** Essence to grant (formula part; first-Sigil Essence is paid by E2's hooks). */
  essence: number;
  /** Prism perks kept through the reset (Standing Orders). Empty = all reset. */
  keepPrismPerks: Record<PrismPerkId, number>;
}

/**
 * Check that attune(realm) is allowed and work out what it grants. Throws
 * ActionError ('locked' before Attune unlocks, 'not-available' for no Essence
 * gain past the first Attune). Pure: must not change `s`. (E2)
 */
export function planAttune(
  _s: Readonly<GameState>,
  _realm: RealmId,
  _ctx: SystemContext,
): AttunePlan {
  throw new NotImplementedError('attune', OWNER);
}

/** Buy an Essence perk (one-time) with realm.essence. (E2) */
export function buyEssencePerk(_s: GameState, _id: EssencePerkId, _ctx: SystemContext): void {
  throw new NotImplementedError('buyEssencePerk', OWNER);
}

/** Derived.realm. Real (E0); E2 may refine canAttune / essenceGain with the real rules. */
export function realmView(s: Readonly<GameState>, content: Content, m: Mods): RealmView {
  const r = s.realm;
  const surfaceSets = surfaceSetsComplete(s, content);
  const unlocked = r.unlocked || surfaceSets >= ATTUNE_UNLOCK_SETS;
  const essenceGain = r.current === null ? 0 : essenceForPrisms(r.cyclePrisms);
  const gems = gemById(content);
  const owned = new Map<Family, number>();
  for (const id of Object.keys(s.collection)) {
    const f = gems.get(id)?.family;
    if (f) owned.set(f, (owned.get(f) ?? 0) + 1);
  }
  const total = new Map<Family, number>();
  for (const g of content.gems) if (g.family) total.set(g.family, (total.get(g.family) ?? 0) + 1);
  const defs = new Map(content.realms.map((d) => [d.id, d]));
  return {
    current: r.current,
    unlocked,
    surfaceSets,
    surfaceSetsNeeded: ATTUNE_UNLOCK_SETS,
    segmentVisible: unlocked || surfaceSets >= REALMS_SEGMENT_FROM_SETS,
    canAttune: unlocked && (r.attunes === 0 || essenceGain >= 1),
    essenceGain,
    essence: r.essence,
    rules: ruleStrengths(s, content),
    cycleScore: cycleScore(s, content),
    attunes: r.attunes,
    gates: REALMS.filter((id) => defs.has(id)).map((id) => {
      const def = defs.get(id)!;
      return {
        id,
        family: def.family,
        rule: def.rule,
        current: r.current === id,
        visited: r.visited.includes(id),
        sigil: r.sigils.includes(id),
        owned: owned.get(def.family) ?? 0,
        total: total.get(def.family) ?? 0,
      };
    }),
    perks: content.essencePerks.map((p) => ({
      id: p.id,
      owned: m.realm.essencePerks.has(p.id),
      affordable: !m.realm.essencePerks.has(p.id) && r.essence >= p.cost,
    })),
    seedsGrowing: r.seeds.filter((x) => x.ripensInS > 0).length,
    seedsRipe: r.seeds.filter((x) => !(x.ripensInS > 0)).length,
  };
}

export const realmSystem: EngineSystem = {
  id: 'realm',
};
