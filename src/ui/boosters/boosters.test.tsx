import { act, cleanup, fireEvent, render } from '@testing-library/preact';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CONTENT } from '@facet/content';
import type { GameState } from '@facet/engine';
import { createInitialState, createStore } from '@facet/engine';
import { resetBanners, setBannerHold } from '../components/Banners';
import { StoreProvider } from '../store-context';
import { BoosterReveal, REVEAL_TIMING } from './BoosterReveal';
import { BoosterStrip } from './BoosterStrip';
import { boosterSets, pendingBoosters, resetSeenBoosters, SEEN_KEY } from './boosters';

const ownFamilyRarity = (s: GameState, family: string, rarity: string) => {
  for (const g of CONTENT.gems)
    if (g.family === family && g.rarity === rarity)
      s.collection[g.id] = { stars: 1, overflow: 0, firstFound: 0, seen: true, radiant: false };
};

const mount = (patch: (s: GameState) => void) => {
  const initial = createInitialState({ now: 0, seed: 2 });
  patch(initial);
  const store = createStore({ content: CONTENT, initial, now: () => 0 });
  const r = render(
    <StoreProvider value={store}>
      <BoosterReveal />
      <BoosterStrip />
    </StoreProvider>,
  );
  return { store, ...r };
};

describe('booster cards UI', () => {
  beforeEach(() => {
    localStorage.removeItem(SEEN_KEY);
    resetSeenBoosters();
    resetBanners();
    vi.useFakeTimers();
  });
  afterEach(() => {
    cleanup();
    vi.useRealTimers();
  });

  it('one card per complete set, pending until seen', () => {
    const s = createInitialState({ now: 0, seed: 2 });
    ownFamilyRarity(s, 'ember', 'common');
    ownFamilyRarity(s, 'tide', 'common');
    const owned = boosterSets(CONTENT, s.collection);
    expect(owned.map((x) => x.id)).toEqual(['ember-commons', 'tide-commons']);
    expect(pendingBoosters(owned, ['ember-commons']).map((x) => x.id)).toEqual(['tide-commons']);
  });

  it('a save with complete sets reveals its cards once: drop, flip, Collect', () => {
    const { queryByTestId, getByTestId, getAllByTestId } = mount((s) => {
      ownFamilyRarity(s, 'ember', 'common');
      ownFamilyRarity(s, 'tide', 'common');
    });
    expect(getAllByTestId('booster-mini')).toHaveLength(2);
    const reveal = getByTestId('booster-reveal');
    expect(reveal.dataset.phase).toBe('drop');
    expect((getByTestId('booster-collect') as HTMLButtonElement).disabled).toBe(true);
    void act(() => void vi.advanceTimersByTime(REVEAL_TIMING.burst + 10));
    expect(getByTestId('booster-reveal').dataset.phase).toBe('burst');
    expect(getByTestId('booster-total').textContent).toContain('x100');
    expect(getByTestId('booster-collect-all').textContent).toContain('2');

    fireEvent.click(getByTestId('booster-collect'));
    // Second card.
    expect(getByTestId('booster-card').dataset.setId).toBe('tide-commons');
    void act(() => void vi.advanceTimersByTime(REVEAL_TIMING.burst + 10));
    fireEvent.click(getByTestId('booster-collect'));
    expect(queryByTestId('booster-reveal')).toBeNull();
    expect(JSON.parse(localStorage.getItem(SEEN_KEY)!)).toEqual(['ember-commons', 'tide-commons']);
  });

  it('waits while a pack reveal holds rewards', () => {
    setBannerHold(true);
    const { queryByTestId } = mount((s) => ownFamilyRarity(s, 'ember', 'common'));
    expect(queryByTestId('booster-reveal')).toBeNull();
    void act(() => setBannerHold(false));
    expect(queryByTestId('booster-reveal')).not.toBeNull();
  });

  it('nothing to show without complete sets', () => {
    const { queryByTestId } = mount(() => {});
    expect(queryByTestId('booster-reveal')).toBeNull();
    expect(queryByTestId('booster-strip')).toBeNull();
  });
});
