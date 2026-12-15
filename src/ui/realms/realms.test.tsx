import { act, cleanup, fireEvent, render, waitFor } from '@testing-library/preact';
import { afterEach, describe, expect, it } from 'vitest';
import {
  CONTENT,
  ELEMENTAL_FAMILIES,
  REALMS,
  REALM_FAMILIES,
  SURFACE_FAMILIES,
  isElementalFamily,
} from '@facet/content';
import {
  createInitialState,
  createStore,
  fixtureRealmContent,
  realmFixtureState,
} from '@facet/engine';
import { elementalFamilyColor } from '../art';
import { CollectionView } from '../collection/CollectionScreen';
import { catalogIndex, scopedGemCount, stableCollection } from '../collection/collection-index';
import { goalLocation, goalsSegment } from '../nav';
import { GoalsScreen } from '../screens/GoalsScreen';
import { StoreProvider } from '../store-context';
import { RealmHudBadge } from './RealmHudBadge';
import { collectionRealm, filterFamilies, filterRealms } from './RealmFilter';
import { realmPowerRows } from './RealmPowerRows';
import { RealmsPanel } from './RealmsPanel';
import { prismsForEssence } from './realm-text';
import { gemInScope, realmsMet, setInScope, trackInScope } from './scope';
import { createMockRealms, realmLabParams, realmSourceFor } from './source';
import type { RealmLabParams } from './source';

const lab = (q: string): RealmLabParams => realmLabParams(`?debug&lab=realms&${q}`)!;
const panel = (q: string) => {
  const src = createMockRealms(CONTENT, lab(q));
  const store = createStore({ content: CONTENT });
  return {
    src,
    ...render(
      <StoreProvider value={store}>
        <RealmsPanel source={src} />
      </StoreProvider>,
    ),
  };
};

afterEach(() => {
  cleanup();
  collectionRealm.value = 'surface';
  goalsSegment.value = 'goals';
});

describe('realmLabParams', () => {
  it('needs ?debug&lab=realms and reads every parameter', () => {
    expect(realmLabParams('?lab=realms')).toBeNull();
    expect(realmLabParams('?debug&lab=mine')).toBeNull();
    expect(
      realmLabParams(
        '?debug&lab=realms&state=ice&sigils=fire,nope,water&essence=5&perks=seal-sense&seeds=0,300&owned=2',
      ),
    ).toEqual({
      state: 'ice',
      sigils: ['fire', 'water'],
      essence: 5,
      perks: ['seal-sense'],
      seeds: [0, 300],
      owned: 1,
    });
    expect(realmLabParams('?debug&lab=realms&state=lava')!.state).toBe('ready');
  });
});

describe('RealmsPanel', () => {
  it('locked: unlock track, missing sets, sealed gates, no perks', () => {
    const { getByTestId, queryByTestId, getAllByText } = panel('state=near');
    expect(getByTestId('realm-sets').textContent).toMatch(/^Sets \d+\/20$/);
    expect(getByTestId('realm-missing').textContent).toContain('Museum');
    expect(getAllByText('Sealed')).toHaveLength(6);
    expect(queryByTestId('essence-perks')).toBeNull();
    fireEvent.click(getByTestId('realm-gate-fire'));
    expect(getByTestId('attune-block').textContent).toContain('Complete all 20 sets');
    expect((getByTestId('confirm-sheet-confirm') as HTMLButtonElement).disabled).toBe(true);
  });

  it('ready: first Attune is free and moves the player into the realm', () => {
    const { src, getByTestId } = panel('state=ready');
    expect(getByTestId('realm-here').textContent).toContain('Surface');
    expect(getByTestId('realm-gain').textContent).toBe('Free');
    fireEvent.click(getByTestId('realm-gate-water'));
    expect(getByTestId('attune-gain').textContent).toContain('first Attune is free');
    fireEvent.click(getByTestId('confirm-sheet-confirm'));
    const r = src.state.value.realm;
    expect(r.current).toBe('water');
    expect(r.attunes).toBe(1);
    expect(r.visited).toEqual(['water']);
    expect(src.state.value.currencies.prisms).toBe(0);
    expect(getByTestId('realm-here').textContent).toContain('Water realm');
    expect(getByTestId('realm-gate-water').className).toContain('realm-gate--here');
    expect(src.view.value.cycleScore).toBe(0);
  });

  it('attuned without Essence gain: Attune is blocked and says what it needs', () => {
    const { getByTestId } = panel('state=fire&sigils=ice');
    expect(getByTestId('realm-rules').textContent).toContain('Burn 100%');
    expect(getByTestId('realm-rules').textContent).toContain('Freeze 25%');
    expect(getByTestId('realm-next-essence').textContent).toContain(
      `${prismsForEssence(1)} Prisms`,
    );
    fireEvent.click(getByTestId('realm-gate-nature'));
    expect(getByTestId('attune-block').textContent).toContain('pays Essence');
  });

  it('buys an Essence perk once', () => {
    const { src, getByTestId } = panel('state=fire&essence=3');
    fireEvent.click(getByTestId('essence-buy-seal-sense'));
    expect(src.state.value.realm.essence).toBe(1);
    expect(getByTestId('essence-perk-seal-sense').textContent).toContain('Owned');
    expect((getByTestId('essence-buy-sixth-star') as HTMLButtonElement).disabled).toBe(true);
  });

  it('shows Seeds when growing or ripe', () => {
    const { getByTestId } = panel('state=nature&seeds=0,120,300');
    expect(getByTestId('realm-seeds').textContent).toContain('2 growing, 1 ripe');
  });
});

