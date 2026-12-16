import { cleanup, fireEvent, render } from '@testing-library/preact';
import { afterEach, describe, expect, it } from 'vitest';
import { CONTENT } from '@facet/content';
import { createInitialState, createStore, turretFixtureState } from '@facet/engine';
import type { GameState } from '@facet/engine';
import { StoreProvider } from '../store-context';
import { BatteryEntry } from './BatteryEntry';
import {
  BatteryPreview,
  kickPreview,
  previewKick,
  visibleFire,
  VISIBLE_CAP,
} from './BatteryPreview';
import { chainProduct } from './BatterySheet';
import { formatPct, formatRate, nodeValues, withLevel } from './node-values';
import { noteTurretUpgrade, pendingWave, takeWave, turretGlow, waveFront } from './upgrade-wave';

const TURRET_NODES = CONTENT.upgrades.filter((u) => u.tree === 'mining');

function storeWith(levels: Record<string, number>, mutate?: (s: GameState) => void) {
  const s = createInitialState({ seed: 3 });
  s.run.mines = 6;
  s.run.upgrades = { ...levels };
  mutate?.(s);
  return createStore({ content: CONTENT, initial: s });
}

describe('nodeValues: now and next come from the engine', () => {
  it('covers every Turrets node', () => {
    expect(TURRET_NODES).toHaveLength(12);
    const s = storeWith({}).state.value;
    for (const n of TURRET_NODES) expect(nodeValues(n, s, CONTENT)).not.toBeNull();
    const pack = CONTENT.upgrades.find((u) => u.tree === 'packs')!;
    expect(nodeValues(pack, s, CONTENT)).toBeNull();
  });

  it('now matches Derived.turretFire; next matches it after the purchase', () => {
    const levels = {
      'deeper-shafts': 3,
      overclock: 2,
      'crit-cores': 2,
      'hot-bolts': 1,
      'second-mine': 1,
    };
    for (const node of TURRET_NODES) {
      const store = storeWith(levels);
      const s = store.state.value;
      const v = nodeValues(node, s, CONTENT)!;
      const fire = store.derived.turretFire.value;
      const level = s.run.upgrades[node.id] ?? 0;
      const after = createStore({ content: CONTENT, initial: withLevel(s, node.id, level + 1) });
      const fire2 = after.derived.turretFire.value;
      switch (node.effect.kind) {
        case 'fireRate':
        case 'fireRateMult':
          expect(v.now).toBe(formatRate(fire.shotsPerS));
          expect(v.next).toBe(formatRate(fire2.shotsPerS));
          expect(fire2.shotsPerS).toBeGreaterThan(fire.shotsPerS);
          break;
        case 'multiShot':
          expect(v.now).toBe(String(fire.boltsPerShot));
          expect(v.next).toBe(String(fire2.boltsPerShot));
          break;
        case 'critChance':
        case 'critCap':
          expect(v.now).toBe(formatPct(fire.critChance));
          expect(v.next).toBe(formatPct(fire2.critChance));
          break;
        case 'critMult':
          expect(v.now).toBe(`x${fire.critMult}`);
          expect(v.next).toBe(`x${fire2.critMult}`);
          break;
        case 'extraMine':
          expect(v.now).toBe(String(store.derived.battery.value.turrets));
          expect(v.next).toBe(String(after.derived.battery.value.turrets));
          break;
        case 'tapSeconds':
          expect(v.now).toBe('0 s');
          expect(v.next).toBe('1 s');
          break;
        case 'richVeins':
          expect(v.now).toBe('Off');
          expect(v.next).toBe(`x${fire2.overchargeMult} fire for 5 s`);
          break;
        case 'volleyDuration':
          // Long Charge without Overcharge owned: no Volley yet, so no change to show.
          expect(v.now).toBe('Off');
          expect(v.next).toBe('Off');
          continue;
        case 'turretOutput':
          expect(v.now).toBe('x1.00');
          expect(v.next).toBe('x1.05');
          break;
        default:
          throw new Error(`unexpected ${node.effect.kind}`);
      }
      expect(v.next).not.toBe(v.now);
    }
  });

  it('a maxed node has no next value', () => {
    const s = storeWith({ 'twin-barrels': 1 }).state.value;
    const twin = TURRET_NODES.find((n) => n.id === 'twin-barrels')!;
    expect(nodeValues(twin, s, CONTENT)).toEqual({ now: '2', next: null, unit: 'bolts per shot' });
  });
});

