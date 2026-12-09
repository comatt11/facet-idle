/**
 * Native shell chrome: status bar, splash, Android back button, app lifecycle.
 * Every export is a no-op on the web, so main.tsx can call them unconditionally.
 * UI code never imports Capacitor; it registers handlers here instead.
 */
import { Capacitor } from '@capacitor/core';
import { App } from '@capacitor/app';
import { SplashScreen } from '@capacitor/splash-screen';
import { StatusBar, Style } from '@capacitor/status-bar';

const native = (): boolean => Capacitor.isNativePlatform();

/** Light status bar icons over the dark field, web view drawn edge to edge. */
export async function configureStatusBar(): Promise<void> {
  if (!native()) return;
  try {
    await StatusBar.setStyle({ style: Style.Dark });
    if (Capacitor.getPlatform() === 'android')
      await StatusBar.setOverlaysWebView({ overlay: true });
  } catch {
    // Older Android ignores overlay changes; chrome must never break boot.
  }
}

/**
 * Hide the launch splash once the first frame has painted. The splash is set to
 * launchAutoHide: false in capacitor.config.ts, so this is the only thing that hides it
 * (launchShowDuration is the safety net if boot throws first).
 */
export function hideSplashAfterPaint(
  raf: (cb: () => void) => unknown = requestAnimationFrame,
): void {
  if (!native()) return;
  raf(() => raf(() => void SplashScreen.hide().catch(() => undefined)));
}

// --- Android back button ---------------------------------------------------------------

/** Return true if the handler consumed the press (closed a modal, left a sub-screen). */
export type BackHandler = () => boolean;

const backStack: BackHandler[] = [];

/**
 * Register a back handler, newest first. Returns a disposer. Modals and sub-screens
 * register on mount and dispose on unmount. If none consumes the press, the app is
 * minimised (not killed), so the idle run keeps its in-memory state.
 */
export function onBackButton(handler: BackHandler): () => void {
  backStack.push(handler);
  return () => {
    const i = backStack.lastIndexOf(handler);
    if (i >= 0) backStack.splice(i, 1);
  };
}

/** Runs the stack; exported for tests. Returns true if a handler consumed the press. */
export function dispatchBack(): boolean {
  for (let i = backStack.length - 1; i >= 0; i--) if (backStack[i]!()) return true;
  return false;
}

// --- Lifecycle ------------------------------------------------------------------------

type Listener = () => void;
const pauseListeners = new Set<Listener>();
const resumeListeners = new Set<Listener>();

/** App sent to background (native pause, or page hidden on the web). */
export function onAppPause(fn: Listener): () => void {
  pauseListeners.add(fn);
  return () => pauseListeners.delete(fn);
}

/** App back in the foreground. */
export function onAppResume(fn: Listener): () => void {
  resumeListeners.add(fn);
  return () => resumeListeners.delete(fn);
}

const emit = (set: Set<Listener>) => {
  for (const fn of set) {
    try {
      fn();
    } catch (e) {
      console.error('lifecycle listener failed', e);
    }
  }
};

let installed = false;

/** Wire native events once. Web: visibilitychange drives pause/resume. */
export function installNativeShell(): void {
  if (installed) return;
  installed = true;
  if (native()) {
    void App.addListener('pause', () => emit(pauseListeners));
    void App.addListener('resume', () => emit(resumeListeners));
    void App.addListener('backButton', () => {
      if (!dispatchBack()) void App.minimizeApp();
    });
    void configureStatusBar();
    hideSplashAfterPaint();
  } else if (typeof document !== 'undefined') {
    document.addEventListener('visibilitychange', () =>
      emit(document.visibilityState === 'hidden' ? pauseListeners : resumeListeners),
    );
  }
}
