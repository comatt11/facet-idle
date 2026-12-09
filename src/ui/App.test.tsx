import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render } from '@testing-library/preact';
import type { Content } from '@facet/content';
import { CONTENT } from '@facet/content';
import type { GameStore } from '@facet/engine';
import { createStore, NotImplementedError } from '@facet/engine';
import { signal } from '@preact/signals';
import { App, initialRoute } from './App';
import { StoreProvider } from './store-context';

/** A small catalog so the Upgrades and Refine screens have rows to render. */
const FIXTURE: Content = {
  ...CONTENT,
  upgrades: [
    {
      id: 'deeper-shafts',
      tree: 'mining',
      name: 'Deeper Shafts',
      description: '+25% Dust/s per level',
      maxLevel: 25,
      baseCost: 5,
      costGrowth: 1.6,
      effect: { kind: 'incomeMult', perLevel: 0.25 },
    },
    {
      id: 'rich-veins',
      tree: 'mining',
      name: 'Rich Veins',
      description: 'Every 60 s a vein pops',
      maxLevel: 1,
      baseCost: 300,
      costGrowth: 1,
      requires: 'deeper-shafts',
      effect: { kind: 'richVeins', intervalS: 60, mult: 10, durationS: 5 },
    },
    {
      id: 'bulk-discount',
      tree: 'packs',
      name: 'Bulk Discount',
      description: '-5% pack price per level',
      maxLevel: 10,
      baseCost: 8,
      costGrowth: 1.6,
      effect: { kind: 'packDiscount', perLevel: 0.05 },
    },
  ],
  prismPerks: [
    {
      id: 'prism-light',
      name: 'Prism Light',
      description: '+50% Dust income per level',
      maxLevel: 20,
      costPerLevel: 2,
      effect: { kind: 'incomeMult', perLevel: 0.5 },
    },
  ],
};

function mount(content: Content = FIXTURE, patch?: (s: GameStore) => GameStore) {
  const base = createStore({ content, now: () => 0 });
  const store = patch ? patch(base) : base;
  const utils = render(
    <StoreProvider value={store}>
      <App />
    </StoreProvider>,
  );
  return { store, ...utils };
}

