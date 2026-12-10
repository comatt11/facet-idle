import type { Route, ScreenId } from '../screens';
import { SCREENS, SCREEN_LABELS } from '../screens';

export type { Route } from '../screens';
export const TABS = SCREENS;
export type TabId = ScreenId;
export const TAB_LABELS = SCREEN_LABELS;

const TAB_ICONS: Record<TabId, string> = {
  mine: '⛏',
  packs: '▣',
  collection: '◆',
  upgrades: '▲',
  goals: '✎',
};

/** Settings shows over the tab it was opened from; that tab stays lit. */
export const tabForRoute = (route: Route, from: TabId): TabId =>
  route === 'settings' ? from : route;

/** A number shows a count, true shows a dot, anything else shows nothing. */
export type TabBadges = Partial<Record<TabId, number | boolean>>;

export function TabBar({
  route,
  from = 'packs',
  onSelect,
  badges = {},
}: {
  route: Route;
  /** The tab under Settings while Settings is open. */
  from?: TabId;
  onSelect: (tab: TabId) => void;
  badges?: TabBadges;
}) {
  const active = tabForRoute(route, from);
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
