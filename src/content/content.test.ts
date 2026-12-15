import { describe, expect, it } from 'vitest';
import type { ElementalFamily, GemDef, PackTier, PackTierDef } from './index';
import {
  CONTENT,
  ELEMENTAL_FAMILIES,
  FAMILIES,
  isElementalFamily,
  isSurfaceFamily,
  SURFACE_CUTS,
  SURFACE_FAMILIES,
  GEMS_PER_FAMILY_BY_RARITY,
  PACK_TIERS,
  RARITIES,
  SET_EFFECT_IDS,
  TREES,
  FAMILY_NAMES,
  GEMS_PER_REALM,
  REALMS,
  REALM_FAMILIES,
  REALM_FAMILY,
  SETS_PER_REALM,
  checkCatalog,
  focusElementFor,
  pairedSurfaceFamily,
  realmOfFamily,
  validateContent,
} from './index';

describe('content schema', () => {
  it('launch catalog passes validateContent', () => {
    expect(validateContent(CONTENT)).toEqual([]);
  });

  it('launch catalog passes checkCatalog', () => {
    expect(checkCatalog(CONTENT)).toEqual([]);
  });

  it('has 853 entries: 120 surface gems, 13 relics, 720 elemental gems (schema 8)', () => {
    expect(CONTENT.gems).toHaveLength(853);
    expect(CONTENT.gems.filter((g) => g.family === null)).toHaveLength(13);
    expect(CONTENT.gems.filter((g) => isSurfaceFamily(g.family))).toHaveLength(120);
    expect(CONTENT.gems.filter((g) => isElementalFamily(g.family))).toHaveLength(720);
  });

  it('every realm has six families of 20 in its columns, 120 gems', () => {
    expect(ELEMENTAL_FAMILIES).toEqual(REALMS.flatMap((r) => REALM_FAMILIES[r]));
    for (const r of REALMS) {
      expect(REALM_FAMILIES[r]).toHaveLength(6);
      expect(REALM_FAMILIES[r]).toContain(REALM_FAMILY[r]);
      const fams: readonly (string | null)[] = REALM_FAMILIES[r];
      expect(CONTENT.gems.filter((g) => fams.includes(g.family))).toHaveLength(GEMS_PER_REALM);
      for (const f of REALM_FAMILIES[r]) expect(realmOfFamily(f)).toBe(r);
      expect(REALM_FAMILIES[r].map(pairedSurfaceFamily)).toEqual([...SURFACE_FAMILIES]);
    }
    // The first-build pairs hold.
    for (const def of CONTENT.realms)
      expect(pairedSurfaceFamily(REALM_FAMILY[def.id])).toBe(def.pairedFamily);
  });

  it('placeholder gems keep their final slot ids; real gems are never flagged', () => {
    for (const g of CONTENT.gems.filter((x) => x.placeholder)) {
      const f = g.family as ElementalFamily;
      expect(g.id).toMatch(new RegExp(`^${f}-${g.rarity}-[1-6]$`));
      expect(Object.values(REALM_FAMILY)).not.toContain(f);
    }
    // R1-R6 replace whole families: at most 600 placeholders, a whole number of families.
    const placeholders = CONTENT.gems.filter((g) => g.placeholder).length;
    expect(placeholders).toBeLessThanOrEqual(600);
    expect(placeholders % 20).toBe(0);
  });

  it('every family name is unique and a family socket element resolves per realm', () => {
    expect(new Set(Object.values(FAMILY_NAMES)).size).toBe(FAMILIES.length);
    for (const r of REALMS) {
      const names = REALM_FAMILIES[r].map((f) => focusElementFor(CONTENT, f)?.name);
      expect(new Set(names).size).toBe(1);
      expect(names[0]).toBeTruthy();
    }
    expect(focusElementFor(CONTENT, 'ember')?.name).toBe('Scorch');
    expect(focusElementFor(CONTENT, null)).toBeUndefined();
  });

  it('elemental gems come after every surface gem and relic', () => {
    const first = CONTENT.gems.findIndex((g) => isElementalFamily(g.family));
    expect(first).toBe(133);
  });

  it('every elemental family has 6/5/4/3/1/1, one Mythic, and uses an elemental cut', () => {
    for (const family of ELEMENTAL_FAMILIES) {
      const gems = CONTENT.gems.filter((g) => g.family === family);
      for (const rarity of RARITIES)
        expect(gems.filter((g) => g.rarity === rarity).length, `${family}.${rarity}`).toBe(
          GEMS_PER_FAMILY_BY_RARITY[rarity],
        );
      expect(gems.some((g) => ['droplet', 'spire', 'ingot'].includes(g.cut))).toBe(true);
    }
  });

  it('surface gems never use the elemental cuts', () => {
    for (const g of CONTENT.gems)
      if (!isElementalFamily(g.family)) expect(SURFACE_CUTS, g.id).toContain(g.cut);
  });

  it('every family has 6/5/4/3/1/1', () => {
    for (const family of SURFACE_FAMILIES) {
      for (const rarity of RARITIES) {
        const n = CONTENT.gems.filter((g) => g.family === family && g.rarity === rarity).length;
        expect(n, `${family}.${rarity}`).toBe(GEMS_PER_FAMILY_BY_RARITY[rarity]);
      }
    }
  });

  it('has no duplicate ids or names', () => {
    const ids = CONTENT.gems.map((g) => g.id);
    const names = CONTENT.gems.map((g) => g.name);
    expect(new Set(ids).size).toBe(ids.length);
    expect(new Set(names).size).toBe(names.length);
  });

  it('uses all 8 surface cuts (elemental cuts arrive with E1)', () => {
    const used = new Set(CONTENT.gems.map((g) => g.cut));
    for (const cut of SURFACE_CUTS) expect(used.has(cut), cut).toBe(true);
  });

  it('every relic is mythic with a unique known effect', () => {
    const effects = new Set(CONTENT.relicEffects.map((e) => e.id));
    const seen = new Set<string>();
    for (const r of CONTENT.gems.filter((g) => g.family === null)) {
      expect(r.rarity).toBe('mythic');
      expect(r.relicEffect).toBeDefined();
      expect(effects.has(r.relicEffect!)).toBe(true);
      expect(seen.has(r.relicEffect!)).toBe(false);
      seen.add(r.relicEffect!);
    }
    expect(CONTENT.relicEffects).toHaveLength(13);
  });
});

