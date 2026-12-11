/**
 * Picker sheet for one socket: only the gems that can go in it (owned family
 * gems whose family is not in another socket), grouped by family under the
 * family's element, best points first, each with points and what they do.
 */
import { useComputed } from '@preact/signals';
import { useEffect, useMemo } from 'preact/hooks';
import type { GemId } from '@facet/content';
import { Gem } from '../art/Gem';
import { gemElement } from '../art/element';
import { onBackButton } from '../platform/shell';
import {
  effectText,
  eligibleGems,
  familyName,
  formatPoints,
  RARITY_NAME,
  type PickerGem,
  type SocketSource,
} from './source';

export function SocketPicker({
  source,
  slot,
  onPick,
  onClose,
}: {
  source: SocketSource;
  slot: number;
  /** `from` is the picked row (the fly-in starts there). */
  onPick: (gemId: GemId | null, from: DOMRect | null) => void;
  onClose: () => void;
}) {
  useEffect(() => onBackButton(() => (onClose(), true)), [onClose]);
  // Recompute the list only when the collection or the sockets change, not per tick.
  const key = useComputed(() => {
    const s = source.state.value;
    let stars = 0;
    for (const id in s.collection)
      stars += (s.collection[id]!.stars + 1) * (s.collection[id]!.radiant ? 7 : 1);
    return `${Object.keys(s.collection).length}#${stars}#${s.sockets.gems.join()}`;
  }).value;
  const list = useMemo(
    () => eligibleGems(source.state.peek(), source.content, slot),
    [key, source, slot],
  );
  const view = useMemo(() => source.sockets.peek()[slot], [key, source, slot]);
  if (!view) return null;
  const now = view.gemId ? source.content.gems.find((g) => g.id === view.gemId) : undefined;

  return (
    <div class="sheet-backdrop" onClick={onClose} data-testid="socket-picker">
      <div
        class="sheet socket-sheet"
        role="dialog"
        aria-modal="true"
        aria-labelledby="socket-sheet-title"
        onClick={(e) => e.stopPropagation()}
      >
        <div>
          <h2 id="socket-sheet-title" class="sheet__title">
            Socket {slot + 1}
            {now && view.element && (
              <span class="socket-sheet__now">
                {' '}
                · {now.name}, {view.element} {formatPoints(view.points)}
              </span>
            )}
          </h2>
          <p class="muted">
            A socketed gem stays yours. Its family sets the element; rarity and stars set the
            points.
            {list.taken.length > 0 &&
              ` ${list.taken.map((t) => `${familyName(t.family)} is in socket ${t.slot + 1}`).join(', ')}.`}
          </p>
        </div>
        <div class="socket-list" data-testid="socket-list">
          {list.families.length === 0 && (
            <p class="muted" data-testid="socket-none">
              No gem fits here yet. Open packs to find gems of another family.
            </p>
          )}
          {list.families.map((f) => (
            <section key={f.family} class="socket-fam" data-testid={`socket-fam-${f.family}`}>
              <h3 class={`socket-fam__head fam--${f.family}`}>
                <span>{f.element?.name ?? familyName(f.family)}</span>
                <small>
                  {familyName(f.family)} · {f.element?.description ?? ''}
                </small>
              </h3>
              <ul class="socket-rows">
                {f.gems.map((g) => (
                  <Row
                    key={g.gem.id}
                    g={g}
                    effect={f.element ? effectText(f.element.effect, g.points) : ''}
                    onPick={(from) => onPick(g.gem.id, from)}
                  />
                ))}
              </ul>
            </section>
          ))}
        </div>
        <div class="sheet__actions">
          <button type="button" class="btn btn--ghost" onClick={onClose} data-testid="socket-close">
            Close
          </button>
          <button
            type="button"
            class="btn btn--ghost"
            disabled={!view.gemId}
            onClick={() => onPick(null, null)}
            data-testid="socket-clear"
          >
            Empty socket
          </button>
        </div>
      </div>
    </div>
  );
}

function Row({
  g,
  effect,
  onPick,
}: {
  g: PickerGem;
  effect: string;
  onPick: (from: DOMRect | null) => void;
}) {
  return (
    <li>
      <button
        type="button"
        class={`socket-row${g.current ? ' socket-row--current' : ''}`}
        disabled={g.current}
        onClick={(e) =>
          onPick(
            (e.currentTarget as HTMLElement).querySelector('svg')?.getBoundingClientRect() ?? null,
          )
        }
        data-testid={`socket-gem-${g.gem.id}`}
        aria-label={`${g.gem.name}, ${RARITY_NAME[g.gem.rarity]}, ${formatPoints(g.points)} points: ${effect}${g.current ? ', socketed here' : ''}`}
      >
        <Gem
          cut={g.gem.cut}
          colors={g.gem.colors}
          rarity={g.gem.rarity}
          element={gemElement(g.gem)}
          radiant={g.radiant}
          size={36}
        />
        <span class="socket-row__text">
          <span class="socket-row__name">{g.gem.name}</span>
          <small style={{ color: `var(--rarity-${g.gem.rarity})` }}>
            {RARITY_NAME[g.gem.rarity]} ·{' '}
            {g.radiant ? 'Radiant' : g.stars > 0 ? '★'.repeat(g.stars) : 'no stars'}
          </small>
        </span>
        <span class="socket-row__pts">
          <b>{formatPoints(g.points)}</b>
          <small>{g.current ? 'Socketed' : effect}</small>
        </span>
      </button>
    </li>
  );
}
