/**
 * Return Haul and Commissions (X7 owns this file). Days arrive as action
 * arguments (rollCommissions(dayKey)); the engine has no clock.
 *
 * Commissions: three jobs per local day from content.commissions. A finished
 * job pays one pack of the best unlocked Dust tier; all three claimed open a
 * crate (one more pack and a Jeweler's Choice). Days are counted, not streaked:
 * every 7th distinct day pays a Key, and a new day pays out anything finished
 * but unclaimed, so nothing is lost by skipping a day or forgetting to claim.
 *
 * Return Haul: on collectOffline, one pack per 2 h away (cap 4 + 1 per Long
 * Shift level), one tier under the best unlocked, 25% sealed.
 */
import {
  COMMISSION_TUNING,
  SURFACE_FAMILIES,
  HAUL_TUNING,
  RARITIES,
  SEAL_TUNING,
  type CommissionDef,
  type CommissionKind,
  type Content,
  type PackTier,
} from '@facet/content';
import { ActionError, NotImplementedError } from '../errors';
import type { Rng } from '../rng';
import type { CommissionSlot, GameState, OpenResult, QueuedPack, Stats } from '../types';
import { offerChoice } from './choice';
import type { ActionEvent, EngineSystem, SystemContext } from './types';

/** Kinds whose progress follows a lifetime counter another system or the store owns. */
const COUNTER: Partial<Record<CommissionKind, keyof Stats>> = {
  openPacks: 'totalPacksOpened',
  openSealed: 'sealedPacksOpened',
  breakLodes: 'lodesBroken',
  beatBosses: 'bossesBeaten',
  catchGlints: 'glintsCaught',
  // Elemental Realms
  breakRealmLodes: 'realmLodesBroken',
  openElemental: 'elementalPacksOpened',
  catchSeeds: 'seedsCollected',
};

const defOf = (content: Content, id: string): CommissionDef | undefined =>
  content.commissions.find((c) => c.id === id);

// ---------------------------------------------------------------------------
// Pack helpers (shared by Haul, Commissions and the persistence preview)
// ---------------------------------------------------------------------------

/** Unlocked Dust-priced tiers this run, in content order (cheapest first). */
function dustTiers(s: Readonly<GameState>, content: Content): PackTier[] {
  const unlocked = new Set(s.run.unlockedTiers);
  const tiers = content.packs
    .filter((p) => p.price.currency === 'dust' && unlocked.has(p.id))
    .map((p) => p.id);
  if (tiers.length === 0) {
    const first = content.packs.find((p) => p.price.currency === 'dust');
    return first ? [first.id] : ['rough'];
  }
  return tiers;
}

/** Commission and crate reward tier: the best unlocked Dust tier. */
export function commissionTier(s: Readonly<GameState>, content: Content): PackTier {
  return dustTiers(s, content).at(-1)!;
}

/** Haul tier: one under the best unlocked Dust tier (Rough at the start). */
export function haulTier(s: Readonly<GameState>, content: Content): PackTier {
  const t = dustTiers(s, content);
  return t[Math.max(0, t.length - 2)]!;
}

/** Most packs one return can haul. */
export function haulCap(s: Readonly<GameState>): number {
  const longShift = s.prismPerks[HAUL_TUNING.longShiftPerk] ?? 0;
  return HAUL_TUNING.baseCap + HAUL_TUNING.capPerLongShift * longShift;
}

/** Packs hauled for `awayS` seconds away. */
export function haulSize(s: Readonly<GameState>, awayS: number): number {
  if (!(awayS > 0)) return 0;
  return Math.min(haulCap(s), Math.floor(awayS / HAUL_TUNING.secondsPerPack));
}

/** Unsealed haul packs for a preview; the engine rolls seals when it grants them. */
export function previewHaul(s: Readonly<GameState>, awayS: number, content: Content): QueuedPack[] {
  const tier = haulTier(s, content);
  return Array.from({ length: haulSize(s, awayS) }, () => ({
    tier,
    seal: null,
    family: null,
    source: 'haul' as const,
  }));
}

/** Roll a drop seal (Haul, 25%) against content.seals weights. */
function rollDropSeal(
  rng: Rng,
  content: Content,
  chance: number,
): Pick<QueuedPack, 'seal' | 'family'> {
  if (content.seals.length === 0 || rng.next() >= chance) return { seal: null, family: null };
  const total = content.seals.reduce((a, d) => a + d.weight, 0);
  let r = rng.next() * total;
  let seal = content.seals.at(-1)!.id;
  for (const d of content.seals) {
    r -= d.weight;
    if (r < 0) {
      seal = d.id;
      break;
    }
  }
  const family =
    seal === 'family' ? SURFACE_FAMILIES[Math.floor(rng.next() * SURFACE_FAMILIES.length)]! : null;
  return { seal, family };
}

