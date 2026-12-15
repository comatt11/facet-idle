/**
 * Elemental Realms: Attune, Essence, Sigils (E2 realm engine).
 *
 * The store's attune action does the generic part (run / Prism / Prism-perk
 * reset, realm bookkeeping, hooks, events); planAttune here decides whether it
 * is allowed and what it grants. This system also owns: buyEssencePerk, the
 * attune hook (Sigil Essence bookkeeping, Head of the Line, the scripted first
 * Elemental pack), realm.unlocked and Sigils (tick, from completed sets), the
 * cycle Prism and cycleRefines bookkeeping (refine hook), Seal Sense (mods hook).
 * Elsewhere: cycle-score Prisms and the 'realmBoss' unlock in economy.ts, the
 * realm card slot and Elemental tier in packs.ts, the 6-layer realm cycle in lode.ts.
 * Schema 8 (R7): every realm system reads the realm's six families (REALM_FAMILIES).
 */
import type {
  Content,
  EssencePerkEffect,
  EssencePerkId,
  Family,
  PrismPerkId,
  RealmId,
  SetBonusDef,
} from '@facet/content';
import {
  ATTUNE_UNLOCK_SETS,
  ESSENCE_PER_FIRST_SIGIL,
  ESSENCE_PRISM_DIVISOR,
  MAX_STARS,
  STAR_BONUS_FRACTION,
  HARDPOINT_COUNT,
  REALM_FAMILIES,
  REALM_FAMILY,
  REALM_PACK_TIER,
  REALMS,
  REALMS_SEGMENT_FROM_SETS,
  SEAL_TUNING,
  SURFACE_FAMILIES,
  isSurfaceFamily,
  realmOfFamily,
} from '@facet/content';
import type { Mods } from '../economy';
import {
  canRefine as scoreAllowsRefine,
  collectionScore,
  cyclePrismsForScore,
  refinePrisms,
  gemById,
  gemWeights,
  realmFamilyScore,
  isSetComplete,
  ruleStrengths,
} from '../economy';
import { ActionError } from '../errors';
import type { GameState, QueuedPack, RealmView } from '../types';
import type { EngineSystem, SystemContext } from './types';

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
    case 'realmSpectrum':
    case 'realmTreasury':
      return false;
  }
}

/** Surface sets complete now. Attune unlocks at ATTUNE_UNLOCK_SETS. */
export function surfaceSetsComplete(s: Readonly<GameState>, content: Content): number {
  let n = 0;
  for (const set of content.sets) if (isSurfaceSet(set) && isSetComplete(s, set, content)) n++;
  return n;
}

const inPlayCache = new Map<RealmId, readonly Family[]>();

/**
 * Families whose gems can drop now: the six surface families, plus the attuned
 * realm's six families. Gems of other realms never drop (realm switch).
 */
export function inPlayFamilies(s: Readonly<GameState>): readonly Family[] {
  const cur = s.realm.current;
  if (!cur) return SURFACE_FAMILIES;
  let v = inPlayCache.get(cur);
  if (!v) inPlayCache.set(cur, (v = [...SURFACE_FAMILIES, ...REALM_FAMILIES[cur]]));
  return v;
}

/** Whether a family gem can drop now (see inPlayFamilies). Relics (null) are not family gems. */
export function familyInPlay(s: Readonly<GameState>, family: Family | null): boolean {
  if (family === null) return false;
  if (isSurfaceFamily(family)) return true;
  const cur = s.realm.current;
  return cur !== null && realmOfFamily(family) === cur;
}

/** Score the attuned realm's six families gained since the last Attune (0 on the surface). */
export function cycleScore(s: Readonly<GameState>, content: Content): number {
  return s.realm.current === null
    ? 0
    : Math.max(0, realmFamilyScore(s, content) - s.realm.cycleScoreBase);
}

/** Essence from the Prism part of the formula: floor(sqrt(cycle Prisms / ESSENCE_PRISM_DIVISOR)). Plan numbers; E2 owns it. */
export const essenceForPrisms = (prisms: number): number =>
  Math.floor(Math.sqrt(Math.max(0, prisms) / ESSENCE_PRISM_DIVISOR));

/** What an Attune does beyond the generic reset. Returned by planAttune. */
export interface AttunePlan {
  /** Essence to grant: formula part plus first-Sigil Essence not yet paid. */
  essence: number;
  /** Prism perks kept through the reset (Standing Orders). Empty = all reset. */
  keepPrismPerks: Record<PrismPerkId, number>;
}

/** Prism perk effects Standing Orders keeps through Attune (the automation perks). */
const STANDING_ORDER_KINDS: ReadonlySet<string> = new Set([
  'foreman',
  'quartermaster',
  'autoChallenge',
  'deepStart',
]);

