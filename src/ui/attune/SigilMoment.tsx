/**
 * The Sigil moment: a realm's family completes, its Sigil medallion slams in
 * with a shockwave, and the line says what it does from now on. Waits for the
 * Attune sequence, a pack reveal, the welcome-back sheet and booster cards
 * (the same Complete set also earns a booster card, which goes first).
 */
import { useComputed } from '@preact/signals';
import { useEffect, useState } from 'preact/hooks';
import { SIGIL_STRENGTH } from '@facet/content';
import { formatNumber } from '@facet/engine';
import { boosterSets, pendingBoosters, seenBoosters } from '../boosters/boosters';
import { rewardsHeld } from '../components/Banners';
import { useReducedMotion } from '../opening/motion';
import { persistence } from '../persistence/WelcomeBackGate';
import { onBackButton } from '../platform';
import { useStore } from '../store-context';
import { realmDef, realmVars } from './look';
import { SigilMedallion } from './RealmGlyph';
import { attuneShow, shiftSigil, sigilQueue } from './state';

/** ms: the medallion lands (shockwave), then the text and button. */
export const SIGIL_TIMING = { slam: 700, ready: 1300 } as const;

type Phase = 'drop' | 'slam' | 'ready';

export function SigilMoment() {
  const store = useStore();
  const boostersWaiting = useComputed(
    () =>
      pendingBoosters(boosterSets(store.content, store.state.value.collection), seenBoosters.value)
        .length > 0,
  );
  const blocked =
    !!attuneShow.value ||
    rewardsHeld.value ||
    !!persistence.value?.welcomeBack.value ||
    boostersWaiting.value;
  const current = blocked ? undefined : sigilQueue.value[0];
  const reduced = useReducedMotion(store.state.value.settings.reducedMotion);
  const [phase, setPhase] = useState<Phase>('drop');

  const realm = current?.realm;
  useEffect(() => {
    if (!realm) return;
    if (reduced) {
      setPhase('ready');
      return;
    }
    setPhase('drop');
    const t = [
      setTimeout(() => setPhase('slam'), SIGIL_TIMING.slam),
      setTimeout(() => setPhase('ready'), SIGIL_TIMING.ready),
    ];
    return () => t.forEach(clearTimeout);
  }, [realm, reduced]);

  useEffect(() => (realm ? onBackButton(() => (shiftSigil(), true)) : undefined), [realm]);

  if (!current) return null;
  const def = realmDef(store.content, current.realm);
  const ready = phase === 'ready';
  const pct = Math.round(SIGIL_STRENGTH * 100);

  return (
    <div
      class={`sigil-moment sigil-moment--${phase}${reduced ? ' sigil-moment--still' : ''}`}
      role="dialog"
      aria-modal="true"
      aria-labelledby="sigil-title"
      data-testid="sigil-moment"
      data-phase={phase}
      data-realm={current.realm}
      style={realmVars(current.realm)}
    >
      <div class="sigil-moment__shock" aria-hidden="true" />
      <div class="sigil-moment__medal">
        <SigilMedallion realm={current.realm} size={168} />
      </div>
      <h2 id="sigil-title" class="sigil-moment__title">
        {def.name} Sigil
      </h2>
      <p class="sigil-moment__line" data-testid="sigil-line">
        {ready && (
          <>
            {def.ruleName ? <b>{def.ruleName}</b> : 'Its rule'} now works at {pct}% in every realm.
          </>
        )}
      </p>
      <p class="sigil-moment__essence" data-testid="sigil-essence">
        {ready && current.essence > 0 && `+${formatNumber(current.essence)} Essence`}
      </p>
      <button
        type="button"
        class={`btn sigil-moment__collect${ready ? ' sigil-moment__collect--on' : ''}`}
        onClick={shiftSigil}
        disabled={!ready}
        data-testid="sigil-collect"
      >
        Collect
      </button>
    </div>
  );
}
