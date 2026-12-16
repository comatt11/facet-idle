/**
 * WP4 Collection screen: score header, family grid with rarity rows,
 * silhouettes for unowned gems, stars, NEW badges, detail sheet, set panel.
 * Reads state and content from the store; pass `content`/`collection` to
 * render from fixtures without a store.
 */
import { useSignal } from '@preact/signals';
import { memo } from 'preact/compat';
import { useCallback, useEffect, useMemo, useRef, useState } from 'preact/hooks';
import type { Content, Family, GemDef, GemId, Rarity, RealmId } from '@facet/content';
import { LODE_TUNING, isElementalFamily } from '@facet/content';
import { familyMasteryOf, formatNumber, lustreMult } from '@facet/engine';
import { elementalFamilyColor } from '../art';
import {
  RealmFilter,
  collectionRealm,
  filterFamilies,
  filterRealms,
  shownRealm,
} from '../realms/RealmFilter';
import { familyName } from '../realms/realm-text';
import { gemInScope, realmsMet, setInScope } from '../realms/scope';
import { useRealmSource } from '../realms/source';
import { useStore } from '../store-context';
import type { GemActions } from '../workshop/useGemActions';
import { useGemActions } from '../workshop/useGemActions';
import { GemCard } from './GemCard';
import { GemDetailSheet } from './GemDetailSheet';
import { SetBonusPanel } from './SetBonusPanel';
import { catalogIndex, familyGems, scopedGemCount, stableCollection } from './collection-index';
import type { Collection, SetProgress } from './collection-math';
import { allSetProgress, collectionScore, newCount } from './collection-math';
import {
  FIXTURE_CONTENT,
  emptyCollectionState,
  fullCollectionState,
  partialCollectionState,
} from './fixtures';
import './collection.css';

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** `?fixture=full|partial|empty` renders the WP4 fixtures instead of the store (dev only). */
function fixtureFromUrl(): { content: Content; collection: Collection } | null {
  if (typeof location === 'undefined') return null;
  const which = new URLSearchParams(location.search).get('fixture');
  if (which === null) return null;
  const state =
    which === 'full'
      ? fullCollectionState()
      : which === 'partial'
        ? partialCollectionState()
        : emptyCollectionState();
  return { content: FIXTURE_CONTENT, collection: state.collection };
}

/** Store-backed gem grid. `sets={false}` leaves out the set panel (the Sets segment shows it). */
export function CollectionScreen({ sets = true }: { sets?: boolean } = {}) {
  const store = useStore();
  const actions = useGemActions();
  const fixture = fixtureFromUrl();
  const realms = useRealmSource();
  if (fixture) return <CollectionView content={fixture.content} collection={fixture.collection} />;
  const met = realmsMet(realms.state.value, realms.content);
  if (realms.lab)
    return (
      <CollectionView
        content={realms.content}
        collection={realms.state.value.collection}
        sets={sets}
        realms={met}
      />
    );
  const collection = store.state.value.collection;
  const markSeen = (id: GemId) => {
    try {
      store.actions.markSeen(id);
    } catch {
      /* WP2 implements markSeen; until then the badge clears locally only. */
    }
  };
  return (
    <CollectionView
      content={store.content}
      collection={collection}
      onSeen={markSeen}
      actions={actions}
      sets={sets}
      realms={met}
    />
  );
}

