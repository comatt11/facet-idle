import { describe, expect, it } from 'vitest';
import { CONTENT, validateContent } from './index';

describe('content', () => {
  it('placeholder content validates', () => {
    expect(validateContent(CONTENT)).toEqual([]);
  });

  it('rejects duplicate gem ids', () => {
    const gem = {
      id: 'x',
      name: 'X',
      family: 'ember' as const,
      rarity: 'common' as const,
      cut: 'round' as const,
      colors: ['#f00', '#800'] as const,
      flavor: '',
    };
    const issues = validateContent({ ...CONTENT, gems: [gem, gem] });
    expect(issues.some((i) => i.message === 'duplicate id')).toBe(true);
  });

  it('rejects pack weights that do not sum to 1', () => {
    const issues = validateContent({
      ...CONTENT,
      packs: [
        {
          id: 'rough',
          name: 'Rough',
          price: { currency: 'dust', amount: 10 },
          gemsPerPack: 3,
          relicSlots: 0,
          unlock: { kind: 'start' },
          weights: { common: 0.5, uncommon: 0.25, rare: 0.05, epic: 0, legendary: 0, mythic: 0 },
        },
      ],
    });
    expect(issues).toHaveLength(1);
  });
});
