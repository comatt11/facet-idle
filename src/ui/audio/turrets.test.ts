import { describe, expect, it, vi } from 'vitest';
import { GEMS, SURFACE_FAMILIES } from '@facet/content';
import type { GameEventName } from '@facet/engine';
import { CLIPS, EVENT_CLIPS, EVENT_THROTTLE_MS } from './clips';
import { SOCKET_CLIPS, TURRET_CLIPS } from './clips-turrets';
import { clipsForEvent, seamRate } from './event-variants';
import type { BedInput } from './fire';
import {
  BED_MAX_PER_S,
  FIRE_GLOBAL_GAP_MS,
  bedVoice,
  createFireBed,
  createFireGate,
  createFireSound,
  tickCritChance,
} from './fire';
import { clipDuration, renderClip } from './synth';
import { EVENT_HAPTICS, HAPTIC_THROTTLE_MS, hapticFor } from '../opening/useHaptics';

const SR = 8000;
const energy = (pcm: Float32Array) => pcm.reduce((a, s) => a + s * s, 0);
const TURRET_EVENTS: GameEventName[] = [
  'socket.open',
  'socket.set',
  'mark.bought',
  'volley.ready',
  'volley.fire',
  'volley.end',
  'seam.struck',
];
const BED: BedInput = {
  turrets: 40,
  shotsPerS: 1 / 1.4,
  twin: false,
  critChance: 0,
  critTier: 0,
  volley: 'none',
  volleyFill: 0,
  still: false,
};

describe('turret clips', () => {
  it('every turret event has its own clip, not a placeholder', () => {
    const own = new Set(Object.keys(TURRET_CLIPS));
    for (const e of TURRET_EVENTS) expect(own.has(EVENT_CLIPS[e]), e).toBe(true);
    for (const e of TURRET_EVENTS)
      for (const p of clipsForEvent(e, {})) expect(CLIPS[p.clip], e).toBeDefined();
  });

  it('every clip is audible, finite and under 2 s; the bed tick is short and quiet', () => {
    for (const [id, spec] of Object.entries(TURRET_CLIPS)) {
      expect(clipDuration(spec), id).toBeLessThanOrEqual(2);
      const pcm = renderClip(spec, SR);
      expect(pcm.every(Number.isFinite), id).toBe(true);
      expect(energy(pcm), id).toBeGreaterThan(0);
    }
    expect(clipDuration(TURRET_CLIPS.batteryShot)).toBeLessThanOrEqual(0.06);
    const levels = Object.values(TURRET_CLIPS).map((c: { level?: number }) => c.level ?? 0.8);
    expect(TURRET_CLIPS.batteryShot.level).toBe(Math.min(...levels));
  });

  it('six distinct socket clicks, one per family', () => {
    expect(new Set(SURFACE_FAMILIES.map((f) => SOCKET_CLIPS[f])).size).toBe(6);
    const sigs = SURFACE_FAMILIES.map((f) =>
      energy(renderClip(CLIPS[SOCKET_CLIPS[f]], SR)).toFixed(3),
    );
    expect(new Set(sigs).size).toBe(6);
    for (const f of SURFACE_FAMILIES)
      expect(
        clipsForEvent('socket.set', { slot: 0, gemId: 'x', family: f, reward: [] })[0]!.clip,
      ).toBe(SOCKET_CLIPS[f]);
  });

  it('socket.set layers rarity and the reward pack; emptying is the clear click', () => {
    const mythic = GEMS.find((g) => g.rarity === 'mythic')!;
    const plays = clipsForEvent('socket.set', {
      slot: 1,
      gemId: mythic.id,
      family: mythic.family,
      reward: [{ tier: 'royal' } as never],
    }).map((p) => p.clip);
    expect(plays).toContain('sparkleLegendary');
    expect(plays).toContain('packDrop');
    expect(clipsForEvent('socket.set', { slot: 1, gemId: null, family: null, reward: [] })).toEqual(
      [{ clip: 'socketClear' }],
    );
  });

  it('Marks climb per Mark; III and V add brass; rewards drop', () => {
    const at = (mark: number) =>
      clipsForEvent('mark.bought', { type: 'railgun', mark, reward: { packs: [], keys: 0 } });
    expect(at(3)[0]!.rate!).toBeGreaterThan(at(2)[0]!.rate!);
    expect(at(2).map((p) => p.clip)).toEqual(['markBoltDown']);
    expect(at(3).map((p) => p.clip)).toContain('markMajor');
    expect(at(5).map((p) => p.clip)).toContain('markMajor');
    const v = clipsForEvent('mark.bought', {
      type: 'railgun',
      mark: 5,
      reward: { packs: [], keys: 1 },
    });
    expect(v.map((p) => p.clip)).toContain('key');
  });

  it('Seam fanfare climbs a step per rank up to an octave', () => {
    expect(seamRate(1)).toBe(1);
    expect(seamRate(2)).toBeCloseTo(Math.pow(2, 2 / 12), 10);
    expect(seamRate(40)).toBeCloseTo(2, 10);
  });

  it('Auto-Volley slams quieter than a tapped Volley', () => {
    const auto = clipsForEvent('volley.fire', { auto: true, durationS: 10, mult: 2 })[0]!;
    const tap = clipsForEvent('volley.fire', { auto: false, durationS: 10, mult: 2 })[0]!;
    expect(auto.clip).toBe('volleySlam');
    expect(auto.gain!).toBeLessThan(tap.gain!);
  });

  it('a burst of Seams plays one fanfare', () => {
    expect(EVENT_THROTTLE_MS['seam.struck']).toBeGreaterThanOrEqual(250);
  });
});

