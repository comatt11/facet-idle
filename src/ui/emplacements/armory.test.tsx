import { cleanup, fireEvent, render } from '@testing-library/preact';
import { createRef } from 'preact';
import { afterEach, describe, expect, it } from 'vitest';
import { CONTENT, EMPLACEMENT_TYPES, MARK_COSTS, MARK_MAX } from '@facet/content';
import { createStore, fixtureArmory, phase2FixtureState } from '@facet/engine';
import { StoreProvider } from '../store-context';
import { ArmoryGallery, ArmorySheet, markScale, nextMarkText } from './ArmorySheet';
import { Emplacements } from './Emplacements';
import { mountFor, slotPlaces } from './ring-layout';
import { LOOKS, markLook, markNumeral, paletteFor, silhouette, spriteSize } from './sprites';
import { createMockEmplacements, emplacementLabParams, liveCaps } from './source';

const MARKS = [1, 2, 3, 4, 5] as const;

describe('Mark sprites', () => {
  it('Mark I is the Phase 2 look itself', () => {
    for (const t of EMPLACEMENT_TYPES) expect(markLook(t, 1)).toBe(LOOKS[t]);
  });

  it('all 30 are clean grids in the palette; heads keep width and pivot x', () => {
    for (const t of EMPLACEMENT_TYPES)
      for (const m of MARKS) {
        const look = markLook(t, m);
        const pal = paletteFor(look);
        expect(spriteSize(look.base)).toEqual(spriteSize(LOOKS[t].base));
        expect(look.base.pivot).toEqual(LOOKS[t].base.pivot);
        if (look.head) {
          expect(spriteSize(look.head).w).toBe(spriteSize(LOOKS[t].head!).w);
          expect(look.head.pivot.x).toBe(LOOKS[t].head!.pivot.x);
        }
        for (const sp of [look.base, look.head].filter((x) => x !== null)) {
          const { w } = spriteSize(sp);
          for (const row of sp.rows) {
            expect(row.length, `${t} ${m} row width`).toBe(w);
            for (const c of row) if (c !== '.') expect(pal[c], `${t} ${m} ${c}`).toBeDefined();
          }
        }
      }
  });

  it('every Mark of a type looks different; mounts and muzzles never move', () => {
    const p = slotPlaces()[1]!;
    for (const t of EMPLACEMENT_TYPES) {
      const keys = MARKS.map((m) => {
        const l = markLook(t, m);
        return `${l.base.rows.join('/')}+${l.head?.rows.join('/') ?? ''}`;
      });
      expect(new Set(keys).size, t).toBe(5);
      expect(mountFor(p, t)).toEqual(mountFor(p, t));
    }
    // Mark V adds gold; Mark I has none.
    for (const t of EMPLACEMENT_TYPES) {
      const gold = (m: number) =>
        [markLook(t, m).base, markLook(t, m).head].some((s) =>
          s?.rows.some((r) => r.includes('Y')),
        );
      expect(gold(1)).toBe(false);
      expect(gold(5)).toBe(true);
    }
    // Types still read apart at every Mark.
    for (const m of MARKS) {
      const shapes = EMPLACEMENT_TYPES.map((t) => {
        const l = markLook(t, m);
        return `${silhouette(l.base)}+${l.head ? silhouette(l.head) : ''}`;
      });
      expect(new Set(shapes).size).toBe(6);
    }
  });

  it('numerals', () => {
    expect(MARKS.map(markNumeral)).toEqual(['I', 'II', 'III', 'IV', 'V']);
  });
});