describe('App shell', () => {
  afterEach(() => cleanup());

  it('renders HUD with four currencies, income, and five tabs', () => {
    const { getByTestId, getAllByRole } = mount();
    expect(getByTestId('hud')).toBeTruthy();
    expect(getByTestId('hud-dust').textContent).toContain('0');
    expect(getByTestId('hud-income').textContent).toBe('1 Dust/s');
    const nav = getAllByRole('navigation')[0]!;
    expect(nav.querySelectorAll('button').length).toBe(5);
  });

  it('starts on Mine, or Packs once the run is a minute old', () => {
    expect(initialRoute(0)).toBe('mine');
    expect(initialRoute(61)).toBe('packs');
    const { getByTestId } = mount();
    expect(getByTestId('screen-mine')).toBeTruthy();
  });

  it('reaches every screen from the tab bar and the More menu', () => {
    const { getByTestId, getByRole } = mount();
    const tab = (name: string) => fireEvent.click(getByRole('button', { name }));
    tab('Packs');
    expect(getByTestId('screen-packs')).toBeTruthy();
    tab('Collection');
    expect(getByTestId('screen-collection')).toBeTruthy();
    tab('Upgrades');
    expect(getByTestId('screen-upgrades')).toBeTruthy();
    tab('More');
    expect(getByTestId('screen-more')).toBeTruthy();
    fireEvent.click(getByTestId('more-refine'));
    expect(getByTestId('screen-refine')).toBeTruthy();
    fireEvent.click(getByTestId('back'));
    fireEvent.click(getByTestId('more-settings'));
    expect(getByTestId('screen-settings')).toBeTruthy();
    fireEvent.click(getByTestId('back'));
    fireEvent.click(getByTestId('more-stats'));
    expect(getByTestId('screen-stats')).toBeTruthy();
    tab('Mine');
    expect(getByTestId('screen-mine')).toBeTruthy();
  });

  it('dispatches tap and buyMine to the store and toasts when the engine is stubbed', () => {
    const { store, getByTestId, getByRole } = mount();
    const tap = vi.spyOn(store.actions, 'tap');
    const buy = vi.spyOn(store.actions, 'buyMine');
    fireEvent.pointerDown(getByTestId('mine-tap'), { clientX: 10, clientY: 10 });
    expect(tap).toHaveBeenCalledTimes(1);
    fireEvent.click(getByTestId('buy-mine'));
    expect(buy).toHaveBeenCalledTimes(1);
    expect(getByRole('status').textContent).toContain('WP2');
  });

  it('Upgrades lists the three trees and dispatches buyUpgrade with cost from the catalog', () => {
    const { store, getByTestId, getByRole, queryByTestId } = mount();
    const buy = vi.spyOn(store.actions, 'buyUpgrade').mockImplementation(() => undefined);
    fireEvent.click(getByRole('button', { name: 'Upgrades' }));
    expect(getByTestId('upgrade-deeper-shafts').textContent).toContain('5 ◈');
    expect(getByTestId('upgrade-rich-veins').textContent).toContain('Requires Deeper Shafts');
    fireEvent.click(getByRole('button', { name: 'Buy Deeper Shafts' }));
    expect(buy).toHaveBeenCalledWith('deeper-shafts');
    fireEvent.click(getByTestId('tree-packs'));
    expect(getByTestId('upgrade-bulk-discount')).toBeTruthy();
    expect(queryByTestId('upgrade-deeper-shafts')).toBeNull();
    fireEvent.click(getByTestId('tree-refinery'));
    expect(getByTestId('upgrades-empty')).toBeTruthy();
  });

  it('Refine is gated on canRefine and confirms before dispatching', () => {
    const canRefine = signal(false);
    const { store, getByTestId, getByRole, queryByTestId } = mount(FIXTURE, (s) => ({
      ...s,
      derived: { ...s.derived, canRefine },
    }));
    const refine = vi
      .spyOn(store.actions, 'refine')
      .mockImplementation(() => ({ prisms: 1, keys: 1, scoreBefore: 300 }));
    const perk = vi.spyOn(store.actions, 'buyPrismPerk').mockImplementation(() => undefined);
    fireEvent.click(getByRole('button', { name: 'More' }));
    fireEvent.click(getByTestId('more-refine'));
    const open = getByTestId('refine-open') as HTMLButtonElement;
    expect(open.disabled).toBe(true);
    canRefine.value = true;
    expect(queryByTestId('confirm-sheet')).toBeNull();
    fireEvent.click(getByTestId('refine-open'));
    expect(getByTestId('confirm-sheet')).toBeTruthy();
    expect(refine).not.toHaveBeenCalled();
    fireEvent.click(getByTestId('confirm-sheet-confirm'));
    expect(refine).toHaveBeenCalledTimes(1);
    expect(queryByTestId('confirm-sheet')).toBeNull();
    fireEvent.click(getByRole('button', { name: 'Buy Prism Light' }));
    expect(perk).toHaveBeenCalledWith('prism-light');
  });

  it('Settings writes through updateSettings and hard reset needs RESET typed', () => {
    const { store, getByTestId, getByRole } = mount();
    fireEvent.click(getByRole('button', { name: 'More' }));
    fireEvent.click(getByTestId('more-settings'));
    fireEvent.click(getByTestId('setting-muted'));
    expect(store.state.value.settings.audio.muted).toBe(true);
    fireEvent.change(getByTestId('setting-motion'), { target: { value: 'on' } });
    expect(store.state.value.settings.reducedMotion).toBe(true);
    expect(getByTestId('install-panel')).toBeTruthy();

    fireEvent.click(getByTestId('hard-reset-open'));
    const confirm = getByTestId('confirm-sheet-confirm') as HTMLButtonElement;
    expect(confirm.disabled).toBe(true);
    fireEvent.input(getByTestId('hard-reset-input'), { target: { value: 'RESET' } });
    expect(confirm.disabled).toBe(false);
    fireEvent.click(confirm);
    expect(store.state.value.settings.audio.muted).toBe(false);
  });

  it('game loop stops after the stubbed tick throws instead of spamming', () => {
    vi.useFakeTimers();
    try {
      const { store } = mount();
      const tick = vi.spyOn(store.actions, 'tick');
      vi.advanceTimersByTime(1000);
      expect(tick).toHaveBeenCalledTimes(1);
      expect(() => store.actions.tick(0.1)).toThrow(NotImplementedError);
    } finally {
      vi.useRealTimers();
    }
  });
});
