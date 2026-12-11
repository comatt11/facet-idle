import { cleanup, fireEvent, render } from '@testing-library/preact';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { CONTENT } from '@facet/content';
import {
  computeMods,
  createInitialState,
  incomeBreakdown,
  phase2FixtureState,
} from '@facet/engine';
import type { GameState } from '@facet/engine';
import { PowerPanel, powerRows } from './PowerPanel';

const breakdown = (s: GameState) => incomeBreakdown(s, CONTENT, computeMods(s, CONTENT));

describe('PowerPanel', () => {
  afterEach(cleanup);

  it('fresh run: core rows only, no Radiant / Prism Light / Burst', () => {
    const s = createInitialState({ now: 0, seed: 1 });
    s.run.mines = 1;
    const ids = powerRows(breakdown(s), s).map((r) => r.id);
    expect(ids).toEqual(['turrets', 'seam', 'turretUpgrades', 'boosters', 'collection', 'renown']);
  });

  it('late run: every source shows and rows link to their screens', () => {
    const s = phase2FixtureState(CONTENT, { perks: { 'prism-light': 2 } });
    s.run.upgrades = { ...s.run.upgrades, 'rich-veins': 1 };
    const b = breakdown(s);
    const go = vi.fn();
    const { getByTestId } = render(<PowerPanel breakdown={b} state={s} onNavigate={go} />);
    expect(getByTestId('mine-count').textContent).toBe(String(b.turrets));
    expect(getByTestId('power-prismLight').textContent).toContain('x2');
    getByTestId('power-radiant');
    getByTestId('mine-overcharge');
    fireEvent.click(getByTestId('power-collection'));
    fireEvent.click(getByTestId('power-renown'));
    fireEvent.click(getByTestId('power-radiant'));
    expect(go.mock.calls.map((c) => c[0] as unknown)).toEqual([
      { screen: 'collection', segment: 'gems' },
      { screen: 'goals', segment: 'goals' },
      { screen: 'collection', segment: 'workshop' },
    ]);
    // Turrets and Seam are raised right here: not links.
    expect(getByTestId('power-turrets').tagName).toBe('DIV');
  });
});
