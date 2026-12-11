/**
 * Picker sheet for one hardpoint: every type, what it would do in this slot
 * (copy strength and Resonator boosts), locked types with their progress, and
 * the Prism unlock button for Prism Lance. Each row shows the type at its
 * Armory Mark; the Armory button opens the Armory sheet.
 */
import { useEffect } from 'preact/hooks';
import type { EmplacementDef, EmplacementTypeId } from '@facet/content';
import { formatNumber, neighbours, VETERANCY, type HardpointView } from '@facet/engine';
import { onBackButton } from '../platform/shell';
import { prismCost, previewStrength, unlockText, type EmplacementSource } from './source';
import { markNumeral } from './sprites';
import { TypeIcon } from './TypeIcon';

export const pct = (s: number): string => `${Math.round(s * 100)}%`;

const ordinal = (n: number): string => `${n}${['th', 'st', 'nd', 'rd'][n] ?? 'th'}`;

/** Why a type has the strength it would have here: copy rank, Resonator neighbours. */
export function strengthWhy(
  hardpoints: readonly HardpointView[],
  slot: number,
  type: EmplacementTypeId,
  name: string,
): string {
  const parts: string[] = [];
  const rank = hardpoints.filter((h) => h.open && h.slot < slot && h.type === type).length;
  if (rank > 0) parts.push(`${ordinal(rank + 1)} ${name}`);
  if (type !== 'beacon') {
    const res = neighbours(slot, hardpoints.length).filter(
      (i) => hardpoints[i]?.open && hardpoints[i]?.type === 'beacon',
    ).length;
    if (res > 0) parts.push(res > 1 ? 'two Resonators' : 'Resonator next door');
  }
  return parts.join(', ');
}

export function HardpointPicker({
  source,
  slot,
  onClose,
  onArmory,
}: {
  source: EmplacementSource;
  slot: number;
  onClose: () => void;
  /** Open the Armory sheet (closes this one). */
  onArmory?: () => void;
}) {
  useEffect(() => onBackButton(() => (onClose(), true)), [onClose]);
  const view = source.view.value;
  const state = source.state.value;
  const hp = view.hardpoints[slot];
  if (!hp) return null;
  const current = hp.type;
  const defs = source.content.emplacements;
  const nameOf = (t: EmplacementTypeId | null) =>
    t ? (defs.find((d) => d.id === t)?.name ?? t) : 'empty';
  const [left, right] = neighbours(slot, view.hardpoints.length);
  const nb = (i: number) => {
    const h = view.hardpoints[i]!;
    return h.open ? nameOf(h.type) : 'closed';
  };

  const place = (t: EmplacementTypeId | null) => {
    if (source.place(slot, t)) onClose();
  };

  return (
    <div class="sheet-backdrop" onClick={onClose} data-testid="hp-picker">
      <div
        class="sheet hp-sheet"
        role="dialog"
        aria-modal="true"
        aria-labelledby="hp-sheet-title"
        onClick={(e) => e.stopPropagation()}
      >
        <div>
          <h2 id="hp-sheet-title" class="sheet__title">
            Hardpoint {slot + 1}
            {current && hp.open && (
              <span class="hp-sheet__now">
                {' '}
                · {nameOf(current)} {pct(hp.strength)}
              </span>
            )}
          </h2>
          <p class="muted">
            {hp.open
              ? `Neighbours: ${nb(left)} (${left + 1}) and ${nb(right)} (${right + 1}).`
              : `Opens at depth ${hp.opensAt} this run (now ${formatNumber(state.run.lode.depth)}).`}
          </p>
          {current && hp.open && (
            <p class="muted hp-sheet__vet" data-testid="hp-vet">
              {hp.chevrons > 0
                ? `${hp.chevrons} chevron${hp.chevrons > 1 ? 's' : ''} this run: +${pct(hp.chevrons * VETERANCY.damagePerChevron)} damage.`
                : 'No chevrons yet.'}{' '}
              {hp.nextChevronAt !== null
                ? `Next at ${hp.nextChevronAt} lodes broken here (${formatNumber(hp.vetLodes)} so far).`
                : 'All chevrons earned.'}{' '}
              Swapping the turret here restarts its chevrons.
            </p>
          )}
        </div>
        <ul class="hp-list" data-testid="hp-list">
          {defs.map((def) => {
            const unlocked = view.unlocked.includes(def.id);
            const locked = view.locked.find((l) => l.id === def.id);
            return (
              <Row
                key={def.id}
                def={def}
                mark={state.armory.marks[def.id] ?? 1}
                unlocked={unlocked}
                isHere={current === def.id && hp.open}
                open={hp.open}
                preview={
                  unlocked && hp.open ? previewStrength(state, source.content, slot, def.id) : 0
                }
                why={
                  unlocked && hp.open
                    ? strengthWhy(view.hardpoints, slot, def.id, nameOf(def.id))
                    : ''
                }
                progress={locked?.progress ?? 0}
                buyable={locked?.buyable ?? false}
                onPlace={() => place(def.id)}
                onUnlock={() => source.unlock(def.id)}
              />
            );
          })}
        </ul>
        <div class="sheet__actions">
          <button type="button" class="btn btn--ghost" onClick={onClose} data-testid="hp-close">
            Close
          </button>
          {onArmory && (
            <button type="button" class="btn btn--ghost" onClick={onArmory} data-testid="hp-armory">
              Armory
            </button>
          )}
          <button
            type="button"
            class="btn btn--ghost"
            disabled={!current || !hp.open}
            onClick={() => place(null)}
            data-testid="hp-clear"
          >
            Remove turret
          </button>
        </div>
      </div>
    </div>
  );
}

