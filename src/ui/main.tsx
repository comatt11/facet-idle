import { render } from 'preact';
import { CONTENT } from '@facet/content';
import { createStore } from '@facet/engine';
import { App } from './App';
import { StoreProvider } from './store-context';
import { isNative } from './platform';
import './styles/app.css';

const store = createStore({ content: CONTENT });

// Expose for Playwright and manual debugging. Never read this from app code.
declare global {
  interface Window {
    __facet?: typeof store;
  }
}
window.__facet = store;

render(
  <StoreProvider value={store}>
    <App />
  </StoreProvider>,
  document.getElementById('app')!,
);

if ('serviceWorker' in navigator && import.meta.env.PROD && !isNative()) {
  void import('virtual:pwa-register').then(({ registerSW }) => registerSW({ immediate: true }));
}
