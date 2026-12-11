/**
 * Pack Seals and the open-order queue (X4 owns this file).
 *
 * - Bought packs are sealed with chance `mods.sealChance` (base SEAL_TUNING.baseChance
 *   from the `mods` hook plus Sealwright levels).
 * - Seal effects on contents live in packs.ts (rollPack reads opts.queued).
 * - Twin: after a Twin pack opens, an unsealed copy of it goes to the queue head,
 *   so the next open is the second half.
 * - Drops (bosses, Glints, Hauls, Commissions) call `sealDrops` with their own odds.
 */
import type { Content, Family, SealId } from '@facet/content';
import { SURFACE_FAMILIES, SEAL_TUNING } from '@facet/content';
import type { Rng } from '../rng';
import type { GameState, QueuedPack } from '../types';
import type { EngineSystem, SystemContext } from './types';

/** Pick a seal by the content weights. Null when content defines none. */
export function rollSealId(content: Content, rng: Rng): SealId | null {
  if (content.seals.length === 0) return null;
  return content.seals[rng.weighted(content.seals.map((d) => d.weight))]!.id;
}

/**
 * Seal `pack` in place with probability `chance`. A Family seal also rolls its family.
 * Draws nothing when chance <= 0 or content has no seals, so unsealed games keep
 * their RNG stream.
 */
export function maybeSeal(pack: QueuedPack, chance: number, content: Content, rng: Rng): void {
  if (chance <= 0 || content.seals.length === 0 || pack.seal !== null) return;
  if (rng.next() >= chance) return;
  const seal = rollSealId(content, rng);
  pack.seal = seal;
  pack.family =
    seal === 'family' ? (SURFACE_FAMILIES[rng.int(SURFACE_FAMILIES.length)] as Family) : null;
}

/**
 * For drop sources (boss, glint, haul, commission): seal each fresh pack with
 * `chance` (e.g. SEAL_TUNING.dropChance.glint). Call before ctx.grantPacks.
 */
export function sealDrops(
  s: GameState,
  packs: QueuedPack[],
  chance: number,
  ctx: SystemContext,
): void {
  if (chance <= 0 || ctx.content.seals.length === 0) return;
  ctx.withRng(s, (rng) => {
    for (const p of packs) maybeSeal(p, chance, ctx.content, rng);
  });
}

export const sealsSystem: EngineSystem = {
  id: 'seals',

  mods(_s, content, m) {
    if (content.seals.length > 0) m.sealChance += SEAL_TUNING.baseChance;
  },

  action(s, a, ctx) {
    if (a.type !== 'buyPack') return;
    const chance = Math.min(1, ctx.mods.sealChance);
    if (chance <= 0 || ctx.content.seals.length === 0) return;
    ctx.withRng(s, (rng) => {
      for (const p of a.packs) maybeSeal(p, chance, ctx.content, rng);
    });
  },

  packOpened(s, result, _ctx) {
    if (result.seal !== 'twin') return;
    // The second half: same tier and source, no seal (so a Twin never chains).
    s.packQueue.unshift({
      tier: result.tier,
      seal: null,
      family: null,
      source: result.source ?? 'bought',
    });
  },
};
