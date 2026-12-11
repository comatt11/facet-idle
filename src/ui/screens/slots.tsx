/**
 * Route slots: the Packs tab (shop + WP3 reveal) and the Collection tab
 * (milestone track, then Gems / Sets / Workshop segments).
 * Keep the data-testid values: the shell's tests and e2e rely on them.
 */
import { allSetProgress, CollectionScreen, SetBonusPanel } from '../collection';
import { collectionSegment } from '../nav';
import { PacksScreen } from '../packs';
import { realmsMet, setInScope } from '../realms/scope';
import type { CollectionSegment } from '../screens';
import { COLLECTION_SEGMENTS } from '../screens';
import { useStore } from '../store-context';
import { MilestoneTrack } from '../trophies';
import { useRadiantReady, WorkshopScreen } from '../workshop';

export function PacksSlot({ onCollection }: { onCollection?: () => void }) {
  return <PacksScreen {...(onCollection ? { onCollection } : {})} />;
}

const SEGMENT_LABELS: Record<CollectionSegment, string> = {
  gems: 'Gems',
  sets: 'Sets',
  workshop: 'Workshop',
};

export function CollectionSlot() {
  const store = useStore();
  const seg = collectionSegment.value;
  const radiantReady = useRadiantReady();
  const met = realmsMet(store.state.value, store.content.gems);
  const sets = allSetProgress(store.content, store.state.value.collection).filter((p) =>
    setInScope(p.set, met),
  );
  const setsDone = sets.filter((s) => s.complete).length;
  return (
    <div class="stack" data-testid="screen-collection">
      <MilestoneTrack />
      <div class="segmented" role="tablist" aria-label="Collection">
        {COLLECTION_SEGMENTS.map((id) => (
          <button
            key={id}
            type="button"
            role="tab"
            aria-selected={seg === id}
            class="segmented__btn"
            onClick={() => (collectionSegment.value = id)}
            data-testid={`collection-seg-${id}`}
          >
            {SEGMENT_LABELS[id]}
            {id === 'sets' && (
              <span class="segmented__sub">
                {setsDone}/{sets.length}
              </span>
            )}
            {id === 'workshop' && radiantReady > 0 && (
              <span class="segmented__count" data-testid="workshop-ready">
                {radiantReady}
              </span>
            )}
          </button>
        ))}
      </div>
      {seg === 'gems' && <CollectionScreen sets={false} />}
      {seg === 'sets' && <SetBonusPanel sets={sets} />}
      {seg === 'workshop' && <WorkshopScreen />}
    </div>
  );
}
