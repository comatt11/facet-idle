import { useSignal, useSignalEffect } from '@preact/signals';
import { useEffect, useState } from 'preact/hooks';
import { AttuneLayer } from './attune';
import { BoosterReveal } from './boosters';
import { openPacksRequest, useCommissionDay } from './commissions';
import { Banners, useRewardBanners } from './components/Banners';
import { tabBadges } from './components/badges';
import { Hud } from './components/Hud';
import { NextUp } from './components/NextUp';
import type { TabId } from './components/TabBar';
import { TabBar } from './components/TabBar';
import { Toasts } from './components/Toasts';
import { DebugPanel, isDebug } from './debug/DebugPanel';
import { useGameLoop } from './game-loop';
import { GlintLayer } from './glint';
import { setFxReducedMotion } from './fx';
import { useReducedMotion } from './opening/motion';
import { useHaptics } from './opening/useHaptics';
import { WelcomeBackGate } from './persistence';
import { applyLocation, resetSegments } from './nav';
import { onBackButton } from './platform';
import type { NavTarget, Route } from './screens';
import { SCREEN_LABELS } from './screens';
import { GoalsScreen } from './screens/GoalsScreen';
import { MineScreen } from './screens/MineScreen';
import { SettingsScreen } from './screens/SettingsScreen';
import { PacksSlot, CollectionSlot } from './screens/slots';
import { UpgradesScreen } from './screens/UpgradesScreen';
import { useStore } from './store-context';

const ROUTE_TITLES: Record<Route, string> = { ...SCREEN_LABELS, settings: 'Settings' };

/** Packs becomes the landing tab once a run is a minute old (design: "after the first minute"). */
export const initialRoute = (elapsedS: number): TabId => (elapsedS >= 60 ? 'packs' : 'mine');

export function App() {
  const store = useStore();
  useGameLoop(store);
  useHaptics(store);
  useRewardBanners(store);
  useCommissionDay(store);
  // One switch for every juice effect (settings override, else the OS query).
  setFxReducedMotion(useReducedMotion(store.state.value.settings.reducedMotion));
  // Segments are module signals; a fresh shell starts on each tab's first segment.
  useState(resetSegments);
  const route = useSignal<Route>(initialRoute(store.state.peek().run.elapsedS));
  /** The tab Settings was opened over; back returns there. */
  const lastTab = useSignal<TabId>(initialRoute(store.state.peek().run.elapsedS));
  const go = (r: Route) => {
    const cur = route.peek();
    if (r === 'settings' && cur !== 'settings') lastTab.value = cur;
    if (r !== 'settings') lastTab.value = r;
    route.value = r;
    document.querySelector('.screen')?.scrollTo?.({ top: 0 });
  };
  const navigate = (to: NavTarget) => go(applyLocation(to));
  const onTab = (tab: TabId) => go(tab);
  const closeSettings = () => go(lastTab.peek());
  // Android back: close Settings first; otherwise the app minimises (shell default).
  useEffect(
    () =>
      onBackButton(() => {
        if (route.peek() !== 'settings') return false;
        closeSettings();
        return true;
      }),
    [],
  );
  // Welcome-back "Open now": jump to Packs; PacksScreen starts the reveal.
  useSignalEffect(() => {
    if (openPacksRequest.value && route.peek() !== 'packs') route.value = 'packs';
  });
  const r = route.value;
  const isSub = r === 'settings';

  return (
    <>
      <div class="rotate-hint">Rotate to portrait</div>
      <div class="shell" data-testid="shell">
        <Hud onSettings={() => (r === 'settings' ? closeSettings() : go('settings'))} />
        <NextUp onNavigate={navigate} />
        <main class="screen" data-testid="screen">
          <div class="screen__head">
            {isSub && (
              <button
                type="button"
                class="back"
                onClick={closeSettings}
                aria-label="Close settings"
                data-testid="back"
              >
                ‹
              </button>
            )}
            <h1>{ROUTE_TITLES[r]}</h1>
          </div>
          {r === 'mine' && <MineScreen onNavigate={navigate} />}
          {r === 'packs' && <PacksSlot onCollection={() => go('collection')} />}
          {r === 'collection' && <CollectionSlot />}
          {r === 'upgrades' && <UpgradesScreen />}
          {r === 'goals' && <GoalsScreen />}
          {r === 'settings' && <SettingsScreen />}
        </main>
        <TabBar route={r} from={lastTab.value} onSelect={onTab} badges={tabBadges(store)} />
      </div>
      <Toasts />
      <Banners />
      <GlintLayer />
      <WelcomeBackGate />
      <BoosterReveal />
      <AttuneLayer />
      {isDebug() && <DebugPanel />}
    </>
  );
}
