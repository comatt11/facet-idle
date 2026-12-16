/**
 * Reward banners: one at a time under the HUD for achievements, tier unlocks,
 * completed sets and Seams. Unlike toasts they queue, so a burst of rewards is
 * read one by one, and they wait while a pack reveal is running so a banner
 * never names a rarity before its card flips.
 */
import type { ReadonlySignal } from '@preact/signals';
import { signal } from '@preact/signals';
import { useEffect } from 'preact/hooks';
import type { AchievementDef, Currency } from '@facet/content';
import { BOOSTER_FRAGMENT_COST, SET_FRAGMENTS } from '@facet/content';
import type { GameStore } from '@facet/engine';
import { formatNumber } from '@facet/engine';

export interface Banner {
  id: number;
  title: string;
  text: string;
  tone: 'achievement' | 'unlock' | 'set' | 'seam';
}

const SHOW_MS = 2600;
/** With a backlog each banner is shown for less time. */
const SHOW_BUSY_MS = 1400;
const MAX_QUEUE = 12;

export const banner = signal<Banner | null>(null);
const queue: Banner[] = [];
const hold = signal(false);
let nextId = 1;
let timer: ReturnType<typeof setTimeout> | null = null;

const advance = () => {
  timer = null;
  if (hold.peek()) {
    banner.value = null;
    return;
  }
  const next = queue.shift() ?? null;
  banner.value = next;
  if (next) timer = setTimeout(advance, queue.length > 0 ? SHOW_BUSY_MS : SHOW_MS);
};

export function pushBanner(b: Omit<Banner, 'id'>): void {
  if (queue.length >= MAX_QUEUE) return;
  queue.push({ ...b, id: nextId++ });
  if (timer === null && banner.peek() === null) advance();
}

/** True while a pack reveal holds rewards back. Booster card reveals wait on it too. */
export const rewardsHeld: ReadonlySignal<boolean> = hold;

/** Hold banners back (pack reveal in progress). Releasing shows the backlog. */
export function setBannerHold(on: boolean): void {
  if (hold.peek() === on) return;
  hold.value = on;
  if (!on && timer === null && banner.peek() === null) advance();
}

/** Test hook: drop everything. */
export function resetBanners(): void {
  if (timer !== null) clearTimeout(timer);
  timer = null;
  queue.length = 0;
  hold.value = false;
  banner.value = null;
}

const CURRENCY_NAMES: Record<Currency, [string, string]> = {
  dust: ['Dust', 'Dust'],
  shards: ['Shard', 'Shards'],
  prisms: ['Prism', 'Prisms'],
  keys: ['Key', 'Keys'],
};

export const rewardText = (reward: { currency: Currency; amount: number }): string =>
  `+${formatNumber(reward.amount)} ${CURRENCY_NAMES[reward.currency][reward.amount === 1 ? 0 : 1]}`;

const FRAGMENT_FROM: Record<'pack' | 'boss' | 'colossus', string> = {
  pack: 'Found in a pack.',
  boss: 'Dropped by the boss.',
  colossus: 'Torn from the Colossus.',
};

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** Turn engine reward events into banners. Mount once. */
export function useRewardBanners(store: GameStore): void {
  useEffect(() => {
    const { content, events } = store;
    const trophyBatch: AchievementDef[] = [];
    const offs = [
      // Trophies earned in one action (or a loaded save) share one banner.
      events.on('trophy.unlocked', ({ id }) => {
        const def = content.achievements.find((a) => a.id === id);
        if (!def) return;
        trophyBatch.push(def);
        if (trophyBatch.length > 1) return;
        queueMicrotask(() => {
          const defs = trophyBatch.splice(0);
          const one = defs.length === 1 ? defs[0] : undefined;
          pushBanner(
            one
              ? {
                  tone: 'achievement',
                  title: `Trophy: ${one.name}`,
                  text: one.reward
                    ? `${one.description} Claim ${rewardText(one.reward)} in Goals › Trophies.`
                    : one.description,
                }
              : {
                  tone: 'achievement',
                  title: `${defs.length} trophies earned`,
                  text: `${defs.map((d) => d.name).join(', ')}. Claim them in Goals › Trophies.`,
                },
          );
        });
      }),
      events.on('tier.unlocked', ({ tier }) => {
        const def = content.packs.find((p) => p.id === tier);
        pushBanner({
          tone: 'unlock',
          title: `${def?.name ?? `${cap(tier)} Pack`} unlocked`,
          text: def
            ? `${def.gemsPerPack} gems per pack. Now in the Packs tab.`
            : 'Now in the Packs tab.',
        });
      }),
      events.on('set.complete', ({ setId }) => {
        const def = content.sets.find((s) => s.id === setId);
        if (!def) return;
        const frags = SET_FRAGMENTS[def.condition.kind];
        pushBanner({
          tone: 'set',
          title: `Set complete: ${def.name}`,
          text: `${def.description} +${frags} booster ${frags === 1 ? 'fragment' : 'fragments'}.`,
        });
      }),
      // Rare drops (sets are told by their own banner above).
      events.on('booster.fragment', ({ amount, source }) => {
        if (source === 'set') return;
        pushBanner({
          tone: 'set',
          title: amount === 1 ? 'Booster fragment!' : `${amount} booster fragments!`,
          text: `${FRAGMENT_FROM[source]} ${BOOSTER_FRAGMENT_COST} form a booster.`,
        });
      }),
    ];
    return () => offs.forEach((off) => off());
  }, [store]);
}

const ICONS: Record<Banner['tone'], string> = {
  achievement: '★',
  unlock: '▣',
  set: '◆',
  seam: '⛏',
};

export function Banners() {
  const b = banner.value;
  if (!b) return null;
  return (
    <div class="banners" role="status" aria-live="polite">
      <div key={b.id} class={`banner banner--${b.tone}`} data-testid="banner">
        <span class="banner__icon" aria-hidden="true">
          {ICONS[b.tone]}
        </span>
        <span class="banner__body">
          <span class="banner__title">{b.title}</span>
          <span class="banner__text">{b.text}</span>
        </span>
      </div>
    </div>
  );
}
