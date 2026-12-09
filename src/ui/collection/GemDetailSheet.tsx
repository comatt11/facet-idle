/**
 * The "tooltip" from the design doc, as a bottom sheet because this is a
 * touch UI: name, rarity, bonus, stars, flavour, first-found date.
 */
import type { GemDef } from '@facet/content';
import { CRAFT_COST_MULTIPLIER, SHATTER_SHARDS } from '@facet/content';
import type { CollectionEntry } from '@facet/engine';
import { formatNumber } from '@facet/engine';
import { Stars } from './GemCard';
import { GemGlyph } from './GemGlyph';
import { formatDate, formatPercent, gemIncomeBonus, gemScore } from './collection-math';

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

export function GemDetailSheet({
  gem,
  entry,
  onClose,
}: {
  gem: GemDef;
  entry: CollectionEntry | undefined;
  onClose: () => void;
}) {
  const owned = entry !== undefined;
  const kind = gem.family ? cap(gem.family) : 'Relic';
  return (
    <div class="sheet-backdrop" onClick={onClose} data-testid="gem-sheet">
      <div
        class="sheet"
        role="dialog"
        aria-modal="true"
        aria-labelledby="gem-sheet-title"
        data-rarity={gem.rarity}
        onClick={(e) => e.stopPropagation()}
      >
        <div class="sheet__head">
          <GemGlyph gem={gem} silhouette={!owned} size={64} />
          <div class="sheet__title">
            <h2 id="gem-sheet-title">{owned ? gem.name : 'Undiscovered'}</h2>
            <p class="sheet__meta">
              <span class={`rarity-pill rarity-pill--${gem.rarity}`}>{cap(gem.rarity)}</span> {kind}{' '}
              · {cap(gem.cut)} cut
            </p>
          </div>
          <button type="button" class="sheet__close" aria-label="Close" onClick={onClose}>
            ×
          </button>
        </div>

        {owned ? (
          <dl class="sheet__facts">
            <dt>Stars</dt>
            <dd>
              <Stars stars={entry.stars} />
              {entry.overflow > 0 && <span class="muted"> +{entry.overflow} polish</span>}
            </dd>
            <dt>Income bonus</dt>
            <dd>+{formatPercent(gemIncomeBonus(gem, entry.stars))}</dd>
            <dt>Score</dt>
            <dd>{formatNumber(gemScore(gem, entry.stars))}</dd>
            <dt>Duplicate shatters for</dt>
            <dd>{formatNumber(SHATTER_SHARDS[gem.rarity])} Shards</dd>
            <dt>First found</dt>
            <dd>{formatDate(entry.firstFound)}</dd>
          </dl>
        ) : (
          <dl class="sheet__facts">
            <dt>Income bonus when found</dt>
            <dd>+{formatPercent(gemIncomeBonus(gem, 0))}</dd>
            <dt>Craft cost</dt>
            <dd>{formatNumber(SHATTER_SHARDS[gem.rarity] * CRAFT_COST_MULTIPLIER)} Shards</dd>
          </dl>
        )}
        <p class="sheet__flavor">{owned ? gem.flavor : 'Open packs to discover this gem.'}</p>
      </div>
    </div>
  );
}
