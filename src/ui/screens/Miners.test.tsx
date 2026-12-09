import { cleanup, render } from '@testing-library/preact';
import { afterEach, describe, expect, it } from 'vitest';
import { MAX_VISIBLE_MINERS, Miners, minerSlot, minerTiming } from './Miners';

describe('Miners', () => {
  afterEach(cleanup);

  it('draws one miner per owned miner up to the cap, then a ×N badge', () => {
    const { container, queryByTestId, rerender } = render(<Miners count={3} still={false} />);
    expect(container.querySelectorAll('.miner')).toHaveLength(3);
    expect(queryByTestId('miners-badge')).toBeNull();

    rerender(<Miners count={40} still={false} />);
    expect(container.querySelectorAll('.miner')).toHaveLength(MAX_VISIBLE_MINERS);
    expect(queryByTestId('miners-badge')?.textContent).toBe('×40');
  });

  it('draws nothing for zero miners and a still crew under reduced motion', () => {
    expect(render(<Miners count={0} still={false} />).container.innerHTML).toBe('');
    const { getByTestId } = render(<Miners count={2} still />);
    expect(getByTestId('miners').classList.contains('miners--still')).toBe(true);
  });

  it('fills both sides of the gem and staggers the swings', () => {
    const slots = Array.from({ length: MAX_VISIBLE_MINERS }, (_, i) => minerSlot(i));
    expect(slots.filter((s) => s.flip)).toHaveLength(MAX_VISIBLE_MINERS / 2);
    expect(new Set(slots.map((s) => `${s.left},${s.top}`)).size).toBe(MAX_VISIBLE_MINERS);
    const phases = Array.from({ length: MAX_VISIBLE_MINERS }, (_, i) => minerTiming(i).delayS);
    expect(new Set(phases).size).toBeGreaterThan(MAX_VISIBLE_MINERS / 2);
  });
});
