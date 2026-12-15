/**
 * The Attune confirm (E5, R8): one realm's rule, six families and Sigil, what Attune
 * resets and keeps, and the Essence it pays. Sealed realms open the same sheet
 * with the confirm disabled and the reason on it.
 */
import type { Content, ElementalFamily, RealmId } from '@facet/content';
import { PAIRED_MASTERY_DAMAGE, SIGIL_STRENGTH, SURFACE_FAMILIES } from '@facet/content';
import type { RealmView } from '@facet/engine';
import { familyMasteryOf, formatNumber } from '@facet/engine';
import { elementalFamilyColor } from '../art';
import { realmFamilyProgress, stableCollection } from '../collection/collection-index';
import { ConfirmSheet } from '../components/ConfirmSheet';
import { RealmEmblem } from './RealmEmblem';
import { ESSENCE_GLYPH, cap, familyName, realmDef, realmSet } from './realm-text';
import type { RealmSource } from './source';

const RESETS = ['Dust, turrets, depth and Volley (as a Refine)', 'Prisms and Prism perks'];
const KEEPS = [
  'Every gem, star, Radiant and relic',
  'Shards, Shard trees, Armory Marks',
  'Keys, trophies, Commissions, booster cards',
  'Essence, Essence perks and Sigils',
];

/**
 * Schema 8: each realm family pairs with the surface family in its column, so
 * the realm-wide figure is the average of the six surface masteries.
 */
export function pairedMasteryAvg(
  collection: Readonly<Record<string, { stars: number; radiant?: boolean }>>,
  content: Content,
): number {
  const m = familyMasteryOf(collection, content);
  let sum = 0;
  for (const f of SURFACE_FAMILIES) sum += m[f];
  return sum / SURFACE_FAMILIES.length;
}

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
  const paired = def ? pairedMasteryAvg(src.state.value.collection, src.content) : 0;
  const families = realmFamilyProgress(
    src.content,
    stableCollection(src.state.value.collection),
    realm,
  );
  const treasury = realmSet(src.content, realm, 'realmTreasury');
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
        <ul class="attune-sheet__fams" data-testid="attune-families">
          {families.map((f, i) => (
            <li
              key={f.family}
              title={`Pairs with ${familyName(SURFACE_FAMILIES[i]!)}`}
              style={{ '--family-color': elementalFamilyColor(f.family as ElementalFamily) }}
            >
              <span class="family__dot" aria-hidden="true" />
              <span class="attune-sheet__fam-name">{familyName(f.family)}</span>
              <span class="muted">
                {f.owned}/{f.total}
              </span>
            </li>
          ))}
        </ul>
        <dl class="kv kv--list">
          {gate && (
            <div>
              <dt>{name} gems</dt>
              <dd data-testid="attune-gems">
                {gate.owned}/{gate.total}
              </dd>
            </div>
          )}
          {def && (
            <div>
              <dt>Paired mastery</dt>
              <dd>+{Math.round(paired * PAIRED_MASTERY_DAMAGE * 100)}% in matching layers</dd>
            </div>
          )}
          <div>
            <dt>Sigil</dt>
            <dd data-testid="attune-sigil">
              {gate?.sigil
                ? `Earned: ${def?.ruleName} ${Math.round(SIGIL_STRENGTH * 100)}% everywhere`
                : `Complete ${treasury?.name ?? `the ${name} Treasury`} (all ${gate?.total ?? 120} gems)`}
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
