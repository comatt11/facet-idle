import type { AchievementDef } from './types';

/**
 * Achievements persist through Refine. Key rewards are the only Key source
 * outside family completion, Royal drops and Refine itself.
 */
export const ACHIEVEMENTS: readonly AchievementDef[] = [
  { id: 'first-pack', name: 'First Tear', description: 'Open your first pack.' },
  {
    id: 'packs-100',
    name: 'Habit',
    description: 'Open 100 packs.',
    reward: { currency: 'shards', amount: 50 },
  },
  {
    id: 'packs-1000',
    name: 'Compulsion',
    description: 'Open 1,000 packs.',
    reward: { currency: 'keys', amount: 1 },
  },
  {
    id: 'gems-10',
    name: 'Starter Tray',
    description: 'Own 10 unique gems.',
    reward: { currency: 'shards', amount: 10 },
  },
  {
    id: 'gems-50',
    name: 'Display Case',
    description: 'Own 50 unique gems.',
    reward: { currency: 'shards', amount: 100 },
  },
  {
    id: 'gems-100',
    name: 'Vault',
    description: 'Own 100 unique gems.',
    reward: { currency: 'keys', amount: 1 },
  },
  { id: 'first-rare', name: 'Something Blue', description: 'Find your first Rare.' },
  { id: 'first-epic', name: 'Hard Shake', description: 'Find your first Epic.' },
  {
    id: 'first-legendary',
    name: 'Slow Flip',
    description: 'Find your first Legendary.',
    reward: { currency: 'shards', amount: 200 },
  },
  {
    id: 'first-mythic',
    name: 'Lights Out',
    description: 'Find your first Mythic.',
    reward: { currency: 'keys', amount: 1 },
  },
  { id: 'first-relic', name: 'Rule Breaker', description: 'Find your first relic.' },
  {
    id: 'five-star',
    name: 'Polished',
    description: 'Raise any gem to 5 stars.',
    reward: { currency: 'shards', amount: 100 },
  },
  { id: 'first-refine', name: 'Refined', description: 'Refine for the first time.' },
  {
    id: 'refine-5',
    name: 'Fifth Pass',
    description: 'Refine 5 times.',
    reward: { currency: 'keys', amount: 2 },
  },
  { id: 'first-family', name: 'Matched Set', description: 'Complete a family.' },
  {
    id: 'all-relics',
    name: 'Reliquary',
    description: 'Own all 12 relics.',
    reward: { currency: 'keys', amount: 5 },
  },
];
