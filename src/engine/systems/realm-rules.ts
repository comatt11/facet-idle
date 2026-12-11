/**
 * Elemental Realms: the six realm rules and their socket elements (E3).
 *
 * Contract (E0): Mods.realm.rules holds each rule's strength (1 attuned there,
 * SIGIL_STRENGTH with its Sigil, else 0; economy.ts ruleStrengths). The lode
 * system already applies every rule field of Mods.damage at its neutral
 * default: bossHpMult, weakTapPauseS (BossFight.pausedS), armorShedS,
 * erosionPerS, and emplacements applies chevronRateMult / chevronDamageMult.
 * Overkill carry is the existing Mods.damage.overkillCarry; Brittle and Geode
 * weights are Mods.damage.traitWeightBonus; Burn's shorter timer is a negative
 * Mods.damage.bossTimeS. Hooks: lodeBroken (Seeds, Burn reset), tick (Burn
 * damage via damageLode, Seed ripening), attune (clear run.rules).
 *
 * E3: this system's `mods` hook (rule strengths x ruleBoost into Mods.damage),
 * Burn stacks (run.rules), Flow's Return Haul +50%, Growth Seeds
 * (realm.seeds, seed.planted / seed.ripe, collectSeeds), the six socket
 * elements (FocusEffect kinds burnDamage ... chevronDamage into
 * Mods.realm.ruleBoost), paired mastery. No Dust income outside lode damage.
 */
import { NotImplementedError } from '../errors';
import type { GameState } from '../types';
import type { EngineSystem, SystemContext } from './types';

/** Collect every ripe Seed: each becomes a Bloom-sealed pack. (E3) */
export function collectSeeds(_s: GameState, _ctx: SystemContext): void {
  throw new NotImplementedError('collectSeeds', 'E3 realm rules');
}

export const realmRulesSystem: EngineSystem = {
  id: 'realm-rules',
};
