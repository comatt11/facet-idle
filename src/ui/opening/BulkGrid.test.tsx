import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, render } from '@testing-library/preact';
import { CONTENT } from '@facet/content';
import type { Rarity } from '@facet/content';
import { fixtureBulkWithFusion } from '@facet/engine';
import { BulkGrid, bulkFusion, planFusions, slamShakePx } from './BulkGrid';
import type { CardView } from './revealMachine';

const gemOf = (id: string) => CONTENT.gems.find((g) => g.id === id)!;

function setup() {
  const bulk = fixtureBulkWithFusion(CONTENT);
  const cards: CardView[] = bulk.results
    .flatMap((r) => r.cards)
    .map((card, i) => ({ card, gem: gemOf(card.gemId), order: i, revealed: true }));
  const slams: { from: Rarity; chain: number }[] = [];
  bulkFusion.value = { ...bulk, resolveGem: gemOf, emit: (p) => slams.push(p) };
  return { bulk, cards, slams };
}

afterEach(() => {
  cleanup();
  bulkFusion.value = null;
  vi.useRealTimers();
});

describe('BulkGrid fusion', () => {
  it('plans one wave per input rarity; a chain fuses into its own slot', () => {
    const { cards } = setup();
    const waves = planFusions(cards, bulkFusion.value)!;
    expect(waves.map((w) => w.map((s) => s.link.from))).toEqual([['common'], ['uncommon']]);
    // Link 2 takes link 1's output first: same target slot, so the chain grows in place.
    expect(waves[1]![0]!.target).toBe(waves[0]![0]!.target);
    expect(slamShakePx(1)).toBe(4);
    expect(slamShakePx(2)).toBe(6);
  });

  it('ignores a feed that is not for these cards', () => {
    const { cards } = setup();
    const other = cards.map((v) => ({ ...v, card: { ...v.card } }));
    expect(planFusions(other, bulkFusion.value)).toBeNull();
  });

  it('animates: slams in order, counts up, leaves husks and the fused gem', async () => {
    vi.useFakeTimers();
    const { cards, slams } = setup();
    const { getByTestId, container } = render(
      <BulkGrid cards={cards} tier="brilliant" reducedMotion={false} speed={1} />,
    );
    expect(container.querySelectorAll('.fuse-slot[data-mode="fusing"]')).toHaveLength(5);
    expect(getByTestId('fusion-counter').dataset.live).toBeUndefined();
    await act(() => {
      vi.advanceTimersByTime(10_000);
    });
    expect(slams).toEqual([
      { from: 'common', chain: 1 },
      { from: 'uncommon', chain: 2 },
    ]);
    expect(getByTestId('fusion-counter').textContent).toContain('×2');
    expect(getByTestId('fusion-counter').textContent).toContain('chain 2');
    expect(container.querySelectorAll('.fuse-slot[data-mode="husk"]')).toHaveLength(4);
    const out = container.querySelectorAll('[data-testid="fusion-output"]');
    expect(out).toHaveLength(1);
    expect(out[0]!.querySelector('.card')!.getAttribute('data-rarity')).toBe('rare');
    expect(container.querySelectorAll('.card')).toHaveLength(cards.length - 4);
  });

  it('reduced motion shows the result at once with one slam', async () => {
    const { cards, slams } = setup();
    const { getByTestId, container } = render(
      <BulkGrid cards={cards} tier="brilliant" reducedMotion speed={1} />,
    );
    await act(() => {});
    expect(slams).toEqual([{ from: 'uncommon', chain: 2 }]);
    expect(getByTestId('fusion-counter').textContent).toContain('×2');
    expect(container.querySelectorAll('[data-testid="fusion-output"]')).toHaveLength(1);
  });

  it('renders a plain grid without a feed', () => {
    const { cards } = setup();
    bulkFusion.value = null;
    const { container, queryByTestId } = render(
      <BulkGrid cards={cards} tier="rough" reducedMotion={false} speed={1} />,
    );
    expect(queryByTestId('fusion-counter')).toBeNull();
    expect(container.querySelectorAll('.card')).toHaveLength(cards.length);
  });
});
