/**
 * WP4 Collection screen: score header, family grid with rarity rows,
 * silhouettes for unowned gems, stars, NEW badges, detail sheet, set panel.
 * Reads state and content from the store; pass `content`/`collection` to
 * render from fixtures without a store.
 */
import { useSignal } from '@preact/signals';
import type { Content, Family, GemDef, GemId, Rarity, RealmId } from '@facet/content';
import { LODE_TUNING, RARITIES } from '@facet/content';
import { familyMasteryOf, formatNumber } from '@facet/engine';
import { RealmFilter, collectionRealm, filterFamilies, filterRealms } from '../realms/RealmFilter';
import { gemInScope, realmsMet, setInScope } from '../realms/scope';
import { useRealmSource } from '../realms/source';
import { useStore } from '../store-context';
import type { GemActions } from '../workshop/useGemActions';
import { useGemActions } from '../workshop/useGemActions';
import { GemCard } from './GemCard';
import { GemDetailSheet } from './GemDetailSheet';
import { SetBonusPanel } from './SetBonusPanel';
import type { Collection } from './collection-math';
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
  const met = realmsMet(realms.state.value, realms.content.gems);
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

  const view: Collection = Object.fromEntries(
    Object.entries(collection).map(([id, e]) => [
      id,
      seenLocally.value.has(id) ? { ...e, seen: true } : e,
    ]),
  );

  const select = (gem: GemDef) => {
    selected.value = gem;
    const e = collection[gem.id];
    if (e && !e.seen && !seenLocally.value.has(gem.id)) {
      seenLocally.value = new Set([...seenLocally.value, gem.id]);
      onSeen?.(gem.id);
    }
  };

  // Elemental Realms: a realm's gems and sets count once the player has met it.
  const chips = filterRealms(content, view, realms);
  const scoped = content.gems.filter((g) => gemInScope(g, chips));
  const total = scoped.length;
  const owned = scoped.filter((g) => g.id in view).length;
  const score = collectionScore(content, view);
  const fresh = newCount(view);
  const relics = content.gems.filter((g) => g.family === null);
  const mastery = familyMasteryOf(view, content);
  // Elemental Realms: Surface (families + relics) or one realm's family.
  const families = filterFamilies(collectionRealm.value, chips);
  const surface = families.length > 1;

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
      {families.map((family) => (
        <FamilySection
          key={family}
          family={family}
          gems={content.gems.filter((g) => g.family === family)}
          collection={view}
          mastery={mastery[family]}
          onSelect={select}
        />
      ))}

      {surface && relics.length > 0 && (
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

function FamilySection({
  family,
  gems,
  collection,
  mastery,
  onSelect,
}: {
  family: Family;
  gems: GemDef[];
  collection: Collection;
  /** Family mastery, 0..1: owned gems, stars and Radiant, as lode damage in this family's layers. */
  mastery: number;
  onSelect: (gem: GemDef) => void;
}) {
  if (gems.length === 0) return null;
  const owned = gems.filter((g) => g.id in collection).length;
  const complete = owned === gems.length;
  return (
    <section
      class={`family${complete ? ' family--complete' : ''}`}
      data-family={family}
      data-testid={`family-${family}`}
    >
      <h2 class="section-title">
        <span class="family__dot" aria-hidden="true" />
        {cap(family)}{' '}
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
          {Math.round(mastery * LODE_TUNING.masteryDamage * 100)}% damage in {cap(family)} layers
        </span>
      </p>
      {RARITIES.map((rarity) => (
        <RarityRow
          key={rarity}
          rarity={rarity}
          gems={gems.filter((g) => g.rarity === rarity)}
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
  gems: GemDef[];
  collection: Collection;
  onSelect: (gem: GemDef) => void;
}) {
  if (gems.length === 0) return null;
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
