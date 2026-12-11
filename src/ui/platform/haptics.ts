/**
 * Haptics abstraction. Native (Capacitor) when available, navigator.vibrate on
 * the web, no-op elsewhere. UI code calls these and never imports Capacitor directly.
 */
import { Capacitor } from '@capacitor/core';
import { Haptics, ImpactStyle, NotificationType } from '@capacitor/haptics';

export type HapticKind = 'light' | 'medium' | 'heavy' | 'success' | 'warning';

const native = Capacitor.isNativePlatform();

const WEB_PATTERN: Record<HapticKind, number | number[]> = {
  light: 8,
  medium: 15,
  heavy: 30,
  success: [10, 30, 10],
  warning: [30, 50, 30],
};

export const hapticsSupported = (): boolean =>
  native || (typeof navigator !== 'undefined' && 'vibrate' in navigator);

export async function haptic(kind: HapticKind): Promise<void> {
  try {
    if (native) {
      if (kind === 'success') return await Haptics.notification({ type: NotificationType.Success });
      if (kind === 'warning') return await Haptics.notification({ type: NotificationType.Warning });
      const style =
        kind === 'light'
          ? ImpactStyle.Light
          : kind === 'medium'
            ? ImpactStyle.Medium
            : ImpactStyle.Heavy;
      return await Haptics.impact({ style });
    }
    // Before the first tap Chrome blocks vibrate and logs an error (idle lode
    // breaks fire haptics right after load): skip until the page has had a gesture.
    if (typeof navigator === 'undefined' || !('vibrate' in navigator)) return;
    const activation = (navigator as { userActivation?: { hasBeenActive: boolean } })
      .userActivation;
    if (activation && !activation.hasBeenActive) return;
    navigator.vibrate(WEB_PATTERN[kind]);
  } catch {
    // Haptics are juice; never let them throw into game code.
  }
}
