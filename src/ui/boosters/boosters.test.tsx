import { act, cleanup, fireEvent, render } from '@testing-library/preact';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { BOOSTER_EFFECTS, CONTENT } from '@facet/content';
import type { GameState, OwnedBooster } from '@facet/engine';
import { boosterTotals, createInitialState, createStore } from '@facet/engine';
import { resetBanners, setBannerHold } from '../components/Banners';
import { StoreProvider } from '../store-context';
import { FORGE_TIMING, BoosterForge } from './BoosterForge';
import { BoosterStrip } from './BoosterStrip';
import {
  boosterGroups,
  DEFER_KEY,
  forgeRequested,
  resetBoosterUi,
  totalLabel,
  valueLabel,
} from './boosters';

const mount = (patch: (s: GameState) => void) => {
  const initial = createInitialState({ now: 0, seed: 2 });
  patch(initial);
  const store = createStore({ content: CONTENT, initial, now: () => 0 });
  store.actions.tick(0.05);
  const r = render(
    <StoreProvider value={store}>
      <BoosterForge />
      <BoosterStrip />
    </StoreProvider>,
  );
  return { store, ...r };
};

/** Five drop fragments: exactly one booster to form. */
const oneBooster = (s: GameState) => {
  s.boosters.dropFragments = 5;
};

describe('booster labels', () => {
  it('every effect has a value label at every rarity and a total label', () => {
    const t = boosterTotals([]);
    for (const e of BOOSTER_EFFECTS) {
      for (const r of ['rare', 'epic', 'legendary', 'mythic'] as const)
        expect(valueLabel(e.id, r)).toMatch(/^[x+-]/);
      expect(totalLabel(e.id, t).length).toBeGreaterThan(0);
    }
    expect(valueLabel('haggler', 'epic')).toBe('-50%');
    expect(valueLabel('overdrive', 'mythic')).toBe('x25');
  });

  it('groups owned boosters by effect with combined values', () => {
    const owned: OwnedBooster[] = [
      { effect: 'overdrive', rarity: 'rare' },
      { effect: 'overdrive', rarity: 'legendary' },
      { effect: 'haggler', rarity: 'epic' },
    ];
    const g = boosterGroups(owned);
    expect(g.map((x) => [x.effect, x.count, x.best, x.total])).toEqual([
      ['overdrive', 2, 'legendary', 'x30'],
      ['haggler', 1, 'epic', '-50%'],
    ]);
  });
});

describe('booster forge', () => {
  beforeEach(() => {
    localStorage.removeItem(DEFER_KEY);
    resetBoosterUi();
    resetBanners();
    vi.useFakeTimers();
  });
  afterEach(() => {
    cleanup();
    vi.useRealTimers();
  });

  it('fuses, deals three cards, and keeps the picked one', () => {
    const { store, getByTestId, getAllByTestId, queryByTestId } = mount(oneBooster);
    const forge = getByTestId('booster-forge');
    expect(forge.dataset.phase).toBe('gather');
    expect((getByTestId('booster-keep') as HTMLButtonElement).disabled).toBe(true);
    void act(() => void vi.advanceTimersByTime(FORGE_TIMING.pick + 10));
    expect(getByTestId('booster-forge').dataset.phase).toBe('pick');
    const cards = getAllByTestId('booster-card');
    expect(cards).toHaveLength(3);
    fireEvent.click(cards[2]!);
    expect(getByTestId('booster-keep').textContent).toContain('Keep');
    fireEvent.click(getByTestId('booster-keep'));
    void act(() => void vi.advanceTimersByTime(FORGE_TIMING.kept + 10));
    const owned = store.state.value.boosters.owned;
    expect(owned).toHaveLength(1);
    expect(owned[0]!.effect).toBe(cards[2]!.dataset.effect);
    expect(queryByTestId('booster-forge')).toBeNull();
    expect(getAllByTestId('booster-mini')).toHaveLength(1);
  });

  it('Later puts it off; the Power panel Form button brings it back', () => {
    const { getByTestId, queryByTestId } = mount(oneBooster);
    void act(() => void vi.advanceTimersByTime(FORGE_TIMING.pick + 10));
    fireEvent.click(getByTestId('booster-later'));
    expect(queryByTestId('booster-forge')).toBeNull();
    fireEvent.click(getByTestId('booster-form'));
    expect(forgeRequested.value).toBe(true);
    expect(queryByTestId('booster-forge')).not.toBeNull();
  });

  it('waits while a pack reveal holds rewards', () => {
    setBannerHold(true);
    const { queryByTestId } = mount(oneBooster);
    expect(queryByTestId('booster-forge')).toBeNull();
    void act(() => setBannerHold(false));
    expect(queryByTestId('booster-forge')).not.toBeNull();
  });

  it('the meter shows fragments toward the next booster; nothing to form without five', () => {
    const { queryByTestId, getByTestId } = mount((s) => (s.boosters.dropFragments = 3));
    expect(queryByTestId('booster-forge')).toBeNull();
    expect(queryByTestId('booster-form')).toBeNull();
    expect(getByTestId('fragment-meter').dataset.progress).toBe('3');
  });
});
