import { cleanup, render } from '@testing-library/preact';
import { afterEach, describe, expect, it } from 'vitest';
import {
  MAX_VISIBLE_TURRETS,
  MIN_SHOT_S,
  Turrets,
  shotPeriodS,
  turretDelayS,
  turretSlot,
} from './Turrets';

describe('Turrets', () => {
  afterEach(cleanup);

  it('draws one turret per owned turret up to the cap, then a ×N badge', () => {
    const { container, queryByTestId, rerender } = render(
      <Turrets count={3} fireRateLevel={0} still={false} />,
    );
    expect(container.querySelectorAll('.turret')).toHaveLength(3);
    expect(queryByTestId('turrets-badge')).toBeNull();

    rerender(<Turrets count={40} fireRateLevel={0} still={false} />);
    expect(container.querySelectorAll('.turret')).toHaveLength(MAX_VISIBLE_TURRETS);
    expect(queryByTestId('turrets-badge')?.textContent).toBe('×40');
  });

  it('draws nothing for zero turrets and a still battery under reduced motion', () => {
    expect(render(<Turrets count={0} fireRateLevel={0} still={false} />).container.innerHTML).toBe(
      '',
    );
    const { getByTestId } = render(<Turrets count={2} fireRateLevel={0} still />);
    expect(getByTestId('turrets').classList.contains('turrets--still')).toBe(true);
  });

  it('fires faster with Rapid Fire levels, down to a floor', () => {
    expect(shotPeriodS(5)).toBeLessThan(shotPeriodS(0));
    expect(shotPeriodS(1000)).toBe(MIN_SHOT_S);
    const { getByTestId } = render(<Turrets count={1} fireRateLevel={10} still={false} />);
    expect(Number(getByTestId('turrets').dataset.period)).toBeCloseTo(shotPeriodS(10), 2);
  });

  it('rings the gem, aims every turret at its centre and staggers the shots', () => {
    const slots = Array.from({ length: MAX_VISIBLE_TURRETS }, (_, i) => turretSlot(i));
    expect(new Set(slots.map((s) => `${s.left},${s.top}`)).size).toBe(MAX_VISIBLE_TURRETS);
    expect(slots.filter((s) => s.left > 0).length).toBe(MAX_VISIBLE_TURRETS / 2);
    for (const s of slots) expect(s.hit).toBeGreaterThan(s.muzzle);
    // A turret left of the gem aims right (about 0deg), one right of it aims left.
    expect(Math.abs(slots[0]!.aim)).toBeLessThan(30);
    expect(Math.abs(slots[1]!.aim)).toBeGreaterThan(150);
    const phases = slots.map((_, i) => turretDelayS(i, 1.4));
    expect(new Set(phases).size).toBeGreaterThan(MAX_VISIBLE_TURRETS / 2);
  });
});