// ---------------------------------------------------------------------------
// Progress
// ---------------------------------------------------------------------------

/** Set a slot's progress, capped at the goal; emits commission.done on completion. */
function advanceSlot(
  s: GameState,
  i: number,
  def: CommissionDef,
  progress: number,
  ctx: SystemContext,
): void {
  const slot = s.commissions.slots[i]!;
  if (slot.claimed || slot.progress >= def.goal) return;
  const next = Math.min(def.goal, Math.max(slot.progress, progress));
  if (next === slot.progress) return;
  slot.progress = next;
  if (next >= def.goal) ctx.events.emit('commission.done', { slot: i, id: def.id });
}

/** Bring counter-backed slots up to date with the lifetime stats. */
function syncCounters(s: GameState, ctx: SystemContext): void {
  s.commissions.slots.forEach((slot, i) => {
    const def = defOf(ctx.content, slot.id);
    const key = def && COUNTER[def.kind];
    if (!def || !key) return;
    const value = s.stats[key];
    if (slot.base === undefined) slot.base = value - slot.progress;
    advanceSlot(s, i, def, value - slot.base, ctx);
  });
}

/** Add `n` to every open slot of `kind` (event-backed kinds). */
function bump(
  s: GameState,
  ctx: SystemContext,
  kind: CommissionKind,
  n: number | ((def: CommissionDef) => number),
): void {
  s.commissions.slots.forEach((slot, i) => {
    const def = defOf(ctx.content, slot.id);
    if (!def || def.kind !== kind) return;
    const add = typeof n === 'number' ? n : n(def);
    if (add > 0) advanceSlot(s, i, def, slot.progress + add, ctx);
  });
}

function countRarity(result: OpenResult, def: CommissionDef, content: Content): number {
  const min = RARITIES.indexOf(def.rarity ?? 'common');
  let n = 0;
  for (const c of result.cards) {
    const gem = content.gems.find((g) => g.id === c.gemId);
    if (gem && RARITIES.indexOf(gem.rarity) >= min) n++;
  }
  return n;
}

// ---------------------------------------------------------------------------
// Draw
// ---------------------------------------------------------------------------

/** Can this save make progress on the job today? */
function feasible(s: Readonly<GameState>, def: CommissionDef, ctx: SystemContext): boolean {
  switch (def.kind) {
    // Elemental Realms: realm jobs (E1 adds them) are filtered out of the pool off-realm.
    case 'breakRealmLodes':
    case 'openElemental':
    case 'catchSeeds':
      return s.realm.current !== null;
    case 'craftGems':
      return ctx.mods.craftingUnlocked;
    case 'beatBosses':
      return s.records.bestDepth >= COMMISSION_TUNING.bossMinDepth;
    case 'openSealed':
      return ctx.content.seals.length > 0;
    case 'findRarity': {
      // A Legendary job only once the save has seen an Epic; Mythic once it has seen a Legendary.
      const want = RARITIES.indexOf(def.rarity ?? 'common');
      return want <= Math.max(RARITIES.indexOf('epic'), s.stats.bestRarityFound + 1);
    }
    default:
      return true;
  }
}

/** Three distinct jobs, at most one per kind, feasible ones first. */
function draw(s: GameState, ctx: SystemContext): CommissionSlot[] {
  // Elemental Realms: realm jobs join the draw only while attuned (to one of `realms`, if set).
  const cur = s.realm.current;
  const pool = ctx.content.commissions.filter(
    (d) => !d.realm || (cur !== null && (!d.realms || d.realms.includes(cur))),
  );
  const ok = pool.filter((d) => feasible(s, d, ctx));
  const rest = pool.filter((d) => !ok.includes(d));
  return ctx.withRng(s, (rng) => {
    const picked: CommissionDef[] = [];
    const take = (from: CommissionDef[], distinctKinds: boolean) => {
      const bag = from.slice();
      while (picked.length < COMMISSION_TUNING.perDay && bag.length > 0) {
        const d = bag.splice(Math.floor(rng.next() * bag.length), 1)[0]!;
        if (picked.includes(d)) continue;
        if (distinctKinds && picked.some((p) => p.kind === d.kind)) continue;
        picked.push(d);
      }
    };
    take(ok, true);
    take(ok, false);
    take(rest, true);
    return picked.map((d) => {
      const key = COUNTER[d.kind];
      const slot: CommissionSlot = { id: d.id, progress: 0, claimed: false };
      if (key) slot.base = s.stats[key];
      return slot;
    });
  });
}

