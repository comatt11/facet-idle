/**
 * Bottom-nav badges: what is ready to act on in each tab, so the next step is
 * visible from any screen.
 */
import type { GameStore } from '@facet/engine';
import { claimableMilestones, claimableTrophies, radiantReadyIds } from '@facet/engine';
import { commissionsReady } from '../commissions/CommissionsCard';
import type { TabBadges } from './TabBar';

export function tabBadges(store: GameStore): TabBadges {
  const state = store.state.value;
  const { shards, dust } = state.currencies;
  const levels = state.run.upgrades;

  // Upgrades: Shard nodes unlocked, not maxed, affordable now.
  let upgrades = 0;
  for (const u of store.content.upgrades) {
    const level = levels[u.id] ?? 0;
    if (level >= u.maxLevel) continue;
    if (u.requires && (levels[u.requires] ?? 0) < 1) continue;
    if (shards >= Math.ceil(u.baseCost * u.costGrowth ** level)) upgrades++;
  }

  // Packs: queued packs count; otherwise a dot when the best unlocked Dust tier is affordable.
  const queued = state.packQueue.length;
  const prices = store.derived.packPrice.value;
  const top = store.content.packs
    .filter((p) => p.price.currency === 'dust' && state.run.unlockedTiers.includes(p.id))
    .at(-1);
  const packs = queued > 0 ? queued : top !== undefined && dust >= prices[top.id];

  // Collection: gems not looked at yet, milestone steps to claim, gems ready to go Radiant.
  let unseen =
    claimableMilestones(state, store.content).length + radiantReadyIds(state, store.content).length;
  for (const id in state.collection) if (!state.collection[id]!.seen) unseen++;

  // Goals: a dot for a Refine that pays at least one Prism when nothing else there is claimable.
  const refine = store.derived.canRefine.value && store.derived.refinePreview.value >= 1;

  // Goals: trophies to claim, plus one for a Commission or crate to claim.
  const goals =
    claimableTrophies(state, store.content).length +
    (commissionsReady(state, store.content) ? 1 : 0);

  return { packs, collection: unseen, upgrades, goals: goals === 0 && refine ? true : goals };
}
