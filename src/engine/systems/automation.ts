/**
 * Automation Prism perks (Phase 2, expansion plan feature 13). Owned by Y4.
 *
 * Foreman buys a turret when it costs at most maxDustShare of held Dust;
 * Quartermaster buys the best unlocked Dust pack under its share; Auto-Challenge
 * retries a boss when a win is projected (lode.ts challengeBoss / bossReadyInS);
 * Deep Start moves a fresh run down to a share of the depth record in the
 * refine hook (lode.ts deepStart skips depths and pays skipped lodes and
 * bosses). Each runs only when its perk is owned and, for the first three, its
 * switch in settings.automation is on.
 *
 * Contract (Y0): buy through ctx.buyMine / ctx.buyPacks (they price, seal and
 * dispatch like a player purchase); emit auto.turret / auto.pack per step.
 */
import type { Content, PackTier, PrismPerkEffect } from '@facet/content';
import { PACK_TIERS } from '@facet/content';
import type { Mods } from '../economy';
import { mineCost, packPrice, packsAhead, packsBoughtThisRun, perkLevel } from '../economy';
import type { GameState } from '../types';
import { bossReadyInS, challengeBoss, deepStart, deepStartDepth, isBossDepth } from './lode';
import type { EngineSystem } from './types';

/** Most turrets Foreman buys in one tick (bounds the loop after a big Dust lump). */
export const FOREMAN_MAX_PER_STEP = 25;
/** Most packs Quartermaster buys in one tick. */
export const QUARTERMASTER_MAX_PER_STEP = 10;
/** Quartermaster stops while this many packs wait in the queue. */
export const QUARTERMASTER_QUEUE_CAP = 30;

type EffectOf<K extends PrismPerkEffect['kind']> = Extract<PrismPerkEffect, { kind: K }>;

/** The owned perk with an effect of this kind, with its level; null when none is owned. */
export function ownedPerk<K extends PrismPerkEffect['kind']>(
  s: Readonly<GameState>,
  content: Content,
  kind: K,
): { effect: EffectOf<K>; level: number } | null {
  for (const p of content.prismPerks) {
    if (p.effect.kind !== kind) continue;
    const level = perkLevel(s, p.id);
    if (level > 0) return { effect: p.effect as EffectOf<K>, level };
  }
  return null;
}

/** Best unlocked tier bought with Dust, or null. */
export function quartermasterTier(s: Readonly<GameState>, content: Content): PackTier | null {
  let best: PackTier | null = null;
  for (const t of PACK_TIERS) {
    const def = content.packs.find((p) => p.id === t);
    // Quartermaster buys surface tiers; Elemental packs stay a player's buy.
    if (def?.price.currency === 'dust' && t !== 'elemental' && s.run.unlockedTiers.includes(t))
      best = t;
  }
  return best;
}

/** Price of the next pack of a tier this run. */
const nextPackPrice = (s: Readonly<GameState>, content: Content, m: Mods, tier: PackTier) => {
  const def = content.packs.find((p) => p.id === tier)!;
  return packPrice(def, m, packsBoughtThisRun(s, tier), packsAhead(s, tier));
};

/** Depth a fresh run starts at with Deep Start at its owned level (1 = none). */
export function deepStartTarget(s: Readonly<GameState>, content: Content): number {
  const perk = ownedPerk(s, content, 'deepStart');
  if (!perk) return 1;
  const shares = perk.effect.depthShareByLevel;
  const share = shares[Math.min(perk.level, shares.length) - 1] ?? 0;
  return deepStartDepth(s.records.bestDepth, share);
}

export const automationSystem: EngineSystem = {
  id: 'automation',

  tick(s, _dtS, ctx) {
    const auto = s.settings.automation;
    const { content } = ctx;

    // Auto-Challenge: a boss is waiting (farming after a miss or an offline arrival).
    const lode = s.run.lode;
    if (
      auto.autoChallenge &&
      isBossDepth(lode.depth) &&
      lode.farming &&
      lode.boss === null &&
      ownedPerk(s, content, 'autoChallenge') &&
      bossReadyInS(s, content, ctx.mods) === 0
    )
      challengeBoss(s, ctx);

    // Foreman first: turrets compound income, packs do not.
    const foreman = auto.foreman ? ownedPerk(s, content, 'foreman') : null;
    if (foreman) {
      let n = 0;
      while (
        n < FOREMAN_MAX_PER_STEP &&
        mineCost(s) <= s.currencies.dust * foreman.effect.maxDustShare &&
        ctx.buyMine(s)
      )
        n++;
      if (n > 0) {
        s.stats.autoTurrets += n;
        ctx.events.emit('auto.turret', { count: n });
      }
    }

    const qm = auto.quartermaster ? ownedPerk(s, content, 'quartermaster') : null;
    const tier = qm ? quartermasterTier(s, content) : null;
    if (qm && tier) {
      let n = 0;
      while (
        n < QUARTERMASTER_MAX_PER_STEP &&
        s.packQueue.length < QUARTERMASTER_QUEUE_CAP &&
        nextPackPrice(s, content, ctx.mods, tier) <= s.currencies.dust * qm.effect.maxDustShare &&
        ctx.buyPacks(s, tier, 1)
      )
        n++;
      if (n > 0) {
        s.stats.autoPacks += n;
        ctx.events.emit('auto.pack', { tier, count: n });
      }
    }
  },

  refine(s, ctx) {
    const target = deepStartTarget(s, ctx.content);
    if (target > s.run.lode.depth) deepStart(s, ctx, target);
  },
};