export function CollectionView({
  content,
  collection,
  onSeen,
  actions,
  sets = true,
  realms = [],
}: {
  content: Content;
  collection: Collection;
  onSeen?: (id: GemId) => void;
  /** Workshop actions in the gem sheet (craft, pin, Radiant). Omitted for fixtures. */
  actions?: GemActions;
  /** Show the set bonus panel under the grid. */
  sets?: boolean;
  /** Realms the player attuned into (their filter chip shows before the first gem). */
  realms?: readonly RealmId[];
}) {
  const selected = useSignal<GemDef | null>(null);
  /** Badges cleared this session, so the UI updates even if the action is a stub. */
  const seenLocally = useSignal<ReadonlySet<GemId>>(new Set());

  // The store hands a new collection object every tick: keep the old one while
  // no entry changed, so the memoised sections below skip the re-render.
  const stable = stableCollection(collection);
  const local = seenLocally.value;
  const view: Collection = useMemo(
    () =>
      local.size === 0
        ? stable
        : Object.fromEntries(
            Object.entries(stable).map(([id, e]) => [id, local.has(id) ? { ...e, seen: true } : e]),
          ),
    [stable, local],
  );

  const onSeenRef = useRef(onSeen);
  onSeenRef.current = onSeen;
  const select = useCallback(
    (gem: GemDef) => {
      selected.value = gem;
      const e = collection[gem.id];
      if (e && !e.seen && !seenLocally.peek().has(gem.id)) {
        seenLocally.value = new Set([...seenLocally.peek(), gem.id]);
        onSeenRef.current?.(gem.id);
      }
    },
    [collection],
  );

  // Elemental Realms: a realm's gems and sets count once the player has met it.
  const chips = filterRealms(content, view, realms);
  const chipsKey = chips.join(',');
  const stats = useMemo(() => {
    const gems = catalogIndex(content).byId;
    let owned = 0;
    for (const id in view) {
      const g = gems.get(id);
      if (g && gemInScope(g, chips)) owned += 1;
    }
    return {
      owned,
      total: scopedGemCount(content, chips),
      score: collectionScore(content, view),
      fresh: newCount(view),
      mastery: familyMasteryOf(view, content),
    };
  }, [content, view, chipsKey]);
  const { owned, total, score, fresh, mastery } = stats;
  const relics = catalogIndex(content).relics;
  // Elemental Realms: Surface (families + relics) or one realm's six families.
  const realm = shownRealm(collectionRealm.value, chips);
  const families = filterFamilies(collectionRealm.value, chips);
  const surface = realm === null;
  // Mount two families now and one more per frame (853-gem catalogue: a realm
  // switch never builds 120 cards in one frame).
  const mounted = useProgressiveCount(families.length, realm ?? 'surface');

  return (
    <div class="collection" data-testid="collection">
      <header class="collection__header" data-testid="collection-score">
        <div class="collection__score">
          <span class="collection__score-label">Collection score</span>
          <span class="collection__score-value">{formatNumber(score)}</span>
        </div>
        <div class="collection__summary">
          <span>
            {owned}/{total} gems
          </span>
          {fresh > 0 && (
            <span class="collection__new" data-testid="new-count">
              {fresh} new
            </span>
          )}
        </div>
        <progress class="collection__bar" value={owned} max={total} aria-label="Gems found" />
      </header>

      {total === 0 && <p class="muted">No catalog loaded.</p>}

      <RealmFilter content={content} realms={chips} />
      {realm && <RealmSummary content={content} collection={view} realm={realm} />}
      {families.map((family, i) =>
        i < mounted ? (
          <MemoFamily
            key={family}
            content={content}
            family={family}
            collection={view}
            mastery={mastery[family]}
            onSelect={select}
          />
        ) : (
          <div key={family} class="family family--pending" aria-hidden="true" />
        ),
      )}

      {surface && relics.length > 0 && mounted >= families.length && (
        <section class="family" data-family="relic" data-testid="family-relic">
          <h2 class="section-title">
            Relics{' '}
            <span class="muted">
              {relics.filter((g) => g.id in view).length}/{relics.length}
            </span>
          </h2>
          <div class="gem-row gem-row--relics">
            {relics.map((g) => (
              <GemCard key={g.id} gem={g} entry={view[g.id]} onSelect={select} />
            ))}
          </div>
        </section>
      )}

      {sets && (
        <SetBonusPanel
          sets={allSetProgress(content, view).filter((p) => setInScope(p.set, chips))}
        />
      )}

      {selected.value && (
        <GemDetailSheet
          gem={selected.value}
          entry={view[selected.value.id]}
          onClose={() => (selected.value = null)}
          actions={actions}
        />
      )}
    </div>
  );
}

/**
 * How many of `total` items to mount: two at once, then one more per animation
 * frame until all are in. Restarts when `key` changes (a realm switch).
 */
function useProgressiveCount(total: number, key: string): number {
  const [state, setState] = useState({ key, n: Math.min(total, FIRST_MOUNT) });
  const n = state.key === key ? state.n : Math.min(total, FIRST_MOUNT);
  useEffect(() => {
    if (state.key !== key) {
      setState({ key, n: Math.min(total, FIRST_MOUNT) });
      return;
    }
    if (n >= total) return;
    if (typeof requestAnimationFrame === 'undefined') {
      setState({ key, n: total });
      return;
    }
    const id = requestAnimationFrame(() => setState({ key, n: n + 1 }));
    return () => cancelAnimationFrame(id);
  }, [key, n, total, state.key]);
  return n;
}

