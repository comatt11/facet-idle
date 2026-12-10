/**
 * Workshop actions for one gem: craft, wishlist pin, make Radiant. Built from
 * the store so the Collection sheet and the Workshop screen share one source.
 * Every call goes through dispatch(), so a refusal is a toast, not a throw.
 */
import type { GemDef, GemId } from '@facet/content';
import type { Mods } from '@facet/engine';
import { computeMods, craftCost, radiantReadyIds } from '@facet/engine';
import { dispatch } from '../dispatch';
import { useStore } from '../store-context';

export interface GemActions {
  shards: number;
  readonly craftUnlocked: boolean;
  wishlist: GemId | null;
  craftCost(gem: GemDef): number;
  /** True when the craft went through. */
  craft(gem: GemDef): boolean;
  pin(id: GemId | null): void;
  /** True when the gem became Radiant. */
  makeRadiant(gem: GemDef): boolean;
}

export function useGemActions(): GemActions {
  const store = useStore();
  const s = store.state.value;
  // Resolved lazily: screens re-render every tick, the sheet reads these only when open.
  let mods: Mods | null = null;
  const m = () => (mods ??= computeMods(s, store.content));
  return {
    shards: s.currencies.shards,
    get craftUnlocked() {
      return m().craftingUnlocked;
    },
    wishlist: s.wishlist,
    craftCost: (gem) => craftCost(gem, m()),
    craft: (gem) => dispatch(() => (store.actions.craftGem(gem.id), true)) ?? false,
    pin: (id) => void dispatch(() => store.actions.setWishlist(id)),
    makeRadiant: (gem) => dispatch(() => (store.actions.makeRadiant(gem.id), true)) ?? false,
  };
}

/** Count of gems ready to turn Radiant (More menu pill, Collection dots). */
export function useRadiantReady(): number {
  const store = useStore();
  return radiantReadyIds(store.state.value, store.content).length;
}
