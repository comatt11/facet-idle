import type { GemDef } from '@facet/content';
import type { CollectionEntry } from '@facet/engine';
import { radiantView } from '@facet/engine';
import { useRadiantCostMult, useStarCap } from '../store-context';
import { GemGlyph } from './GemGlyph';

export function Stars({ stars }: { stars: number }) {
  const cap = useStarCap();
  return (
    <span class="stars" aria-label={`${stars} of ${cap} stars`}>
      {Array.from({ length: cap }, (_, i) => (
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
  const radiant = radiantView(gem, entry, useStarCap(), useRadiantCostMult()).status;
  return (
    <button
      type="button"
      class={`gem-card${owned ? ' gem-card--owned' : ' gem-card--unowned'}`}
      data-rarity={gem.rarity}
      data-gem-id={gem.id}
      data-owned={owned ? 'true' : 'false'}
      data-radiant={radiant}
      aria-label={owned ? `${gem.name}, ${gem.rarity}` : `Undiscovered ${gem.rarity} gem`}
      onClick={() => onSelect(gem)}
    >
      <GemGlyph gem={gem} silhouette={!owned} radiant={radiant === 'radiant'} size={36} />
      {owned && <Stars stars={entry.stars} />}
      {isNew && <span class="gem-card__new">NEW</span>}
      {!isNew && radiant === 'ready' && (
        <span class="gem-card__ready" aria-label="Ready to make Radiant">
          ✦
        </span>
      )}
    </button>
  );
}
