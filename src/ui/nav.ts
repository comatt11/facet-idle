/**
 * Segment state for the tabs that have segments, so links and Next-up goals can
 * land on a segment (Collection > Workshop, Goals > Prisms). The shell owns the
 * route; it resets these on mount.
 */
import { signal } from '@preact/signals';
import { TREES } from '@facet/content';
import type { GoalScreen } from '@facet/engine';
import type { CollectionSegment, GoalsSegment, NavTarget, UpgradesSegment } from './screens';

export const collectionSegment = signal<CollectionSegment>('gems');
export const upgradesSegment = signal<UpgradesSegment>(TREES[0]);
export const goalsSegment = signal<GoalsSegment>('goals');

export function resetSegments(): void {
  collectionSegment.value = 'gems';
  upgradesSegment.value = TREES[0];
  goalsSegment.value = 'goals';
}

/** Sets the segment a location names; returns the tab to show. */
export function applyLocation(to: NavTarget): NavTarget['screen'] {
  if (to.screen === 'collection' && to.segment) collectionSegment.value = to.segment;
  if (to.screen === 'upgrades' && to.segment) upgradesSegment.value = to.segment;
  if (to.screen === 'goals' && to.segment) goalsSegment.value = to.segment;
  return to.screen;
}

/** Where a Next-up goal's tap lands. */
export function goalLocation(screen: GoalScreen): NavTarget {
  switch (screen) {
    case 'sets':
    case 'workshop':
      return { screen: 'collection', segment: screen };
    case 'prisms':
      return { screen: 'goals', segment: 'prisms' };
    case 'goals':
    case 'realms': // Elemental Realms: E5 adds the Goals > Realms segment.
      return { screen: 'goals', segment: 'goals' };
    default:
      return { screen };
  }
}
