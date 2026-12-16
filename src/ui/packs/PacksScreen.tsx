/**
 * Packs tab: the shop (buy 1 / buy 10 per tier, unlock progress), the queue
 * conveyor (tap any pack to open it next) and pending Jeweler's Choice offers.
 * "Open" mounts the WP3 reveal full screen against the real engine.
 */
import { useSignal, useSignalEffect } from '@preact/signals';
import { useCallback } from 'preact/hooks';
import type { PackTier, PackTierDef, Rarity } from '@facet/content';
import {
  computeMods,
  formatNumber,
  PACK_PRICE_GROWTH,
  packCost,
  packSupply,
  packsAhead,
  packsBoughtThisRun,
} from '@facet/engine';
import type { GameState } from '@facet/engine';
import { Pack as PackArt } from '../art';
import { openPacksRequest } from '../commissions/nav';
import { Panel } from '../components/Panel';
import { dispatch } from '../dispatch';
import { TweenNumber } from '../fx';
import { PackOpening } from '../opening';
import { bulkFusion } from '../opening/BulkGrid';
import type { RevealState } from '../opening/revealMachine';
import { scopedGemCount } from '../collection/collection-index';
import { realmsMet } from '../realms/scope';
import { useStore } from '../store-context';
import { JewelersChoice } from './JewelersChoice';
import { QueueConveyor } from './QueueConveyor';
import { sealText } from './seals';

const BULK = 10;

/** Human text for a locked tier's unlock condition, with progress. */
/** "+60%" for ordinary growth; "x10,000" once a percentage stops reading (Elemental). */
export const priceGrowthLabel = (growth: number): string =>
  growth >= 10 ? `x${formatNumber(growth)}` : `+${Math.round((growth - 1) * 100)}%`;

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
    case 'realmBoss':
      return 'Beat a realm boss';
    default:
      return 'Locked';
  }
}

