import type { GemDef } from '@facet/content';
import { MAX_STARS } from '@facet/content';
import type { CollectionEntry } from '@facet/engine';
import { GemGlyph } from './GemGlyph';

export function Stars({ stars }: { stars: number }) {
  return (
    <span class="stars" aria-label={`${stars} of ${MAX_STARS} stars`}>
      {Array.from({ length: MAX_STARS }, (_, i) => (
        <span key={i} class={`stars__star${i < stars ? ' stars__star--on' : ''}`}>
          ★
        </span>
      ))}
    </span>
  );
}

export function GemCard({
  gem,
  entry,
  onSelect,
}: {
  gem: GemDef;
  entry: CollectionEntry | undefined;
  onSelect: (gem: GemDef) => void;
}) {
  const owned = entry !== undefined;
  const isNew = owned && !entry.seen;
  return (
    <button
      type="button"
      class={`gem-card${owned ? ' gem-card--owned' : ' gem-card--unowned'}`}
      data-rarity={gem.rarity}
      data-gem-id={gem.id}
      data-owned={owned ? 'true' : 'false'}
      aria-label={owned ? `${gem.name}, ${gem.rarity}` : `Undiscovered ${gem.rarity} gem`}
      onClick={() => onSelect(gem)}
    >
      <GemGlyph gem={gem} silhouette={!owned} size={36} />
      {owned && <Stars stars={entry.stars} />}
      {isNew && <span class="gem-card__new">NEW</span>}
    </button>
  );
}
