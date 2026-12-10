import type { AchievementDef } from './types';

/**
 * Achievements persist through Refine. Key rewards are the only Key source
 * outside family completion, Royal drops and Refine itself.
 */
export const ACHIEVEMENTS: readonly AchievementDef[] = [
  {
    id: 'first-pack',
    name: 'First Tear',
    description: 'Open your first pack.',
    reward: { currency: 'shards', amount: 5 },
  },
  {
    id: 'taps-50',
    name: 'Warm Up',
    description: 'Tap the gem 50 times.',
    reward: { currency: 'shards', amount: 3 },
  },
  {
    id: 'first-upgrade',
    name: 'Tinkerer',
    description: 'Buy a Shard upgrade.',
    reward: { currency: 'dust', amount: 50 },
  },
  {
    id: 'turrets-5',
    name: 'First Seam',
    description: 'Buy turrets up to 5 in one run.',
    reward: { currency: 'shards', amount: 10 },
  },
  {
    id: 'turrets-10',
    name: 'Battery',
    description: 'Buy turrets up to 10 in one run.',
    reward: { currency: 'shards', amount: 25 },
  },
  {
    id: 'turrets-20',
    name: 'Firing Line',
    description: 'Buy turrets up to 20 in one run.',
    reward: { currency: 'shards', amount: 100 },
  },
  {
    id: 'packs-10',
    name: 'Regular',
    description: 'Open 10 packs.',
    reward: { currency: 'shards', amount: 10 },
  },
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
  {
    id: 'first-rare',
    name: 'Something Blue',
    description: 'Find your first Rare.',
    reward: { currency: 'shards', amount: 10 },
  },
  {
    id: 'first-epic',
    name: 'Hard Shake',
    description: 'Find your first Epic.',
    reward: { currency: 'shards', amount: 25 },
  },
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
