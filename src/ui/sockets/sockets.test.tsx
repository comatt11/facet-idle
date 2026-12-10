import { cleanup, fireEvent, render } from '@testing-library/preact';
import { afterEach, describe, expect, it } from 'vitest';
import { CONTENT, FOCUS_SOCKET_COUNT } from '@facet/content';
import { createStore, turretFixtureState } from '@facet/engine';
import { StoreProvider } from '../store-context';
import { SocketStrip } from './SocketStrip';
import {
  createMockSockets,
  effectText,
  eligibleGems,
  formatPoints,
  socketLabParams,
  type SocketSetEvent,
} from './source';

const gemOf = (id: string | null) => CONTENT.gems.find((g) => g.id === id);

describe('eligibleGems', () => {
  it('lists only owned family gems whose family is not in another socket', () => {
    const s = turretFixtureState(CONTENT, { preset: 'mid', collectionUpTo: 'legendary' });
    const list = eligibleGems(s, CONTENT, 1);
    const taken = gemOf(s.sockets.gems[0]!)!.family;
    expect(list.taken).toEqual([{ family: taken, slot: 0 }]);
    const ids = list.families.flatMap((f) => f.gems.map((g) => g.gem.id));
    expect(ids.length).toBeGreaterThan(10);
    for (const id of ids) {
      const g = gemOf(id)!;
      expect(g.family).not.toBeNull();
      expect(g.family).not.toBe(taken);
      expect(s.collection[id]).toBeDefined();
    }
    // The socketed gem's own family comes first, with that gem marked.
    const own = gemOf(s.sockets.gems[1]!)!;
    expect(list.families[0]!.family).toBe(own.family);
    expect(list.families[0]!.gems.find((g) => g.current)?.gem.id).toBe(own.id);
    // Best points first.
    for (const f of list.families)
      for (let i = 1; i < f.gems.length; i++)
        expect(f.gems[i - 1]!.points).toBeGreaterThanOrEqual(f.gems[i]!.points);
  });

  it('nothing owned: no families', () => {
    const s = turretFixtureState(CONTENT, { preset: 'early', sockets: [] });
    s.collection = {};
    expect(eligibleGems(s, CONTENT, 0).families).toEqual([]);
  });
});

describe('copy', () => {
  it('effect text and points', () => {
    expect(effectText({ kind: 'tapDamage', perPoint: 0.1 }, 3.6)).toBe('+36% tap damage');
    expect(effectText({ kind: 'bossTime', perPoint: 0.5 }, 3.6)).toBe('+1.8 s boss timer');
    expect(effectText({ kind: 'geodeWeight', perPoint: 0.001 }, 4)).toBe('+0.4 Geode weight');
    expect(effectText({ kind: 'critDamage', perPoint: 0.03 }, 1)).toBe('+3% crit damage');
    expect(formatPoints(3.6000000001)).toBe('3.6');
    expect(formatPoints(18)).toBe('18');
  });
});

describe('lab mock', () => {
  it('parses lab params', () => {
    expect(socketLabParams('?lab=sockets')).toBeNull();
    const p = socketLabParams('?debug&lab=sockets&preset=early&sockets=none&open=1&depth=12')!;
    expect(p).toMatchObject({ preset: 'early', sockets: [], open: 1, depth: 12 });
  });

  it('sets, swaps, refuses a second gem of a family, and pays the first-family pack once', () => {
    const m = createMockSockets(
      CONTENT,
      socketLabParams('?debug&lab=sockets&sockets=none&open=2')!,
    );
    const events: SocketSetEvent[] = [];
    m.onSet((e) => events.push(e));
    const tide = CONTENT.gems.filter((g) => g.family === 'tide' && m.state.peek().collection[g.id]);
    const ember = CONTENT.gems.find(
      (g) => g.family === 'ember' && m.state.peek().collection[g.id],
    )!;
    expect(m.set(0, tide[0]!.id)).toBe(true);
    expect(events.at(-1)!.reward).toHaveLength(1);
    expect(m.set(0, tide[1]!.id)).toBe(true); // swap
    expect(events.at(-1)!.reward).toHaveLength(0);
    expect(m.sockets.peek()[0]!.gemId).toBe(tide[1]!.id);
    expect(m.set(1, tide[0]!.id)).toBe(false); // same family elsewhere
    expect(m.set(2, ember.id)).toBe(false); // locked
    m.openNext();
    expect(m.set(2, ember.id)).toBe(true);
    expect(m.sockets.peek().filter((v) => v.gemId)).toHaveLength(2);
    expect(m.set(0, null)).toBe(true);
    expect(m.sockets.peek()[0]!.gemId).toBeNull();
  });
});

describe('SocketStrip', () => {
  afterEach(cleanup);

  it('renders filled, empty and locked sockets from Derived.battery.sockets', () => {
    const s = turretFixtureState(CONTENT, { preset: 'mid', socketsOpen: 2 });
    s.sockets.gems[1] = null;
    s.records = { ...s.records, bestDepth: 61 };
    const store = createStore({ content: CONTENT, initial: s, now: () => 0 });
    const r = render(
      <StoreProvider value={store}>
        <SocketStrip />
      </StoreProvider>,
    );
    const slot = (i: number) => r.getByTestId(`socket-slot-${i}`);
    expect(slot(0).dataset.state).toBe('filled');
    expect(slot(0).textContent).toContain('Scorch');
    expect(slot(1).dataset.state).toBe('empty');
    expect(slot(2).dataset.state).toBe('locked');
    expect(slot(2).textContent).toContain('Reach depth 100');
    expect(slot(2).textContent).toContain('61/100');
    expect(r.getAllByRole('button').length).toBeGreaterThanOrEqual(FOCUS_SOCKET_COUNT);
    // The picker lists no Ember gem for socket 2 (Ember is in socket 1).
    fireEvent.click(slot(1));
    expect(r.getByTestId('socket-picker')).toBeTruthy();
    expect(r.queryByTestId('socket-fam-ember')).toBeNull();
    expect(r.getByTestId('socket-fam-storm')).toBeTruthy();
  });
});
