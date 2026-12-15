/**
 * Goals > Realms (E5): the Attune unlock track, where the player is now, the six
 * realm gates with Sigils, the Attune confirm, and Essence perks.
 *
 * Reads a RealmSource (live store, or the ?debug&lab=realms mock). E7 plays the
 * Attune sequence on attune.start / attune.done; this screen only confirms.
 */
import { useSignal } from '@preact/signals';
import type { Content, ElementalFamily, RealmId } from '@facet/content';
import { REALM_RULES, SIGIL_STRENGTH } from '@facet/content';
import type { RealmGateView, RealmView } from '@facet/engine';
import { formatNumber, isSurfaceSet } from '@facet/engine';
import { elementalFamilyColor } from '../art';
import { realmFamilyProgress, stableCollection } from '../collection/collection-index';
import { allSetProgress, gemsForSet } from '../collection/collection-math';
import { Panel } from '../components/Panel';
import { pushToast } from '../dispatch';
import { haptic } from '../platform';
import { AttuneSheet } from './AttuneSheet';
import { EssencePerks } from './EssencePerks';
import { RealmEmblem } from './RealmEmblem';
import {
  ESSENCE_GLYPH,
  familyName,
  plural,
  prismsForEssence,
  realmDef,
  realmName,
  realmOfRule,
  realmSet,
  ruleName,
} from './realm-text';
import type { RealmSource } from './source';
import { useRealmSource } from './source';
import './realms.css';

export function RealmsPanel({ source }: { source?: RealmSource } = {}) {
  const live = useRealmSource();
  const src = source ?? live;
  const v = src.view.value;
  const picked = useSignal<RealmId | null>(null);

  const attune = (realm: RealmId) => {
    picked.value = null;
    const res = src.attune(realm);
    if (!res) return;
    void haptic('heavy');
    const name = realmName(src.content, realm);
    pushToast(
      `Attuned to ${name}${res.essence > 0 ? `: +${res.essence} Essence` : ''}. ${name} gems now drop`,
    );
  };

  return (
    <div class="stack realms" data-testid="realms" data-lab={src.lab ? '1' : undefined}>
      {v.unlocked ? <CyclePanel src={src} v={v} /> : <UnlockPanel src={src} v={v} />}
      <Panel
        title="Realms"
        testId="realm-gates"
        aside={
          <span class="muted" data-testid="realm-sigils">
            Sigils {v.gates.filter((g) => g.sigil).length}/{v.gates.length}
          </span>
        }
      >
        <div class="realm-gates">
          {v.gates.map((g) => (
            <GateCard
              key={g.id}
              src={src}
              gate={g}
              sealed={!v.unlocked}
              onOpen={() => (picked.value = g.id)}
            />
          ))}
        </div>
      </Panel>
      {(v.unlocked || v.essence > 0) && <EssencePerks src={src} v={v} />}
      {picked.value && (
        <AttuneSheet
          src={src}
          v={v}
          realm={picked.value}
          onConfirm={() => attune(picked.value!)}
          onCancel={() => (picked.value = null)}
        />
      )}
    </div>
  );
}

