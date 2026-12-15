import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, waitFor } from '@testing-library/preact';

afterEach(cleanup);
import { assertValidContent } from '@facet/content';
import { createStore } from '@facet/engine';
import { StoreProvider } from '../store-context';
import { CollectionScreen, CollectionView } from './CollectionScreen';
import { allSetProgress, collectionScore, gemIncomeBonus, gemScore } from './collection-math';
import {
  FIXTURE_CONTENT,
  emptyCollectionState,
  fullCollectionState,
  partialCollectionState,
} from './fixtures';

describe('fixtures', () => {
  it('fixture catalog passes content validation with 132 gems', () => {
    expect(() => assertValidContent(FIXTURE_CONTENT)).not.toThrow();
    expect(FIXTURE_CONTENT.gems).toHaveLength(132);
    expect(FIXTURE_CONTENT.gems.filter((g) => g.family === null)).toHaveLength(12);
  });
});

describe('collection maths', () => {
  it('scores a full 0-star collection with the design weights', () => {
    // 6 families x (6*1 + 5*2 + 4*5 + 3*12 + 30 + 75) + 12 relics x 75
    const zeroStars = Object.fromEntries(
      FIXTURE_CONTENT.gems.map((g) => [
        g.id,
        { stars: 0, overflow: 0, firstFound: 0, seen: true, radiant: false },
      ]),
    );
    expect(collectionScore(FIXTURE_CONTENT, zeroStars)).toBe(6 * 177 + 12 * 75);
    expect(collectionScore(FIXTURE_CONTENT, {})).toBe(0);
  });
  it('stars add 20% each to bonus and score', () => {
    const leg = FIXTURE_CONTENT.gems.find((g) => g.rarity === 'legendary')!;
    expect(gemIncomeBonus(leg, 0)).toBeCloseTo(0.3);
    expect(gemIncomeBonus(leg, 5)).toBeCloseTo(0.6);
  });
  it('Radiant counts as a 6th star for score', () => {
    const leg = FIXTURE_CONTENT.gems.find((g) => g.rarity === 'legendary')!;
    expect(gemScore(leg, 5, true) / gemScore(leg, 5)).toBeCloseTo(2.2 / 2);
    const entry = { stars: 5, overflow: 0, firstFound: 0, seen: true, radiant: true };
    expect(collectionScore(FIXTURE_CONTENT, { [leg.id]: entry })).toBeCloseTo(
      gemScore(leg, 5, true),
    );
  });
  it('set progress covers every condition kind', () => {
    const full = allSetProgress(FIXTURE_CONTENT, fullCollectionState().collection);
    expect(full).toHaveLength(20);
    expect(full.every((s) => s.complete)).toBe(true);
    const museum = full.find((s) => s.set.id === 'museum')!;
    expect(museum.total).toBe(120);
    const rainbow = full.find((s) => s.set.id === 'rainbow')!;
    expect(rainbow.total).toBe(6);
    const empty = allSetProgress(FIXTURE_CONTENT, {});
    expect(empty.every((s) => !s.complete && s.owned === 0)).toBe(true);
  });
});

/** Families mount one per frame after the first two: wait until every one is in. */
async function settled<T extends { container: Element }>(r: T): Promise<T> {
  await waitFor(() => expect(r.container.querySelector('.family--pending')).toBeNull());
  return r;
}

function mount(state = emptyCollectionState()) {
  const store = createStore({ content: FIXTURE_CONTENT, initial: state, now: () => 0 });
  return settled(
    render(
      <StoreProvider value={store}>
        <CollectionScreen />
      </StoreProvider>,
    ),
  );
}

