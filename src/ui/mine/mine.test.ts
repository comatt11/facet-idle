import { describe, expect, it } from 'vitest';
import { CONTENT, CUTS, LODE_TRAITS_DEF, LODE_TUNING } from '@facet/content';
import { BOSS_COLORS, crackPaths, facetAt, familyLook, lodeLook } from './lode-look';
import { crackStageOf, createMockLode } from './mock-lode';
import { mineLabParams } from './useLodeSource';

describe('lode look', () => {
  it('has three deterministic crack stages for every cut', () => {
    for (const cut of CUTS) {
      const a = crackPaths(cut, 42);
      expect(a).toHaveLength(3);
      expect(crackPaths(cut, 42)).toEqual(a);
      for (const d of a) expect(d).toMatch(/^M[\d.]+,[\d.]+/);
    }
  });
  it('bosses get the boss look; Rich lodes are gold', () => {
    expect(lodeLook({ depth: 10, trait: 'plain', skin: null, boss: true }).boss).toBe(true);
    expect(lodeLook({ depth: 3, trait: 'rich', skin: null, boss: false }).colors[0]).toBe(
      '#ffb400',
    );
    expect(lodeLook({ depth: 3, trait: 'plain', skin: null, boss: false }).key).not.toBe(
      lodeLook({ depth: 4, trait: 'plain', skin: null, boss: false }).key,
    );
  });
  it('a lode with no skin wears its layer family; a boss is drawn as its skin gem', () => {
    const tide = CONTENT.gems.find((g) => g.family === 'tide')!;
    expect(familyLook(CONTENT, 'tide')).toEqual(tide.colors);
    const plain = { depth: 12, trait: 'plain' as const, skin: null, boss: false };
    expect(lodeLook({ ...plain, family: 'tide' }, CONTENT).colors).toEqual(tide.colors);
    // Rich stays gold in every layer.
    expect(lodeLook({ ...plain, trait: 'rich', family: 'tide' }, CONTENT).colors[0]).toBe(
      '#ffb400',
    );
    const best = CONTENT.gems.filter((g) => g.family === 'tide').at(-1)!;
    const boss = lodeLook({ depth: 20, trait: 'plain', skin: best.id, boss: true }, CONTENT);
    expect(boss).toMatchObject({ boss: true, cut: best.cut, colors: best.colors });
    // No Tide gem owned yet: the old boss look.
    expect(lodeLook({ depth: 20, trait: 'plain', skin: null, boss: true }, CONTENT).colors).toBe(
      BOSS_COLORS,
    );
  });
  it('finds the facet under a point', () => {
    expect(facetAt('round', 50, 50)).toBeGreaterThanOrEqual(0);
  });
});

describe('mock lode (lab)', () => {
  const traits = LODE_TRAITS_DEF;
  it('cracks at 75/50/25%, breaks and advances depth', () => {
    const m = createMockLode({ depth: 3, breakS: 4, traits });
    const seen: string[] = [];
    m.events.on('lode.crack', (e) => seen.push(`crack${e.stage}`));
    m.events.on('lode.break', (e) => seen.push(`break${e.depth}`));
    for (let i = 0; i < 50; i++) m.step(0.1);
    expect(seen.slice(0, 4)).toEqual(['crack1', 'crack2', 'crack3', 'break3']);
    expect(m.lode.value.depth).toBeGreaterThan(3);
  });
  it('starts a boss fight at a boss depth and pays a pack on a win', () => {
    const m = createMockLode({ depth: 9, breakS: 1, traits });
    const packs: number[] = [];
    m.events.on('boss.win', (e) => packs.push(e.packs.length));
    for (let i = 0; i < 12; i++) m.step(0.1);
    expect(m.lode.value.depth).toBe(10);
    expect(m.lode.value.boss).not.toBeNull();
    expect(m.view.value.boss?.fighting).toBe(true);
    for (let i = 0; i < 10 * LODE_TUNING.bossHpMult + 10; i++) m.step(0.1);
    expect(packs).toEqual([1]);
    expect(m.lode.value.depth).toBeGreaterThanOrEqual(11);
  });
  it('a failed boss farms the previous depth until challenged; weak point taps hit hard', () => {
    const m = createMockLode({ depth: 10, boss: 'fighting', breakS: 10, bossFails: true, traits });
    let failed = false;
    m.events.on('boss.fail', () => (failed = true));
    // A weak point shows within its interval.
    for (let i = 0; i < 12 && m.lode.value.boss!.weakPointLeftS === 0; i++) m.step(0.1);
    const before = m.lode.value.hp;
    m.tap(true);
    const weakHit = before - m.lode.value.hp;
    const before2 = m.lode.value.hp;
    m.tap(false);
    expect(weakHit).toBeGreaterThan((before2 - m.lode.value.hp) * 10);
    for (let i = 0; i < LODE_TUNING.bossDurationS * 10 + 5; i++) m.step(0.1);
    expect(failed).toBe(true);
    expect(m.lode.value.farming).toBe(true);
    expect(m.lode.value.boss).toBeNull();
    m.challenge();
    expect(m.lode.value.boss).not.toBeNull();
  });
  it('the view names the layer family and its mastery bonus', () => {
    const m = createMockLode({ depth: 15, breakS: 4, traits, mastery: 0.5 });
    expect(m.view.value).toMatchObject({
      family: 'tide',
      mastery: 0.5,
      masteryMult: 1 + LODE_TUNING.masteryDamage * 0.5,
    });
  });
  it('crack stage thresholds', () => {
    expect([1, 0.76, 0.75, 0.5, 0.26, 0.25, 0].map(crackStageOf)).toEqual([0, 0, 1, 2, 2, 3, 3]);
  });
});

describe('mine lab params', () => {
  it('needs ?debug&lab=mine', () => {
    expect(mineLabParams('?lab=mine')).toBeNull();
    expect(mineLabParams('?debug&lab=opening')).toBeNull();
    expect(mineLabParams('?debug&lab=mine&depth=30&boss=1&turrets=300')).toMatchObject({
      depth: 30,
      boss: 'fighting',
      turrets: 300,
    });
  });
});
