/**
 * Armory sheet (turret expansion, T7): one row per hardpoint type from
 * Derived.armory with its Mark sprite, the Mark (numeral and five pips), what
 * the next Mark adds (the Mark step, plus content marks.iii / marks.v at III
 * and V) and the Shard cost. Marks are permanent and apply to every placed
 * copy. Buying one pops the row here; the ring replays its bolt-down on every
 * placed copy once the sheet closes (Emplacements.tsx).
 *
 * ArmoryGallery is the 30-sprite sheet (6 types x 5 Marks) for
 * ?debug&lab=emplacements&gallery=1.
 */
import { useEffect, useRef, useState } from 'preact/hooks';
import type { EmplacementDef, EmplacementTypeId } from '@facet/content';
import { EMPLACEMENT_TYPES, MARK_MAX } from '@facet/content';
import { formatNumber, type ArmoryTypeView } from '@facet/engine';
import { onBackButton } from '../platform/shell';
import { markNumeral } from './sprites';
import type { EmplacementSource } from './source';
import { TypeIcon } from './TypeIcon';

/** Pop length for a bought row (ms); matches .armory-row--up in emplacements.css. */
export const MARK_UP_MS = 900;

/** Multiplier on the type's Mark I numbers at `mark`. */
export const markScale = (def: EmplacementDef, mark: number): number =>
  1 + def.marks.perMark * (mark - 1);

/** What buying Mark `next` adds, in player words. */
export function nextMarkText(def: EmplacementDef, next: number): string {
  const step = `+${Math.round(def.marks.perMark * 100)}% numbers`;
  if (next === 3) return `${step}. ${def.marks.iii}`;
  if (next === MARK_MAX) return `${step}. ${def.marks.v}`;
  return `${step}.`;
}

/** The one-off reward a Mark pays (plan: III a sealed pack, V a Key). */
const rewardText = (next: number): string | null =>
  next === 3 ? 'Pays a sealed pack' : next === MARK_MAX ? 'Pays a Key' : null;

export function ArmorySheet({
  source,
  onClose,
}: {
  source: EmplacementSource;
  onClose: () => void;
}) {
  useEffect(() => onBackButton(() => (onClose(), true)), [onClose]);
  const view = source.armory.value;
  const shards = source.state.value.currencies.shards;
  const defs = source.content.emplacements;
  const [popped, setPopped] = useState<EmplacementTypeId | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
    },
    [],
  );

  const buy = (t: EmplacementTypeId) => {
    if (!source.buyMark(t)) return;
    setPopped(t);
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => setPopped(null), MARK_UP_MS);
  };

  return (
    <div class="sheet-backdrop" onClick={onClose} data-testid="armory-sheet">
      <div
        class="sheet hp-sheet armory-sheet"
        role="dialog"
        aria-modal="true"
        aria-labelledby="armory-title"
        onClick={(e) => e.stopPropagation()}
      >
        <div>
          <h2 id="armory-title" class="sheet__title">
            Armory
          </h2>
          <p class="muted">
            Marks are permanent and upgrade every copy of a type. You have{' '}
            <strong data-testid="armory-shards">{formatNumber(shards)}</strong> Shards.
          </p>
        </div>
        <ul class="hp-list" data-testid="armory-list">
          {view.types.map((t) => {
            const def = defs.find((d) => d.id === t.id);
            return def ? (
              <ArmoryRow key={t.id} def={def} t={t} popped={popped === t.id} onBuy={buy} />
            ) : null;
          })}
        </ul>
        <div class="sheet__actions">
          <button type="button" class="btn btn--ghost" onClick={onClose} data-testid="armory-close">
            Close
          </button>
        </div>
      </div>
    </div>
  );
}

function ArmoryRow({
  def,
  t,
  popped,
  onBuy,
}: {
  def: EmplacementDef;
  t: ArmoryTypeView;
  popped: boolean;
  onBuy: (t: EmplacementTypeId) => void;
}) {
  const next = t.mark + 1;
  const maxed = t.nextCost === null;
  const reward = maxed ? null : rewardText(next);
  return (
    <li
      class={`hp-row armory-row${popped ? ' armory-row--up' : ''}${t.mark >= MARK_MAX ? ' armory-row--v' : ''}`}
      data-testid={`armory-row-${t.id}`}
      data-mark={t.mark}
    >
      <span class="armory-row__icon">
        <TypeIcon key={`${t.id}${t.mark}`} type={t.id} size={52} mark={t.mark} plinth />
      </span>
      <div class="hp-row__text">
        <strong>
          {def.name}{' '}
          <span class="armory-row__mark" data-testid={`armory-mark-${t.id}`}>
            Mark {markNumeral(t.mark)}
          </span>
        </strong>
        <span
          class="armory-pips"
          role="img"
          aria-label={`Mark ${t.mark} of ${MARK_MAX}, numbers x${markScale(def, t.mark).toFixed(2)}`}
        >
          {Array.from({ length: MARK_MAX }, (_, i) => (
            <span key={i} class={`armory-pip${i < t.mark ? ' armory-pip--on' : ''}`} />
          ))}
          <span class="armory-pips__scale">x{markScale(def, t.mark).toFixed(2)}</span>
        </span>
        {t.mark >= 3 && <span class="armory-row__have">III: {def.marks.iii}</span>}
        {t.mark >= MARK_MAX && <span class="armory-row__have">V: {def.marks.v}</span>}
        {maxed ? (
          <span class="armory-row__next armory-row__next--max">Top Mark reached</span>
        ) : (
          <span class="armory-row__next" data-testid={`armory-next-${t.id}`}>
            Mark {markNumeral(next)}: {nextMarkText(def, next)}
            {reward && <span class="armory-row__reward"> {reward}.</span>}
          </span>
        )}
        {!t.unlocked && (
          <span class="hp-row__desc">Not placeable yet. Marks still carry over.</span>
        )}
      </div>
      {maxed ? (
        <span class="armory-row__done" aria-label="Top Mark">
          MAX
        </span>
      ) : (
        <button
          type="button"
          class={`btn btn--sm armory-buy${t.affordable ? '' : ' btn--dim'}`}
          disabled={!t.affordable}
          onClick={() => onBuy(t.id)}
          data-testid={`armory-buy-${t.id}`}
          aria-label={`Buy ${def.name} Mark ${markNumeral(next)} for ${formatNumber(t.nextCost ?? 0)} Shards`}
        >
          <span class="armory-buy__mk">Mk {markNumeral(next)}</span>
          <span class="armory-buy__cost">{formatNumber(t.nextCost ?? 0)}</span>
        </button>
      )}
    </li>
  );
}

/** The 30 Mark sprites, one row per type (?debug&lab=emplacements&gallery=1). */
export function ArmoryGallery() {
  return (
    <div class="armory-gallery" data-testid="armory-gallery">
      {EMPLACEMENT_TYPES.map((t) => (
        <div class="armory-gallery__row" key={t}>
          {Array.from({ length: MARK_MAX }, (_, i) => (
            <figure key={i} class="armory-gallery__cell">
              <TypeIcon type={t} size={56} mark={i + 1} plinth />
              <figcaption>
                {t} {markNumeral(i + 1)}
              </figcaption>
            </figure>
          ))}
        </div>
      ))}
    </div>
  );
}