/** Whether an Essence perk with this effect kind is owned. */
export function hasEssencePerk(
  s: Readonly<GameState>,
  content: Content,
  kind: EssencePerkEffect['kind'],
): boolean {
  return content.essencePerks.some((p) => p.effect.kind === kind && s.realm.perks.includes(p.id));
}

/**
 * Prisms earned this cycle: Prisms from score on the surface (before the first
 * Attune), cycle Prisms in a realm. Essence is paid on these.
 */
export const prismsThisCycle = (s: Readonly<GameState>): number =>
  s.realm.current === null ? s.prismsEarnedFromScore : s.realm.cyclePrisms;

/** Sigils earned whose first-completion Essence is still unpaid. */
const unpaidSigils = (s: Readonly<GameState>): RealmId[] =>
  s.realm.sigils.filter((r) => !s.realm.sigilsPaid.includes(r));

/** Essence an Attune would grant now: the Prism formula plus unpaid first-Sigil Essence. */
export const essenceGainNow = (s: Readonly<GameState>): number =>
  essenceForPrisms(prismsThisCycle(s)) + unpaidSigils(s).length * ESSENCE_PER_FIRST_SIGIL;

/**
 * Attune is open (once unlocked): the first Attune always; later ones when they
 * grant Essence, or when the attuned realm's Sigil is earned. A finished realm
 * is never a trap: re-entering one to finish it earns few cycle Prisms (E9).
 */
export const attuneOpen = (s: Readonly<GameState>, essenceGain: number): boolean =>
  s.realm.attunes === 0 ||
  essenceGain >= 1 ||
  (s.realm.current !== null && s.realm.sigils.includes(s.realm.current));

/** Attune is unlocked: the flag, or every surface set complete now. */
export const attuneUnlocked = (s: Readonly<GameState>, content: Content): boolean =>
  s.realm.unlocked || surfaceSetsComplete(s, content) >= ATTUNE_UNLOCK_SETS;

/**
 * Check that attune(realm) is allowed and work out what it grants. Throws
 * ActionError ('locked' before Attune unlocks, 'not-available' for no Essence
 * gain past the first Attune, 'invalid' for a realm the content lacks). Pure:
 * must not change `s`.
 */
export function planAttune(s: Readonly<GameState>, realm: RealmId, ctx: SystemContext): AttunePlan {
  const { content } = ctx;
  if (!content.realms.some((d) => d.id === realm))
    throw new ActionError('invalid', `no realm ${realm} in content`);
  if (!attuneUnlocked(s, content)) {
    const have = surfaceSetsComplete(s, content);
    throw new ActionError(
      'locked',
      `Attune unlocks at ${ATTUNE_UNLOCK_SETS} sets (${have}/${ATTUNE_UNLOCK_SETS})`,
    );
  }
  const essence = essenceGainNow(s);
  if (!attuneOpen(s, essence))
    throw new ActionError('not-available', 'an Attune now would grant no Essence');
  const keepPrismPerks: Record<PrismPerkId, number> = {};
  if (hasEssencePerk(s, content, 'standingOrders')) {
    for (const p of content.prismPerks) {
      const level = s.prismPerks[p.id] ?? 0;
      if (level > 0 && STANDING_ORDER_KINDS.has(p.effect.kind)) keepPrismPerks[p.id] = level;
    }
  }
  return { essence, keepPrismPerks };
}

/** Seconds of play between Auto-Refine checks (the store's tick). */
export const AUTO_REFINE_CHECK_S = 1;

/**
 * Auto-Refine (Essence perk): owned, switched on in settings.automation, and a
 * Refine now would grant at least max(1, autoRefineAt) Prisms. The store's tick
 * runs the Refine when this is true.
 */
export function autoRefineDue(s: Readonly<GameState>, content: Content, m: Mods): boolean {
  if (s.realm.perks.length === 0 || !s.settings.automation.autoRefine) return false;
  if (!hasEssencePerk(s, content, 'autoRefine')) return false;
  const score = collectionScore(s, content);
  if (!scoreAllowsRefine(score)) return false;
  return refinePrisms(s, score, m, content) >= Math.max(1, s.settings.automation.autoRefineAt);
}

