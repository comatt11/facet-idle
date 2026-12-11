import { describe, expect, it } from 'vitest';
import { render } from '@testing-library/preact';
import {
  CUTS,
  SURFACE_CUTS,
  SURFACE_FAMILIES,
  PACK_TIERS,
  RARITIES,
  GEMS_PER_FAMILY_BY_RARITY,
  validateContent,
} from '@facet/content';
import { cutGeometry } from './cuts';
import { FIXTURE_GEMS } from './fixtures';
import { Gem } from './Gem';
import { GemCard } from './GemCard';
import { Pack } from './Pack';
import { Gallery } from './gallery/Gallery';

describe('cut geometry', () => {
  it.each(CUTS)('%s has a closed outline, a table and facets inside the box', (cut) => {
    const g = cutGeometry(cut);
    expect(g.outline.length).toBeGreaterThanOrEqual(8);
    expect(g.table.length).toBe(g.outline.length);
    expect(g.facets.length).toBeGreaterThan(0);
    for (const f of g.facets) {
      expect(f.shade).toBeGreaterThanOrEqual(-1);
      expect(f.shade).toBeLessThanOrEqual(1);
      for (const [x, y] of f.points) {
        expect(x).toBeGreaterThanOrEqual(0);
        expect(x).toBeLessThanOrEqual(100);
        expect(y).toBeGreaterThanOrEqual(0);
        expect(y).toBeLessThanOrEqual(100);
      }
    }
    expect(g.centroid[0]).toBeGreaterThan(30);
    expect(g.centroid[0]).toBeLessThan(70);
  });
  it('is memoised', () => {
    expect(cutGeometry('round')).toBe(cutGeometry('round'));
  });
});

describe('fixture catalog', () => {
  it('has 132 gems at launch counts and passes validation', () => {
    expect(FIXTURE_GEMS).toHaveLength(132);
    for (const family of SURFACE_FAMILIES)
      for (const rarity of RARITIES)
        expect(FIXTURE_GEMS.filter((g) => g.family === family && g.rarity === rarity)).toHaveLength(
          GEMS_PER_FAMILY_BY_RARITY[rarity],
        );
    expect(FIXTURE_GEMS.filter((g) => g.family === null)).toHaveLength(12);
    const relicEffects = FIXTURE_GEMS.filter((g) => g.relicEffect).map((g) => ({
      id: g.relicEffect!,
      name: g.relicEffect!,
      description: '',
    }));
    expect(
      validateContent({
        gems: FIXTURE_GEMS,
        packs: [],
        upgrades: [],
        prismPerks: [],
        sets: [],
        relicEffects,
        achievements: [],
        lodeTraits: [],
        seals: [],
        commissions: [],
        emplacements: [],
        focusElements: [],
        realms: [],
        essencePerks: [],
      }),
    ).toEqual([]);
  });
  it('uses every cut', () => {
    const cuts = new Set(FIXTURE_GEMS.map((g) => g.cut));
    expect([...cuts].sort()).toEqual([...SURFACE_CUTS].sort());
  });
});

describe('components', () => {
  it.each(CUTS)('renders a %s gem with facets', (cut) => {
    const { container } = render(<Gem cut={cut} colors={['#123456', '#abcdef']} rarity="rare" />);
    const svg = container.querySelector('svg')!;
    expect(svg.getAttribute('data-cut')).toBe(cut);
    expect(svg.querySelectorAll('polygon').length).toBeGreaterThan(16);
    expect(svg.querySelector('defs')).toBeNull();
  });
  it('renders a silhouette with one polygon', () => {
    const { container } = render(<Gem cut="heart" colors={['#123456', '#abcdef']} silhouette />);
    expect(container.querySelectorAll('polygon')).toHaveLength(1);
  });
  it.each(PACK_TIERS)('renders the %s pack', (tier) => {
    const { container } = render(<Pack tier={tier} width={64} />);
    const svg = container.querySelector('svg.pack')!;
    expect(svg.getAttribute('data-tier')).toBe(tier);
    expect(svg.getAttribute('height')).toBe(String((64 * 4) / 3));
  });
  it('card shows rarity class, stars and NEW', () => {
    const gem = FIXTURE_GEMS.find((g) => g.rarity === 'legendary')!;
    const { container } = render(<GemCard gem={gem} stars={3} isNew />);
    expect(container.querySelector('.card--legendary')).not.toBeNull();
    expect(container.querySelectorAll('.stars__on')).toHaveLength(3);
    expect(container.querySelector('.card__new')).not.toBeNull();
  });
  it('gallery shows all 132 gems and 6 packs', () => {
    const { container } = render(<Gallery />);
    expect(container.querySelectorAll('[data-testid^="family-"] .card')).toHaveLength(132);
    // Five surface packs plus the Elemental placeholder (E0; E4 draws it per realm).
    expect(container.querySelectorAll('[data-testid="packs"] svg.pack')).toHaveLength(6);
  });
});

describe('Radiant', () => {
  it.each(CUTS)('%s renders the iridescent overlay and a white rim', (cut) => {
    const { container } = render(<Gem cut={cut} colors={['#123', '#456']} radiant />);
    const svg = container.querySelector('svg')!;
    expect(svg.classList.contains('gem--radiant')).toBe(true);
    expect(svg.querySelectorAll('.gem__radiant polygon').length).toBe(
      cutGeometry(cut).facets.length,
    );
  });

  it('silhouettes never show Radiant', () => {
    const { container } = render(<Gem cut="round" colors={['#123', '#456']} radiant silhouette />);
    expect(container.querySelector('.gem__radiant')).toBeNull();
  });

  it('gallery shows Radiant for all 8 cuts', () => {
    const { container } = render(<Gallery />);
    const row = container.querySelector('[data-testid="gallery-radiant"]')!;
    expect(row.querySelectorAll('.gem--radiant').length).toBe(CUTS.length);
  });
});
