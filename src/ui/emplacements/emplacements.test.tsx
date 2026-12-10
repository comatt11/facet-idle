import { cleanup, fireEvent, render } from '@testing-library/preact';
import { createRef } from 'preact';
import { afterEach, describe, expect, it } from 'vitest';
import { CONTENT, EMPLACEMENT_TYPES, HARDPOINT_COUNT } from '@facet/content';
import { createStore, phase2FixtureState } from '@facet/engine';
import { StoreProvider } from '../store-context';
import { STAGE } from '../screens/turret-layout';
import { Emplacements, ringSignature } from './Emplacements';
import { strengthWhy } from './HardpointPicker';
import { HIT_RADIUS, HP_PIXEL, mountFor, slotPlaces } from './ring-layout';
import { LOOKS, paletteFor, silhouette, spriteSize } from './sprites';
import { createMockEmplacements, emplacementLabParams, previewStrength } from './source';

describe('hardpoint sprites', () => {
  it('every sprite is a clean grid in the palette', () => {
    for (const t of EMPLACEMENT_TYPES) {
      const look = LOOKS[t];
      const pal = paletteFor(look);
      for (const sp of [look.base, look.head].filter((x) => x !== null)) {
        const { w } = spriteSize(sp);
        for (const row of sp.rows) {
          expect(row.length, `${t} row width`).toBe(w);
          for (const c of row) if (c !== '.') expect(pal[c], `${t} colour ${c}`).toBeDefined();
        }
      }
    }
  });

  it('the six types have distinct silhouettes', () => {
    const shapes = EMPLACEMENT_TYPES.map((t) => {
      const l = LOOKS[t];
      return `${silhouette(l.base)}+${l.head ? silhouette(l.head) : ''}`;
    });
    expect(new Set(shapes).size).toBe(EMPLACEMENT_TYPES.length);
    expect(new Set(EMPLACEMENT_TYPES.map((t) => LOOKS[t].accent)).size).toBe(6);
  });
});

describe('ring layout', () => {
  const places = slotPlaces();

  it('six slots, neighbours adjacent on screen, all inside the stage at 3x', () => {
    expect(places).toHaveLength(HARDPOINT_COUNT);
    const d = (a: number, b: number) =>
      Math.hypot(places[a]!.x - places[b]!.x, places[a]!.y - places[b]!.y);
    for (let i = 0; i < HARDPOINT_COUNT; i++) {
      expect(d(i, (i + 1) % 6)).toBeLessThan(d(i, (i + 3) % 6));
      for (const t of EMPLACEMENT_TYPES) {
        const m = mountFor(places[i]!, t);
        const b = spriteSize(LOOKS[t].base);
        expect(m.bx).toBeGreaterThanOrEqual(-STAGE.w / 2);
        expect(m.bx + b.w * HP_PIXEL).toBeLessThanOrEqual(STAGE.w / 2);
        expect(m.by).toBeGreaterThanOrEqual(-STAGE.h / 2);
        expect(m.by + b.h * HP_PIXEL).toBeLessThanOrEqual(STAGE.h / 2);
        expect(Math.hypot(m.hx, m.hy)).toBeCloseTo(HIT_RADIUS, 5);
      }
    }
  });

  it('aimed heads point at the gem; mortars on the sides tilt up to lob', () => {
    const lancer = mountFor(places[1]!, 'lancer');
    const toGem = Math.atan2(-lancer.py, -lancer.px);
    expect(lancer.aim).toBeCloseTo(toGem, 5);
    const mortar = mountFor(places[1]!, 'mortar');
    expect(Math.sin(mortar.aim)).toBeLessThan(0);
    expect(Math.cos(mortar.aim)).toBeLessThan(0);
  });
});

