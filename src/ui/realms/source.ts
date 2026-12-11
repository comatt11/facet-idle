/**
 * Where the Realms UI reads from: the live store (Derived.realm, attune,
 * buyEssencePerk), or the lab mock under ?debug&lab=realms.
 *
 * Lab: ?debug&lab=realms&state=locked|near|ready|fire|water|ice|nature|sand|metal
 *   &sigils=fire,water &essence=N &perks=seal-sense,auto-refine &seeds=0,300 &owned=0.4
 * The lab runs on fixtureRealmContent (120 placeholder elemental gems) and
 * realmFixtureState, with local stand-ins for Attune and Essence perks (until
 * E2 lands). It never touches the store or the save.
 */
import type { ReadonlySignal } from '@preact/signals';
import { computed, signal } from '@preact/signals';
import type { Content, EssencePerkId, RealmId } from '@facet/content';
import { REALMS } from '@facet/content';
import type {
  AttuneResult,
  GameState,
  GameStore,
  RealmFixtureState,
  RealmView,
} from '@facet/engine';
import {
  REALM_FIXTURE_STATES,
  computeMods,
  cycleScore,
  fixtureRealmContent,
  realmFixtureState,
  realmView,
} from '@facet/engine';
import { dispatch, pushToast } from '../dispatch';
import { useOptionalStore, useStore } from '../store-context';

export interface RealmSource {
  /** Lab mock (fixture content and state, never saved). */
  lab: boolean;
  content: Content;
  state: ReadonlySignal<GameState>;
  view: ReadonlySignal<RealmView>;
  /** Attune into `realm`. Errors become toasts; undefined when it failed. */
  attune(realm: RealmId): AttuneResult | undefined;
  /** Buy an Essence perk. False when it failed (toast shown). */
  buyPerk(id: EssencePerkId): boolean;
}

export interface RealmLabParams {
  state: RealmFixtureState;
  sigils: RealmId[];
  essence: number | null;
  perks: string[];
  seeds: number[];
  owned: number | null;
}

const isRealm = (s: string): s is RealmId => (REALMS as readonly string[]).includes(s);

/** Lab parameters, or null outside ?debug&lab=realms. */
export function realmLabParams(search: string): RealmLabParams | null {
  const q = new URLSearchParams(search);
  if (!q.has('debug') || q.get('lab') !== 'realms') return null;
  const st = q.get('state') ?? 'ready';
  const list = (k: string): string[] =>
    (q.get(k) ?? '')
      .split(',')
      .map((x) => x.trim())
      .filter(Boolean);
  const num = (k: string): number | null => {
    const v = Number(q.get(k));
    return q.has(k) && Number.isFinite(v) ? Math.max(0, v) : null;
  };
  const owned = num('owned');
  return {
    state: (REALM_FIXTURE_STATES as readonly string[]).includes(st)
      ? (st as RealmFixtureState)
      : 'ready',
    sigils: list('sigils').filter(isRealm),
    essence: num('essence'),
    perks: list('perks'),
    seeds: list('seeds')
      .map(Number)
      .filter((n) => Number.isFinite(n)),
    owned: owned === null ? null : Math.min(1, owned),
  };
}

/** The live source: the store's realm view and actions. */
export function liveRealmSource(store: GameStore): RealmSource {
  return {
    lab: false,
    content: store.content,
    state: store.state,
    view: store.derived.realm,
    attune: (realm) => dispatch(() => store.actions.attune(realm)),
    buyPerk: (id) => {
      let ok = false;
      dispatch(() => {
        store.actions.buyEssencePerk(id);
        ok = true;
      });
      return ok;
    },
  };
}

/** Lab stand-in: fixture content and state; Attune and perks at plan rules, local only. */
export function createMockRealms(base: Content, p: RealmLabParams): RealmSource {
  const content = fixtureRealmContent(base);
  const state = signal<GameState>(
    realmFixtureState(content, {
      state: p.state,
      sigils: p.sigils,
      perks: p.perks,
      seeds: p.seeds,
      ...(p.essence !== null ? { essence: p.essence } : {}),
      ...(p.owned !== null ? { realmOwned: p.owned } : {}),
    }),
  );
  const view = computed(() => realmView(state.value, content, computeMods(state.value, content)));
  return {
    lab: true,
    content,
    state,
    view,
    attune(realm) {
      const v = view.peek();
      if (!v.canAttune) {
        pushToast(v.unlocked ? 'Not available yet' : 'Locked', 'error');
        return undefined;
      }
      const s = state.peek();
      const r = s.realm;
      const firstVisit = !r.visited.includes(realm);
      const result: AttuneResult = {
        realm,
        from: r.current,
        essence: v.essenceGain,
        prismsReset: s.currencies.prisms,
        packs: [],
        firstVisit,
      };
      const next: GameState = {
        ...s,
        currencies: { ...s.currencies, prisms: 0 },
        prismPerks: {},
        realm: {
          ...r,
          current: realm,
          attunes: r.attunes + 1,
          essence: r.essence + v.essenceGain,
          essenceEarned: r.essenceEarned + v.essenceGain,
          visited: firstVisit ? [...r.visited, realm] : r.visited,
          cyclePrisms: 0,
          cycleRefines: 0,
          unlocked: true,
          seeds: [],
        },
      };
      // cycleScoreBase = collection score now (cycleScore with base 0 is the full score).
      next.realm.cycleScoreBase = cycleScore(
        { ...next, realm: { ...next.realm, cycleScoreBase: 0 } },
        content,
      );
      state.value = next;
      return result;
    },
    buyPerk(id) {
      const s = state.peek();
      const def = content.essencePerks.find((d) => d.id === id);
      if (!def || s.realm.perks.includes(id)) {
        pushToast('Invalid action', 'error');
        return false;
      }
      if (s.realm.essence < def.cost) {
        pushToast('Not enough Essence', 'error');
        return false;
      }
      state.value = {
        ...s,
        realm: { ...s.realm, essence: s.realm.essence - def.cost, perks: [...s.realm.perks, id] },
      };
      return true;
    },
  };
}

const sources = new WeakMap<GameStore, RealmSource>();

/** One source per store: the lab mock when the URL asks for it, else the live store. */
export function realmSourceFor(store: GameStore, search?: string): RealmSource {
  let src = sources.get(store);
  if (!src) {
    const q = search ?? (typeof location === 'undefined' ? '' : location.search);
    const p = realmLabParams(q);
    src = p ? createMockRealms(store.content, p) : liveRealmSource(store);
    sources.set(store, src);
  }
  return src;
}

export const useRealmSource = (): RealmSource => realmSourceFor(useStore());

/** Null outside a StoreProvider (pure panels in tests). */
export function useOptionalRealmSource(): RealmSource | null {
  const store = useOptionalStore();
  return store ? realmSourceFor(store) : null;
}