export function PacksScreen({ onCollection }: { onCollection?: () => void }) {
  const store = useStore();
  const opening = useSignal(false);
  const choosing = useSignal(false);
  /** A single reveal or bulk grid is running (the compact conveyor hides). */
  const revealing = useSignal(false);
  /** Queue index the next open takes (tap a pack on the conveyor). Resets to the head after each open. */
  const nextIndex = useSignal(0);
  const lastTier = useSignal<PackTier>('rough');
  const onRevealState = useCallback((r: RevealState) => {
    const busy = r.phase.kind !== 'idle' && r.phase.kind !== 'summary';
    if (busy !== revealing.peek()) revealing.value = busy;
  }, []);
  // Welcome-back "Open now" (Return Haul) lands here.
  useSignalEffect(() => {
    if (!openPacksRequest.value) return;
    openPacksRequest.value = false;
    if (store.state.peek().packQueue.length > 0) opening.value = true;
  });
  const state = store.state.value;
  const prices = store.derived.packPrice.value;
  const queue = state.packQueue;
  const supply = packSupply(state);
  const unlocked = new Set(state.run.unlockedTiers);
  const mods = computeMods(state, store.content);
  const tierName = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);
  const quickTear = state.run.upgrades['quick-tear'] ?? 0;
  const owned = Object.keys(state.collection).length;
  // Elemental Realms: a realm's 120 gems count once the player has met it.
  const catalogSize = scopedGemCount(store.content, realmsMet(state, store.content));
  const pickIndex = nextIndex.value < queue.length ? nextIndex.value : 0;
  const next = queue[pickIndex];
  // Keep the last tier on screen after the queue empties so the summary stays put.
  if (next && next.tier !== lastTier.peek()) lastTier.value = next.tier;
  const resolveGem = (id: string) => {
    const g = store.content.gems.find((x) => x.id === id);
    if (!g) throw new Error(`unknown gem ${id}`);
    return g;
  };
  const slam = (p: { from: Rarity; chain: number }) => store.events.emit('fusion.slam', p);
  const openAt = () => {
    const live = store.state.value.packQueue;
    if (live.length === 0) return null;
    const i = nextIndex.peek() < live.length ? nextIndex.peek() : 0;
    nextIndex.value = 0;
    return dispatch(() => store.actions.openPack(i)) ?? null;
  };

  if (choosing.value) {
    return <JewelersChoice onClose={() => (choosing.value = false)} />;
  }

  if (opening.value) {
    return (
      <div class="opening-overlay" data-testid="opening-overlay">
        <div class="opening-overlay__bar">
          <span class="muted" data-testid="opening-queued">
            {queue.length} queued
          </span>
          <span class="opening-overlay__stats">
            <span class="opening-overlay__stat" title="Collection">
              ◆{' '}
              <span>
                <TweenNumber value={owned} target="collection" />/{catalogSize}
              </span>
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
        {/* Hidden while a pack reveals: keeps the reveal's frame budget as it was. */}
        <div class="opening-overlay__queue" data-hidden={revealing.value ? '' : undefined}>
          {!revealing.value && (
            <QueueConveyor
              queue={queue}
              content={store.content}
              selected={pickIndex}
              onPick={(i) => (nextIndex.value = i)}
              compact
            />
          )}
        </div>
        <PackOpening
          tier={next?.tier ?? lastTier.value}
          seal={next?.seal ?? null}
          family={next?.family ?? null}
          queued={queue.length}
          openOne={openAt}
          openMany={(n) => {
            nextIndex.value = 0;
            if (store.state.value.packQueue.length === 0) return [];
            // openBulk runs the Fusion Press; the bulk grid animates its fusions.
            const bulk = dispatch(() => store.actions.openBulk(n));
            if (!bulk) return [];
            bulkFusion.value = bulk.fusions.length > 0 ? { ...bulk, resolveGem, emit: slam } : null;
            return bulk.results;
          }}
          onReroll={(i) => dispatch(() => store.actions.rerollCard(i)) ?? null}
          keys={state.currencies.keys}
          quickTearLevel={quickTear}
          onState={onRevealState}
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
      {state.choices.length > 0 && (
        <button
          type="button"
          class="choice-ready"
          data-testid="choice-ready"
          onClick={() => (choosing.value = true)}
        >
          <span class="choice-ready__icon" aria-hidden="true">
            ◆◆◆
          </span>
          <span class="choice-ready__text">
            <b>Jeweler's Choice</b>
            <small>
              {state.choices.length === 1
                ? 'Pick 1 of 3 gems'
                : `${state.choices.length} offers: pick 1 of 3 each`}
            </small>
          </span>
        </button>
      )}
      <Panel title="Queue" aside={<span data-testid="queue-count">{queue.length}</span>}>
        {queue.length > 0 ? (
          <>
            <QueueConveyor
              queue={queue}
              content={store.content}
              selected={pickIndex}
              onPick={(i) => {
                nextIndex.value = i;
                opening.value = true;
              }}
            />
            {next?.seal && (
              <p class="queue-next muted" data-testid="queue-next-seal">
                Next: {sealText(next.seal, next.family, next.tier)}
              </p>
            )}
            <button
              type="button"
              class="btn btn--block btn--pulse"
              onClick={() => (opening.value = true)}
              data-testid="open-packs"
            >
              Open {queue.length === 1 ? 'pack' : `${queue.length} packs`}
            </button>
          </>
        ) : (
          <p class="muted">Buy a pack below, then open it here.</p>
        )}
      </Panel>
      <p
        class="pack-supply"
        data-testid="pack-supply"
        data-ready={supply.ready > 0 ? '' : undefined}
      >
        <strong>
          {supply.ready > 0
            ? `${supply.ready} ${supply.ready === 1 ? 'pack' : 'packs'} ready`
            : 'Supply empty: buying ahead costs far more'}
        </strong>
        {supply.nextInS > 0 && <span class="muted"> · next in {Math.ceil(supply.nextInS)} s</span>}
      </p>
      {store.content.packs.map((def) => {
        // Elemental Realms: the Elemental tier is hidden on the surface (E5 styles it in a realm).
        if (def.id === 'elemental' && state.realm.current === null) return null;
        const isUnlocked = unlocked.has(def.id);
        const price = prices[def.id];
        const currency = def.price.currency;
        const have = state.currencies[currency];
        const sym = currency === 'keys' ? '⚷' : '◆';
        // Bulk button buys as many as the Dust covers, up to BULK (prices rise per pack).
        const boughtSoFar = packsBoughtThisRun(state, def.id);
        const ahead = packsAhead(state, def.id);
        let bulk = 0;
        if (currency === 'dust' && isUnlocked)
          while (bulk < BULK && packCost(def, mods, boughtSoFar, bulk + 1, ahead) <= have) bulk++;
        const bulkN = Math.max(2, bulk);
        const bulkCost = currency === 'dust' ? packCost(def, mods, boughtSoFar, bulkN, ahead) : 0;
        return (
          <div
            key={def.id}
            class={`row pack-row ${isUnlocked ? '' : 'row--locked'}`}
            data-testid={`pack-${def.id}`}
          >
            <PackArt
              tier={def.id}
              realm={state.realm.current ?? undefined}
              width={44}
              class="pack-row__art"
            />
            <div class="row__main">
              <div class="row__title">{def.name}</div>
              <div class="row__desc">
                {isUnlocked
                  ? `${def.gemsPerPack} gems${def.guaranteedMinRarity ? `, ${def.guaranteedMinRarity}+ guaranteed` : ''}${currency === 'dust' ? ` · ${priceGrowthLabel(PACK_PRICE_GROWTH[def.id])} per pack this run` : ''}`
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