describe('lab source', () => {
  it('parses the lab query', () => {
    expect(emplacementLabParams('?foo')).toBeNull();
    expect(emplacementLabParams('?lab=emplacements')).toBeNull();
    const p = emplacementLabParams('?debug&lab=emplacements&ring=boss&open=3&prisms=7')!;
    expect(p.loadout).toEqual(['lancer', 'resonator', 'lancer', null, null, null]);
    expect(p.open).toBe(3);
    expect(p.prisms).toBe(7);
    const q = emplacementLabParams('?debug&lab=mine&ring=gatling,-,nope,mortar&unlocked=start')!;
    expect(q.loadout).toEqual(['gatling', null, null, 'mortar', null, null]);
    expect(q.unlocked).toEqual(['lancer', 'gatling']);
  });

  it('places only open slots and unlocked types; Prism unlock needs depth and Prisms', () => {
    const m = createMockEmplacements(CONTENT, {
      loadout: [],
      open: 2,
      unlocked: ['lancer', 'gatling'],
      depth: 120,
      prisms: 10,
    });
    expect(m.place(0, 'lancer')).toBe(true);
    expect(m.place(2, 'lancer')).toBe(false);
    expect(m.place(1, 'mortar')).toBe(false);
    expect(m.view.value.hardpoints[0]!.type).toBe('lancer');
    expect(m.unlock('prism-lance')).toBe(true);
    expect(m.state.value.currencies.prisms).toBe(4);
    expect(m.view.value.unlocked).toContain('prism-lance');
    m.openNext();
    expect(m.view.value.openCount).toBe(3);
  });

  it('previews copy strength and Resonator boosts, and explains them', () => {
    const s = phase2FixtureState(CONTENT, {
      mines: 30,
      loadout: ['lancer', 'resonator', null, null, null, null],
    });
    expect(previewStrength(s, CONTENT, 2, 'gatling')).toBeCloseTo(1.5, 5);
    expect(previewStrength(s, CONTENT, 3, 'lancer')).toBeCloseTo(0.7, 5);
    const store = createStore({ content: CONTENT, initial: s, now: () => 0 });
    const hp = store.derived.emplacements.value.hardpoints;
    expect(strengthWhy(hp, 2, 'lancer', 'Lancer')).toBe('2nd Lancer, Resonator next door');
    expect(strengthWhy(hp, 4, 'gatling', 'Gatling')).toBe('');
  });
});

describe('<Emplacements>', () => {
  afterEach(cleanup);

  const mount = (still = false) => {
    const s = phase2FixtureState(CONTENT, {
      mines: 23,
      loadout: ['lancer', 'gatling', null, null, null, null],
      unlocked: ['lancer', 'gatling', 'mortar', 'prospector', 'resonator'],
    });
    const store = createStore({ content: CONTENT, initial: s, now: () => 0 });
    const stage = createRef<HTMLElement>();
    const r = render(
      <StoreProvider value={store}>
        <span ref={stage} class="mine__stage" data-testid="stage" />
        <Emplacements stage={stage} still={still} />
      </StoreProvider>,
    );
    return { ...r, store };
  };

  it('draws the ring in the stage and a strip of six slots', () => {
    const { getByTestId, getAllByRole } = mount();
    const ring = getByTestId('hp-ring');
    expect(getByTestId('stage').contains(ring)).toBe(true);
    expect(ring.dataset.open).toBe('4');
    expect(ring.dataset.loadout).toBe('lancer,gatling,-,-,-,-');
    const slots = getAllByRole('button').filter((b) => b.dataset.testid?.startsWith('hp-slot-'));
    expect(slots).toHaveLength(6);
    expect(slots[4]!.getAttribute('aria-label')).toMatch(/opens at 25 turrets/);
    expect(getByTestId('hp-battery').textContent).toMatch(/Gatling spin-up/);
  });

  it('picker places a turret through the store and shows locked Prism Lance', () => {
    const { getByTestId, queryByTestId, store } = mount();
    fireEvent.click(getByTestId('hp-slot-2'));
    expect(getByTestId('hp-picker')).toBeTruthy();
    expect(getByTestId('hp-preview-lancer').textContent).toMatch(/70% strength/);
    const unlock = getByTestId('hp-unlock-prism-lance') as HTMLButtonElement;
    expect(unlock.disabled).toBe(true);
    fireEvent.click(getByTestId('hp-place-mortar'));
    expect(store.state.value.emplacements.loadout[2]).toBe('mortar');
    expect(queryByTestId('hp-picker')).toBeNull();
    expect(getByTestId('hp-ring').dataset.loadout).toBe('lancer,gatling,mortar,-,-,-');
  });

  it('ring tap spots stop the Mine tap and open the picker; reduced motion draws still', () => {
    const { getByTestId } = mount(true);
    expect(getByTestId('hp-ring').classList.contains('hp-ring--still')).toBe(true);
    const spot = getByTestId('hp-ring-slot-0');
    const down = new Event('pointerdown', { bubbles: true, cancelable: true });
    let reached = false;
    getByTestId('stage').addEventListener('pointerdown', () => (reached = true));
    spot.dispatchEvent(down);
    expect(reached).toBe(false);
    fireEvent.click(spot);
    expect(getByTestId('hp-picker')).toBeTruthy();
    fireEvent.click(getByTestId('hp-clear'));
    expect(getByTestId('hp-ring').dataset.loadout).toBe('-,gatling,-,-,-,-');
  });

  it('ring signature ignores the live battery numbers', () => {
    const { store } = mount();
    const v = store.derived.emplacements.value;
    expect(ringSignature({ ...v, gatlingBonus: 0.9, lanceStacks: 12 })).toBe(ringSignature(v));
  });
});
