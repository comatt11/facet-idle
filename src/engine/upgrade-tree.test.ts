/**
 * Upgrade tree expansion (2026-12-16): tier-2 nodes, endless nodes and the
 * Breaker tree. Each effect kind is checked against the Mods field it drives.
 */
import { describe, expect, it } from 'vitest';
import { CONTENT, TREES } from '@facet/content';
import type { UpgradeNodeDef } from '@facet/content';
import { pityRule, radiantCostMultOf } from './economy';
import { incomeBreakdown } from './income';
import { computeMods } from './mods';
import { createInitialState } from './state';
import { createStore } from './store';
import { bossDurationS } from './systems/lode';
import { radiantCost, radiantView, RADIANT_DUPES } from './systems/radiant';
import { MAX_CRIT_CHANCE } from './tuning';
import type { GameState } from './types';

const node = (id: string): UpgradeNodeDef => CONTENT.upgrades.find((u) => u.id === id)!;

function stateWith(levels: Record<string, number>, mutate?: (s: GameState) => void): GameState {
  const s = createInitialState({ seed: 7 });
  s.run.mines = 6;
  s.run.upgrades = { ...levels };
  mutate?.(s);
  return s;
}
const mods = (levels: Record<string, number>, mutate?: (s: GameState) => void) =>
  computeMods(stateWith(levels, mutate), CONTENT);

/** The 17 nodes this expansion added. */
const NEW_NODES = [
  'third-barrel',
  'deadeye',
  'long-charge',
  'calibration',
  'swift-opener',
  'mythic-sense',
  'keen-eye',
  'haggle',
  'quick-bench',
  'radiant-lathe',
  'boss-clock',
  'heavy-rounds',
  'pressure',
  'finisher',
  'follow-through',
  'core-tap',
  'assay',
];

describe('upgrade tree expansion: catalog', () => {
  it('has four trees, Breaker included', () => {
    expect(TREES).toEqual(['mining', 'packs', 'refinery', 'breaker']);
    expect(CONTENT.upgrades.filter((u) => u.tree === 'breaker')).toHaveLength(7);
  });

  it('every new node costs 25k Shards or more, so the first run is unchanged', () => {
    for (const id of NEW_NODES) expect(node(id).baseCost, id).toBeGreaterThanOrEqual(25_000);
  });

  it('every tree has one endless node with a growing cost', () => {
    for (const tree of TREES) {
      const endless = CONTENT.upgrades.filter(
        (u) => u.tree === tree && !Number.isFinite(u.maxLevel),
      );
      expect(endless, tree).toHaveLength(1);
      expect(endless[0]!.costGrowth).toBeGreaterThan(1);
    }
  });

  it('an endless node keeps selling past any level', () => {
    const store = createStore({ content: CONTENT, initial: stateWith({}) });
    store.actions.debug.grant('shards', 1e12);
    for (const id of ['deeper-shafts', 'overclock', 'twin-barrels', 'third-barrel'])
      store.actions.buyUpgrade(id);
    for (let i = 0; i < 12; i++) store.actions.buyUpgrade('calibration');
    expect(store.state.value.run.upgrades['calibration']).toBe(12);
  });
});

describe('upgrade tree expansion: Turrets', () => {
  it('Third Barrel fires 3 bolts', () => {
    expect(mods({ 'twin-barrels': 1, 'third-barrel': 1 }).boltsPerShot).toBe(3);
  });

  it('Deadeye raises crit chance past the 30% cap', () => {
    const m = mods({ 'crit-cores': 10, deadeye: 5 });
    expect(m.critCap).toBeCloseTo(MAX_CRIT_CHANCE + 0.15);
    expect(m.critChance).toBeCloseTo(0.45);
    expect(mods({ 'crit-cores': 10 }).critChance).toBeCloseTo(MAX_CRIT_CHANCE);
  });

  it('Long Charge lengthens the Volley only once Overcharge is owned', () => {
    expect(mods({ 'long-charge': 3 }).volley).toBeNull();
    const m = mods({ 'rich-veins': 1, 'long-charge': 3 });
    expect(m.volley!.durationS).toBe(5 + 3);
  });

  it('Calibration compounds turret output and shows under Turret upgrades', () => {
    const s = stateWith({ calibration: 4 });
    const m = computeMods(s, CONTENT);
    expect(m.incomeMult).toBeCloseTo(1.05 ** 4);
    const b = incomeBreakdown(s, CONTENT, m);
    expect(b.factors.find((f) => f.id === 'other')).toBeUndefined();
    expect(b.factors.find((f) => f.id === 'turretUpgrades')!.value).toBeCloseTo(1.05 ** 4);
  });
});