// ---------------------------------------------------------------------------
// Rewards
// ---------------------------------------------------------------------------

function payCommission(s: GameState, i: number, ctx: SystemContext): void {
  s.commissions.slots[i]!.claimed = true;
  ctx.grantPacks(s, [
    { tier: commissionTier(s, ctx.content), seal: null, family: null, source: 'commission' },
  ]);
  if (s.commissions.slots.every((x) => x.claimed)) ctx.events.emit('crate.ready', {});
}

function payCrate(s: GameState, ctx: SystemContext): void {
  s.commissions.crateClaimed = true;
  ctx.grantPacks(s, [
    { tier: commissionTier(s, ctx.content), seal: null, family: null, source: 'crate' },
  ]);
  try {
    offerChoice(s, 'crate', ctx);
  } catch (e) {
    // Jeweler's Choice lands with X4; until then the crate pays its pack only.
    if (!(e instanceof NotImplementedError)) throw e;
  }
}

const isFinished = (slot: CommissionSlot, content: Content) => {
  const def = defOf(content, slot.id);
  return !!def && slot.progress >= def.goal;
};

const crateOpen = (s: Readonly<GameState>) =>
  s.commissions.slots.length > 0 &&
  s.commissions.slots.every((x) => x.claimed) &&
  !s.commissions.crateClaimed;

// ---------------------------------------------------------------------------
// Actions
// ---------------------------------------------------------------------------

export function rollCommissions(s: GameState, dayKey: string, ctx: SystemContext): void {
  if (typeof dayKey !== 'string' || dayKey.length === 0)
    throw new ActionError('invalid', 'dayKey must be a non-empty string');
  if (s.commissions.dayKey === dayKey) return;
  syncCounters(s, ctx);
  // Nothing finished is lost: pay unclaimed jobs and an unopened crate from the old day.
  s.commissions.slots.forEach((slot, i) => {
    if (!slot.claimed && isFinished(slot, ctx.content)) payCommission(s, i, ctx);
  });
  if (crateOpen(s)) payCrate(s, ctx);

  s.commissions.dayKey = dayKey;
  s.commissions.daysPlayed += 1;
  s.commissions.crateClaimed = false;
  s.commissions.slots = draw(s, ctx);
  if (s.commissions.daysPlayed % COMMISSION_TUNING.keyEveryDays === 0) {
    s.currencies.keys += COMMISSION_TUNING.keysPerWeek;
    ctx.events.emit('key.dropped', { amount: COMMISSION_TUNING.keysPerWeek });
  }
}

export function claimCommission(s: GameState, slot: number, ctx: SystemContext): void {
  const x = s.commissions.slots[slot];
  if (!x) throw new ActionError('invalid', `no Commission in slot ${slot}`);
  if (x.claimed) throw new ActionError('not-available', 'already claimed');
  syncCounters(s, ctx);
  if (!isFinished(x, ctx.content)) throw new ActionError('not-available', 'not finished yet');
  payCommission(s, slot, ctx);
}

export function claimCommissionCrate(s: GameState, ctx: SystemContext): void {
  if (!crateOpen(s)) throw new ActionError('not-available', 'crate not ready');
  payCrate(s, ctx);
}

// ---------------------------------------------------------------------------
// System hooks
// ---------------------------------------------------------------------------

function onAction(s: GameState, a: ActionEvent, ctx: SystemContext): void {
  switch (a.type) {
    case 'buyMine':
      bump(s, ctx, 'buyTurrets', 1);
      break;
    case 'buyUpgrade':
      bump(s, ctx, 'buyUpgrades', 1);
      break;
    case 'craftGem':
      bump(s, ctx, 'craftGems', 1);
      break;
    case 'collectOffline': {
      const n = haulSize(s, a.awayS);
      if (n > 0) {
        const tier = haulTier(s, ctx.content);
        const packs = ctx.withRng(s, (rng) =>
          Array.from({ length: n }, (): QueuedPack => ({
            tier,
            ...rollDropSeal(rng, ctx.content, SEAL_TUNING.dropChance.haul),
            source: 'haul',
          })),
        );
        a.result.haul.push(...packs);
        ctx.grantPacks(s, packs);
      }
      break;
    }
  }
  syncCounters(s, ctx);
}

export const commissionsSystem: EngineSystem = {
  id: 'commissions',
  tick(s, _dtS, ctx) {
    if (s.commissions.slots.length > 0) syncCounters(s, ctx);
  },
  packOpened(s, result, ctx) {
    bump(s, ctx, 'findRarity', (def) => countRarity(result, def, ctx.content));
    syncCounters(s, ctx);
  },
  action: onAction,
};
