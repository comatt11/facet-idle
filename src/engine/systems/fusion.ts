/**
 * Fusion Press (Phase 2, expansion plan feature 12). Owned by Y3.
 *
 * In a bulk open of at least Mods.fusion.minBatch packs, three shattered
 * duplicates (cards with shards > 0 past the star cap) of one rarity fuse into
 * one gem of the next rarity, up to Mods.fusion.topRarity. The three fused
 * cards pay no Shards (take them back, and their overflow). Outputs can chain.
 *
 * Contract (Y0): store.ts calls bulkOpened after every bulk open with the
 * batch; push FusionLink entries to bulk.fusions and apply outputs with
 * ctx.applyGem. Mods.fusion is set by the 'fusion' upgrade effect (economy.ts);
 * the Crucible relic raises topRarity in this system's mods hook.
 */
import type { EngineSystem } from './types';

export const fusionSystem: EngineSystem = {
  id: 'fusion',
};