function Row({
  def,
  mark,
  unlocked,
  isHere,
  open,
  preview,
  why,
  progress,
  buyable,
  onPlace,
  onUnlock,
}: {
  def: EmplacementDef;
  mark: number;
  unlocked: boolean;
  isHere: boolean;
  open: boolean;
  preview: number;
  why: string;
  progress: number;
  buyable: boolean;
  onPlace: () => void;
  onUnlock: () => void;
}) {
  const cost = prismCost(def);
  return (
    <li
      class={`hp-row${unlocked ? '' : ' hp-row--locked'}${isHere ? ' hp-row--here' : ''}`}
      data-testid={`hp-row-${def.id}`}
    >
      <TypeIcon type={def.id} size={44} dim={!unlocked} mark={mark} />
      <div class="hp-row__text">
        <strong>
          {def.name}
          {mark > 1 && (
            <span class={`hp-row__mark${mark >= 5 ? ' hp-row__mark--v' : ''}`}>
              {' '}
              Mark {markNumeral(mark)}
            </span>
          )}
        </strong>
        <span class="hp-row__desc">{def.description}</span>
        {unlocked ? (
          open && (
            <span class="hp-row__here" data-testid={`hp-preview-${def.id}`}>
              {isHere ? 'Placed here' : 'Here'}: {pct(preview)} strength
              {why && <span class="hp-row__why"> · {why}</span>}
            </span>
          )
        ) : (
          <span class="hp-row__lock">
            {unlockText(def)}
            <span class="meter hp-row__meter" aria-hidden="true">
              <span
                class="meter__fill"
                style={{ transform: `scaleX(${Math.max(0, Math.min(1, progress))})` }}
              />
            </span>
          </span>
        )}
      </div>
      {unlocked ? (
        <button
          type="button"
          class={`btn btn--sm${isHere || !open ? ' btn--dim' : ''}`}
          disabled={isHere || !open}
          onClick={onPlace}
          data-testid={`hp-place-${def.id}`}
        >
          {isHere ? 'Placed' : 'Place'}
        </button>
      ) : cost > 0 ? (
        <button
          type="button"
          class={`btn btn--sm${buyable ? '' : ' btn--dim'}`}
          disabled={!buyable}
          onClick={onUnlock}
          data-testid={`hp-unlock-${def.id}`}
          aria-label={`Unlock ${def.name} for ${cost} Prisms`}
        >
          {cost} Prisms
        </button>
      ) : (
        <span class="hp-row__pct">{pct(progress)}</span>
      )}
    </li>
  );
}
