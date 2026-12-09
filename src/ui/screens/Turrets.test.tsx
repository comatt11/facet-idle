import { cleanup, render } from '@testing-library/preact';
import { afterEach, describe, expect, it } from 'vitest';
import { Turrets, shotPeriodS } from './Turrets';

describe('Turrets', () => {
  afterEach(cleanup);

  it('lays out every owned turret: no cap, no badge', () => {
    const { getByTestId, queryByText } = render(
      <Turrets count={250} fireRateLevel={0} still={false} />,
    );
    const root = getByTestId('turrets');
    expect(root.dataset.count).toBe('250');
    expect(root.dataset.drawn).toBe('250');
    expect(queryByText(/×/)).toBeNull();
  });

  it('renders nothing for zero turrets and a still battery under reduced motion', () => {
    expect(render(<Turrets count={0} fireRateLevel={0} still={false} />).container.innerHTML).toBe(
      '',
    );
    const { getByTestId } = render(<Turrets count={2} fireRateLevel={3} still />);
    expect(getByTestId('turrets').classList.contains('turrets--still')).toBe(true);
    expect(Number(getByTestId('turrets').dataset.period)).toBeCloseTo(shotPeriodS(3), 2);
  });
});
