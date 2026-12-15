import type { Content, Family, Rarity } from './types';
import {
  EMPLACEMENT_TYPES,
  FAMILIES,
  GEMS_PER_FAMILY_BY_RARITY,
  RARITIES,
  REALM_FAMILIES,
  REALMS,
  isElementalFamily,
} from './types';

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
      // An elemental family is checked once it has any gem (E1 may land three realms at a time).
      if (isElementalFamily(family) && !content.gems.some((g) => g.family === family)) continue;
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

  // Phase 1 tables. Each may be empty; when present, ids are unique and weights sum to 1.
  dup(
    'lodeTraits',
    content.lodeTraits.map((t) => t.id),
  );
  dup(
    'seals',
    content.seals.map((t) => t.id),
  );
  dup(
    'commissions',
    content.commissions.map((c) => c.id),
  );
  const weightSum = (path: string, ws: readonly number[]) => {
    if (ws.length === 0) return;
    if (ws.some((w) => !(w >= 0)))
      issues.push({ path, message: 'weights must be non-negative numbers' });
    const sum = ws.reduce((a, w) => a + w, 0);
    if (Math.abs(sum - 1) > 1e-6) issues.push({ path, message: `weights sum to ${sum}, not 1` });
  };
  weightSum(
    'lodeTraits',
    content.lodeTraits.map((t) => t.weight),
  );
  weightSum(
    'seals',
    content.seals.map((t) => t.weight),
  );
  for (const t of content.lodeTraits) {
    if (!(t.hpMult > 0)) issues.push({ path: `lodeTraits.${t.id}`, message: 'hpMult must be > 0' });
    if (!(t.minDepth >= 1))
      issues.push({ path: `lodeTraits.${t.id}`, message: 'minDepth must be >= 1' });
  }
  for (const c of content.commissions) {
    if (!(c.goal >= 1)) issues.push({ path: `commissions.${c.id}`, message: 'goal must be >= 1' });
    if (c.kind === 'findRarity' && !c.rarity)
      issues.push({ path: `commissions.${c.id}`, message: 'findRarity needs a rarity' });
  }
  // Phase 2: emplacement ids are unique and from EMPLACEMENT_TYPES.
  dup(
    'emplacements',
    content.emplacements.map((e) => e.id),
  );
  for (const e of content.emplacements) {
    if (!(EMPLACEMENT_TYPES as readonly string[]).includes(e.id))
      issues.push({ path: `emplacements.${e.id}`, message: 'unknown emplacement type' });
    if (!(e.marks.perMark >= 0))
      issues.push({ path: `emplacements.${e.id}.marks`, message: 'perMark must be >= 0' });
  }
  // Turret expansion: one socket element per surface family and (schema 8) per realm at most.
  dup(
    'focusElements',
    content.focusElements.map((f) => f.realm ?? f.family),
  );
  for (const f of content.focusElements) {
    if (!(FAMILIES as readonly string[]).includes(f.family))
      issues.push({ path: `focusElements.${f.family}`, message: 'unknown family' });
    if (isElementalFamily(f.family) && f.realm === undefined)
      issues.push({ path: `focusElements.${f.family}`, message: 'elemental row needs its realm' });
    if (!(f.effect.perPoint >= 0))
      issues.push({ path: `focusElements.${f.family}`, message: 'perPoint must be >= 0' });
  }
  // Elemental Realms: realm ids from REALMS, each with its fixed family; perk costs >= 1.
  dup(
    'realms',
    content.realms.map((r) => r.id),
  );
  for (const r of content.realms) {
    if (!(REALMS as readonly string[]).includes(r.id))
      issues.push({ path: `realms.${r.id}`, message: 'unknown realm' });
    else if (r.families.join(',') !== REALM_FAMILIES[r.id].join(','))
      issues.push({
        path: `realms.${r.id}`,
        message: `families must be ${REALM_FAMILIES[r.id].join(',')}`,
      });
  }
  // Schema 8: Spectrum and Treasury name a known realm; at most one Treasury per realm (its Sigil).
  const treasuries = new Set<string>();
  for (const set of content.sets) {
    const c = set.condition;
    if (c.kind !== 'realmSpectrum' && c.kind !== 'realmTreasury') continue;
    if (!(REALMS as readonly string[]).includes(c.realm))
      issues.push({ path: `sets.${set.id}`, message: 'unknown realm' });
    if (c.kind === 'realmTreasury') {
      if (treasuries.has(c.realm))
        issues.push({ path: `sets.${set.id}`, message: `second Treasury for ${c.realm}` });
      treasuries.add(c.realm);
    }
  }
  dup(
    'essencePerks',
    content.essencePerks.map((p) => p.id),
  );
  for (const p of content.essencePerks)
    if (!(p.cost >= 1)) issues.push({ path: `essencePerks.${p.id}`, message: 'cost must be >= 1' });
  for (const a of content.achievements) {
    if (a.track !== undefined && (a.tier === undefined || a.goal === undefined))
      issues.push({
        path: `achievements.${a.id}`,
        message: 'a tracked trophy needs tier and goal',
      });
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