describe('packs', () => {
  it('defines all 5 tiers in order with weights summing to 1', () => {
    expect(CONTENT.packs.map((p) => p.id)).toEqual([...PACK_TIERS]);
    for (const p of CONTENT.packs) {
      const sum = RARITIES.reduce((a, r) => a + p.weights[r], 0);
      expect(sum).toBeCloseTo(1, 9);
    }
  });

  it('matches the design doc guarantees and pity', () => {
    const by = (id: PackTier): PackTierDef => {
      const p = CONTENT.packs.find((x) => x.id === id);
      if (!p) throw new Error(`missing pack ${id}`);
      return p;
    };
    expect(by('rough').guaranteedMinRarity).toBeUndefined();
    expect(by('polished').guaranteedMinRarity).toBe('rare');
    expect(by('brilliant').guaranteedMinRarity).toBe('rare');
    expect(by('royal').guaranteedMinRarity).toBe('epic');
    expect(by('brilliant').pity).toEqual({ rarity: 'legendary', packs: 60 });
    expect(by('royal').pity).toEqual({ rarity: 'mythic', packs: 80 });
    expect(by('relic').relicSlots).toBe(1);
    expect(by('relic').price).toEqual({ currency: 'keys', amount: 3 });
    expect(by('relic').unlock).toEqual({ kind: 'refine', count: 1 });
  });

  it('prices and gem counts rise with tier', () => {
    // The five surface tiers; the Elemental tier is priced against realm income (E9).
    const dust = CONTENT.packs.filter((p) => p.price.currency === 'dust' && p.id !== 'elemental');
    for (let i = 1; i < dust.length; i++) {
      const cur = dust[i]!;
      const prev = dust[i - 1]!;
      expect(cur.price.amount).toBeGreaterThan(prev.price.amount);
      expect(cur.gemsPerPack).toBeGreaterThan(prev.gemsPerPack);
    }
  });
});

