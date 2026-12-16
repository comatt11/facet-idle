/**
 * The "tooltip" from the design doc, as a bottom sheet because this is a
 * touch UI: name, rarity, bonus, stars, flavour, first-found date.
 * With `actions` (the store is live) it is also the Workshop bench for one gem:
 * craft a missing gem, pin it to the wishlist, or push a 5-star gem to Radiant.
 */
import { useState } from 'preact/hooks';
import type { GemDef } from '@facet/content';
import { CRAFT_COST_MULTIPLIER, SHATTER_SHARDS } from '@facet/content';
import type { CollectionEntry } from '@facet/engine';
import {
  LUSTRE_STEP,
  MASTERY_POINTS_PER_GEM,
  formatNumber,
  lustreLevel,
  lustreMult,
  radiantBonus,
  radiantView,
} from '@facet/engine';
import type { GemEffect } from '../workshop/GemFx';
import { GemFx } from '../workshop/GemFx';
import type { GemActions } from '../workshop/useGemActions';
import { useRadiantCostMult, useStarCap } from '../store-context';
import { Stars } from './GemCard';
import { formatDate, formatPercent, gemIncomeBonus, gemScore } from './collection-math';
import { familyName } from '../realms/realm-text';

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

export function GemDetailSheet({
  gem,
  entry,
  onClose,
  actions,
}: {
  gem: GemDef;
  entry: CollectionEntry | undefined;
  onClose: () => void;
  actions?: GemActions | undefined;
}) {
  const [effect, setEffect] = useState<GemEffect | null>(null);
  /** Opened on a silhouette and crafted here: keep the craft story on screen. */
  const [crafted, setCrafted] = useState(false);
  const owned = entry !== undefined;
  const kind = gem.family ? cap(gem.family) : 'Relic';
  const isFamily = gem.family !== null;
  const starCap = useStarCap();
  const radiant = radiantView(gem, entry, starCap, useRadiantCostMult());
  const play = (kind: GemEffect['kind']) => setEffect({ kind, n: (effect?.n ?? 0) + 1 });

  const craft = () => {
    if (!actions?.craft(gem)) return;
    setCrafted(true);
    play('craft');
  };
  const makeRadiant = () => {
    if (actions?.makeRadiant(gem)) play('radiant');
  };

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
          <GemFx
            gem={gem}
            owned={owned}
            radiant={entry?.radiant ?? false}
            size={64}
            effect={effect}
          />
          <div class="sheet__title">
            <h2 id="gem-sheet-title">
              {owned ? gem.name : 'Undiscovered'}
              {entry?.radiant && (
                <span class="radiant-pill" data-testid="radiant-pill">
                  Radiant
                </span>
              )}
            </h2>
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
              {entry.overflow > 0 && <span class="muted"> +{entry.overflow} spare</span>}
            </dd>
            <dt>Income bonus</dt>
            <dd>
              +
              {formatPercent(
                gemIncomeBonus(gem, entry.stars) + (entry.radiant ? radiantBonus(gem) : 0),
              )}
            </dd>
            <dt>Score</dt>
            <dd>{formatNumber(gemScore(gem, entry.stars, entry.radiant))}</dd>
            {gem.family !== null && (
              <>
                <dt>{cap(gem.family)} mastery</dt>
                <dd>
                  {1 + entry.stars + (entry.radiant ? 1 : 0)}/{MASTERY_POINTS_PER_GEM} points
                </dd>
              </>
            )}
            <dt>Duplicate shatters for</dt>
            <dd>{formatNumber(SHATTER_SHARDS[gem.rarity])} Shards</dd>
            <dt>First found</dt>
            <dd>{formatDate(entry.firstFound)}</dd>
          </dl>
        ) : (
          <dl class="sheet__facts">
            <dt>Income bonus when found</dt>
            <dd>+{formatPercent(gemIncomeBonus(gem, 0))}</dd>
            {isFamily && (
              <>
                <dt>Craft cost</dt>
                <dd data-testid="craft-cost">
                  {formatNumber(
                    actions
                      ? actions.craftCost(gem)
                      : SHATTER_SHARDS[gem.rarity] * CRAFT_COST_MULTIPLIER,
                  )}{' '}
                  Shards
                </dd>
              </>
            )}
          </dl>
        )}

        {actions && isFamily && !owned && (
          <div class="sheet__actions">
            {actions.craftUnlocked ? (
              <button
                type="button"
                class={`btn ${actions.shards >= actions.craftCost(gem) ? '' : 'btn--dim'}`}
                onClick={craft}
                data-testid="craft-btn"
              >
                Craft · {formatNumber(actions.craftCost(gem))} Shards
              </button>
            ) : (
              <p class="sheet__hint" data-testid="craft-locked">
                Buy Crafting Bench (Upgrades › Workshop) to craft.
              </p>
            )}
            <button
              type="button"
              class={`btn btn--sm ${actions.wishlist === gem.id ? '' : 'btn--dim'}`}
              aria-pressed={actions.wishlist === gem.id}
              onClick={() => actions.pin(actions.wishlist === gem.id ? null : gem.id)}
              data-testid="wishlist-btn"
            >
              {actions.wishlist === gem.id ? '★ Pinned' : '☆ Pin'}
            </button>
          </div>
        )}

        {actions && isFamily && owned && !crafted && (
          <RadiantBlock
            gem={gem}
            entry={entry}
            status={radiant.status}
            have={radiant.have}
            cost={radiant.cost}
            onMake={makeRadiant}
          />
        )}

        <p class="sheet__flavor">
          {owned
            ? gem.flavor
            : isFamily
              ? 'Open packs to discover this gem, or craft it.'
              : 'Open packs to discover this relic.'}
        </p>
      </div>
    </div>
  );
}

