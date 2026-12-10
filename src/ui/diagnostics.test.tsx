import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, render } from '@testing-library/preact';
import { useState } from 'preact/hooks';
import { Guard } from './components/Guard';
import {
  clearDiag,
  DIAG_KEY,
  DIAG_MAX,
  describeElement,
  diagLog,
  diagText,
  logDiag,
} from './diagnostics';
import { shouldRescueTap } from './screens/MineScreen';

beforeEach(() => clearDiag());
afterEach(cleanup);

describe('diagnostics log', () => {
  it('keeps the newest entries, persists them and skips quick repeats', () => {
    logDiag('error', 'boom', 1000);
    logDiag('error', 'boom', 2000);
    expect(diagLog.value).toHaveLength(1);
    logDiag('error', 'boom', 7000);
    expect(diagLog.value).toHaveLength(2);
    for (let i = 0; i < DIAG_MAX + 5; i++) logDiag('render', `e${i}`, 10_000 + i);
    expect(diagLog.value).toHaveLength(DIAG_MAX);
    expect(diagLog.value.at(-1)!.text).toBe(`e${DIAG_MAX + 4}`);
    expect(JSON.parse(localStorage.getItem(DIAG_KEY)!)).toHaveLength(DIAG_MAX);
    expect(diagText()).toContain(`render e${DIAG_MAX + 4}`);
  });

  it('names an element with its classes, test id and two parents', () => {
    document.body.innerHTML =
      '<div class="a"><section class="b c"><span class="d" data-testid="x"></span></section></div>';
    expect(describeElement(document.querySelector('.d'))).toBe('span.d#x < section.b.c < div.a');
  });
});

describe('Guard', () => {
  it('logs a panel that throws, drops it, and keeps its siblings rendering', () => {
    vi.useFakeTimers();
    let setN: (n: number) => void = () => {};
    function Bomb({ n }: { n: number }) {
      if (n === 1) throw new Error('bad frame');
      return <span data-testid="bomb">{n}</span>;
    }
    function Host() {
      const [n, set] = useState(0);
      setN = set;
      return (
        <div>
          <Guard name="Bomb" retryMs={500}>
            <Bomb n={n} />
          </Guard>
          <span data-testid="sibling">{n}</span>
        </div>
      );
    }
    const r = render(<Host />);
    void act(() => setN(1));
    expect(r.queryByTestId('bomb')).toBeNull();
    expect(r.getByTestId('sibling').textContent).toBe('1');
    expect(diagLog.value.at(-1)!.text).toContain('Bomb: Error: bad frame');
    void act(() => setN(2));
    void act(() => void vi.advanceTimersByTime(600));
    expect(r.getByTestId('bomb').textContent).toBe('2');
    vi.useRealTimers();
  });
});

describe('shouldRescueTap', () => {
  const rect = { left: 0, top: 0, right: 100, bottom: 100, width: 100, height: 100 };
  const setup = (html: string) => {
    document.body.innerHTML = `<button id="mine"><span id="inside"></span></button>${html}`;
    const mine = document.getElementById('mine')!;
    mine.getBoundingClientRect = () => rect as DOMRect;
    return mine;
  };

  it('mines through an invisible layer over the Mine', () => {
    const mine = setup('<div id="ghost"></div>');
    expect(shouldRescueTap(mine, document.getElementById('ghost'), 50, 50)).toBe(true);
  });

  it('leaves the Mine itself, points outside it and real controls alone', () => {
    const mine = setup(
      '<div class="sheet-backdrop"><p id="sheet"></p></div><button id="btn"><i id="icon"></i></button><header class="hud"><b id="hud"></b></header>',
    );
    const el = (id: string) => document.getElementById(id);
    expect(shouldRescueTap(mine, el('inside'), 50, 50)).toBe(false);
    expect(shouldRescueTap(mine, el('sheet'), 150, 50)).toBe(false);
    expect(shouldRescueTap(mine, el('sheet'), 50, 50)).toBe(false);
    expect(shouldRescueTap(mine, el('icon'), 50, 50)).toBe(false);
    expect(shouldRescueTap(mine, el('hud'), 50, 50)).toBe(false);
  });
});