/** Buy an Essence perk (one-time) with realm.essence. */
export function buyEssencePerk(s: GameState, id: EssencePerkId, ctx: SystemContext): void {
  const def = ctx.content.essencePerks.find((p) => p.id === id);
  if (!def) throw new ActionError('invalid', `unknown Essence perk ${String(id)}`);
  if (s.realm.perks.includes(id)) throw new ActionError('max-level', `${def.name} is owned`);
  if (s.realm.essence < def.cost) {
    const short = def.cost - s.realm.essence;
    throw new ActionError('insufficient-funds', `Need ${short} more Essence`);
  }
  s.realm = { ...s.realm, essence: s.realm.essence - def.cost, perks: [...s.realm.perks, id] };
  // Seventh Hardpoint: the new slot is in the ring at once (the tick hook keeps it there).
  // (emplacements.ts syncHardpoints does the same; not imported here: import cycle).
  if (def.effect.kind === 'extraHardpoint') {
    const loadout = [...s.emplacements.loadout];
    while (loadout.length < HARDPOINT_COUNT + def.effect.slots) loadout.push(null);
    s.emplacements = { ...s.emplacements, loadout };
  }
  ctx.events.emit('essence.perk', { id });
}

/** The realm's Treasury set (all six of its families, schema 8): earning it is the Sigil. */
export const sigilSetIds = (content: Content): Map<RealmId, string> => {
  const out = new Map<RealmId, string>();
  for (const set of content.sets)
    if (set.condition.kind === 'realmTreasury') out.set(set.condition.realm, set.id);
  return out;
};

/** The realm's Spectrum set (one Mythic of each of its families, schema 8). */
export const spectrumSetIds = (content: Content): Map<RealmId, string> => {
  const out = new Map<RealmId, string>();
  for (const set of content.sets)
    if (set.condition.kind === 'realmSpectrum') out.set(set.condition.realm, set.id);
  return out;
};

/**
 * Permanent flags from completed sets: realm.unlocked at ATTUNE_UNLOCK_SETS surface
 * sets, a Sigil (and its first-completion Essence) per realm Complete set.
 * Reads Mods.sets (completed sets when the action started), so it is cheap per tick.
 */
function settleRealm(s: GameState, ctx: SystemContext): void {
  const { content, mods } = ctx;
  if (content.realms.length === 0) return;
  // A schema 6 save attuned before E9 part 2 holds the whole collection score as
  // its base; cycle score now counts only the realm family, so rebase it to 0.
  if (
    s.realm.current !== null &&
    s.realm.cycleScoreBase > familyScoreCeiling(content, s.realm.current)
  )
    s.realm = { ...s.realm, cycleScoreBase: 0 };
  if (!s.realm.unlocked) {
    let n = 0;
    for (const set of content.sets) if (isSurfaceSet(set) && mods.sets.has(set.id)) n++;
    if (n >= ATTUNE_UNLOCK_SETS) s.realm = { ...s.realm, unlocked: true };
  }
  if (s.realm.sigils.length >= content.realms.length) return;
  for (const [realm, setId] of sigilSetIds(content)) {
    // Only a visited realm: its gems drop only while attuned (debug or seeded saves may own them earlier).
    if (s.realm.sigils.includes(realm) || !s.realm.visited.includes(realm) || !mods.sets.has(setId))
      continue;
    const pay = !s.realm.sigilsPaid.includes(realm);
    const essence = pay ? ESSENCE_PER_FIRST_SIGIL : 0;
    s.realm = {
      ...s.realm,
      sigils: [...s.realm.sigils, realm],
      sigilsPaid: pay ? [...s.realm.sigilsPaid, realm] : s.realm.sigilsPaid,
      essence: s.realm.essence + essence,
      essenceEarned: s.realm.essenceEarned + essence,
    };
    ctx.events.emit('sigil.earned', { realm, essence });
  }
}

const ceilings = new WeakMap<Content, Map<RealmId, number>>();

/** Highest score a realm's six families can reach (every gem, 2 stars past the cap, Radiant). */
export function familyScoreCeiling(content: Content, realm: RealmId): number {
  let byRealm = ceilings.get(content);
  if (!byRealm) ceilings.set(content, (byRealm = new Map<RealmId, number>()));
  let v = byRealm.get(realm);
  if (v === undefined) {
    const w = gemWeights(content);
    v = 0;
    for (const g of content.gems)
      if (realmOfFamily(g.family) === realm)
        v += (w.get(g.id)?.score ?? 0) * (1 + (MAX_STARS + 3) * STAR_BONUS_FRACTION);
    byRealm.set(realm, v);
  }
  return v;
}

const totals = new WeakMap<Content, Map<Family, number>>();

/** Gems per family in the catalogue, cached per content (Derived reads it every tick). */
function familyTotals(content: Content): Map<Family, number> {
  let t = totals.get(content);
  if (!t) {
    t = new Map<Family, number>();
    for (const g of content.gems) if (g.family) t.set(g.family, (t.get(g.family) ?? 0) + 1);
    totals.set(content, t);
  }
  return t;
}

