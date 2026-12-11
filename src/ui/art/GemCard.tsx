/**
 * Card wrapper around a Gem: rarity border and glow, name, stars, NEW badge,
 * silhouette state. Styling in art.css. WP3 (reveal) and WP4 (collection)
 * compose this; it has no behaviour of its own.
 */
import type { GemDef } from '@facet/content';
import { Gem } from './Gem';
import { useStarCap } from '../store-context';
import { gemElement } from './element';

export interface GemCardProps {
  gem: GemDef;
  /** 0..star cap (MAX_STARS, 6 with Sixth Star). */
  stars?: number | undefined;
  /** Unowned: silhouette, muted. */
  silhouette?: boolean | undefined;
  isNew?: boolean | undefined;
  /** 'sm' 64 px grid tile, 'md' 96 px, 'lg' 140 px reveal card. Default md. */
  size?: 'sm' | 'md' | 'lg';
  /** Hide the name row (dense grids). */
  bare?: boolean | undefined;
  onClick?: (() => void) | undefined;
}

export function GemCard({
  gem,
  stars = 0,
  silhouette,
  isNew,
  size = 'md',
  bare,
  onClick,
}: GemCardProps) {
  const classes = [
    'card',
    `card--${gem.rarity}`,
    `card--${size}`,
    silhouette ? 'card--silhouette' : '',
    gem.family === null ? 'card--relic' : '',
    gemElement(gem) ? 'card--elemental' : '',
  ]
    .filter(Boolean)
    .join(' ');
  const Tag = onClick ? 'button' : 'div';
  return (
    <Tag
      class={classes}
      data-gem={gem.id}
      data-rarity={gem.rarity}
      onClick={onClick}
      type={onClick ? 'button' : undefined}
    >
      <div class="card__art">
        <Gem
          cut={gem.cut}
          colors={gem.colors}
          rarity={gem.rarity}
          silhouette={silhouette}
          element={gemElement(gem)}
        />
      </div>
      {isNew && !silhouette && <span class="card__new">NEW</span>}
      {!bare && (
        <div class="card__meta">
          <span class="card__name">{silhouette ? '???' : gem.name}</span>
          {!silhouette && stars > 0 && <Stars n={stars} />}
        </div>
      )}
    </Tag>
  );
}

export function Stars({ n }: { n: number }) {
  const cap = useStarCap();
  const count = Math.max(0, Math.min(cap, n));
  return (
    <span class="stars" aria-label={`${count} of ${cap} stars`}>
      {Array.from({ length: cap }, (_, i) => (
        <span key={i} class={i < count ? 'stars__on' : 'stars__off'}>
          ★
        </span>
      ))}
    </span>
  );
}
