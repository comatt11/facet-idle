import { act, cleanup, fireEvent, render } from '@testing-library/preact';
import { createRef } from 'preact';
import { afterEach, describe, expect, it } from 'vitest';
import { CONTENT } from '@facet/content';
import { createInitialState, createStore, type GameState } from '@facet/engine';
import { toasts } from '../dispatch';
import { StoreProvider } from '../store-context';
import { layoutTurrets } from './layout';
import { DEFAULT_LOOK, type BatteryLook } from './look';
import { coreGlow, drawVolleyFx, salvoFront, SALVO_EVERY_S, SALVO_S } from './render/volley-fx';
import { labVolleyView, VolleyButton, volleyStatus } from './VolleyButton';
import { turretLabParams } from './TurretLab';

afterEach(cleanup);

function setup(patch: (s: GameState) => void) {
  const s = createInitialState({ now: 0, seed: 2 });
  s.run.upgrades['rich-veins'] = 1;
  patch(s);
  const store = createStore({ content: CONTENT, initial: s, now: () => 0 });
  const stage = createRef<HTMLElement>();
  const r = render(
    <StoreProvider value={store}>
      <VolleyButton stage={stage} />
    </StoreProvider>,
  );
  return { store, ...r };
}

const manual = (s: GameState) => {
  s.settings = { ...s.settings, automation: { ...s.settings.automation, volley: false } };
};

describe('VolleyButton', () => {
  it('renders nothing before Overcharge or a Frenzy', () => {
    const { queryByTestId } = setup((s) => (s.run.upgrades['rich-veins'] = 0));
    expect(queryByTestId('volley')).toBeNull();
  });

  it('shows the Frenzy timer beside the button', () => {
    const { getByTestId } = setup((s) => (s.glint.frenzyLeftS = 12.2));
    expect(getByTestId('volley-frenzy').textContent).toContain('Frenzy');
    expect(getByTestId('volley-button').dataset.state).toBe('auto');
  });

  it('portals the core glow into the stage', () => {
    const s = createInitialState({ now: 0, seed: 2 });
    s.run.upgrades['rich-veins'] = 1;
    s.run.volley = { nextInS: 30, activeForS: 0, charges: 0 };
    const store = createStore({ content: CONTENT, initial: s, now: () => 0 });
    const stage = createRef<HTMLElement>();
    const { getByTestId } = render(
      <StoreProvider value={store}>
        <span ref={stage} data-testid="stage" />
        <VolleyButton stage={stage} />
      </StoreProvider>,
    );
    const core = getByTestId('volley-core');
    expect(core.parentElement).toBe(getByTestId('stage'));
    expect(core.className).toContain('volley-core--charging');
    expect(Number(core.style.opacity)).toBeGreaterThan(0);
  });

  it('fires a banked charge on tap, then shows the burst', () => {
    const { store, getByTestId } = setup((s) => {
      manual(s);
      s.run.volley = { nextInS: 30, activeForS: 0, charges: 2 };
    });
    const btn = getByTestId('volley-button') as HTMLButtonElement;
    expect(btn.dataset.state).toBe('ready');
    expect(btn.disabled).toBe(false);
    expect(btn.querySelectorAll('.volley__pips i.on')).toHaveLength(2);
    fireEvent.click(btn);
    expect(store.state.value.run.volley).toMatchObject({ charges: 1, activeForS: 5 });
    expect(btn.dataset.state).toBe('firing');
    expect(btn.textContent).toContain('10x');
    expect(btn.disabled).toBe(true);
  });

  it('is disabled with nothing banked in manual mode', () => {
    const { getByTestId } = setup(manual);
    const btn = getByTestId('volley-button') as HTMLButtonElement;
    expect(btn.dataset.state).toBe('charging');
    expect(btn.disabled).toBe(true);
  });

  it('with Auto-Volley on a tap explains where the switch is and fires nothing', () => {
    const { store, getByTestId } = setup(() => {});
    toasts.value = [];
    fireEvent.click(getByTestId('volley-button'));
    expect(store.state.value.stats.volleysFired).toBe(0);
    expect(toasts.value.at(-1)?.text).toMatch(/Automation/);
  });

  it('follows the meter as the game ticks', () => {
    const { store, getByTestId } = setup(manual);
    void act(() => store.actions.tick(60));
    expect(getByTestId('volley-button').dataset.charges).toBe('1');
  });
});

describe('volleyStatus', () => {
  const base = labVolleyView(turretLabParams('?debug&lab=turrets&volley=charge&fill=0.5')!);
  it('reads every phase', () => {
    expect(volleyStatus({ ...base, owned: false })).toBe('');
    expect(volleyStatus(base)).toBe('Auto-Volley next in 30s');
    expect(volleyStatus({ ...base, auto: false, charges: 1 })).toMatch(/ready \(1\/2\)/);
    expect(volleyStatus({ ...base, active: true, activeForS: 3 })).toMatch(/10x, 3s left/);
  });
});

describe('volley fx', () => {
  it('core glow grows with the meter and is strongest when ready or firing', () => {
    const a = coreGlow('charging', 0.1);
    const b = coreGlow('charging', 0.9);
    expect(b.opacity).toBeGreaterThan(a.opacity);
    expect(b.scale).toBeGreaterThan(a.scale);
    expect(coreGlow('ready', 0).opacity).toBeGreaterThan(b.opacity);
    expect(coreGlow('firing', 0)).toEqual({ scale: 1, opacity: 1 });
    expect(coreGlow('none', 1).opacity).toBe(0);
  });

  it('the salvo sweeps outward, then repeats softer', () => {
    expect(salvoFront(0)).toEqual({ at: 0, strength: 1 });
    expect(salvoFront(SALVO_S / 2)!.at).toBeCloseTo(0.5, 9);
    expect(salvoFront(SALVO_S + 0.01)).toBeNull();
    expect(salvoFront(SALVO_EVERY_S + 0.01)!.strength).toBeLessThan(1);
  });

  it('draws every phase on a 300-turret layout without throwing', () => {
    const calls: string[] = [];
    const ctx = new Proxy(
      {},
      {
        get: (_t, k) =>
          typeof k === 'string' && /^(fill|fillRect|stroke)$/.test(k)
            ? () => calls.push(k)
            : undefined,
        set: () => true,
      },
    ) as CanvasRenderingContext2D;
    const g = globalThis as { Path2D?: unknown };
    const hadPath = g.Path2D;
    g.Path2D ??= class {
      rect() {}
    };
    const layout = layoutTurrets(300);
    for (const volley of ['charging', 'ready', 'firing'] as const) {
      const look: BatteryLook = { ...DEFAULT_LOOK, volley, volleyFill: 0.5 };
      drawVolleyFx(ctx, layout, look, 10, 0.016);
      drawVolleyFx(ctx, layout, look, 10.1, 0.016);
    }
    g.Path2D = hadPath;
    // Only firing draws: two barrel-tip fills and one salvo fill per frame.
    expect(calls).toEqual(['fill', 'fill', 'fill', 'fill', 'fill', 'fill']);
  });
});
