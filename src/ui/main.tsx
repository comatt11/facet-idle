import { render } from 'preact';
import { CONTENT } from '@facet/content';
import { createStore } from '@facet/engine';
import { App } from './App';
import { StoreProvider } from './store-context';
import { isNative } from './platform';
import { bootPersistence, persistence } from './persistence';
import './styles/app.css';
import './styles/welcome-back.css';

const store = createStore({ content: CONTENT });

// Expose for Playwright and manual debugging. Never read this from app code.
declare global {
  interface Window {
    __facet?: typeof store;
  }
}
window.__facet = store;

// Load the save (native storage first), then start autosave. Renders immediately with a
// fresh state; the loaded state replaces it as soon as the adapter is hydrated.
bootPersistence(store).then(
  (p) => (persistence.value = p),
  (e: unknown) => console.error('persistence boot failed', e),
);

render(
  <StoreProvider value={store}>
    <App />
  </StoreProvider>,
  document.getElementById('app')!,
);

if ('serviceWorker' in navigator && import.meta.env.PROD && !isNative()) {
  void import('virtual:pwa-register').then(({ registerSW }) => registerSW({ immediate: true }));
}
