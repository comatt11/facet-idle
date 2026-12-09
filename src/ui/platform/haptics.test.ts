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
});
