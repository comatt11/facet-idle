import type { ScreenId } from '../screens';
import { SCREEN_LABELS } from '../screens';

/** The route the shell is showing. 'more' is a UI-only menu over refine/settings/stats. */
export type Route = ScreenId | 'more' | 'stats' | 'workshop';

export const TABS = ['mine', 'packs', 'collection', 'upgrades', 'more'] as const;
export type TabId = (typeof TABS)[number];

export const TAB_LABELS: Record<TabId, string> = {
  mine: SCREEN_LABELS.mine,
  packs: SCREEN_LABELS.packs,
  collection: SCREEN_LABELS.collection,
  upgrades: SCREEN_LABELS.upgrades,
  more: 'More',
};

const TAB_ICONS: Record<TabId, string> = {
  mine: '⛏',
  packs: '▣',
  collection: '◆',
  upgrades: '▲',
  more: '⋯',
};

export const tabForRoute = (route: Route): TabId =>
  route === 'refine' ||
  route === 'settings' ||
  route === 'stats' ||
  route === 'workshop' ||
  route === 'more'
    ? 'more'
    : route;

/** A number shows a count, true shows a dot, anything else shows nothing. */
export type TabBadges = Partial<Record<TabId, number | boolean>>;

export function TabBar({
  route,
  onSelect,
  badges = {},
}: {
  route: Route;
  onSelect: (tab: TabId) => void;
  badges?: TabBadges;
}) {
  const active = tabForRoute(route);
  return (
    <nav class="nav" aria-label="Main">
      {TABS.map((id) => (
        <button
          key={id}
          type="button"
          class="nav__btn"
          aria-current={active === id ? 'page' : undefined}
          onClick={() => onSelect(id)}
        >
          <span
            class="nav__icon"
            aria-hidden="true"
            data-fx-target={id === 'collection' || id === 'packs' ? id : undefined}
          >
            {TAB_ICONS[id]}
            {badges[id] ? (
              <span
                class={`nav__badge ${badges[id] === true ? 'nav__badge--dot' : ''}`}
                data-testid={`badge-${id}`}
              >
                {badges[id] === true ? '' : Math.min(99, badges[id])}
              </span>
            ) : null}
          </span>
          {TAB_LABELS[id]}
        </button>
      ))}
    </nav>
  );
}
