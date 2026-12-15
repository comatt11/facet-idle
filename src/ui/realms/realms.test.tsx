import { act, cleanup, fireEvent, render } from '@testing-library/preact';
import { afterEach, describe, expect, it } from 'vitest';
import { CONTENT, SURFACE_FAMILIES, isElementalFamily } from '@facet/content';
import {
  createInitialState,
  createStore,
  fixtureRealmContent,
  realmFixtureState,
} from '@facet/engine';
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
    expect(filterFamilies('metal', realms)).toEqual(['alloy']);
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
    expect(rows[1]!.detail).toBe('Ember mastery in Blaze layers');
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
    expect(realmsMet(ready, content.gems)).toEqual([]);
    expect(content.gems.filter((g) => gemInScope(g, [])).length).toBe(surface);
    expect(content.sets.filter((s) => setInScope(s, [])).length).toBe(20);
    expect(trackInScope('realms', createInitialState({ now: 0, seed: 1 }))).toBe(false);
    expect(trackInScope('realms', ready)).toBe(true);
    const fire = realmFixtureState(content, { state: 'fire', sigils: ['metal'] });
    const met = realmsMet(fire, content.gems);
    expect(met.sort()).toEqual(['fire', 'metal']);
    // Schema 8: 120 gems and 20 sets per met realm, plus Concord and Atlas.
    expect(content.gems.filter((g) => gemInScope(g, met)).length).toBe(surface + 240);
    expect(content.sets.filter((s) => setInScope(s, met)).length).toBe(20 + 40 + 2);
  });
});
