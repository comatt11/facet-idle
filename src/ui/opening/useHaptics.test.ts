import { describe, expect, it, vi } from 'vitest';
import { signal } from '@preact/signals-core';
import { CONTENT, GEMS } from '@facet/content';
import type { GameStore } from '@facet/engine';
import { createStore, EVENT_NAMES } from '@facet/engine';
import type { HapticPattern } from './useHaptics';
import { attachHaptics, bossBeatHaptic, hapticFor } from './useHaptics';

const steps = (p: HapticPattern | null) => (p === null ? 0 : typeof p === 'string' ? 1 : p.length);

describe('Phase 1 haptics', () => {
  it('cracks escalate with HP loss', () => {
    const s = [1, 2, 3].map((stage) => hapticFor('lode.crack', { depth: 1, stage }));
    expect(s[0]).toBe('light');
    expect(s[1]).toBe('medium');
    expect(steps(s[2]!)).toBe(2);
  });

  it('boss breaks defer to boss.win; a failed boss is a soft tap, not a warning', () => {
    expect(
      hapticFor('lode.break', {
        depth: 10,
        trait: 'plain',
        boss: true,
        dust: 0,
        shards: 0,
        packs: [],
      }),
    ).toBeNull();
    expect(hapticFor('boss.fail', { depth: 10, readyInS: 5 })).toBe('light');
  });

  it('layers the gem rarity pattern on a pick', () => {
    const mythic = GEMS.find((g) => g.rarity === 'mythic')!;
    const common = GEMS.find((g) => g.rarity === 'common')!;
    expect(hapticFor('choice.picked', { gemId: common.id, shards: 0 })).toBe('medium');
    expect(steps(hapticFor('choice.picked', { gemId: mythic.id, shards: 0 }))).toBeGreaterThan(5);
  });

  it('beats only in the last 5 s of a boss', () => {
    expect(bossBeatHaptic(12)).toBeNull();
    expect(bossBeatHaptic(5)).toBe('light');
    expect(bossBeatHaptic(2)).toBe('medium');
  });

  it('honours the setting, throttles fast breaks and covers every Phase 1 event', () => {
    const store = createStore({ content: CONTENT });
    const state = signal(store.state.value);
    const fake = { events: store.events, state } as unknown as GameStore;
    const play = vi.fn();
    let t = 0;
    const off = attachHaptics(fake, play, () => t);
    const brk = { depth: 3, trait: 'plain' as const, boss: false, dust: 1, shards: 0, packs: [] };
    store.events.emit('lode.break', brk);
    t += 100;
    store.events.emit('lode.break', brk);
    expect(play).toHaveBeenCalledTimes(1);
    const phase1 = EVENT_NAMES.slice(EVENT_NAMES.indexOf('lode.crack'));
    for (const e of phase1) expect(hapticFor(e, {}), e).not.toBeUndefined();
    state.value = { ...state.value, settings: { ...state.value.settings, haptics: false } };
    t += 1000;
    store.events.emit('lode.break', brk);
    expect(play).toHaveBeenCalledTimes(1);
    off();
  });
});
