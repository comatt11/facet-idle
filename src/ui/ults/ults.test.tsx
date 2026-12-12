import { act, cleanup, fireEvent, render } from '@testing-library/preact';
import { createRef } from 'preact';
import { afterEach, describe, expect, it } from 'vitest';
import { CONTENT, EMPLACEMENT_TYPES } from '@facet/content';
import { createInitialState, createStore, type GameEvents, type GameState } from '@facet/engine';
import { clipsForEvent } from '../audio/event-variants';
import { CLIPS } from '../audio/clips';
import { clipDuration } from '../audio/synth';
import { toasts } from '../dispatch';
import { hapticFor, type HapticStep } from '../opening/useHaptics';
import { StoreProvider } from '../store-context';
import {
  createMomentQueue,
  momentLength,
  QUEUE_GAP_S,
  shortTime,
  ULT_HIT_S,
  WINDUP_S,
} from './look';
import { createMockUlts, ultLabParams } from './source';
import { UltBar } from './UltBar';
import { calloutText } from './UltStage';

afterEach(() => {
  cleanup();
  toasts.value = [];
});

describe('ult look and queue', () => {
  it('opens every moment with the 0.4 s wind-up and lands the hit after it', () => {
    for (const t of EMPLACEMENT_TYPES) {
      expect(ULT_HIT_S[t]).toBeGreaterThanOrEqual(WINDUP_S);
      expect(momentLength(t)).toBeGreaterThan(ULT_HIT_S[t]);
    }
    expect(momentLength('railgun', 10)).toBeGreaterThan(momentLength('railgun', 1));
  });

  it('plays moments one at a time with a gap between them', () => {
    const q = createMomentQueue<string>();
    q.push('a', 1);
    q.push('b', 1);
    expect(q.at(0)?.item).toBe('a');
    expect(q.at(0.9)?.item).toBe('a');
    expect(q.at(1.2)).toBeNull();
    expect(q.at(1 + QUEUE_GAP_S)?.item).toBe('b');
    expect(q.at(1 + QUEUE_GAP_S + 0.5)?.t).toBeCloseTo(0.5);
    expect(q.at(10)).toBeNull();
    expect(q.size).toBe(0);
  });

  it('formats a charge compactly', () => {
    expect(shortTime(42.2)).toBe('43s');
    expect(shortTime(600)).toBe('10m');
    expect(shortTime(601)).toBe('11m');
    expect(shortTime(7200)).toBe('2h');
  });
});

describe('ult lab mock', () => {
  it('parses the lab URL', () => {
    expect(ultLabParams('?lab=ults')).toBeNull();
    const p = ultLabParams('?debug&lab=ults&ring=gatling,-,tesla&charge=0.5&fire=tesla&loop=8')!;
    expect(p.loadout).toEqual(['gatling', null, 'tesla']);
    expect(p.charge).toBe(0.5);
    expect(p.fire).toBe('tesla');
    expect(p.loop).toBe(8);
    expect(ultLabParams('?debug&lab=ults')!.loadout).toHaveLength(6);
  });

  it('fires a ready slot, refuses a charging one and recharges', () => {
    const m = createMockUlts(CONTENT, {
      ...ultLabParams('?debug&lab=ults&charge=1&chargeS=4')!,
    });
    const fired: GameEvents['ult.fire'][] = [];
    const ready: number[] = [];
    const ended: string[] = [];
    m.on('ult.fire', (p) => fired.push(p));
    m.on('ult.ready', (p) => ready.push(p.slot));
    m.on('ult.end', (p) => ended.push(p.type));
    expect(m.fire(0)).toBe(true);
    expect(fired[0]).toMatchObject({ slot: 0, type: 'gatling', durationS: 15 });
    expect(m.fire(0)).toBe(false);
    expect(m.active.value.map((a) => a.type)).toEqual(['gatling']);
    for (let i = 0; i < 160; i++) m.step(0.1);
    expect(ready).toContain(0);
    expect(ended).toEqual(['gatling']);
    expect(m.active.value).toEqual([]);
  });

  it('Overdrive fills the other slots', () => {
    const m = createMockUlts(CONTENT, ultLabParams('?debug&lab=ults&charge=1')!);
    m.fire(0);
    m.fire(1);
    const beacon = m.slots.value.findIndex((s) => s.type === 'beacon');
    expect(m.fire(m.slots.value[beacon]!.slot)).toBe(true);
    const by = Object.fromEntries(m.slots.value.map((s) => [s.type, s.charge]));
    expect(by.gatling).toBeCloseTo(0.5);
    expect(by.railgun).toBeCloseTo(0.5);
    expect(by.beacon).toBe(0);
  });
});

