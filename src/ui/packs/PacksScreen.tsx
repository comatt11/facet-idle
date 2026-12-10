/**
 * Packs tab: the shop (buy 1 / buy 10 per tier, unlock progress) and the queue.
 * "Open" mounts the WP3 reveal full screen against the real engine.
 */
import { useSignal, useSignalEffect } from '@preact/signals';
import type { PackTier, PackTierDef } from '@facet/content';
import {
  computeMods,
  formatNumber,
  PACK_PRICE_GROWTH,
  packCost,
  packsBoughtThisRun,
} from '@facet/engine';
import type { GameState } from '@facet/engine';
import { Pack as PackArt } from '../art';
import { openPacksRequest } from '../commissions/nav';
import { Panel } from '../components/Panel';
import { dispatch } from '../dispatch';
import { TweenNumber } from '../fx';
import { PackOpening } from '../opening';
import { useStore } from '../store-context';

const BULK = 10;

/** Human text for a locked tier's unlock condition, with progress. */
export function unlockText(def: PackTierDef, state: GameState, tierName: (t: string) => string) {
  const u = def.unlock;
  switch (u.kind) {
    case 'start':
      return '';
    case 'opened': {
      const n = state.run.packsOpened[u.tier] ?? 0;
      return `Open ${u.count} ${tierName(u.tier)} packs (${Math.min(n, u.count)}/${u.count})`;
    }
    case 'refine':
      return `Refine ${u.count} time${u.count === 1 ? '' : 's'}`;
    default:
      return 'Locked';
  }
}

export function PacksScreen({ onCollection }: { onCollection?: () => void }) {
  const store = useStore();
  const opening = useSignal(false);
  const lastTier = useSignal<PackTier>('rough');
  // Welcome-back "Open now" (Return Haul) lands here.
  useSignalEffect(() => {
    if (!openPacksRequest.value) return;
    openPacksRequest.value = false;
    if (store.state.peek().packQueue.length > 0) opening.value = true;
  });
  const state = store.state.value;
  const prices = store.derived.packPrice.value;
  const queue = state.packQueue;
  const unlocked = new Set(state.run.unlockedTiers);
  const mods = computeMods(state, store.content);
  const tierName = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);
  const quickTear = state.run.upgrades['quick-tear'] ?? 0;
  const owned = Object.keys(state.collection).length;
  // Keep the last tier on screen after the queue empties so the summary stays put.
  if (queue[0] && queue[0].tier !== lastTier.peek()) lastTier.value = queue[0].tier;

  if (opening.value) {
    return (
      <div class="opening-overlay" data-testid="opening-overlay">
        <div class="opening-overlay__bar">
          <span class="muted" data-testid="opening-queued">
            {queue.length} queued
          </span>
          <span class="opening-overlay__stats">
            <span class="opening-overlay__stat" title="Collection">
              ◆ <TweenNumber value={owned} target="collection" />/{store.content.gems.length}
            </span>
            <span class="opening-overlay__stat" title="Shards">
              ✦ <TweenNumber value={state.currencies.shards} target="shards" />
            </span>
          </span>
          <button
            type="button"
            class="btn btn--sm btn--ghost"
            onClick={() => (opening.value = false)}
            data-testid="opening-close"
          >
            Done
          </button>
        </div>
        <PackOpening
          tier={queue[0]?.tier ?? lastTier.value}
          queued={queue.length}
          openOne={() =>
            store.state.value.packQueue.length > 0
              ? (dispatch(() => store.actions.openPack()) ?? null)
              : null
          }
          openMany={(n) =>
            store.state.value.packQueue.length > 0
              ? (dispatch(() => store.actions.openPacks(n)) ?? [])
              : []
          }
          quickTearLevel={quickTear}
          onCollection={() => {
            opening.value = false;
            onCollection?.();
          }}
        />
      </div>
    );
  }

  return (
    <div class="stack" data-testid="screen-packs">
      <Panel title="Queue" aside={<span data-testid="queue-count">{queue.length}</span>}>
        {queue.length > 0 ? (
          <button
            type="button"
            class="btn btn--block btn--pulse"
            onClick={() => (opening.value = true)}
            data-testid="open-packs"
          >
            Open {queue.length === 1 ? 'pack' : `${queue.length} packs`}
          </button>
        ) : (
          <p class="muted">Buy a pack below, then open it here.</p>
        )}
      </Panel>
      {store.content.packs.map((def) => {
        const isUnlocked = unlocked.has(def.id);
        const price = prices[def.id];
        const currency = def.price.currency;
        const have = state.currencies[currency];
        const sym = currency === 'keys' ? '⚷' : '◆';
        // Bulk button buys as many as the Dust covers, up to BULK (prices rise per pack).
        const boughtSoFar = packsBoughtThisRun(state, def.id);
        let bulk = 0;
        if (currency === 'dust' && isUnlocked)
          while (bulk < BULK && packCost(def, mods, boughtSoFar, bulk + 1) <= have) bulk++;
        const bulkN = Math.max(2, bulk);
        const bulkCost = currency === 'dust' ? packCost(def, mods, boughtSoFar, bulkN) : 0;
        return (
          <div
            key={def.id}
            class={`row pack-row ${isUnlocked ? '' : 'row--locked'}`}
            data-testid={`pack-${def.id}`}
          >
            <PackArt tier={def.id} width={44} class="pack-row__art" />
            <div class="row__main">
              <div class="row__title">{def.name}</div>
              <div class="row__desc">
                {isUnlocked
                  ? `${def.gemsPerPack} gems${def.guaranteedMinRarity ? `, ${def.guaranteedMinRarity}+ guaranteed` : ''}${currency === 'dust' ? ` · +${Math.round((PACK_PRICE_GROWTH[def.id] - 1) * 100)}% per pack this run` : ''}`
                  : unlockText(def, state, tierName)}
              </div>
            </div>
            <div class="pack-row__buy">
              <button
                type="button"
                class={`btn btn--sm ${isUnlocked && have >= price ? '' : 'btn--dim'}`}
                disabled={!isUnlocked}
                onClick={() => dispatch(() => store.actions.buyPack(def.id, 1))}
                aria-label={`Buy ${def.name}`}
              >
                {formatNumber(price)} {sym}
              </button>
              {currency === 'dust' && (
                <button
                  type="button"
                  class={`btn btn--sm btn--narrow ${bulk >= 2 ? '' : 'btn--dim'}`}
                  disabled={!isUnlocked}
                  onClick={() => dispatch(() => store.actions.buyPack(def.id, bulkN))}
                  aria-label={`Buy ${bulkN} ${def.name} for ${formatNumber(bulkCost)} Dust`}
                  data-testid={`bulk-${def.id}`}
                >
                  ×{bulkN}
                  <small>{formatNumber(bulkCost)}</small>
                </button>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
}
