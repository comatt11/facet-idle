/**
 * The pack: idle sway with tier rim light, pre-roll tell shake, jagged tear.
 * Gestures (tap / hold / swipe up) are attached by the parent via attachGestures.
 */
import type { PackTier } from '@facet/content';
import { forwardRef } from 'preact/compat';
import type { Phase } from './revealMachine';
import type { Tell } from './rarity';

export interface PackProps {
  tier: PackTier;
  phase: Phase;
  /** Count of queued packs, shown as a badge. */
  queued?: number;
}

const tellOf = (phase: Phase): Tell | undefined => (phase.kind === 'tell' ? phase.tell : undefined);

export const Pack = forwardRef<HTMLDivElement, PackProps>(function Pack(
  { tier, phase, queued },
  ref,
) {
  const torn = phase.kind === 'tear' || phase.kind === 'fan' || phase.kind === 'reveal';
  const hidden = phase.kind === 'summary' || phase.kind === 'bulk';
  return (
    <div
      ref={ref}
      class="pack"
      data-testid="pack"
      data-tier={tier}
      data-phase={phase.kind}
      data-tell={tellOf(phase)}
      data-hold={phase.kind === 'tell' && phase.hold ? '' : undefined}
      data-torn={torn ? '' : undefined}
      data-hidden={hidden ? '' : undefined}
      role="button"
      tabIndex={0}
      aria-label={`${tier} pack. Tap to open, hold for a slow open, swipe up to open ten.`}
    >
      <div class="pack__body">
        <div class="pack__half pack__half--top">
          <span class="pack__label">{tier}</span>
        </div>
        <div class="pack__half pack__half--bottom">
          <span class="pack__facet" />
        </div>
      </div>
      {queued !== undefined && queued > 0 && (
        <span class="pack__badge" data-testid="pack-queued">
          ×{queued}
        </span>
      )}
    </div>
  );
});
