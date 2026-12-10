import { signal } from '@preact/signals';
import { openPacksRequest } from '../commissions/nav';
import { WelcomeBack } from '../components/WelcomeBack';
import type { Persistence } from './boot';

/** The app's persistence instance once booted. Settings reads it for export/import/reset. */
export const persistence = signal<Persistence | null>(null);

/** Renders the welcome-back modal while there are offline earnings to collect. */
export function WelcomeBackGate() {
  const p = persistence.value;
  const result = p?.welcomeBack.value;
  if (!p || !result) return null;
  return (
    <WelcomeBack
      result={result}
      onCollect={() => p.collect()}
      onOpenNow={() => {
        p.collect();
        openPacksRequest.value = true;
      }}
    />
  );
}