describe('Collection realm filter', () => {
  const content = fixtureRealmContent(CONTENT);
  it('lists realms met or with an owned gem, and maps choices to families', () => {
    const s = realmFixtureState(content, { state: 'fire', sigils: ['metal'] });
    const realms = filterRealms(content, s.collection, ['fire']);
    expect(realms).toEqual(['fire', 'metal']);
    const surfaceOnly = {
      ...content,
      gems: content.gems.filter((g) => !isElementalFamily(g.family)),
    };
    expect(filterRealms(surfaceOnly, s.collection, ['fire'])).toEqual([]);
    expect(filterFamilies('surface', realms)).toEqual(SURFACE_FAMILIES);
    expect(filterFamilies('metal', realms)).toEqual(REALM_FAMILIES.metal);
    expect(filterFamilies('metal', realms)).toHaveLength(6);
    expect(filterFamilies('water', realms)).toEqual(SURFACE_FAMILIES);
  });
});

describe('realmPowerRows', () => {
  const content = fixtureRealmContent(CONTENT);
  it('nothing on the surface without Sigils', () => {
    expect(realmPowerRows(createInitialState({ now: 0, seed: 1 }), CONTENT)).toEqual([]);
  });
  it('rule, paired mastery and Sigils while attuned', () => {
    const s = realmFixtureState(content, { state: 'fire', sigils: ['fire', 'water'] });
    const rows = realmPowerRows(s, content);
    expect(rows.map((r) => r.id)).toEqual(['realmRule', 'pairedMastery', 'sigils']);
    expect(rows[0]!.label).toBe('Realm rule: Burn');
    expect(rows[1]!.detail).toBe('Surface mastery in the matching Fire layers (average)');
    expect(rows[2]).toMatchObject({ value: '2/6', detail: 'Flow at 25%' });
  });
});

describe('live wiring', () => {
  it('Goals hides Realms until 15 sets, then shows it; Next-up lands there', () => {
    const store = createStore({ content: CONTENT });
    const { queryByTestId, getByTestId } = render(
      <StoreProvider value={store}>
        <GoalsScreen />
      </StoreProvider>,
    );
    expect(queryByTestId('goals-seg-realms')).toBeNull();
    void act(() => store.actions.replaceState(realmFixtureState(CONTENT, { state: 'ready' })));
    expect(goalLocation('realms')).toEqual({ screen: 'goals', segment: 'realms' });
    void act(() => {
      fireEvent.click(getByTestId('goals-seg-realms'));
    });
    getByTestId('realm-cycle');
    getByTestId('realms-ready');
  });

  it('HUD badge shows the realm and Essence once attuned', () => {
    const store = createStore({ content: CONTENT });
    const src = realmSourceFor(store, '');
    expect(src.lab).toBe(false);
    const { queryByTestId, getByTestId } = render(
      <StoreProvider value={store}>
        <RealmHudBadge />
      </StoreProvider>,
    );
    expect(queryByTestId('hud-realm')).toBeNull();
    void act(() =>
      store.actions.replaceState(realmFixtureState(CONTENT, { state: 'sand', essence: 4 })),
    );
    expect(getByTestId('hud-realm').textContent).toContain('Sand');
    expect(getByTestId('hud-essence').textContent).toContain('4');
  });
});

describe('scope: elemental catalogue before and after meeting a realm', () => {
  const content = fixtureRealmContent(CONTENT);
  const surface = content.gems.filter((g) => !isElementalFamily(g.family)).length;
  it('counts the surface only until a realm is met', () => {
    const ready = realmFixtureState(content, { state: 'ready' });
    expect(realmsMet(ready, content)).toEqual([]);
    expect(content.gems.filter((g) => gemInScope(g, [])).length).toBe(surface);
    expect(content.sets.filter((s) => setInScope(s, [])).length).toBe(20);
    expect(trackInScope('realms', createInitialState({ now: 0, seed: 1 }))).toBe(false);
    expect(trackInScope('realms', ready)).toBe(true);
    const fire = realmFixtureState(content, { state: 'fire', sigils: ['metal'] });
    const met = realmsMet(fire, content);
    expect(met.sort()).toEqual(['fire', 'metal']);
    // Schema 8: 120 gems and 20 sets per met realm, plus Concord and Atlas.
    expect(content.gems.filter((g) => gemInScope(g, met)).length).toBe(surface + 240);
    expect(content.sets.filter((s) => setInScope(s, met)).length).toBe(20 + 40 + 2);
  });
});

