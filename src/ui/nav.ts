/**
 * Segment state for the tabs that have segments, so links and Next-up goals can
 * land on a segment (Collection > Workshop, Upgrades > Prisms). The shell owns the
 * route; it resets these on mount.
 */
import { signal } from '@preact/signals';
import { TREES } from '@facet/content';
import type { GoalScreen } from '@facet/engine';
import type { CollectionSegment, NavTarget, UpgradesSegment } from './screens';

export const collectionSegment = signal<CollectionSegment>('gems');
export const upgradesSegment = signal<UpgradesSegment>(TREES[0]);

export function resetSegments(): void {
  collectionSegment.value = 'gems';
  upgradesSegment.value = TREES[0];
}

/** Sets the segment a location names; returns the tab to show. */
export function applyLocation(to: NavTarget): NavTarget['screen'] {
  if (to.screen === 'collection' && to.segment) collectionSegment.value = to.segment;
  if (to.screen === 'upgrades' && to.segment) upgradesSegment.value = to.segment;
  return to.screen;
}

/** Where a Next-up goal's tap lands. */
export function goalLocation(screen: GoalScreen): NavTarget {
  switch (screen) {
    case 'sets':
    case 'workshop':
      return { screen: 'collection', segment: screen };
    case 'prisms':
      return { screen: 'upgrades', segment: 'prisms' };
    default:
      return { screen };
  }
}
