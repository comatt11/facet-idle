/**
 * Per-rarity reveal treatment table (design doc, "Pack opening sequence and juice").
 * Durations are base milliseconds at speed 1; the machine divides by the reveal speed.
 * Pure data: the machine and the components read it, nothing writes it.
 */
import type { Rarity } from '@facet/content';
import { RARITIES } from '@facet/content';

export interface RarityTreatment {
  /** Pause before the flip (Epic shiver, Legendary slow-mo charge, Mythic blackout + beam). */
  preMs: number;
  /** Flip duration. Commons snap over, Legendary and Mythic turn in slow motion. */
  flipMs: number;
  /** Dwell after landing before the next card auto-reveals. */
  landMs: number;
  particles: number;
  /** Screen shake amplitude in px (0 = none). Scales with rarity: 2 / 6 / 9 / 14. */
  shakePx: number;
  shakeMs: number;
  /** Scale the card pops to on landing before settling. */
  popScale: number;
  /** Scale the card lifts to while it turns over, before it slams down. */
  liftScale: number;
  flash: boolean;
  blackout: boolean;
  beam: boolean;
}

export const TREATMENT: Readonly<Record<Rarity, RarityTreatment>> = {
  common: {
    preMs: 0,
    flipMs: 220,
    landMs: 130,
    particles: 6,
    shakePx: 0,
    shakeMs: 0,
    liftScale: 1.04,
    popScale: 1,
    flash: false,
    blackout: false,
    beam: false,
  },
  uncommon: {
    preMs: 0,
    flipMs: 220,
    landMs: 170,
    particles: 10,
    shakePx: 0,
    shakeMs: 0,
    liftScale: 1.05,
    popScale: 1.03,
    flash: false,
    blackout: false,
    beam: false,
  },
  rare: {
    preMs: 0,
    flipMs: 250,
    landMs: 320,
    particles: 16,
    shakePx: 2,
    shakeMs: 140,
    liftScale: 1.07,
    popScale: 1.06,
    flash: false,
    blackout: false,
    beam: false,
  },
  epic: {
    preMs: 160,
    flipMs: 280,
    landMs: 420,
    particles: 40,
    shakePx: 6,
    shakeMs: 260,
    liftScale: 1.1,
    popScale: 1.1,
    flash: true,
    blackout: false,
    beam: false,
  },
  legendary: {
    preMs: 560,
    flipMs: 600,
    landMs: 650,
    particles: 90,
    shakePx: 9,
    shakeMs: 420,
    liftScale: 1.12,
    popScale: 1.15,
    flash: true,
    blackout: false,
    beam: false,
  },
  mythic: {
    preMs: 600,
    flipMs: 950,
    landMs: 850,
    particles: 200,
    shakePx: 14,
    shakeMs: 800,
    liftScale: 1.12,
    popScale: 1.12,
    flash: true,
    blackout: true,
    beam: true,
  },
};

export const rarityIndex = (r: Rarity): number => RARITIES.indexOf(r);

export const bestRarity = (rarities: readonly Rarity[]): Rarity =>
  rarities.reduce<Rarity>((best, r) => (rarityIndex(r) > rarityIndex(best) ? r : best), 'common');

/** Pre-roll tell: no shake for Common/Uncommon, small for Rare, hard + colour pulse for Epic+. */
export type Tell = 'none' | 'rare' | 'epic';
export const tellFor = (best: Rarity): Tell =>
  rarityIndex(best) >= rarityIndex('epic') ? 'epic' : best === 'rare' ? 'rare' : 'none';

/**
 * Anticipation length by the best rarity inside (squash, rising shake and glow
 * charge before the tear). Longer for bigger pulls; Quick Tear still divides it.
 */
export const TELL_MS_BY_BEST: Readonly<Record<Rarity, number>> = {
  common: 220,
  uncommon: 220,
  rare: 380,
  epic: 520,
  legendary: 600,
  mythic: 600,
};
/** Press-and-hold opens with the long tell. */
export const HOLD_TELL_MS = 900;
export const TEAR_MS = 400;
export const FAN_MS = 300;
export const FAN_STAGGER_MS = 60;