describe('R8: six families per realm on the Realms screen and in the Collection', () => {
  const content = fixtureRealmContent(CONTENT);

  it('gate cards show n/120, six family segments and Spectrum progress', () => {
    const { getByTestId } = panel('state=fire&owned=0.5&sigils=water');
    const fire = getByTestId('realm-gate-fire');
    expect(getByTestId('realm-gate-count-fire').textContent).toMatch(/^\d+\/120 gems$/);
    expect(fire.querySelectorAll('.realm-gate__seg')).toHaveLength(6);
    expect(getByTestId('realm-gate-spectrum-fire').textContent).toMatch(/^Spectrum (\d\/6|✓)$/);
    expect(getByTestId('realm-gate-count-ice').textContent).toBe('0/120 gems');
    expect(getByTestId('realm-gate-spectrum-ice').textContent).toBe('Spectrum 0/6');
  });

  it('Attune sheet lists the six families with their surface columns and the Treasury Sigil', () => {
    const { getByTestId } = panel('state=ready');
    fireEvent.click(getByTestId('realm-gate-ice'));
    const fams = getByTestId('attune-families');
    expect(fams.querySelectorAll('li')).toHaveLength(6);
    expect(fams.textContent).toContain('Rime');
    expect(fams.querySelector('li:last-child')!.getAttribute('title')).toBe('Pairs with Lumen');
    expect(getByTestId('attune-gems').textContent).toBe('0/120');
    expect(getByTestId('attune-sigil').textContent).toMatch(/^Complete .+ \(all 120 gems\)$/);
  });

  it('the Collection shows a realm as six family sections with Spectrum and Treasury', async () => {
    const s = realmFixtureState(content, { state: 'fire', realmOwned: 0.5 });
    collectionRealm.value = 'fire';
    const { container, getByTestId } = render(
      <CollectionView content={content} collection={s.collection} realms={['fire']} />,
    );
    await waitFor(() => expect(container.querySelector('.family--pending')).toBeNull());
    const sections = [...container.querySelectorAll<HTMLElement>('section.family')];
    expect(sections.map((x) => x.dataset.family)).toEqual([...REALM_FAMILIES.fire]);
    expect(container.querySelectorAll('section.family .gem-card')).toHaveLength(120);
    expect(sections[1]!.style.getPropertyValue('--family-color')).toMatch(/^hsl\(/);
    expect(getByTestId('realm-spectrum').textContent).toMatch(/\d+\/6|Complete/);
    expect(getByTestId('realm-treasury').textContent).toMatch(/\d+\/120|Complete/);
    expect(container.querySelector('[data-testid="family-relic"]')).toBeNull();
  });

  it('mounts two families at once, the rest one per frame', async () => {
    collectionRealm.value = 'surface';
    const { container } = render(<CollectionView content={content} collection={{}} />);
    expect(container.querySelectorAll('section.family')).toHaveLength(2);
    expect(container.querySelectorAll('.family--pending')).toHaveLength(4);
    await waitFor(() => expect(container.querySelectorAll('section.family')).toHaveLength(7));
  });
});

describe('collection index', () => {
  const content = fixtureRealmContent(CONTENT);
  it('indexes every gem once and counts scope without scanning the catalogue', () => {
    const ix = catalogIndex(content);
    expect(catalogIndex(content)).toBe(ix);
    expect(ix.byId.size).toBe(content.gems.length);
    let n = ix.relics.length;
    for (const list of ix.byFamily.values()) n += list.length;
    expect(n).toBe(content.gems.length);
    for (const r of REALMS) expect(ix.realmCount[r]).toBe(120);
    expect(scopedGemCount(content, ['fire', 'metal'])).toBe(
      content.gems.filter((g) => gemInScope(g, ['fire', 'metal'])).length,
    );
  });

  it('stableCollection keeps the old object while entries are the same', () => {
    const e = { stars: 1, overflow: 0, firstFound: 0, seen: true, radiant: false };
    const a = { x: e };
    expect(stableCollection(a)).toBe(a);
    expect(stableCollection({ ...a })).toBe(a);
    const b = { x: { ...e, stars: 2 } };
    expect(stableCollection(b)).toBe(b);
    const c = { ...b, y: e };
    expect(stableCollection(c)).toBe(c);
  });

  it('every realm family has its own palette colour', () => {
    const colors = new Set(ELEMENTAL_FAMILIES.map((f) => elementalFamilyColor(f)));
    expect(colors.size).toBe(ELEMENTAL_FAMILIES.length);
  });
});
