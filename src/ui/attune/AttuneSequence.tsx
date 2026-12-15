/**
 * The Attune sequence: the transition between attune.start and attune.done.
 *
 *   gather  the surface collection spins up into a tightening ring
 *   drop    the camera falls down a shaft of strata; the ring collapses to a point
 *   shift   the realm's colour floods out from that point; its name and rule land,
 *           its gems bloom around the title
 *   land    the first Elemental pack drops onto the stage; Essence and resets show
 *   ready   buttons on
 *
 * About 5 s. Tap anywhere (or Skip, or back) jumps to ready. Reduced motion is a
 * plain cross-fade to the ready state. The lab (?debug&lab=attune) plays it over
 * any save without touching it.
 */
import { useEffect, useMemo, useState } from 'preact/hooks';
import { formatNumber } from '@facet/engine';
import { Gem, Pack, gemElement } from '../art';
import { openPacksRequest } from '../commissions/nav';
import { useReducedMotion } from '../opening/motion';
import { onBackButton } from '../platform';
import { useStore } from '../store-context';
import { realmDef, realmGems, realmVars, surfaceGems } from './look';
import { RealmGlyph } from './RealmGlyph';
import { type AttuneShow, closeAttune } from './state';

/** ms from start for each phase. Total to ready: 5.1 s (plan: 4 to 6 s). */
export const ATTUNE_TIMING = { drop: 1500, shift: 3000, land: 4200, ready: 5100 } as const;

export const ATTUNE_PHASES = ['gather', 'drop', 'shift', 'land', 'ready'] as const;
export type AttunePhase = (typeof ATTUNE_PHASES)[number];

const STREAKS = 14;
const STRATA = 26;

export function AttuneSequence({ show }: { show: AttuneShow }) {
  const store = useStore();
  const reduced = useReducedMotion(store.state.value.settings.reducedMotion);
  const [phase, setPhase] = useState<AttunePhase>(reduced ? 'ready' : 'gather');
  const def = realmDef(store.content, show.realm);
  const swirl = useMemo(() => surfaceGems(store.content, store.state.peek()), [show.id]);
  const bloom = useMemo(() => realmGems(store.content, show.realm), [show.id]);
  const ready = phase === 'ready';

  useEffect(() => {
    if (reduced) {
      setPhase('ready');
      return;
    }
    setPhase('gather');
    const t = (['drop', 'shift', 'land', 'ready'] as const).map((p) =>
      setTimeout(() => setPhase(p), ATTUNE_TIMING[p]),
    );
    return () => t.forEach(clearTimeout);
  }, [show.id, reduced]);

  const skip = () => setPhase('ready');
  useEffect(
    () =>
      onBackButton(() => {
        if (ready) closeAttune();
        else skip();
        return true;
      }),
    [ready],
  );

  const result = show.result;
  const pack = result?.packs.find((p) => p.source === 'attune') ?? result?.packs[0];
  const openIt = () => {
    closeAttune();
    openPacksRequest.value = true;
  };

  return (
    <div
      class={`attune attune--${phase}${reduced ? ' attune--still' : ''}`}
      role="dialog"
      aria-modal="true"
      aria-labelledby="attune-title"
      data-testid="attune-sequence"
      data-phase={phase}
      data-realm={show.realm}
      style={realmVars(show.realm)}
      onClick={ready ? undefined : skip}
    >
      <div class="attune__surface" aria-hidden="true" />
      <div class="attune__shaft" aria-hidden="true">
        <div class="attune__strata">
          {Array.from({ length: STRATA }, (_, i) => (
            <span key={i} class="attune__stratum" style={{ '--i': i }} />
          ))}
        </div>
        {Array.from({ length: STREAKS }, (_, i) => (
          <span
            key={i}
            class="attune__streak"
            style={{ '--x': `${(i * 37) % 100}%`, '--d': `${(i * 53) % 400}ms` }}
          />
        ))}
      </div>
      <div class="attune__flood" aria-hidden="true" />
      <div class="attune__rays" aria-hidden="true" />

      <div class="attune__swirl" aria-hidden="true">
        <div class="attune__ring">
          {swirl.map((g, i) => (
            <span
              key={g.id}
              class="attune__orbit"
              style={{ '--a': `${(360 * i) / swirl.length}deg`, '--i': i }}
            >
              <span class="attune__gem">
                <Gem cut={g.cut} colors={g.colors} rarity={g.rarity} size={34} />
              </span>
            </span>
          ))}
        </div>
        <span class="attune__core" />
      </div>

      <div class="attune__head">
        <p class="attune__kicker">{show.from ? 'Attuned' : 'Attune'}</p>
        <h2 id="attune-title" class="attune__title" data-testid="attune-title">
          <span class="attune__glyph">
            <RealmGlyph realm={show.realm} size={40} />
          </span>
          {def.name}
        </h2>
        {def.ruleName && (
          <p class="attune__rule" data-testid="attune-rule">
            <b>{def.ruleName}:</b> {def.ruleDescription}
          </p>
        )}
      </div>

      <div class="attune__bloom" aria-hidden="true">
        {bloom.map((g, i) => (
          <span
            key={g.id}
            class="attune__petal"
            style={{ '--a': `${(360 * i) / bloom.length - 90}deg`, '--i': i }}
          >
            <span class="attune__gem">
              <Gem
                cut={g.cut}
                colors={g.colors}
                rarity={g.rarity}
                element={gemElement(g)}
                size={30}
              />
            </span>
          </span>
        ))}
      </div>

      <div class="attune__stage">
        {pack && (
          <div class="attune__pack" data-testid="attune-pack">
            <Pack tier={pack.tier} realm={show.realm} width={104} />
          </div>
        )}
      </div>

      <div class="attune__lines" aria-live="polite">
        {result && result.essence > 0 && (
          <p class="attune__essence" data-testid="attune-essence">
            +{formatNumber(result.essence)} Essence
          </p>
        )}
        {result && (
          <p class="attune__note" data-testid="attune-note">
            {result.firstVisit
              ? `New realm: ${def.name} gems now drop from packs.`
              : `Back in ${def.name}.`}
            {result.prismsReset > 0 &&
              ` ${formatNumber(result.prismsReset)} ${result.prismsReset === 1 ? 'Prism' : 'Prisms'} and the run reset; your collection stays.`}
          </p>
        )}
      </div>

      <div class={`attune__actions${ready ? ' attune__actions--on' : ''}`}>
        {pack && (
          <button
            type="button"
            class="btn attune__open"
            onClick={openIt}
            disabled={!ready}
            data-testid="attune-open"
          >
            Open Elemental pack
          </button>
        )}
        <button
          type="button"
          class={`btn${pack ? ' btn--ghost' : ''} attune__continue`}
          onClick={closeAttune}
          disabled={!ready}
          data-testid="attune-continue"
        >
          {pack ? 'Later' : 'Continue'}
        </button>
      </div>

      {!ready && (
        <button
          type="button"
          class="attune__skip"
          onClick={(e) => {
            e.stopPropagation();
            skip();
          }}
          data-testid="attune-skip"
        >
          Skip
        </button>
      )}
    </div>
  );
}
