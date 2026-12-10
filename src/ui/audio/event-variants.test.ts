import { describe, expect, it } from 'vitest';
import { EVENT_NAMES } from '@facet/engine';
import { GEMS } from '@facet/content';
import { CLIPS } from './clips';
import { advanceRate, clipsForEvent, depthRate, gemRarity, rarityLayer } from './event-variants';
import { clipDuration, renderClip } from './synth';

const SR = 8000;
const energy = (pcm: Float32Array) => pcm.reduce((a, s) => a + s * s, 0);

describe('Phase 1 event clips', () => {
  it('resolves every event, even with an empty payload', () => {
    for (const e of EVENT_NAMES)
      for (const p of clipsForEvent(e, {})) expect(CLIPS[p.clip], e).toBeDefined();
  });

  it('cracks escalate with HP loss: louder and longer per stage', () => {
    const [a, b, c] = [1, 2, 3].map(
      (stage) => clipsForEvent('lode.crack', { depth: 1, stage })[0]!.clip,
    );
    expect([a, b, c]).toEqual(['crack1', 'crack2', 'crack3']);
    const e = [a, b, c].map((id) => energy(renderClip(CLIPS[id!], SR)));
    expect(e[1]!).toBeGreaterThan(e[0]!);
    expect(e[2]!).toBeGreaterThan(e[1]!);
    expect(clipDuration(CLIPS.crack3)).toBeGreaterThan(clipDuration(CLIPS.crack1));
  });

  it('deeper lodes play lower; the advance swell climbs toward the boss', () => {
    expect(depthRate(1)).toBe(1);
    expect(depthRate(50)).toBeLessThan(depthRate(10));
    expect(depthRate(1000)).toBeCloseTo(0.75);
    expect(advanceRate(9)).toBeGreaterThan(advanceRate(2));
    expect(advanceRate(10)).toBe(1);
  });

  it('picks break variants by trait and leaves boss breaks to boss.win', () => {
    const base = { depth: 5, boss: false, dust: 1, shards: 0, packs: [] };
    expect(clipsForEvent('lode.break', { ...base, trait: 'armored' })[0]!.clip).toBe(
      'lodeBreakArmored',
    );
    expect(clipsForEvent('lode.break', { ...base, trait: 'geode' })[0]!.clip).toBe(
      'lodeBreakGeode',
    );
    expect(clipsForEvent('lode.break', { ...base, trait: 'plain' }).map((p) => p.clip)).toEqual([
      'lodeBreak',
      'depthAdvance',
    ]);
    expect(clipsForEvent('lode.break', { ...base, trait: 'plain', boss: true })).toEqual([]);
  });

  it('layers rarity on choice, craft and Radiant', () => {
    const mythic = GEMS.find((g) => g.rarity === 'mythic')!;
    const common = GEMS.find((g) => g.rarity === 'common')!;
    expect(gemRarity(mythic.id)).toBe('mythic');
    expect(rarityLayer('common')).toEqual([]);
    expect(clipsForEvent('choice.picked', { gemId: common.id, shards: 0 })).toHaveLength(1);
    expect(clipsForEvent('gem.radiant', { gemId: mythic.id }).length).toBeGreaterThan(2);
    expect(clipsForEvent('gem.crafted', { gemId: 'nope' })).toEqual([{ clip: 'gemCraft' }]);
  });

  it('glint catches climb with the streak, capped at an octave', () => {
    const r = (streak: number) =>
      clipsForEvent('glint.catch', { prize: 'frenzy', streak, dust: 0, packs: [] })[0]!.rate!;
    expect(r(1)).toBe(1);
    expect(r(3)).toBeGreaterThan(r(2));
    expect(r(50)).toBeCloseTo(2);
  });

  it('voices each seal', () => {
    const clip = (seal: string) =>
      clipsForEvent('seal.crack', { seal: seal as never, tier: 'rough' });
    expect(clip('twin')).toHaveLength(2);
    expect(clip('prismatic')[0]!.clip).toBe('sealPrismatic');
    expect(clip('gilded')[0]!.clip).toBe('sealGilded');
  });
});