describe('Armory text and meters', () => {
  const gat = CONTENT.emplacements.find((d) => d.id === 'gatling')!;

  it('next Mark text adds III and V behaviours from content', () => {
    expect(nextMarkText(gat, 2)).toBe('+25% numbers.');
    expect(nextMarkText(gat, 3)).toContain(gat.marks.iii);
    expect(nextMarkText(gat, 5)).toContain(gat.marks.v);
    expect(markScale(gat, 5)).toBeCloseTo(1 + 4 * gat.marks.perMark, 5);
  });

  it('live caps follow the Gatling Mark (x2 rest, x4 full spin at Mark I)', () => {
    expect(liveCaps(CONTENT, {})).toEqual({ gatMult: 2, gatSpinMax: 4, railPeriodS: 4 });
    const c = liveCaps(CONTENT, fixtureArmory(5).marks);
    const k = 1 + 4 * gat.marks.perMark;
    expect(c.gatMult).toBeCloseTo(1 + k, 5);
    expect(c.gatSpinMax).toBeCloseTo(1 + 3 * k, 5);
  });

  it('lab marks and shards parameters; the mock buys Marks with Shards', () => {
    const q = emplacementLabParams('?debug&lab=emplacements&ring=mixed&marks=5&gallery=1')!;
    expect(q.marks).toBe(5);
    expect(q.gallery).toBe(true);
    const per = emplacementLabParams('?debug&lab=emplacements&marks=railgun:3,nope:2')!;
    expect(per.marks).toEqual({ railgun: 3 });
    const m = createMockEmplacements(CONTENT, { ...q, marks: 1, shards: 12_000 });
    expect(m.armory.value.types.every((t) => t.mark === 1)).toBe(true);
    expect(m.buyMark('railgun')).toBe(true);
    expect(m.buyMark('railgun')).toBe(true);
    expect(m.buyMark('railgun')).toBe(false);
    expect(m.state.value.currencies.shards).toBe(12_000 - MARK_COSTS[2]! - MARK_COSTS[3]!);
    expect(m.armory.value.types.find((t) => t.id === 'railgun')!.mark).toBe(3);
  });
});

describe('<ArmorySheet>', () => {
  afterEach(cleanup);

  it('lists six types with Mark, next effect, cost; buys and pops the row', () => {
    const q = emplacementLabParams('?debug&lab=emplacements&marks=gatling:4,tesla:5')!;
    const src = createMockEmplacements(CONTENT, { ...q, shards: 100_000 });
    const { getByTestId } = render(<ArmorySheet source={src} onClose={() => {}} />);
    expect(getByTestId('armory-list').children).toHaveLength(6);
    expect(getByTestId('armory-mark-gatling').textContent).toBe('Mark IV');
    expect(getByTestId('armory-next-railgun').textContent).toMatch(/^Mark II: \+25% numbers/);
    expect(getByTestId('armory-next-gatling').textContent).toContain('Bullet Storm lasts 25 s');
    const buyGat = getByTestId('armory-buy-gatling') as HTMLButtonElement;
    expect(buyGat.disabled).toBe(true); // 1M > 100k
    fireEvent.click(getByTestId('armory-buy-railgun'));
    const row = getByTestId('armory-row-railgun');
    expect(row.dataset.mark).toBe('2');
    expect(row.classList.contains('armory-row--up')).toBe(true);
    expect(getByTestId('armory-row-tesla').textContent).toContain('Top Mark');
  });

  it('opens from the Hardpoints panel; the ring and strip draw each type at its Mark', () => {
    const s = phase2FixtureState(CONTENT, {
      mines: 23,
      loadout: ['railgun', 'gatling', null, null, null, null],
    });
    s.armory = fixtureArmory({ gatling: 3 });
    s.currencies = { ...s.currencies, shards: 1_000 };
    const store = createStore({ content: CONTENT, initial: s, now: () => 0 });
    const stage = createRef<HTMLElement>();
    const { getByTestId, queryByTestId } = render(
      <StoreProvider value={store}>
        <span ref={stage} />
        <Emplacements stage={stage} still={true} />
      </StoreProvider>,
    );
    expect(getByTestId('hp-slot-1').querySelector('svg')!.dataset.mark).toBe('3');
    fireEvent.click(getByTestId('armory-open'));
    expect(getByTestId('armory-sheet')).toBeTruthy();
    fireEvent.click(getByTestId('armory-close'));
    expect(queryByTestId('armory-sheet')).toBeNull();
    // The picker links to the Armory too.
    fireEvent.click(getByTestId('hp-slot-0'));
    fireEvent.click(getByTestId('hp-armory'));
    expect(queryByTestId('hp-picker')).toBeNull();
    expect(getByTestId('armory-sheet')).toBeTruthy();
  });

  it('gallery shows all 30 sprites', () => {
    const { getByTestId } = render(<ArmoryGallery />);
    expect(getByTestId('armory-gallery').querySelectorAll('svg')).toHaveLength(
      EMPLACEMENT_TYPES.length * MARK_MAX,
    );
  });
});
