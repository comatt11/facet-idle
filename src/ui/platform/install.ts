/**
 * PWA install prompt. Android/Chromium fire `beforeinstallprompt`; we hold the
 * event and show our own button. iOS Safari has no event, so the Settings
 * screen shows a one-line instruction sheet instead. Native builds hide it.
 */
import { signal } from '@preact/signals';
import { Capacitor } from '@capacitor/core';

interface BeforeInstallPromptEvent extends Event {
  prompt(): Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

export type InstallState = 'native' | 'installed' | 'prompt' | 'ios' | 'unsupported';

const deferred = signal<BeforeInstallPromptEvent | null>(null);
const installed = signal(false);

const hasWindow = typeof window !== 'undefined';

const isStandalone = (): boolean =>
  hasWindow &&
  (window.matchMedia?.('(display-mode: standalone)').matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true);

export const isIOS = (): boolean =>
  typeof navigator !== 'undefined' &&
  /iPad|iPhone|iPod/.test(navigator.userAgent) &&
  !(window as Window & { MSStream?: unknown }).MSStream;

if (hasWindow) {
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    deferred.value = e as BeforeInstallPromptEvent;
  });
  window.addEventListener('appinstalled', () => {
    installed.value = true;
    deferred.value = null;
  });
}

export function installState(): InstallState {
  if (Capacitor.isNativePlatform()) return 'native';
  if (installed.value || isStandalone()) return 'installed';
  if (deferred.value) return 'prompt';
  if (isIOS()) return 'ios';
  return 'unsupported';
}

/** Shows the browser install dialog. Resolves true when the user accepted. */
export async function promptInstall(): Promise<boolean> {
  const ev = deferred.value;
  if (!ev) return false;
  await ev.prompt();
  const { outcome } = await ev.userChoice;
  if (outcome === 'accepted') installed.value = true;
  deferred.value = null;
  return outcome === 'accepted';
}
