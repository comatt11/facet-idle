import { cleanup, render } from '@testing-library/preact';
import { afterEach, describe, expect, it } from 'vitest';
import { CONTENT } from '@facet/content';
import { createStore, turretFixtureState } from '@facet/engine';
import { MIN_SHOT_S, Turrets, shotPeriodS } from './Turrets';
import { DEFAULT_LOOK, lookFromBattery } from './look';
import { labLook, turretLabParams } from './TurretLab';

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

  it('draws the engine rate unclamped: bursts above 3.3/s, thicker bolts past the cap', () => {
    const a = render(<Turrets count={2} fireRateLevel={0} shotsPerS={2} still />);
    expect(Number(a.getByTestId('turrets').dataset.period)).toBeCloseTo(0.5, 2);
    a.unmount();
    const b = render(<Turrets count={2} fireRateLevel={0} shotsPerS={10} still />);
    const d = b.getByTestId('turrets').dataset;
    expect(d.burst).toBe('3');
    expect(Number(d.drawnRate)).toBeCloseTo(10, 1);
    b.unmount();
    const c = render(<Turrets count={2} fireRateLevel={0} shotsPerS={100} still />);
    const e = c.getByTestId('turrets').dataset;
    expect(Number(e.period)).toBeCloseTo(MIN_SHOT_S, 2);
    expect(e.burst).toBe('4');
    expect(Number(e.thick)).toBeGreaterThan(2);
  });
});

describe('turret lab and BatteryLook', () => {
  it('needs ?debug&lab=turrets and reads every parameter', () => {
    expect(turretLabParams('?lab=turrets')).toBeNull();
    expect(turretLabParams('?debug&lab=mine')).toBeNull();
    const p = turretLabParams(
      '?debug&lab=turrets&turrets=60&rank=6&rate=10&twin=1&crit=0.3&sockets=ember,storm,nope,lumen&volley=charge',
    )!;
    expect(p).toMatchObject({
      turrets: 60,
      rank: 6,
      rate: 10,
      twin: true,
      crit: 0.3,
      sockets: ['ember', 'storm', 'lumen'],
      volley: 'charging',
    });
    const look = labLook(p, CONTENT);
    expect(look.barrel).toBe('twin');
    expect(look.boltColors).toHaveLength(3);
    expect(look.heat).toBeGreaterThan(0);
  });

  it('builds the look from Derived.battery; the default look is today’s battery', () => {
    const store = createStore({
      content: CONTENT,
      initial: turretFixtureState(CONTENT, { preset: 'maxed' }),
      now: () => 0,
    });
    const look = lookFromBattery(store.derived.battery.value);
    expect(look).toMatchObject({ rank: 16, barrel: 'twin', critTier: 3, volley: 'ready' });
    expect(look.boltColors).toHaveLength(3);
    expect(DEFAULT_LOOK).toMatchObject({
      rank: 0,
      barrel: 'single',
      boltColors: [],
      volley: 'none',
    });
  });

  it('accepts a look prop without changing the layout', () => {
    const { getByTestId } = render(
      <Turrets count={30} fireRateLevel={0} still look={{ ...DEFAULT_LOOK, rank: 6 }} />,
    );
    expect(getByTestId('turrets').dataset.drawn).toBe('30');
  });
});