describe('upgrade tree expansion: Packs', () => {
  it('Swift Opener shortens the Auto-Opener to its floor', () => {
    expect(mods({ 'auto-opener': 1 }).autoOpenerIntervalS).toBe(10);
    expect(mods({ 'auto-opener': 1, 'swift-opener': 1 }).autoOpenerIntervalS).toBe(8);
    expect(mods({ 'auto-opener': 1, 'swift-opener': 3 }).autoOpenerIntervalS).toBe(4);
    expect(mods({ 'swift-opener': 3 }).autoOpenerIntervalS).toBeNull();
  });

  it('Mythic Sense shortens every pity count', () => {
    const royal = CONTENT.packs.find((p) => p.id === 'royal')!;
    const base = pityRule(royal, mods({}), CONTENT)!;
    const cut = pityRule(royal, mods({ 'mythic-sense': 3 }), CONTENT)!;
    expect(cut.rarity).toBe(base.rarity);
    expect(cut.packs).toBe(Math.round(base.packs * 0.7));
  });

  it('Keen Eye adds Luck and lifts the cap', () => {
    const capped = mods({ 'lucky-cut': 10 });
    const m = mods({ 'lucky-cut': 10, 'keen-eye': 5 });
    expect(m.luckCap).toBe(capped.luckCap + 10);
    expect(m.luckPoints).toBe(capped.luckPoints + 10);
  });

  it('Haggle compounds the pack price', () => {
    const base = mods({ 'bulk-discount': 2 }).priceMult;
    expect(mods({ 'bulk-discount': 2, haggle: 3 }).priceMult).toBeCloseTo(base * 0.95 ** 3);
  });
});

describe('upgrade tree expansion: Workshop', () => {
  it('Lathe cuts Radiant duplicate costs, never below 1', () => {
    const s = stateWith({ 'radiant-lathe': 5 });
    const mult = radiantCostMultOf(s, CONTENT);
    expect(mult).toBeCloseTo(0.92 ** 5);
    expect(computeMods(s, CONTENT).radiantCostMult).toBeCloseTo(mult);
    const common = CONTENT.gems.find((g) => g.rarity === 'common' && g.family !== null)!;
    const mythic = CONTENT.gems.find((g) => g.rarity === 'mythic' && g.family !== null)!;
    expect(radiantCost(common, mult)).toBe(Math.round(RADIANT_DUPES.common * mult));
    expect(radiantCost(mythic, 0.01)).toBe(1);
    const entry = { stars: 5, overflow: radiantCost(common, mult), seen: true, radiant: false };
    expect(radiantView(common, entry as never, 5, 1).status).toBe('charging');
    expect(radiantView(common, entry as never, 5, mult).status).toBe('ready');
  });

  it('Quick Bench stacks with Cheaper Craft', () => {
    expect(mods({ 'cheaper-craft': 5, 'quick-bench': 5 }).craftMult).toBeCloseTo(0.5 * 0.75);
  });
});

describe('upgrade tree expansion: Breaker', () => {
  it('fills the lode damage modifiers', () => {
    const d = mods({
      'boss-clock': 2,
      'heavy-rounds': 3,
      pressure: 4,
      finisher: 2,
      'follow-through': 1,
      'core-tap': 4,
      assay: 5,
    }).damage;
    const neutral = mods({}).damage;
    expect(d.bossTimeS - neutral.bossTimeS).toBe(6);
    expect(d.bossMult / neutral.bossMult).toBeCloseTo(1.5 ** 3);
    expect(d.mult / neutral.mult).toBeCloseTo(1.1 ** 4);
    expect(d.lowHpBelow).toBe(0.25);
    expect(d.lowHpMult / neutral.lowHpMult).toBe(3);
    expect(d.overkillCarry).toBe(true);
    expect(d.coreDustMult / neutral.coreDustMult).toBe(2);
    expect((d.traitWeightBonus.geode ?? 0) - (neutral.traitWeightBonus.geode ?? 0)).toBeCloseTo(
      0.15,
    );
    expect(
      (d.traitWeightBonus.shardbearing ?? 0) - (neutral.traitWeightBonus.shardbearing ?? 0),
    ).toBeCloseTo(0.15);
  });

  it('Boss Clock lengthens every boss fight', () => {
    expect(bossDurationS(mods({ 'boss-clock': 5 }))).toBe(bossDurationS(mods({})) + 15);
  });
});
