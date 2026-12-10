import { describe, expect, it, vi } from 'vitest';
import { EMPLACEMENT_TYPES } from '@facet/content';
import type { GameEventName } from '@facet/engine';
import { CLIPS, EVENT_CLIPS } from './clips';
import { PHASE2_CLIPS } from './clips-phase2';
import { clipsForEvent, colossusCrackRate, fusionRate } from './event-variants';
import {
  FIRE_CLIPS,
  FIRE_GAP_MS,
  FIRE_GLOBAL_GAP_MS,
  createFireSound,
  fireJitter,
  firePlay,
} from './fire';
import { clipDuration, renderClip } from './synth';
import { EVENT_HAPTICS, fusionHaptic, hapticFor } from '../opening/useHaptics';

const SR = 8000;
const energy = (pcm: Float32Array) => pcm.reduce((a, s) => a + s * s, 0);
const PHASE2_EVENTS: GameEventName[] = [
  'hardpoint.open',
  'emplacement.placed',
  'emplacement.unlocked',
  'fusion.slam',
  'auto.turret',
  'auto.pack',
  'colossus.arrive',
  'colossus.crack',
  'colossus.defeat',
];

describe('Phase 2 clips', () => {
  it('every Phase 2 event has its own clip, not a Phase 1 placeholder', () => {
    const own = new Set(Object.keys(PHASE2_CLIPS));
    for (const e of PHASE2_EVENTS) expect(own.has(EVENT_CLIPS[e]), e).toBe(true);
  });

  it('every Phase 2 clip renders finite, audible PCM within its level', () => {
    for (const [id, spec] of Object.entries(PHASE2_CLIPS)) {
      const pcm = renderClip(spec, SR);
      expect(pcm.length, id).toBeGreaterThan(0);
      expect(pcm.every(Number.isFinite), id).toBe(true);
      expect(energy(pcm), id).toBeGreaterThan(0);
      expect(Math.max(...pcm.map(Math.abs)), id).toBeLessThanOrEqual(1);
    }
  });

  it('fire clips are short so a full ring can repeat them', () => {
    for (const t of EMPLACEMENT_TYPES) {
      const d = clipDuration(CLIPS[FIRE_CLIPS[t]]);
      expect(d, t).toBeLessThanOrEqual(0.4);
      // A clip may overlap itself at most ~6 times at its gap.
      expect((d * 1000) / FIRE_GAP_MS[t], t).toBeLessThanOrEqual(6);
    }
    expect(clipDuration(CLIPS.fireGatling)).toBeLessThan(FIRE_GAP_MS.gatling / 1000 + 0.01);
  });

  it('Colossus clips are bigger than the boss set', () => {
    expect(clipDuration(CLIPS.colossusArrive)).toBeGreaterThan(clipDuration(CLIPS.bossArrive));
    expect(clipDuration(CLIPS.colossusFall)).toBeGreaterThan(clipDuration(CLIPS.bossDefeat));
  });
});

describe('Phase 2 variants', () => {
  it('resolve with partial payloads', () => {
    for (const e of PHASE2_EVENTS) {
      const plays = clipsForEvent(e, {});
      expect(plays.length, e).toBeGreaterThan(0);
      for (const p of plays) expect(CLIPS[p.clip], e).toBeDefined();
    }
  });

  it('fusion climbs exactly a semitone per chain link, capped at an octave', () => {
    expect(fusionRate(1)).toBe(1);
    for (let c = 1; c < 13; c++)
      expect(fusionRate(c + 1) / fusionRate(c)).toBeCloseTo(Math.pow(2, 1 / 12), 10);
    expect(fusionRate(40)).toBeCloseTo(2);
    const r = (chain: number) => clipsForEvent('fusion.slam', { from: 'common', chain })[0]!.rate;
    expect(r(1)).toBe(1);
    expect(r(4)).toBeCloseTo(Math.pow(2, 3 / 12), 10);
  });

  it('fusion adds the sparkle of the rarity it produces, in pitch with the slam', () => {
    const rare = clipsForEvent('fusion.slam', { from: 'uncommon', chain: 3 });
    expect(rare.map((p) => p.clip)).toEqual(['fusionSlam', 'sparkleRare']);
    expect(rare[1]!.rate).toBeCloseTo(rare[0]!.rate!, 10);
    expect(clipsForEvent('fusion.slam', { from: 'common', chain: 1 })).toHaveLength(1);
    const top = clipsForEvent('fusion.slam', { from: 'legendary', chain: 1 }).map((p) => p.clip);
    expect(top).toContain('sparkleLegendary');
  });

  it('placing a turret clamps then test-fires that type; clearing unbolts', () => {
    const placed = clipsForEvent('emplacement.placed', { slot: 0, type: 'mortar' });
    expect(placed.map((p) => p.clip)).toEqual(['emplacementPlaced', 'fireMortar']);
    expect(placed[1]!.delay).toBeGreaterThan(0);
    expect(clipsForEvent('emplacement.placed', { slot: 0, type: null })[0]!.clip).toBe(
      'emplacementCleared',
    );
    const unlocked = clipsForEvent('emplacement.unlocked', { id: 'prism-lance' });
    expect(unlocked.map((p) => p.clip)).toEqual(['emplacementUnlocked', 'firePrismLance']);
  });

  it('hardpoints open higher per slot', () => {
    const r = (slot: number) => clipsForEvent('hardpoint.open', { slot })[0]!.rate!;
    expect(r(0)).toBe(1);
    expect(r(5)).toBeGreaterThan(r(1));
  });

  it('Colossus cracks groan deeper per stage and layer the lode groan past half', () => {
    expect(colossusCrackRate(9)).toBeLessThan(colossusCrackRate(1));
    expect(colossusCrackRate(9)).toBeCloseTo(Math.pow(2, -7 / 12), 10);
    expect(clipsForEvent('colossus.crack', { stage: 2 })).toHaveLength(1);
    expect(clipsForEvent('colossus.crack', { stage: 7 }).map((p) => p.clip)).toContain('crack3');
  });

  it('Colossus defeat drops its packs after the collapse', () => {
    const plays = clipsForEvent('colossus.defeat', {
      family: 'ember',
      number: 1,
      packs: [{ tier: 'royal' } as never],
    });
    expect(plays.map((p) => p.clip)).toEqual(['colossusFall', 'packDropRare']);
  });
});