/** Before Attune unlocks: sets toward 20/20 and which surface sets are missing. */
function UnlockPanel({ src, v }: { src: RealmSource; v: RealmView }) {
  const missing = allSetProgress(src.content, src.state.value.collection).filter(
    (p) => isSurfaceSet(p.set) && !p.complete,
  );
  return (
    <Panel
      title="Attune"
      testId="realm-unlock"
      aside={
        <span class="muted" data-testid="realm-sets">
          Sets {v.surfaceSets}/{v.surfaceSetsNeeded}
        </span>
      }
    >
      <div class="meter" aria-hidden="true">
        <div
          class="meter__fill"
          style={{ transform: `scaleX(${Math.min(1, v.surfaceSets / v.surfaceSetsNeeded)})` }}
        />
      </div>
      <p class="realms__lead">
        Complete every set to unlock Attune: pick an Elemental realm and its 120 gems start
        dropping. Your collection stays.
      </p>
      {missing.length > 0 && (
        <div class="realms__missing" data-testid="realm-missing">
          <span class="muted">Still to complete</span>
          <ul class="realm-chips realm-chips--panel">
            {missing.map((p) => (
              <li key={p.set.id} class="realm-chip">
                {p.set.name}{' '}
                <span class="muted">
                  {p.owned}/{p.total}
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </Panel>
  );
}

/** After the unlock: where the player is, this cycle's numbers, active rules and Seeds. */
function CyclePanel({ src, v }: { src: RealmSource; v: RealmView }) {
  const r = src.state.value.realm;
  const here = v.current;
  const def = here ? realmDef(src.content, here) : undefined;
  const nextEssence = v.essenceGain + 1;
  const active = REALM_RULES.filter((rule) => v.rules[rule] > 0);
  return (
    <Panel
      title="Attune"
      testId="realm-cycle"
      aside={<span class="muted">{plural(v.attunes, 'Attune')}</span>}
    >
      <div class="realm-here" data-realm={here ?? 'surface'} data-testid="realm-here">
        {here ? <RealmEmblem realm={here} size={32} /> : <span class="realm-here__dot" />}
        <div class="realm-here__text">
          <strong>{here ? `${realmName(src.content, here)} realm` : 'Surface'}</strong>
          <span class="muted">
            {def
              ? `${def.name} gems drop · ${def.ruleName} is on`
              : 'Pick a realm below for your first Attune.'}
          </span>
        </div>
      </div>
      <dl class="kv kv--list">
        <div>
          <dt>Essence</dt>
          <dd data-testid="realm-essence">
            {ESSENCE_GLYPH} {formatNumber(v.essence)}
          </dd>
        </div>
        {here && (
          <>
            <div>
              <dt>Cycle score</dt>
              <dd data-testid="realm-cycle-score">{formatNumber(v.cycleScore)}</dd>
            </div>
            <div>
              <dt>Prisms this cycle</dt>
              <dd>{formatNumber(r.cyclePrisms)}</dd>
            </div>
            <div>
              <dt>Refines this cycle</dt>
              <dd>{r.cycleRefines}</dd>
            </div>
          </>
        )}
        <div>
          <dt>Attune now</dt>
          <dd data-testid="realm-gain">
            {here === null && v.attunes === 0 ? 'Free' : `+${formatNumber(v.essenceGain)} Essence`}
          </dd>
        </div>
      </dl>
      {here && (
        <p class="realms__hint muted" data-testid="realm-next-essence">
          {v.canAttune ? '' : 'Attune again once it pays Essence. '}
          {`Essence ${nextEssence} at ${formatNumber(prismsForEssence(nextEssence))} Prisms this cycle.`}
        </p>
      )}
      {active.length > 0 && (
        <ul class="realm-chips realm-chips--panel" data-testid="realm-rules">
          {active.map((rule) => {
            const id = realmOfRule(src.content, rule);
            const full = v.rules[rule] >= 1;
            return (
              <li key={rule} class="realm-chip realm-chip--rule" data-realm={id}>
                {id && <RealmEmblem realm={id} size={14} />}
                {ruleName(src.content, rule)} {Math.round(v.rules[rule] * 100)}%
                {!full && <span class="muted"> Sigil</span>}
              </li>
            );
          })}
        </ul>
      )}
      {v.seedsGrowing + v.seedsRipe > 0 && (
        <p class="realms__hint" data-testid="realm-seeds">
          Seeds: {v.seedsGrowing} growing, {v.seedsRipe} ripe. Collect them in the Mine.
        </p>
      )}
    </Panel>
  );
}

function GateCard({
  src,
  gate,
  sealed,
  onOpen,
}: {
  src: RealmSource;
  gate: RealmGateView;
  sealed: boolean;
  onOpen: () => void;
}) {
  const def = realmDef(src.content, gate.id);
  const fams = realmFamilyProgress(
    src.content,
    stableCollection(src.state.value.collection),
    gate.id,
  );
  const mythics = spectrumCount(src.content, src.state.value.collection, gate.id);
  const cls = [
    'realm-gate',
    sealed && 'realm-gate--sealed',
    gate.current && 'realm-gate--here',
    gate.sigil && 'realm-gate--sigil',
  ]
    .filter(Boolean)
    .join(' ');
  return (
    <button
      type="button"
      class={cls}
      data-realm={gate.id}
      onClick={onOpen}
      data-testid={`realm-gate-${gate.id}`}
      aria-label={`${def?.name ?? gate.id} realm${sealed ? ', sealed' : ''}${gate.current ? ', attuned' : ''}${gate.sigil ? ', Sigil earned' : ''}, ${gate.owned} of ${gate.total} gems`}
    >
      <span class="realm-gate__top">
        <RealmEmblem realm={gate.id} size={30} />
        {gate.current && <span class="realm-gate__tag">Here</span>}
        {!gate.current && gate.sigil && <span class="realm-gate__tag">Sigil</span>}
        {sealed && (
          <span class="realm-gate__tag realm-gate__tag--sealed" aria-hidden="true">
            Sealed
          </span>
        )}
      </span>
      <span class="realm-gate__name">{def?.name ?? gate.id}</span>
      <span class="realm-gate__rule">{def?.ruleName}</span>
      <span class="realm-gate__fam" data-testid={`realm-gate-count-${gate.id}`}>
        {gate.owned}/{gate.total} <span class="muted">gems</span>
      </span>
      <span class="realm-gate__strip" aria-hidden="true">
        {fams.map((f) => (
          <span
            key={f.family}
            class="realm-gate__seg"
            title={familyName(f.family)}
            style={{ '--family-color': elementalFamilyColor(f.family as ElementalFamily) }}
          >
            <span style={{ transform: `scaleX(${f.total > 0 ? f.owned / f.total : 0})` }} />
          </span>
        ))}
      </span>
      <span
        class={`realm-gate__spectrum${gate.spectrum ? ' realm-gate__spectrum--done' : ''}`}
        data-testid={`realm-gate-spectrum-${gate.id}`}
      >
        {gate.spectrum ? 'Spectrum ✓' : `Spectrum ${mythics}/${fams.length}`}
      </span>
      {gate.sigil && !gate.current && (
        <span class="realm-gate__sigil">{Math.round(SIGIL_STRENGTH * 100)}% everywhere</span>
      )}
    </button>
  );
}

/** Mythics owned of a realm's Spectrum set (one per family). */
function spectrumCount(
  content: Content,
  collection: Readonly<Record<string, unknown>>,
  realm: RealmId,
): number {
  const set = realmSet(content, realm, 'realmSpectrum');
  if (!set) return 0;
  let n = 0;
  for (const id of gemsForSet(content, set)) if (id in collection) n += 1;
  return n;
}
