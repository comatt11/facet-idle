import { useSignal, useSignalEffect } from '@preact/signals';
import { openPacksRequest, useCommissionDay } from './commissions';
import { Banners, useRewardBanners } from './components/Banners';
import { tabBadges } from './components/badges';
import { Hud } from './components/Hud';
import { NextUp } from './components/NextUp';
import type { Route, TabId } from './components/TabBar';
import { TabBar } from './components/TabBar';
import { Toasts } from './components/Toasts';
import { DebugPanel, isDebug } from './debug/DebugPanel';
import { useGameLoop } from './game-loop';
import { GlintLayer } from './glint';
import { setFxReducedMotion } from './fx';
import { useReducedMotion } from './opening/motion';
import { useHaptics } from './opening/useHaptics';
import { WelcomeBackGate } from './persistence';
import { MineScreen } from './screens/MineScreen';
import { MoreScreen, StatsScreen } from './screens/MoreScreen';
import { RefineScreen } from './screens/RefineScreen';
import { SettingsScreen } from './screens/SettingsScreen';
import { PacksSlot, CollectionSlot } from './screens/slots';
import { UpgradesScreen } from './screens/UpgradesScreen';
import { useStore } from './store-context';
import { WorkshopScreen } from './workshop';

const ROUTE_TITLES: Record<Route, string> = {
  mine: 'Mine',
  packs: 'Packs',
  collection: 'Collection',
  upgrades: 'Upgrades',
  refine: 'Refine',
  settings: 'Settings',
  stats: 'Trophies',
  workshop: 'Workshop',
  more: 'More',
};

/** Packs becomes the landing tab once a run is a minute old (design: "after the first minute"). */
export const initialRoute = (elapsedS: number): Route => (elapsedS >= 60 ? 'packs' : 'mine');

export function App() {
  const store = useStore();
  useGameLoop(store);
  useHaptics(store);
  useRewardBanners(store);
  useCommissionDay(store);
  // One switch for every juice effect (settings override, else the OS query).
  setFxReducedMotion(useReducedMotion(store.state.value.settings.reducedMotion));
  const route = useSignal<Route>(initialRoute(store.state.peek().run.elapsedS));
  const go = (r: Route) => {
    route.value = r;
    document.querySelector('.screen')?.scrollTo?.({ top: 0 });
  };
  const onTab = (tab: TabId) => go(tab);
  // Welcome-back "Open now": jump to Packs; PacksScreen starts the reveal.
  useSignalEffect(() => {
    if (openPacksRequest.value && route.peek() !== 'packs') route.value = 'packs';
  });
  const r = route.value;
  const isSub = r === 'refine' || r === 'settings' || r === 'stats' || r === 'workshop';

  return (
    <>
      <div class="rotate-hint">Rotate to portrait</div>
      <div class="shell" data-testid="shell">
        <Hud />
        <NextUp onNavigate={go} />
        <main class="screen" data-testid="screen">
          <div class="screen__head">
            {isSub && (
              <button
                type="button"
                class="back"
                onClick={() => go('more')}
                aria-label="Back to More"
                data-testid="back"
              >
                ‹
              </button>
            )}
            <h1>{ROUTE_TITLES[r]}</h1>
          </div>
          {r === 'mine' && <MineScreen onNavigate={go} />}
          {r === 'packs' && <PacksSlot onCollection={() => go('collection')} />}
          {r === 'collection' && <CollectionSlot />}
          {r === 'upgrades' && <UpgradesScreen />}
          {r === 'more' && <MoreScreen onNavigate={go} />}
          {r === 'refine' && <RefineScreen />}
          {r === 'settings' && <SettingsScreen />}
          {r === 'stats' && <StatsScreen />}
          {r === 'workshop' && <WorkshopScreen />}
        </main>
        <TabBar route={r} onSelect={onTab} badges={tabBadges(store)} />
      </div>
      <Toasts />
      <Banners />
      <GlintLayer />
      <WelcomeBackGate />
      {isDebug() && <DebugPanel />}
    </>
  );
}
