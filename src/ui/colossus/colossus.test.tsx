import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render } from '@testing-library/preact';
import { CONTENT } from '@facet/content';
import { createStore, phase2FixtureState } from '@facet/engine';
import type { ColossusView, GameState } from '@facet/engine';
import { StoreProvider } from '../store-context';
import { Colossus, colossusLabParams } from './Colossus';
import { ColossusBar } from './ColossusBar';
import { ColossusKill } from './ColossusKill';
import { colossusLook, formatLong } from './look';

afterEach(cleanup);

const look = colossusLook(CONTENT, 'umbra');
const up: ColossusView = {
  active: true,
  family: 'umbra',
  number: 2,
  hpFraction: 0.62,
  crackStage: 3,
  damagePerSecond: 1000,
  nextAt: null,
};

describe('ColossusBar', () => {
  it('shows name, HP meter, crack lines and ETA while up', () => {
    const r = render(<ColossusBar view={up} hp={6.2e6} maxHp={1e7} now={0} look={look} still />);
    expect(r.getByText('Umbra Colossus')).toBeTruthy();
    expect(r.getByTestId('colossus-hp').getAttribute('aria-valuenow')).toBe('62');
    expect(r.container.querySelectorAll('.colossus__crack-lit')).toHaveLength(3);
    expect(r.getByTestId('colossus-eta').textContent).toBe('falls in ~1h 43m');
  });

  it('counts down to the next arrival when down, and hides before the first', () => {
    const down = { ...up, active: false, family: null, nextAt: 3 * 86400_000 + 7200_000 };
    const r = render(<ColossusBar view={down} hp={0} maxHp={0} now={0} look={look} still />);
    expect(r.getByTestId('colossus-next').textContent).toBe('Arrives in 3d 2h');
    const none = { ...down, nextAt: null, number: 0 };
    const r2 = render(<ColossusBar view={none} hp={0} maxHp={0} now={0} look={look} still />);
    expect(r2.container.textContent).toBe('');
  });
});

describe('ColossusKill', () => {
  it('reduced motion goes straight to the card; Collect closes', () => {
    const onClose = vi.fn();
    const r = render(
      <ColossusKill look={look} number={1} packs={1} still haptics={false} onClose={onClose} />,
    );
    expect(r.getByTestId('colossus-kill').dataset.phase).toBe('card');
    expect(r.getByText('Umbra Colossus felled')).toBeTruthy();
    fireEvent.click(r.getByTestId('colossus-kill-close'));
    expect(onClose).toHaveBeenCalled();
  });

  it('charges, bursts, then shows the card', () => {
    vi.useFakeTimers();
    const r = render(
      <ColossusKill
        look={look}
        number={1}
        packs={1}
        still={false}
        haptics={false}
        onClose={() => {}}
      />,
    );
    const el = r.getByTestId('colossus-kill');
    expect(el.dataset.phase).toBe('charge');
    void act(() => void vi.advanceTimersByTime(1400));
    expect(el.dataset.phase).toBe('burst');
    void act(() => void vi.advanceTimersByTime(600));
    expect(el.dataset.phase).toBe('card');
    vi.useRealTimers();
  });
});

describe('Colossus mount', () => {
  it('plays the kill moment on colossus.defeat from the store', () => {
    const s: GameState = phase2FixtureState(CONTENT, { colossus: { hpFraction: 1e-12 } });
    s.settings = { ...s.settings, reducedMotion: true };
    const store = createStore({ content: CONTENT, initial: s });
    const r = render(
      <StoreProvider value={store}>
        <Colossus />
      </StoreProvider>,
    );
    expect(r.getByTestId('colossus').dataset.state).toBe('up');
    void act(() => store.actions.tick(1));
    expect(r.getByTestId('colossus-kill')).toBeTruthy();
    expect(r.getByTestId('colossus').dataset.state).toBe('down');
  });
});

describe('helpers', () => {
  it('formatLong and lab params', () => {
    expect(formatLong(90061)).toBe('1d 1h');
    expect(formatLong(Infinity)).toBe('∞');
    expect(formatLong(35_636_337 * 86400)).toBe('97,633y');
    expect(colossusLabParams('?debug&lab=colossus&family=ember&drain=8')).toMatchObject({
      family: 'ember',
      drainS: 8,
      hp: 0.62,
      down: false,
    });
    expect(colossusLabParams('?lab=colossus')).toBeNull();
  });
});
