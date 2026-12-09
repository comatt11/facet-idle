/**
 * Reduced motion: settings.reducedMotion overrides, null follows the OS query.
 * Also the reveal speed hook (Quick Tear levels map to a multiplier).
 */
import { useEffect, useState } from 'preact/hooks';

export const prefersReducedMotion = (): boolean =>
  typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;

export function resolveReducedMotion(setting: boolean | null): boolean {
  return setting ?? prefersReducedMotion();
}

export function useReducedMotion(setting: boolean | null): boolean {
  const [os, setOs] = useState(prefersReducedMotion);
  useEffect(() => {
    if (typeof matchMedia !== 'function') return;
    const mq = matchMedia('(prefers-reduced-motion: reduce)');
    const on = () => setOs(mq.matches);
    mq.addEventListener?.('change', on);
    return () => mq.removeEventListener?.('change', on);
  }, []);
  return setting ?? os;
}

/** Quick Tear: each level shortens the stagger. Level 0 = 1x, level 3 ≈ 1.8x. */
export const speedForLevel = (level: number): number => 1 + 0.25 * Math.max(0, level);
