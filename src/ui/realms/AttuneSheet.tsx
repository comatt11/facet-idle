/**
 * The Attune confirm (E5): one realm's rule, family and Sigil, what Attune
 * resets and keeps, and the Essence it pays. Sealed realms open the same sheet
 * with the confirm disabled and the reason on it.
 */
import type { RealmId } from '@facet/content';
import { PAIRED_MASTERY_DAMAGE, REALM_FAMILY, SIGIL_STRENGTH } from '@facet/content';
import type { RealmView } from '@facet/engine';
import { familyMasteryOf, formatNumber } from '@facet/engine';
import { ConfirmSheet } from '../components/ConfirmSheet';
import { RealmEmblem } from './RealmEmblem';
import { ESSENCE_GLYPH, cap, familyName, realmDef } from './realm-text';
import type { RealmSource } from './source';

const RESETS = ['Dust, turrets, depth and Volley (as a Refine)', 'Prisms and Prism perks'];
const KEEPS = [
  'Every gem, star, Radiant and relic',
  'Shards, Shard trees, Armory Marks',
  'Keys, trophies, Commissions, booster cards',
  'Essence, Essence perks and Sigils',
];

/** Why Attune is off for this realm now, or null when it is allowed. */
export function attuneBlock(v: RealmView): string | null {
  if (!v.unlocked) return `Complete all ${v.surfaceSetsNeeded} sets to unlock Attune`;
  if (!v.canAttune) return 'Attune again once it pays Essence';
  return null;
}

export function AttuneSheet({
  src,
  v,
  realm,
  onConfirm,
  onCancel,
}: {
  src: RealmSource;
  v: RealmView;
  realm: RealmId;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  const def = realmDef(src.content, realm);
  const gate = v.gates.find((g) => g.id === realm);
  const block = attuneBlock(v);
  const here = v.current === realm;
  const name = def?.name ?? cap(realm);
  const paired = def
    ? familyMasteryOf(src.state.value.collection, src.content)[def.pairedFamily]
    : 0;
  const prisms = src.state.value.currencies.prisms;
  return (
    <ConfirmSheet
      title={here ? `Attune to ${name} again?` : `Attune to ${name}?`}
      confirmLabel={block ? (v.unlocked ? 'Not yet' : 'Sealed') : `Attune to ${name}`}
      confirmDisabled={block !== null}
      onConfirm={onConfirm}
      onCancel={onCancel}
    >
      <div class="attune-sheet" data-realm={realm} data-testid="attune-sheet">
        <div class="attune-sheet__head">
          <RealmEmblem realm={realm} size={40} />
          <div>
            <strong class="attune-sheet__rule">{def?.ruleName}</strong>
            <p>{def?.ruleDescription}</p>
          </div>
        </div>
        {def?.flavor && <p class="attune-sheet__flavor muted">{def.flavor}</p>}
        <dl class="kv kv--list">
          {gate && (
            <div>
              <dt>{familyName(gate.family)} gems</dt>
              <dd>
                {gate.owned}/{gate.total}
              </dd>
            </div>
          )}
          {def && (
            <div>
              <dt>{cap(def.pairedFamily)} mastery</dt>
              <dd>
                +{Math.round(paired * PAIRED_MASTERY_DAMAGE * 100)}% in{' '}
                {familyName(REALM_FAMILY[def.id])} layers
              </dd>
            </div>
          )}
          <div>
            <dt>Sigil</dt>
            <dd>
              {gate?.sigil
                ? `Earned: ${def?.ruleName} ${Math.round(SIGIL_STRENGTH * 100)}% everywhere`
                : `Complete ${gate ? familyName(gate.family) : name}`}
            </dd>
          </div>
        </dl>
        {block ? (
          <p class="attune-sheet__block" data-testid="attune-block">
            {block}.
          </p>
        ) : (
          <>
            <div class="attune-sheet__lists">
              <div>
                <h3>Resets</h3>
                <ul>
                  {RESETS.map((t) => (
                    <li key={t}>{t}</li>
                  ))}
                  {prisms > 0 && (
                    <li>
                      The {formatNumber(prisms)} {prisms === 1 ? 'Prism' : 'Prisms'} you hold now
                    </li>
                  )}
                </ul>
              </div>
              <div>
                <h3>Keeps</h3>
                <ul>
                  {KEEPS.map((t) => (
                    <li key={t}>{t}</li>
                  ))}
                </ul>
              </div>
            </div>
            <p class="attune-sheet__gain" data-testid="attune-gain">
              {v.essenceGain > 0
                ? `You gain ${ESSENCE_GLYPH} ${formatNumber(v.essenceGain)} Essence.`
                : v.attunes === 0
                  ? 'Your first Attune is free.'
                  : 'No Essence this time.'}
            </p>
          </>
        )}
      </div>
    </ConfirmSheet>
  );
}
