import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { cleanup, fireEvent, render } from '@testing-library/preact';
import { CONTENT } from '@facet/content';
import type { GameState } from '@facet/engine';
import { createInitialState, createStore } from '@facet/engine';
import { deserialize } from '@facet/persistence';
import saveV1 from '../../persistence/fixtures/save-v1.json';
import { CollectionScreen } from '../collection';
import { setFxReducedMotion } from '../fx';
import { StoreProvider } from '../store-context';
import { WorkshopScreen } from './WorkshopScreen';

const T0 = 1_765_000_000_000;
const family = CONTENT.gems.filter((g) => g.family !== null);
const common = family.find((g) => g.rarity === 'common')!;
const rare = family.find((g) => g.rarity === 'rare')!;
const missing = family.find((g) => g.rarity === 'uncommon')!;

const entry = (stars: number, overflow: number, radiant = false) => ({
  stars,
  overflow,
  firstFound: T0,
  seen: true,
  radiant,
});

function setup(patch: (s: GameState) => void, ui: 'workshop' | 'collection' = 'workshop') {
  const s = createInitialState({ now: T0, seed: 3 });
  patch(s);
  const store = createStore({ content: CONTENT, initial: s, now: () => T0 });
  const view = render(
    <StoreProvider value={store}>
      {ui === 'workshop' ? <WorkshopScreen /> : <CollectionScreen />}
    </StoreProvider>,
  );
  return { store, ...view };
}

beforeEach(() => setFxReducedMotion(true));
afterEach(() => {
  cleanup();
  setFxReducedMotion(false);
});

describe('Workshop screen', () => {
  it('lists Radiant-ready gems first and makes one Radiant', () => {
    const { store, getAllByTestId, getByTestId } = setup((s) => {
      s.collection[common.id] = entry(5, 12);
      s.collection[rare.id] = entry(5, 2);
    });
    const rows = getByTestId('workshop-radiant').querySelectorAll('.workshop__row');
    expect(rows[0]!.getAttribute('data-testid')).toBe(`radiant-row-${common.id}`);
    expect(rows[1]!.textContent).toContain('2/6');
    fireEvent.click(getAllByTestId('workshop-radiant-btn')[0]!);
    expect(store.state.value.collection[common.id]).toMatchObject({ radiant: true, overflow: 2 });
    expect(getByTestId('radiant-count').textContent).toBe(`1/${family.length}`);
    // The row stays put for the moment, now Radiant.
    expect(getByTestId(`radiant-row-${common.id}`).querySelector('.gem--radiant')).not.toBeNull();
    expect(getByTestId('workshop-radiant-made')).toBeTruthy();
  });

  it('crafts a missing gem from its silhouette once the bench is owned', () => {
    const { store, getByTestId, queryByTestId } = setup((s) => {
      s.run.upgrades['crafting-bench'] = 1;
      s.currencies.shards = 1e6;
    });
    expect(queryByTestId('workshop-craft-locked')).toBeNull();
    fireEvent.click(getByTestId(`craft-tile-${missing.id}`));
    fireEvent.click(getByTestId('craft-btn'));
    expect(store.state.value.collection[missing.id]).toBeDefined();
    expect(queryByTestId(`craft-tile-${missing.id}`)).toBeNull();
    expect(getByTestId('gem-sheet').textContent).toContain(missing.name);
  });

  it('shows the bench lock and lets you pin a wishlist gem', () => {
    const { store, getByTestId } = setup(() => {});
    expect(getByTestId('workshop-craft-locked')).toBeTruthy();
    fireEvent.click(getByTestId(`craft-tile-${missing.id}`));
    expect(getByTestId('craft-locked')).toBeTruthy();
    fireEvent.click(getByTestId('wishlist-btn'));
    expect(store.state.value.wishlist).toBe(missing.id);
    expect(getByTestId('workshop-wishlist').textContent).toContain(missing.name);
  });
});

describe('Collection gem sheet', () => {
  it('marks Radiant-ready gems and makes them Radiant from the sheet', () => {
    const { store, container, getByTestId } = setup(
      (s) => (s.collection[common.id] = entry(5, 10)),
      'collection',
    );
    const card = container.querySelector(`[data-gem-id="${common.id}"]`)!;
    expect(card.getAttribute('data-radiant')).toBe('ready');
    fireEvent.click(card);
    expect(getByTestId('radiant-charge').getAttribute('data-status')).toBe('ready');
    fireEvent.click(getByTestId('radiant-btn'));
    expect(store.state.value.collection[common.id]?.radiant).toBe(true);
    expect(getByTestId('radiant-pill')).toBeTruthy();
    expect(card.getAttribute('data-radiant')).toBe('radiant');
  });

  it('shows charge progress below the cost and the 5-star requirement below 5 stars', () => {
    const { container, getByTestId } = setup((s) => {
      s.collection[common.id] = entry(5, 3);
      s.collection[rare.id] = entry(2, 0);
    }, 'collection');
    fireEvent.click(container.querySelector(`[data-gem-id="${common.id}"]`)!);
    expect(getByTestId('radiant-charge').textContent).toContain('3/10');
    expect((getByTestId('radiant-btn') as HTMLButtonElement).disabled).toBe(true);
    fireEvent.click(container.querySelector('.sheet__close')!);
    fireEvent.click(container.querySelector(`[data-gem-id="${rare.id}"]`)!);
    expect(getByTestId('radiant-locked').textContent).toContain('2/5');
  });
});

describe('v1 save', () => {
  it('credits duplicates already found as Radiant charge', () => {
    const loaded = deserialize(JSON.stringify(saveV1));
    if (!loaded.ok) throw new Error('v1 fixture did not load');
    const charged = Object.entries(loaded.state.collection).filter(
      ([, e]) => e.stars === 5 && e.overflow > 0,
    );
    expect(charged.length).toBeGreaterThan(0);
    const { getByTestId } = setup((s) => Object.assign(s, loaded.state));
    const [id, e] = charged[0]!;
    expect(getByTestId(`radiant-row-${id}`).textContent).toContain(`${e.overflow}/`);
  });
});
