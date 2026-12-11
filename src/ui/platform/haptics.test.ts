import { describe, expect, it, vi } from 'vitest';
import { haptic, hapticsSupported } from './haptics';

describe('haptics (web fallback)', () => {
  it('uses navigator.vibrate on the web and never throws', async () => {
    const vibrate = vi.fn();
    Object.defineProperty(navigator, 'vibrate', { value: vibrate, configurable: true });
    expect(hapticsSupported()).toBe(true);
    await haptic('light');
    expect(vibrate).toHaveBeenCalledWith(8);
  });

  it('skips vibrate before the first user gesture (Chrome would log an error)', async () => {
    const vibrate = vi.fn();
    Object.defineProperty(navigator, 'vibrate', { value: vibrate, configurable: true });
    Object.defineProperty(navigator, 'userActivation', {
      value: { hasBeenActive: false },
      configurable: true,
    });
    await haptic('medium');
    expect(vibrate).not.toHaveBeenCalled();
    Object.defineProperty(navigator, 'userActivation', {
      value: { hasBeenActive: true },
      configurable: true,
    });
    await haptic('medium');
    expect(vibrate).toHaveBeenCalledOnce();
  });
});
