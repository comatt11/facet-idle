import { beforeEach, describe, expect, it, vi } from 'vitest';

describe('install prompt', () => {
  beforeEach(() => {
    vi.resetModules();
  });

  it('is unsupported until beforeinstallprompt fires, then prompts', async () => {
    const mod = await import('./install');
    expect(mod.installState()).toBe('unsupported');
    const prompt = vi.fn().mockResolvedValue(undefined);
    const ev = Object.assign(new Event('beforeinstallprompt'), {
      prompt,
      userChoice: Promise.resolve({ outcome: 'accepted' as const }),
    });
    window.dispatchEvent(ev);
    expect(mod.installState()).toBe('prompt');
    expect(await mod.promptInstall()).toBe(true);
    expect(prompt).toHaveBeenCalled();
    expect(mod.installState()).toBe('installed');
  });

  it('reports ios on an iPhone user agent', async () => {
    vi.stubGlobal('navigator', { ...navigator, userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS)' });
    const mod = await import('./install');
    expect(mod.installState()).toBe('ios');
    vi.unstubAllGlobals();
  });
});
