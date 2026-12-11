/**
 * Jeweler's Choice: three gems face up, keep one. Cards fan out and bob; tap
 * one to select it, then Keep. The pick zooms in with the NEW treatment and the
 * other two crack and fall away, then the next pending offer (if any) shows.
 */
import type { ChoiceOffer } from '@facet/engine';
import { formatNumber, passedShards } from '@facet/engine';
import { MAX_STARS } from '@facet/content';
import { useEffect, useRef, useState } from 'preact/hooks';
import { Gem, gemElement } from '../art';
import { dispatch } from '../dispatch';
import { centerOf, collectTo, cssVar } from '../fx';
import { onBackButton } from '../platform/shell';
import { useStore } from '../store-context';
import { useReducedMotion } from '../opening/motion';

const SOURCE_TEXT: Record<ChoiceOffer['source'], string> = {
  boss: 'Boss record reward',
  milestone: 'Collection milestone',
  crate: 'Daily crate',
  debug: 'Debug offer',
};

/** How long the keep animation runs before the overlay moves on (ms). */
export const CHOICE_OUTRO_MS = 1100;

export function JewelersChoice({ onClose }: { onClose: () => void }) {
  const store = useStore();
  const state = store.state.value;
  const reducedMotion = useReducedMotion(state.settings.reducedMotion);
  const [selected, setSelected] = useState<number | null>(null);
  /** The offer being animated out after Keep (already applied in the engine). */
  const [outro, setOutro] = useState<{ offer: ChoiceOffer; pick: number } | null>(null);
  const cardsRef = useRef<HTMLDivElement>(null);

  useEffect(() => onBackButton(() => (onClose(), true)), [onClose]);

  const live = state.choices[0];
  const offer = outro?.offer ?? live;
  useEffect(() => {
    if (!outro) return;
    const id = setTimeout(
      () => {
        setOutro(null);
        setSelected(null);
        if (store.state.peek().choices.length === 0) onClose();
      },
      reducedMotion ? 250 : CHOICE_OUTRO_MS,
    );
    return () => clearTimeout(id);
  }, [outro]);

  // Nothing left to show (offer taken elsewhere): leave.
  useEffect(() => {
    if (!offer) onClose();
  }, [offer === undefined]);
  if (!offer) return null;
  const gems = offer.gems.map((id) => store.content.gems.find((g) => g.id === id)!).filter(Boolean);

  const keep = () => {
    if (selected === null || outro || !live) return;
    const gem = gems[selected];
    const el = cardsRef.current?.querySelectorAll<HTMLElement>('.choice-card')[selected];
    const ok = dispatch(() => {
      store.actions.chooseGem(0, selected);
      return true;
    });
    if (!ok) return;
    setOutro({ offer: live, pick: selected });
    if (gem && el && !reducedMotion) {
      const at = centerOf(el);
      setTimeout(() => {
        collectTo('collection', at, {
          count: 6,
          colors: [gem.colors[0], gem.colors[1], '#ffffff'],
          size: 3.5,
          durationMs: 700,
        });
        collectTo('shards', at, {
          count: 5,
          colors: [cssVar('--accent', '#b388ff'), '#ffffff'],
          durationMs: 650,
        });
      }, 420);
    }
  };

  const shardsForOthers = (pick: number) => passedShards(gems.filter((_, i) => i !== pick));

  return (
    <div
      class="choice"
      data-testid="choice"
      data-outro={outro ? '' : undefined}
      data-reduced-motion={reducedMotion ? '' : undefined}
      role="dialog"
      aria-modal="true"
      aria-label="Jeweler's Choice"
    >
      <div class="choice__head">
        <h2 class="choice__title">Jeweler's Choice</h2>
        <p class="choice__sub muted">
          {SOURCE_TEXT[offer.source]}. Keep one gem; the other two pay Shards.
          {state.choices.length > 1 && !outro ? ` ${state.choices.length} offers waiting.` : ''}
        </p>
      </div>
      <div class="choice__cards" ref={cardsRef}>
        {gems.map((g, i) => {
          // During the outro the engine has already applied the pick: hide the tags.
          const entry = outro ? undefined : state.collection[g.id];
          const isNew = !outro && !entry;
          const fate = outro ? (i === outro.pick ? 'kept' : 'passed') : undefined;
          return (
            <button
              key={`${g.id}-${i}`}
              type="button"
              class="choice-card"
              data-rarity={g.rarity}
              data-selected={selected === i ? '' : undefined}
              data-fate={fate}
              data-testid="choice-card"
              style={{
                '--i': String(i),
                '--gem-a': g.colors[0],
                '--gem-b': g.colors[1],
              }}
              aria-pressed={selected === i}
              aria-label={`${g.name}, ${g.rarity}${isNew ? ', new' : entry ? `, ${entry.stars} stars` : ''}`}
              disabled={!!outro}
              onClick={() => setSelected(i)}
            >
              <span class="choice-card__gem">
                <Gem
                  cut={g.cut}
                  colors={g.colors}
                  rarity={g.rarity}
                  element={gemElement(g)}
                  size={64}
                />
              </span>
              <span class="choice-card__name">{g.name}</span>
              <span class="choice-card__rarity">{g.rarity}</span>
              {isNew ? (
                <span class="choice-card__tag choice-card__tag--new">NEW</span>
              ) : entry ? (
                <span class="choice-card__tag">
                  {entry.stars >= MAX_STARS ? 'Max ★' : `★ ${entry.stars} → ${entry.stars + 1}`}
                </span>
              ) : null}
              {fate === 'kept' && <span class="choice-card__ribbon">KEPT</span>}
              {fate === 'passed' && <span class="choice-card__cracks" aria-hidden="true" />}
            </button>
          );
        })}
      </div>
      <div class="choice__bar">
        <button
          type="button"
          class="btn btn--block"
          data-testid="choice-keep"
          disabled={selected === null || !!outro}
          onClick={keep}
        >
          {selected === null || !gems[selected]
            ? 'Tap a gem'
            : `Keep ${gems[selected].name} · +${formatNumber(shardsForOthers(selected))} ✦`}
        </button>
        <button
          type="button"
          class="btn btn--ghost"
          data-testid="choice-later"
          disabled={!!outro}
          onClick={onClose}
        >
          Later
        </button>
      </div>
    </div>
  );
}