describe('BatteryPreview', () => {
  afterEach(cleanup);

  const mount = (store: ReturnType<typeof createStore>) =>
    render(
      <StoreProvider value={store}>
        <BatteryPreview />
      </StoreProvider>,
    );

  it('shows Derived.turretFire and the battery count', () => {
    const store = createStore({
      content: CONTENT,
      initial: turretFixtureState(CONTENT, { preset: 'mid' }),
    });
    const { getByTestId } = mount(store);
    const el = getByTestId('battery-preview');
    const fire = store.derived.turretFire.value;
    const shown = fire.shotsPerS * (fire.overcharged ? fire.overchargeMult : 1);
    expect(el.dataset.rate).toBe(formatRate(shown));
    expect(Number(el.dataset.bolts)).toBe(fire.boltsPerShot);
    expect(Number(el.dataset.crit)).toBe(fire.critChance);
    expect(Number(el.dataset.critmult)).toBe(fire.critMult);
    expect(Number(el.dataset.turrets)).toBe(store.derived.battery.value.turrets);
  });

  it('each Turrets node changes the preview at once', async () => {
    const store = storeWith({});
    const { getByTestId } = mount(store);
    const el = getByTestId('battery-preview');
    const snap = () => ({ ...el.dataset });
    // Buy in an order that satisfies every `requires`.
    const order = [
      'deeper-shafts',
      'overclock',
      'second-mine',
      'twin-barrels',
      'crit-cores',
      'hot-bolts',
      'steady-hands',
      'rich-veins',
      'third-barrel',
      'deadeye',
      'long-charge',
      'calibration',
    ];
    expect(new Set(order)).toEqual(new Set(TURRET_NODES.map((n) => n.id)));
    store.actions.debug.grant('shards', 1e9);
    for (const id of order) {
      const before = snap();
      store.actions.buyUpgrade(id);
      kickPreview(CONTENT.upgrades.find((u) => u.id === id)!.effect.kind);
      await Promise.resolve();
      await new Promise((r) => setTimeout(r, 0));
      const after = snap();
      const changed = Object.keys(after).filter((k) => k !== 'kicks' && after[k] !== before[k]);
      expect(changed, id).not.toHaveLength(0);
      expect(after.kicks).not.toBe(before.kicks);
    }
    previewKick.value = { n: 0, kind: null };
  });

  it('above the visible cap shots become bursts, then thicken', () => {
    expect(visibleFire(2)).toEqual({ shotsPerS: 2, burst: 1, thick: 1 });
    expect(visibleFire(VISIBLE_CAP * 2.5).burst).toBe(3);
    expect(visibleFire(VISIBLE_CAP * 16).burst).toBe(4);
    expect(visibleFire(VISIBLE_CAP * 16).thick).toBeGreaterThan(1);
  });
});

describe('Battery entry, sheet and upgrade wave', () => {
  afterEach(cleanup);

  it('the sheet lists the damage chain; its product is the total', () => {
    const store = createStore({
      content: CONTENT,
      initial: turretFixtureState(CONTENT, { preset: 'mid' }),
    });
    const { getByTestId } = render(
      <StoreProvider value={store}>
        <BatteryEntry />
      </StoreProvider>,
    );
    fireEvent.click(getByTestId('battery-entry'));
    const chain = store.derived.battery.value.chain;
    expect(getByTestId('bs-chain').querySelectorAll('[data-link]')).toHaveLength(chain.length);
    expect(getByTestId('bs-rate').textContent).toBe(
      formatRate(store.derived.battery.value.shotsPerS),
    );
    expect(chainProduct(chain)).toBeGreaterThan(0);
    fireEvent.click(getByTestId('battery-sheet-close'));
    expect(() => getByTestId('battery-sheet')).toThrow();
  });

  it('purchases wait for the Mine, which names them once', () => {
    pendingWave.value = null;
    noteTurretUpgrade('deeper-shafts');
    noteTurretUpgrade('deeper-shafts');
    noteTurretUpgrade('twin-barrels');
    const store = storeWith({});
    const { getByTestId } = render(
      <StoreProvider value={store}>
        <BatteryEntry />
      </StoreProvider>,
    );
    expect(getByTestId('battery-wave').textContent).toBe('Upgraded: Rapid Fire +2, Twin Barrels');
    expect(takeWave()).toBeNull();
  });

  it('the wave front sweeps out and lights turrets as it passes', () => {
    expect(waveFront(0)).toBeLessThan(waveFront(0.5));
    expect(waveFront(1)).toBeGreaterThan(200);
    expect(turretGlow(100, 100)).toBe(1);
    expect(turretGlow(100, 200)).toBe(0);
  });
});
