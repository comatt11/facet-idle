import type { GemDef, PackTier } from '@facet/content';
import { FAMILY_NAMES } from '@facet/content';
import type { CardStep, GemPayoff } from '@facet/engine';
import { LUSTRE_STEP, formatNumber } from '@facet/engine';
import { GemGlyph } from './GemGlyph';
import type { CardView, Stage } from './revealMachine';
import { TREATMENT, rarityIndex } from './rarity';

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
  /** Bulk grid: no card back dressing, no glow layer, shine on Epic and up only. */
  lite?: boolean;
  /** Legendary / Mythic single reveal: the card flies to centre stage for its flip. */
  showcase?: boolean;
  /** NEW card: what the gem adds (income, set progress). */
  payoff?: GemPayoff | null;
}

/** "+4.2%", "+12%", "<0.1%": the income a NEW gem adds. */
export const formatGain = (g: number): string => {
  const pct = g * 100;
  if (pct < 0.05) return '<0.1%';
  return `+${pct < 10 ? pct.toFixed(1) : Math.round(pct)}%`;
};

/**
 * What a duplicate did for its gem: a star, the Radiant charge, or Lustre.
 * `up` marks the card that finished a rung.
 */
export function stepText(
  step: CardStep | undefined,
  gem: Pick<GemDef, 'rarity' | 'family'>,
): { kind: CardStep['kind']; head: string; sub: string | null; up: boolean } | null {
  if (!step || step.kind === 'new' || gem.family === null) return null;
  const { kind, have, need, level, levelUp: up } = step;
  if (kind === 'star')
    return { kind, head: `Star ${have}/${need}`, sub: up ? 'Radiant next' : null, up };
  if (kind === 'radiant')
    return have >= need
      ? { kind, head: 'Radiant ready', sub: 'Make it in the Workshop', up }
      : { kind, head: `Radiant ${have}/${need}`, sub: null, up };
  return {
    kind,
    head: `Lustre ${formatNumber(level)}`,
    sub: `+${Math.round(LUSTRE_STEP[gem.rarity] * 100)}% ${FAMILY_NAMES[gem.family]} damage`,
    up,
  };
}

/**
 * Layers, outside in: the button is the grid slot (deal flight, showcase move),
 * __pop carries the lift and the landing squash, __inner the flip. Each motion
 * has its own element so one never restarts another.
 */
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
  lite = false,
  showcase = false,
  payoff = null,
}: CardProps) {
  const { gem, card, revealed } = view;
  const t = TREATMENT[gem.rarity];
  const r = rarityIndex(gem.rarity);
  const flipMs = Math.round((reducedMotion ? 250 : t.flipMs) / speed);
  const flipped = revealed || stage === 'flip' || stage === 'land';
  const step = stepText(card.step, gem);
  const shattered = card.shards > 0;
  // A Lustre card levels its gem: it keeps its Shards chip but does not crack and dim.
  const cracked = shattered && step?.kind !== 'lustre';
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
      data-shatter={cracked ? '' : undefined}
      data-selected={selected ? '' : undefined}
      data-pickable={onTap ? '' : undefined}
      data-showcase={showcase && !reducedMotion ? '' : undefined}
      aria-label={flipped ? `${gem.name}, ${gem.rarity}` : 'Face-down card'}
      style={{
        '--flip-dur': `${flipMs}ms`,
        '--fan-delay': `${Math.round((index * 60) / speed)}ms`,
        '--pop': String(reducedMotion ? 1 : t.popScale),
        '--lift': String(reducedMotion ? 1 : t.liftScale),
        ...(t.preMs > 0 ? { '--pre-dur': `${Math.round(t.preMs / speed)}ms` } : {}),
        '--gem-a': gem.colors[0],
        '--gem-b': gem.colors[1],
      }}
      onClick={onTap}
    >
      {!lite && <span class="card__glow" aria-hidden="true" />}
      <span class="card__pop">
        <span class="card__inner">
          <span class="card__face card__back" aria-hidden="true">
            <span class="card__back-mark" />
            {!lite && <span class="card__sheen" />}
          </span>
          <span class="card__face card__front">
            {r >= 3 && !t.beam && <span class="card__rays" aria-hidden="true" />}
            {t.beam && <span class="card__beam" aria-hidden="true" />}
            <GemGlyph gem={gem} />
            <span class="card__name">{gem.name}</span>
            <span class="card__rarity">{gem.rarity}</span>
            {card.isNew && <span class="card__ribbon">NEW</span>}
            {card.isNew && payoff && payoff.incomeGain > 0 && (
              <span class="card__payoff" data-testid="card-payoff">
                <span class="card__gain">{formatGain(payoff.incomeGain)} Dust</span>
                {payoff.set && (
                  <span class="card__set">
                    {payoff.set.owned >= payoff.set.total
                      ? `${payoff.set.name} done`
                      : `${payoff.set.name} ${payoff.set.owned}/${payoff.set.total}`}
                  </span>
                )}
              </span>
            )}
            {step && (
              <span
                class="card__payoff card__step"
                data-testid="card-step"
                data-kind={step.kind}
                data-up={step.up ? '' : undefined}
              >
                <span class="card__gain">{step.head}</span>
                {step.sub && <span class="card__set">{step.sub}</span>}
              </span>
            )}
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
            {cracked && <span class="card__cracks" aria-hidden="true" />}
            {(!lite || r >= 3) && <span class="card__shine" aria-hidden="true" />}
            {!lite && <span class="card__flash" aria-hidden="true" />}
          </span>
        </span>
      </span>
    </button>
  );
}