describe('CollectionScreen', () => {
  it('renders an empty collection: 132 silhouettes, score 0, no NEW badges', async () => {
    const { container, getByTestId, queryByTestId } = await mount(emptyCollectionState());
    expect(container.querySelectorAll('.gem-card--unowned')).toHaveLength(132);
    expect(container.querySelectorAll('.gem-card--owned')).toHaveLength(0);
    expect(getByTestId('collection-score').textContent).toContain('0/132');
    expect(queryByTestId('new-count')).toBeNull();
    expect(container.querySelectorAll('.gem-card__new')).toHaveLength(0);
    expect(container.querySelectorAll('.set-row[data-complete="true"]')).toHaveLength(0);
  });

  it('renders a full collection: 132 owned cards, stars, NEW badges, all sets complete', async () => {
    const { container, getByTestId } = await mount(fullCollectionState());
    expect(container.querySelectorAll('.gem-card--owned')).toHaveLength(132);
    expect(container.querySelectorAll('.gem-card--unowned')).toHaveLength(0);
    expect(container.querySelectorAll('.gem-card__new').length).toBe(44);
    expect(container.querySelectorAll('.stars__star--on').length).toBeGreaterThan(0);
    expect(getByTestId('collection-score').textContent).toContain('132/132');
    expect(getByTestId('new-count').textContent).toBe('44 new');
    expect(container.querySelectorAll('.set-row[data-complete="true"]')).toHaveLength(20);
    expect(container.querySelectorAll('.family--complete')).toHaveLength(6);
  });

  it('renders a partial collection with mixed rows and one family section near complete', async () => {
    const { container } = await mount(partialCollectionState());
    const owned = container.querySelectorAll('.gem-card--owned').length;
    expect(owned).toBeGreaterThan(20);
    expect(owned).toBeLessThan(132);
    expect(
      container.querySelector('[data-set-id="ember-commons"]')?.getAttribute('data-complete'),
    ).toBe('true');
    expect(
      container.querySelector('[data-set-id="ember-complete"]')?.getAttribute('data-complete'),
    ).toBe('false');
  });

  it('family headers show mastery as lode damage in that family layer', async () => {
    const empty = await settled(
      render(<CollectionView content={FIXTURE_CONTENT} collection={{}} />),
    );
    expect(empty.getByTestId('mastery-ember').textContent).toContain('Mastery 0% · +0% damage');
    cleanup();
    // Every gem at 5 stars, none Radiant: 6 of 7 points each.
    const full = Object.fromEntries(
      FIXTURE_CONTENT.gems.map((g) => [
        g.id,
        { stars: 5, overflow: 0, firstFound: 0, seen: true, radiant: false },
      ]),
    );
    const { getByTestId } = await settled(
      render(<CollectionView content={FIXTURE_CONTENT} collection={full} />),
    );
    expect(getByTestId('mastery-tide').textContent).toContain(
      'Mastery 86% · +171% damage in Tide layers',
    );
  });
  it('tapping an owned card opens the detail sheet and clears its NEW badge', () => {
    const onSeen = vi.fn();
    const state = fullCollectionState();
    const { container, getByTestId, queryByTestId } = render(
      <CollectionView content={FIXTURE_CONTENT} collection={state.collection} onSeen={onSeen} />,
    );
    const card = container.querySelector<HTMLButtonElement>('.gem-card--owned .gem-card__new')!
      .parentElement as HTMLButtonElement;
    const id = card.dataset.gemId!;
    fireEvent.click(card);
    const sheet = getByTestId('gem-sheet');
    expect(sheet.textContent).toContain('Income bonus');
    expect(sheet.textContent).toContain('First found');
    expect(onSeen).toHaveBeenCalledWith(id);
    expect(container.querySelector(`[data-gem-id="${id}"] .gem-card__new`)).toBeNull();
    fireEvent.click(sheet); // backdrop
    expect(queryByTestId('gem-sheet')).toBeNull();
  });

  it('tapping a silhouette shows an undiscovered sheet with craft cost', () => {
    const { container, getByTestId } = render(
      <CollectionView content={FIXTURE_CONTENT} collection={{}} />,
    );
    fireEvent.click(container.querySelector('.gem-card--unowned')!);
    const sheet = getByTestId('gem-sheet');
    expect(sheet.textContent).toContain('Undiscovered');
    expect(sheet.textContent).toContain('Craft cost');
    fireEvent.click(sheet.querySelector('.sheet__close')!);
  });

  it('survives a stubbed markSeen (WP0 store throws NotImplementedError)', async () => {
    const { container } = await mount(fullCollectionState());
    expect(() => fireEvent.click(container.querySelector('.gem-card--owned')!)).not.toThrow();
  });
});