/** Derived.realm. canAttune and essenceGain follow planAttune. */
export function realmView(s: Readonly<GameState>, content: Content, m: Mods): RealmView {
  const r = s.realm;
  const surfaceSets = surfaceSetsComplete(s, content);
  const unlocked = r.unlocked || surfaceSets >= ATTUNE_UNLOCK_SETS;
  const essenceGain = essenceGainNow(s);
  const gems = gemById(content);
  const owned = new Map<Family, number>();
  for (const id of Object.keys(s.collection)) {
    const f = gems.get(id)?.family;
    if (f) owned.set(f, (owned.get(f) ?? 0) + 1);
  }
  const total = familyTotals(content);
  const defs = new Map(content.realms.map((d) => [d.id, d]));
  const spectrums = spectrumSetIds(content);
  const sum = (fams: readonly Family[], by: Map<Family, number>): number =>
    fams.reduce((n, f) => n + (by.get(f) ?? 0), 0);
  return {
    current: r.current,
    unlocked,
    surfaceSets,
    surfaceSetsNeeded: ATTUNE_UNLOCK_SETS,
    segmentVisible: unlocked || surfaceSets >= REALMS_SEGMENT_FROM_SETS,
    canAttune: unlocked && attuneOpen(s, essenceGain),
    essenceGain,
    essence: r.essence,
    rules: ruleStrengths(s, content),
    cycleScore: cycleScore(s, content),
    attunes: r.attunes,
    gates: REALMS.filter((id) => defs.has(id)).map((id) => {
      const def = defs.get(id)!;
      return {
        id,
        family: REALM_FAMILY[id],
        families: def.families,
        rule: def.rule,
        current: r.current === id,
        visited: r.visited.includes(id),
        sigil: r.sigils.includes(id),
        spectrum: m.sets.has(spectrums.get(id) ?? ''),
        owned: sum(def.families, owned),
        total: sum(def.families, total),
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

/** Seal chance x mult (Seal Sense), applied on top of the base chance the seals system adds after this hook. */
function applySealSense(s: Readonly<GameState>, content: Content, m: Mods): void {
  let mult = 1;
  for (const p of content.essencePerks)
    if (p.effect.kind === 'sealChanceMult' && m.realm.essencePerks.has(p.id)) mult *= p.effect.mult;
  if (mult === 1 || s.realm.perks.length === 0) return;
  const base = content.seals.length > 0 ? SEAL_TUNING.baseChance : 0;
  m.sealChance = (m.sealChance + base) * mult - base;
}

/** Head of the Line: the realm's commons (all six families) not owned yet, applied like pack cards. */
function headOfTheLine(s: GameState, realm: RealmId, ctx: SystemContext): void {
  for (const g of ctx.content.gems)
    if (g.rarity === 'common' && realmOfFamily(g.family) === realm && !s.collection[g.id])
      ctx.applyGem(s, g.id);
}

export const realmSystem: EngineSystem = {
  id: 'realm',

  mods(s, content, m) {
    applySealSense(s, content, m);
  },

  tick(s, _dtS, ctx) {
    settleRealm(s, ctx);
  },

  refine(s, ctx) {
    const r = s.realm;
    // The store already paid refinePrisms (cycle-score Prisms in a realm); record the cycle total.
    const cyclePrisms =
      r.current === null
        ? r.cyclePrisms
        : Math.max(
            r.cyclePrisms,
            cyclePrismsForScore(cycleScore(s, ctx.content), ctx.mods.prismGainMult),
          );
    s.realm = { ...r, cyclePrisms, cycleRefines: r.cycleRefines + 1 };
  },

  attune(s, result, ctx) {
    // Essence for Sigils not yet paid was in plan.essence: mark them paid.
    if (s.realm.sigilsPaid.length < s.realm.sigils.length)
      s.realm = { ...s.realm, sigilsPaid: [...s.realm.sigils] };
    if (result.firstVisit && hasEssencePerk(s, ctx.content, 'headOfTheLine'))
      headOfTheLine(s, result.realm, ctx);
    // The scripted first Elemental pack of every Attune (E7 reveals it).
    if (ctx.content.packs.some((p) => p.id === REALM_PACK_TIER)) {
      const pack: QueuedPack = {
        tier: REALM_PACK_TIER,
        seal: null,
        family: null,
        source: 'attune',
      };
      ctx.grantPacks(s, [pack]);
      // Queue it first: the Attune sequence's "Open" button opens the queue head.
      const i = s.packQueue.lastIndexOf(pack);
      if (i > 0) s.packQueue.unshift(...s.packQueue.splice(i, 1));
      result.packs.push(pack);
    }
  },
};
