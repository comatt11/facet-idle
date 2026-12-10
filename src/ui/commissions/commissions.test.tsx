import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render } from '@testing-library/preact';
import { CONTENT } from '@facet/content';
import type { GameState, OfflineResult } from '@facet/engine';
import { createInitialState, createStore } from '@facet/engine';
import { WelcomeBack } from '../components/WelcomeBack';
import { StoreProvider } from '../store-context';
import { CommissionsCard, commissionsReady, localDayKey, syncCommissionDay } from './index';

const T0 = 1_765_000_000_000;

afterEach(cleanup);

function makeStore(patch: (s: GameState) => void = () => {}) {
  const s = createInitialState({ now: T0, seed: 3 });
  patch(s);
  return createStore({ content: CONTENT, initial: s, now: () => T0 });
}

const midDay = (s: GameState) => {
  s.commissions = {
    dayKey: '2026-12-10',
    slots: [
      { id: 'open-8', progress: 8, claimed: true, base: 0 },
      { id: 'turrets-5', progress: 5, claimed: false },
      { id: 'find-epic', progress: 0, claimed: false },
    ],
    crateClaimed: false,
    daysPlayed: 5,
  };
};

describe('localDayKey', () => {
  it('formats the local date', () => {
    expect(localDayKey(new Date(2026, 0, 5, 23, 59))).toBe('2026-01-05');
    expect(localDayKey(new Date(2026, 11, 31, 0, 1))).toBe('2026-12-31');
  });

  it('syncCommissionDay rolls once per local day', () => {
    const store = makeStore();
    const day = new Date(2026, 11, 10, 9);
    expect(syncCommissionDay(store, day)).toBe(true);
    expect(syncCommissionDay(store, new Date(2026, 11, 10, 22))).toBe(false);
    expect(syncCommissionDay(store, new Date(2026, 11, 11, 0, 5))).toBe(true);
    expect(store.state.value.commissions.daysPlayed).toBe(2);
  });
});

describe('CommissionsCard', () => {
  it('shows a stamp, a Claim button and progress; claiming queues a pack', () => {
    const store = makeStore(midDay);
    const { getByTestId, queryByTestId } = render(
      <StoreProvider value={store}>
        <CommissionsCard />
      </StoreProvider>,
    );
    expect(getByTestId('commissions-day').textContent).toBe('Day 5');
    expect(getByTestId('commission-0').textContent).toContain('PAID');
    expect(getByTestId('commission-2').textContent).toContain('0/1');
    expect(commissionsReady(store.state.value, CONTENT)).toBe(true);
    fireEvent.click(getByTestId('commission-claim-1'));
    expect(store.state.value.packQueue.at(-1)).toMatchObject({ source: 'commission' });
    expect(queryByTestId('commission-claim-1')).toBeNull();
    expect(commissionsReady(store.state.value, CONTENT)).toBe(false);
    expect(getByTestId('commissions-foot').textContent).toContain('Key in 2 more days played');
  });

  it('offers the crate once all three are claimed', () => {
    const store = makeStore((s) => {
      midDay(s);
      s.commissions.slots = s.commissions.slots.map((x) => ({ ...x, progress: 9, claimed: true }));
    });
    const { getByTestId } = render(
      <StoreProvider value={store}>
        <CommissionsCard />
      </StoreProvider>,
    );
    expect(commissionsReady(store.state.value, CONTENT)).toBe(true);
    fireEvent.click(getByTestId('commission-crate'));
    expect(store.state.value.commissions.crateClaimed).toBe(true);
    expect(store.state.value.packQueue.at(-1)).toMatchObject({ source: 'crate' });
  });

  it('renders nothing before the first draw', () => {
    const { container } = render(
      <StoreProvider value={makeStore()}>
        <CommissionsCard />
      </StoreProvider>,
    );
    expect(container.textContent).toBe('');
  });
});

describe('WelcomeBack Return Haul', () => {
  const result: OfflineResult = {
    elapsedS: 5 * 3600,
    awayS: 5 * 3600,
    dust: 100,
    opened: [],
    haul: [
      { tier: 'polished', seal: null, family: null, source: 'haul' },
      { tier: 'polished', seal: 'heavy', family: null, source: 'haul' },
    ],
    lodesBroken: 0,
    colossusDamage: 0,
  };

  it('shows the cart and an Open now button', () => {
    const onOpenNow = vi.fn();
    const { getByTestId } = render(
      <StoreProvider value={makeStore()}>
        <WelcomeBack result={result} onCollect={vi.fn()} onOpenNow={onOpenNow} />
      </StoreProvider>,
    );
    expect(getByTestId('haul-text').textContent).toBe('Return Haul: 2 Polished packs');
    fireEvent.click(getByTestId('welcome-back-open'));
    expect(onOpenNow).toHaveBeenCalledOnce();
  });

  it('hides the cart and Open now without a haul', () => {
    const { queryByTestId } = render(
      <StoreProvider value={makeStore()}>
        <WelcomeBack result={{ ...result, haul: [] }} onCollect={vi.fn()} onOpenNow={vi.fn()} />
      </StoreProvider>,
    );
    expect(queryByTestId('haul')).toBeNull();
    expect(queryByTestId('welcome-back-open')).toBeNull();
  });
});