const FIRST_MOUNT = 2;

/** A realm's Spectrum (one Mythic per family) and Treasury (all its gems, pays the Sigil). */
function RealmSummary({
  content,
  collection,
  realm,
}: {
  content: Content;
  collection: Collection;
  realm: RealmId;
}) {
  const progress = allSetProgress(content, collection);
  const spectrum = progress.find(
    (p) => p.set.condition.kind === 'realmSpectrum' && p.set.condition.realm === realm,
  );
  const treasury = progress.find(
    (p) => p.set.condition.kind === 'realmTreasury' && p.set.condition.realm === realm,
  );
  const row = (p: SetProgress | undefined, id: string, detail: string) =>
    p && (
      <li class={`realm-sum__row${p.complete ? ' realm-sum__row--done' : ''}`} data-testid={id}>
        <span class="realm-sum__name">{p.set.name}</span>
        <span class="realm-sum__detail muted">{detail}</span>
        <span class="realm-sum__count">{p.complete ? 'Complete' : `${p.owned}/${p.total}`}</span>
        <span class="realm-sum__bar" aria-hidden="true">
          <span style={{ transform: `scaleX(${p.total > 0 ? p.owned / p.total : 0})` }} />
        </span>
      </li>
    );
  return (
    <ul class="realm-sum" data-realm={realm} data-testid="realm-summary">
      {row(spectrum, 'realm-spectrum', 'A Mythic of each family')}
      {row(treasury, 'realm-treasury', 'Every gem · earns the Sigil')}
    </ul>
  );
}

interface FamilyProps {
  content: Content;
  family: Family;
  collection: Collection;
  /** Family mastery, 0..1: owned gems, stars and Radiant, as lode damage in this family's layers. */
  mastery: number;
  onSelect: (gem: GemDef) => void;
}

/** Re-renders only when its collection, mastery or callback changes (not on every tick). */
const MemoFamily = memo(FamilySection);

function FamilySection({ content, family, collection, mastery, onSelect }: FamilyProps) {
  const rows = catalogIndex(content).byFamilyRarity.get(family);
  const gems = familyGems(content, family);
  if (!rows || gems.length === 0) return null;
  let owned = 0;
  let lustre = 1;
  for (const g of gems) {
    const e = collection[g.id];
    if (!e) continue;
    owned += 1;
    lustre *= lustreMult(g, e);
  }
  const complete = owned === gems.length;
  const name = familyName(family);
  const color = isElementalFamily(family) ? elementalFamilyColor(family) : undefined;
  return (
    <section
      class={`family${complete ? ' family--complete' : ''}`}
      data-family={family}
      data-testid={`family-${family}`}
      style={color ? { '--family-color': color } : undefined}
    >
      <h2 class="section-title">
        <span class="family__dot" aria-hidden="true" />
        {name}{' '}
        <span class="muted">
          {owned}/{gems.length}
        </span>
        {complete && <span class="family__complete">Complete</span>}
      </h2>
      <p class="family__mastery" data-testid={`mastery-${family}`}>
        <span class="family__mastery-bar" aria-hidden="true">
          <span style={{ transform: `scaleX(${mastery})` }} />
        </span>
        <span>
          Mastery {Math.round(mastery * 100)}% · +
          {Math.round(mastery * LODE_TUNING.masteryDamage * 100)}% damage in {name} layers
          {lustre > 1 && (
            <span data-testid={`lustre-${family}`}> · Lustre x{formatNumber(lustre)}</span>
          )}
        </span>
      </p>
      {rows.map(([rarity, list]) => (
        <RarityRow
          key={rarity}
          rarity={rarity}
          gems={list}
          collection={collection}
          onSelect={onSelect}
        />
      ))}
    </section>
  );
}

function RarityRow({
  rarity,
  gems,
  collection,
  onSelect,
}: {
  rarity: Rarity;
  gems: readonly GemDef[];
  collection: Collection;
  onSelect: (gem: GemDef) => void;
}) {
  return (
    <div class="rarity-row" data-rarity={rarity}>
      <span class="rarity-row__label">{cap(rarity)}</span>
      <div class="gem-row">
        {gems.map((g) => (
          <GemCard key={g.id} gem={g} entry={collection[g.id]} onSelect={onSelect} />
        ))}
      </div>
    </div>
  );
}
