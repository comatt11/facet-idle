import { describe, expect, it, vi } from 'vitest';
import { dispatchBack, installNativeShell, onAppPause, onAppResume, onBackButton } from './shell';

describe('back button stack', () => {
  it('runs newest handler first and stops at the first that consumes', () => {
    const calls: string[] = [];
    const a = onBackButton(() => (calls.push('a'), true));
    const b = onBackButton(() => (calls.push('b'), false));
    expect(dispatchBack()).toBe(true);
    expect(calls).toEqual(['b', 'a']);
    a();
    b();
    expect(dispatchBack()).toBe(false);
  });
});

describe('lifecycle (web fallback)', () => {
  it('maps visibilitychange to pause and resume', () => {
    installNativeShell();
    const pause = vi.fn();
    const resume = vi.fn();
    const offP = onAppPause(pause);
    const offR = onAppResume(resume);
    const vis = vi.spyOn(document, 'visibilityState', 'get');
    vis.mockReturnValue('hidden');
    document.dispatchEvent(new Event('visibilitychange'));
    vis.mockReturnValue('visible');
    document.dispatchEvent(new Event('visibilitychange'));
    expect(pause).toHaveBeenCalledTimes(1);
    expect(resume).toHaveBeenCalledTimes(1);
    offP();
    offR();
    vis.mockRestore();
  });
});
