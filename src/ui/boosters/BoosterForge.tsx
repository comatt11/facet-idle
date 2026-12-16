/**
 * The booster forge (fragments rework, Dallas 2026-12-16): five fragments fly in
 * and fuse, the booster's rarity flashes, three effect cards deal face up and the
 * player keeps one. Opens by itself for a new offer once nothing else holds the
 * screen (a pack reveal, the welcome-back sheet, an Attune); "Later" puts the
 * offer off until the Power panel's Form button. Queued boosters run back to back.
 */
import { useEffect, useState } from 'preact/hooks';
import type { BoosterEffectId, BoosterRarity } from '@facet/content';
import { BOOSTER_FRAGMENT_COST, BOOSTER_RARITY_NAMES, boosterEffectDef } from '@facet/content';
import { completedSets, fragmentStatus } from '@facet/engine';
import { attuneShow } from '../attune/state';
import { useAudio } from '../audio';
import { rewardsHeld } from '../components/Banners';
import { useReducedMotion } from '../opening/motion';
import { persistence } from '../persistence/WelcomeBackGate';
import { onBackButton } from '../platform';
import { haptic } from '../platform/haptics';
import { useStore } from '../store-context';
import { BoosterCard } from './BoosterCard';
import {
  autoForgeOff,
  deferredOffer,
  forgeOpen,
  forgeRequested,
  offerKey,
  RARITY_COLOR,
} from './boosters';
import './boosters.css';

/** ms from the start of an offer: fragments fuse, cards deal, cards can be picked. Kept: fly-off. */
export const FORGE_TIMING = { fuse: 850, deal: 1300, pick: 1900, kept: 650 } as const;

type Phase = 'gather' | 'fuse' | 'deal' | 'pick' | 'kept';

const RARITY_EVENT: Record<
  BoosterRarity,
  'card.reveal.rare' | 'card.reveal.epic' | 'card.reveal.legendary' | 'card.reveal.mythic'
> = {
  rare: 'card.reveal.rare',
  epic: 'card.reveal.epic',
  legendary: 'card.reveal.legendary',
  mythic: 'card.reveal.mythic',
};

const HEAVY: Record<BoosterRarity, boolean> = {
  rare: false,
  epic: false,
  legendary: true,
  mythic: true,
};

export function BoosterForge() {
  const store = useStore();
  const audio = useAudio();
  const s = store.state.value;
  const offer = s.boosters.offer;
  const key = offerKey(offer);
  const auto = !autoForgeOff() && deferredOffer.value !== key;
  const blocked = rewardsHeld.value || !!persistence.value?.welcomeBack.value || !!attuneShow.value;
  const show = !!offer && (forgeRequested.value || auto) && !blocked;
  const reduced = useReducedMotion(s.settings.reducedMotion);
  const [phase, setPhase] = useState<Phase>('gather');
  const [sel, setSel] = useState<number | null>(null);

  useEffect(() => {
    forgeOpen.value = show;
    return () => {
      forgeOpen.value = false;
    };
  }, [show]);

  // Run gather -> fuse -> deal -> pick for each offer.
  const run = show ? key : null;
  useEffect(() => {
    if (!run || !offer) return;
    setSel(null);
    if (reduced) {
      setPhase('pick');
      return;
    }
    setPhase('gather');
    const haptics = store.state.peek().settings.haptics;
    const t = [
      setTimeout(() => {
        setPhase('fuse');
        audio?.playEvent(RARITY_EVENT[offer.rarity]);
        if (haptics) void haptic(HEAVY[offer.rarity] ? 'heavy' : 'medium');
      }, FORGE_TIMING.fuse),
      setTimeout(() => {
        setPhase('deal');
        audio?.playEvent('card.flip');
        if (haptics) void haptic('light');
      }, FORGE_TIMING.deal),
      setTimeout(() => setPhase('pick'), FORGE_TIMING.pick),
    ];
    return () => t.forEach(clearTimeout);
  }, [run, reduced]);

  const later = () => {
    deferredOffer.value = key;
    forgeRequested.value = false;
  };
  useEffect(() => (show ? onBackButton(() => (later(), true)) : undefined), [show, key]);

  if (!show || !offer) return null;

  const status = fragmentStatus(s, store.content, completedSets(s, store.content));
  const ownedOf = (e: BoosterEffectId) => s.boosters.owned.filter((b) => b.effect === e).length;
  const pickable = phase === 'pick';
  const keep = () => {
    if (sel === null || phase === 'kept') return;
    const pick = sel;
    const haptics = s.settings.haptics;
    audio?.playEvent('booster.formed');
    if (haptics) {
      void haptic('heavy');
      setTimeout(() => void haptic('success'), 200);
    }
    const done = () => {
      store.actions.chooseBooster(pick);
      // A queued booster deals next; the request carries over to it.
      if (!store.state.peek().boosters.offer) forgeRequested.value = false;
    };
    if (reduced) return done();
    setPhase('kept');
    setTimeout(done, FORGE_TIMING.kept);
  };
  const chosen = sel !== null ? offer.effects[sel] : undefined;
  const rarityName = BOOSTER_RARITY_NAMES[offer.rarity];

  return (
    <div
      class={`forge forge--${phase} forge--${offer.rarity}${reduced ? ' forge--still' : ''}`}
      role="dialog"
      aria-modal="true"
      aria-labelledby="forge-title"
      data-testid="booster-forge"
      data-phase={phase}
      data-rarity={offer.rarity}
      style={{ '--rarity-color': RARITY_COLOR[offer.rarity] }}
    >
      <div class="forge__rays" aria-hidden="true" />
      <h2 id="forge-title" class="forge__title">
        <span class="forge__rarity">{rarityName}</span> booster
      </h2>
      <p class="forge__sub">
        {BOOSTER_FRAGMENT_COST} fragments fused
        {status.queued > 0 && (
          <span data-testid="forge-queued">
            {' '}
            · {status.queued} more {status.queued === 1 ? 'booster' : 'boosters'} ready
          </span>
        )}
      </p>
      <div class="forge__core" aria-hidden="true">
        {Array.from({ length: BOOSTER_FRAGMENT_COST }, (_, i) => (
          <span key={i} class="forge__frag" style={{ '--i': i }} />
        ))}
        <span class="forge__flash" />
      </div>
      <div class="forge__cards" key={key}>
        {offer.effects.map((e, i) => (
          <BoosterCard
            key={e}
            effect={e}
            rarity={offer.rarity}
            index={i}
            side={phase === 'gather' || phase === 'fuse' ? 'back' : 'front'}
            selected={sel === i}
            owned={ownedOf(e)}
            onSelect={pickable ? () => setSel(i) : undefined}
          />
        ))}
      </div>
      <p class="forge__hint" aria-live="polite">
        {pickable && !chosen && 'Pick one to keep. It lasts forever.'}
        {chosen && phase !== 'kept' && 'Permanent: stays through Refine and Attune.'}
      </p>
      <div class={`forge__actions${pickable ? ' forge__actions--on' : ''}`}>
        <button
          type="button"
          class="btn forge__keep"
          onClick={keep}
          disabled={!pickable || sel === null}
          data-testid="booster-keep"
        >
          {chosen ? `Keep ${boosterEffectDef(chosen).name}` : 'Keep'}
        </button>
        <button
          type="button"
          class="btn btn--ghost forge__later"
          onClick={later}
          disabled={phase === 'kept'}
          data-testid="booster-later"
        >
          Later
        </button>
      </div>
    </div>
  );
}