describe('fire sounds', () => {
  it('each type has a distinct clip', () => {
    expect(new Set(Object.values(FIRE_CLIPS)).size).toBe(EMPLACEMENT_TYPES.length);
  });

  it('jitter stays within half a semitone and varies by shot', () => {
    const j = Array.from({ length: 50 }, (_, i) => fireJitter(i));
    expect(Math.max(...j.map(Math.abs))).toBeLessThanOrEqual(0.4);
    expect(new Set(j.map((x) => x.toFixed(3))).size).toBeGreaterThan(10);
  });

  it('Gatling spins up, Prism Lance rises with stacks, Lancer hits bosses lower', () => {
    const base = (t: Parameters<typeof firePlay>[0], o = {}) =>
      firePlay(t, { shot: 0, ...o }).rate!;
    expect(base('gatling', { ramp: 1 }) / base('gatling')).toBeCloseTo(Math.pow(2, 4 / 12), 10);
    expect(base('prism-lance', { stacks: 25 }) / base('prism-lance')).toBeCloseTo(
      Math.pow(2, 5 / 12),
      10,
    );
    expect(base('lancer', { boss: true })).toBeLessThan(base('lancer'));
  });

  it('throttles per type and overall, and is silent without audio', () => {
    let t = 0;
    const playClip = vi.fn(() => true);
    const fire = createFireSound({ playClip }, () => t);
    expect(fire.shot('gatling')).toBe(true);
    t += FIRE_GLOBAL_GAP_MS;
    expect(fire.shot('gatling')).toBe(false); // under the Gatling gap
    expect(fire.shot('lancer')).toBe(true); // other type, past the global gap
    t += 1;
    expect(fire.shot('mortar')).toBe(false); // global gap
    t += FIRE_GAP_MS.gatling;
    expect(fire.shot('gatling')).toBe(true);
    expect(fire.impact('mortar')).toBe(true);
    expect(fire.impact('lancer')).toBe(false);
    expect(playClip).toHaveBeenCalledWith('mortarImpact', expect.any(Object));
    expect(createFireSound(null).shot('lancer')).toBe(false);
  });
});

describe('Phase 2 haptics', () => {
  it('covers every Phase 2 event except background automation', () => {
    for (const e of PHASE2_EVENTS) {
      const auto = e.startsWith('auto.');
      expect(hapticFor(e, {}) === null, e).toBe(auto);
      expect(EVENT_HAPTICS[e] === undefined, e).toBe(auto);
    }
  });

  it('fusion haptics speed up and grow with the chain', () => {
    expect(fusionHaptic(1)).toHaveLength(4);
    expect(fusionHaptic(3).length).toBeGreaterThan(fusionHaptic(2).length);
    const slamAt = (c: number) => fusionHaptic(c).find(([k]) => k === 'heavy')![1];
    expect(slamAt(5)).toBeLessThan(slamAt(1));
    expect(fusionHaptic(50).length).toBeLessThanOrEqual(8);
  });

  it('Colossus cracks escalate and clearing a slot is a soft tap', () => {
    expect(hapticFor('colossus.crack', { stage: 1 })).toBe('medium');
    expect(hapticFor('colossus.crack', { stage: 6 })).toHaveLength(2);
    expect(hapticFor('colossus.crack', { stage: 9 })).toHaveLength(3);
    expect(hapticFor('emplacement.placed', { slot: 1, type: null })).toBe('light');
  });
});
