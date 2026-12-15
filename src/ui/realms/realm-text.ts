/** Small text helpers shared by the Realms screen, HUD badge, filter and Power rows. */
import type { Content, Family, RealmDef, RealmId, RealmRuleId, SetBonusDef } from '@facet/content';
import { ESSENCE_PRISM_DIVISOR, FAMILY_NAMES, REALMS } from '@facet/content';

/** Essence's glyph on prices and the HUD (Dust ◆, Shards ✦, Keys ⚷, Prisms ◇). */
export const ESSENCE_GLYPH = '❖';

export const cap = (s: string): string => s.charAt(0).toUpperCase() + s.slice(1);

/** Player-facing family name (FAMILY_NAMES): "Blaze" for blaze. */
export const familyName = (f: Family): string => FAMILY_NAMES[f] ?? cap(f);

export function realmDef(content: Content, id: RealmId): RealmDef | undefined {
  return content.realms.find((d) => d.id === id);
}

export const realmName = (content: Content, id: RealmId): string =>
  realmDef(content, id)?.name ?? cap(id);

export function ruleName(content: Content, rule: RealmRuleId): string {
  return content.realms.find((d) => d.rule === rule)?.ruleName ?? cap(rule);
}

export const realmOfRule = (content: Content, rule: RealmRuleId): RealmId | undefined =>
  content.realms.find((d) => d.rule === rule)?.id;

/** Realms in display order (content order, falling back to REALMS). */
export const realmOrder = (content: Content): RealmId[] =>
  REALMS.filter((id) => content.realms.some((d) => d.id === id));

/** Prisms this cycle for the next whole Essence (inverse of floor(sqrt(p / divisor))). */
export const prismsForEssence = (essence: number): number =>
  ESSENCE_PRISM_DIVISOR * essence * essence;

export const plural = (n: number, one: string, many = `${one}s`): string =>
  `${n} ${n === 1 ? one : many}`;

/** A realm's Spectrum (one Mythic per family) or Treasury (all its gems; pays the Sigil) set. */
export function realmSet(
  content: Content,
  realm: RealmId,
  kind: 'realmSpectrum' | 'realmTreasury',
): SetBonusDef | undefined {
  return content.sets.find((s) => s.condition.kind === kind && s.condition.realm === realm);
}
