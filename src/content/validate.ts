import type { Content, Family, Rarity } from './types';
import { FAMILIES, GEMS_PER_FAMILY_BY_RARITY, RARITIES } from './types';

export interface ValidationIssue {
  path: string;
  message: string;
}

/**
 * Structural rules every content set must satisfy. WP1 extends this with its
 * own checks (name uniqueness, colour format, etc.). Returns [] when valid.
 */
export function validateContent(content: Content): ValidationIssue[] {
  const issues: ValidationIssue[] = [];
  const dup = (kind: string, ids: readonly string[]) => {
    const seen = new Set<string>();
    for (const id of ids) {
      if (seen.has(id)) issues.push({ path: `${kind}.${id}`, message: 'duplicate id' });
      seen.add(id);
    }
  };
  dup(
    'gems',
    content.gems.map((g) => g.id),
  );
  dup(
    'packs',
    content.packs.map((p) => p.id),
  );
  dup(
    'upgrades',
    content.upgrades.map((u) => u.id),
  );
  dup(
    'prismPerks',
    content.prismPerks.map((p) => p.id),
  );
  dup(
    'sets',
    content.sets.map((s) => s.id),
  );
  dup(
    'relicEffects',
    content.relicEffects.map((r) => r.id),
  );
  dup(
    'achievements',
    content.achievements.map((a) => a.id),
  );

  const relicIds = new Set(content.relicEffects.map((r) => r.id));
  for (const gem of content.gems) {
    if (gem.family === null && !gem.relicEffect)
      issues.push({ path: `gems.${gem.id}`, message: 'relic without relicEffect' });
    if (gem.relicEffect && !relicIds.has(gem.relicEffect))
      issues.push({ path: `gems.${gem.id}`, message: `unknown relicEffect ${gem.relicEffect}` });
    if (gem.relicEffect && gem.rarity !== 'mythic')
      issues.push({ path: `gems.${gem.id}`, message: 'relics must be mythic' });
  }

  // Only enforce family counts once the catalog has content; an empty catalog is valid.
  if (content.gems.length > 0) {
    for (const family of FAMILIES) {
      for (const rarity of RARITIES) {
        const n = countGems(content, family, rarity);
        const want = GEMS_PER_FAMILY_BY_RARITY[rarity];
        if (n !== want)
          issues.push({ path: `gems.${family}.${rarity}`, message: `expected ${want}, got ${n}` });
      }
    }
  }

  for (const pack of content.packs) {
    const sum = RARITIES.reduce((acc, r) => acc + pack.weights[r], 0);
    if (Math.abs(sum - 1) > 1e-6)
      issues.push({ path: `packs.${pack.id}.weights`, message: `weights sum to ${sum}, not 1` });
  }

  const upgradeIds = new Set(content.upgrades.map((u) => u.id));
  for (const up of content.upgrades) {
    if (up.requires && !upgradeIds.has(up.requires))
      issues.push({ path: `upgrades.${up.id}`, message: `unknown requires ${up.requires}` });
  }
  return issues;
}

function countGems(content: Content, family: Family, rarity: Rarity): number {
  return content.gems.filter((g) => g.family === family && g.rarity === rarity).length;
}

export function assertValidContent(content: Content): void {
  const issues = validateContent(content);
  if (issues.length > 0) {
    throw new Error(
      `Invalid content:\n${issues.map((i) => `  ${i.path}: ${i.message}`).join('\n')}`,
    );
  }
}