describe('fire bed', () => {
  it('density follows total fire rate, capped; pitch follows per-turret rate', () => {
    const slow = bedVoice({ ...BED, turrets: 1 });
    expect(slow.perS).toBeCloseTo(1 / 1.4, 10);
    expect(slow.rate).toBe(1);
    const big = bedVoice({ ...BED, turrets: 300, shotsPerS: 10 });
    expect(big.perS).toBe(BED_MAX_PER_S);
    expect(big.shotsPerTick).toBeCloseTo(3000 / BED_MAX_PER_S, 10);
    expect(big.rate).toBeGreaterThan(bedVoice({ ...BED, turrets: 300, shotsPerS: 3 }).rate);
    expect(big.rate).toBeLessThanOrEqual(Math.pow(2, 6 / 12) + 1e-9);
    expect(big.gain).toBeLessThanOrEqual(0.9);
    const volley = bedVoice({ ...BED, volley: 'firing' });
    expect(volley.rate).toBeCloseTo(Math.pow(2, 2 / 12), 10);
  });

  it('is silent when still, empty or without audio', () => {
    expect(bedVoice({ ...BED, still: true }).perS).toBe(0);
    expect(bedVoice({ ...BED, turrets: 0 }).perS).toBe(0);
    expect(createFireBed(null).step(BED, 1000)).toBe(0);
  });

  it('never plays two fire sounds within 25 ms, shared with ring shots', () => {
    let t = 0;
    const times: number[] = [];
    const playClip = vi.fn((clip: string, o?: { delay?: number }) => {
      if (clip === 'batteryShot' && !o?.delay) times.push(t);
      return true;
    });
    const gate = createFireGate();
    const bed = createFireBed({ playClip }, () => t, gate);
    const ring = createFireSound({ playClip }, () => t, gate);
    const ringTimes: number[] = [];
    const max = { ...BED, turrets: 300, shotsPerS: 10 };
    for (let i = 0; i < 300; i++) {
      t += 33;
      bed.step(max, 33);
      t += 1;
      if (ring.shot('gatling')) ringTimes.push(t);
    }
    // Every bed tick and ring shot passed the same gate: merged, they are 25 ms apart.
    const all = [...times, ...ringTimes].sort((a, b) => a - b);
    for (let i = 1; i < all.length; i++)
      expect(all[i]! - all[i - 1]!).toBeGreaterThanOrEqual(FIRE_GLOBAL_GAP_MS);
    // ~10 s at the cap of 24/s, less what the ring took.
    expect(times.length).toBeGreaterThan(150);
    expect(times.length).toBeLessThanOrEqual(BED_MAX_PER_S * 10.2 + 1);
  });

  it('twin adds a delayed second tap; crits ping at about the crit chance', () => {
    let t = 0;
    const calls: [string, { delay?: number } | undefined][] = [];
    const playClip = (clip: string, o?: { delay?: number }) => (calls.push([clip, o]), true);
    const bed = createFireBed({ playClip }, () => t, createFireGate());
    const input = { ...BED, turrets: 2, shotsPerS: 4, twin: true, critChance: 0.25 };
    for (let i = 0; i < 1000; i++) {
      t += 33;
      bed.step(input, 33);
    }
    const shots = calls.filter(([c, o]) => c === 'batteryShot' && !o?.delay).length;
    const twins = calls.filter(([c, o]) => c === 'batteryShot' && o?.delay).length;
    const crits = calls.filter(([c]) => c === 'critPing').length;
    expect(twins).toBe(shots);
    // Each tick stands for one shot here; twin bolts share the shot's crit roll.
    expect(crits / shots).toBeGreaterThan(0.18);
    expect(crits / shots).toBeLessThan(0.32);
    expect(tickCritChance(0.1, 10)).toBeCloseTo(1 - Math.pow(0.9, 10), 10);
  });

  it('the Volley riser plays once, just before the meter fills', () => {
    let t = 0;
    const playClip = vi.fn(() => true);
    const bed = createFireBed({ playClip }, () => t, createFireGate());
    const risers = () =>
      (playClip.mock.calls as unknown as [string][]).filter(([c]) => c === 'volleyRiser').length;
    // A 60 s meter from 0.9: riser when about 0.8 s are left.
    let fill = 0.9;
    let roseAt = -1;
    while (fill < 1) {
      t += 33;
      fill = Math.min(1, fill + 33 / 60000);
      bed.step({ ...BED, volley: 'charging', volleyFill: fill }, 33);
      if (roseAt < 0 && risers() > 0) roseAt = (1 - fill) * 60;
    }
    expect(risers()).toBe(1);
    expect(roseAt).toBeGreaterThan(0.6);
    expect(roseAt).toBeLessThanOrEqual(0.85);
    // The next charge rises again.
    bed.step({ ...BED, volley: 'firing', volleyFill: 0 }, 33);
    for (fill = 0.97; fill < 1; fill += 33 / 60000) {
      t += 33;
      bed.step({ ...BED, volley: 'charging', volleyFill: fill }, 33);
    }
    expect(risers()).toBe(2);
  });
});

describe('turret haptics', () => {
  it('every turret event but volley.end has a haptic', () => {
    for (const e of TURRET_EVENTS) {
      const none = e === 'volley.end';
      expect(hapticFor(e, {}) === null, e).toBe(none);
      expect(EVENT_HAPTICS[e] === undefined, e).toBe(none);
    }
  });

  it('Volley: heavy when tapped, a knock on auto; Marks III and V end in success', () => {
    expect(hapticFor('volley.fire', { auto: false, durationS: 10, mult: 2 })).toBe('heavy');
    expect(hapticFor('volley.fire', { auto: true, durationS: 10, mult: 2 })).toBe('medium');
    const last = (mark: number) => {
      const p = hapticFor('mark.bought', { type: 'railgun', mark, reward: { packs: [], keys: 0 } });
      return typeof p === 'string' || p === null ? p : p[p.length - 1]![0];
    };
    expect(last(2)).toBe('heavy');
    expect(last(3)).toBe('success');
    expect(last(5)).toBe('success');
    expect(hapticFor('socket.set', { slot: 0, gemId: null, family: null, reward: [] })).toBe(
      'light',
    );
    expect(HAPTIC_THROTTLE_MS['seam.struck']).toBeGreaterThanOrEqual(400);
  });
});
