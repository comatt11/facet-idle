/** Small text helpers shared by the Realms screen, HUD badge, filter and Power rows. */
import type { Content, ElementalFamily, RealmDef, RealmId, RealmRuleId } from '@facet/content';
import { ESSENCE_PRISM_DIVISOR, REALM_FAMILY, REALMS } from '@facet/content';

/** Essence's glyph on prices and the HUD (Dust ◆, Shards ✦, Keys ⚷, Prisms ◇). */
export const ESSENCE_GLYPH = '❖';

export const cap = (s: string): string => s.charAt(0).toUpperCase() + s.slice(1);

/** "Blaze" for blaze. */
export const familyName = (f: ElementalFamily): string => cap(f);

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

export const familyOfRealm = (id: RealmId): ElementalFamily => REALM_FAMILY[id];

/** Prisms this cycle for the next whole Essence (inverse of floor(sqrt(p / divisor))). */
export const prismsForEssence = (essence: number): number =>
  ESSENCE_PRISM_DIVISOR * essence * essence;

export const plural = (n: number, one: string, many = `${one}s`): string =>
  `${n} ${n === 1 ? one : many}`;