/** A run at depth 60 with a Gatling in slot 0 at `charge`. */
function setup(charge: number) {
  const s: GameState = createInitialState({ now: 0, seed: 3 });
  const n = s.emplacements.loadout.length;
  s.emplacements.loadout[0] = 'gatling';
  if (!s.emplacements.unlocked.includes('gatling')) s.emplacements.unlocked.push('gatling');
  s.run.lode = { ...s.run.lode, depth: 60 };
  s.run.battery = {
    ...s.run.battery,
    ultCharge: Array.from({ length: n }, (_, i) => (i === 0 ? charge : 0)),
    ultTypes: Array.from({ length: n }, (_, i) => (i === 0 ? 'gatling' : null)),
  };
  const store = createStore({ content: CONTENT, initial: s, now: () => 0 });
  const stage = createRef<HTMLElement>();
  const r = render(
    <StoreProvider value={store}>
      <span ref={stage} />
      <UltBar stage={stage} still={true} />
    </StoreProvider>,
  );
  return { store, ...r };
}

describe('UltBar on the store', () => {
  it('shows one button per open, manned hardpoint and fires a ready one', () => {
    const { store, getAllByTestId, getByTestId } = setup(1);
    const buttons = getAllByTestId('ult-button');
    expect(buttons).toHaveLength(1);
    expect(buttons[0]!.dataset.state).toBe('ready');
    const fired: GameEvents['ult.fire'][] = [];
    store.events.on('ult.fire', (p) => fired.push(p));
    void act(() => void fireEvent.click(buttons[0]!));
    expect(fired).toHaveLength(1);
    expect(fired[0]!.type).toBe('gatling');
    expect(store.derived.emplacements.value.activeUlts.map((a) => a.type)).toEqual(['gatling']);
    expect(getByTestId('ult-button').dataset.state).toBe('firing');
    expect(getByTestId('ult-stage').dataset.sustain).toBe('gatling');
  });

  it('says when a charging ult will be ready instead of firing', () => {
    const { store, getByTestId } = setup(0.4);
    const before = store.state.value;
    void act(() => void fireEvent.click(getByTestId('ult-button')));
    expect(store.state.value).toBe(before);
    expect(toasts.value.at(-1)?.text).toMatch(/^Bullet Storm is charging: ready in /);
  });

  it('renders no bar while no hardpoint is open and manned', () => {
    const s = createInitialState({ now: 0, seed: 3 });
    const store = createStore({ content: CONTENT, initial: s, now: () => 0 });
    const { queryByTestId } = render(
      <StoreProvider value={store}>
        <UltBar stage={createRef()} still={true} />
      </StoreProvider>,
    );
    expect(queryByTestId('ult-bar')).toBeNull();
  });
});

describe('ult callouts, audio and haptics', () => {
  const fire = (
    type: GameEvents['ult.fire']['type'],
    extra: Partial<GameEvents['ult.fire']> = {},
  ) => ({
    slot: 0,
    type,
    durationS: 0,
    lodes: 0,
    bossWon: false,
    colossus: 0,
    ...extra,
  });

  it('names the ult and what it did', () => {
    expect(calloutText(CONTENT, fire('railgun', { lodes: 10 }))).toMatchObject({
      title: 'Piercer',
      sub: '10 lodes pierced',
    });
    expect(calloutText(CONTENT, fire('orbital', { bossWon: true })).sub).toBe('Boss down!');
    expect(calloutText(CONTENT, fire('gatling', { durationS: 15 })).sub).toBe('x40 damage');
  });

  it('gives every type its own sting and ready pitch', () => {
    const stings = EMPLACEMENT_TYPES.map((t) => clipsForEvent('ult.fire', fire(t))[0]!.clip);
    expect(new Set(stings).size).toBe(EMPLACEMENT_TYPES.length);
    for (const c of stings) expect(clipDuration(CLIPS[c])).toBeLessThanOrEqual(2);
    const rates = EMPLACEMENT_TYPES.map(
      (t) => clipsForEvent('ult.ready', { slot: 0, type: t })[0]!.rate,
    );
    expect(new Set(rates).size).toBe(EMPLACEMENT_TYPES.length);
    expect(clipsForEvent('ult.end', { type: 'tesla' })[0]!.clip).toBe('ultEnd');
  });

  it('taps lightly on ready and lands a heavy with each moment', () => {
    expect(hapticFor('ult.ready', { slot: 0, type: 'gatling' })).toBe('light');
    for (const t of EMPLACEMENT_TYPES) {
      const steps = hapticFor('ult.fire', fire(t)) as readonly HapticStep[];
      // A heavy on the tap, or on the moment's hit (within one frame).
      const ok = steps.some(
        ([k, at]) => k === 'heavy' && (at === 0 || Math.abs(at - ULT_HIT_S[t] * 1000) <= 20),
      );
      expect(ok, t).toBe(true);
    }
  });
});
