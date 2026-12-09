import { describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render } from '@testing-library/preact';
import { CONTENT } from '@facet/content';
import { createStore } from '@facet/engine';
import { StoreProvider } from '../store-context';
import { PackOpening } from './PackOpening';
import { mockOpen, mockOpenMany } from './mock';

describe('PackOpening', () => {
  it('opens on Enter, reveals all cards on skip, shows the summary', async () => {
    vi.useFakeTimers();
    const store = createStore({ content: CONTENT, now: () => 0 });
    const events: string[] = [];
    store.events.on('pack.tear', () => events.push('pack.tear'));
    store.events.on('card.flip', () => events.push('card.flip'));
    const { getByTestId, getAllByTestId } = render(
      <StoreProvider value={store}>
        <PackOpening
          tier="rough"
          queued={5}
          openOne={() => mockOpen('rough', { seed: 2 })}
          openMany={(n) => mockOpenMany('rough', n, { seed: 3 })}
        />
      </StoreProvider>,
    );
    fireEvent.keyDown(window, { key: 'Enter' });
    expect(getByTestId('opening').dataset.phase).toBe('tell');
    await act(() => {
      vi.advanceTimersByTime(1200);
    });
    expect(events).toContain('pack.tear');
    expect(events).toContain('card.flip');
    fireEvent.click(getByTestId('skip'));
    expect(getByTestId('opening').dataset.phase).toBe('summary');
    expect(getAllByTestId('card').every((c) => c.hasAttribute('data-revealed'))).toBe(true);
    expect(getByTestId('summary')).toBeTruthy();
    fireEvent.click(getByTestId('open-ten'));
    expect(getByTestId('bulk-grid').querySelectorAll('.card').length).toBe(30);
    vi.useRealTimers();
  });
});
