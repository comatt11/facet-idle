/**
 * The open-order queue: a conveyor of the next packs. Each shows its tier art,
 * its seal and a Free tag for dropped packs. Tap one to open it next.
 */
import type { Content } from '@facet/content';
import type { QueuedPack } from '@facet/engine';
import { Pack as PackArt } from '../art';
import { useOptionalStore } from '../store-context';
import { SealBadge, sealText } from './seals';

/** Packs shown on the conveyor; the rest are counted. */
export const CONVEYOR_SIZE = 8;

const SOURCE_LABEL: Partial<Record<QueuedPack['source'], string>> = {
  headStart: 'Free',
  boss: 'Boss',
  geode: 'Free',
  glint: 'Glint',
  haul: 'Haul',
  commission: 'Job',
  crate: 'Crate',
  debug: 'Free',
};

export interface QueueConveyorProps {
  queue: readonly QueuedPack[];
  content: Content;
  /** Index the next open will take (highlighted). */
  selected: number;
  onPick: (index: number) => void;
  /** Compact strip for the opening overlay. */
  compact?: boolean;
}

export function QueueConveyor({ queue, content, selected, onPick, compact }: QueueConveyorProps) {
  const realm = useOptionalStore()?.state?.value?.realm?.current ?? undefined;
  if (queue.length === 0) return null;
  const shown = queue.slice(0, CONVEYOR_SIZE);
  const more = queue.length - shown.length;
  const tierName = (t: string) => content.packs.find((p) => p.id === t)?.name ?? t;
  return (
    <ol
      class={`conveyor${compact ? ' conveyor--compact' : ''}`}
      data-testid={compact ? 'conveyor-compact' : 'conveyor'}
      aria-label="Pack queue. Tap a pack to open it next."
    >
      {shown.map((q, i) => {
        const tag = SOURCE_LABEL[q.source];
        const label = `${tierName(q.tier)}${q.seal ? `, ${sealText(q.seal, q.family, q.tier)}` : ''}${tag ? ` (${tag})` : ''}${i === selected ? ', opens next' : ''}`;
        return (
          <li key={i} class="conveyor__slot">
            <button
              type="button"
              class="conveyor__pack"
              data-tier={q.tier}
              data-seal={q.seal ?? undefined}
              data-selected={i === selected ? '' : undefined}
              data-testid="conveyor-pack"
              aria-pressed={i === selected}
              aria-label={label}
              onClick={() => onPick(i)}
            >
              <PackArt tier={q.tier} realm={realm} width={compact ? 26 : 36} />
              {q.seal && (
                <SealBadge
                  seal={q.seal}
                  family={q.family}
                  content={content}
                  size={compact ? 16 : 20}
                  class="conveyor__seal"
                />
              )}
              {tag && !compact && <span class="conveyor__tag">{tag}</span>}
            </button>
          </li>
        );
      })}
      {more > 0 && (
        <li class="conveyor__more" aria-label={`${more} more queued`}>
          +{more}
        </li>
      )}
    </ol>
  );
}
