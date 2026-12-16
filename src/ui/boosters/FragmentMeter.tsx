import type { FragmentStatus } from '@facet/engine';

/** Five fragment pips toward the next booster; a badge when whole boosters wait. */
export function FragmentMeter({
  status,
  label = true,
}: {
  status: FragmentStatus;
  label?: boolean;
}) {
  const { progress, cost, queued } = status;
  return (
    <span
      class="frag-meter"
      data-testid="fragment-meter"
      data-progress={progress}
      aria-label={`Booster fragments: ${progress} of ${cost}${queued > 0 ? `, ${queued} more boosters ready` : ''}`}
    >
      <span class="frag-meter__pips" aria-hidden="true">
        {Array.from({ length: cost }, (_, i) => (
          <span key={i} class={`frag-meter__pip${i < progress ? ' frag-meter__pip--on' : ''}`} />
        ))}
      </span>
      {label && (
        <span class="frag-meter__text">
          {progress}/{cost}
          {queued > 0 && <span class="frag-meter__queued"> +{queued} ready</span>}
        </span>
      )}
    </span>
  );
}
