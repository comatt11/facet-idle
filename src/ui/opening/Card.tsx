import type { PackTier } from '@facet/content';
import { formatNumber } from '@facet/engine';
import { GemGlyph } from './GemGlyph';
import type { CardView, Stage } from './revealMachine';
import { TREATMENT } from './rarity';

export interface CardProps {
  view: CardView;
  tier: PackTier;
  /** Stage if this card is the one being revealed, else null. */
  stage: Stage | null;
  /** Cards are stacked in the pack until the fan starts. */
  fanned: boolean;
  /** Index in the fan: drives the stagger delay. */
  index: number;
  reducedMotion: boolean;
  speed: number;
  onTap?: () => void;
  /** Picked on the summary (reroll target). */
  selected?: boolean;
}

export function Card({
  view,
  tier,
  stage,
  fanned,
  index,
  reducedMotion,
  speed,
  onTap,
  selected,
}: CardProps) {
  const { gem, card, revealed } = view;
  const t = TREATMENT[gem.rarity];
  const flipMs = Math.round((reducedMotion ? 250 : t.flipMs) / speed);
  const flipped = revealed || stage === 'flip' || stage === 'land';
  const shattered = card.shards > 0;
  return (
    <button
      type="button"
      class="card"
      data-testid="card"
      data-rarity={gem.rarity}
      data-tier={tier}
      data-stage={stage ?? undefined}
      data-active={stage ? '' : undefined}
      data-revealed={flipped ? '' : undefined}
      data-fanned={fanned ? '' : undefined}
      data-new={card.isNew ? '' : undefined}
      data-shatter={shattered ? '' : undefined}
      data-selected={selected ? '' : undefined}
      aria-label={flipped ? `${gem.name}, ${gem.rarity}` : 'Face-down card'}
      style={{
        '--flip-dur': `${flipMs}ms`,
        '--fan-delay': `${Math.round((index * 60) / speed)}ms`,
        '--pop': String(reducedMotion ? 1 : t.popScale),
        '--gem-a': gem.colors[0],
        '--gem-b': gem.colors[1],
      }}
      onClick={onTap}
    >
      <span class="card__inner">
        <span class="card__face card__back" aria-hidden="true">
          <span class="card__back-mark" />
        </span>
        <span class="card__face card__front">
          {t.beam && <span class="card__beam" aria-hidden="true" />}
          <GemGlyph gem={gem} />
          <span class="card__name">{gem.name}</span>
          <span class="card__rarity">{gem.rarity}</span>
          {card.isNew && <span class="card__ribbon">NEW</span>}
          {!card.isNew && !shattered && (
            <span class="card__star" aria-label={`now ${card.starsAfter} stars`}>
              +1 ★
            </span>
          )}
          {shattered && (
            <span class="card__shards" data-testid="card-shards">
              +{formatNumber(card.shards)} Shards
            </span>
          )}
          {shattered && <span class="card__cracks" aria-hidden="true" />}
        </span>
      </span>
    </button>
  );
}
