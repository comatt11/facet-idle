/**
 * UI-side action dispatch. Every button handler goes through `dispatch` so a
 * thrown ActionError (not enough Dust, locked tier...) becomes a toast instead
 * of an uncaught error, and NotImplementedError (WP2 pending) is surfaced the
 * same way. Returns the action result or undefined when it threw.
 */
import { signal } from '@preact/signals';
import { ActionError, NotImplementedError } from '@facet/engine';

export interface Toast {
  id: number;
  text: string;
  kind: 'info' | 'error';
}

export const toasts = signal<Toast[]>([]);
let nextToastId = 1;

const TOAST_MS = 2400;

export function pushToast(text: string, kind: Toast['kind'] = 'info'): void {
  const id = nextToastId++;
  toasts.value = [...toasts.value.slice(-2), { id, text, kind }];
  if (typeof setTimeout === 'function') {
    setTimeout(() => {
      toasts.value = toasts.value.filter((t) => t.id !== id);
    }, TOAST_MS);
  }
}

const ERROR_TEXT: Record<ActionError['code'], string> = {
  'insufficient-funds': 'Not enough',
  locked: 'Locked',
  'max-level': 'Max level',
  'empty-queue': 'No packs queued',
  'not-available': 'Not available yet',
  invalid: 'Invalid action',
};

export function dispatch<T>(fn: () => T): T | undefined {
  try {
    return fn();
  } catch (e) {
    if (e instanceof ActionError) {
      pushToast(e.message || ERROR_TEXT[e.code], 'error');
    } else if (e instanceof NotImplementedError) {
      pushToast('Engine not wired yet (WP2)', 'error');
    } else {
      throw e;
    }
    return undefined;
  }
}