function RadiantBlock({
  gem,
  entry,
  status,
  have,
  cost,
  onMake,
}: {
  gem: GemDef;
  entry: CollectionEntry;
  status: ReturnType<typeof radiantView>['status'];
  have: number;
  cost: number;
  onMake: () => void;
}) {
  const starCap = useStarCap();
  if (status === 'radiant')
    return (
      <p class="sheet__hint radiant-note" data-testid="radiant-done">
        Radiant: +{formatPercent(radiantBonus(gem))} income on top of its stars. It counts as one
        more star for score and mastery.
        <br />
        <strong data-testid="lustre">
          Lustre {formatNumber(lustreLevel(gem, entry))} · x{formatNumber(lustreMult(gem, entry))}{' '}
          damage in {familyName(gem.family!)} layers
        </strong>
        <br />
        Every duplicate from here adds a Lustre level: +{formatPercent(
          LUSTRE_STEP[gem.rarity],
        )}{' '}
        damage each.
      </p>
    );
  if (status === 'locked')
    return (
      <p class="sheet__hint" data-testid="radiant-locked">
        Reach {starCap}★ ({entry.stars}/{starCap}), then {cost} more duplicate
        {cost === 1 ? '' : 's'} make it Radiant.
      </p>
    );
  return (
    <div class="radiant-charge" data-testid="radiant-charge" data-status={status}>
      <div class="radiant-charge__label">
        <span>Radiant charge</span>
        <span>
          {have}/{cost} duplicates
        </span>
      </div>
      <div class="meter meter--radiant" aria-hidden="true">
        <div class="meter__fill" style={{ transform: `scaleX(${have / cost})` }} />
      </div>
      <button
        type="button"
        class={`btn btn--block ${status === 'ready' ? 'btn--radiant' : 'btn--dim'}`}
        disabled={status !== 'ready'}
        onClick={onMake}
        data-testid="radiant-btn"
      >
        {status === 'ready'
          ? `Make Radiant · 6th star, +${formatPercent(radiantBonus(gem))} income`
          : `${cost - have} more duplicate${cost - have === 1 ? '' : 's'} to go`}
      </button>
    </div>
  );
}
