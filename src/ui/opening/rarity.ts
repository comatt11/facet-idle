/**
 * Per-rarity reveal treatment table (design doc, "Pack opening sequence and juice").
 * Durations are base milliseconds at speed 1; the machine divides by the reveal speed.
 * Pure data: the machine and the components read it, nothing writes it.
 */
import type { Rarity } from '@facet/content';
import { RARITIES } from '@facet/content';

export interface RarityTreatment {
  /** Pause before the flip (Legendary slow-mo charge, Mythic blackout + beam). */
  preMs: number;
  /** Flip duration. Base flip is 250 ms; Legendary 0.4x, Mythic 0.25x. */
  flipMs: number;
  /** Dwell after landing before the next card auto-reveals. */
  landMs: number;
  particles: number;
  /** Screen shake amplitude in px (0 = none). */
  shakePx: number;
  shakeMs: number;
  /** Scale the card pops to on landing before settling. */
  popScale: number;
  flash: boolean;
  blackout: boolean;
  beam: boolean;
}

export const TREATMENT: Readonly<Record<Rarity, RarityTreatment>> = {
  common: {
    preMs: 0,
    flipMs: 250,
    landMs: 150,
    particles: 4,
    shakePx: 0,
    shakeMs: 0,
    popScale: 1,
    flash: false,
    blackout: false,
    beam: false,
  },
  uncommon: {
    preMs: 0,
    flipMs: 250,
    landMs: 200,
    particles: 5,
    shakePx: 0,
    shakeMs: 0,
    popScale: 1.03,
    flash: false,
    blackout: false,
    beam: false,
  },
  rare: {
    preMs: 0,
    flipMs: 250,
    landMs: 320,
    particles: 6,
    shakePx: 0,
    shakeMs: 0,
    popScale: 1.05,
    flash: false,
    blackout: false,
    beam: false,
  },
  epic: {
    preMs: 0,
    flipMs: 250,
    landMs: 400,
    particles: 30,
    shakePx: 4,
    shakeMs: 150,
    popScale: 1.08,
    flash: false,
    blackout: false,
    beam: false,
  },
  legendary: {
    preMs: 600,
    flipMs: 625,
    landMs: 700,
    particles: 80,
    shakePx: 0,
    shakeMs: 0,
    popScale: 1.15,
    flash: true,
    blackout: false,
    beam: false,
  },
  mythic: {
    preMs: 600,
    flipMs: 1000,
    landMs: 1000,
    particles: 200,
    shakePx: 0,
    shakeMs: 0,
    popScale: 1.12,
    flash: false,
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

export const TELL_MS: Readonly<Record<Tell, number>> = { none: 120, rare: 300, epic: 400 };
/** Press-and-hold opens with the long tell. */
export const HOLD_TELL_MS = 900;
export const TEAR_MS = 400;
export const FAN_MS = 300;
export const FAN_STAGGER_MS = 60;
