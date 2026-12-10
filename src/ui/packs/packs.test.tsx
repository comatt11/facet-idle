import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render } from '@testing-library/preact';
import { CONTENT } from '@facet/content';
import type { GameState } from '@facet/engine';
import { createInitialState, createStore, fixtureChoice, fixtureSealedQueue } from '@facet/engine';
import { StoreProvider } from '../store-context';
import { CHOICE_OUTRO_MS } from './JewelersChoice';
import { PacksScreen } from './PacksScreen';

const T0 = 1_765_000_000_000;

function mount(patch: (s: GameState) => void) {
  const s = createInitialState({ now: T0, seed: 4 });
  patch(s);
  const store = createStore({ content: CONTENT, initial: s, now: () => T0 });
  const r = render(
    <StoreProvider value={store}>
      <PacksScreen />
    </StoreProvider>,
  );
  return { store, ...r };
}

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe('queue conveyor', () => {
  it('shows the next 8 packs with their seals and counts the rest', () => {
    const { getAllByTestId, getByTestId } = mount((s) => (s.packQueue = fixtureSealedQueue()));
    const packs = getAllByTestId('conveyor-pack');
    expect(packs).toHaveLength(8);
    expect(packs[0]!.dataset.seal).toBe('heavy');
    expect(packs[4]!.dataset.seal).toBe('prismatic');
    expect(getByTestId('conveyor').textContent).toContain('+3');
    expect(getByTestId('queue-next-seal').textContent).toContain('Heavy');
  });

  it('tapping a queued pack opens that pack next', () => {
    vi.useFakeTimers();
    const { getAllByTestId, getByTestId, store } = mount(
      (s) => (s.packQueue = fixtureSealedQueue()),
    );
    fireEvent.click(getAllByTestId('conveyor-pack')[4]!);
    // The overlay shows the picked (Prismatic) pack on stage.
    expect(getByTestId('pack').dataset.seal).toBe('prismatic');
    const seen: string[] = [];
    store.events.on('pack.opened', (r) => seen.push(`${r.tier}:${r.seal ?? '-'}`));
    fireEvent.keyDown(window, { key: 'Enter' });
    expect(seen).toEqual(['brilliant:prismatic']);
    expect(getByTestId('opening').dataset.phase).toBe('seal');
    // After that open, the next one is the head again.
    fireEvent.click(getByTestId('skip'));
    fireEvent.keyDown(window, { key: 'Enter' });
    expect(seen[1]).toBe('brilliant:heavy');
  });
});

describe("Jeweler's Choice", () => {
  it('pick one of three: keeps it, pays Shards, then closes when no offer is left', async () => {
    vi.useFakeTimers();
    const offer = fixtureChoice(CONTENT);
    const { getByTestId, getAllByTestId, queryByTestId, store } = mount((s) => {
      s.choices = [offer];
    });
    fireEvent.click(getByTestId('choice-ready'));
    const cards = getAllByTestId('choice-card');
    expect(cards).toHaveLength(3);
    expect((getByTestId('choice-keep') as HTMLButtonElement).disabled).toBe(true);
    fireEvent.click(cards[2]!);
    fireEvent.click(getByTestId('choice-keep'));
    const st = store.state.value;
    expect(st.choices).toHaveLength(0);
    expect(st.collection[offer.gems[2]!]).toBeDefined();
    expect(st.collection[offer.gems[0]!]).toBeUndefined();
    expect(getAllByTestId('choice-card')[2]!.dataset.fate).toBe('kept');
    expect(getAllByTestId('choice-card')[0]!.dataset.fate).toBe('passed');
    await act(() => {
      vi.advanceTimersByTime(CHOICE_OUTRO_MS + 50);
    });
    expect(queryByTestId('choice')).toBeNull();
    expect(queryByTestId('choice-ready')).toBeNull();
  });
});
