/**
 * The pack on stage: the tier's foil-envelope art, floating centre screen with a
 * sheen sweep. The tell shakes it and leaks light through the seam, the tear rips
 * the crimped top strip off left to right and light spills out of the opening.
 * The cards sit behind the front of the pack (lower z-index) and rise out of it.
 * Gestures (tap / hold / swipe up) are attached by the parent via attachGestures.
 */
import type { Family, PackTier, Rarity, SealId } from '@facet/content';
import { forwardRef } from 'preact/compat';
import { Pack as PackArt } from '../art';
import { SealBadge } from '../packs/seals';
import { useStore } from '../store-context';
import type { Phase } from './revealMachine';
import type { Tell } from './rarity';

export interface PackProps {
  tier: PackTier;
  phase: Phase;
  /** Count of queued packs, shown as a badge. */
  queued?: number | undefined;
  /** Best rarity inside while the anticipation charge runs (colours the aura). */
  charge?: Rarity | undefined;
  /** Length of the charge, ms (drives the rising shake and glow). */
  chargeMs?: number | undefined;
  /** Seal on this pack (cracks during the seal phase), or null. */
  seal?: SealId | null | undefined;
  family?: Family | null | undefined;
  /** Cards in the pack being opened: the pack waits for the last one to leave before it drops. */
  cards?: number | undefined;
  /** Keep the pack off stage (a reroll re-reveals a card long after the pack is gone). */
  away?: boolean | undefined;
}

/** The tear line as a fraction of the pack's height (shared with the particle burst). */
export const TEAR_LINE = 0.21;

const tellOf = (phase: Phase): Tell | undefined => (phase.kind === 'tell' ? phase.tell : undefined);

export const Pack = forwardRef<HTMLDivElement, PackProps>(function Pack(
  { tier, phase, queued, charge, chargeMs, seal = null, family = null, cards = 0, away = false },
  ref,
) {
  const store = useStore();
  const { content } = store;
  // Elemental packs wear the attuned realm's art (E4); other tiers ignore it.
  const realm = store.state.value.realm.current ?? undefined;
  // The seal shows while waiting and cracks in the seal phase; it is gone once the tell starts.
  const sealShown =
    seal !== null && (phase.kind === 'idle' || phase.kind === 'seal' || phase.kind === 'summary');
  const hidden = away || phase.kind === 'summary';
  // Open 10: the pack is flung up off the stage as the grid pours in.
  const flung = phase.kind === 'bulk';
  const torn =
    !hidden && (phase.kind === 'tear' || phase.kind === 'fan' || phase.kind === 'reveal');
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
      data-flung={flung ? '' : undefined}
      data-charge={charge}
      data-seal={seal ?? undefined}
      data-stack={queued !== undefined && queued > 1 ? '' : undefined}
      style={{
        ...(chargeMs ? { '--charge-ms': `${chargeMs}ms` } : {}),
        '--cards': String(Math.max(1, cards)),
      }}
      role="button"
      tabIndex={0}
      aria-label={`${seal ? `${seal} sealed ` : ''}${tier} pack. Tap to open, hold for a slow open, swipe up to open ten.`}
    >
      <span class="pack__shadow" aria-hidden="true" />
      <span class="pack__aura" aria-hidden="true" />
      {phase.kind === 'idle' && (
        <span class="pack__twinkles" aria-hidden="true">
          <i />
          <i />
          <i />
          <i />
          <i />
        </span>
      )}
      {seal === 'twin' && phase.kind === 'seal' && (
        <span class="pack__twin" aria-hidden="true" data-testid="pack-twin" />
      )}
      <div class="pack__body">
        <span class="pack__spill" aria-hidden="true" />
        <div class="pack__half pack__half--bottom">
          <PackArt tier={tier} realm={realm} />
          <span class="pack__sheen" aria-hidden="true" />
        </div>
        {torn && (
          <div class="pack__half pack__half--top">
            <PackArt tier={tier} realm={realm} />
          </div>
        )}
        <span class="pack__slit" aria-hidden="true" />
      </div>
      {sealShown && (
        <SealBadge seal={seal} family={family} content={content} size={46} class="pack__seal" />
      )}
      {queued !== undefined && queued > 0 && (
        <span class="pack__badge" data-testid="pack-queued">
          ×{queued}
        </span>
      )}
    </div>
  );
});