describe('upgrades and perks', () => {
  it('every tree has nodes with a single root', () => {
    for (const tree of TREES) {
      const nodes = CONTENT.upgrades.filter((u) => u.tree === tree);
      expect(nodes.length).toBeGreaterThanOrEqual(4);
      expect(nodes.filter((u) => !u.requires)).toHaveLength(1);
    }
  });

  it('matches the design doc base costs', () => {
    const cost = Object.fromEntries(CONTENT.upgrades.map((u) => [u.id, u.baseCost]));
    expect(cost).toMatchObject({
      'deeper-shafts': 5,
      'second-mine': 50,
      'steady-hands': 10,
      'rich-veins': 300,
      'bulk-discount': 8,
      'extra-slot': 400,
      'lucky-cut': 25,
      'quick-tear': 15,
      'auto-opener': 1000,
      'fine-grinder': 12,
      'crafting-bench': 200,
      'cheaper-craft': 150,
      'star-polish': 800,
    });
  });

  it('defines the 7 Phase 1 Prism perks and the 4 automation perks', () => {
    expect(CONTENT.prismPerks.map((p) => p.id)).toEqual([
      'head-start',
      'prism-light',
      'long-shift',
      'night-crew',
      'skip-the-rough',
      'clear-cut',
      'auto-opener-mk2',
      'auto-challenge',
      'foreman',
      'deep-start',
      'quartermaster',
    ]);
  });
});

describe('sets', () => {
  it('has 3 sets per family plus Rainbow, Museum, a Spectrum and Treasury per realm, Concord and Atlas', () => {
    expect(CONTENT.sets).toHaveLength(FAMILIES.length * 3 + 4 + REALMS.length * 2);
    expect(CONTENT.sets).toHaveLength(20 + REALMS.length * SETS_PER_REALM + 2);
    for (const r of REALMS) {
      expect(CONTENT.sets.find((s) => s.id === `${r}-spectrum`)?.condition).toEqual({
        kind: 'realmSpectrum',
        realm: r,
      });
      expect(CONTENT.sets.find((s) => s.id === `${r}-treasury`)?.effect).toBe(`${r}-sigil`);
    }
    for (const id of ['rainbow', 'museum', 'concord', 'atlas'])
      expect(CONTENT.sets.some((s) => s.id === id)).toBe(true);
    for (const family of FAMILIES) {
      expect(CONTENT.sets.some((s) => s.id === `${family}-commons`)).toBe(true);
      expect(CONTENT.sets.some((s) => s.id === `${family}-rares`)).toBe(true);
      expect(CONTENT.sets.some((s) => s.id === `${family}-complete`)).toBe(true);
    }
  });

  it('every set effect is in SET_EFFECT_IDS', () => {
    for (const s of CONTENT.sets) expect(SET_EFFECT_IDS).toContain(s.effect);
  });
});

describe('validation rejects bad content', () => {
  it('rejects duplicate gem ids', () => {
    const gem = CONTENT.gems[0]!;
    const issues = validateContent({ ...CONTENT, gems: [...CONTENT.gems, gem] });
    expect(issues.some((i) => i.message === 'duplicate id')).toBe(true);
  });

  it('rejects pack weights that do not sum to 1', () => {
    const [rough, ...rest] = CONTENT.packs as [PackTierDef, ...PackTierDef[]];
    const issues = validateContent({
      ...CONTENT,
      packs: [{ ...rough, weights: { ...rough.weights, common: 0.5 } }, ...rest],
    });
    expect(issues).toHaveLength(1);
  });

  it('rejects a family with the wrong rarity split', () => {
    const issues = validateContent({ ...CONTENT, gems: CONTENT.gems.slice(1) });
    expect(issues.some((i) => i.path === 'gems.ember.common')).toBe(true);
  });

  it('checkCatalog rejects bad colours and duplicate names', () => {
    const [a, b, ...rest] = CONTENT.gems as [GemDef, GemDef, ...GemDef[]];
    const issues = checkCatalog({
      ...CONTENT,
      gems: [{ ...a, colors: ['red', '#fff'] }, { ...b, name: a.name }, ...rest],
    });
    expect(issues.some((i) => i.message.startsWith('bad colour'))).toBe(true);
    expect(issues.some((i) => i.message.startsWith('duplicate name'))).toBe(true);
  });
});
