import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, fireEvent, render } from '@testing-library/preact';
import { CONTENT, TROPHY_TIER_SHARDS } from '@facet/content';

const [T1, T2] = TROPHY_TIER_SHARDS;
import type { GameState } from '@facet/engine';
import { createInitialState, createStore } from '@facet/engine';
import { StoreProvider } from '../store-context';
import { MilestoneTrack, TrophiesPanel } from './index';

afterEach(cleanup);

const mount = (ui: preact.ComponentChild, patch: (s: GameState) => void) => {
  const s = createInitialState({ now: 0, seed: 3 });
  patch(s);
  const store = createStore({ content: CONTENT, initial: s, now: () => 0 });
  return { store, ...render(<StoreProvider value={store}>{ui}</StoreProvider>) };
};

const own = (s: GameState, n: number) => {
  for (const g of CONTENT.gems.slice(0, n))
    s.collection[g.id] = { stars: 1, overflow: 0, firstFound: 0, seen: true, radiant: false };
};

describe('TrophiesPanel', () => {
  it('shows the realm tracks only once Attune unlocks', () => {
    mount(<TrophiesPanel />, (s) => {
      s.realm.unlocked = true;
    });
    expect(document.querySelectorAll('.trophy-track')).toHaveLength(14);
  });

  it('shows 12 surface tracks, claims a ready medal, and raises Renown', () => {
    const { store, getByTestId, queryByTestId } = mount(<TrophiesPanel />, (s) => {
      s.stats.totalPacksOpened = 12;
      s.achievements = ['first-pack', 'packs-10'];
      s.trophiesClaimed = ['first-pack'];
    });
    expect(document.querySelectorAll('.trophy-track')).toHaveLength(12);
    expect(getByTestId('medal-first-pack').dataset.status).toBe('claimed');
    expect(getByTestId('medal-packs-10').dataset.status).toBe('ready');
    expect(getByTestId('medal-packs-100').dataset.status).toBe('locked');
    expect(getByTestId('renown').textContent).toContain('+1% Dust');

    fireEvent.click(getByTestId('medal-packs-10'));
    expect(store.state.value.trophiesClaimed).toContain('packs-10');
    expect(store.state.value.currencies.shards).toBe(T2);
    expect(getByTestId('medal-packs-10').dataset.status).toBe('claimed');
    expect(getByTestId('renown').textContent).toContain('+2% Dust');
    expect(queryByTestId('claim-all')).toBeNull();
  });

  it('claim all pays every ready trophy; closest pins three', () => {
    const { store, getByTestId } = mount(<TrophiesPanel />, (s) => {
      s.stats.totalPacksOpened = 12;
      s.stats.totalTaps = 400;
      s.achievements = ['first-pack', 'packs-10', 'taps-50'];
    });
    expect(getByTestId('claim-all').textContent).toContain('3 trophies');
    fireEvent.click(getByTestId('claim-all'));
    expect(store.state.value.trophiesClaimed).toHaveLength(3);
    expect(store.state.value.currencies.shards).toBe(T1 + T2 + T1);
    const near = getByTestId('trophies-closest').querySelectorAll('.trophy-near');
    expect(near).toHaveLength(3);
    // taps-500 at 400/500 is the closest locked trophy.
    expect(near[0]!.getAttribute('data-testid')).toBe('near-taps-500');
  });
});

describe('MilestoneTrack', () => {
  it('claims reached steps; locked steps stay disabled', () => {
    const { store, getByTestId } = mount(<MilestoneTrack />, (s) => own(s, 42));
    expect(getByTestId('milestones-ready').textContent).toContain('4 to claim');
    expect(getByTestId('milestone-5').dataset.status).toBe('locked');
    expect((getByTestId('milestone-5') as HTMLButtonElement).disabled).toBe(true);
    fireEvent.click(getByTestId('milestone-4'));
    expect(store.state.value.milestonesClaimed).toEqual([4]);
    expect(store.state.value.currencies).toMatchObject({ shards: 40, keys: 1 });
    expect(getByTestId('milestone-4').dataset.status).toBe('claimed');
  });
});
