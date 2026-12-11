import type { Content, ValidationIssue } from './index';
import { CUTS, FAMILIES, PACK_TIERS, SURFACE_CUTS, TREES, isElementalFamily } from './types';

const KEBAB = /^[a-z0-9]+(-[a-z0-9]+)*$/;
const HEX = /^#[0-9a-f]{3}([0-9a-f]{3})?$/i;

/**
 * WP1 catalog rules on top of validateContent: id and name shape, colours,
 * flavour, cut coverage, relic count, pack order, upgrade tree integrity.
 */
export function checkCatalog(content: Content): ValidationIssue[] {
  const issues: ValidationIssue[] = [];
  const push = (path: string, message: string) => issues.push({ path, message });

  const names = new Set<string>();
  const cutsUsed = new Set<string>();
  for (const g of content.gems) {
    if (!KEBAB.test(g.id)) push(`gems.${g.id}`, 'id is not kebab-case');
    if (names.has(g.name)) push(`gems.${g.id}`, `duplicate name ${g.name}`);
    names.add(g.name);
    if (g.name.trim().length === 0) push(`gems.${g.id}`, 'empty name');
    if (g.flavor.trim().length === 0) push(`gems.${g.id}`, 'empty flavor');
    if (g.flavor.includes('\n')) push(`gems.${g.id}`, 'flavor must be one line');
    for (const c of g.colors) if (!HEX.test(c)) push(`gems.${g.id}`, `bad colour ${c}`);
    if (g.colors[0].toLowerCase() === g.colors[1].toLowerCase())
      push(`gems.${g.id}`, 'primary and secondary colour are identical');
    if (!CUTS.includes(g.cut)) push(`gems.${g.id}`, `unknown cut ${g.cut}`);
    cutsUsed.add(g.cut);
    if (g.family !== null && g.relicEffect) push(`gems.${g.id}`, 'family gem with relicEffect');
    if (g.family !== null && !g.id.startsWith(`${g.family}-`))
      push(`gems.${g.id}`, `id must start with ${g.family}-`);
    if (g.family === null && !g.id.startsWith('relic-'))
      push(`gems.${g.id}`, 'relic id must start with relic-');
  }
  // Elemental cuts and families are checked once E1 adds elemental gems.
  const hasElemental = content.gems.some((g) => isElementalFamily(g.family));
  for (const cut of hasElemental ? CUTS : SURFACE_CUTS)
    if (!cutsUsed.has(cut)) push('gems', `cut ${cut} is never used`);
  for (const family of FAMILIES) {
    if (isElementalFamily(family) && !content.gems.some((g) => g.family === family)) continue;
    const used = new Set(content.gems.filter((g) => g.family === family).map((g) => g.cut));
    if (used.size < 6) push(`gems.${family}`, `only ${used.size} cuts used, want >= 6`);
  }

  const relics = content.gems.filter((g) => g.family === null);
  if (relics.length !== 13) push('gems', `expected 13 relics, got ${relics.length}`);
  const relicEffectsUsed = new Set(relics.map((r) => r.relicEffect));
  for (const e of content.relicEffects)
    if (!relicEffectsUsed.has(e.id)) push(`relicEffects.${e.id}`, 'effect not on any relic');
  if (relicEffectsUsed.size !== relics.length) push('gems', 'relics share a relicEffect');

  const packIds = content.packs.map((p) => p.id);
  if (packIds.join(',') !== PACK_TIERS.join(','))
    push('packs', `expected tiers ${PACK_TIERS.join(',')}, got ${packIds.join(',')}`);
  for (const p of content.packs) {
    if (p.gemsPerPack < 1) push(`packs.${p.id}`, 'gemsPerPack < 1');
    if (p.price.amount <= 0) push(`packs.${p.id}`, 'price must be positive');
    if (p.unlock.kind === 'opened' && !packIds.includes(p.unlock.tier))
      push(`packs.${p.id}`, `unlock tier ${p.unlock.tier} unknown`);
    if (p.pity && p.weights[p.pity.rarity] <= 0)
      push(`packs.${p.id}`, 'pity rarity has zero weight');
    if (p.guaranteedMinRarity && p.weights[p.guaranteedMinRarity] <= 0)
      push(`packs.${p.id}`, 'guaranteed rarity has zero weight');
  }

  const byId = new Map(content.upgrades.map((u) => [u.id, u]));
  for (const u of content.upgrades) {
    if (!KEBAB.test(u.id)) push(`upgrades.${u.id}`, 'id is not kebab-case');
    if (!TREES.includes(u.tree)) push(`upgrades.${u.id}`, `unknown tree ${u.tree}`);
    if (u.maxLevel < 1) push(`upgrades.${u.id}`, 'maxLevel < 1');
    if (u.baseCost <= 0) push(`upgrades.${u.id}`, 'baseCost must be positive');
    if (u.costGrowth < 1) push(`upgrades.${u.id}`, 'costGrowth < 1');
    const req = u.requires ? byId.get(u.requires) : undefined;
    if (req && req.tree !== u.tree) push(`upgrades.${u.id}`, 'requires a node in another tree');
    // Cycle check by walking requires.
    const seen = new Set<string>();
    let cur = u.requires;
    while (cur) {
      if (seen.has(cur) || cur === u.id) {
        push(`upgrades.${u.id}`, 'requires cycle');
        break;
      }
      seen.add(cur);
      cur = byId.get(cur)?.requires;
    }
  }
  for (const tree of TREES)
    if (!content.upgrades.some((u) => u.tree === tree)) push('upgrades', `tree ${tree} is empty`);

  for (const p of content.prismPerks) {
    if (!KEBAB.test(p.id)) push(`prismPerks.${p.id}`, 'id is not kebab-case');
    if (p.maxLevel < 1) push(`prismPerks.${p.id}`, 'maxLevel < 1');
    if (p.costPerLevel < 1) push(`prismPerks.${p.id}`, 'costPerLevel < 1');
    if (p.effect.kind === 'startTier' && p.effect.tiersByLevel.length !== p.maxLevel)
      push(`prismPerks.${p.id}`, 'tiersByLevel length must equal maxLevel');
  }

  for (const s of content.sets)
    if (s.effect.trim().length === 0) push(`sets.${s.id}`, 'empty effect');
  for (const a of content.achievements) {
    if (!KEBAB.test(a.id)) push(`achievements.${a.id}`, 'id is not kebab-case');
    if (a.reward && a.reward.amount <= 0) push(`achievements.${a.id}`, 'reward must be positive');
  }
  return issues;
}
