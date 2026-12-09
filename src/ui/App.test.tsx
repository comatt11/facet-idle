import { describe, expect, it } from 'vitest';
import { render } from '@testing-library/preact';
import { CONTENT } from '@facet/content';
import { createStore } from '@facet/engine';
import { App } from './App';
import { StoreProvider } from './store-context';

describe('App shell', () => {
  it('renders HUD and bottom nav', () => {
    const store = createStore({ content: CONTENT, now: () => 0 });
    const { getByTestId, getAllByRole } = render(
      <StoreProvider value={store}>
        <App />
      </StoreProvider>,
    );
    expect(getByTestId('hud')).toBeTruthy();
    expect(getAllByRole('button').length).toBeGreaterThanOrEqual(6);
  });
});
