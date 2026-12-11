/**
 * Booster card reveal: a full-screen moment for each new card. The card drops
 * in face down, flips, and bursts; Collect files it. Cards earned while a pack
 * reveal or the welcome-back sheet is up wait until those close. A loaded save
 * with sets already complete gets its cards revealed here once.
 */
import { useComputed } from '@preact/signals';
import { useEffect, useState } from 'preact/hooks';
import { formatNumber } from '@facet/engine';
import { useAudio } from '../audio';
import { rewardsHeld } from '../components/Banners';
import { useReducedMotion } from '../opening/motion';
import { persistence } from '../persistence/WelcomeBackGate';
import { haptic } from '../platform/haptics';
import { useStore } from '../store-context';
import { BoosterCard } from './BoosterCard';
import {
  boostFor,
  boostPerCard,
  boosterColor,
  boosterSets,
  boosterTier,
  markSeen,
  pendingBoosters,
  seenBoosters,
} from './boosters';
import './boosters.css';

/** ms from mount: drop in, flip, burst. */
export const REVEAL_TIMING = { flip: 750, burst: 1100, ready: 1300 } as const;

type Phase = 'drop' | 'flip' | 'burst';

export function BoosterReveal() {
  const store = useStore();
  const audio = useAudio();
  const owned = useComputed(() => boosterSets(store.content, store.state.value.collection));
  const pending = pendingBoosters(owned.value, seenBoosters.value);
  const blocked = rewardsHeld.value || !!persistence.value?.welcomeBack.value;
  const current = !blocked ? pending[0] : undefined;
  const reduced = useReducedMotion(store.state.value.settings.reducedMotion);
  const [phase, setPhase] = useState<Phase>('drop');

  // Run the drop -> flip -> burst sequence for each card.
  const id = current?.id;
  useEffect(() => {
    if (!id) return;
    if (reduced) {
      setPhase('burst');
      return;
    }
    setPhase('drop');
    const haptics = store.state.peek().settings.haptics;
    const t = [
      setTimeout(() => {
        setPhase('flip');
        audio?.playEvent('card.flip');
        if (haptics) void haptic('light');
      }, REVEAL_TIMING.flip),
      setTimeout(() => {
        setPhase('burst');
        audio?.playEvent('card.reveal.legendary');
        if (haptics) {
          void haptic('heavy');
          setTimeout(() => void haptic('success'), 220);
        }
      }, REVEAL_TIMING.burst),
    ];
    return () => t.forEach(clearTimeout);
  }, [id, reduced]);

  if (!current) return null;

  const ownedIds = owned.value.map((s) => s.id);
  const index = owned.value.length - pending.length + 1;
  const collect = () => markSeen([current.id], ownedIds);
  const collectAll = () => markSeen(ownedIds, ownedIds);
  const shown = phase === 'burst';
  const total = boostFor(owned.value.length);
  const color = boosterColor(store.content, current);

  return (
    <div
      class={`booster-reveal booster-reveal--${phase}${reduced ? ' booster-reveal--still' : ''}`}
      role="dialog"
      aria-modal="true"
      aria-labelledby="booster-reveal-title"
      data-testid="booster-reveal"
      data-phase={phase}
      style={{ '--booster-color': color }}
    >
      <div class="booster-reveal__rays" aria-hidden="true" />
      <h2 id="booster-reveal-title" class="booster-reveal__title">
        {pending.length > 1 ? `Booster card ${index} of ${owned.value.length}` : 'Booster card!'}
      </h2>
      <div class="booster-reveal__stage" key={current.id}>
        <BoosterCard
          set={current}
          color={color}
          tier={boosterTier(current)}
          size="lg"
          side={phase === 'drop' ? 'back' : 'front'}
        />
        <div class="booster-reveal__sparks" aria-hidden="true">
          {Array.from({ length: 12 }, (_, i) => (
            <span key={i} class="booster-reveal__spark" style={{ '--i': i }} />
          ))}
        </div>
      </div>
      <p class="booster-reveal__line" aria-live="polite">
        {shown && (
          <>
            Set complete: <strong>{current.name}</strong>. Every turret deals x{boostPerCard()}{' '}
            more.
          </>
        )}
      </p>
      <p class="booster-reveal__total" data-testid="booster-total">
        {shown && (
          <>
            {owned.value.length} {owned.value.length === 1 ? 'card' : 'cards'}: turrets x
            {formatNumber(total)}
          </>
        )}
      </p>
      <div class={`booster-reveal__actions${shown ? ' booster-reveal__actions--on' : ''}`}>
        <button
          type="button"
          class="btn booster-reveal__collect"
          onClick={collect}
          disabled={!shown}
          data-testid="booster-collect"
        >
          Collect
        </button>
        {pending.length > 1 && (
          <button
            type="button"
            class="btn btn--ghost booster-reveal__all"
            onClick={collectAll}
            disabled={!shown}
            data-testid="booster-collect-all"
          >
            Collect all {pending.length}
          </button>
        )}
      </div>
    </div>
  );
}
